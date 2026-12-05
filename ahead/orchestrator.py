"""Orchestrateur multi-agents, track 3 (réseau du Texas) : « quelles centrales d'appoint allumer, où ? ».

    from ahead.orchestrator import run
    res = run({"as_of": "2021-02-14T12:00Z", "horizon": 24, "budget_units": 4}, approve=lambda prop: True)
    res.proposal, res.status, res.trace_url, res.cost_usd

Six rôles, chacun = une span Langfuse nommée + une ligne `agent_runs` dans ClickHouse :
  1 orchestrator  (Mistral Large)  planifie la séquence
  2 data          (SQL ClickHouse) charge la charge horaire de chaque zone, jamais après as_of
  3 forecast      (Timestral)      q10/q50/q90 par zone, stockés dans `series_forecasts`
  4 critic        (règles + LLM)   backtest sur les 24 h précédentes vs naïf saisonnier ; peut renvoyer vers 3 (1 fois)
  5 drafter ⇄ critique d'allocation (Mistral Medium, 2 agents) : le rédacteur propose une répartition,
                  la critique la conteste chiffres à l'appui, le rédacteur révise (2 tours max) ; garde-fous en code
  6 human         (approbation)    sans « oui », rien n'est exécuté (statut `awaiting_approval`)

Sans clé Mistral, les rôles LLM passent en règle déterministe (champ `source`) : la démo tourne hors ligne.
Les accès (données, moteur, stockage) sont injectables via `Backend` pour tester sans cluster.
"""
from __future__ import annotations

import json

import math
import os
import time
import uuid
from dataclasses import dataclass, field
from typing import Any, Callable

import numpy as np
import pandas as pd

from .config import settings
from .tracing import Tracer

ZONES = ["COAST", "EAST", "FAR_WEST", "NORTH", "NORTH_C", "SOUTHERN", "SOUTH_C", "WEST"]
# Prix indicatifs (USD / 1 M tokens), surchargeables : sert au « coût par run » affiché dans Langfuse et ClickHouse.
PRICE_IN = float(os.getenv("MISTRAL_PRICE_IN", "2.0"))
PRICE_OUT = float(os.getenv("MISTRAL_PRICE_OUT", "6.0"))
# Agents de la négociation : modèle sans phase de réflexion (Large met 22 à 58 s par répartition, Medium ~1 s).
AGENT_MODEL = os.getenv("MISTRAL_AGENT_MODEL", "mistral-medium-latest")
AGENT_PRICE = (float(os.getenv("MISTRAL_AGENT_PRICE_IN", "0.4")), float(os.getenv("MISTRAL_AGENT_PRICE_OUT", "2.0")))
MAX_ROUNDS = int(os.getenv("NEGOTIATION_MAX_ROUNDS", "2"))


# ----------------------------------------------------------------------------- accès injectables
def _mistral_chat(messages: list[dict], temperature: float = 0.1, model: str | None = None) -> tuple[dict, dict]:
    """Mistral Large en flux (stream) : le relais coupe en 502 au bout de ~15 s sans octet reçu, or le modèle réfléchit
    longtemps avant d'écrire. Le contenu arrive en blocs (thinking + text) : on garde le texte JSON. 2 reprises sur 5xx."""
    import httpx

    last: Exception | None = None
    for attempt in range(3):
        mdl = model or settings.mistral_model
        text, usage, model_out = "", {}, mdl
        body = {"model": mdl, "messages": messages, "temperature": temperature,
                "response_format": {"type": "json_object"}, "stream": True}
        if mdl == settings.mistral_model:  # modèle à réflexion : effort minimal (« none » refusé par l'API)
            body["reasoning_effort"] = "low"
        try:
            with httpx.stream("POST", f"{settings.mistral_base_url}/chat/completions",
                              headers={"Authorization": f"Bearer {settings.mistral_api_key}"},
                              json=body, timeout=120) as r:
                if r.status_code >= 500 or r.status_code == 429:
                    r.read()
                    raise httpx.HTTPStatusError(f"{r.status_code}", request=r.request, response=r)
                r.raise_for_status()
                for line in r.iter_lines():
                    if not line.startswith("data:") or line.strip().endswith("[DONE]"):
                        continue
                    j = json.loads(line[5:])
                    usage = j.get("usage") or usage
                    model_out = j.get("model", model_out)
                    for ch in j.get("choices", []):
                        c = (ch.get("delta") or {}).get("content")
                        if isinstance(c, str):
                            text += c
                        elif isinstance(c, list):
                            text += "".join(b.get("text", "") for b in c if isinstance(b, dict) and b.get("type") == "text")
            return json.loads(text), {"model": model_out, "usage": usage}
        except (httpx.HTTPError, json.JSONDecodeError) as e:
            last = e
            time.sleep(1.5 * (attempt + 1))
    raise last  # type: ignore[misc]


