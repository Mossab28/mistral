"""Évaluation de l'orchestrateur sur plusieurs jours, contre le réel.

Pour chaque jour : passage de l'orchestrateur (Mistral Large, prévision stockée), puis comparaison au réel :
  - prévision : erreur, erreur du naïf J-7, compétence, couverture q10-q90 (vue par le critique) ;
  - décision  : MWh non servis avec l'allocation de l'IA, contre 3 références (aucune, répartition égale, oracle).
Les scores partent dans Langfuse (attachés à la trace du jour) et dans ClickHouse (table ahead.eval_runs).

Usage : python -m scripts.eval_orchestrator [--days 2026-11-10,2026-11-17] [--run texas-test-champion] [--dry]
"""
from __future__ import annotations

import argparse
import dataclasses
import json
import sys
import time

import numpy as np
import pandas as pd

from ahead import orchestrator as o
from ahead import store
from ahead.config import settings
from ahead.tracing import _client

DDL = """CREATE TABLE IF NOT EXISTS eval_runs (
  eval_id String, day String, run_id String, trace_id String, dataset String, forecast_run String,
  status String, mae_model_pct Float64, mae_naive_pct Float64, skill_vs_naive Float64, coverage Float64,
  units_used UInt8, unmet_mwh_none Float64, unmet_mwh_equal Float64, unmet_mwh_ai Float64, unmet_mwh_rule Float64, unmet_mwh_oracle Float64,
  avoided_mwh Float64, capture_vs_oracle Float64, cost_usd Float64, created_at DateTime DEFAULT now()
) ENGINE = MergeTree ORDER BY (eval_id, day)"""


def unmet(real: np.ndarray, cap: dict, zones: list, alloc: dict, unit: float) -> float:
    """MWh non servis : ce que la charge réelle dépasse (capacité + groupes allumés), sommé sur zones et heures."""
    return float(sum(np.maximum(0.0, real[i] - cap[z] - alloc.get(z, 0) * unit).sum() for i, z in enumerate(zones)))


