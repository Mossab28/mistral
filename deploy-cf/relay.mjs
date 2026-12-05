// Relais sortant : relie texas.murmell.com au serveur de l'équipe qui tourne sur le canvas.
// Le canvas ne peut pas ouvrir de tunnel cloudflared (port 7844 bloqué), mais il peut ouvrir un WebSocket
// sortant sur le port 443. Le Worker envoie dans ce WebSocket les requêtes /api/grid/* ; ce script les rejoue
// sur le serveur local et renvoie la réponse.
//   RELAY_KEY=... TARGET=http://127.0.0.1:3291 node deploy-cf/relay.mjs
// RELAY_KEY doit être la même que le secret du Worker (wrangler secret put RELAY_KEY).
const URL_WS = (process.env.RELAY_URL || "wss://texas.murmell.com/_relay") + "?key=" + encodeURIComponent(process.env.RELAY_KEY || "");
const TARGET = process.env.TARGET || "http://127.0.0.1:3100";
const ALLOW = /^\/api\/grid\//;               // seul /api/grid/* est relayé

function connect() {
  const ws = new WebSocket(URL_WS);
  let ping;
  ws.onopen = () => { console.log(new Date().toISOString(), "relié", TARGET); ping = setInterval(() => ws.send('{"ping":1}'), 20000); };
  ws.onmessage = async ev => {
    let m; try { m = JSON.parse(ev.data); } catch { return; }
    if (!m.id) return;
    let status = 502, body = '{"zones":null}';
    if (ALLOW.test(m.path || "")) {
      try {
        const r = await fetch(TARGET + m.path, { method: m.method || "GET", headers: { "Content-Type": "application/json" }, body: m.body || undefined, signal: AbortSignal.timeout(Math.min(120000, Number(m.ms) || 18000)) });
        status = r.status; body = await r.text();
      } catch (e) { status = 503; body = JSON.stringify({ zones: null, note: String(e).slice(0, 120) }); }
    } else status = 403;
    console.log(new Date().toISOString(), m.method, m.path, status);
    try { ws.send(JSON.stringify({ id: m.id, status, body })); } catch {}
  };
  ws.onclose = ws.onerror = () => { clearInterval(ping); if (!ws._dead) { ws._dead = 1; console.log(new Date().toISOString(), "coupé, reconnexion dans 3 s"); setTimeout(connect, 3000); } };
}
connect();
