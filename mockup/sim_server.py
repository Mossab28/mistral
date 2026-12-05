#!/usr/bin/env python3
"""Serveur de la simulation : sert mockup/ et relaie les votes des téléphones (QR code).
Usage : python3 mockup/sim_server.py [port]   (défaut $PORT)
API : GET /api/round · POST /api/round {phase,scenario,round} · POST /api/vote {client,zone,adj} · GET /api/votes · POST /api/reset
Tout est en mémoire : un redémarrage remet la salle à zéro."""
import json, os, sys, threading, time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
ALLOWED = {"three.min.js", "da-mistral", "favicon.ico"}  # seuls fichiers servis en plus de sim*
LOCK = threading.Lock()
STATE = {"phase": "vote", "scenario": "heat", "round": 1, "updated": time.time()}
VOTES = {}  # round -> {client -> {zone -> adj}}


def aggregate(rnd):
    per = VOTES.get(rnd, {})
    zones = {}
    for client in per.values():
        for z, a in client.items():
            zones.setdefault(z, []).append(a)
    mean = {z: sum(v) / len(v) for z, v in zones.items()}
    return {"round": rnd, "players": len(per), "votes": sum(len(v) for v in zones.values()), "mean": mean}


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
            with LOCK:
                return self._json({**STATE, "players": len(VOTES.get(STATE["round"], {}))})
        if p == "/api/votes":
            with LOCK:
                return self._json(aggregate(STATE["round"]))
        return super().do_GET()

    def do_POST(self):
        p = self.path.split("?")[0]
        b = self._body()
        with LOCK:
            if p == "/api/vote":
                zone, client = str(b.get("zone", ""))[:12], str(b.get("client", ""))[:40]
                adj = max(-15.0, min(15.0, float(b.get("adj", 0))))
                if STATE["phase"] != "vote" or not zone or not client:
                    return self._json({"ok": False, "phase": STATE["phase"]}, 409)
                VOTES.setdefault(STATE["round"], {}).setdefault(client, {})[zone] = adj
                return self._json({"ok": True})
            if p == "/api/round":
                if "round" in b and b["round"] != STATE["round"]:
                    VOTES.clear()
                for k in ("phase", "scenario", "round"):
                    if k in b:
                        STATE[k] = b[k]
                STATE["updated"] = time.time()
                return self._json(STATE)
            if p == "/api/reset":
                VOTES.clear()
                STATE.update(phase="wait", scenario="calm", round=0, updated=time.time())
                return self._json(STATE)
        self._json({"error": "not found"}, 404)


if __name__ == "__main__":
    port = int(sys.argv[1] if len(sys.argv) > 1 else os.environ.get("PORT", 3290))
    ThreadingHTTPServer(("0.0.0.0", port), H).serve_forever()
