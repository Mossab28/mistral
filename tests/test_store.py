from datetime import timezone

import pandas as pd

from ahead import store


def test_forecast_rows_generic():
    times = pd.date_range("2020-07-14 13:00", periods=3, freq="h")
    rows = store.forecast_rows("r1", "ercot", "COAST", "2020-07-14T12:00Z", times, [1, 2, 3], [0, 1, 2], None,
                               model_id="mistralai/Timestral-28M")
    assert len(rows) == 3 and len(rows[0]) == len(store.FORECAST_COLS)
    assert rows[2][4] == 3 and rows[0][3].tzinfo == timezone.utc and rows[0][5].tzinfo is not None
    assert rows[0][7] == 0.0 and rows[0][8] is None and rows[0][12] == "28M"


def test_agent_row_json():
    r = store.agent_row("r1", 2, "critic", output={"ok": True}, cost_usd=0.01)
    assert len(r) == len(store.AGENT_COLS) and r[6] == '{"ok": true}' and r[11] == ""


def test_load_series_fills_nan(monkeypatch):
    df = pd.DataFrame({"ts": pd.date_range("2021-03-14", periods=4, freq="h", tz="UTC"), "value": [1.0, float("nan"), 3.0, float("nan")]})
    monkeypatch.setattr(store, "_ch_df", lambda q, p: df.iloc[::-1].copy())
    out = store.load_series("ercot", "COAST", "2021-03-14T03:00Z", 4)
    assert list(out["value"]) == [1.0, 2.0, 3.0, 3.0]


def test_pick_run_one_true_model_per_zone():
    t = pd.date_range("2021-02-15", periods=2, freq="h", tz="UTC")
    rows = []
    for run, eng, mid, created in (("real", "timestral", "mistralai/Timestral-28M", "2026-12-05 10:00"),
                                   ("fake", "timestral", "seasonal_naive", "2026-12-05 12:00")):
        for x in t:
            rows.append({"series_id": "COAST", "run_id": run, "target_ts": x, "as_of": t[0] - pd.Timedelta(hours=1),
                         "median": 1.0, "q10": None, "q90": None, "engine": eng, "model_id": mid, "covariates": "",
                         "created_at": pd.Timestamp(created, tz="UTC")})
    out = store.pick_run(pd.DataFrame(rows))
    assert list(out["run_id"]) == ["real", "real"] and bool(out["is_model"].all())
