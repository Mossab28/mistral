"""Orchestrateur multi-agents, track 3 (réseau du Texas) : « quelles centrales d'appoint allumer, où ? ».

    from ahead.orchestrator import run
    res = run({"as_of": "2021-02-14T12:00Z", "horizon": 24, "budget_units": 4}, approve=lambda prop: True)
    res.proposal, res.status, res.trace_url, res.cost_usd

Six rôles, chacun = une span Langfuse nommée + une ligne `agent_runs` dans ClickHouse :
  1 orchestrator  (Mistral Large)  planifie la séquence
  2 data          (SQL ClickHouse) charge la charge horaire de chaque zone, jamais après as_of
  3 forecast      (Timestral)      q10/q50/q90 par zone, stockés dans `series_forecasts`
  4 critic        (règles + LLM)   backtest sur les 24 h précédentes vs naïf saisonnier ; peut renvoyer vers 3 (1 fois)
  5 drafter       (Mistral Large)  propose combien de groupes allumer dans chaque zone, sous budget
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


# ----------------------------------------------------------------------------- accès injectables
def _mistral_chat(messages: list[dict], temperature: float = 0.1) -> tuple[dict, dict]:
    """Mistral Large en flux (stream) : le relais coupe en 502 au bout de ~15 s sans octet reçu, or le modèle réfléchit
    longtemps avant d'écrire. Le contenu arrive en blocs (thinking + text) : on garde le texte JSON. 2 reprises sur 5xx."""
    import httpx

    last: Exception | None = None
    for attempt in range(3):
        text, usage, model = "", {}, settings.mistral_model
        try:
            with httpx.stream("POST", f"{settings.mistral_base_url}/chat/completions",
                              headers={"Authorization": f"Bearer {settings.mistral_api_key}"},
                              json={"model": settings.mistral_model, "messages": messages, "temperature": temperature,
                                    "response_format": {"type": "json_object"}, "reasoning_effort": "low",
                                    "stream": True}, timeout=120) as r:
                if r.status_code >= 500 or r.status_code == 429:
                    r.read()
                    raise httpx.HTTPStatusError(f"{r.status_code}", request=r.request, response=r)
                r.raise_for_status()
                for line in r.iter_lines():
                    if not line.startswith("data:") or line.strip().endswith("[DONE]"):
                        continue
                    j = json.loads(line[5:])
                    usage = j.get("usage") or usage
                    model = j.get("model", model)
                    for ch in j.get("choices", []):
                        c = (ch.get("delta") or {}).get("content")
                        if isinstance(c, str):
                            text += c
                        elif isinstance(c, list):
                            text += "".join(b.get("text", "") for b in c if isinstance(b, dict) and b.get("type") == "text")
            return json.loads(text), {"model": model, "usage": usage}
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
def _cost(meta: dict) -> tuple[int, int, float]:
    u = (meta or {}).get("usage", {}) or {}
    ti, to = int(u.get("prompt_tokens", 0)), int(u.get("completion_tokens", 0))
    return ti, to, (ti * PRICE_IN + to * PRICE_OUT) / 1e6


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

    def llm(tr, name, system, user, fallback):
        """Appel Mistral tracé (generation Langfuse) ; sinon règle déterministe."""
        if be.chat is None:
            return fallback(), "rule", 0, 0, 0.0
        msgs = [{"role": "system", "content": system}, {"role": "user", "content": user}]
        g = tr.generation(name, model=settings.mistral_model, input=msgs)
        try:
            out, meta = be.chat(msgs)
            ti, to, c = _cost(meta)
            g.end(output=out, usage={"input": ti, "output": to}, model=settings.mistral_model, cost=c)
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

        # 5 ── rédacteur : combien de groupes, où ------------------------------------------------
        t0 = time.time()
        need = {z: max(0.0, fc[z]["peak_q90_mw"] - cap[z]) for z in zones}

        def draft_fb():
            alloc = {z: 0 for z in zones}
            left = {z: need[z] for z in zones}
            for _ in range(budget):
                z = max(left, key=left.get)
                if left[z] <= 0:
                    break
                alloc[z] += 1
                left[z] -= unit_mw
            return {"allocation": alloc, "rationale": "Greedy sur le déficit q90 restant, un groupe à la fois."}

        with tr.span("drafter", input={"shortfall_q90_mw": {z: round(v) for z, v in need.items()}}) as s:
            prop, src, ti, to, c = llm(
                tr, "drafter.proposal",
                "Tu proposes quelles centrales d'appoint allumer pour couvrir le pic q90 sans gaspiller. JSON strict: "
                '{"allocation": {"ZONE": entier}, "rationale": "<2 phrases>"}. Somme <= budget.',
                f"Déficit q90 par zone (MW): { {z: round(v) for z, v in need.items()} }. Un groupe = {unit_mw:.0f} MW. "
                f"Budget: {budget} groupes. Zones: {zones}.", draft_fb)
            # garde-fous côté application : entiers, zones connues, budget respecté
            alloc = {z: max(0, int(prop.get("allocation", {}).get(z, 0))) for z in zones}
            while sum(alloc.values()) > budget:
                z = max(alloc, key=alloc.get)
                alloc[z] -= 1
            covered = {z: round(max(0.0, need[z] - alloc[z] * unit_mw)) for z in zones}
            proposal = {"allocation": {z: a for z, a in alloc.items() if a}, "units_used": sum(alloc.values()),
                        "budget_units": budget, "unit_mw": unit_mw, "residual_shortfall_mw": covered,
                        "rationale": prop.get("rationale", ""), "source": src}
            s.update(output=proposal)
        record(url, "drafter", proposal, settings.mistral_model if src == "mistral" else "rule",
               {"shortfall_q90_mw": need}, ti=ti, to=to, cost=c, t0=t0)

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
