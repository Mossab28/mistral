(() => {
  'use strict';

  const api = window.USA_DEMO;
  const panel = document.getElementById('panel'), crit = document.getElementById('criteria');
  const fmt = (v, d = 1) => v.toFixed(d).replace('.', ',');
  const TEXAS = { x: 478, y: 488, w: 370, h: 350 };
  const NOW = 6, HOURS = 24, RUN_ID = 'demo-synth-0001';

  const ZONES = [
    { id: 'FAR_WEST', name: 'Far West', x: 402, y: 478, peak: 6.0, heat: 0.5, wind: 0.14 },
    { id: 'WEST', name: 'West', x: 440, y: 452, peak: 2.2, heat: 0.5, wind: 0.12 },
    { id: 'NORTH', name: 'North', x: 462, y: 418, peak: 1.8, heat: 0.6, wind: 0.08 },
    { id: 'NORTH_CENTRAL', name: 'North Central', x: 506, y: 448, peak: 25.0, heat: 1, wind: 0.02 },
    { id: 'EAST', name: 'East', x: 548, y: 468, peak: 2.8, heat: 0.7, wind: 0.02 },
    { id: 'SOUTH_CENTRAL', name: 'South Central', x: 492, y: 500, peak: 13.0, heat: 1, wind: 0.02 },
    { id: 'COAST', name: 'Coast', x: 541, y: 510, peak: 21.0, heat: 1, wind: 0.02 },
    { id: 'SOUTH', name: 'South', x: 492, y: 558, peak: 6.5, heat: 0.8, wind: 0.10 },
  ];

  const SCENARIOS = {
    normal: { label: 'Journée calme', anomaly: null },
    heat: { label: 'Canicule', anomaly: 'COAST' },
    wind: { label: 'Le vent tombe', anomaly: 'FAR_WEST' },
  };

  const STEPS = [
    { title: 'Ouverture', crit: [] },
    { title: 'Le problème', crit: [] },
    { title: 'La prévision', crit: [0] },
    { title: 'Les agents', crit: [1] },
    { title: 'La preuve', crit: [2, 3] },
    { title: "L'impact", crit: [4] },
  ];
  const CRITERIA = [['Prévision & prescription', 25], ['Multi-agents', 25], ['Observabilité & évaluation', 20], ['ClickHouse à l\'échelle', 15], ['Décision & impact', 15]];

  const state = { step: 0, scn: 'normal', zone: null, revealed: false, run: 0, decision: null };
  let data = null, runTimer = 0;

  function rng(seed) {
    return () => {
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const shape = (h) => 0.6 + 0.4 * Math.exp(-(((h - 17.5) / 4.5) ** 2)) + 0.12 * Math.exp(-(((h - 8) / 2.5) ** 2));
  const colour = (t) => (t < 0.94 ? '#3fae5a' : t < 0.99 ? '#FFAF01' : t < 1.03 ? '#FA500F' : '#C4001D');

  function build(scn) {
    const zones = ZONES.map((z, i) => {
      const r = rng(100 + i), phase = r() * 6;
      const yesterday = [], truth = [], q50 = [];
      for (let h = 0; h < HOURS; h++) {
        yesterday.push(z.peak * shape(h) * (1 + (r() - 0.5) * 0.03));
        let v = shape(h) * 1.02 * (1 + (r() - 0.5) * 0.03);
        if (scn === 'heat') v *= 1 + z.heat * 0.13 * Math.exp(-(((h - 17) / 4) ** 2));
        if (scn === 'wind') v += z.wind * Math.min(1, Math.max(0, (h - 13) / 5));
        if (SCENARIOS[scn].anomaly === z.id && h >= NOW - 3 && h < NOW) v *= 1.07;
        truth.push(z.peak * v);
        q50.push(truth[h] * (1 + 0.02 * Math.sin(h / 3 + phase) + (r() - 0.5) * 0.01));
      }
      const cap = z.peak * 1.12, hz = [...Array(HOURS - NOW)].map((_, k) => k + NOW);
      const mae = (f) => hz.reduce((s, h) => s + Math.abs(f(h) - truth[h]), 0) / hz.length;
      const peakH = hz.reduce((b, h) => (q50[h] > q50[b] ? h : b), NOW);
      return {
        ...z, yesterday, truth, q50, cap, peakH,
        q10: q50.map((v) => v * 0.95), q90: q50.map((v) => v * 1.06),
        tension: q50[peakH] / cap,
        reserve: Math.max(0, q50[peakH] * 1.06 - cap),
        maeF: mae((h) => q50[h]), maeY: mae((h) => yesterday[h]), maeP: mae(() => truth[NOW - 1]),
        cover: hz.filter((h) => truth[h] >= q50[h] * 0.95 && truth[h] <= q50[h] * 1.06).length / hz.length,
      };
    });
    const sum = (f) => zones.reduce((s, z) => s + f(z), 0);
    const hz = [...Array(HOURS - NOW)].map((_, k) => k + NOW);
    const peakH = hz.reduce((b, h) => (sum((z) => z.q50[h]) > sum((z) => z.q50[b]) ? h : b), NOW);
    return {
      zones, peakH,
      byId: Object.fromEntries(zones.map((z) => [z.id, z])),
      peak: sum((z) => z.q50[peakH]),
      reserve: sum((z) => z.reserve),
      hot: zones.filter((z) => z.tension >= 0.99).sort((a, b) => b.tension - a.tension),
      errF: Math.abs(sum((z) => z.q50[peakH]) - sum((z) => z.truth[peakH])),
      errY: Math.abs(sum((z) => z.yesterday[peakH]) - sum((z) => z.truth[peakH])),
    };
  }

  const zone = () => data.zones.find((z) => z.id === state.zone) || data.zones[0];
  const anomaly = () => data.zones.find((z) => z.id === SCENARIOS[state.scn].anomaly);

  function advice() {
    if (!data.hot.length) return 'Aucune réserve d\'appoint nécessaire. Surveillance normale, prochain passage dans une heure.';
    const list = data.hot.filter((z) => z.reserve > 0.005).map((z) => `${z.name} (+${fmt(z.reserve, 2)} GW)`).join(', ');
    return `Démarrer ${fmt(data.reserve, 2)} GW de réserve d'appoint avant ${data.peakH - 1} h : ${list}.`;
  }

  function agentLines() {
    const a = anomaly();
    const lines = [
      ['Orchestrateur', `Plan de la journée : 8 zones, horizon ${HOURS - NOW} h, run ${RUN_ID}.`],
      ['Données', `8 séries lues, dernière observation à ${NOW - 1} h.`],
      ['Prévision', `q10 / q50 / q90 par zone. Pic système prévu : ${fmt(data.peak)} GW à ${data.peakH} h.`],
      a ? ['Critique', `Rejet pour ${a.name} : les 3 dernières observations sortent de la fourchette. Anomalie signalée, fourchette non élargie.`, 'warn']
        : ['Critique', 'Aucune zone hors fourchette. Prévisions validées.'],
    ];
    if (a) lines.push(['Orchestrateur', `${a.name} est escaladée à l'opérateur avec la mention « anomalie ».`]);
    lines.push(['Rédacteur', advice()], ['Humain', state.decision ? (state.decision === 'ok' ? 'Plan approuvé par l\'opérateur.' : 'Plan refusé par l\'opérateur.') : 'En attente de la décision de l\'opérateur.']);
    return lines;
  }

  const zoneTable = () => `<table class="t"><tr><th>Zone</th><th class="n">Pic prévu</th><th class="n">Capacité</th><th class="n">Tension</th></tr>${
    data.zones.map((z) => `<tr data-zone="${z.id}" class="${z.id === state.zone ? 'sel' : ''}"><td><i class="dot" style="--c:${colour(z.tension)}"></i>${z.name}</td><td class="n">${fmt(z.q50[z.peakH])}</td><td class="n">${fmt(z.cap)}</td><td class="n">${Math.round(z.tension * 100)} %</td></tr>`).join('')}</table>`;

  const scnChips = () => `<div class="row">${Object.entries(SCENARIOS).map(([k, s]) => `<button class="chip" data-scn="${k}" aria-pressed="${k === state.scn}">${s.label}</button>`).join('')}</div>`;

  const VIEWS = [
    () => `<h1>Tenir le réseau du Texas</h1>
      <p>Demain à 18 h, le Texas aura besoin d'une certaine quantité d'électricité. Un modèle prévoit la charge des 8 zones, une équipe d'agents en fait un plan, et un humain approuve ou refuse.</p>
      <p class="quote">Le chat se promène sur la carte. Cliquez sur « Suivant » : on zoome sur le Texas et il vient travailler avec nous.</p>
      <div class="label">Ce que montre cette page</div>
      <ul class="notes"><li>Le déroulé de la démo en 6 étapes, critère par critère.</li><li>Des chiffres fabriqués dans la page pour répéter le parcours.</li><li>Rien n'est branché : ni Timestral, ni les agents, ni Langfuse, ni ClickHouse.</li></ul>`,

    () => `<h1>Le problème</h1>
      <p class="quote">Si on prévoit trop bas, des zones sont coupées, comme en février 2021. Trop haut, on paie des centrales pour rien.</p>
      <div class="label">Scénario (synthétique)</div>${scnChips()}
      <div class="label">Les 8 zones à ${data.peakH} h</div>${zoneTable()}
      <p style="margin-top:10px;color:var(--muted);font-size:13px">Capacité = hypothèse de jeu, pas une donnée ERCOT. Cliquez sur une zone, ici ou sur la carte.</p>`,

    () => {
      const z = zone();
      const rows = [['Prévision (q50)', z.maeF], ['Même heure hier', z.maeY], ['Persistance', z.maeP]];
      const best = Math.min(...rows.map((r) => r[1]));
      return `<h1>${z.name}</h1>
      <canvas id="chart"></canvas>
      <div class="legend"><span><i style="--c:var(--dark)"></i>observé</span><span><i style="--c:var(--m3)"></i>prévision q10–q90</span><span><i style="--c:var(--muted)"></i>capacité</span>${state.revealed ? '<span><i style="--c:var(--blue)"></i>réalité</span>' : ''}</div>
      <div class="row"><button class="btn ${state.revealed ? '' : 'primary'}" data-act="reveal">${state.revealed ? 'Masquer la réalité' : 'Révéler la réalité'}</button></div>
      ${state.revealed ? `<div class="label">Erreur moyenne sur ${HOURS - NOW} h (GW)</div>
      <table class="t"><tr><th>Méthode</th><th class="n">Erreur</th></tr>${rows.map((r) => `<tr class="${r[1] === best ? 'best' : ''}"><td>${r[0]}</td><td class="n">${fmt(r[1], 2)}</td></tr>`).join('')}</table>
      <p style="margin-top:8px;font-size:13px;color:var(--muted)">Réalité dans la fourchette : ${Math.round(z.cover * 100)} % des heures. La prévision d'ici est fabriquée à partir de la réalité : ce tableau montre l'écran, pas un résultat du modèle.</p>` : ''}
      <div class="label">Recommandation pour cette zone</div>
      <p>${z.reserve > 0.005 ? `Pic prévu à ${z.peakH} h au-dessus de la capacité : prévoir ${fmt(z.reserve, 2)} GW d'appoint.` : z.tension >= 0.94 ? 'Marge faible au pic : zone à surveiller, pas d\'appoint à ce stade.' : 'Marge confortable : rien à engager.'}</p>
      <div class="label">Autre zone</div>${zoneTable()}`;
    },

    () => {
      const lines = agentLines(), done = state.run >= lines.length;
      return `<h1>Les agents</h1>
      <p>Six rôles, dans l'ordre. Le critique peut refuser une prévision : c'est voulu, c'est une détection d'anomalie.</p>
      ${state.run ? '' : '<div class="row"><button class="btn primary" data-act="run">Lancer le plan</button></div>'}
      <ol class="agents">${lines.map((l, i) => `<li class="${i < state.run ? 'on' : ''} ${i < state.run && l[2] ? l[2] : ''}"><b>${l[0]}</b><span>${i < state.run ? l[1] : '…'}</span></li>`).join('')}</ol>
      ${done && !state.decision ? '<div class="row"><button class="btn primary" data-act="approve">Approuver</button><button class="btn danger" data-act="refuse">Refuser</button></div>' : ''}
      ${state.decision ? `<p class="quote" style="margin-top:10px">Décision de l'opérateur : <strong>${state.decision === 'ok' ? 'plan approuvé' : 'plan refusé'}</strong>.</p><div class="row"><button class="btn" data-act="rerun">Rejouer</button></div>` : ''}
      <p style="font-size:13px;color:var(--muted)">Messages écrits par la page à partir des chiffres synthétiques. Aucun appel à un modèle Mistral.</p>`;
    },

    () => {
      const spans = [['orchestrateur', 0, 100, '4,6 s'], ['données', 2, 12, '0,6 s'], ['prévision', 14, 38, '1,8 s'], ['critique', 52, 18, '0,8 s'], ['rédacteur', 70, 26, '1,2 s'], ['humain', 96, 4, 'attente']];
      const top = [...data.zones].sort((a, b) => b.tension - a.tension).slice(0, 4);
      return `<h1>La preuve</h1>
      <div class="label">Trace du passage · maquette</div>
      <div class="trace">${spans.map((s) => `<div>${s[0]}<span style="--o:${s[1]}%;--w:${s[2]}%"></span>${s[3]}</div>`).join('')}</div>
      <p style="font-size:13px;color:var(--muted);margin-top:6px">Durées d'exemple. Sur scène, on ouvre ici la vraie trace Langfuse du run, avec son coût et son score d'évaluation.</p>
      <div class="label">Console SQL · maquette</div>
      <pre class="sql"><b>SELECT</b> zone, max(q50) <b>AS</b> pic_gw, max(q50) / any(capacite) <b>AS</b> tension
<b>FROM</b> series_forecasts
<b>WHERE</b> run_id = '${RUN_ID}'
<b>GROUP BY</b> zone <b>ORDER BY</b> tension <b>DESC LIMIT</b> 4</pre>
      <table class="t"><tr><th>zone</th><th class="n">pic_gw</th><th class="n">tension</th></tr>${top.map((z) => `<tr><td>${z.id}</td><td class="n">${fmt(z.q50[z.peakH], 2)}</td><td class="n">${fmt(z.tension, 3)}</td></tr>`).join('')}</table>
      <p style="font-size:13px;color:var(--muted);margin-top:6px">Lignes calculées dans la page, pas lues dans ClickHouse. Même identifiant de run que la trace : c'est le lien à montrer.</p>`;
    },

    () => `<h1>L'impact</h1>
      <p class="quote">${state.decision === 'ok' ? `L'opérateur a approuvé : ${advice()}` : state.decision === 'no' ? 'L\'opérateur a refusé le plan : aucune réserve engagée, la décision reste humaine.' : 'Pas encore de décision : revenez à l\'étape « Les agents » pour approuver ou refuser.'}</p>
      <div class="big"><div><strong>${fmt(data.reserve, 2)} GW</strong><small>réserve proposée</small></div><div><strong>${fmt(Math.max(0, data.errY - data.errF), 2)} GW</strong><small>erreur évitée au pic</small></div></div>
      <p style="font-size:13px;color:var(--muted)">Erreur évitée = écart de « même heure hier » au pic de ${data.peakH} h, moins celui de la prévision (${fmt(data.errY, 2)} contre ${fmt(data.errF, 2)} GW).</p>
      <div class="label">À dire sur scène</div>
      <ul class="notes"><li>Les données sont rejouées, pas du temps réel.</li><li>Les scénarios Canicule et Vent qui tombe sont synthétiques.</li><li>La capacité d'une zone est une hypothèse de jeu.</li><li>On n'élargit pas les fourchettes après coup.</li></ul>`,
  ];

  function drawChart() {
    const c = document.getElementById('chart');
    if (!c) return;
    const z = zone(), dpr = Math.min(window.devicePixelRatio || 1, 2), w = c.clientWidth, h = c.clientHeight;
    c.width = w * dpr;
    c.height = h * dpr;
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    const lo = z.peak * 0.5, hi = z.peak * 1.3, L = 34, R = 8, T = 8, B = 20;
    const X = (t) => L + ((t + HOURS) / (2 * HOURS - 1)) * (w - L - R), Y = (v) => T + (1 - (v - lo) / (hi - lo)) * (h - T - B);
    const line = (pts, col, lw = 1.5, dash = []) => {
      g.beginPath();
      pts.forEach(([t, v], i) => (i ? g.lineTo(X(t), Y(v)) : g.moveTo(X(t), Y(v))));
      g.strokeStyle = col;
      g.lineWidth = lw;
      g.setLineDash(dash);
      g.stroke();
      g.setLineDash([]);
    };
    const hz = [...Array(HOURS - NOW)].map((_, k) => k + NOW);
    g.font = '10px "Space Mono", monospace';
    g.fillStyle = '#6b6a63';
    for (const v of [lo, (lo + hi) / 2, hi]) {
      g.fillText(fmt(v), 2, Y(v) + 3);
      line([[-HOURS, v], [HOURS - 1, v]], '#eeede6', 1);
    }
    for (const t of [-24, -12, 0, 12, 18]) g.fillText(`${(t + 24) % 24} h`, X(t) - 8, h - 6);
    g.beginPath();
    hz.forEach((t, i) => (i ? g.lineTo(X(t), Y(z.q90[t])) : g.moveTo(X(t), Y(z.q90[t]))));
    hz.slice().reverse().forEach((t) => g.lineTo(X(t), Y(z.q10[t])));
    g.fillStyle = 'rgba(250, 80, 15, 0.18)';
    g.fill();
    line([[-HOURS, z.cap], [HOURS - 1, z.cap]], '#6b6a63', 1, [4, 3]);
    line([[NOW - 0.5, lo], [NOW - 0.5, hi]], '#d9d8cf', 1);
    line([...z.yesterday.map((v, t) => [t - HOURS, v]), ...z.truth.slice(0, NOW).map((v, t) => [t, v])], '#101013');
    line(hz.map((t) => [t, z.q50[t]]), '#FA500F', 2);
    if (state.revealed) line([[NOW - 1, z.truth[NOW - 1]], ...hz.map((t) => [t, z.truth[t]])], '#0082E6', 2);
    if (SCENARIOS[state.scn].anomaly === z.id) {
      g.fillStyle = '#C4001D';
      for (let t = NOW - 3; t < NOW; t++) g.fillRect(X(t) - 2, Y(z.truth[t]) - 2, 4, 4);
    }
  }

  const INK = '#101013', CREAM = '#FAFAF4';
  const mk = (rows, pal, outline) => {
    const w = Math.max(...rows.map((r) => r.length));
    return api.sprite(rows.map((r) => r.padEnd(w, '.')), pal, outline);
  };
  const CITY = { D: '#2b2b33', W: '#FFAF01' }, MILL = { W: CREAM, H: '#FA500F', P: '#c9c8bf' };
  const POLE = ['...P...', '...P...', '...P...', '...P...', '...P...', '...P...'];
  const ART = {
    tower: mk(['....DD', '....DD..DDD', '...DDDD.DWD', '...DWWD.DDD', '...DDDD.DWD', 'DDDDWWD.DDD', 'DWDDDDDDDWDDD', 'DDDDWWDWDDDWD', 'DWDDDDDDDWDDD', 'DDDDWWDWDDDWD', 'DWDDDDDDDWDDD', 'DDDDWWDWDDDDD'], CITY, CREAM),
    town: mk(['..DD', '..DD.DD', 'DDDD.DW', 'DWDDDDD', 'DDDWDWD', 'DWDDDDD'], CITY, CREAM),
    millA: mk(['...W...', '...W...', '...W...', 'WWWHWWW', '...W...', '...W...', '...W...', ...POLE], MILL, INK),
    millB: mk(['W.....W', '.W...W.', '..W.W..', '...H...', '..W.W..', '.W...W.', 'W.....W', ...POLE], MILL, INK),
    plant: mk(['.........CC', '.........WW', '..TTT....CC', '..TTT....WW', '.TTTTT...CC', '.TTTTT.BBBBB', 'TTTTTTTBYBYB', 'TTTTTTTBBBBB'], { T: '#e4e3da', C: '#C4001D', W: CREAM, B: '#8a897f', Y: '#FFAF01' }, INK),
    solar: mk(['BBBBBBBB', 'BLBLBLBL', 'BBBBBBBB', '...PP', '...PP'], { B: '#0082E6', L: '#8fd0ff', P: '#c9c8bf' }, INK),
    derrick: mk(['...K', '...K', '..KKK', '..K.K', '..KKK', '.K.K.K', '.KK.KK', '.K.K.K', 'KK...KK'], { K: '#2b2b33' }, CREAM),
    bolt: mk(['..YY', '.YY', 'YYYY', '..YY', '.YY', '.Y'], { Y: '#FFAF01' }, INK),
  };
  const OBJECTS = [
    ['derrick', 402, 469], ['mill', 440, 443], ['mill', 462, 409], ['tower', 506, 439],
    ['plant', 550, 459], ['town', 492, 491], ['tower', 541, 501], ['solar', 492, 549],
  ];
  const LINKS = [
    ['FAR_WEST', 'WEST'], ['WEST', 'NORTH'], ['WEST', 'NORTH_CENTRAL'], ['NORTH', 'NORTH_CENTRAL'], ['NORTH_CENTRAL', 'EAST'],
    ['NORTH_CENTRAL', 'SOUTH_CENTRAL'], ['FAR_WEST', 'SOUTH_CENTRAL'], ['SOUTH_CENTRAL', 'COAST'], ['EAST', 'COAST'], ['SOUTH', 'SOUTH_CENTRAL'], ['SOUTH', 'COAST'],
  ];
  let veil = 0;

  api.draw = (ctx, t) => {
    veil += ((state.step > 0 ? 1 : 0) - veil) * 0.08;
    if (veil < 0.01) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = `rgba(16, 16, 19, ${0.32 * veil})`;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.restore();
    ctx.globalAlpha = veil;

    for (const [a, b] of LINKS) {
      let A = data.byId[a], B = data.byId[b];
      if (A.tension > B.tension) [A, B] = [B, A];
      const len = Math.hypot(B.x - A.x, B.y - A.y), ux = (B.x - A.x) / len, uy = (B.y - A.y) / len;
      const x0 = A.x + ux * 8, y0 = A.y + uy * 8, x1 = B.x - ux * 11, y1 = B.y - uy * 11;
      const strong = B.tension - A.tension > 0.03, col = colour(B.tension), k = strong ? 5 : 3.5;
      const seg = () => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };
      ctx.setLineDash([]);
      ctx.strokeStyle = INK;
      ctx.lineWidth = strong ? 3.2 : 2.2;
      seg();
      ctx.strokeStyle = col;
      ctx.lineWidth = strong ? 1.8 : 1;
      ctx.setLineDash([4, 3]);
      ctx.lineDashOffset = -t * (strong ? 18 : 6);
      seg();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(x1 + ux * k, y1 + uy * k);
      ctx.lineTo(x1 - ux * k * 0.6 - uy * k * 0.8, y1 - uy * k * 0.6 + ux * k * 0.8);
      ctx.lineTo(x1 - ux * k * 0.6 + uy * k * 0.8, y1 - uy * k * 0.6 - ux * k * 0.8);
      ctx.closePath();
      ctx.fillStyle = col;
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }

    OBJECTS.forEach(([kind, x, y], i) => {
      const spin = state.scn === 'wind' ? 0 : Math.floor(t * 4 + i) % 2;
      const spr = kind === 'mill' ? (spin ? ART.millB : ART.millA) : ART[kind], u = 1.6;
      api.blit(spr, x - (spr.width * u) / 2, y - spr.height * u, u);
      if (kind !== 'plant') return;
      ctx.fillStyle = CREAM;
      for (let p = 0; p < 3; p++) {
        const q = (t * 0.45 + p / 3) % 1;
        ctx.globalAlpha = veil * (1 - q) * 0.9;
        api.box(x + 4 + q * 5, y - spr.height * u - 2 - q * 12, 2 + q * 3, 2 + q * 3);
      }
      ctx.globalAlpha = veil;
    });

    if (state.decision === 'ok') {
      for (const z of data.hot) {
        if (z.reserve > 0.005) api.blit(ART.bolt, z.x - 17, z.y - 6 - Math.abs(Math.sin(t * 5)) * 3, 1.5);
      }
    }
    ctx.globalAlpha = 1;
  };

  const legend = document.createElement('div');
  legend.id = 'legend';
  legend.innerHTML = `<b>Lecture de la carte</b>
    <span><i class="dot" style="--c:#3fae5a"></i>marge confortable</span>
    <span><i class="dot" style="--c:#FFAF01"></i>zone tendue</span>
    <span><i class="dot" style="--c:#FA500F"></i>à la limite</span>
    <span><i class="dot" style="--c:#C4001D"></i>capacité dépassée</span>
    <span><i class="arrow"></i>renfort vers la zone la plus tendue</span>
    <span><i class="bolt"></i>réserve d'appoint engagée</span>
    <small>Flèches et décor illustratifs</small>`;
  document.getElementById('stage').appendChild(legend);

  const buttons = ZONES.map((z) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'zone';
    b.style.left = `${z.x}px`;
    b.style.top = `${z.y}px`;
    b.innerHTML = `<i></i><span>${z.name}</span>`;
    b.setAttribute('aria-label', `Zone ${z.name}`);
    b.addEventListener('click', () => pickZone(z.id));
    api.layer.appendChild(b);
    return b;
  });

  function pickZone(id) {
    state.zone = id;
    const z = ZONES.find((q) => q.id === id);
    api.catTo(z.x - 9, z.y + 3);
    if (state.step < 2) state.step = 2;
    render();
  }

  function setStep(n) {
    const was = state.step;
    state.step = Math.max(0, Math.min(STEPS.length - 1, n));
    if (state.step > 0 && was === 0) {
      api.flyBox(TEXAS.x, TEXAS.y, TEXAS.w, TEXAS.h);
      api.catTo(478, 530);
    } else if (state.step === 0 && was > 0) {
      api.flyBox(512, 319, 1024, 638);
      api.release();
    }
    if (state.step >= 2 && !state.zone) pickZone((data.hot[0] || data.zones[3]).id);
    render();
  }

  function setScenario(k) {
    clearInterval(runTimer);
    Object.assign(state, { scn: k, revealed: false, run: 0, decision: null });
    data = build(k);
    render();
  }

  function runAgents() {
    clearInterval(runTimer);
    Object.assign(state, { run: 1, decision: null });
    const n = agentLines().length;
    const target = anomaly() || data.hot[0];
    if (target) api.catTo(target.x - 9, target.y + 3);
    render();
    runTimer = setInterval(() => {
      state.run++;
      if (state.run >= n) clearInterval(runTimer);
      if (state.step === 3) render();
    }, 900);
  }

  function render() {
    document.body.classList.toggle('texas', state.step > 0);
    data.zones.forEach((z, i) => {
      buttons[i].style.setProperty('--c', colour(z.tension));
      buttons[i].classList.toggle('sel', z.id === state.zone && state.step >= 2);
      buttons[i].lastChild.textContent = `${z.name} · ${Math.round(z.tension * 100)} %${state.decision === 'ok' && z.reserve > 0.005 ? ` · +${fmt(z.reserve, 2)} GW` : ''}`;
    });
    const s = STEPS[state.step];
    panel.innerHTML = `<div class="p-stripes"></div>
      <div class="p-head"><span>Étape ${state.step + 1}/${STEPS.length} · ${s.title}</span><span>${SCENARIOS[state.scn].label}</span></div>
      <div class="badge">Démo scriptée · données synthétiques · rien n'est connecté</div>
      <div class="p-body">${VIEWS[state.step]()}</div>
      <div class="p-foot"><button data-act="prev" ${state.step ? '' : 'disabled'}>Précédent</button><button class="primary" data-act="next" ${state.step < STEPS.length - 1 ? '' : 'disabled'}>Suivant</button></div>`;
    crit.innerHTML = CRITERIA.map((c, i) => `<div class="${s.crit.includes(i) ? 'on' : ''}"><b>${c[1]}</b>${c[0]}</div>`).join('');
    drawChart();
  }

  panel.addEventListener('click', (e) => {
    const t = e.target.closest('[data-act], [data-scn], [data-zone]');
    if (!t) return;
    if (t.dataset.scn) return setScenario(t.dataset.scn);
    if (t.dataset.zone) return pickZone(t.dataset.zone);
    const act = t.dataset.act;
    if (act === 'prev') setStep(state.step - 1);
    else if (act === 'next') setStep(state.step + 1);
    else if (act === 'reveal') { state.revealed = !state.revealed; render(); }
    else if (act === 'run' || act === 'rerun') runAgents();
    else if (act === 'approve' || act === 'refuse') { state.decision = act === 'approve' ? 'ok' : 'no'; render(); }
  });
  window.addEventListener('resize', drawChart);

  data = build(state.scn);
  render();
})();
