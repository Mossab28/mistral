-- Ahead of Time — schéma ClickHouse. Toutes les heures en UTC (DateTime64(3, 'UTC')).
CREATE DATABASE IF NOT EXISTS ahead;

CREATE TABLE IF NOT EXISTS ahead.candles
(
    symbol        LowCardinality(String),
    start         DateTime64(3, 'UTC'),
    end           DateTime64(3, 'UTC'),
    open          Float64,
    high          Float64,
    low           Float64,
    close         Float64,
    volume        Float64,
    available_at  DateTime64(3, 'UTC'),   -- = end : une bougie n'est visible qu'une fois clôturée
    source        LowCardinality(String)
)
ENGINE = ReplacingMergeTree
ORDER BY (symbol, start);

CREATE TABLE IF NOT EXISTS ahead.announcements
(
    id            String,
    symbol        LowCardinality(String),
    published_at  DateTime64(3, 'UTC'),
    available_at  DateTime64(3, 'UTC'),   -- 1re heure où l'info était publique
    title         String,
    text          String,
    category      LowCardinality(String),
    importance    UInt8,
    source        String,
    verified      Bool
)
ENGINE = ReplacingMergeTree
ORDER BY (symbol, available_at, id);

CREATE TABLE IF NOT EXISTS ahead.runs
(
    run_id        String,
    scenario_id   String,
    as_of         DateTime64(3, 'UTC'),
    horizon       UInt8,
    mode          LowCardinality(String),
    model_version String,
    status        LowCardinality(String),
    duration_ms   UInt32,
    payload       String,                 -- Run complet en JSON (forecast + décision + trace_url)
    created_at    DateTime64(3, 'UTC') DEFAULT now64(3)
)
ENGINE = MergeTree
ORDER BY (scenario_id, created_at);

-- Une ligne par pas de prévision : exigence du règlement (date de création + taille du modèle Timestral).
CREATE TABLE IF NOT EXISTS ahead.forecasts
(
    run_id        String,
    scenario_id   String,
    symbol        LowCardinality(String),
    as_of         DateTime64(3, 'UTC'),   -- instant de la prévision (rien de postérieur n'est lu)
    step          UInt8,                  -- 1..horizon
    target_start  DateTime64(3, 'UTC'),   -- début de la bougie prévue
    median_bps    Float64,
    q10_bps       Float64,
    q90_bps       Float64,
    mode          LowCardinality(String), -- baseline | market | market_news
    engine        LowCardinality(String),
    model_id      LowCardinality(String), -- ex. mistralai/Timestral-28M, ou persistence
    model_size    LowCardinality(String), -- ex. 28M, vide pour la baseline
    created_at    DateTime64(3, 'UTC') DEFAULT now64(3)
)
ENGINE = MergeTree
ORDER BY (symbol, as_of, run_id, step);

-- Vue pratique : volatilité 5 min (bps) calculée côté ClickHouse, utile pour explorer / le starter kit SQL.
CREATE VIEW IF NOT EXISTS ahead.vol_5m AS
SELECT
    symbol, start, available_at, close,
    toDate(start, 'America/New_York') AS ny_day,
    abs(log(close / if(ny_day = lagInFrame(ny_day) OVER w AND lagInFrame(close) OVER w > 0,
                       lagInFrame(close) OVER w, open))) * 10000 AS vol_bps
FROM ahead.candles
WINDOW w AS (PARTITION BY symbol ORDER BY start ROWS BETWEEN 1 PRECEDING AND CURRENT ROW);

-- ---------------------------------------------------------------------------------------------------
-- Track 3 (réseau du Texas) : tables génériques, clé (dataset, series_id) au lieu d'un ticker.
-- dataset = ercot | wind_farms_hourly | solar_1h ... , series_id = zone ERCOT, ferme ou centrale.
CREATE TABLE IF NOT EXISTS ahead.series
(
    dataset    LowCardinality(String),
    series_id  LowCardinality(String),
    ts         DateTime('UTC'),
    value      Float64
)
ENGINE = ReplacingMergeTree
ORDER BY (dataset, series_id, ts);

CREATE TABLE IF NOT EXISTS ahead.series_meta
(
    dataset      LowCardinality(String),
    series_id    String,
    unit         LowCardinality(String),
    latitude     Nullable(Float64),
    longitude    Nullable(Float64),
    capacity_mw  Nullable(Float64),
    subset       LowCardinality(String),
    first_ts     DateTime('UTC'),
    last_ts      DateTime('UTC'),
    n_points     UInt32
)
ENGINE = ReplacingMergeTree
ORDER BY (dataset, series_id);

-- Une ligne par pas de prévision et par série, avec date de création et taille du modèle (règlement).
CREATE TABLE IF NOT EXISTS ahead.series_forecasts
(
    run_id      String,
    dataset     LowCardinality(String),
    series_id   LowCardinality(String),
    as_of       DateTime64(3, 'UTC'),   -- rien de postérieur n'a été lu
    step        UInt16,                 -- 1..horizon
    target_ts   DateTime64(3, 'UTC'),
    median      Float64,
    q10         Nullable(Float64),
    q90         Nullable(Float64),
    unit        LowCardinality(String),
    engine      LowCardinality(String), -- timestral | seasonal_naive | ...
    model_id    LowCardinality(String),
    model_size  LowCardinality(String),
    covariates  LowCardinality(String), -- ex. temperature, vide si aucune
    created_at  DateTime64(3, 'UTC') DEFAULT now64(3)
)
ENGINE = MergeTree
ORDER BY (dataset, series_id, as_of, run_id, step);

-- Une ligne par sortie d'agent (orchestrateur, données, prévision, critique, rédacteur, approbation).
CREATE TABLE IF NOT EXISTS ahead.agent_runs
(
    run_id       String,
    seq          UInt16,                 -- ordre dans le run
    agent        LowCardinality(String),
    status       LowCardinality(String), -- ok | error | waiting_human | approved | rejected
    model        LowCardinality(String),
    input        String,                 -- JSON
    output       String,                 -- JSON
    tokens_in    UInt32,
    tokens_out   UInt32,
    cost_usd     Float64,
    duration_ms  UInt32,
    trace_url    String,
    created_at   DateTime64(3, 'UTC') DEFAULT now64(3)
)
ENGINE = MergeTree
ORDER BY (run_id, seq);

-- Météo horaire des 8 villes de zone (Open-Meteo) : kind = obs (observée) ou fc (prévue à l'époque).
CREATE TABLE IF NOT EXISTS ahead.weather
(
    zone      LowCardinality(String),
    ts        DateTime('UTC'),
    kind      LowCardinality(String),
    temp_c    Nullable(Float64),
    rh        Nullable(Float64),
    wind_kmh  Nullable(Float64)
)
ENGINE = ReplacingMergeTree
ORDER BY (zone, kind, ts);
