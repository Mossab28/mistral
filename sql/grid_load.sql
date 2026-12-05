CREATE TABLE IF NOT EXISTS grid_load
ENGINE = MergeTree ORDER BY (series_id, ts) AS
SELECT series_id, ts,
       if(isNaN(raw), (lagInFrame(raw) OVER w + leadInFrame(raw) OVER w) / 2, raw) AS value,
       toUInt8(isNaN(raw)) AS filled
FROM (SELECT series_id, ts, value AS raw FROM ahead.series FINAL WHERE dataset = 'ercot')
WINDOW w AS (PARTITION BY series_id ORDER BY ts ROWS BETWEEN 1 PRECEDING AND 1 FOLLOWING)
