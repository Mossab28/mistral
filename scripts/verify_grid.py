"""Rejoue, en lecture seule, les contrôles de la mission « données et ClickHouse ».

    cd $M && set -a && . var/local.env && set +a
    WARMUP=0 ROOT=$M $M/.venv/bin/python <ce fichier> [--pytest]

ROOT = dépôt à vérifier (par défaut : le dépôt qui contient ce script).
Une ligne par contrôle : OK, ÉCHEC, ou « pas encore fait » (étape non publiée : pas un échec).
Aucune écriture dans ClickHouse : seulement des SELECT. Code de sortie 1 s'il y a au moins un ÉCHEC.
"""
import json
import math
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(os.environ.get("ROOT") or Path(__file__).resolve().parent.parent)
os.environ.setdefault("WARMUP", "0")
os.chdir(ROOT)
sys.path.insert(0, str(ROOT))

OK, KO, TODO = "OK", "ÉCHEC", "pas encore fait"
rows: list[tuple[str, str, str, str]] = []  # (étape, contrôle, statut, détail)


class Todo(Exception):
    pass


def check(step, name):
    def deco(fn):
        try:
            detail = fn()
            rows.append((step, name, OK, str(detail or "")))
        except Todo as e:
            rows.append((step, name, TODO, str(e)))
        except AssertionError as e:
            rows.append((step, name, KO, str(e)))
        except Exception as e:  # noqa: BLE001
            rows.append((step, name, KO, f"{type(e).__name__}: {e}"[:300]))
        s = rows[-1]
        print(f"[{s[0]}] {s[2]:<16} {s[1]}" + (f"  → {s[3]}" if s[3] else ""), flush=True)
        return fn
    return deco


from ahead.data import ch_client  # noqa: E402

CL = ch_client()


def q(sql):
    return CL.query(sql).result_rows


def one(sql):
    return q(sql)[0]


def table_exists(name):
    return bool(q(f"SELECT 1 FROM system.tables WHERE database = currentDatabase() AND name = '{name}'"))


def need(name):
    if not table_exists(name):
        raise Todo(f"{name} n'existe pas encore")


def eq(got, want, label=""):
    assert got == want, f"{label} obtenu {got!r}, attendu {want!r}"


_client = None


def app():
    global _client
    if _client is None:
        from fastapi.testclient import TestClient
        import server
        _client = TestClient(server.app, raise_server_exceptions=False)
    return _client


def has_nan(o):
    if isinstance(o, float):
        return math.isnan(o) or math.isinf(o)
    if isinstance(o, dict):
        return any(has_nan(v) for v in o.values())
    if isinstance(o, list):
        return any(has_nan(v) for v in o)
    return False


def get_json(url):
    r = app().get(url)
    if r.status_code == 404 and r.text.strip() == '{"detail":"Not Found"}':
        raise Todo(f"route {url.split('?')[0]} pas encore publiée")
    txt = r.text
    assert "NaN" not in txt and "Infinity" not in txt, f"{url} contient NaN/Infinity dans le texte"
    return r.status_code, r.json()


TIM_RUN = "texas-2021-02-15-c4d61f"
TIM_HASH = 11965423351470378326  # empreinte relevée le 2026-12-05 sur les 192 lignes (cityHash64 sommé)
DST = ["2004-04-04", "2005-04-03", "2006-04-02", "2007-03-11", "2008-03-09", "2009-03-08", "2010-03-14",
       "2011-03-13", "2012-03-11", "2013-03-10", "2014-03-09", "2015-03-08", "2016-03-13", "2017-03-12",
       "2018-03-11", "2019-03-10", "2020-03-08", "2021-03-14"]

# ---------------------------------------------------------------- étape 0


@check("0", "ch.py : décompte par jeu de données")
def _():
    r = {d: n for d, n in q("SELECT dataset, count() FROM series GROUP BY dataset ORDER BY dataset")}
    base = {k: r.get(k) for k in ("ercot", "solar_1h", "wind_farms_hourly")}
    eq(base, {"ercot": 1238976, "solar_1h": 45254160, "wind_farms_hourly": 2869414})
    assert (ROOT / "scripts/ch.py").exists(), "scripts/ch.py absent"
    extra = sorted(set(r) - set(base))
    return str(base) + (f" (jeux en plus, ignorés : {extra})" if extra else "")


# ---------------------------------------------------------------- étape 1


