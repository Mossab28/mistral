-- Timestral appelé depuis SQL ClickHouse (règle du jury : « Forecasting runs inside SQL »).
-- Le service (scripts/timestral_sql_service.py, sur GPU) n'a aucun accès à la base : c'est ClickHouse
-- qui lui envoie l'historique et la météo, puis lit la prévision et l'écrit dans series_forecasts.
-- Paramètres : {svc} = adresse du service, {job} = identifiant, t0 = minuit au Texas (06:00 UTC) du jour prévu.

-- 1) ClickHouse envoie à Timestral : 2 048 h de charge par zone (strictement avant t0, point-in-time)
--    + la température prévue la veille sur l'historique et les 24 h à prévoir.
INSERT INTO FUNCTION url('{svc}/job/{job}', 'JSONEachRow')
WITH toDateTime('2026-11-20 06:00:00', 'UTC') AS t0
SELECT h.series_id                                   AS series_id,
       toUnixTimestamp(h.ts)                         AS ts,
       if(h.ts < t0, s.value, NULL)                  AS value,
       w.temp_c                                      AS temp
FROM (
    SELECT series_id, t0 - toIntervalHour(2048) + toIntervalHour(number) AS ts
    FROM (SELECT DISTINCT series_id FROM series WHERE dataset = 'ercot_eia') AS z
    CROSS JOIN numbers(2048 + 24) AS n
) AS h
LEFT JOIN (SELECT series_id, ts, argMax(value, ts) AS value FROM series
           WHERE dataset = 'ercot_eia' AND ts >= t0 - toIntervalHour(2048) AND ts < t0
           GROUP BY series_id, ts) AS s ON s.series_id = h.series_id AND s.ts = h.ts
LEFT JOIN (SELECT zone, ts, any(temp_c) AS temp_c FROM weather
           WHERE kind = 'fc_d1' AND ts >= t0 - toIntervalHour(2048) AND ts < t0 + toIntervalHour(24)
           GROUP BY zone, ts) AS w ON w.zone = h.series_id AND w.ts = h.ts
SETTINGS join_use_nulls = 1;

-- 2) ClickHouse lit la prévision Timestral (médiane, q10, q90 par zone et par heure) et l'écrit.
INSERT INTO series_forecasts
SELECT * FROM url('{svc}/job/{job}?run_id=sql-timestral-{job}&dataset=ercot_eia', 'JSONEachRow',
    'run_id String, dataset String, series_id String, as_of DateTime64(3, \'UTC\'), step UInt16,
     target_ts DateTime64(3, \'UTC\'), median Float64, q10 Nullable(Float64), q90 Nullable(Float64),
     unit String, engine String, model_id String, model_size String, covariates String,
     created_at DateTime64(3, \'UTC\')');

-- 3) Contrôle : erreur de la prévision faite par SQL, zone par zone.
SELECT f.series_id, round(100 * avg(abs(f.median - s.value) / s.value), 2) AS mape_pct,
       round(100 * avg(s.value BETWEEN f.q10 AND f.q90), 1) AS couverture_pct
FROM series_forecasts AS f
JOIN series AS s ON s.dataset = f.dataset AND s.series_id = f.series_id AND s.ts = f.target_ts
WHERE f.run_id = 'sql-timestral-{job}'
GROUP BY f.series_id ORDER BY f.series_id;
