"""Contrats de données (cf. brief, « Contrats de données suggérés »).

Heures stockées en UTC. L'affichage convertit dans le fuseau du replay (America/New_York pour NVDA).
"""
from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Literal

from pydantic import BaseModel, Field


class Candle(BaseModel):
    symbol: str
    start: datetime
    end: datetime
    open: float
    high: float
    low: float
    close: float
    volume: float
    available_at: datetime  # = end pour une bougie clôturée
    source: str = "yfinance"


class Announcement(BaseModel):
    id: str
    symbol: str
    published_at: datetime
    available_at: datetime  # heure à laquelle l'info était réellement accessible
    title: str
    text: str = ""
    category: str = "other"
    importance: int = Field(1, ge=0, le=3)  # 0 bruit, 3 majeur — peut être recalculé par Mistral
    source: str = ""
    verified: bool = False


class Mode(str, Enum):
    baseline = "baseline"          # persistance de la volatilité récente
    market = "market"              # Timestral, marché seul
    market_news = "market_news"    # Timestral + covariable d'actualité


class ForecastOut(BaseModel):
    times: list[datetime]               # début de chaque pas futur
    median: list[float]                 # bps, |log-rendement| par pas
    q10: list[float] | None = None
    q90: list[float] | None = None
    score: float                        # moyenne des médianes sur l'horizon (bps)
    threshold: float                    # seuil de pic (bps), figé sur la période dev
    is_spike: bool
    units: str = "bps |log return| per 5-min bar"
    engine: str = ""
    mode: Mode = Mode.market


Action = Literal["monitor", "pause_new_orders", "keep_config"]


class Decision(BaseModel):
    action: Action
    rationale: str = Field(..., max_length=600)
    duration_minutes: int = Field(30, ge=0, le=240)
    confidence: Literal["low", "medium", "high"] = "medium"
    status: Literal["proposed", "approved", "rejected"] = "proposed"  # validation humaine obligatoire
    source: str = "rule"  # "mistral" | "rule" | "rule-fallback"


class Run(BaseModel):
    run_id: str
    scenario_id: str
    as_of: datetime
    horizon: int
    mode: Mode
    model_version: str
    status: Literal["ok", "error"] = "ok"
    duration_ms: int = 0
    forecast: ForecastOut | None = None
    decision: Decision | None = None
    trace_url: str | None = None
    error: str | None = None