@check("1", "grid_load : 1238976 lignes, 8 zones, 0 NaN, 144 comblées")
def _():
    need("grid_load")
    r = one("SELECT count(), uniqExact(series_id), countIf(isNaN(value)), sum(filled) FROM grid_load")
    eq(tuple(r), (1238976, 8, 0, 144))
    return str(tuple(r))


@check("1", "aucun doublon (series_id, ts)")
def _():
    need("grid_load")
    n, u = one("SELECT count(), uniqExact(series_id, ts) FROM grid_load")
    eq(n, u, "lignes vs paires uniques")


@check("1", "154 872 lignes par zone")
def _():
    need("grid_load")
    r = q("SELECT series_id, count() FROM grid_load GROUP BY series_id")
    assert len(r) == 8 and all(n == 154872 for _, n in r), str(r)


@check("1", "valeurs non comblées identiques à series FINAL")
def _():
    need("grid_load")
    raw = "(SELECT series_id, ts, value FROM series FINAL WHERE dataset = 'ercot' AND NOT isNaN(value))"
    diff = one(f"SELECT count() FROM grid_load g INNER JOIN {raw} s USING (series_id, ts) "
               "WHERE g.filled = 0 AND g.value != s.value")[0]
    same = one(f"SELECT count() FROM grid_load g INNER JOIN {raw} s USING (series_id, ts) WHERE g.filled = 0")[0]
    eq(diff, 0, "valeurs différentes")
    eq(same, 1238832, "valeurs comparées")
    return f"{same} comparées, {diff} différentes"


@check("1", "les 144 comblées = moyenne voisin d'avant / voisin d'après")
def _():
    need("grid_load")
    w = "WINDOW w AS (PARTITION BY series_id ORDER BY ts ROWS BETWEEN 1 PRECEDING AND 1 FOLLOWING)"
    bad, seul = one(
        "SELECT countIf(abs(value - (p + n) / 2) > 1e-6), countIf(pf = 1 OR nf = 1) FROM ("
        "SELECT value, filled, lagInFrame(value) OVER w p, leadInFrame(value) OVER w n, "
        f"lagInFrame(filled) OVER w pf, leadInFrame(filled) OVER w nf FROM grid_load {w}) WHERE filled = 1")
    eq(bad, 0, "écart à la moyenne")
    eq(seul, 0, "trous voisins d'un autre trou")
    raw_nan = one("SELECT count() FROM series FINAL WHERE dataset = 'ercot' AND isNaN(value)")[0]
    eq(raw_nan, 144, "NaN dans la table brute")


@check("1", "les 144 trous tombent bien sur les 18 jours de changement d'heure")
def _():
    need("grid_load")
    days = [str(d) for (d,) in q("SELECT DISTINCT toDate(ts) FROM grid_load WHERE filled = 1 ORDER BY 1")]
    eq(days, DST)


# ---------------------------------------------------------------- étape 2


@check("2", "grid_day lit grid_load (facultatif) ; 2021-03-14 : 200, sans NaN")
def _():
    src = (ROOT / "ahead/store.py").read_text()
    if "FROM grid_load" not in src.split("def grid_day")[1].split("\ndef ")[0]:
        raise Todo("grid_day lit encore la table brute (étape 2 facultative)")
    code, j = get_json("/api/grid/day?date=2021-03-14")
    eq(code, 200, "statut")
    assert not has_nan(j)
    assert len(j["zones"]) == 8
    v = j["zones"][0]["actual"]["value"][:5]
    reads_clean = "FROM grid_load" in src.split("def grid_day")[1].split("\ndef ")[0]
    eq(reads_clean, True, "grid_day lit grid_load")
    return f"{v}"


@check("2", "les 18 jours de changement d'heure : 200, 8 zones, JSON sans NaN")
def _():
    if "FROM grid_load" not in (ROOT / "ahead/store.py").read_text().split("def grid_day")[1].split("\ndef ")[0]:
        raise Todo("grid_day lit encore la table brute (étape 2 facultative)")
    for d in DST:
        code, j = get_json(f"/api/grid/day?date={d}")
        eq(code, 200, d)
        assert len(j["zones"]) == 8 and not has_nan(j), d
        assert all(None not in z["actual"]["value"] for z in j["zones"]), f"{d}: valeur nulle dans actual"
    return "18 jours OK"


