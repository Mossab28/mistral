#!/usr/bin/env python3
"""Serveur du jeu « Tenir le réseau du Texas » : sert les pages sim* et tient l'horloge commune de la partie.
Usage : python3 mockup/sim_server.py [port]   (défaut $PORT)
L'animateur pilote la salle depuis le grand écran (sim-carte.html?admin=…) : mode « lobby » (QR + joueurs connectés),
« intro » (cinématique sur l'écran et les téléphones), « play » (manches en boucle jusqu'à Stop).
Une manche = 50 s (0-10 s prévision, 10-35 s votes, 35-50 s vraie journée), puis la journée suivante.
API : GET /api/round[?c=client] · POST /api/vote {client,zone,adj} · GET /api/votes · POST /api/admin {action:lobby|intro|start|stop, key}
      POST /api/reset · GET /api/grid/* (relais vers $SIM_GRID_URL). $SIM_ADMIN_KEY : clé exigée par /api/admin (aucune si vide).
Tout est en mémoire : un redémarrage remet la salle à zéro."""
import json, os, sys, threading, time, urllib.error, urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
ALLOWED = {"three.min.js", "da-mistral", "favicon.ico"}  # seuls fichiers servis en plus de sim*
DAYS = ["2026-11-20", "2026-11-17", "2026-11-24"]       # journées réelles jouées en boucle (voir sim-days.js)
ROUND_S, VOTE_AT, REVEAL_AT = 50, 10, 35
GRID = os.environ.get("SIM_GRID_URL", "http://127.0.0.1:3100")  # serveur de l'équipe (server.py) : /api/grid/day relayé tel quel
LOCK = threading.Lock()
CLOCK = {"round": 1, "t0": time.time(), "base": 1}
MODE = {"mode": os.environ.get("SIM_MODE", "lobby"), "at": time.time()}   # lobby | intro | play
SEEN = {}   # client -> dernière visite (téléphones connectés)
ADMIN_KEY = os.environ.get("SIM_ADMIN_KEY", "")
VOTES = {}  # round -> {client -> {zone -> adj}}


def online():
    now = time.time()
    for c in [c for c, t in SEEN.items() if now - t > 8]:
        del SEEN[c]
    return len(SEEN)


def state():
    now = time.time()
    if MODE["mode"] != "play":
        return {"mode": MODE["mode"], "phase": MODE["mode"], "round": CLOCK["round"], "scenario": "", "t0": MODE["at"], "now": now,
                "players": 0, "online": online()}
    k = int((now - CLOCK["t0"]) // ROUND_S)
    if k > 0:
        CLOCK["round"] += k
        CLOCK["t0"] += k * ROUND_S
        for r in [r for r in VOTES if r < CLOCK["round"]]:
            del VOTES[r]
    e = now - CLOCK["t0"]
    phase = "wait" if e < VOTE_AT else "vote" if e < REVEAL_AT else "reveal"
    rnd = CLOCK["round"]
    return {"mode": "play", "round": rnd, "scenario": DAYS[(rnd - CLOCK["base"]) % len(DAYS)], "phase": phase, "t0": CLOCK["t0"], "now": now,
            "players": len(VOTES.get(rnd, {})), "online": online()}


def aggregate(rnd):
    per = VOTES.get(rnd, {})
    zones = {}
    for client in per.values():
        for z, a in client.items():
            zones.setdefault(z, []).append(a)
    mean = {z: sum(v) / len(v) for z, v in zones.items()}
    count = {z: sum(v) for z, v in zones.items()}  # jeu des réserves : adj = 1 (réserve posée) ou 0
    return {"round": rnd, "players": len(per), "votes": sum(1 for v in zones.values() for a in v if a), "mean": mean, "count": count}


class H(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)

    def log_message(self, *a):
        pass

    def _json(self, obj, code=200):
        b = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def _body(self):
        n = int(self.headers.get("Content-Length") or 0)
        try:
            return json.loads(self.rfile.read(n) or b"{}")
        except Exception:
            return {}

    def do_GET(self):
        p = self.path.split("?")[0]
        if p in ("/", "/index.html"):
            self.send_response(302)
            self.send_header("Location", "/sim-carte.html")
            self.end_headers()
            return
        if not p.startswith("/api/") and p.lstrip("/").split("/")[0] not in ALLOWED and not p.lstrip("/").startswith("sim"):
            return self._json({"error": "not found"}, 404)
        if p == "/api/round":
            c = self.path.partition("c=")[2].split("&")[0][:40]
            with LOCK:
                if c:
                    SEEN[c] = time.time()
                return self._json(state())
        if p == "/api/votes":
            with LOCK:
                return self._json(aggregate(state()["round"]))
        if p.startswith("/api/grid/"):
            try:
                with urllib.request.urlopen(GRID + self.path, timeout=6) as r:
                    return self._json(json.loads(r.read()), r.status)
            except Exception as e:
                return self._json({"error": "grid indisponible", "detail": str(e)[:200]}, 502)
        return super().do_GET()

    def do_POST(self):
        p = self.path.split("?")[0]
        if p in ("/api/grid/orchestrate", "/api/grid/approve"):  # écran de validation humaine : relais tel quel
            n = int(self.headers.get("Content-Length") or 0)
            raw = self.rfile.read(n) if n else b"{}"
            try:
                rq = urllib.request.Request(GRID + p, data=raw, headers={"Content-Type": "application/json"}, method="POST")
                with urllib.request.urlopen(rq, timeout=25) as r:
                    return self._json(json.loads(r.read()), r.status)
            except urllib.error.HTTPError as e:
                return self._json({"error": "grid", "detail": e.read().decode("utf-8", "replace")[:300]}, e.code)
            except Exception as e:
                return self._json({"error": "grid indisponible", "detail": str(e)[:200]}, 502)
        b = self._body()
        with LOCK:
            st = state()
            if p == "/api/vote":
                zone, client = str(b.get("zone", ""))[:12], str(b.get("client", ""))[:40]
                adj = max(-15.0, min(15.0, float(b.get("adj", 0))))
                SEEN[client] = time.time()
                if st["phase"] != "vote" or not zone or not client:
                    return self._json({"ok": False, "phase": st["phase"]}, 409)
                VOTES.setdefault(st["round"], {}).setdefault(client, {})[zone] = adj
                return self._json({"ok": True})
            if p == "/api/round":  # anciens écrans : l'horloge est tenue par le serveur, on renvoie juste l'état
                return self._json(st)
            if p == "/api/admin":
                if ADMIN_KEY and b.get("key") != ADMIN_KEY:
                    return self._json({"ok": False, "error": "bad key"}, 403)
                a = b.get("action")
                if a in ("lobby", "stop"):
                    MODE.update(mode="lobby", at=time.time()); VOTES.clear()
                elif a == "intro":
                    MODE.update(mode="intro", at=time.time())
                elif a == "start":
                    MODE.update(mode="play", at=time.time()); VOTES.clear()
                    CLOCK.update(round=CLOCK["round"] + 1, t0=time.time()); CLOCK["base"] = CLOCK["round"]
                else:
                    return self._json({"ok": False, "error": "action ?"}, 400)
                return self._json(state())
            if p == "/api/reset":
                VOTES.clear()
                CLOCK.update(round=1, t0=time.time(), base=1)
                return self._json(state())
        self._json({"error": "not found"}, 404)


if __name__ == "__main__":
    port = int(sys.argv[1] if len(sys.argv) > 1 else os.environ.get("PORT", 3290))
    ThreadingHTTPServer(("0.0.0.0", port), H).serve_forever()
