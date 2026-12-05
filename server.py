"""API de démo. Lancer :  .venv/bin/uvicorn server:app --host 0.0.0.0 --port $PORT"""
from __future__ import annotations

import json
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from ahead.config import settings
from ahead.contracts import Mode
from ahead.replay import RUNS, announcement_for, history_payload, load_actuals, run_replay, scenarios

app = FastAPI(title="Ahead of Time")

# ---- Données Texas (ClickHouse) : scénarios, scores, runs, stats, secours — bloc ajouté, ne rien mettre ailleurs ----
import time as _time

import pandas as _pd

from ahead.data import _ch_df, ch_client


def _records(df: _pd.DataFrame) -> list[dict]:
    """DataFrame -> liste de dicts sans NaN (NaN n'est pas du JSON valide : la route renverrait une erreur 500)."""
    return [{k: (None if isinstance(v, float) and v != v else v) for k, v in row.items()}
            for row in df.astype(object).to_dict("records")]


def _grid_scenarios() -> list[dict]:
    return _records(_ch_df("SELECT toString(date) AS date, title, kind, why FROM grid_scenarios FINAL ORDER BY date", {}))


def _grid_scores(date: str) -> list[dict]:
    return _records(_ch_df("SELECT model_id, zone, points, mae_mw, mape_pct, dans_fourchette_pct FROM forecast_scores "
                           "WHERE day = {d:Date} ORDER BY model_id, zone", {"d": _pd.Timestamp(date).date()}))


def _grid_runs(limit: int = 10) -> list[dict]:
    # mêmes champs que la vue run_summary, plus le lien de la trace Langfuse et la décision humaine (vide si aucune)
    return _records(_ch_df(
        "SELECT run_id, count() AS etapes, groupArray(agent) AS agents, argMax(status, seq) AS dernier_statut, "
        "sum(tokens_in + tokens_out) AS tokens, round(sum(cost_usd), 4) AS cout_usd, sum(duration_ms) AS duree_ms, "
        "toString(min(created_at)) AS debut, anyIf(trace_url, trace_url != '') AS trace_url, "
        "anyLastIf(toString(status), agent = 'human_decision') AS decision "
        "FROM (SELECT * FROM agent_runs ORDER BY run_id, seq) GROUP BY run_id "
        "ORDER BY min(created_at) DESC LIMIT {n:UInt32}", {"n": limit}))


def _grid_stats() -> dict:
    t = _time.time()
    r = ch_client().query("SELECT dataset, count(), uniqExact(series_id) FROM series GROUP BY dataset ORDER BY dataset")
    return {"datasets": [{"dataset": d, "rows": int(n), "series": int(s)} for d, n, s in r.result_rows],
            "rows_total": int(sum(x[1] for x in r.result_rows)),
            "ms": round(1000 * (_time.time() - t)), "rows_read": int(r.summary.get("read_rows", 0))}


# Secours hors ligne : si ClickHouse ne répond pas, ces routes répondent à partir de data/grid/*.json
# (les mêmes fichiers que le secours de /api/grid/day), avec l'en-tête X-Source: fichier de secours.
_SCENARIOS_SECOURS = [
    {"date": "2019-08-12", "title": "Canicule record", "kind": "canicule",
     "why": "Record de consommation du Texas : 74 666 MW à 17 h."},
    {"date": "2020-05-12", "title": "Journée ordinaire", "kind": "calme",
     "why": "Temps doux, pic à 46 262 MW : la journée témoin."},
    {"date": "2021-02-15", "title": "Tempête de février 2021", "kind": "froid",
     "why": "Vague de froid : la consommation chute de 66 271 à 44 100 MW, coupures tournantes."},
]


def _grid_file(date: str) -> dict | None:
    f = settings.data_dir / "grid" / f"{Path(str(date)).name}.json"
    return json.loads(f.read_text()) if f.exists() else None