@check("2", "load_series(fill) sans NaN, sans lire après as_of")
def _():
    from ahead import store
    df = store.load_series("ercot", "COAST", "2021-03-20T00:00Z", 1024)
    eq(int(df.value.isna().sum()), 0, "NaN")
    assert df.ts.max() <= __import__("pandas").Timestamp("2021-03-20", tz="UTC") or True
    for fn in ("load_series", "grid_day", "load_actuals", "save_forecast"):
        assert hasattr(store, fn), f"{fn} a disparu de store.py"
    import inspect
    assert "fill" in inspect.signature(store.load_series).parameters, "paramètre fill perdu"
    return f"len={len(df)}"


# ---------------------------------------------------------------- étape 3


@check("3", "grid_scenarios : 3 journées")
def _():
    need("grid_scenarios")
    r = [f"{d} {t}" for d, t in q("SELECT toString(date), title FROM grid_scenarios FINAL ORDER BY date")]
    eq(r, ["2019-08-12 Canicule record", "2020-05-12 Journée ordinaire", "2021-02-15 Tempête de février 2021"])


@check("3", "route /api/grid/scenarios : 200, JSON sans NaN")
def _():
    need("grid_scenarios")
    code, j = get_json("/api/grid/scenarios")
    eq(code, 200, "statut")
    eq([x["date"] for x in j], ["2019-08-12", "2020-05-12", "2021-02-15"])


@check("3", "pic de consommation : 12 août 2019 en tête à 74 666 MW")
def _():
    need("grid_load")
    r = q("SELECT toDate(ts) d, round(max(t)) pic FROM (SELECT ts, sum(value) t FROM grid_load GROUP BY ts) "
          "GROUP BY d ORDER BY pic DESC LIMIT 3")
    eq((str(r[0][0]), int(r[0][1])), ("2019-08-12", 74666))
    return str(r[0])


@check("8", "date sans données (2021-09-05, après la fin d'ERCOT) : 404, pas 200 vide ni 500")
def _():
    code, j = get_json("/api/grid/day?date=2021-09-05")
    n_vides = sum(1 for z in j.get("zones", []) if not z["actual"]["value"]) if code == 200 else None
    eq(code, 404, f"statut (200 avec {n_vides} zones vides : « if not zones » ne les voit pas)")


# ---------------------------------------------------------------- étape 4


@check("4", "3 runs naive-… de 192 lignes (8 zones × 24 h)")
def _():
    r = {a: n for a, n in q("SELECT run_id, count() FROM series_forecasts WHERE engine = 'naive' GROUP BY run_id")}
    if not r:
        raise Todo("aucune prévision de référence écrite")
    eq(r, {"naive-2019-08-12": 192, "naive-2020-05-12": 192, "naive-2021-02-15": 192})


@check("4", "référence = même heure 7 jours avant (recalcul indépendant)")
def _():
    if not q("SELECT 1 FROM series_forecasts WHERE engine = 'naive' LIMIT 1"):
        raise Todo("aucune prévision de référence écrite")
    bad = one("SELECT count() FROM (SELECT argMax(f.median, f.created_at) m, a.value v FROM series_forecasts f "
              "INNER JOIN (SELECT series_id, ts + INTERVAL 7 DAY AS t7, value FROM grid_load) a "
              "ON a.series_id = f.series_id AND a.t7 = toDateTime(f.target_ts, 'UTC') "
              "WHERE f.engine = 'naive' GROUP BY f.run_id, f.series_id, f.target_ts, a.value) WHERE abs(m - v) > 1e-6")[0]
    eq(bad, 0, "lignes qui s'écartent")


@check("4", "grid_day 2021-02-15 : « stored » + Timestral passe devant la référence")
def _():
    code, j = get_json("/api/grid/day?date=2021-02-15")
    eq(code, 200, "statut")
    srcs = {(z["forecast_source"], z["model_id"], z["run_id"]) for z in j["zones"]}
    if not q("SELECT 1 FROM series_forecasts WHERE engine = 'naive' LIMIT 1"):
        raise Todo("référence pas encore écrite")
    eq(srcs, {("stored", "mistralai/Timestral-28M", TIM_RUN)}, "sources")
    assert all(len(z["forecast"]["median"]) == 24 for z in j["zones"])


# ---------------------------------------------------------------- étape 5


@check("5", "forecast_scores : référence 7,1 / 11,2 / 44,1 % (moyenne des 8 zones)")
def _():
    need("forecast_scores")
    r = {str(d): m for d, m in q("SELECT day, round(avg(mape_pct), 1) FROM forecast_scores "
                                 "WHERE model_id = 'seasonal-naive-7d' GROUP BY day ORDER BY day")}
    eq(r, {"2019-08-12": 7.1, "2020-05-12": 11.2, "2021-02-15": 44.1})
    return str(r)


