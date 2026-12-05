"""Moteurs de prévision interchangeables. Tout le reste du projet ne voit que cette interface :

    quantiles(context, h, past=None, known=None) -> (q, levels)
        context (B, L)        série cible (vol en bps), la plus récente à droite
        past    (B, C, L)     covariables connues sur le passé seulement, ou None
        known   (B, C, L+h)   covariables connues aussi sur l'horizon, ou None
        q       (B, h, Q)     quantiles par pas ; levels : tuple de Q niveaux croissants contenant 0.1, 0.5, 0.9

Choix par FORECAST_ENGINE :
- timestral : poids locaux Hugging Face (TIMESTRAL_MODEL)
- http      : un endpoint distant (FORECAST_URL, FORECAST_API_KEY) — API hébergée des organisateurs
- custom    : ahead/engine_custom.py, fonction quantiles(...) — starter kit SQL ou autre modèle
- baseline  : persistance seule (pas de modèle)

Brancher le modèle du hackathon = remplir `http` ou `custom`. Recette, backtest, démo et traces ne changent pas.
"""
from __future__ import annotations

from functools import lru_cache

import numpy as np

from .config import _env, settings


def _np(x) -> np.ndarray:
    return x.detach().cpu().numpy() if hasattr(x, "detach") else np.asarray(x)


class TimestralLocal:
    def __init__(self, model_id: str):
        from timestral import TimestralForecaster

        self.name = model_id
        self.model = TimestralForecaster.from_pretrained(model_id)

    def quantiles(self, context, h, past=None, known=None, chunk: int = 32):
        out, levels = [], None
        for i in range(0, len(context), chunk):
            kw = {}
            if past is not None:
                kw["past_covariates"] = np.asarray(past[i:i + chunk], "float32")
            if known is not None:
                kw["known_covariates"] = np.asarray(known[i:i + chunk], "float32")
            fc = self.model.forecast(np.asarray(context[i:i + chunk], "float32")[:, None, :], prediction_length=h, **kw)
            out.append(_np(fc.quantiles)[:, 0])
            levels = tuple(float(x) for x in fc.quantile_levels)
        return np.concatenate(out), levels


class HttpEngine:
    """Endpoint distant. Adapter `payload` et la lecture de la réponse au format réel (10 lignes)."""

    def __init__(self, url: str, key: str, model: str):
        self.url, self.key, self.name = url, key, f"http:{model}"
        self.model = model

    def quantiles(self, context, h, past=None, known=None):
        import httpx

        payload = {"model": self.model, "prediction_length": h,
                   "context": np.asarray(context, float).tolist(),
                   "past_covariates": None if past is None else np.asarray(past, float).tolist(),
                   "known_covariates": None if known is None else np.asarray(known, float).tolist()}
        r = httpx.post(self.url, json=payload, timeout=120,
                       headers={"Authorization": f"Bearer {self.key}"} if self.key else {})
        r.raise_for_status()
        body = r.json()
        return np.asarray(body["quantiles"], float), tuple(body["quantile_levels"])


class CustomEngine:
    def __init__(self):
        from . import engine_custom

        self.mod, self.name = engine_custom, getattr(engine_custom, "NAME", "custom")

    def quantiles(self, context, h, past=None, known=None):
        return self.mod.quantiles(context, h, past, known)


@lru_cache(maxsize=4)
def get_engine(kind: str | None = None, model_id: str | None = None):
    kind = kind or settings.forecast_engine
    if kind == "timestral":
        return TimestralLocal(model_id or settings.timestral_model)
    if kind == "http":
        return HttpEngine(_env("FORECAST_URL"), _env("FORECAST_API_KEY") or settings.mistral_api_key,
                          model_id or settings.timestral_model)
    if kind == "custom":
        return CustomEngine()
    raise ValueError(f"FORECAST_ENGINE inconnu: {kind}")
