"""Garde-fous du brief : pas de fuite temporelle, actions bornées, reveal après prévision."""
import numpy as np
import pandas as pd
import pytest

from ahead import agent
from ahead.contracts import Decision, ForecastOut, Mode
from ahead.data import load_future, load_history
from ahead.features import news_signal, usable_news, vol_bps
from ahead.forecast import forecast, horizon_starts
from ahead.replay import RUNS, load_actuals, run_replay, scenarios

AS_OF = pd.Timestamp("2026-11-20T19:16:00Z")


def test_history_is_point_in_time():
    c, n = load_history(AS_OF)
    assert len(c) > 0
    assert c.available_at.max() <= AS_OF
    assert c.end.max() <= AS_OF
    assert (n.available_at <= AS_OF).all()


def test_future_starts_at_bar_containing_as_of():
    f = load_future(AS_OF)
    assert len(f) == 6
    assert f.start.iloc[0] == AS_OF.floor("5min")
    c, _ = load_history(AS_OF)
    assert f.start.iloc[0] >= c.start.max() + pd.Timedelta(minutes=5)


def test_horizon_preopen_maps_to_session_open():
    t = horizon_starts(pd.Timestamp("2026-11-12T13:52:41Z"), 6)
    assert t[0] == pd.Timestamp("2026-11-12T14:30:00Z") and t[-1] == pd.Timestamp("2026-11-12T14:55:00Z")


def test_vol_ignores_overnight_gap():
    c = pd.DataFrame({"start": pd.to_datetime(["2026-11-19T20:55:00Z", "2026-11-20T14:30:00Z"]),
                      "open": [100.0, 90.0], "close": [100.0, 90.9]})
    v = vol_bps(c)
    assert v[1] == pytest.approx(abs(np.log(90.9 / 90.0)) * 1e4)


def test_news_signal_ignores_future_news():
    news = pd.DataFrame({"id": ["a", "b"], "available_at": pd.to_datetime(["2026-11-20T19:00:00Z", "2026-11-20T19:20:00Z"]),
                         "importance": [2, 3]})
    starts = list(pd.date_range("2026-11-20T18:50:00Z", periods=8, freq="5min"))
    s = news_signal(starts, news, AS_OF)
    assert s[:2].sum() == 0 and s[2] == pytest.approx(2.0)
    assert s[-1] < 2.0  # décroissance, et l'annonce b (après as_of) n'ajoute rien
    s_all = news_signal(starts, news, pd.Timestamp("2026-11-20T19:30:00Z"))
    assert s_all[-1] > s[-1]


def test_usable_news_drops_date_only_and_dupes():
    news = pd.DataFrame({"id": ["a", "b", "c"], "importance": [3, 3, 2],
                         "available_at": ["2026-11-12T13:52:41Z", "2026-11-12T13:52:41Z", "2026-11-13T00:00:00Z"]})
    u = usable_news(news)
    assert list(u.id) in (["a"], ["b"])


def test_rule_decision_and_validation():
    fc = ForecastOut(times=[], median=[30] * 6, score=30, threshold=13, is_spike=True)
    assert agent.rule_decision(fc, None).action == "pause_new_orders"
    fc2 = ForecastOut(times=[], median=[2] * 6, score=2, threshold=13, is_spike=False)
    assert agent.rule_decision(fc2, None).action == "keep_config"
    with pytest.raises(Exception):
        Decision(action="buy_everything", rationale="x")


def test_mistral_invalid_action_falls_back(monkeypatch):
    monkeypatch.setattr(agent.settings.__class__, "mistral_enabled", property(lambda s: True))
    monkeypatch.setattr(agent, "_chat", lambda *a, **k: ({"action": "sell_all", "rationale": "x"}, {}))
    fc = ForecastOut(times=[], median=[30] * 6, score=30, threshold=13, is_spike=True)
    d = agent.recommend(fc, None)
    assert d.source == "rule-fallback" and d.action in agent.ALLOWED


def test_mistral_valid_action(monkeypatch):
    monkeypatch.setattr(agent.settings.__class__, "mistral_enabled", property(lambda s: True))
    monkeypatch.setattr(agent, "_chat", lambda *a, **k: (
        {"action": "monitor", "rationale": "Score near threshold.", "duration_minutes": 20, "confidence": "low"}, {}))
    fc = ForecastOut(times=[], median=[12] * 6, score=12, threshold=13, is_spike=False)
    d = agent.recommend(fc, {"title": "t", "importance": 1})
    assert d.source == "mistral" and d.action == "monitor" and d.status == "proposed"


def test_replay_then_actuals():
    sid = scenarios()[0]["id"]
    with pytest.raises(KeyError):
        load_actuals("nope")
    run = run_replay(sid, mode=Mode.baseline)
    assert run.status == "ok" and len(run.forecast.median) == 6 and run.decision is not None
    a = load_actuals(run.run_id)
    assert len(a["actual_bps"]) == 6
    assert pd.Timestamp(a["times"][0]) >= pd.Timestamp(run.as_of).floor("5min")


def test_all_scenarios_have_full_horizon():
    for s in scenarios():
        assert len(load_future(s["as_of"], s["symbol"])) == 6, s["id"]


@pytest.mark.slow
def test_timestral_forecast_runs():
    pytest.importorskip("timestral")
    from ahead.config import settings
    object.__setattr__(settings, "forecast_engine", "timestral")
    c, n = load_history(AS_OF)
    fc = forecast(c, n, AS_OF, mode=Mode.market_news)
    object.__setattr__(settings, "forecast_engine", "baseline")
    assert fc.engine.startswith("mistralai/") and len(fc.q90) == 6


def test_forecast_rows_one_per_step():
    """Chaque prévision donne une ligne par pas, avec le modèle et sa taille (règle du hackathon)."""
    from ahead.replay import FORECAST_COLUMNS, forecast_rows, model_size, run_replay

    assert model_size("mistralai/Timestral-28M") == "28M"
    assert model_size("persistence") == ""
    run = run_replay("nvda-2026-11-20-sec-probe", mode="baseline", with_decision=False, trace=False)
    rows = forecast_rows(run)
    assert len(rows) == run.horizon and all(len(r) == len(FORECAST_COLUMNS) for r in rows)
    assert [r[4] for r in rows] == list(range(1, run.horizon + 1))
    assert all(r[3].tzinfo is not None and r[5].tzinfo is not None for r in rows)  # jamais d'heure naïve
    assert rows[0][3] == run.as_of
