"""Une trace par run. Langfuse si les clés sont là, sinon JSONL local (var/traces.jsonl).

Usage :
    with Tracer("replay", run_id=..., metadata={...}) as tr:
        with tr.span("load_history", input={...}) as s: ...; s.update(output=...)
        gen = tr.generation("recommend", model=..., input=messages); gen.end(output=..., usage=...)
    tr.url  # lien vers la trace (Langfuse) ou None
"""
from __future__ import annotations

import json
import time
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from functools import lru_cache

from .config import settings

import os
os.environ.setdefault("LANGFUSE_TRACING_ENVIRONMENT", "hackathon")


@lru_cache(maxsize=1)
def _client():
    if not settings.langfuse_enabled:
        return None
    try:
        from langfuse import Langfuse

        return Langfuse(public_key=settings.langfuse_public_key, secret_key=settings.langfuse_secret_key,
                        host=settings.langfuse_host)
    except Exception as e:  # SDK absent/incompatible : on garde la trace locale
        print(f"[tracing] Langfuse indisponible: {e!r}")
        return None


def _local(event: dict) -> None:
    event["ts"] = datetime.now(timezone.utc).isoformat()
    with open(settings.var_dir / "traces.jsonl", "a") as f:
        f.write(json.dumps(event, default=str, ensure_ascii=False) + "\n")


class _Obs:
    def __init__(self, tracer: "Tracer", name: str, kind: str, lf_obs=None, **fields):
        self.tracer, self.name, self.kind, self.lf, self.fields = tracer, name, kind, lf_obs, fields
        self.t0 = time.perf_counter()
        self.done = False

    def update(self, **kw):
        self.fields.update(kw)
        if self.lf is not None:
            try:
                self.lf.update(**{k: v for k, v in kw.items() if k in ("output", "metadata", "level", "status_message")})
            except Exception:
                pass

    def end(self, output=None, usage=None, model=None, level=None, cost=None):
        if self.done:
            return
        self.done = True
        ms = int((time.perf_counter() - self.t0) * 1000)
        if self.lf is not None:
            try:
                kw = {"output": output}
                if usage:
                    kw["usage_details"] = {k: int(v) for k, v in usage.items() if isinstance(v, (int, float))}
                if model:
                    kw["model"] = model
                if cost:
                    kw["cost_details"] = {"total": float(cost)}
                if level:
                    kw["level"] = level
                self.lf.update(**kw)
                self.lf.end()
            except Exception:
                pass
        _local({"run_id": self.tracer.run_id, "obs": self.name, "kind": self.kind, "ms": ms,
                "output": output if output is not None else self.fields.get("output"),
                "input": self.fields.get("input"), "level": level})


class Tracer:
    def __init__(self, name: str, run_id: str | None = None, metadata: dict | None = None, input=None):
        self.name, self.run_id = name, run_id or uuid.uuid4().hex[:12]
        self.metadata, self.input = metadata or {}, input
        self.url: str | None = None
        self._root = None
        self._root_cm = None
        self._prop_cm = None

    def __enter__(self):
        lf = _client()
        if lf is not None:
            try:
                self._root_cm = lf.start_as_current_observation(name=self.name, as_type="agent", input=self.input,
                                                                metadata={"run_id": self.run_id, **self.metadata})
                self._root = self._root_cm.__enter__()
                try:
                    from langfuse import propagate_attributes

                    self._prop_cm = propagate_attributes(
                        trace_name=f"{self.name}:{self.run_id}",
                        session_id=self.metadata.get("scenario_id") or self.run_id,
                        tags=[t for t in (self.metadata.get("mode", ""), "ahead-of-time", "texas") if t],
                        metadata={k: str(v) for k, v in {"run_id": self.run_id, **self.metadata}.items()})
                    self._prop_cm.__enter__()
                except Exception as e:
                    self._prop_cm = None
                    print(f"[tracing] propagate_attributes indisponible: {e!r}")
                try:
                    self.url = lf.get_trace_url()  # appelle l'API (id du projet) : ne doit pas couper la trace
                except Exception as e:
                    print(f"[tracing] trace url indisponible: {e!r}")
            except Exception as e:
                print(f"[tracing] start failed: {e!r}")
                self._root = None
        _local({"run_id": self.run_id, "obs": self.name, "kind": "trace", "input": self.input, "metadata": self.metadata})
        return self

    def __exit__(self, exc_type, exc, tb):
        if self._root is not None:
            try:
                if exc is not None:
                    self._root.update(level="ERROR", status_message=repr(exc))
                if self._prop_cm is not None:
                    self._prop_cm.__exit__(exc_type, exc, tb)
                self._root_cm.__exit__(exc_type, exc, tb)
                _client().flush()
            except Exception:
                pass
        if exc is not None:
            _local({"run_id": self.run_id, "obs": self.name, "kind": "error", "output": repr(exc), "level": "ERROR"})
        return False

    def output(self, out) -> None:
        if self._root is not None:
            try:
                self._root.update(output=out)
            except Exception:
                pass
        _local({"run_id": self.run_id, "obs": self.name, "kind": "trace-output", "output": out})

    def score(self, name: str, value: float, comment: str | None = None) -> None:
        """Score d'évaluation attaché à la trace (Langfuse), sinon ligne locale."""
        if self._root is not None:
            try:
                self._root.score_trace(name=name, value=float(value), comment=comment)
            except Exception:
                try:
                    lf = _client()
                    lf.create_score(name=name, value=float(value), comment=comment,
                                    trace_id=lf.get_current_trace_id())
                except Exception:
                    pass
        _local({"run_id": self.run_id, "obs": self.name, "kind": "score", "name": name,
                "value": float(value), "comment": comment})

    @contextmanager
    def span(self, name: str, input=None, as_type: str = "agent"):
        lf_obs, cm = None, None
        lf = _client()
        if lf is not None and self._root is not None:
            try:
                cm = lf.start_as_current_observation(name=name, as_type=as_type, input=input)
                lf_obs = cm.__enter__()
            except Exception:
                cm = None
        obs = _Obs(self, name, as_type, None, input=input)
        obs.lf = lf_obs
        try:
            yield obs
        except Exception as e:
            obs.update(level="ERROR", status_message=repr(e))
            raise
        finally:
            obs.lf = None  # fermeture via le context manager
            if cm is not None:
                try:
                    if "output" in obs.fields:
                        lf_obs.update(output=obs.fields["output"])
                    cm.__exit__(None, None, None)
                except Exception:
                    pass
            obs.end(output=obs.fields.get("output"))

    def generation(self, name: str, model: str, input=None) -> _Obs:
        lf_obs = None
        lf = _client()
        if lf is not None and self._root is not None:
            try:
                lf_obs = lf.start_observation(name=name, as_type="generation", model=model, input=input)
            except Exception:
                lf_obs = None
        return _Obs(self, name, "generation", lf_obs, input=input)
