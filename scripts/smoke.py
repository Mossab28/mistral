"""Vérifie chaque brique en 30 s. À lancer dès que les clés du hackathon sont dans .env.

    python scripts/smoke.py
"""
from __future__ import annotations

import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from ahead.config import settings  # noqa: E402

ok = True


def check(name, fn):
    global ok
    t = time.perf_counter()
    try:
        info = fn()
        print(f"  OK   {name:<11} {info}  ({time.perf_counter() - t:.1f}s)")
    except Exception as e:
        ok = False
        print(f"  FAIL {name:<11} {type(e).__name__}: {str(e)[:200]}")


def data():
    from ahead.data import load_history
    c, n = load_history("2026-11-20T19:16:00Z")
    return f"backend={settings.data_backend} candles={len(c)} news={len(n)} last={c.start.max()}"


def timestral():
    import numpy as np
    from ahead.forecast import _timestral
    m = _timestral(settings.timestral_model)
    fc = m.forecast(np.abs(np.random.randn(1, 1, 512)).astype("float32") * 20, prediction_length=6)
    return f"{settings.timestral_model} quantiles={tuple(fc.quantiles.shape)}"


def mistral():
    if not settings.mistral_enabled:
        raise RuntimeError("MISTRAL_API_KEY vide -> repli sur la règle")
    from ahead.agent import _chat
    out, meta = _chat([{"role": "user", "content": 'Reply with JSON {"pong": true}'}])
    return f"model={meta['model']} out={out}"


def langfuse():
    if not settings.langfuse_enabled:
        raise RuntimeError("LANGFUSE_* vides -> traces locales var/traces.jsonl")
    from ahead.tracing import Tracer, _client
    assert _client().auth_check(), "auth_check a échoué"
    with Tracer("smoke", metadata={"smoke": True}) as tr:
        with tr.span("ping", input={"x": 1}) as s:
            s.update(output={"y": 2})
    return f"trace={tr.url}"


def clickhouse():
    if settings.data_backend != "clickhouse":
        raise RuntimeError("DATA_BACKEND=csv (mettre clickhouse pour le rendu)")
    from ahead.data import ch_client
    cl = ch_client()
    return f"version={cl.server_version} candles={cl.command('SELECT count() FROM candles')} runs={cl.command('SELECT count() FROM runs')}"


print("Ahead of Time — smoke test")
for name, fn in [("data", data), ("timestral", timestral), ("mistral", mistral), ("langfuse", langfuse),
                 ("clickhouse", clickhouse)]:
    check(name, fn)
sys.exit(0 if ok else 1)