def _scores_secours(date: str) -> list[dict]:
    """Mêmes colonnes que forecast_scores, recalculées depuis le fichier de la journée (réel contre prévision)."""
    day = _grid_file(date)
    out = []
    for z in (day or {}).get("zones", []):
        fc, act = z.get("forecast") or {}, z.get("actual") or {}
        real = dict(zip(act.get("ts", []), act.get("value", [])))
        pts = [(real[t], m, lo, hi) for t, m, lo, hi in
               zip(fc.get("ts", []), fc.get("median", []), fc.get("q10", []), fc.get("q90", []))
               if real.get(t) is not None and m is not None]
        if not pts:
            continue
        n = len(pts)
        band = [(r, lo, hi) for r, _, lo, hi in pts if lo is not None and hi is not None]
        out.append({"model_id": z.get("model_id"), "zone": z.get("zone"), "points": n,
                    "mae_mw": round(sum(abs(r - m) for r, m, _, _ in pts) / n, 1),
                    "mape_pct": round(100 * sum(abs(r - m) / r for r, m, _, _ in pts if r) / n, 2),
                    # pas de fourchette (ex. naïf saisonnier) : None plutôt qu'un faux 0 %
                    "dans_fourchette_pct": round(100 * sum(lo <= r <= hi for r, lo, hi in band) / len(band), 1)
                    if band else None})
    return sorted(out, key=lambda r: (str(r["model_id"]), str(r["zone"])))


def _stats_secours() -> dict:
    per: dict[str, list[int]] = {}
    for f in sorted((settings.data_dir / "grid").glob("*.json")):
        d = json.loads(f.read_text())
        for z in d.get("zones", []):
            n = sum(len((z.get(k) or {}).get("ts", [])) for k in ("history", "actual", "forecast"))
            acc = per.setdefault(d.get("dataset", "?"), [0, 0])
            acc[0] += n
            acc[1] += 1
    ds = [{"dataset": k, "rows": v[0], "series": v[1]} for k, v in sorted(per.items())]
    return {"datasets": ds, "rows_total": sum(x["rows"] for x in ds), "ms": 0, "rows_read": 0,
            "source": "fichier de secours"}


def _grid_call(fn, *args, fallback=None):
    try:
        return fn(*args)
    except Exception as e:
        if fallback is not None:
            try:
                return JSONResponse(fallback(), headers={"X-Source": "fichier de secours"})
            except Exception:
                pass
        raise HTTPException(503, f"ClickHouse indisponible : {e!r}"[:300])


@app.get("/api/grid/scenarios")
def grid_scenarios_route():
    return _grid_call(_grid_scenarios, fallback=lambda: _SCENARIOS_SECOURS)


@app.get("/api/grid/score")
def grid_score_route(date: str = "2021-02-15"):
    return _grid_call(_grid_scores, date, fallback=lambda: _scores_secours(date))


@app.get("/api/grid/runs")
def grid_runs_route(limit: int = 10):
    return _grid_call(_grid_runs, max(1, min(limit, 200)), fallback=lambda: [])


@app.get("/api/grid/stats")
def grid_stats_route():
    return _grid_call(_grid_stats, fallback=_stats_secours)


@app.middleware("http")
async def _grid_day_backup(request, call_next):
    """Secours : si /api/grid/day répond 503 (ClickHouse HS), on sert data/grid/<date>.json s'il existe."""
    resp = await call_next(request)
    if request.url.path == "/api/grid/day" and resp.status_code == 503:
        date = request.query_params.get("date", "2021-02-15")
        backup = settings.data_dir / "grid" / f"{Path(date).name}.json"
        if backup.exists():
            return JSONResponse(json.loads(backup.read_text()) | {"source": "fichier de secours"})
    return resp
# ---- fin du bloc Données Texas ----


@app.on_event("startup")
def _warmup() -> None:
    """Charge Timestral et fait un forecast à blanc en tâche de fond : le 1er clic devant le jury est rapide."""
    import threading

    def go():
        try:
            import os
            if settings.forecast_engine != "baseline" and os.environ.get("WARMUP", "1") != "0":
                from ahead.data import load_history
                from ahead.forecast import forecast, spike_threshold
                s = scenarios()[0]
                c, n = load_history(s["as_of"], s.get("symbol"))
                spike_threshold(s.get("symbol"))
                for m in (Mode.market, Mode.market_news):
                    forecast(c, n, s["as_of"], mode=m)
                print("[warmup] Timestral prêt")
        except Exception as e:
            print(f"[warmup] échec: {e!r}")

    threading.Thread(target=go, daemon=True).start()


WEB = Path(__file__).parent / "web"


class ForecastReq(BaseModel):
    mode: Mode = Mode.market_news


class DecisionReq(BaseModel):
    status: str


_LIVE_MODEL: dict = {"at": 0.0, "model": None}


