CREATE TABLE IF NOT EXISTS grid_scenarios
(date Date, title String, kind LowCardinality(String), why String)
ENGINE = ReplacingMergeTree ORDER BY date;

INSERT INTO grid_scenarios VALUES
('2019-08-12', 'Canicule record', 'canicule', 'Record de consommation du Texas : 74 666 MW à 17 h.'),
('2021-02-15', 'Tempête de février 2021', 'froid', 'Vague de froid : la consommation chute de 66 271 à 44 100 MW, coupures tournantes.'),
('2020-05-12', 'Journée ordinaire', 'calme', 'Temps doux, pic à 46 262 MW : la journée témoin.')
