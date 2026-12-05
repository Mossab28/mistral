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


@app.get("/api/health")
def health():
    return {"ok": True, "data_backend": settings.data_backend, "forecast_engine": settings.forecast_engine,
            "timestral_model": settings.timestral_model, "mistral": settings.mistral_enabled,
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


if WEB.exists():
    app.mount("/", StaticFiles(directory=WEB, html=True), name="web")
else:
    @app.get("/")
    def root():
        return {"ok": True, "hint": "web/ pas encore là ; voir /docs"}
