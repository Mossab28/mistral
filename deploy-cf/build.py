#!/usr/bin/env python3
"""Construit deploy-cf/dist/worker.js : un Worker Cloudflare qui sert une COPIE des pages du jeu (mockup/sim-*)
et remplace mockup/sim_server.py (horloge commune + votes) par un Durable Object « Room » unique.
Usage : python3 deploy-cf/build.py   puis   bash deploy-cf/deploy.sh
/api/grid/* n'est pas relayé (le serveur de l'équipe n'est pas public) : la carte bascule sur sa copie locale sim-days.js."""
import json, os

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "..", "mockup")
FILES = {"sim-carte.html": "text/html; charset=utf-8", "sim-mobile.html": "text/html; charset=utf-8",
         "sim-days.js": "text/javascript; charset=utf-8", "sim-core.js": "text/javascript; charset=utf-8",
         "sim-onboard.js": "text/javascript; charset=utf-8"}

# SIM_MOBILE_SRC : prendre la page téléphone ailleurs (ex. la fenêtre de claude-10 qui la tient)
OVERRIDE = {"sim-mobile.html": os.environ.get("SIM_MOBILE_SRC")}
path = lambda f: OVERRIDE.get(f) or os.path.join(SRC, f)
assets = {"/" + f: [open(path(f), encoding="utf-8").read(), t] for f, t in FILES.items()}

WORKER = r"""
const ASSETS = __ASSETS__;
const DAYS = ["2026-11-20", "2026-11-17", "2026-11-24"];   // mêmes journées que sim_server.py
const ROUND_S = 50, VOTE_AT = 10, REVEAL_AT = 35;
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

export class Room {
  constructor(state) { this.state = state; this.clock = null; this.votes = {}; }
  async load() { if (!this.clock) this.clock = (await this.state.storage.get("clock")) || { round: 1, t0: Date.now() / 1000 }; }
  st() {
    const now = Date.now() / 1000, c = this.clock, k = Math.floor((now - c.t0) / ROUND_S);
    if (k > 0) { c.round += k; c.t0 += k * ROUND_S; for (const r of Object.keys(this.votes)) if (+r < c.round) delete this.votes[r]; this.state.storage.put("clock", c); }
    const e = now - c.t0, phase = e < VOTE_AT ? "wait" : e < REVEAL_AT ? "vote" : "reveal";
    return { round: c.round, scenario: DAYS[(c.round - 1) % DAYS.length], phase, t0: c.t0, now, players: Object.keys(this.votes[c.round] || {}).length };
  }
  agg(rnd) {
    const per = this.votes[rnd] || {}, zones = {};
    for (const cl of Object.values(per)) for (const [z, a] of Object.entries(cl)) (zones[z] ||= []).push(a);
    const mean = {}, count = {}; let votes = 0;
    for (const [z, v] of Object.entries(zones)) { mean[z] = v.reduce((s, x) => s + x, 0) / v.length; count[z] = v.reduce((s, x) => s + x, 0); votes += v.filter(Boolean).length; }
    return { round: rnd, players: Object.keys(per).length, votes, mean, count };
  }
  async fetch(req) {
    await this.load();
    const p = new URL(req.url).pathname, st = this.st();
    if (req.method === "GET") {
      if (p === "/api/round") return J(st);
      if (p === "/api/votes") return J(this.agg(st.round));
      return J({ error: "not found" }, 404);
    }
    let b = {}; try { b = await req.json(); } catch (_) {}
    if (p === "/api/vote") {
      const zone = String(b.zone || "").slice(0, 12), client = String(b.client || "").slice(0, 40);
      const adj = Math.max(-15, Math.min(15, Number(b.adj) || 0));
      if (st.phase !== "vote" || !zone || !client) return J({ ok: false, phase: st.phase }, 409);
      ((this.votes[st.round] ||= {})[client] ||= {})[zone] = adj;
      return J({ ok: true });
    }
    if (p === "/api/round") return J(st);
    if (p === "/api/reset") { this.votes = {}; this.clock = { round: 1, t0: Date.now() / 1000 }; await this.state.storage.put("clock", this.clock); return J(this.st()); }
    return J({ error: "not found" }, 404);
  }
}

export default {
  async fetch(req, env) {
    const p = new URL(req.url).pathname;
    if (p === "/" || p === "/index.html") return Response.redirect(new URL("/sim-carte.html", req.url).toString(), 302);
    if (p.startsWith("/api/grid/")) return J({ zones: null, note: "version publique : copie locale des journées (sim-days.js)" });
    if (p.startsWith("/api/")) return env.ROOM.get(env.ROOM.idFromName("salle")).fetch(req);
    const a = ASSETS[p];
    if (a) return new Response(a[0], { headers: { "Content-Type": a[1], "Cache-Control": "no-cache" } });
    return J({ error: "not found" }, 404);
  },
};
"""

os.makedirs(os.path.join(HERE, "dist"), exist_ok=True)
out = os.path.join(HERE, "dist", "worker.js")
open(out, "w", encoding="utf-8").write(WORKER.replace("__ASSETS__", json.dumps(assets, ensure_ascii=False)))
print(out, os.path.getsize(out), "octets")