def greedy(real: np.ndarray, cap: dict, zones: list, budget: int, unit: float) -> dict:
    alloc: dict = {}
    for _ in range(budget):
        gains = {z: unmet(real, cap, zones, alloc, unit) - unmet(real, cap, zones, {**alloc, z: alloc.get(z, 0) + 1}, unit)
                 for z in zones}
        z = max(gains, key=gains.get)
        if gains[z] <= 0:
            break
        alloc[z] = alloc.get(z, 0) + 1
    return alloc


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--days", default=",".join(f"2026-11-{d:02d}" for d in range(2, 31)))
    ap.add_argument("--run", default="texas-test-champion")
    ap.add_argument("--dataset", default="ercot_eia")
    ap.add_argument("--budget", type=int, default=4)
    ap.add_argument("--dry", action="store_true", help="n'écrit ni Langfuse ni ClickHouse")
    a = ap.parse_args()
    unit = 500.0
    eval_id = "eval-" + time.strftime("%Y%m%d-%H%M%S")
    be = o.Backend.default()
    be_rule = dataclasses.replace(be, chat=None, save_agent_run=lambda *a, **k: None)  # ne pollue pas agent_runs  # même chaîne, rédacteur en règle gloutonne (sans LLM)
    if not a.dry:
        store.ch_client().command(DDL)
        store.ch_client().command("ALTER TABLE eval_runs ADD COLUMN IF NOT EXISTS unmet_mwh_rule Float64 DEFAULT 0")
    lf = None if a.dry else _client()
    rows = []
    for day in a.days.split(","):
        as_of = pd.Timestamp(f"{day} 05:00:00")  # minuit heure du Texas, comme les prévisions du run
        zones = ["COAST", "EAST", "FAR_WEST", "NORTH", "NORTH_C", "SOUTHERN", "SOUTH_C", "WEST"]
        hist = {z: be.load_series(a.dataset, z, as_of, 1024)["value"].to_numpy(float) for z in zones}
        cap = {z: float(0.95 * hist[z][-168:].max()) for z in zones}  # hypothèse de jeu (comme /api/grid/day)
        end = as_of + pd.Timedelta(hours=24)
        real = np.stack([be.load_series(a.dataset, z, end, 24)["value"].to_numpy(float) for z in zones])
        res = o.run({"dataset": a.dataset, "as_of": str(as_of), "horizon": 24, "budget_units": a.budget, "unit_mw": unit,
                     "stored_run_id": a.run, "stored_exact_as_of": True, "capacity_mw": cap}, approve=lambda p: None, backend=be)
        rres = o.run({"dataset": a.dataset, "as_of": str(as_of), "horizon": 24, "budget_units": a.budget, "unit_mw": unit,
                      "stored_run_id": a.run, "stored_exact_as_of": True, "capacity_mw": cap}, approve=lambda p: None,
                     backend=be_rule)
        ralloc = {z: int(n) for z, n in (rres.proposal.get("allocation") or {}).items() if z in zones}
        alloc = {z: int(n) for z, n in (res.proposal.get("allocation") or {}).items() if z in zones}
        mid = np.stack([np.asarray(res.forecasts[z]["q50"]) for z in zones])
        lo = np.stack([np.asarray(res.forecasts[z]["q10"]) for z in zones])
        hi = np.stack([np.asarray(res.forecasts[z]["q90"]) for z in zones])
        naive = np.stack([hist[z][-168:][:24] for z in zones])  # même heure, 7 jours avant
        mae = float(np.mean(np.abs(mid - real) / real) * 100)
        mae_n = float(np.mean(np.abs(naive - real) / real) * 100)
        cover = float(np.mean((real >= lo) & (real <= hi)))
        u_none = unmet(real, cap, zones, {}, unit)
        eq = {z: 1 for z in zones[: a.budget]}  # répartition égale : un groupe sur les premières zones
        u_eq = unmet(real, cap, zones, eq, unit)
        u_ai = unmet(real, cap, zones, alloc, unit)
        u_rule = unmet(real, cap, zones, ralloc, unit)
        u_or = unmet(real, cap, zones, greedy(real, cap, zones, a.budget, unit), unit)
        avoided = u_none - u_ai
        capture = avoided / (u_none - u_or) if u_none - u_or > 1e-9 else float("nan")
        scores = {"eval.mae_pct": mae, "eval.mae_naive_pct": mae_n, "eval.skill_vs_naive": 1 - mae / mae_n if mae_n else 0.0,
                  "eval.coverage_q10_q90": cover, "eval.unmet_mwh_ai": u_ai, "eval.unmet_mwh_rule": u_rule, "eval.unmet_mwh_none": u_none,
                  "eval.avoided_mwh": avoided}
        if capture == capture:
            scores["eval.capture_vs_oracle"] = capture
        tid = (res.trace_url or "").rsplit("/", 1)[-1]
        if lf is not None and tid:
            for k, v in scores.items():
                try:
                    lf.create_score(trace_id=tid, name=k, value=float(v), comment=f"jour {day}, run {a.run}, éval {eval_id}")
                except Exception as e:
                    print("score non envoyé", k, repr(e), file=sys.stderr)
        row = [eval_id, day, res.run_id, tid, a.dataset, a.run, res.status, mae, mae_n, scores["eval.skill_vs_naive"], cover,
               sum(alloc.values()), u_none, u_eq, u_ai, u_rule, u_or, avoided, 0.0 if capture != capture else capture, res.cost_usd]
        rows.append(row)
        print(f"{day}  err {mae:5.2f}% vs naïf {mae_n:5.2f}%  couv {cover:4.0%}  unités {sum(alloc.values())}  "
              f"MWh non servis : aucun {u_none:8.0f} | égal {u_eq:8.0f} | IA {u_ai:8.0f} | règle {u_rule:8.0f} | oracle {u_or:8.0f}  ({res.status})")
    if lf is not None:
        lf.flush()
    if rows and not a.dry:
        cols = ["eval_id", "day", "run_id", "trace_id", "dataset", "forecast_run", "status", "mae_model_pct", "mae_naive_pct",
                "skill_vs_naive", "coverage", "units_used", "unmet_mwh_none", "unmet_mwh_equal", "unmet_mwh_ai", "unmet_mwh_rule",
                "unmet_mwh_oracle", "avoided_mwh", "capture_vs_oracle", "cost_usd"]
        store.ch_client().insert("eval_runs", rows, column_names=cols)
    df = pd.DataFrame(rows)
    if len(df):
        print(f"\nMOYENNE {len(df)} jours : erreur {df[7].mean():.2f}% (naïf {df[8].mean():.2f}%), couverture {df[10].mean():.0%}, "
              f"non servis IA {df[14].sum():.0f} MWh (règle sans LLM {df[15].sum():.0f}) contre aucun {df[12].sum():.0f}, égal {df[13].sum():.0f}, oracle {df[16].sum():.0f}; "
              f"coût {df[19].sum():.3f} $  [{eval_id}]")


if __name__ == "__main__":
    main()