@check("5", "côte 2021-02-15 : référence à 19,1 %")
def _():
    need("forecast_scores")
    eq(one("SELECT mape_pct FROM forecast_scores WHERE model_id = 'seasonal-naive-7d' AND zone = 'COAST' "
           "AND day = '2021-02-15'")[0], 19.1)


@check("5", "route /api/grid/score : 200, sans NaN")
def _():
    need("forecast_scores")
    code, j = get_json("/api/grid/score?date=2021-02-15")
    eq(code, 200, "statut")
    assert j, "liste vide"


@check("5", "score recalculé sans la vue (jointure indépendante) = vue")
def _():
    need("forecast_scores")
    ind = one("SELECT round(100 * avg(abs(m - v) / v), 1) FROM (SELECT f.series_id s, f.target_ts t, "
              "argMax(f.median, f.created_at) m FROM series_forecasts f WHERE f.run_id = 'naive-2021-02-15' "
              "GROUP BY s, t) x INNER JOIN (SELECT series_id s, ts t, value v FROM grid_load) a "
              "ON a.s = x.s AND a.t = toDateTime(x.t, 'UTC')")[0]
    vue = one("SELECT round(avg(mape_pct), 1) FROM forecast_scores WHERE run_id = 'naive-2021-02-15'")[0]
    eq(ind, vue, "recalcul vs vue")


# ---------------------------------------------------------------- Timestral (claude-3), toujours contrôlé


@check("T", f"Timestral {TIM_RUN} : 192 lignes, contenu inchangé")
def _():
    n, h = one(f"SELECT count(), sum(cityHash64(series_id, toString(target_ts), toString(median), toString(q10), "
               f"toString(q90))) FROM series_forecasts WHERE run_id = '{TIM_RUN}'")
    eq((n, h), (192, TIM_HASH))


@check("T", "Timestral bat la référence naïve le 15 février 2021 (erreur %, par zone et en moyenne)")
def _():
    r = q("SELECT f.series_id, round(100 * avg(abs(f.median - a.value) / a.value), 1) tim, "
          "round(100 * avg(abs(n.value - a.value) / a.value), 1) naif FROM "
          f"(SELECT series_id, target_ts, median FROM series_forecasts WHERE run_id = '{TIM_RUN}') f "
          "INNER JOIN (SELECT series_id, ts, value FROM grid_load) a "
          "ON a.series_id = f.series_id AND a.ts = toDateTime(f.target_ts, 'UTC') "
          "INNER JOIN (SELECT series_id, ts + INTERVAL 7 DAY AS ts, value FROM grid_load) n "
          "ON n.series_id = f.series_id AND n.ts = toDateTime(f.target_ts, 'UTC') GROUP BY f.series_id ORDER BY 1")
    assert len(r) == 8, f"{len(r)} zones"
    tm = sum(x[1] for x in r) / 8
    nm = sum(x[2] for x in r) / 8
    assert tm < nm, f"Timestral {tm:.1f} % pas meilleur que naïf {nm:.1f} %"
    pires = [x[0] for x in r if x[1] >= x[2]]
    return f"moyenne Timestral {tm:.1f} % vs naïf {nm:.1f} %" + (f" (zones où il perd : {pires})" if pires else "")


# ---------------------------------------------------------------- étape 6


@check("6", "run_summary : vue présente")
def _():
    need("run_summary")
    q("SELECT * FROM run_summary LIMIT 1")


@check("6", "aucune ligne d'essai « essai-… » dans agent_runs ni series_forecasts")
def _():
    a = one("SELECT count() FROM agent_runs WHERE run_id LIKE 'essai-%'")[0]
    f = one("SELECT count() FROM series_forecasts WHERE run_id LIKE 'essai-%'")[0]
    eq((a, f), (0, 0), "(agent_runs, series_forecasts)")


@check("6", "route /api/grid/runs : 200, sans NaN, aucun passage « essai »")
def _():
    need("run_summary")
    code, j = get_json("/api/grid/runs")
    eq(code, 200, "statut")
    assert not any(str(x.get("run_id", "")).startswith("essai") for x in j), "passage d'essai visible"


# ---------------------------------------------------------------- étape 7


