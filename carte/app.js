(() => {
  'use strict';

  const W = 1024, H = 638;
  const DEBUG = new URLSearchParams(location.search).has('debug');
  const $ = (id) => document.getElementById(id);
  const stage = $('stage'), world = $('world'), fx = $('fx'), layer = $('hotspots');
  const tip = $('tooltip'), card = $('card'), thumb = $('card-thumb');
  const btnTour = $('btn-tour'), btnClouds = $('btn-clouds'), btnSound = $('btn-sound');
  const ctx = fx.getContext('2d');
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];

  const MAP = window.USA_MAP, MAP_RES = 4, MAX_ZOOM = 8;
  const mapLabels = new Uint8Array(MAP.w * MAP.h);
  const mapArt = document.createElement('canvas'), mapHi = document.createElement('canvas');

  function buildMap() {
    const runs = atob(MAP.rle);
    const rgb = MAP.palette.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
    mapArt.width = MAP.w;
    mapArt.height = MAP.h;
    const art = mapArt.getContext('2d'), img = art.createImageData(MAP.w, MAP.h);
    for (let r = 0, p = 0; r < runs.length; r += 2) {
      const v = runs.charCodeAt(r);
      for (let n = runs.charCodeAt(r + 1); n > 0; n--, p++) {
        mapLabels[p] = v;
        img.data.set(rgb[v], p * 4);
        img.data[p * 4 + 3] = 255;
      }
    }
    art.putImageData(img, 0, 0);
    mapHi.width = MAP.w * MAP_RES;
    mapHi.height = MAP.h * MAP_RES;
    const hi = mapHi.getContext('2d');
    hi.imageSmoothingEnabled = false;
    hi.drawImage(mapArt, 0, 0, mapHi.width, mapHi.height);
  }
  buildMap();

  const PLACES = [
    { id: 'seattle', x: 163.7, y: 78.5, box: [129, 4, 30, 88], name: 'Space Needle', place: 'Seattle, Washington',
      text: "Construite pour l'Exposition universelle de 1962, la tour culmine à 184 m et offre une vue à 360° sur la baie de Seattle." },
    { id: 'yellowstone', x: 301.1, y: 198.4, box: [272, 112, 64, 80], name: 'Old Faithful', place: 'Yellowstone, Wyoming',
      text: "Premier parc national au monde (1872). Le geyser Old Faithful entre en éruption environ toutes les 90 minutes." },
    { id: 'rushmore', x: 421.3, y: 207.5, box: [387, 139, 73, 60], name: 'Mont Rushmore', place: 'Dakota du Sud',
      text: "Washington, Jefferson, Roosevelt et Lincoln sculptés dans le granit entre 1927 et 1941. Chaque visage mesure 18 m de haut." },
    { id: 'chicago', x: 648.8, y: 248.5, box: [623, 86, 34, 157], name: 'Willis Tower', place: 'Chicago, Illinois',
      text: "L'ancienne Sears Tower : 442 m et 110 étages. Elle fut le plus haut gratte-ciel du monde de 1973 à 1998." },
    { id: 'stlouis', x: 622.4, y: 332.7, box: [602, 277, 46, 52], name: 'Gateway Arch', place: 'Saint-Louis, Missouri',
      text: "La plus haute arche du monde : 192 m d'acier inoxydable, achevée en 1965 et surnommée la « Porte de l'Ouest »." },
    { id: 'dc', x: 836.6, y: 283.9, box: [793, 240, 87, 36], name: 'Maison-Blanche', place: 'Washington, D.C.',
      text: "Au 1600 Pennsylvania Avenue : la résidence officielle des présidents américains depuis John Adams, en 1800." },
    { id: 'newyork', x: 874.1, y: 233.4, box: [853, 100, 40, 124], name: 'Statue de la Liberté', place: 'New York',
      text: "Offerte par la France et inaugurée en 1886. Sculptée par Bartholdi sur une structure de Gustave Eiffel : 93 m avec son socle." },
    { id: 'neworleans', x: 628.6, y: 509.4, box: [581, 437, 57, 66], name: 'French Quarter', place: 'La Nouvelle-Orléans, Louisiane',
      text: "Berceau du jazz et capitale du Mardi gras : balcons en fer forgé, fanfares et beignets au cœur du Vieux Carré." },
    { id: 'florida', x: 808.8, y: 526.4, box: [794, 462, 31, 58], name: 'Kennedy Space Center', place: 'Cap Canaveral, Floride',
      text: "La navette spatiale a décollé d'ici pour 135 missions entre 1981 et 2011. Recliquez sur la navette pour un test moteur !" },
    { id: 'texas', x: 485.5, y: 526.6, box: [446, 469, 82, 50], name: 'Fort Alamo', place: 'San Antonio, Texas',
      text: "Ancienne mission espagnole, théâtre du célèbre siège de 1836 pendant la révolution texane. « Remember the Alamo ! »" },
    { id: 'hawaii', x: 378, y: 588, ring: [378, 579], box: [360, 565, 35, 53], name: 'Star Road', place: 'Hawaï',
      text: "50e État depuis 1959, l'archipel volcanique du Pacifique cache ici une étoile : un clin d'œil à la Star Road de Super Mario World." },
    { id: 'alaska', x: 126.9, y: 551.6, box: [101, 481, 53, 66], name: 'Mât totémique', place: 'Alaska',
      text: "Le plus grand État du pays, acheté à la Russie en 1867. Les mâts totémiques sont sculptés par les peuples Tlingit et Haïda." },
    { id: 'sf', x: 102.2, y: 277.5, box: [60, 206, 144, 62], name: 'Golden Gate Bridge', place: 'San Francisco, Californie',
      text: "Inauguré en 1937, le pont suspendu enjambe la baie avec une travée centrale de 1 280 m, peinte en « International Orange »." },
    { id: 'vegas', x: 202, y: 337.3, box: [174, 270, 84, 56], name: 'Las Vegas', place: 'Nevada',
      text: "Le panneau « Welcome to Fabulous Las Vegas », dessiné par Betty Willis, accueille les visiteurs du Strip depuis 1959." },
    { id: 'monument', x: 312.8, y: 312.7, box: [262, 262, 84, 82], name: 'Monument Valley', place: 'Arizona - Utah',
      text: "Buttes et arches de grès rouge au cœur de la Nation Navajo : le décor mythique des westerns, jusqu'à 300 m de haut." },
  ];

  const WELCOME = {
    box: [370, 6, 404, 80], name: 'United States of America', place: 'Carte interactive', kicker: 'BIENVENUE',
    text: "Cliquez sur un lieu ou utilisez les flèches du clavier pour voyager de niveau en niveau, comme sur une carte de Super Mario World.",
  };

  const EDGES = [
    ['seattle', 'sf', [[164, 113], [103, 175]]],
    ['seattle', 'yellowstone', [[182, 78], [200, 97], [200, 198]]],
    ['yellowstone', 'rushmore', [[340, 199], [352, 207]]],
    ['rushmore', 'chicago', [[448, 208], [478, 238], [616, 239], [628, 247]]],
    ['rushmore', 'monument', [[421, 257], [376, 302], [338, 304]]],
    ['chicago', 'stlouis', [[652, 262], [624, 295]]],
    ['stlouis', 'neworleans', [[625, 386]]],
    ['stlouis', 'dc', [[703, 333], [745, 332], [784, 318], [822, 310]]],
    ['dc', 'newyork', [[868, 278], [880, 268], [880, 245]]],
    ['sf', 'vegas', [[102, 318], [116, 332]]],
    ['vegas', 'monument', [[276, 337], [292, 324]]],
    ['vegas', 'texas', [[283, 429], [404, 431], [452, 479], [454, 518], [485, 519]]],
    ['texas', 'neworleans', [[485, 519], [528, 519], [600, 512]]],
    ['neworleans', 'florida', [[640, 498], [661, 474], [762, 474], [798, 508]]],
    ['sf', 'alaska', [], { warp: true, keys: ['left', 'up'] }],
    ['alaska', 'hawaii', [], { warp: true, keys: ['right', 'left'] }],
    ['texas', 'hawaii', [], { warp: true, keys: ['down', 'up'] }],
  ];

  const TOUR = ['seattle', 'yellowstone', 'rushmore', 'chicago', 'stlouis', 'dc', 'newyork',
    'neworleans', 'florida', 'texas', 'hawaii', 'alaska', 'sf', 'vegas', 'monument'];

  const NODE = Object.fromEntries(PLACES.map((p, i) => [p.id, Object.assign(p, { index: i, visited: false })]));
  const ADJ = Object.fromEntries(PLACES.map((p) => [p.id, []]));

  function pointOn(leg, d) {
    const { pts, lens } = leg;
    for (let i = 0; i < lens.length; i++) {
      if (d <= lens[i] || i === lens.length - 1) {
        const t = lens[i] ? Math.min(1, d / lens[i]) : 0;
        return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t];
      }
      d -= lens[i];
    }
    return pts[pts.length - 1];
  }

  function makeLeg(from, to, mid, warp, key) {
    const a = NODE[from], b = NODE[to];
    const pts = [[a.x, a.y], ...mid, [b.x, b.y]];
    const lens = [];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      lens.push(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      total += lens[i - 1];
    }
    const leg = { from, to, pts, lens, total, warp, key, cost: warp ? total + 500 : total };
    const p = pointOn(leg, Math.min(48, total / 2));
    const dx = p[0] - a.x, dy = p[1] - a.y, n = Math.hypot(dx, dy) || 1;
    leg.dir = [dx / n, dy / n];
    return leg;
  }

  for (const [a, b, mid, opt = {}] of EDGES) {
    ADJ[a].push(makeLeg(a, b, mid, !!opt.warp, opt.keys && opt.keys[0]));
    ADJ[b].push(makeLeg(b, a, mid.slice().reverse(), !!opt.warp, opt.keys && opt.keys[1]));
  }

  function findRoute(from, to) {
    const dist = {}, prev = {}, todo = new Set(Object.keys(NODE));
    for (const id of todo) dist[id] = Infinity;
    dist[from] = 0;
    while (todo.size) {
      let u = null;
      for (const id of todo) if (u === null || dist[id] < dist[u]) u = id;
      todo.delete(u);
      if (u === to) break;
      for (const leg of ADJ[u]) {
        const d = dist[u] + leg.cost;
        if (d < dist[leg.to]) { dist[leg.to] = d; prev[leg.to] = leg; }
      }
    }
    const legs = [];
    for (let id = to; id !== from && prev[id]; id = prev[id].from) legs.unshift(prev[id]);
    return legs;
  }

  const audio = { on: false, ctx: null };
  function tone(freq, dur, delay = 0, type = 'square', vol = 0.045) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!audio.on || !AC) return;
    audio.ctx = audio.ctx || new AC();
    const t = audio.ctx.currentTime + delay, o = audio.ctx.createOscillator(), g = audio.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(audio.ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  const sfx = {
    step: () => tone(440, 0.06),
    deny: () => tone(150, 0.1),
    arrive: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.13, i * 0.09)),
    warp: () => [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.09, i * 0.06, 'triangle', 0.08)),
    rumble: () => tone(62, 1.6, 0, 'sawtooth', 0.07),
  };

  function sprite(rows, pal, outline) {
    const h = rows.length, w = rows[0].length;
    const c = document.createElement('canvas');
    c.width = w + 2;
    c.height = h + 2;
    const g = c.getContext('2d');
    const at = (x, y) => (y >= 0 && y < h && x >= 0 && x < w && rows[y][x] !== '.' ? rows[y][x] : null);
    for (let y = -1; y <= h; y++) {
      for (let x = -1; x <= w; x++) {
        const ch = at(x, y);
        if (ch) g.fillStyle = pal[ch];
        else if (outline && (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1))) g.fillStyle = outline;
        else continue;
        g.fillRect(x + 1, y + 1, 1, 1);
      }
    }
    return c;
  }

  const CAT = { Y: '#ffd800', A: '#ffaf00', O: '#ff8205', R: '#fa500f', D: '#e10500', E: '#1a1024' };
  const CAT_BODY = [
    '.............X.X',
    'X............XXX',
    'X...........XXEX',
    'X..XXXXXXXXXXXXX',
    '.XXXXXXXXXXXXXX.',
    '..XXXXXXXXXXXX..',
    '..XXXXXXXXXXXX..',
    '..XXXXXXXXXXX...',
  ];
  const cat = (...legs) => sprite([...CAT_BODY, ...legs].map((r, i) => r.replace(/X/g, 'YYAAOORRDD'[i])), CAT, '#1a1024');
  const mirror = (c) => {
    const m = document.createElement('canvas');
    m.width = c.width;
    m.height = c.height;
    const g = m.getContext('2d');
    g.scale(-1, 1);
    g.drawImage(c, -c.width, 0);
    return m;
  };
  const CLOUD = [
    '......WWWW.........',
    '....WWWWWWWW..WWW..',
    '..WWWWWWWWWWWWWWWW.',
    '.WWWWWWWWWWWWWWWWWW',
    'WWWWWWWWWWWWWWWWWWW',
    '.GGWWWWGGGGWWWWGGG.',
    '..GGGGGG..GGGGGG...',
  ];
  const SPR = {
    idle: cat('..X.X.....X.X...', '..X.X.....X.X...'),
    walkA: cat('..X.X.....X.X...', '.X...X...X...X..'),
    walkB: cat('...XX......XX...', '...XX......XX...'),
    cloud: sprite(CLOUD, { W: '#ffffff', G: '#cfe0ee' }),
    cloudShadow: sprite(CLOUD, { W: '#0a2846', G: '#0a2846' }),
    birdA: sprite(['W.....W', '.WW.WW.', '...W...'], { W: '#ffffff' }),
    birdB: sprite(['.......', '.WW.WW.', 'W..W..W'], { W: '#ffffff' }),
    note: sprite(['..NNN', '..N.N', '..N.N', '..N..', 'NNN..', 'NNN..'], { N: '#ffe45c' }, '#1a1024'),
    arrow: sprite(['YYYYYYY', '.YYYYY.', '..YYY..', '...Y...'], { Y: '#fff36a' }, '#1a1024'),
  };
  for (const k of ['idle', 'walkA', 'walkB']) SPR[k + 'L'] = mirror(SPR[k]);

  let fxK = 2;
  const sn = (v) => Math.round(v * fxK) / fxK;
  const box = (x, y, w, h) => ctx.fillRect(sn(x), sn(y), w, h);
  const blit = (spr, x, y, u) => ctx.drawImage(spr, sn(x), sn(y), spr.width * u, spr.height * u);
  const blob = (x, y, r) => { box(x - r, y - r / 2, r * 2, r); box(x - r / 2, y - r, r, r * 2); };
  const star4 = (x, y, r) => { box(x - r - 0.5, y - 0.5, r * 2 + 1, 1); box(x - 0.5, y - r - 0.5, 1, r * 2 + 1); };

  const cam = { zoom: 1, goal: 1, tx: 0, ty: 0, fit: 1, sw: W, sh: H, dpr: 1, follow: true, ax: 0, ay: 0, wx: 0, wy: 0, jx: 0, jy: 0 };
  const scale = () => cam.fit * cam.zoom;
  let worldTf = '';

  function clampCam() {
    const s = scale(), ww = W * s, wh = H * s;
    cam.tx = ww <= cam.sw ? (cam.sw - ww) / 2 : Math.min(0, Math.max(cam.sw - ww, cam.tx));
    cam.ty = wh <= cam.sh ? (cam.sh - wh) / 2 : Math.min(0, Math.max(cam.sh - wh, cam.ty));
  }

  function layout() {
    cam.sw = stage.clientWidth;
    cam.sh = stage.clientHeight;
    cam.dpr = Math.min(window.devicePixelRatio || 1, 2);
    cam.fit = Math.min(cam.sw / W, cam.sh / H) || 1;
    fx.width = Math.round(cam.sw * cam.dpr);
    fx.height = Math.round(cam.sh * cam.dpr);
    clampCam();
    draw(performance.now() / 1000);
  }

  function zoomAt(factor, cx, cy) {
    cam.fly = null;
    const s = scale();
    cam.goal = Math.min(MAX_ZOOM, Math.max(1, cam.goal * factor));
    Object.assign(cam, { ax: cx, ay: cy, wx: (cx - cam.tx) / s, wy: (cy - cam.ty) / s });
  }

  function stepZoom(dt) {
    if (cam.fly) {
      const f = cam.fly;
      f.t = Math.min(1, f.t + dt / f.dur);
      const e = f.t * f.t * (3 - 2 * f.t);
      cam.zoom = cam.goal = f.z0 * Math.pow(f.z1 / f.z0, e);
      cam.tx = cam.sw / 2 - (f.x0 + (f.x1 - f.x0) * e) * scale();
      cam.ty = cam.sh / 2 - (f.y0 + (f.y1 - f.y0) * e) * scale();
      clampCam();
      if (f.t >= 1) cam.fly = null;
      return true;
    }
    if (cam.zoom === cam.goal) return false;
    const z = cam.zoom + (cam.goal - cam.zoom) * (1 - Math.exp(-dt * 14));
    cam.zoom = Math.abs(cam.goal - z) < 0.002 ? cam.goal : z;
    cam.tx = cam.ax - cam.wx * scale();
    cam.ty = cam.ay - cam.wy * scale();
    clampCam();
    return true;
  }

  const player = { at: 'seattle', x: NODE.seattle.x, y: NODE.seattle.y, lift: 0, leg: null, d: 0, queue: [], target: null };
  let tour = null, hoverId = null, cardItem = null, cloudsOn = true, drag = null, justDragged = false;

  const parts = [];
  const emit = (p) => parts.push(Object.assign({ kind: 'puff', t: 0, vx: 0, vy: 0, life: 1, size: 1, grow: 0, rgb: '255,255,255', a: 1 }, p));
  const timers = {};
  function every(key, interval, dt, fn) {
    timers[key] = (timers[key] || 0) + dt;
    while (timers[key] >= interval) { timers[key] -= interval; fn(); }
  }

  let idle = 1.5, cameFrom = null, demoHold = false;
  const water = seaSpots();
  const newWave = () => { const [x, y] = pick(water); return { x, y, t: 0, life: rand(3.5, 6.5) }; };
  const waves = Array.from({ length: 10 }, () => Object.assign(newWave(), { t: rand(0, 3) }));
  const clouds = [{ x: 80, y: 130, v: 7, u: 2.5 }, { x: 520, y: 395, v: 5, u: 3 }, { x: 860, y: 560, v: 9, u: 2 }];
  const birds = [{ x: 200, y: 440, v: 26, ph: 0 }, { x: 700, y: 585, v: -22, ph: 2 }, { x: 950, y: 180, v: -18, ph: 4 }];

  function seaSpots() {
    const sea = (x, y) => {
      const i = Math.floor((x - MAP.ox) / MAP.px), j = Math.floor((y - MAP.oy) / MAP.py);
      return i >= 0 && j >= 0 && i < MAP.w && j < MAP.h && MAP.sea.includes(mapLabels[j * MAP.w + i]);
    };
    const probe = [[0, 0], [22, 0], [44, 0], [0, 14], [22, 14], [44, 14], [22, -8], [22, 22], [-8, 7], [52, 7]];
    const spots = [];
    for (let n = 0; n < 6000 && spots.length < 90; n++) {
      const x = rand(8, W - 56) | 0, y = rand(8, H - 24) | 0;
      if (y < 96 && x > 350 && x < 790) continue;
      if (probe.every(([dx, dy]) => sea(x + dx, y + dy))) spots.push([x, y]);
    }
    return spots;
  }

  function burst([bx, by, bw, bh]) {
    for (let i = 0; i < 18; i++) {
      emit({ kind: 'tw', x: bx + rand(0, bw), y: by + rand(0, bh), t: -rand(0, 0.7), life: rand(0.4, 0.9), size: rand(2, 4), rgb: pick(['255,255,255', '255,236,120']) });
    }
  }

  function trigger(id) {
    burst([NODE[id].x - 12, NODE[id].y - 14, 24, 20]);
  }

  function ambient(dt) {
    every('star', 0.28, dt, () => {
      const a = rand(0, Math.PI * 2), r = rand(9, 16);
      emit({ kind: 'tw', x: 378 + Math.cos(a) * r, y: 579 + Math.sin(a) * r, life: 0.6, size: rand(1.5, 3), rgb: '255,246,160' });
    });
    every('snow', 0.1, dt, () => emit({ kind: 'dot', x: rand(80, 205), y: rand(462, 475), vx: rand(-4, 4), vy: rand(16, 26), life: 3.2, size: 1, a: 0.95 }));
    every('glint', 0.22, dt, () => {
      const [x, y] = pick(water);
      emit({ kind: 'tw', x: x + rand(0, 44), y: y + rand(0, 14), life: rand(0.5, 0.9), size: rand(1.5, 3), a: 0.9 });
    });

    for (const w of waves) {
      w.t += dt;
      w.x += 2 * dt;
      if (w.t >= w.life) Object.assign(w, newWave());
    }
    for (const c of clouds) {
      c.x += c.v * dt;
      if (c.x > W + 10) c.x = -SPR.cloud.width * c.u - 10;
    }
    for (const b of birds) {
      b.x += b.v * dt;
      if (b.x > W + 20) b.x = -20;
      else if (b.x < -20) b.x = W + 20;
    }
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.t += dt;
      if (p.t < 0) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.t >= p.life) parts.splice(i, 1);
    }
  }

  function closeCard() {
    card.hidden = true;
    cardItem = null;
  }

  function drawThumb(item) {
    const [bx, by, bw, bh] = item.box, pad = 4;
    const x0 = Math.max(0, Math.floor((bx - pad - MAP.ox) / MAP.px)), y0 = Math.max(0, Math.floor((by - pad - MAP.oy) / MAP.py));
    const sw = Math.min(MAP.w - x0, Math.ceil((bw + pad * 2) / MAP.px)), sh = Math.min(MAP.h - y0, Math.ceil((bh + pad * 2) / MAP.py));
    const k = Math.floor(Math.min(150 / sw, 130 / sh));
    thumb.width = sw * Math.max(k, 1) * 2;
    thumb.height = sh * Math.max(k, 1) * 2;
    thumb.style.width = `${k ? sw * k : 150}px`;
    thumb.style.imageRendering = k ? 'pixelated' : 'auto';
    const g = thumb.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(mapArt, x0, y0, sw, sh, 0, 0, thumb.width, thumb.height);
  }

  function openCard(item) {
    cardItem = item;
    $('card-kicker').textContent = item.kicker || `NIVEAU ${item.index + 1}/${PLACES.length}`;
    $('card-title').textContent = item.name;
    $('card-place').textContent = item.place;
    $('card-text').textContent = item.text;
    drawThumb(item);
    const cy = item.y != null ? item.y : item.box[1] + item.box[3] / 2;
    card.classList.toggle('top', cam.ty + cy * scale() > cam.sh * 0.55);
    card.hidden = false;
    card.classList.remove('in');
    void card.offsetWidth;
    card.classList.add('in');
  }

  function updateHud() {
    const here = NODE[player.at];
    $('hud-count').textContent = `LIEUX ${PLACES.filter((p) => p.visited).length}/${PLACES.length}`;
    $('hud-place').textContent = `${here.name} - ${here.place}`;
  }

  function travel(legs, target) {
    if (player.leg) player.queue = legs;
    else if (legs.length) {
      player.leg = legs[0];
      player.queue = legs.slice(1);
      player.d = 0;
      closeCard();
      (player.leg.warp ? sfx.warp : sfx.step)();
    } else return;
    player.target = target;
    cam.follow = true;
  }

  function goTo(id) {
    const start = player.leg ? player.leg.to : player.at;
    if (!player.leg && id === start) {
      openCard(NODE[id]);
      trigger(id);
      return;
    }
    travel(findRoute(start, id), id);
  }

  function arrive() {
    const here = NODE[player.at];
    here.visited = true;
    player.target = null;
    updateHud();
    openCard(here);
    trigger(here.id);
    sfx.arrive();
    if (tour) tour.wait = 3;
    idle = rand(0.8, 2.5);
  }

  function stopTour() {
    if (!tour) return;
    tour = null;
    btnTour.textContent = 'Visite auto';
    btnTour.setAttribute('aria-pressed', 'false');
  }

  function tourNext() {
    tour.i++;
    if (tour.i >= TOUR.length) return stopTour();
    const id = TOUR[tour.i];
    if (id === player.at) arrive();
    else travel(findRoute(player.at, id), id);
  }

  function wander() {
    const legs = ADJ[player.at].filter((l) => !l.warp || Math.random() < 0.3);
    const fresh = legs.filter((l) => l.to !== cameFrom);
    const leg = pick(fresh.length ? fresh : legs.length ? legs : ADJ[player.at]);
    cameFrom = player.at;
    travel([leg], null);
  }

  function update(dt) {
    const zooming = stepZoom(dt), x0 = player.x;
    if (player.free) {
      const f = player.free;
      f.t = Math.min(1, f.t + dt / f.dur);
      player.x = f.x0 + (f.x1 - f.x0) * f.t;
      player.y = f.y0 + (f.y1 - f.y0) * f.t;
      if (f.t >= 1) player.free = null;
    }
    const leg = player.leg;
    if (leg) {
      player.d += (leg.warp ? 210 : 115) * dt;
      if (player.d >= leg.total) {
        const n = NODE[leg.to];
        Object.assign(player, { at: leg.to, x: n.x, y: n.y, lift: 0, d: 0, leg: player.queue.shift() || null });
        if (player.leg) (player.leg.warp ? sfx.warp : sfx.step)();
        else arrive();
      } else if (leg.warp) {
        const q = player.d / leg.total, e = q * q * (3 - 2 * q), [a, b] = leg.pts;
        player.x = a[0] + (b[0] - a[0]) * e;
        player.y = a[1] + (b[1] - a[1]) * e;
        player.lift = Math.sin(Math.PI * e) * 70;
        every('trail', 0.04, dt, () => emit({ kind: 'tw', x: player.x + rand(-6, 6), y: player.y - player.lift - rand(4, 20), life: 0.5, size: rand(1.5, 3), rgb: '255,246,160' }));
      } else {
        [player.x, player.y] = pointOn(leg, player.d);
      }
      if (cam.follow && cam.zoom > 1.02 && !drag && !zooming) {
        const s = scale(), f = Math.min(1, dt * 4);
        cam.tx += (cam.sw / 2 - player.x * s - cam.tx) * f;
        cam.ty += (cam.sh / 2 - (player.y - player.lift) * s - cam.ty) * f;
        clampCam();
      }
    } else if (tour && tour.wait > 0) {
      tour.wait -= dt;
      if (tour.wait <= 0) tourNext();
    } else if (!tour && !drag && !demoHold && !player.free && (idle -= dt) <= 0) wander();
    if (Math.abs(player.x - x0) > 0.01) player.face = Math.sign(player.x - x0);
    ambient(dt);
  }

  function drawSea() {
    ctx.fillStyle = '#cdeaf5';
    const u = 1.5;
    for (const w of waves) {
      ctx.globalAlpha = Math.sin(Math.PI * w.t / w.life) * 0.7;
      for (const [dx, dy] of [[0, 0], [15, 0], [30, 0], [8, 7], [23, 7]]) {
        const x = w.x + dx, y = w.y + dy;
        box(x + 2 * u, y, 5 * u, u);
        box(x + u, y + u, u, u);
        box(x + 7 * u, y + u, u, u);
        box(x, y + 2 * u, u, u);
        box(x + 8 * u, y + 2 * u, u, u);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawNodes(t) {
    ctx.lineWidth = 1.2;
    for (const p of PLACES) {
      if (!player.leg && player.at === p.id) continue;
      const [x, y] = p.ring || [p.x, p.y];
      const q = (t * 0.7 + p.index * 0.37) % 1;
      const hot = p.id === hoverId || p.id === player.target;
      ctx.globalAlpha = (1 - q) * (hot ? 1 : p.visited ? 0.4 : 0.85);
      ctx.strokeStyle = hot ? '#fff36a' : '#ffffff';
      ctx.beginPath();
      ctx.ellipse(x, y, 6 + q * 8, 4 + q * 5.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (player.leg && player.target) {
      const n = NODE[player.target];
      blit(SPR.arrow, n.x - SPR.arrow.width * 0.75, n.y - 17 - Math.abs(Math.sin(t * 6)) * 4, 1.5);
    }
  }

  function drawParts() {
    for (const p of parts) {
      if (p.t < 0) continue;
      const q = p.t / p.life;
      ctx.globalAlpha = p.a * (p.kind === 'tw' ? 1 : 1 - q);
      ctx.fillStyle = `rgb(${p.rgb})`;
      if (p.kind === 'puff') blob(p.x, p.y, p.size + p.grow * q);
      else if (p.kind === 'tw') star4(p.x, p.y, Math.sin(Math.PI * q) * p.size);
      else if (p.kind === 'note') blit(SPR.note, p.x + Math.sin(p.t * 5) * 3, p.y, 1.5);
      else if (p.kind === 'flame') {
        ctx.fillStyle = q < 0.4 ? '#fff6a0' : q < 0.7 ? '#ffa020' : '#e04010';
        box(p.x - p.size / 2, p.y, p.size, p.size);
      } else box(p.x, p.y, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawBirds(t) {
    for (const b of birds) {
      blit(Math.floor(t * 5 + b.ph) % 2 ? SPR.birdA : SPR.birdB, b.x, b.y + Math.sin(t * 1.2 + b.ph) * 7, 1.5);
    }
  }

  function drawPlayer(t) {
    const moving = !!(player.leg || player.free), warp = !!player.leg && player.leg.warp;
    const spr = SPR[(moving && !warp ? (Math.floor(t * 9) % 2 ? 'walkA' : 'walkB') : 'idle') + (player.face < 0 ? 'L' : '')];
    const u = 1.5, w = spr.width * u, h = spr.height * u;
    const bob = moving ? 0 : (Math.floor(t * 2.5) % 2) * 0.5;
    ctx.globalAlpha = warp ? 0.18 : 0.32;
    ctx.fillStyle = '#0a1028';
    box(player.x - 11, player.y + 0.5, 22, 2.5);
    box(player.x - 8, player.y - 0.5, 16, 4.5);
    ctx.globalAlpha = 1;
    blit(spr, player.x - w / 2, player.y + 2.5 - h - player.lift + bob, u);
  }

  function drawClouds() {
    for (const c of clouds) {
      ctx.globalAlpha = 0.14;
      blit(SPR.cloudShadow, c.x + 12, c.y + 30, c.u);
      ctx.globalAlpha = 0.82;
      blit(SPR.cloud, c.x, c.y, c.u);
    }
    ctx.globalAlpha = 1;
  }

  function drawDebug() {
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#ff00ff';
    for (const id in ADJ) {
      for (const leg of ADJ[id]) {
        ctx.beginPath();
        leg.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.stroke();
      }
    }
    ctx.strokeStyle = '#00ffff';
    for (const p of PLACES) ctx.strokeRect(...p.box);
  }

  function draw(t) {
    const s = scale(), ox = Math.round((cam.tx + cam.jx) * cam.dpr), oy = Math.round((cam.ty + cam.jy) * cam.dpr);
    const tf = `translate(${ox / cam.dpr}px, ${oy / cam.dpr}px) scale(${s})`;
    if (tf !== worldTf) {
      world.style.transform = worldTf = tf;
      world.style.setProperty('--s', s);
    }
    fxK = s * cam.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = MAP.palette[MAP.sea[0]];
    ctx.fillRect(0, 0, fx.width, fx.height);
    ctx.setTransform(fxK, 0, 0, fxK, ox, oy);
    ctx.imageSmoothingEnabled = fxK * MAP.px < MAP_RES;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(mapHi, MAP.ox, MAP.oy, MAP.w * MAP.px, MAP.h * MAP.py);
    ctx.imageSmoothingEnabled = false;
    drawSea();
    drawNodes(t);
    if (window.USA_DEMO && window.USA_DEMO.draw) window.USA_DEMO.draw(ctx, t);
    drawParts();
    drawBirds(t);
    drawPlayer(t);
    if (cloudsOn && !DEBUG) drawClouds();
    if (DEBUG) drawDebug();
  }

  function hideTip() {
    tip.hidden = true;
    hoverId = null;
  }

  function showTip(el, item) {
    hoverId = item.id;
    tip.textContent = item.place;
    tip.hidden = false;
    const r = el.getBoundingClientRect(), s = stage.getBoundingClientRect();
    const left = r.left - s.left + r.width / 2 - tip.offsetWidth / 2;
    const top = r.top - s.top - tip.offsetHeight - 8;
    tip.style.left = `${Math.max(6, Math.min(s.width - tip.offsetWidth - 6, left))}px`;
    tip.style.top = `${top < 6 ? r.bottom - s.top + 8 : top}px`;
  }

  function addButton(cls, [x, y, w, h], item, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
    b.setAttribute('aria-label', `${item.name}, ${item.place}`);
    b.addEventListener('click', () => {
      if (justDragged) return;
      stopTour();
      onClick();
    });
    b.addEventListener('pointerenter', () => showTip(b, item));
    b.addEventListener('pointerleave', hideTip);
    b.addEventListener('focus', () => { if (b.matches(':focus-visible')) showTip(b, item); });
    b.addEventListener('blur', hideTip);
    layer.appendChild(b);
  }

  for (const p of PLACES) addButton('node', [p.x - 11, p.y - 9, 22, 18], p, () => goTo(p.id));

  const KEYS = { ArrowUp: 'up', z: 'up', w: 'up', ArrowDown: 'down', s: 'down', ArrowLeft: 'left', q: 'left', a: 'left', ArrowRight: 'right', d: 'right' };
  const VEC = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

  function neighbor(dir) {
    const legs = ADJ[player.at];
    const forced = legs.find((l) => l.key === dir);
    if (forced) return forced;
    const [dx, dy] = VEC[dir];
    let best = null, top = 0.3;
    for (const l of legs) {
      if (l.key) continue;
      const dot = l.dir[0] * dx + l.dir[1] * dy;
      if (dot > top) { best = l; top = dot; }
    }
    return best;
  }

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const dir = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (dir) {
      e.preventDefault();
      if (player.leg || demoHold) return;
      stopTour();
      const leg = neighbor(dir);
      if (leg) travel([leg], leg.to);
      else sfx.deny();
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (e.target instanceof HTMLButtonElement) return;
      e.preventDefault();
      if (!player.leg) goTo(player.at);
    } else if (e.key === 'Escape') closeCard();
  });

  stage.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    cam.goal = cam.zoom;
    cam.fly = null;
    drag = { x: e.clientX, y: e.clientY, tx: cam.tx, ty: cam.ty, moved: false };
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    drag.moved = true;
    cam.follow = false;
    stage.classList.add('dragging');
    cam.tx = drag.tx + dx;
    cam.ty = drag.ty + dy;
    clampCam();
  });
  window.addEventListener('pointerup', () => {
    if (drag && drag.moved) {
      justDragged = true;
      setTimeout(() => { justDragged = false; }, 0);
    }
    drag = null;
    stage.classList.remove('dragging');
  });
  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = stage.getBoundingClientRect();
    const dy = e.deltaY * (e.deltaMode === 1 ? 33 : 1);
    zoomAt(Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
  card.addEventListener('pointerdown', (e) => e.stopPropagation());

  $('card-close').addEventListener('click', closeCard);
  $('btn-zoom-in').addEventListener('click', () => zoomAt(1.5, cam.sw / 2, cam.sh / 2));
  $('btn-zoom-out').addEventListener('click', () => zoomAt(1 / 1.5, cam.sw / 2, cam.sh / 2));
  $('btn-reset').addEventListener('click', () => zoomAt(1 / MAX_ZOOM, cam.sw / 2, cam.sh / 2));
  btnClouds.addEventListener('click', () => {
    cloudsOn = !cloudsOn;
    btnClouds.setAttribute('aria-pressed', String(cloudsOn));
  });
  btnSound.addEventListener('click', () => {
    audio.on = !audio.on;
    btnSound.setAttribute('aria-pressed', String(audio.on));
    sfx.arrive();
  });
  btnTour.addEventListener('click', () => {
    if (tour) return stopTour();
    tour = { i: -1, wait: 0.01 };
    btnTour.textContent = 'Stop';
    btnTour.setAttribute('aria-pressed', 'true');
  });

  NODE[player.at].visited = true;
  layout();
  new ResizeObserver(layout).observe(stage);
  updateHud();
  if (!DEBUG) openCard(WELCOME);

  function freeMove(x, y) {
    Object.assign(player, { leg: null, queue: [], target: null, lift: 0 });
    player.free = { x0: player.x, y0: player.y, x1: x, y1: y, t: 0, dur: Math.max(0.3, Math.hypot(x - player.x, y - player.y) / 140) };
  }

  window.USA_DEMO = {
    layer, sprite, blit, box,
    flyBox(x, y, w, h, dur = 1.8) {
      const s = scale(), z = Math.min(MAX_ZOOM, Math.max(1, Math.min(cam.sw / w, cam.sh / h) / cam.fit));
      cam.fly = { x0: (cam.sw / 2 - cam.tx) / s, y0: (cam.sh / 2 - cam.ty) / s, z0: cam.zoom, x1: x, y1: y, z1: z, t: 0, dur };
    },
    catTo(x, y) {
      demoHold = true;
      freeMove(x, y);
    },
    release() {
      if (!demoHold) return;
      demoHold = false;
      freeMove(NODE[player.at].x, NODE[player.at].y);
    },
  };

  let last = performance.now();
  requestAnimationFrame(function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    update(dt);
    draw(now / 1000);
    requestAnimationFrame(frame);
  });
})();
