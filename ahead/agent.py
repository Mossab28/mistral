"""recommend(forecast, event_context, portfolio_state) — Mistral Large 4 + garde-fous côté application.

- Sortie JSON validée par pydantic (Decision). Toute action hors liste -> rejet -> règle de repli.
- La décision est toujours « proposed » : un humain l'approuve ou la rejette (POST /decision).
- Sans MISTRAL_API_KEY, une règle déterministe produit la même structure (source="rule").
"""
from __future__ import annotations

import json
from typing import Any

import httpx

from .config import settings
from .contracts import Decision, ForecastOut

ALLOWED = ("monitor", "pause_new_orders", "keep_config")

SYSTEM = """You are a cautious risk assistant for a SIMULATED trading desk on NVDA.
You receive a volatility forecast for the next 30 minutes (six 5-minute bars, absolute log returns in basis points),
the spike threshold fixed on a development period, the public announcement available at the cut-off time,
and the simulated portfolio state. You must choose exactly one action:
- "pause_new_orders": pause NEW simulated orders for a limited duration (strong expected move or high uncertainty around a material announcement)
- "monitor": keep running but put the position under close watch (elevated but not extreme)
- "keep_config": no change (expected move within normal range)
Rules: never invent facts that are not in the announcement; only use data provided; you cannot see the future.
Answer ONLY with a JSON object: {"action": ..., "rationale": "<= 2 sentences, cite the forecast score vs threshold and the announcement", "duration_minutes": int 0-120, "confidence": "low"|"medium"|"high"}"""

NEWS_SYSTEM = """You classify a public company announcement for a volatility model. Use only the given text.
Answer ONLY with JSON: {"category": one of [earnings, guidance, leadership, regulatory, legal, product, partnership, macro, sector, analyst, filing, other],
"importance": integer 0-3 (3 = likely to move the stock several percent), "new_facts": "<= 1 sentence", "direction": "positive"|"negative"|"mixed"|"unclear"}"""


def _chat(messages: list[dict], temperature: float = 0.1) -> tuple[dict, dict]:
    """Appel Mistral chat completions en mode JSON. Retourne (json_parsé, meta_usage)."""
    r = httpx.post(
        f"{settings.mistral_base_url}/chat/completions",
        headers={"Authorization": f"Bearer {settings.mistral_api_key}"},
        json={"model": settings.mistral_model, "messages": messages, "temperature": temperature,
              "response_format": {"type": "json_object"}},
        timeout=45,
    )
    r.raise_for_status()
    body = r.json()
    content = body["choices"][0]["message"]["content"]
    return json.loads(content), {"model": body.get("model", settings.mistral_model), "usage": body.get("usage", {})}


def rule_decision(fc: ForecastOut, announcement: dict | None, source: str = "rule") -> Decision:
    ratio = fc.score / fc.threshold if fc.threshold else 0
    major = bool(announcement) and int(announcement.get("importance", 1)) >= 2
    if ratio >= 1.0 or (major and ratio >= 0.8):
        return Decision(action="pause_new_orders", duration_minutes=30, confidence="high" if ratio >= 1.3 else "medium",
                        rationale=f"Forecast score {fc.score:.1f} bps vs threshold {fc.threshold:.1f} bps"
                                  f"{' after a material announcement' if major else ''}: pause new simulated orders for 30 min.",
                        source=source)
    if ratio >= 0.6 or major:
        return Decision(action="monitor", duration_minutes=30, confidence="medium",
                        rationale=f"Forecast score {fc.score:.1f} bps is {ratio:.0%} of the spike threshold: monitor closely.",
                        source=source)
    return Decision(action="keep_config", duration_minutes=0, confidence="medium",
                    rationale=f"Forecast score {fc.score:.1f} bps is well below the {fc.threshold:.1f} bps threshold: keep configuration.",
                    source=source)


def build_prompt(fc: ForecastOut, announcement: dict | None, portfolio: dict) -> str:
    payload: dict[str, Any] = {
        "forecast": {"per_step_median_bps": fc.median, "q10_bps": fc.q10, "q90_bps": fc.q90,
                     "score_bps": fc.score, "spike_threshold_bps": fc.threshold, "is_spike": fc.is_spike,
                     "engine": fc.engine, "mode": fc.mode.value},
        "announcement_available_at_cutoff": announcement or None,
        "portfolio_state": portfolio,
    }
    return json.dumps(payload, default=str, ensure_ascii=False)


def recommend(fc: ForecastOut, announcement: dict | None, portfolio: dict | None = None,
              tracer=None) -> Decision:
    portfolio = portfolio or {"symbol": settings.symbol, "position_shares": 1000, "open_orders": 2, "mode": "simulated"}
    if not settings.mistral_enabled:
        return rule_decision(fc, announcement)
    messages = [{"role": "system", "content": SYSTEM},
                {"role": "user", "content": build_prompt(fc, announcement, portfolio)}]
    gen = tracer.generation("recommend", model=settings.mistral_model, input=messages) if tracer else None
    try:
        raw, meta = _chat(messages)
        if raw.get("action") not in ALLOWED:
            raise ValueError(f"action non autorisée: {raw.get('action')!r}")
        d = Decision(action=raw["action"], rationale=str(raw.get("rationale", ""))[:600],
                     duration_minutes=int(raw.get("duration_minutes", 30)),
                     confidence=raw.get("confidence", "medium") if raw.get("confidence") in ("low", "medium", "high") else "medium",
                     source="mistral")
        if gen:
            gen.end(output=raw, usage=meta.get("usage"), model=meta.get("model"))
        return d
    except Exception as e:
        if gen:
            gen.end(output={"error": repr(e)}, level="ERROR")
        return rule_decision(fc, announcement, source="rule-fallback")


def classify_announcement(title: str, text: str) -> dict:
    """Mistral Large 4 extrait catégorie / importance / faits nouveaux -> signal numérique daté."""
    if not settings.mistral_enabled:
        return {}
    raw, _ = _chat([{"role": "system", "content": NEWS_SYSTEM},
                    {"role": "user", "content": f"Title: {title}\nText: {text}"}], temperature=0)
    imp = raw.get("importance")
    if isinstance(imp, (int, float)):
        raw["importance"] = int(max(0, min(3, imp)))
    return raw