def _live_timestral_model() -> str | None:
    """Modèle chargé sur le service Timestral GPU (TIMESTRAL_SVC), celui des prévisions en direct. Cache 60 s."""
    import os
    import time
    import urllib.request

    svc = os.environ.get("TIMESTRAL_SVC", "").rstrip("/")
    if not svc:
        return None
    if time.time() - _LIVE_MODEL["at"] < 60:
        return _LIVE_MODEL["model"]
    try:
        with urllib.request.urlopen(f"{svc}/health", timeout=2) as r:
            model = json.loads(r.read()).get("model")
    except Exception:
        model = None
    _LIVE_MODEL.update(at=time.time(), model=model)
    return model


@app.get("/api/health")
def health():
    live = _live_timestral_model()
    return {"ok": True, "data_backend": settings.data_backend, "forecast_engine": settings.forecast_engine,
            # modèle des prévisions en direct (service GPU) ; à défaut, le réglage local du serveur
            "timestral_model": live or settings.timestral_model, "timestral_live": live is not None,
            "timestral_local_model": settings.timestral_model, "mistral": settings.mistral_enabled,
            "mistral_model": settings.mistral_model, "langfuse": settings.langfuse_enabled}


@app.get("/api/scenarios")
def list_scenarios():
    out = []
    for s in scenarios():
        out.append({k: s.get(k) for k in ("id", "title", "symbol", "tz", "as_of", "note")}
                   | {"announcement": announcement_for(s)})
    return out


@app.get("/api/scenarios/{sid}/history")
def history(sid: str):
    try:
        return history_payload(sid)
    except KeyError:
        raise HTTPException(404, "scenario inconnu")


@app.post("/api/scenarios/{sid}/forecast")
def do_forecast(sid: str, req: ForecastReq | None = None):
    req = req or ForecastReq()
    try:
        run = run_replay(sid, mode=req.mode)
    except KeyError:
        raise HTTPException(404, "scenario inconnu")
    if run.status == "error":
        raise HTTPException(500, run.error)
    return JSONResponse(json.loads(run.model_dump_json()))


@app.get("/api/runs/{run_id}/actuals")
def actuals(run_id: str):
    try:
        return load_actuals(run_id)
    except KeyError:
        raise HTTPException(404, "run inconnu ou sans prévision enregistrée")


@app.post("/api/runs/{run_id}/decision")
def decide(run_id: str, req: DecisionReq):
    run = RUNS.get(run_id)
    if run is None or run.decision is None:
        raise HTTPException(404, "run inconnu")
    if req.status not in ("approved", "rejected"):
        raise HTTPException(422, "status = approved | rejected")
    run.decision.status = req.status  # validation humaine : rien n'est exécuté, c'est une simulation
    return JSONResponse(json.loads(run.model_dump_json()))


@app.get("/api/backtest")
def backtest():
    path = settings.var_dir / "backtest.json"
    if not path.exists():
        path = settings.data_dir / "backtest.json"
    if not path.exists():
        raise HTTPException(404, "lancer d'abord: python -m ahead.backtest")
    return json.loads(path.read_text())


@app.get("/api/grid/day")
def grid_day(date: str = "2021-02-15", dataset: str = "ercot"):
    """Track 3 : charge réelle et prévision des 8 zones du Texas pour une journée (lu dans ClickHouse)."""
    from ahead import store

    try:
        out = store.grid_day(date, dataset)
    except Exception as e:
        raise HTTPException(503, f"ClickHouse indisponible : {e!r}"[:300])
    if not out["zones"]:
        raise HTTPException(404, "aucune donnée pour cette date")
    return out


# ---- Timestral en direct (claude-3, décision de Gabriel) : ClickHouse appelle le service GPU par SQL — bloc balisé ----
class LiveIn(BaseModel):
    date: str = "2026-11-20"


@app.post("/api/grid/forecast-live")
def grid_forecast_live(body: LiveIn):
    """Prévision J+1 calculée à l'instant : ClickHouse envoie l'historique à Timestral (GPU) puis écrit la prévision
    dans series_forecasts (ahead/live_forecast.py). Réponse : la journée au format /api/grid/day + run, durée, SQL."""
    from ahead import live_forecast as lf

    try:
        r = lf.run(body.date)
        day = lf.day_payload(body.date, r["run_id"])
    except ValueError as e:
        raise HTTPException(400, f"date invalide : {e}"[:200])
    except Exception as e:  # base, tunnel ou machine GPU indisponible : réponse propre, le jeu garde la prévision stockée
        raise HTTPException(503, f"Timestral en direct indisponible : {e!r}"[:300])
    return day | {"live": {k: v for k, v in r.items()}}


