CREATE OR REPLACE VIEW run_summary AS
SELECT run_id, count() AS etapes, groupArray(agent) AS agents, argMax(status, seq) AS dernier_statut,
       sum(tokens_in + tokens_out) AS tokens, round(sum(cost_usd), 4) AS cout_usd,
       sum(duration_ms) AS duree_ms, min(created_at) AS debut
FROM (SELECT * FROM agent_runs ORDER BY run_id, seq)
GROUP BY run_id
