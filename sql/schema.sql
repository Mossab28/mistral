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

-- Vue pratique : volatilité 5 min (bps) calculée côté ClickHouse, utile pour explorer / le starter kit SQL.
CREATE VIEW IF NOT EXISTS ahead.vol_5m AS
SELECT
    symbol, start, available_at, close,
    toDate(start, 'America/New_York') AS ny_day,
    abs(log(close / if(ny_day = lagInFrame(ny_day) OVER w AND lagInFrame(close) OVER w > 0,
                       lagInFrame(close) OVER w, open))) * 10000 AS vol_bps
FROM ahead.candles
WINDOW w AS (PARTITION BY symbol ORDER BY start ROWS BETWEEN 1 PRECEDING AND CURRENT ROW);
