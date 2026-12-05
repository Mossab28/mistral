/* Simulateur de forecast du réseau Texas — noyau commun (écran 3D + téléphone).
   DONNÉES SYNTHÉTIQUES calibrées façon ERCOT (GW) : à remplacer par la table ClickHouse ahead.series
   via SimCore.loadSeries(). Cible : charge nette = charge − éolien − solaire, par zone, horizon 1..6 h. */
(function (root) {
  const ZONES = [
    { id: 'NORTH', name: 'Nord', c: 1, r: 0, base: 5.2, wind: 0.6, solar: 0.4 },
    { id: 'NCENT', name: 'Nord-centre', c: 2, r: 0, base: 15.5, wind: 0.5, solar: 0.8 },
    { id: 'EAST', name: 'Est', c: 3, r: 0, base: 3.4, wind: 0.2, solar: 0.3 },
    { id: 'FWEST', name: 'Far West', c: 0, r: 1, base: 4.6, wind: 4.2, solar: 3.2 },
    { id: 'WEST', name: 'Ouest', c: 1, r: 1, base: 6.0, wind: 6.8, solar: 1.6 },
    { id: 'SCENT', name: 'Sud-centre', c: 2, r: 1, base: 12.0, wind: 0.9, solar: 2.2 },
    { id: 'COAST', name: 'Côte', c: 3, r: 1, base: 14.0, wind: 3.4, solar: 0.7 },
    { id: 'SOUTH', name: 'Sud', c: 2, r: 2, base: 6.8, wind: 2.4, solar: 1.4 },
  ];
  const HIST_DAYS = 7, T0 = 12;         // jour de test = jour 7, "maintenant" = 12 h
  const H = (HIST_DAYS + 1) * 24;
  const METHODS = [
    { id: 'naive', name: 'Persistance', note: 'la dernière valeur, tout droit' },
    { id: 'season', name: 'Saisonnier 7 j', note: 'moyenne de la même heure, 7 jours' },
    { id: 'decomp', name: 'Décomposé', note: 'charge (météo) + vent + soleil séparés' },
    { id: 'crowd', name: 'Décomposé + salle', note: 'le modèle corrigé par le vote du public' },
  ];
  const SCENARIOS = {
    heat:  { name: 'Canicule', head: 'Alerte : +7 °C dès 11 h, la clim démarre partout dans l’Ouest et le Sud.', tip: 'La charge monte plus que d’habitude.' },
    wind:  { name: 'Le vent tombe', head: 'Front froid : le vent s’effondre à partir de 16 h dans l’Ouest.', tip: 'L’éolien disparaît, la charge nette grimpe.' },
    storm: { name: 'Orage', head: 'Orage sur la côte et le Sud : le solaire chute de 13 h à 17 h.', tip: 'Le solaire s’éteint au pire moment.' },
  };
  // zones touchées par chaque alerte (affichées en « ! » sur l'écran et en tête sur le téléphone)
  const IMPACT = { heat: ['FWEST','WEST','SCENT','SOUTH'], wind: ['FWEST','WEST','NORTH'], storm: ['COAST','SOUTH','SCENT','EAST'] };
  function rng(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const gauss = r => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(2 * Math.PI * r());

  function generate(scenario, seed) {
    const r = rng(seed || 7), out = { zones: {}, temp: [], tempFc: [], scenario };
    const dayOff = []; for (let d = 0; d <= HIST_DAYS; d++) dayOff.push(gauss(r) * 2.2);
    for (let h = 0; h < H; h++) {
      const d = Math.floor(h / 24), hh = h % 24;
      let t = 27 + dayOff[d] + 6.5 * Math.sin((hh - 9) / 24 * 2 * Math.PI);
      if (d === HIST_DAYS && scenario === 'heat' && hh >= 11) t += 7 * clamp((hh - 11) / 3, 0, 1);
      out.temp.push(t); out.tempFc.push(t + gauss(r) * 0.8);
    }
    ZONES.forEach(z => {
      const load = [], wind = [], solar = [], net = []; let w = 0.45 + gauss(r) * 0.1, cloud = 0.9;
      for (let h = 0; h < H; h++) {
        const d = Math.floor(h / 24), hh = h % 24, last = d === HIST_DAYS;
        const diu = 0.86 + 0.14 * Math.sin((hh - 10) / 24 * 2 * Math.PI) + 0.05 * (hh >= 15 && hh <= 19 ? 1 : 0);
        let l = z.base * diu * (1 + 0.016 * (out.temp[h] - 27)) * (1 + gauss(r) * 0.012);
        w = clamp(w + gauss(r) * 0.045 + (0.5 + 0.18 * Math.cos((hh - 2) / 24 * 2 * Math.PI) - w) * 0.08, 0.03, 0.97);
        let wf = w;
        if (last && scenario === 'wind' && hh >= 16 && (z.id === 'WEST' || z.id === 'FWEST' || z.id === 'NORTH')) wf *= clamp(1 - (hh - 15) / 2, 0.1, 1);
        cloud = clamp(cloud + gauss(r) * 0.05 + (0.88 - cloud) * 0.15, 0.4, 1);
        let cl = cloud;
        if (last && scenario === 'storm' && hh >= 13 && hh <= 17 && (z.id === 'COAST' || z.id === 'SOUTH' || z.id === 'SCENT' || z.id === 'EAST')) cl *= 0.25;
        const sun = Math.max(0, Math.sin(Math.PI * (hh - 6.5) / 13));
        const wv = z.wind * wf, sv = z.solar * sun * cl;
        load.push(l); wind.push(wv); solar.push(sv); net.push(l - wv - sv);
      }
      out.zones[z.id] = { load, wind, solar, net };
    });
    return out;
  }

  /* prévisions k = 1..6 h à partir de "maintenant" = jour test, T0 h. Renvoie {method:{zone:[6 valeurs]}} */
  function forecast(data, t, zid, method) {
    const s = data.zones[zid], z = ZONES.find(q => q.id === zid), res = [];
    const hist = (arr, hh, days) => { let a = 0, n = 0; for (let d = 1; d <= days; d++) { const i = hh - 24 * d; if (i >= 0) { a += arr[i]; n++; } } return n ? a / n : arr[t]; };
    for (let k = 1; k <= 6; k++) {
      const h = t + k;
      if (method === 'naive') res.push(s.net[t]);
      else if (method === 'season') res.push(hist(s.net, h, 7));
      else {
        const seasT = hist(data.temp, h, 7);
        const l = hist(s.load, h, 7) * (1 + 0.016 * (data.tempFc[h] - seasT)) * (1 + 0.0 * k);
        const wS = hist(s.wind, h, 7), sS = hist(s.solar, h, 7), wNow = s.wind[t], wSnow = hist(s.wind, t, 7);
        const dec = Math.exp(-k / 3.5);
        const wv = clamp(wS + (wNow - wSnow) * dec, 0, z.wind);
        const sv = hist(s.solar, h, 3);
        res.push(l - wv - sv);
      }
    }
    return res;
  }
  const mae = (a, b) => a.reduce((s, x, i) => s + Math.abs(x - b[i]), 0) / a.length;
  function actual(data, t, zid) { const o = []; for (let k = 1; k <= 6; k++) o.push(data.zones[zid].net[t + k]); return o; }

  /* votes : { zid: meanAdjPct } ; ajustement en % du forecast décomposé, plafonné à ±15 */
  function crowdForecast(data, t, zid, votes) { const base = forecast(data, t, zid, 'decomp'), adj = clamp((votes && votes[zid]) || 0, -15, 15) / 100; return base.map(v => v * (1 + adj)); }

  function scoreAll(data, t, votes) {
    const per = {}, tot = {}; METHODS.forEach(m => { tot[m.id] = 0; });
    ZONES.forEach(z => {
      const act = actual(data, t, z.id); per[z.id] = {};
      METHODS.forEach(m => {
        const f = m.id === 'crowd' ? crowdForecast(data, t, z.id, votes) : forecast(data, t, z.id, m.id);
        per[z.id][m.id] = { f, e: mae(f, act) }; tot[m.id] += per[z.id][m.id].e;
      });
    });
    METHODS.forEach(m => { tot[m.id] /= ZONES.length; });
    return { per, tot };
  }

  // Branchement données réelles : séries {zone:{load,wind,solar}} horaires, 8 jours.
  function loadSeries(raw, temp) { const d = { zones: {}, temp, tempFc: temp.slice(), scenario: 'real' }; Object.keys(raw).forEach(k => { const s = raw[k]; d.zones[k] = { load: s.load, wind: s.wind, solar: s.solar, net: s.load.map((v, i) => v - s.wind[i] - s.solar[i]) }; }); return d; }

  root.SimCore = { ZONES, METHODS, SCENARIOS, IMPACT, T0, HIST_DAYS, H, generate, forecast, crowdForecast, actual, scoreAll, mae, loadSeries, testIndex: HIST_DAYS * 24 + T0 };
})(typeof window !== 'undefined' ? window : globalThis);