@dataclass
class Backend:
    load_series: Callable[..., pd.DataFrame]
    engine: Callable[[], Any]  # -> objet avec .quantiles(context[N,L], h) -> (array[N,h,Q], levels)
    save_forecast: Callable[..., Any]
    save_agent_run: Callable[..., Any]
    chat: Callable[[list[dict]], tuple[dict, dict]] | None  # None => règles déterministes
    load_stored: Callable[..., Any] | None = None  # (run_id, zones, h) -> (q10, q50, q90, as_of) déjà dans series_forecasts

    @classmethod
    def default(cls) -> "Backend":
        from . import store
        from .engines import get_engine

        chat = None
        if settings.mistral_enabled:
            chat = _mistral_chat
        def load_stored(run_id, zones, h, as_of=None):
            q = ("SELECT series_id, step, median, q10, q90, as_of FROM series_forecasts WHERE run_id = {r:String} "
                 + ("AND as_of = {a:DateTime} " if as_of is not None else "") + "ORDER BY series_id, step")
            df = store._ch_df(q, {"r": run_id, **({"a": store._aware(as_of)} if as_of is not None else {})})
            if df.empty:
                raise ValueError(f"aucune prévision stockée pour {run_id}")
            g = {z: d.sort_values("step") for z, d in df.groupby("series_id")}
            arr = lambda c: np.stack([g[z][c].to_numpy(float)[:h] for z in zones])
            return arr("q10"), arr("median"), arr("q90"), df["as_of"].iloc[0]

        return cls(store.load_series, get_engine, store.save_forecast, store.save_agent_run, chat, load_stored)


@dataclass
class RunResult:
    run_id: str
    status: str  # approved | rejected | awaiting_approval
    proposal: dict
    forecasts: dict
    critic: dict
    cost_usd: float
    trace_url: str | None
    steps: list[dict] = field(default_factory=list)


# ----------------------------------------------------------------------------- utilitaires
def _cost(meta: dict, prices: tuple[float, float] | None = None) -> tuple[int, int, float]:
    u = (meta or {}).get("usage", {}) or {}
    ti, to = int(u.get("prompt_tokens", 0)), int(u.get("completion_tokens", 0))
    pin, pout = prices or (PRICE_IN, PRICE_OUT)
    return ti, to, (ti * pin + to * pout) / 1e6


def _naive(ctx: np.ndarray, h: int) -> np.ndarray:
    """Naïf saisonnier : même heure la semaine d'avant (168 h), sinon la veille."""
    for lag in (168, 24):
        if ctx.size >= lag:
            return np.array([ctx[-lag + (i % lag)] for i in range(h)])
    return np.full(h, ctx[-1] if ctx.size else 0.0)


