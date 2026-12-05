#!/usr/bin/env python3
"""Construit deploy-cf/dist/worker.js : un Worker Cloudflare qui sert une COPIE des pages du jeu (mockup/sim-*)
et remplace mockup/sim_server.py (horloge commune + votes) par un Durable Object « Room » unique.
Usage : python3 deploy-cf/build.py   puis   bash deploy-cf/deploy.sh
/api/grid/* passe par un relais WebSocket (deploy-cf/relay.mjs, lancé sur le canvas à côté du serveur de l'équipe) ;
sans relais, la carte bascule sur sa copie locale sim-days.js. /api/admin {action, key} (clé = secret ADMIN_KEY, sinon RELAY_KEY) pilote lobby/intro/play. Chaque manche, le DO demande une prévision Timestral en direct (/api/grid/forecast-live)."""
import json, os

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "..", "mockup")
FILES = {"sim-carte.html": "text/html; charset=utf-8", "sim-mobile.html": "text/html; charset=utf-8",
         "sim-days.js": "text/javascript; charset=utf-8", "sim-core.js": "text/javascript; charset=utf-8",
         "sim-onboard.js": "text/javascript; charset=utf-8", "sim-intro.js": "text/javascript; charset=utf-8"}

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
  constructor(state, env) { this.state = state; this.env = env; this.clock = null; this.votes = {}; this.ws = null; this.wait = new Map(); this.seq = 0; this.live = {}; this.asked = {}; this.mode = null; this.seen = new Map(); }
  /* ---- relais : le serveur de l'équipe (canvas) ouvre un WebSocket sortant vers /_relay, les requêtes /api/grid/* passent dedans ---- */
  relay(method, path, body, ms = 20000) {
    if (!this.ws) return Promise.resolve({ status: 503, body: JSON.stringify({ zones: null, note: "serveur de l'équipe non relié" }) });
    const id = ++this.seq;
    return new Promise(res => { const t = setTimeout(() => { this.wait.delete(id); res({ status: 504, body: '{"zones":null,"note":"délai dépassé"}' }); }, ms);
      this.wait.set(id, r => { clearTimeout(t); res(r); }); try { this.ws.send(JSON.stringify({ id, method, path, body })); } catch (_) { this.wait.delete(id); clearTimeout(t); res({ status: 503, body: '{"zones":null}' }); } });
  }
  /* prévision Timestral EN DIRECT de la journée de la manche (une fois par manche), partagée par l'écran et les téléphones */
  async goLive(rnd, date) {
    const t = Date.now(), r = await this.relay("POST", "/api/grid/forecast-live", JSON.stringify({ date }), 15000);
    let j = null; try { j = JSON.parse(r.body); } catch (_) {}
    if (r.status !== 200 || !j || !j.zones) { this.live[rnd] = { ok: false, date }; return; }
    const MAPZ = { COAST: "COAST", EAST: "EAST", FAR_WEST: "FWEST", NORTH: "NORTH", NORTH_C: "NCENT", SOUTHERN: "SOUTH", SOUTH_C: "SCENT", WEST: "WEST" };
    const mx = a => Math.round(Math.max(...(a || []).filter(v => v != null))), zones = {};
    for (const z of j.zones) { const id = MAPZ[z.zone], f = z.forecast || {}; if (!id || !z.capacity_mw || !f.median || !z.actual) continue;
      zones[id] = { cap: Math.round(z.capacity_mw), a: mx(z.actual.value), m: mx(f.median), q10: mx(f.q10), q90: mx(f.q90) }; }
    if (Object.keys(zones).length !== 8) { this.live[rnd] = { ok: false, date }; return; }
    const L = j.live || {};
    if (this.clock.round !== rnd || Date.now() / 1000 > this.clock.t0 + VOTE_AT - 0.5) { this.live[rnd] = { ok: false, date, late: true }; return; }  // trop tard : tout le monde garde la prévision stockée
    this.live[rnd] = { ok: true, date, zones, run_id: L.run_id || j.zones[0].run_id, model: L.model_id || j.zones[0].model_id, seconds: L.seconds ?? (Date.now() - t) / 1000, rows: L.rows };
    for (const k of Object.keys(this.live)) if (+k < rnd - 1) delete this.live[k];
  }
  async load() { if (!this.clock) this.clock = (await this.state.storage.get("clock")) || { round: 1, t0: Date.now() / 1000, base: 1 };
    if (!this.mode) this.mode = (await this.state.storage.get("mode")) || { mode: "lobby", at: Date.now() / 1000 }; }
  online() { const now = Date.now(); for (const [c, t] of this.seen) if (now - t > 8000) this.seen.delete(c); return this.seen.size; }
  /* l'animateur pilote la salle : lobby (QR + joueurs connectés) → intro (cinématique partout) → play (manches en boucle) → stop */
  async admin(a) {
    const now = Date.now() / 1000;
    if (a === "lobby" || a === "stop") { this.mode = { mode: "lobby", at: now }; this.votes = {}; }
    else if (a === "intro") this.mode = { mode: "intro", at: now };
    else if (a === "start") { this.mode = { mode: "play", at: now }; this.votes = {}; const r = (this.clock.round || 0) + 1; this.clock = { round: r, t0: now, base: r }; this.asked = {}; await this.state.storage.put("clock", this.clock); }
    else return false;
    await this.state.storage.put("mode", this.mode); return true;
  }
  st() {
    const now = Date.now() / 1000, c = this.clock;
    if (this.mode.mode !== "play") return { mode: this.mode.mode, phase: this.mode.mode, round: c.round, scenario: "", t0: this.mode.at, now, players: 0, online: this.online(), linked: !!this.ws, live: null };
    const k = Math.floor((now - c.t0) / ROUND_S);
    if (k > 0) { c.round += k; c.t0 += k * ROUND_S; for (const r of Object.keys(this.votes)) if (+r < c.round) delete this.votes[r]; this.state.storage.put("clock", c); }
    const e = now - c.t0, phase = e < VOTE_AT ? "wait" : e < REVEAL_AT ? "vote" : "reveal";
    const scenario = DAYS[(((c.round - (c.base || 1)) % DAYS.length) + DAYS.length) % DAYS.length];
    if (this.ws && !this.asked[c.round]) { this.asked[c.round] = 1; for (const k of Object.keys(this.asked)) if (+k < c.round - 2) delete this.asked[k]; this.goLive(c.round, scenario); }
    return { mode: "play", online: this.online(), round: c.round, scenario, phase, t0: c.t0, now, players: Object.keys(this.votes[c.round] || {}).length, linked: !!this.ws, live: this.live[c.round] || null };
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
    const u0 = new URL(req.url);
    if (u0.pathname === "/_relay") {
      if (!this.env.RELAY_KEY || u0.searchParams.get("key") !== this.env.RELAY_KEY) return new Response("non", { status: 403 });
      if (req.headers.get("Upgrade") !== "websocket") return new Response("websocket attendu", { status: 426 });
      const [c, s] = Object.values(new WebSocketPair()); s.accept();
      if (this.ws) try { this.ws.close(1000, "remplacé"); } catch (_) {}
      this.ws = s; this.asked = {};
      s.addEventListener("message", ev => { let m; try { m = JSON.parse(ev.data); } catch (_) { return; } if (m.ping) return; const f = this.wait.get(m.id); if (f) { this.wait.delete(m.id); f(m); } });
      const bye = () => { if (this.ws === s) this.ws = null; };
      s.addEventListener("close", bye); s.addEventListener("error", bye);
      return new Response(null, { status: 101, webSocket: c });
    }
    if (u0.pathname.startsWith("/api/grid/")) {
      const r = await this.relay(req.method, u0.pathname + u0.search, req.method === "GET" ? null : await req.text());
      return new Response(r.body, { status: r.status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
    }
    const p = new URL(req.url).pathname, st = this.st();
    if (req.method === "GET") {
      if (p === "/api/round") { const cl = (u0.searchParams.get("c") || "").slice(0, 40); if (cl) this.seen.set(cl, Date.now()); return J(cl ? { ...st, online: this.online() } : st); }
      if (p === "/api/votes") return J(this.agg(st.round));
      return J({ error: "not found" }, 404);
    }
    let b = {}; try { b = await req.json(); } catch (_) {}
    if (p === "/api/vote") {
      const zone = String(b.zone || "").slice(0, 12), client = String(b.client || "").slice(0, 40);
      const adj = Math.max(-15, Math.min(15, Number(b.adj) || 0));
      if (client) this.seen.set(client, Date.now());
      if (st.phase !== "vote" || !zone || !client) return J({ ok: false, phase: st.phase }, 409);
      ((this.votes[st.round] ||= {})[client] ||= {})[zone] = adj;
      return J({ ok: true });
    }
    if (p === "/api/round") return J(st);
    if (p === "/api/admin") {
      const key = this.env.ADMIN_KEY || this.env.RELAY_KEY;
      if (!key || b.key !== key) return J({ ok: false, error: "bad key" }, 403);
      if (!(await this.admin(String(b.action || "")))) return J({ ok: false, error: "action ?" }, 400);
      return J(this.st());
    }
    if (p === "/api/reset") { this.votes = {}; this.clock = { round: 1, t0: Date.now() / 1000 }; await this.state.storage.put("clock", this.clock); return J(this.st()); }
    return J({ error: "not found" }, 404);
  }
}

export default {
  async fetch(req, env) {
    const p = new URL(req.url).pathname;
    if (p === "/" || p === "/index.html") return Response.redirect(new URL("/sim-carte.html", req.url).toString(), 302);
    if (p.startsWith("/api/") || p === "/_relay") return env.ROOM.get(env.ROOM.idFromName("salle-v2")).fetch(req);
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
