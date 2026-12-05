"""Service Timestral appelé depuis SQL ClickHouse (fonction url()) — voir sql/timestral_from_sql.sql.

ClickHouse fournit lui-même toutes les données, le service n'a aucun accès à la base :
  1. INSERT INTO FUNCTION url('<svc>/job/<id>', 'JSONEachRow') SELECT series_id, ts, value, temp ...
     -> POST des lignes : historique (value renseignée, ts < as_of) + 24 h à prévoir (value NULL, temp prévue la veille).
  2. INSERT INTO series_forecasts SELECT * FROM url('<svc>/job/<id>?run_id=...', 'JSONEachRow', '...')
     -> GET : Timestral tourne, renvoie une ligne par zone et par heure (médiane, q10, q90), au format de series_forecasts.

    TIMESTRAL_DEVICE=cuda python scripts/timestral_sql_service.py --port 8080 [--model mistralai/Timestral-123M]
"""
from __future__ import annotations

import argparse
import json
import os
import threading
from collections import defaultdict
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

import numpy as np
import pandas as pd

H = 24
LEVELS = (0.01, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 0.99)
JOBS: dict[str, list[dict]] = defaultdict(list)
CACHE: dict[str, bytes] = {}
LOCK = threading.Lock()
MODEL = None
MODEL_ID = ""


def interp(x: np.ndarray) -> np.ndarray:
    return pd.Series(x, dtype=float).interpolate(limit_direction="both").to_numpy(float)


def fmt(ts: int) -> str:
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%d %H:%M:%S")


def forecast(rows: list[dict], run_id: str, dataset: str, context: int, H: int = 24, infer: bool = False,
             unit: str = "MW", covariates: str = "temp_d1 (via SQL url())") -> bytes:
    """infer=False : les H dernières lignes envoyées sont les heures à prévoir (valeur NULL, météo connue).
    infer=True : seul l'historique est envoyé ; les H instants futurs suivent le pas médian de la série."""
    by = defaultdict(list)
    for r in rows:
        by[r["series_id"]].append(r)
    names, ctxs, known, futs = [], [], [], []
    for sid in sorted(by):
        g = sorted(by[sid], key=lambda r: int(r["ts"]))
        if infer:
            hist = g[-context:]
            ts = np.array([int(r["ts"]) for r in hist])
            step = int(np.median(np.diff(ts))) if len(ts) > 1 else 3600
            fut = [{"ts": int(ts[-1]) + step * (k + 1)} for k in range(H)]
        else:
            fut, hist = g[-H:], g[:-H][-context:]       # les H dernières lignes envoyées sont à prévoir
        if len(fut) < H or not any(r.get("value") is not None for r in hist):
            continue
        names.append(sid)
        futs.append([int(r["ts"]) for r in fut])
        ctxs.append(interp(np.array([np.nan if r.get("value") is None else r["value"] for r in hist]))[None])
        tv = np.array([np.nan if r.get("temp") is None else r["temp"] for r in hist + fut], dtype=float)
        known.append((interp(tv) if np.isfinite(tv).any() else tv)[None])
    L = min(c.shape[1] for c in ctxs)                       # même longueur pour tout le lot
    ctx = np.stack([c[:, -L:] for c in ctxs]).astype("float32")
    kw = {}
    if not infer and all(np.isfinite(k).all() for k in known):
        kw["known_covariates"] = np.stack([k[:, -(L + H):] for k in known]).astype("float32")
    else:
        covariates = "aucune (via SQL url())"
    q = MODEL.forecast(ctx, prediction_length=H, **kw).quantiles
    q = q.detach().cpu().numpy() if hasattr(q, "detach") else np.asarray(q)
    q = q.reshape(len(names), H, len(LEVELS))
    i10, i50, i90 = (LEVELS.index(v) for v in (0.1, 0.5, 0.9))
    size = MODEL_ID.split("-")[-1]
    now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    out = []
    for z, sid in enumerate(names):
        as_of = fmt(futs[z][0] - 3600)                      # dernière heure connue
        for h in range(H):
            out.append(json.dumps({
                "run_id": run_id, "dataset": dataset, "series_id": sid, "as_of": as_of, "step": h + 1,
                "target_ts": fmt(futs[z][h]), "median": float(q[z, h, i50]), "q10": float(q[z, h, i10]),
                "q90": float(q[z, h, i90]), "unit": unit, "engine": "timestral", "model_id": MODEL_ID,
                "model_size": size, "covariates": covariates, "created_at": now}))
    return ("\n".join(out) + "\n").encode()


class Handler(BaseHTTPRequestHandler):
    def _body(self) -> bytes:
        if "chunked" in self.headers.get("Transfer-Encoding", "").lower():
            data = b""
            while True:
                n = int(self.rfile.readline().strip().split(b";")[0], 16)
                if n == 0:
                    self.rfile.readline()
                    return data
                data += self.rfile.read(n)
                self.rfile.readline()
        return self.rfile.read(int(self.headers.get("Content-Length", 0)))

    def _send(self, code: int, body: bytes, ctype="application/x-ndjson"):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        u = urlparse(self.path)
        job = u.path.rsplit("/", 1)[-1]
        rows = [json.loads(line) for line in self._body().splitlines() if line.strip()]
        with LOCK:
            JOBS[job].extend(rows)
            CACHE.pop(job, None)
        self._send(200, b"")

    def do_GET(self):
        u = urlparse(self.path)
        if u.path == "/health":
            return self._send(200, json.dumps({"model": MODEL_ID, "jobs": len(JOBS)}).encode(), "application/json")
        job = u.path.rsplit("/", 1)[-1]
        qs = {k: v[0] for k, v in parse_qs(u.query).items()}
        with LOCK:
            if job not in JOBS:
                return self._send(404, b"job inconnu\n", "text/plain")
            if job not in CACHE:
                CACHE[job] = forecast(JOBS[job], qs.get("run_id", f"sql-{job}"), qs.get("dataset", "ercot_eia"),
                                      int(qs.get("context", 2048)), int(qs.get("h", H)), qs.get("infer") == "1",
                                      qs.get("unit", "MW"))
            body = CACHE[job]
        self._send(200, body)

    def log_message(self, f, *a):
        print(self.address_string(), f % a, flush=True)


def main():
    global MODEL, MODEL_ID
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8080)
    ap.add_argument("--model", default="mistralai/Timestral-123M")
    a = ap.parse_args()
    from timestral import TimestralForecaster
    MODEL_ID = a.model
    MODEL = TimestralForecaster.from_pretrained(a.model, device=os.environ.get("TIMESTRAL_DEVICE", "cpu"))
    print(f"Timestral prêt ({a.model}) sur :{a.port}", flush=True)
    ThreadingHTTPServer(("0.0.0.0", a.port), Handler).serve_forever()


if __name__ == "__main__":
    main()