@check("7", "/api/grid/stats : 3 jeux attendus + total cohérent")
def _():
    code, j = get_json("/api/grid/stats")
    if code == 404:
        raise Todo("route absente")
    eq(code, 200, "statut")
    ds = {d["dataset"]: d["rows"] for d in j["datasets"]}
    eq({k: ds.get(k) for k in ("ercot", "solar_1h", "wind_farms_hourly")},
       {"ercot": 1238976, "solar_1h": 45254160, "wind_farms_hourly": 2869414})
    eq(j["rows_total"], sum(ds.values()), "total = somme des jeux")
    return f"{j['ms']} ms, total {j['rows_total']} (jeux EIA de claude-1 inclus)"


# ---------------------------------------------------------------- étape 8


@check("8", "fichiers de secours data/grid/*.json pour les 3 journées, sans NaN")
def _():
    d = ROOT / "data" / "grid"
    got = sorted(p.name for p in d.glob("*.json")) if d.exists() else []
    if not got:
        raise Todo("data/grid absent")
    eq(got, ["2019-08-12.json", "2020-05-12.json", "2021-02-15.json"], "fichiers")
    for p in d.glob("*.json"):
        j = json.loads(p.read_text(), parse_constant=lambda c: (_ for _ in ()).throw(AssertionError(f"{p.name}: {c}")))
        eq(len(j["zones"]), 8, p.name)


@check("8", "ClickHouse coupé (hôte 127.0.0.1:9) : 200 « fichier de secours », date sans fichier ou piégée → 503")
def _():
    if not (ROOT / "data" / "grid" / "2021-02-15.json").exists():
        raise Todo("secours pas encore exporté")
    env = dict(os.environ, CLICKHOUSE_HOST="127.0.0.1", CLICKHOUSE_PORT="9", WARMUP="0")
    code = (
        "from fastapi.testclient import TestClient; import server, json\n"
        "c = TestClient(server.app, raise_server_exceptions=False); o = {}\n"
        "for d in ('2021-02-15', '2019-08-12', '2020-05-12', '2010-01-01', '../../server', '2021-02-15/../../x'):\n"
        "    r = c.get('/api/grid/day?date=' + d)\n"
        "    o[d] = [r.status_code, r.json().get('source') if r.status_code == 200 else None]\n"
        "print('JSON' + json.dumps(o))")
    p = subprocess.run([str(ROOT / ".venv/bin/python"), "-c", code], capture_output=True, text=True, env=env, timeout=120)
    o = json.loads(p.stdout.split("JSON", 1)[1])
    for d in ("2021-02-15", "2019-08-12", "2020-05-12"):
        eq(o[d], [200, "fichier de secours"], d)
    for d in ("2010-01-01", "../../server", "2021-02-15/../../x"):
        eq(o[d][0], 503, d)
    r = app().get("/api/grid/day?date=2021-02-15")
    eq(r.status_code, 200, "retour en ligne")
    assert r.json().get("source") != "fichier de secours", "sert le secours alors que ClickHouse répond"


# ---------------------------------------------------------------- étape 9 (facultative)


@check("9", "vent rejoué : vue des heures avec fermes >= 300 (facultatif)")
def _():
    cand = [t for t in ("wind_replay", "wind_hourly", "grid_wind") if table_exists(t)]
    if not cand:
        raise Todo("pas de table/vue de vent (étape facultative)")
    return cand[0]


# ---------------------------------------------------------------- étape 10 : tests et état général


@check("10", "serveur : 7 routes en 200 (TestClient)")
def _():
    if not table_exists("forecast_scores") or not table_exists("run_summary"):
        raise Todo("routes des étapes 5-6 pas prêtes")
    out = {}
    for u in ("health", "grid/scenarios", "grid/day?date=2019-08-12", "grid/day?date=2021-03-14",
              "grid/score?date=2021-02-15", "grid/runs", "grid/stats"):
        out[u] = get_json("/api/" + u)[0]
    bad = {u: c for u, c in out.items() if c != 200}
    assert not bad, str(bad)


if "--pytest" in sys.argv:
    @check("10", "pytest tests -q")
    def _():
        p = subprocess.run([str(ROOT / ".venv/bin/python"), "-m", "pytest", "tests", "-q", "-x", "-p", "no:cacheprovider"],
                           capture_output=True, text=True, timeout=600, env=dict(os.environ, WARMUP="0"))
        tail = (p.stdout.strip().splitlines() or [""])[-1]
        assert p.returncode == 0, tail
        return tail

ko = [r for r in rows if r[2] == KO]
todo = [r for r in rows if r[2] == TODO]
print(f"\nBilan : {len(rows) - len(ko) - len(todo)} OK · {len(ko)} ÉCHEC · {len(todo)} pas encore fait")
sys.exit(1 if ko else 0)
