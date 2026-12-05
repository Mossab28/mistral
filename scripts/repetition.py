"""Étape 10 : répétition complète sur un vrai serveur, comme devant le jury.

    .venv/bin/python scripts/repetition.py            # ports 3151 (base allumée) et 3152 (base coupée)
    .venv/bin/python scripts/repetition.py 8001 8002
    .venv/bin/python scripts/repetition.py --agents   # en plus : lance un vrai passage d'agents et l'approuve
    TIMESTRAL_SVC=https://… .venv/bin/python scripts/repetition.py --live
                                                      # en plus : fait prévoir Timestral en direct (ClickHouse appelle
                                                      # le service par SQL) ; il faut l'adresse du service de Gabriel
                                                      # (≈ 30 s, un appel Mistral, écrit 7 lignes dans agent_runs)

Lance uvicorn pour de vrai, appelle chaque adresse que le jeu utilise, contrôle le contenu (pas seulement le
code 200), puis relance un second serveur avec ClickHouse injoignable pour voir les fichiers de secours.
Les deux serveurs sont arrêtés à la fin. Sort avec le code 1 s'il y a un échec.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(os.environ.get("ROOT", Path(__file__).resolve().parent.parent))
DAYS = ["2019-08-12", "2020-05-12", "2021-02-15"]
RECENT = "2026-11-20"  # journée de démo de la page du jeu (données récentes, Timestral-123M)
ZONES = {"COAST", "EAST", "FAR_WEST", "NORTH", "NORTH_C", "SOUTHERN", "SOUTH_C", "WEST"}
SLOW_S = 1.0
fails: list[str] = []


def get(port: int, path: str):
    t = time.time()
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}{path}", timeout=60) as r:
            code, body = r.status, r.read()
    except urllib.error.HTTPError as e:
        code, body = e.code, e.read()
    try:
        data = json.loads(body)
    except Exception:
        data = None
    return code, data, time.time() - t


def post(port: int, path: str, body: dict, timeout: int = 180):
    t = time.time()
    req = urllib.request.Request(f"http://127.0.0.1:{port}{path}", data=json.dumps(body).encode(),
                                 headers={"content-type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            code, raw = r.status, r.read()
    except urllib.error.HTTPError as e:
        code, raw = e.code, e.read()
    try:
        data = json.loads(raw)
    except Exception:
        data = None
    return code, data, time.time() - t


def page(port: int, path: str):
    """Comme get, mais rend le texte de la page (suit les redirections)."""
    t = time.time()
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}{path}", timeout=60) as r:
            code, body = r.status, r.read()
    except urllib.error.HTTPError as e:
        code, body = e.code, e.read()
    return code, body.decode("utf-8", "replace"), time.time() - t


def line(ok: bool, label: str, code: int, dt: float, detail: str = "", slow_s: float = SLOW_S) -> None:
    if not ok:
        fails.append(label)
    slow = "  (lent)" if dt > slow_s else ""
    print(f"{'OK   ' if ok else 'ÉCHEC'} {label:<34} {code}  {dt * 1000:5.0f} ms{slow}  {detail}")


def start(port: int, **env) -> subprocess.Popen:
    p = subprocess.Popen([str(ROOT / ".venv/bin/uvicorn"), "server:app", "--host", "127.0.0.1", "--port", str(port)],
                         cwd=ROOT, env=dict(os.environ, WARMUP="0", **env),
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(120):
        try:
            urllib.request.urlopen(f"http://127.0.0.1:{port}/api/health", timeout=2)
            return p
        except Exception:
            if p.poll() is not None:
                break
            time.sleep(0.5)
    p.kill()
    sys.exit(f"le serveur n'a pas démarré sur le port {port}")


def day_detail(d: dict) -> tuple[bool, str]:
    zs = d.get("zones", [])
    full = (
        {z["zone"] for z in zs} == ZONES
        and all(len(z["actual"]["value"]) == 24 and len(z["forecast"]["median"]) == 24 for z in zs)
        and all(v is not None for z in zs for v in z["actual"]["value"] + z["forecast"]["median"])
    )
    models = sorted({z["model_id"] or z["forecast_source"] for z in zs})
    return full, f"{len(zs)} zones × 24 h, prévision : {', '.join(models)}"


def main() -> None:
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    with_agents = "--agents" in sys.argv[1:]
    with_live = "--live" in sys.argv[1:]
    p1, p2 = (int(a) for a in (args[:2] + ["3151", "3152"])[:2])

    print(f"== 1. Vrai serveur, base allumée (port {p1}) ==")
    srv = start(p1)
    try:
        c, d, t = get(p1, "/api/health")
        line(c == 200 and d.get("ok") is True and d.get("data_backend") == "clickhouse", "health", c, t,
             f"données : {d.get('data_backend')}, Langfuse : {d.get('langfuse')}, Mistral : {d.get('mistral')}")
        c, d, t = get(p1, "/api/grid/scenarios")
        line(c == 200 and [s["date"] for s in d] == DAYS, "grid/scenarios", c, t, " · ".join(s["title"] for s in d or []))
        for day in DAYS:
            c, d, t = get(p1, f"/api/grid/day?date={day}")
            ok, det = day_detail(d) if c == 200 else (False, str(d)[:80])
            line(c == 200 and ok and "source" not in d, f"grid/day?date={day}", c, t, det)
        c, d, t = get(p1, f"/api/grid/day?date={RECENT}&dataset=ercot_eia")
        ok, det = day_detail(d) if c == 200 else (False, str(d)[:80])
        ranged = c == 200 and all(z["forecast"]["q10"] and z["forecast"]["q90"] and z.get("capacity_mw") for z in d["zones"])
        line(c == 200 and ok and ranged and "Timestral" in det, f"grid/day?date={RECENT} (récent)", c, t,
             det + (", fourchette et capacité présentes" if ranged else ", fourchette ou capacité ABSENTE"))
        c, d, t = get(p1, "/api/grid/day?date=2021-03-14")
        ok, det = day_detail(d) if c == 200 else (False, str(d)[:80])
        line(c == 200 and ok, "grid/day?date=2021-03-14", c, t, "changement d'heure, trou comblé · " + det)
        c, d, t = get(p1, "/api/grid/day?date=2030-01-01")
        line(c == 404, "grid/day?date=2030-01-01", c, t, "date sans données : refus propre attendu (404)")
        for day in DAYS:
            c, d, t = get(p1, f"/api/grid/score?date={day}")
            by: dict[str, list[float]] = {}
            for r in d if c == 200 else []:
                by.setdefault(r["model_id"], []).append(r["mape_pct"])
            det = " · ".join(f"{m} {sum(v) / len(v):.1f} %" for m, v in sorted(by.items()))
            line(c == 200 and by and all(len(v) == 8 for v in by.values()), f"grid/score?date={day}", c, t, "erreur moyenne : " + det)
        c, d, t = get(p1, "/api/grid/runs")
        essais = [r["run_id"] for r in d or [] if "essai" in r["run_id"].lower()]
        line(c == 200 and not essais, "grid/runs", c, t,
             f"{len(d or [])} passages, aucun « essai »" if not essais else f"passages d'essai : {essais}")
        champs = bool(d) and all("trace_url" in r and "decision" in r for r in d)
        line(c == 200 and champs, "grid/runs : lien de trace", c, t,
             f"{sum(1 for r in d or [] if r.get('trace_url'))} passages sur {len(d or [])} avec un lien Langfuse" if champs
             else "champs trace_url / decision absents")
        c, d, t = post(p1, "/api/grid/approve", {"run_id": "run_repetition_inconnu", "approved": True})
        line(c == 404, "grid/approve (passage inconnu)", c, t, "refusé proprement : 404 attendu")
        if with_agents:
            c, d, t = post(p1, "/api/grid/orchestrate", {"date": RECENT, "budget_units": 4})
            ok = (c == 200 and d.get("status") == "awaiting_approval" and len(d.get("steps", [])) >= 6
                  and bool(d.get("trace_url")) and d["steps"][-1]["status"] == "waiting_human")
            mistral = [st["agent"] for st in (d or {}).get("steps", []) if "mistral" in str(st.get("model"))]
            line(ok and bool(mistral), "grid/orchestrate", c, t,
                 f"{d['run_id']} · {len(d['steps'])} étapes · en attente de l'humain · Mistral appelé par : "
                 f"{', '.join(mistral) or 'personne'}" if ok else str(d)[:200], slow_s=60)
            # l'orchestrateur (Mistral Large) et le rédacteur (modèle Mistral plus petit) doivent avoir vraiment
            # appelé un modèle Mistral : pas de retombée silencieuse sur la règle
            manque = [a for a in ("orchestrator", "drafter") if a not in mistral]
            line(ok and not manque, "grid/orchestrate : 2 appels Mistral", c, 0.0,
                 "orchestrateur et rédacteur ont appelé un modèle Mistral" if not manque
                 else f"retombée sur la règle pour : {', '.join(manque)}")
            if ok:
                rid = d["run_id"]
                c, d, t = post(p1, "/api/grid/approve", {"run_id": rid, "approved": True})
                line(c == 200 and d.get("status") == "approved", "grid/approve", c, t, f"{rid} approuvé")
                c, d, t = get(p1, "/api/grid/runs?limit=50")
                mine = [r for r in d or [] if r["run_id"] == rid]
                line(c == 200 and bool(mine) and mine[0]["decision"] == "approved", "grid/runs : décision enregistrée", c, t,
                     "la décision humaine se relit dans la base" if mine else "passage introuvable")
        c, d, t = post(p1, "/api/grid/forecast-live", {"date": "pas-une-date"}, timeout=60)
        line(c == 400, "grid/forecast-live (date invalide)", c, t, "refus propre attendu : 400")
        if with_live:
            if not os.environ.get("TIMESTRAL_SVC"):
                line(False, "grid/forecast-live", 0, 0.0, "variable TIMESTRAL_SVC absente : adresse du service de prévision")
            else:
                c, d, t = post(p1, "/api/grid/forecast-live", {"date": RECENT}, timeout=180)
                zs = (d or {}).get("zones", []) if c == 200 else []
                live = (d or {}).get("live", {}) if c == 200 else {}
                ok = (c == 200 and {z["zone"] for z in zs} == ZONES and all(len(z["forecast"]["median"]) == 24 for z in zs)
                      and "Timestral" in str(live.get("model_id")) and live.get("rows") == 192
                      and str(live.get("run_id", "")).startswith("live-"))
                line(ok, "grid/forecast-live", c, t,
                     f"{live.get('run_id')} · {live.get('rows')} valeurs · {live.get('model_id')} · calcul {live.get('seconds')} s"
                     if ok else str(d)[:200], slow_s=30)
                # la prévision en direct ne doit pas remplacer celle du test dans l'affichage du jeu
                c, d, t = get(p1, f"/api/grid/day?date={RECENT}&dataset=ercot_eia")
                runs = sorted({z.get("run_id") for z in (d or {}).get("zones", [])}) if c == 200 else []
                line(c == 200 and runs == ["texas-test-champion"], "grid/day après le direct", c, t,
                     f"prévision affichée : {', '.join(map(str, runs))}")
        c, d, t = get(p1, "/api/grid/stats")
        line(c == 200 and d["rows_total"] > 49_000_000, "grid/stats", c, t,
             f"{d['rows_total']:,} lignes comptées en {d['ms']} ms".replace(",", " ") if c == 200 else "")
        c, body, t = page(p1, "/")
        line(c == 200 and "Texas" in body and "NVDA" not in body[:3000], "/ (page du jeu)", c, t,
             "carte du Texas" if "Texas" in body else "ce n'est pas la page du Texas")
        # pages montrées au jury (décision de Talal et Moss'Ab, 15 h 07) : le jeu et l'écran de validation humaine
        c, body, t = page(p1, "/jeu/sim-carte.html")
        line(c == 200 and "api/grid/day" in body, "/jeu/sim-carte.html (jeu)", c, t,
             "lit les vraies journées sur le serveur" if "api/grid/day" in body else "n'appelle pas le serveur")
        c, body, t = page(p1, "/jeu/sim-valider.html")
        ok = c == 200 and "api/grid/orchestrate" in body and "api/grid/approve" in body
        line(ok, "/jeu/sim-valider.html (validation)", c, t,
             "lance les agents et enregistre l'approbation" if ok else "boutons non branchés")
        c, body, t = page(p1, "/jeu/sim-core.js")
        line(c == 200 and len(body) > 1000, "/jeu/sim-core.js", c, t, f"{len(body)} caractères")
    finally:
        srv.terminate()

    print(f"\n== 2. Vrai serveur, base coupée (port {p2}) ==")
    srv = start(p2, CLICKHOUSE_HOST="127.0.0.1", CLICKHOUSE_PORT="9", CLICKHOUSE_SECURE="false")
    try:
        for day in DAYS:
            c, d, t = get(p2, f"/api/grid/day?date={day}")
            ok, det = day_detail(d) if c == 200 else (False, str(d)[:80])
            line(c == 200 and ok and d.get("source") == "fichier de secours", f"grid/day?date={day}", c, t,
                 f"source : {d.get('source') if isinstance(d, dict) else None} · " + det)
        c, d, t = get(p2, f"/api/grid/day?date={RECENT}&dataset=ercot_eia")
        ok, det = day_detail(d) if c == 200 else (False, str(d)[:80])
        line(c == 200 and ok and d.get("source") == "fichier de secours" and "Timestral" in det,
             f"grid/day?date={RECENT} (récent)", c, t, f"source : {d.get('source') if isinstance(d, dict) else None} · " + det)
        c, d, t = get(p2, "/api/grid/day?date=2021-03-14")
        line(c == 503, "grid/day?date=2021-03-14", c, t, "pas de fichier de secours pour cette date : 503 attendu")
        # Depuis 14 h 31 ces quatre adresses ont un secours hors ligne (fichiers data/grid) : elles doivent répondre
        # 200, se déclarer « fichier de secours » dans l'en-tête X-Source, et ne pas se faire passer pour la base.
        def secours(path):
            t = time.time()
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{p2}/api/grid/{path}", timeout=60) as r:
                    return r.status, json.loads(r.read()), r.headers.get("X-Source", ""), time.time() - t
            except urllib.error.HTTPError as e:
                return e.code, None, "", time.time() - t

        c, d, src, t = secours("scenarios")
        line(c == 200 and src == "fichier de secours" and [x["date"] for x in d] == DAYS, "grid/scenarios (secours)", c, t,
             f"source : {src or 'non déclarée'} · {len(d or [])} journées")
        c, d, src, t = secours("score?date=2021-02-15")
        mods = sorted({x["model_id"] for x in d or []})
        line(c == 200 and src == "fichier de secours" and len(d or []) >= 8 and any("Timestral" in m for m in mods),
             "grid/score?date=2021-02-15 (secours)", c, t, f"source : {src or 'non déclarée'} · {len(d or [])} lignes · {', '.join(mods)}")
        c, d, src, t = secours("runs")
        line(c == 200 and src == "fichier de secours" and d == [], "grid/runs (secours)", c, t,
             f"source : {src or 'non déclarée'} · liste vide : aucun passage d'agents affichable base coupée")
        c, d, src, t = secours("stats")
        line(c == 200 and src == "fichier de secours" and d.get("source") == "fichier de secours" and d["rows_total"] < 1_000_000,
             "grid/stats (secours)", c, t,
             f"source : {src or 'non déclarée'} · {d.get('rows_total') if d else None} lignes (celles des fichiers, pas les 49 millions de la base)")
        for path, body in (("orchestrate", {"date": RECENT, "budget_units": 4}), ("approve", {"run_id": "run_x", "approved": True}),
                           ("forecast-live", {"date": RECENT})):
            c, d, t = post(p2, f"/api/grid/{path}", body, timeout=60)
            line(c in (503, 404), f"grid/{path} (base coupée)", c, t, "sans la base : refus propre attendu, pas de plantage")
    finally:
        srv.terminate()

    print(f"\nBilan : {'0 échec' if not fails else str(len(fails)) + ' ÉCHEC(S) : ' + ', '.join(fails)}")
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()