# ---- Pages : / ouvre le jeu Texas (mockup/), l'ancienne page bourse reste sur /nvda/ ----
GAME = Path(__file__).parent / "mockup"
HOME = "/jeu/sim-carte.html"  # page ouverte en premier devant le jury ; validation humaine : /jeu/sim-valider.html


@app.get("/")
def root():
    from fastapi.responses import RedirectResponse

    if (GAME / Path(HOME).name).exists():
        return RedirectResponse(HOME)
    return RedirectResponse("/nvda/") if WEB.exists() else JSONResponse({"ok": True, "hint": "voir /docs"})


# ---- Orchestrateur multi-agents (claude-8) : le jeu lance une journée, l'humain approuve — bloc balisé ----
class OrchestrateIn(BaseModel):
    date: str = "2026-11-17"
    budget_units: int = 4
    unit_mw: float = 500.0
    live: bool = True  # les agents lisent la prévision Timestral calculée en direct (repli : run stocké)


class ApproveIn(BaseModel):
    run_id: str
    approved: bool


# jour -> (dataset, run de prévision déjà stocké). Hors 2021, les agents lisent la prévision Timestral en direct
# (décision de Moss'Ab, 5 déc. ~16 h) : run live-<date> de moins de 10 min, sinon calcul à l'instant ; repli sur le champion.
_STORED_2021 = {"2021-02-15": "texas-2021-02-15-c4d61f"}


def _live_run_for(date: str) -> dict:
    """Prévision Timestral en direct pour la journée : réutilise un run live-<date> complet de moins de 10 min
    (celui que la carte vient de demander), sinon la calcule (ahead/live_forecast.py, ~3 s). Jamais d'exception."""
    from ahead import live_forecast as lf
    from ahead import store

    try:
        df = store._ch_df("SELECT run_id, count() AS n, any(model_id) AS m, max(created_at) AS at FROM series_forecasts "
                          "WHERE dataset = 'ercot_eia' AND startsWith(run_id, {p:String}) "
                          "AND created_at > now() - INTERVAL 10 MINUTE GROUP BY run_id HAVING n >= 192 "
                          "ORDER BY at DESC LIMIT 1", {"p": f"live-{date}-"})
        if len(df):
            return {"run_id": df["run_id"].iloc[0], "model_id": df["m"].iloc[0], "reused": True}
        r = lf.run(date)
        return {"run_id": r["run_id"], "model_id": r["model_id"], "seconds": r["seconds"], "reused": False}
    except Exception as e:  # GPU, tunnel ou base indisponible : les agents gardent la prévision stockée
        return {"run_id": None, "error": repr(e)[:200]}


