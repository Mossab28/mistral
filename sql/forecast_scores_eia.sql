-- Scores du backtest Texas (rôle B), recalculés en SQL dans ClickHouse.
-- Prévisions : series_forecasts, dataset 'ercot_eia' (Timestral). Vérité : series, dataset 'ercot_eia' (EIA-930).
-- Référence : naïf J-7 (même heure une semaine avant), calculé ici aussi.
CREATE OR REPLACE VIEW forecast_scores_eia AS
WITH f AS (
    SELECT run_id, series_id, target_ts,
           argMax(model_id, created_at) AS model_id, argMax(covariates, created_at) AS covariates,
           argMax(median, created_at) AS median, argMax(q10, created_at) AS q10, argMax(q90, created_at) AS q90
    FROM series_forecasts WHERE dataset = 'ercot_eia'
    GROUP BY run_id, series_id, target_ts
),
y AS (SELECT series_id, ts, value FROM series FINAL WHERE dataset = 'ercot_eia' AND value > 0)
SELECT f.run_id AS run_id, f.model_id AS model_id, f.covariates AS covariates, f.series_id AS zone,
       count() AS points,
       round(100 * avg(abs(f.median - a.value) / a.value), 3) AS mape_pct,
       round(100 * avg(abs(n.value - a.value) / a.value), 3) AS mape_naif_j7_pct,
       round(100 * avg((a.value >= f.q10) AND (a.value <= f.q90)), 1) AS couverture_q10_q90_pct
FROM f
INNER JOIN y AS a ON a.series_id = f.series_id AND a.ts = f.target_ts
INNER JOIN y AS n ON n.series_id = f.series_id AND n.ts = f.target_ts - INTERVAL 7 DAY
GROUP BY run_id, model_id, covariates, zone;
