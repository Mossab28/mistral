CREATE OR REPLACE VIEW forecast_scores AS
SELECT f.run_id AS run_id, f.model_id AS model_id, f.series_id AS zone, toDate(f.target_ts) AS day,
       count() AS points,
       round(avg(abs(f.median - a.value)), 1) AS mae_mw,
       round(100 * avg(abs(f.median - a.value) / a.value), 1) AS mape_pct,
       round(100 * avgIf(a.value BETWEEN f.q10 AND f.q90, f.q10 IS NOT NULL), 1) AS dans_fourchette_pct
FROM (
    SELECT run_id, series_id, target_ts,
           argMax(model_id, created_at) AS model_id, argMax(median, created_at) AS median,
           argMax(q10, created_at) AS q10, argMax(q90, created_at) AS q90
    FROM series_forecasts WHERE dataset = 'ercot'
    GROUP BY run_id, series_id, target_ts
) AS f
INNER JOIN grid_load AS a ON a.series_id = f.series_id AND a.ts = toDateTime(f.target_ts, 'UTC')
GROUP BY run_id, model_id, zone, day
