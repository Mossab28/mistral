"""Configuration centrale. Tout se règle par variables d'environnement (voir .env.example).

Chaque brique a un fallback local pour que la démo tourne même sans clé :
- DATA_BACKEND=csv          -> data/raw/*.csv au lieu de ClickHouse
- FORECAST_ENGINE=baseline  -> persistance de la volatilité au lieu de Timestral
- MISTRAL_API_KEY vide      -> règle déterministe au lieu de Mistral Large 4
- LANGFUSE_* vides          -> trace JSONL locale dans var/traces.jsonl
"""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def _load_dotenv() -> None:
    # .env d'abord, puis var/local.env (ignoré par git) : sur le canvas, .env est parfois vidé par l'outillage.
    for env in (ROOT / ".env", ROOT / "var" / "local.env"):
        if not env.exists():
            continue
        for line in env.read_text().splitlines():
            line = line.split("#", 1)[0].strip() if not line.strip().startswith("#") else ""
            if "=" in line:
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip())


_load_dotenv()


def _env(name: str, default: str = "") -> str:
    return os.environ.get(name, default).strip()


@dataclass(frozen=True)
class Settings:
    data_dir: Path = ROOT / "data"
    var_dir: Path = ROOT / "var"

    # --- Cible : volatilité réalisée 5 min, horizon 6 pas (30 min) ---
    symbol: str = "NVDA"
    bar_minutes: int = 5
    horizon: int = 6
    context_bars: int = field(default_factory=lambda: int(_env("CONTEXT_BARS", "1024")))  # ~13 séances ; identique au backtest
    # Découpage chronologique. Timestral publié le 2026-10-15 -> test entièrement postérieur.
    dev_end: str = "2026-10-31T23:59:59Z"
    test_start: str = "2026-11-01T00:00:00Z"
    spike_quantile: float = field(default_factory=lambda: float(_env("SPIKE_QUANTILE", "0.80")))  # seuil = quantile du score réalisé sur dev
    news_importance: str = field(default_factory=lambda: _env("NEWS_IMPORTANCE", "manual"))  # manual | llm (data/news_llm.csv)

    data_backend: str = field(default_factory=lambda: _env("DATA_BACKEND", "csv"))
    forecast_engine: str = field(default_factory=lambda: _env("FORECAST_ENGINE", "timestral"))
    timestral_model: str = field(default_factory=lambda: _env("TIMESTRAL_MODEL", "mistralai/Timestral-28M"))

    mistral_api_key: str = field(default_factory=lambda: _env("MISTRAL_API_KEY"))
    mistral_model: str = field(default_factory=lambda: _env("MISTRAL_MODEL", "mistral-large-latest"))
    mistral_base_url: str = field(default_factory=lambda: _env("MISTRAL_BASE_URL", "https://api.mistral.ai/v1"))

    ch_host: str = field(default_factory=lambda: _env("CLICKHOUSE_HOST", "localhost"))
    ch_port: int = field(default_factory=lambda: int(_env("CLICKHOUSE_PORT", "8123")))
    ch_user: str = field(default_factory=lambda: _env("CLICKHOUSE_USER", "default"))
    ch_password: str = field(default_factory=lambda: _env("CLICKHOUSE_PASSWORD"))
    ch_database: str = field(default_factory=lambda: _env("CLICKHOUSE_DATABASE", "ahead"))
    ch_secure: bool = field(default_factory=lambda: _env("CLICKHOUSE_SECURE", "false").lower() == "true")

    langfuse_public_key: str = field(default_factory=lambda: _env("LANGFUSE_PUBLIC_KEY"))
    langfuse_secret_key: str = field(default_factory=lambda: _env("LANGFUSE_SECRET_KEY"))
    langfuse_host: str = field(default_factory=lambda: _env("LANGFUSE_HOST", "https://cloud.langfuse.com"))

    @property
    def mistral_enabled(self) -> bool:
        return bool(self.mistral_api_key)

    @property
    def langfuse_enabled(self) -> bool:
        return bool(self.langfuse_public_key and self.langfuse_secret_key)


settings = Settings()
settings.var_dir.mkdir(exist_ok=True)
