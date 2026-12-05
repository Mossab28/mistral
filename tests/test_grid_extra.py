import json
from types import SimpleNamespace

from fastapi import HTTPException
from fastapi.testclient import TestClient

import server


def test_routes_sans_nan():
    c = TestClient(server.app)
    for url in ("/api/grid/scenarios", "/api/grid/score?date=2019-08-12", "/api/grid/runs", "/api/grid/stats"):
        r = c.get(url)
        assert r.status_code == 200, url
        json.loads(r.text, parse_constant=lambda x: (_ for _ in ()).throw(ValueError(x)))  # NaN interdit
    assert len(c.get("/api/grid/scenarios").json()) >= 3
    stats = c.get("/api/grid/stats").json()
    if stats.get("source") != "fichier de secours":  # ClickHouse joignable : la vraie base fait 49 M de points
        assert stats["rows_total"] > 1_000_000
    else:
        assert stats["rows_total"] > 0


def test_secours_sans_clickhouse(monkeypatch):
    def hs(*a, **k):
        raise ConnectionError("ClickHouse HS")
    for fn in ("_grid_scenarios", "_grid_scores", "_grid_runs", "_grid_stats"):
        monkeypatch.setattr(server, fn, hs)
    c = TestClient(server.app)
    r = c.get("/api/grid/scenarios")
    assert r.status_code == 200 and r.headers["x-source"] == "fichier de secours"
    assert {s["date"] for s in r.json()} >= {"2019-08-12", "2020-05-12", "2021-02-15"}
    sc = c.get("/api/grid/score?date=2026-11-20").json()
    assert len(sc) == 8 and all(0 < z["mape_pct"] < 50 and 0 <= z["dans_fourchette_pct"] <= 100 for z in sc)
    assert all(z["dans_fourchette_pct"] is None for z in c.get("/api/grid/score?date=2019-08-12").json())
    assert c.get("/api/grid/runs").json() == []
    assert c.get("/api/grid/stats").json()["rows_total"] > 0
    assert c.get("/api/grid/score?date=2098-01-01").json() == []


def test_secours_503(tmp_path, monkeypatch):
    (tmp_path / "grid").mkdir()
    (tmp_path / "grid" / "2099-01-01.json").write_text(json.dumps({"zones": [1]}))
    monkeypatch.setattr(server, "settings", SimpleNamespace(data_dir=tmp_path))

    @server.app.get("/api/grid/day")
    def _day_hs(date: str = ""):
        raise HTTPException(503, "HS")

    server.app.router.routes.insert(0, server.app.router.routes.pop())  # avant le montage statique

    r = TestClient(server.app).get("/api/grid/day?date=2099-01-01")
    assert r.status_code == 200 and r.json()["source"] == "fichier de secours"
    assert TestClient(server.app).get("/api/grid/day?date=2098-01-01").status_code == 503