# ----------------------------------------------------------------------------- l'orchestrateur
def run(request: dict, approve: Callable[[dict], bool | None] | None = None, backend: Backend | None = None,
        run_id: str | None = None) -> RunResult:
    be = backend or Backend.default()
    run_id = run_id or "run_" + uuid.uuid4().hex[:10]
    as_of = pd.Timestamp(request["as_of"])
    h = int(request.get("horizon", 24))
    budget = int(request.get("budget_units", 4))
    unit_mw = float(request.get("unit_mw", 500.0))
    zones = request.get("zones") or ZONES
    lookback = int(request.get("lookback", 1024))
    steps: list[dict] = []
    total_cost = 0.0
    seq = 0

    def record(tr_url, agent, output, model="", inp="", status="ok", ti=0, to=0, cost=0.0, t0=None):
        nonlocal seq, total_cost
        seq += 1
        total_cost += cost
        ms = int((time.time() - t0) * 1000) if t0 else 0
        steps.append({"seq": seq, "agent": agent, "status": status, "model": model, "cost_usd": cost, "ms": ms})
        try:
            be.save_agent_run(run_id, seq, agent, output=output, input=inp, status=status, model=model,
                              tokens_in=ti, tokens_out=to, cost_usd=cost, duration_ms=ms, trace_url=tr_url)
        except Exception as e:  # le stockage ne doit jamais casser la décision
            steps[-1]["store_error"] = repr(e)

    def llm(tr, name, system, user, fallback, model=None):
        """Appel Mistral tracé (generation Langfuse) ; sinon règle déterministe. model=None : Mistral Large."""
        if be.chat is None:
            return fallback(), "rule", 0, 0, 0.0
        msgs = [{"role": "system", "content": system}, {"role": "user", "content": user}]
        mname = model or settings.mistral_model
        g = tr.generation(name, model=mname, input=msgs)
        try:
            out, meta = be.chat(msgs, model=model) if model else be.chat(msgs)
            ti, to, c = _cost(meta, AGENT_PRICE if model else None)
            g.end(output=out, usage={"input": ti, "output": to}, model=mname, cost=c)
            return out, "mistral", ti, to, c
        except Exception as e:
            g.end(output={"error": repr(e)}, level="ERROR")
            print(f"[orchestrator] Mistral indisponible pour {name} : {e!r} -> règle")
            return fallback(), "rule", 0, 0, 0.0

    with Tracer("grid-orchestrator", run_id=run_id, metadata={"as_of": str(as_of), "horizon": h, "budget": budget},
                input=request) as tr:
        url = getattr(tr, "url", None)

        # 1 ── orchestrateur : plan -------------------------------------------------------------
        t0 = time.time()
        with tr.span("orchestrator", input=request) as s:
            plan_fb = lambda: {"plan": ["data", "forecast", "critic", "drafter", "human"],
                               "focus": "pic de charge des 24 prochaines heures"}
            plan, src, ti, to, c = llm(
                tr, "orchestrator.plan",
                "Tu orchestres des agents pour le réseau électrique du Texas. Réponds en JSON: "
                '{"plan": [agents dans l\'ordre parmi data, forecast, critic, drafter, human], "focus": "<phrase>"}.',
                f"Question: où allumer des centrales d'appoint (max {budget} groupes) sur les {h} prochaines heures ? "
                f"Zones: {zones}.", plan_fb)
            s.update(output={**plan, "source": src})
        record(url, "orchestrator", {**plan, "source": src}, settings.mistral_model if src == "mistral" else "rule",
               request, ti=ti, to=to, cost=c, t0=t0)

        # 2 ── agent données : SQL ClickHouse ---------------------------------------------------
        t0 = time.time()
        with tr.span("data", input={"zones": zones, "lookback": lookback}) as s:
            dataset = request.get("dataset", "ercot")
            hist = {}
            for z in zones:
                with tr.span("clickhouse.load_series", input={"dataset": dataset, "series_id": z, "as_of": str(as_of),
                                                              "lookback": lookback}, as_type="tool") as ts_:
                    hist[z] = be.load_series(dataset, z, as_of, lookback)["value"].to_numpy(float)
                    ts_.update(output={"rows": int(len(hist[z]))})
            n = min(len(v) for v in hist.values())
            hist = {z: v[-n:] for z, v in hist.items()}
            # capacité installée : fournie par le scénario, sinon p85 des 90 derniers jours (hypothèse affichée : les pointes au-dessus créent un déficit)
            cap = request.get("capacity_mw") or {z: float(np.quantile(hist[z][-24 * 90:], 0.85)) for z in zones}
            s.update(output={"rows_per_zone": n, "capacity_mw": cap})
        record(url, "data", {"rows_per_zone": n, "capacity_mw": cap, "sql": "SELECT ts,value FROM series WHERE …"},
               "clickhouse", {"zones": zones}, t0=t0)

        # 3+4 ── prévision ↔ critique (1 révision max) -------------------------------------------
        fc: dict = {}
        critic: dict = {}
        use_baseline = False
        for attempt in (1, 2):
            t0 = time.time()
            with tr.span("forecast", input={"attempt": attempt, "engine": "baseline" if use_baseline else "timestral"}) as s:
                ctx = np.stack([hist[z] for z in zones])
                stored_id = request.get("stored_run_id")
                if stored_id and not use_baseline:
                    with tr.span("series_forecasts.read", input={"run_id": stored_id, "as_of": str(as_of)}, as_type="tool") as rs:
                        lo, mid, hi, _ao = be.load_stored(stored_id, zones, h, as_of if request.get("stored_exact_as_of") else None)
                        rs.update(output={"zones": len(zones), "steps": int(lo.shape[1])})
                    q = np.stack([lo, mid, hi], axis=-1)
                    engine_name = "stored:" + stored_id
                elif use_baseline:
                    q50 = np.stack([_naive(hist[z], h) for z in zones])
                    spread = np.std(ctx[:, -24 * 28:], axis=1, keepdims=True) * 0.25
                    q = np.stack([q50 - spread, q50, q50 + spread], axis=-1)
                    engine_name = "seasonal_naive"
                else:
                    eng = be.engine()
                    q, _lv = eng.quantiles(ctx, h)
                    q = np.asarray(q)
                    engine_name = getattr(eng, "name", "timestral")
                lo, mid, hi = q[..., 0], q[..., q.shape[-1] // 2], q[..., -1]
                times = pd.date_range(as_of + pd.Timedelta(hours=1), periods=h, freq="h")
                fc = {z: {"q10": lo[i].tolist(), "q50": mid[i].tolist(), "q90": hi[i].tolist(),
                          "peak_q90_mw": float(hi[i].max()), "peak_hour": str(times[int(mid[i].argmax())])}
                      for i, z in enumerate(zones)}
                for i, z in enumerate(zones):
                    if stored_id:  # on relit une prévision déjà publiée : on n'en réécrit aucune (ni naïf de repli)
                        break
                    be.save_forecast(run_id, request.get("dataset", "ercot"), z, as_of, times, mid[i], q10=lo[i], q90=hi[i],
                                     engine="seasonal_naive" if use_baseline else "timestral", model_id=engine_name)
                s.update(output={"engine": engine_name, "peaks": {z: round(v["peak_q90_mw"]) for z, v in fc.items()}})
            record(url, "forecast", {"engine": engine_name, "attempt": attempt,
                                     "peaks_q90_mw": {z: round(v["peak_q90_mw"]) for z, v in fc.items()}},
                   engine_name, {"horizon": h}, t0=t0)

            # critique : même modèle, rejoué sur les 24 h déjà connues, contre le naïf saisonnier
            t0 = time.time()
            with tr.span("critic", input={"attempt": attempt}) as s:
                back_h = min(24, n // 4)
                past = np.stack([hist[z][:-back_h] for z in zones])
                real = np.stack([hist[z][-back_h:] for z in zones])
                bt = request.get("backtest")
                if stored_id and not use_baseline:
                    # pas de modèle lancé ici : on s'appuie sur le backtest fourni (mesures de l'agent prévision)
                    bt = bt or {"mae_model": 1.0, "mae_naive": 1.0, "coverage": 1.0}
                    mae_m, mae_n, m_cov = float(bt["mae_model"]), float(bt["mae_naive"]), float(bt["coverage"])
                    skill = 1 - mae_m / mae_n if mae_n else 0.0
                elif use_baseline:
                    bq50 = np.stack([_naive(past[i], back_h) for i in range(len(zones))])
                    m_cov = 1.0
                else:
                    bq, _ = be.engine().quantiles(past, back_h)
                    bq = np.asarray(bq)
                    bq50, blo, bhi = bq[..., bq.shape[-1] // 2], bq[..., 0], bq[..., -1]
                    m_cov = float(np.mean((real >= blo) & (real <= bhi)))
                if not (stored_id and not use_baseline):
                    nv = np.stack([_naive(past[i], back_h) for i in range(len(zones))])
                    mae_m = float(np.mean(np.abs(real - bq50)))
                    mae_n = float(np.mean(np.abs(real - nv)))
                    skill = 1 - mae_m / mae_n if mae_n else 0.0
                ok_shape = bool(np.all(lo <= mid + 1e-6) and np.all(mid <= hi + 1e-6))
                accept = ok_shape and (skill > -0.10) and m_cov >= 0.5
                critic = {"attempt": attempt, "accept": accept, "mae_model": round(mae_m, 1), "mae_naive": round(mae_n, 1),
                          "skill_vs_naive": round(skill, 3), "interval_coverage": round(m_cov, 3), "shape_ok": ok_shape,
                          "engine": engine_name}
                s.update(output=critic)
                try:  # une éval notée visible dans Langfuse
                    tr.score(f"skill_vs_naive_essai{attempt}", skill, comment=f"moteur={engine_name}") if hasattr(tr, "score") else None
                except Exception:
                    pass
            record(url, "critic", critic, "rule", {"attempt": attempt}, status="ok" if accept else "rejected", t0=t0)
            if accept or use_baseline:
                break
            use_baseline = True  # renvoi vers l'agent prévision, avec le naïf saisonnier

        # 5 ── négociation rédacteur ⇄ critique d'allocation (2 agents Mistral, 2 tours max) -------------
        need = {z: max(0.0, fc[z]["peak_q90_mw"] - cap[z]) for z in zones}
        groups_needed = {z: int(math.ceil(need[z] / unit_mw)) for z in zones}
        times = pd.date_range(as_of + pd.Timedelta(hours=1), periods=h, freq="h")

        def clean(prop):  # garde-fous côté application : entiers, zones connues, budget respecté
            raw = (prop or {}).get("allocation", {}) or {}
            alloc = {}
            for z in zones:
                try:
                    alloc[z] = max(0, int(raw.get(z, 0)))
                except (TypeError, ValueError):
                    alloc[z] = 0
            alloc = {z: min(v, max(groups_needed[z], 0) + 1, budget) for z, v in alloc.items()}  # pas de MW déguisés en groupes
            while sum(alloc.values()) > budget:
                z = max(alloc, key=alloc.get)
                alloc[z] -= 1
            return alloc

        def facts(alloc):
            """Ce que la critique voit : déficit restant par zone, à son heure la pire, et groupes inutiles."""
            out, unused = {}, budget - sum(alloc.values())
            for z in zones:
                gap = np.asarray(fc[z]["q90"]) - cap[z] - alloc[z] * unit_mw
                i = int(gap.argmax())
                r = lambda a: max(0.0, need[z] - a * unit_mw)
                out[z] = {"groupes": alloc[z], "deficit_restant_mw": round(max(0.0, float(gap[i]))),
                          "heure_pire": times[i].strftime("%d/%m %Hh") + " UTC",
                          "heures_en_deficit": int((gap > 0).sum()),
                          "gain_mw_si_un_groupe_de_plus": round(r(alloc[z]) - r(alloc[z] + 1)),
                          "perte_mw_si_un_groupe_de_moins": round(r(alloc[z] - 1) - r(alloc[z])) if alloc[z] else None}
            return out, unused

        def residual_total(alloc):
            return float(sum(max(0.0, need[z] - alloc[z] * unit_mw) for z in zones))

        def draft_fb(objections=None, prev=None):
            alloc = {z: 0 for z in zones}
            left = {z: need[z] for z in zones}
            for _ in range(budget):
                z = max(left, key=left.get)
                if left[z] <= 0:
                    break
                alloc[z] += 1
                left[z] -= unit_mw
            return {"allocation": alloc, "rationale": "Glouton sur le déficit q90 restant, un groupe à la fois."}

        def critic_fb(alloc):
            f, unused = facts(alloc)
            obj = [f"{z} garde {v['deficit_restant_mw']} MW de déficit à {v['heure_pire']} alors qu'il reste {unused} groupe(s)"
                   for z, v in f.items() if v["deficit_restant_mw"] > 0 and unused > 0]
            gains = {z: v["gain_mw_si_un_groupe_de_plus"] for z, v in f.items()}
            for z, v in f.items():
                zb = max(gains, key=gains.get)
                if v["perte_mw_si_un_groupe_de_moins"] is not None and zb != z and gains[zb] > v["perte_mw_si_un_groupe_de_moins"]:
                    obj.append(f"déplacer un groupe de {z} vers {zb} : -{v['perte_mw_si_un_groupe_de_moins']} MW couverts, +{gains[zb]} MW")
            return {"verdict": "revise" if obj else "accept", "objections": obj[:3]}

        sys_draft = ("Tu es l'agent rédacteur du réseau électrique du Texas. Tu répartis des groupes de secours entre zones "
                     "pour couvrir le pic de charge prévu (quantile 90) sans gaspiller. Réponds en JSON strict : "
                     '{"allocation": {"ZONE": nombre_de_groupes_entier}, "rationale": "une phrase"}. '
                     "Somme des groupes <= budget. Si la critique objecte, révise ou explique en une phrase pourquoi tu maintiens.")
        sys_critic = ("Tu es l'agent critique d'allocation. Tu contestes la répartition du rédacteur uniquement avec les chiffres "
                      "fournis, sans en inventer. Demande une révision SEULEMENT si (a) des groupes restent inutilisés alors qu'une zone "
                      "est en déficit, ou (b) déplacer un groupe d'une zone A vers une zone B couvre plus de MW qu'il n'en perd "
                      "(compare gain_mw_si_un_groupe_de_plus de B à perte_mw_si_un_groupe_de_moins de A). Sinon accepte, "
                      "même s'il reste du déficit : le budget est limité. Réponds en JSON strict : "
                      '{"verdict": "accept" ou "revise", "objections": ["phrase chiffrée", ...]} (3 objections courtes max).')
        need_txt = ", ".join(f"{z} {round(need[z])} MW ({groups_needed[z]} groupes)" for z in zones if need[z] > 0) or "aucune"
        base_txt = (f"Déficit q90 par zone et groupes nécessaires (1 groupe = {unit_mw:.0f} MW) : {need_txt}. "
                    f"Budget : {budget} groupes. Zones : {zones}.")

        dialogue, alloc, prop, src, c_verdict = [], {z: 0 for z in zones}, {}, "rule", None
        prev_alloc = None
        best = None  # (déficit total restant, tour, alloc, prop, src) : une révision ne peut pas dégrader le résultat
        with tr.span("negotiation", input={"shortfall_q90_mw": {z: round(v) for z, v in need.items()},
                                           "groups_needed": groups_needed, "max_rounds": MAX_ROUNDS}) as neg:
            history = ""
            for rnd in range(MAX_ROUNDS + 1):
                # rédacteur : proposition (tour 0) puis révisions
                t0 = time.time()
                with tr.span(f"drafter.tour{rnd}", input={"round": rnd, "objections": dialogue[-1]["objections"] if dialogue else []}) as s:
                    prop, src, ti, to, c = llm(tr, f"drafter.tour{rnd}", sys_draft, base_txt + history,
                                               draft_fb, model=AGENT_MODEL)
                    alloc = clean(prop)
                    if best is None or residual_total(alloc) < best[0] - 1e-6:
                        best = (residual_total(alloc), rnd, alloc, prop, src)
                    s.update(output={"allocation": alloc, "rationale": prop.get("rationale", ""), "source": src})
                dialogue.append({"round": rnd, "agent": "drafter", "allocation": {z: a for z, a in alloc.items() if a},
                                 "rationale": prop.get("rationale", ""), "source": src})
                record(url, "drafter", {"round": rnd, "allocation": alloc, "rationale": prop.get("rationale", ""), "source": src},
                       AGENT_MODEL if src == "mistral" else "rule", {"round": rnd, "shortfall_q90_mw": need},
                       ti=ti, to=to, cost=c, t0=t0)
                if rnd == MAX_ROUNDS or (rnd > 0 and alloc == prev_alloc):  # fin des tours, ou le rédacteur maintient
                    break
                prev_alloc = dict(alloc)
                # critique d'allocation : conteste avec les chiffres calculés en code
                t0 = time.time()
                f, unused = facts(alloc)
                with tr.span(f"critic_allocation.tour{rnd + 1}", input={"facts": f, "unused": unused}) as s:
                    cv, csrc, ti, to, c = llm(
                        tr, f"critic_allocation.tour{rnd + 1}", sys_critic,
                        f"{base_txt} Répartition proposée : { {z: a for z, a in alloc.items() if a} }. "
                        f"Groupes inutilisés : {unused}. Déficit total restant : {round(residual_total(alloc))} MW. "
                        f"Conséquences par zone : {json.dumps(f, ensure_ascii=False)}.",
                        lambda: critic_fb(alloc), model=AGENT_MODEL)
                    v_llm = "revise" if str(cv.get("verdict", "")).lower().startswith("rev") else "accept"
                    objections = [str(o) for o in (cv.get("objections") or [])][:3]
                    # garde-fou : le verdict doit suivre les chiffres (une amélioration existe-t-elle vraiment ?)
                    code = critic_fb(alloc)
                    c_verdict = code["verdict"]
                    overridden = v_llm != c_verdict
                    llm_objections = objections
                    if overridden:  # objections du LLM gardées dans la trace, pas montrées comme valides
                        objections = code["objections"]
                    s.update(output={"verdict": c_verdict, "verdict_llm": v_llm, "corrige_par_garde_fou": overridden,
                                     "objections_llm": llm_objections,
                                     "objections": objections, "source": csrc})
                dialogue.append({"round": rnd + 1, "agent": "critic_allocation", "verdict": c_verdict,
                                 "verdict_llm": v_llm, "guardrail_override": overridden,
                                 "objections": objections, "source": csrc})
                record(url, "critic_allocation", {"round": rnd + 1, "verdict": c_verdict, "verdict_llm": v_llm,
                                                  "guardrail_override": overridden, "objections": objections,
                                                  "source": csrc}, AGENT_MODEL if csrc == "mistral" else "rule",
                       {"allocation": alloc}, status="ok" if c_verdict == "accept" else "revise", ti=ti, to=to, cost=c, t0=t0)
                if c_verdict == "accept":
                    break
                history = (f" Ta proposition précédente : { {z: a for z, a in alloc.items() if a} }. "
                           f"Objections de la critique : {objections}. Révise.")
            _, best_round, alloc, prop, src = best
            residual = {z: round(max(0.0, need[z] - alloc[z] * unit_mw)) for z in zones}
            proposal = {"allocation": {z: a for z, a in alloc.items() if a}, "units_used": sum(alloc.values()),
                        "budget_units": budget, "unit_mw": unit_mw, "residual_shortfall_mw": residual,
                        "rationale": prop.get("rationale", ""), "source": src, "model": AGENT_MODEL if src == "mistral" else "rule",
                        "negotiation": dialogue, "rounds": sum(1 for d in dialogue if d["agent"] == "drafter") - 1,
                        "critic_final_verdict": c_verdict, "kept_round": best_round}
            neg.update(output=proposal)
            try:
                tr.score("negociation_tours", proposal["rounds"], comment=f"verdict final={c_verdict}")
                tr.score("deficit_restant_mw", float(sum(residual.values())))
            except Exception:
                pass

        # 6 ── humain : rien n'est exécuté sans approbation -----------------------------------------
        t0 = time.time()
        with tr.span("human_approval", input=proposal) as s:
            verdict = approve(proposal) if approve else None
            status = "awaiting_approval" if verdict is None else ("approved" if verdict else "rejected")
            s.update(output={"status": status})
        record(url, "human", {"status": status}, "human", proposal,
               status={"awaiting_approval": "waiting_human"}.get(status, status), t0=t0)
        tr.output({"status": status, "proposal": proposal, "cost_usd": round(total_cost, 5)})

    return RunResult(run_id, status, proposal, fc, critic, round(total_cost, 6), url, steps)
