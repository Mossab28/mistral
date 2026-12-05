from fastapi.testclient import TestClient

import server
from ahead import live_forecast as lf


def test_sql_champion():
    send, write = lf.build_sql("2026-11-20", "https://svc", "job1", "live-x")
    assert "toDateTime('2026-11-20 06:00:00', 'UTC')" in send          # minuit au Texas en hiver
    assert "numbers(2072)" in send and "kind = 'fc_d1'" in send         # 2 048 h + 24 h, température prévue la veille
    assert "INSERT INTO FUNCTION url('https://svc/job/job1'" in send
    assert write.startswith("INSERT INTO series_forecasts") and "run_id=live-x" in write
    assert str(lf.t0_for("2026-07-15")) == "2026-07-15 05:00:00+00:00"  # heure d'été


def test_live_indisponible(monkeypatch):
    monkeypatch.delenv("TIMESTRAL_SVC", raising=False)
    c = TestClient(server.app)
    r = c.post("/api/grid/forecast-live", json={"date": "2026-11-20"})
    assert r.status_code == 503 and "TIMESTRAL_SVC" in r.json()["detail"]
    assert c.post("/api/grid/forecast-live", json={"date": "pas-une-date"}).status_code in (400, 503)


def test_sql_journees_historiques():
    send, write = lf.build_sql("2019-08-12", "https://svc", "job2", "live-y")
    assert "toDateTime('2019-08-12 00:00:00', 'UTC')" in send            # historique ERCOT : heure du Texas telle quelle
    assert "dataset = 'ercot'" in send and "dataset=ercot&" in write
    assert lf.dataset_for("2021-02-15") == "ercot" and lf.dataset_for("2026-11-20") == "ercot_eia"