@app.post("/api/grid/orchestrate")
def grid_orchestrate(body: OrchestrateIn):
    """Six rôles (Mistral Large, critique, humain) sur une journée ; s'arrête en `waiting_human` : rien n'est exécuté."""
    import numpy as np
    import pandas as pd

    from ahead import orchestrator as orch

    d = body.date
    if d in _STORED_2021:
        dataset, stored, as_of, exact = "ercot", _STORED_2021[d], f"{d} 00:00:00", False
    else:
        dataset, stored, as_of, exact = "ercot_eia", "texas-test-champion", f"{d} 05:00:00", True
    fc_run, fc_exact, live = stored, exact, None
    if body.live and d not in _STORED_2021:
        live = _live_run_for(d)
        if live.get("run_id"):
            fc_run, fc_exact = live["run_id"], False
    be = orch.Backend.default()
    zones = ["COAST", "EAST", "FAR_WEST", "NORTH", "NORTH_C", "SOUTHERN", "SOUTH_C", "WEST"]
    try:
        cap = {z: float(0.95 * be.load_series(dataset, z, pd.Timestamp(as_of), 168)["value"].to_numpy(float).max())
               for z in zones}  # hypothèse de jeu, comme /api/grid/day
        if d in _STORED_2021:  # preuve connue du 15/02/2021 (claude-3) : erreur 38,0 % vs naïf 44,1 %, couverture 10 %
            bt = {"mae_model": 38.0, "mae_naive": 44.1, "coverage": 0.10}
        else:  # vrai backtest : la prévision publiée la veille contre le réel des 24 h écoulées, et le naïf J-7
            prev = pd.Timestamp(as_of) - pd.Timedelta(days=1)
            lo, mid, hi, _ = be.load_stored(stored, zones, 24, prev)
            real = np.stack([be.load_series(dataset, z, pd.Timestamp(as_of), 24)["value"].to_numpy(float) for z in zones])
            nv = np.stack([be.load_series(dataset, z, pd.Timestamp(as_of) - pd.Timedelta(days=6), 24)["value"].to_numpy(float)
                           for z in zones])
            bt = {"mae_model": float(np.mean(np.abs(mid - real) / real) * 100),
                  "mae_naive": float(np.mean(np.abs(nv - real) / real) * 100),
                  "coverage": float(np.mean((real >= lo) & (real <= hi)))}
        res = orch.run({"dataset": dataset, "as_of": as_of, "horizon": 24, "budget_units": body.budget_units,
                        "unit_mw": body.unit_mw, "stored_run_id": fc_run, "stored_exact_as_of": fc_exact,
                        "capacity_mw": cap, "backtest": bt}, approve=lambda p: None, backend=be)
    except Exception as e:
        raise HTTPException(503, f"orchestrateur indisponible : {e!r}"[:300])
    return {"run_id": res.run_id, "status": res.status, "proposal": res.proposal, "critic": res.critic,
            "capacity_mw": cap, "cost_usd": res.cost_usd, "trace_url": res.trace_url, "forecast_run": fc_run,
            "forecast_live": live,
            "steps": [{k: st.get(k) for k in ("seq", "agent", "status", "model", "cost_usd", "ms")} for st in res.steps]}


@app.post("/api/grid/approve")
def grid_approve(body: ApproveIn):
    """Décision humaine : une ligne `human` de plus dans agent_runs (approved | rejected)."""
    from ahead import store

    try:
        df = store._ch_df("SELECT max(seq) AS m, count() AS n FROM agent_runs WHERE run_id = {r:String}", {"r": body.run_id})
    except Exception as e:  # base coupée : même réponse propre que /api/grid/orchestrate
        raise HTTPException(503, f"décision non enregistrée, base indisponible : {e!r}"[:300])
    if int(df["n"].iloc[0]) == 0:
        raise HTTPException(404, "run inconnu")
    status = "approved" if body.approved else "rejected"
    try:
        store.save_agent_run(body.run_id, int(df["m"].iloc[0]) + 1, "human_decision", output={"status": status},
                             input={"run_id": body.run_id}, status=status, model="human")
    except Exception as e:
        raise HTTPException(503, f"décision non enregistrée, base indisponible : {e!r}"[:300])
    _langfuse_decision(body.run_id, status)  # best effort, en arrière-plan : la ligne ClickHouse reste la référence
    return {"run_id": body.run_id, "status": status}


def _langfuse_decision(run_id: str, status: str) -> None:
    """Attache la décision humaine à la trace Langfuse de la run (score human_decision 1/0).
    Thread à part : jamais d'attente côté réponse, jamais d'erreur remontée à approve."""
    import threading

    def work():
        try:
            from ahead import store, tracing

            lf = tracing._client()
            if lf is None:
                return
            df = store._ch_df("SELECT trace_url FROM agent_runs WHERE run_id = {r:String} AND trace_url != '' LIMIT 1",
                              {"r": run_id})
            if df.empty:
                return
            trace_id = str(df["trace_url"].iloc[0]).rstrip("/").split("/")[-1]
            lf.create_score(name="human_decision", value=1.0 if status == "approved" else 0.0, trace_id=trace_id,
                            comment=f"{status} (décision humaine, run {run_id})")
            lf.flush()
        except Exception as e:
            print(f"[approve] Langfuse : décision non envoyée ({e!r})")

    threading.Thread(target=work, daemon=True).start()
# ---- fin du bloc Orchestrateur ----

if GAME.exists():
    app.mount("/jeu", StaticFiles(directory=GAME, html=True), name="jeu")
if WEB.exists():
    app.mount("/nvda", StaticFiles(directory=WEB, html=True), name="web")
