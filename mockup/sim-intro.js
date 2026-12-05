/* sim-intro.js : ~28-second "how to play" cinematic, shared by the big screen (sim-carte.html) and the phone (sim-mobile.html).
   One rule, shown with one picture: every city has a power gauge (the SAME vertical gauge as on the map); past the red line = blackout;
   a battery pushes the line +8 %. Arcade chiptune music and sound effects are synthesised with WebAudio (no audio files).
   Needs a user gesture before play() for the sound.
   API: SimIntro.play({sound, onEnd}) · SimIntro.close() · SimIntro.isOpen · SimIntro.notice(html) · SimIntro.sfx(name) · SimIntro.unlock() */
(function () {
  const CSS = `
#si{position:fixed;inset:0;z-index:100;background:radial-gradient(circle at 50% 35%,#2b2140,#120d1d 70%);color:#fff;font-family:"Fredoka",system-ui,sans-serif;overflow:hidden;user-select:none;-webkit-user-select:none;touch-action:manipulation}
#si .sc{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2.6vmin;padding:7vmin 5vmin;text-align:center;animation:siIn .45s cubic-bezier(.2,1.4,.4,1) .22s both}
#si .sc.out{animation:siOut .22s ease-in forwards;pointer-events:none}
#si h1{margin:0;font:700 clamp(34px,10vmin,130px)/1 "Fredoka",sans-serif;letter-spacing:.02em;color:#fff;-webkit-text-stroke:.35vmin #5b4330;paint-order:stroke fill;text-shadow:0 1.2vmin 0 #fa500f}
#si h2{margin:0;font:700 clamp(22px,5.4vmin,70px)/1.12 "Fredoka",sans-serif;max-width:24ch}
#si p{margin:0;font:600 clamp(16px,3.3vmin,40px)/1.25 "Fredoka",sans-serif;color:#ffe9c2;max-width:30ch}
#si .em{font-size:clamp(56px,16vmin,200px);line-height:1;animation:siPop .6s cubic-bezier(.2,1.6,.4,1) .25s both}
#si .cO{color:#ffaf01}#si .cR{color:#ff5a3c}#si .cG{color:#5fd27a}
/* the gauge: identical look to the map (white tube, fill, red MAX line) */
#si .stage{display:flex;align-items:flex-end;justify-content:center;gap:5vmin;min-height:36vmin}
#si .vc{display:flex;flex-direction:column;align-items:center;gap:1.2vmin;position:relative}
#si .vc .row{display:flex;align-items:flex-end;gap:1.6vmin}
#si .vc .ic{font-size:clamp(40px,11vmin,130px);line-height:1;transition:filter .3s,transform .3s}
#si .vc.dark .ic{filter:grayscale(1) brightness(.3);transform:scale(.92)}
#si .vc .nm{font:700 clamp(14px,3vmin,34px) "Fredoka";background:#fffaf0;color:#5b4330;border-radius:999px;padding:.4vmin 2vmin}
#si .vg{position:relative;width:clamp(26px,7vmin,80px);height:clamp(110px,30vmin,340px)}
#si .vg .tube{position:absolute;inset:0;border-radius:999px;background:#fffaf0;border:.7vmin solid #fff;box-shadow:0 0 0 .5vmin #5b4330,0 1vmin 0 .5vmin rgba(0,0,0,.35);overflow:hidden}
#si .vg .tube i{position:absolute;left:0;right:0;bottom:0;height:0;background:linear-gradient(0deg,#3fae5a,#ffaf01 75%,#fa500f);transition:height 1.5s cubic-bezier(.3,.9,.3,1)}
#si .vg .tube i.over{background:linear-gradient(0deg,#ffaf01,#fa500f 55%,#e2402b)}
#si .vg .tube u{position:absolute;left:0;right:0;background:repeating-linear-gradient(45deg,rgba(90,160,232,.45) 0 6px,transparent 6px 12px)}
#si .vg s{position:absolute;left:-1.6vmin;right:-1.6vmin;height:.9vmin;min-height:4px;margin-bottom:-.45vmin;background:#ff2a1a;border-radius:4px;box-shadow:0 0 1.6vmin #ff2a1a;transition:bottom .8s cubic-bezier(.2,1.6,.4,1),background .3s}
#si .vg s.up{background:#5fd27a;box-shadow:0 0 1.6vmin #5fd27a}
#si .vg s em{position:absolute;left:100%;top:50%;transform:translate(1vmin,-50%);font:700 clamp(11px,2.3vmin,26px) "Fredoka";font-style:normal;color:#ff8b78;white-space:nowrap}
#si .vg s.up em{color:#5fd27a}
#si .call{position:absolute;right:100%;top:30%;margin-right:2vmin;white-space:nowrap;font:700 clamp(13px,3vmin,34px) "Fredoka";background:#fa500f;color:#fff;border-radius:999px;padding:.8vmin 2.2vmin;animation:siPop .5s cubic-bezier(.2,1.6,.4,1) .9s both}
#si .call:after{content:'';position:absolute;left:100%;top:50%;transform:translateY(-50%);border:1.4vmin solid transparent;border-left-color:#fa500f}
#si .bslot{position:absolute;left:50%;top:-1vmin;transform:translate(-50%,-100%);font-size:clamp(24px,6vmin,70px);line-height:1}
#si .tagx{font:700 clamp(12px,2.6vmin,30px) "Fredoka";padding:.6vmin 2vmin;border-radius:999px;background:#fff;color:#5b4330;white-space:nowrap}
#si .tagx.r{background:#e2402b;color:#fff}#si .tagx.q{background:#ffaf01;color:#fff}#si .tagx.g{background:#3fae5a;color:#fff}
#si .bat{position:fixed;font-size:clamp(30px,8vmin,96px);transition:all .7s cubic-bezier(.3,1.3,.5,1);z-index:3;pointer-events:none}
#si .stamp{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) rotate(-8deg);font:700 clamp(28px,7.5vmin,96px) "Fredoka";white-space:nowrap;padding:1vmin 3vmin;border-radius:2vmin;border:.8vmin solid;background:rgba(18,13,29,.82);z-index:4;animation:siStamp .45s cubic-bezier(.2,1.6,.4,1) both}
#si .stamp.r{color:#ff5a3c;border-color:#ff5a3c}#si .stamp.g{color:#5fd27a;border-color:#5fd27a}
#si .bats{font-size:clamp(40px,10vmin,130px);letter-spacing:2vmin;min-height:1.1em}
#si .bats span{display:inline-block;animation:siPop .5s cubic-bezier(.2,1.6,.4,1) both}
#si .phone{display:flex;gap:2vmin;align-items:center;justify-content:center;flex-wrap:wrap}
#si .tap{display:inline-flex;flex-direction:column;align-items:center;gap:.6vmin;background:#fffaf0;color:#5b4330;border-radius:2.4vmin;padding:1.4vmin 2.4vmin;font:700 clamp(13px,2.8vmin,30px) "Fredoka";box-shadow:0 .8vmin 0 rgba(0,0,0,.35);animation:siPop .45s cubic-bezier(.2,1.6,.4,1) both}
#si .tap b{font-size:clamp(18px,4vmin,44px)}
#si .bar{position:absolute;left:0;right:0;bottom:0;height:1vmin;min-height:5px;background:rgba(255,255,255,.12)}
#si .bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#ffe295,#ffaf01,#ff8204,#fa500f,#e61300)}
#si .skip{position:absolute;right:3vmin;top:3vmin;z-index:6;border:0;border-radius:999px;background:rgba(255,255,255,.14);color:#fff;font:700 clamp(14px,2.6vmin,24px) "Fredoka";padding:1.4vmin 3vmin;cursor:pointer}
#si .note{position:absolute;left:50%;bottom:5vmin;max-width:92vw;text-align:center;transform:translateX(-50%);z-index:6;background:#3fae5a;color:#fff;border-radius:999px;padding:1.4vmin 3.4vmin;font:700 clamp(14px,2.8vmin,26px) "Fredoka";animation:siPop .5s cubic-bezier(.2,1.6,.4,1) both;cursor:pointer}
#si .shake{animation:siShake .5s!important}
#si .flash{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none;animation:siFlash .45s ease-out;z-index:5}
@keyframes siIn{from{opacity:0;transform:scale(.86) translateY(3vmin)}to{opacity:1;transform:none}}
@keyframes siOut{to{opacity:0;transform:scale(1.06)}}
@keyframes siPop{0%{opacity:0;transform:scale(.2) rotate(-12deg)}100%{opacity:1;transform:none}}
@keyframes siStamp{0%{opacity:0;transform:translate(-50%,-50%) scale(2.4) rotate(-8deg)}100%{opacity:1;transform:translate(-50%,-50%) rotate(-8deg)}}
@keyframes siShake{0%,100%{transform:none}20%{transform:translate(-2vmin,1vmin)}40%{transform:translate(2vmin,-1vmin)}60%{transform:translate(-1.4vmin,.6vmin)}80%{transform:translate(1vmin,0)}}
@keyframes siFlash{0%{opacity:.85}100%{opacity:0}}`;

  /* ---------- sound: tiny WebAudio synth ---------- */
  let ac = null, master = null, timers = [], musicNodes = [];
  function audio() {
    if (ac) return ac;
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = .5; master.connect(ac.destination); } catch (e) { ac = null; }
    return ac;
  }
  function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function osc(type, f, t, dur, peak, f2, dest) {
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    env(g, t, .005, peak, dur); o.connect(g); g.connect(dest || master); o.start(t); o.stop(t + dur + .05); musicNodes.push(o);
  }
  let noiseBuf = null;
  function noise(t, dur, peak, fFrom, fTo, type, dest) {
    if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; f.type = type || 'lowpass';
    f.frequency.setValueAtTime(fFrom, t); f.frequency.exponentialRampToValueAtTime(fTo, t + dur); env(g, t, .004, peak, dur);
    s.connect(f); f.connect(g); g.connect(dest || master); s.start(t); s.stop(t + dur + .05); musicNodes.push(s);
  }
  const mf = n => 440 * Math.pow(2, (n - 69) / 12);
  const SFX = {
    boom: t => { osc('sine', 130, t, .8, .8, 30); noise(t, .6, .5, 2400, 80); },
    whoosh: t => noise(t, .5, .3, 400, 6000, 'bandpass'),
    rise: t => { [0, 4, 7, 12].forEach((s, i) => osc('square', mf(72 + s), t + i * .07, .1, .12)); },        // arcade power-up
    pop: t => { osc('square', 660, t, .07, .18, 1320); },
    coin: t => { osc('square', mf(83), t, .07, .16); osc('square', mf(88), t + .07, .3, .16); },              // battery placed
    ding: t => { [72, 76, 79, 84].forEach((n, i) => osc('square', mf(n), t + i * .08, .14, .14)); },          // saved jingle
    zap: t => { osc('square', 880, t, .45, .2, 55); noise(t, .35, .3, 6000, 300, 'highpass'); },
    lose: t => { [67, 66, 65, 64].forEach((n, i) => osc('square', mf(n), t + i * .14, .16, .14)); },        // blackout "wah-wah"
    hit: t => { osc('sine', 90, t, .4, .8, 40); noise(t, .15, .3, 5000, 1000, 'highpass'); },
  };
  function sfx(name, at) { if (!ac || !SFX[name]) return; SFX[name](ac.currentTime + (at || 0)); }

  /* arcade chiptune: 150 bpm, C–G–Am–F, square lead + square arpeggio + triangle bass + noise drums */
  const BPM = 150, E8 = 60 / BPM / 2;
  const PROG = [[48, [60, 64, 67]], [43, [59, 62, 67]], [45, [60, 64, 69]], [41, [60, 65, 69]]];
  const LEAD = [ // [midi, eighths] for 4 bars (one progression); 0 = rest
    [[76, 2], [79, 2], [84, 2], [83, 1], [81, 1]], [[79, 3], [74, 1], [79, 2], [83, 2]],
    [[81, 2], [84, 2], [88, 2], [86, 1], [84, 1]], [[84, 2], [81, 2], [77, 1], [79, 1], [81, 2]]];
  const LEAD2 = [
    [[84, 1], [83, 1], [84, 1], [88, 1], [91, 2], [88, 2]], [[86, 2], [83, 2], [79, 2], [83, 2]],
    [[84, 1], [86, 1], [88, 2], [86, 1], [84, 1], [81, 2]], [[77, 2], [81, 2], [84, 2], [0, 2]]];
  function musicBar(b, tb, bus, lead) {
    const [bass, ch] = PROG[b % 4], intro = b < 2;
    for (let k = 0; k < 8; k++) {
      const tk = tb + k * E8;
      osc('triangle', mf(k % 2 ? bass + 12 : bass), tk, E8 * .9, .32, null, bus);                         // bouncing bass
      if (!intro) osc('square', mf(ch[k % 3] + 12), tk, E8 * .5, .035, null, bus);                         // arpeggio
      if (k % 4 === 0) osc('sine', 160, tk, .18, .7, 45, bus);                                                // kick
      if (k % 4 === 2) noise(tk, .12, .28, 7000, 1800, 'highpass', bus);                                      // snare
      noise(tk + E8 / 2, .03, intro ? .06 : .1, 9000, 8000, 'highpass', bus);                                 // hi-hat
    }
    if (intro) return;
    let t = tb; for (const [n, l] of (lead || LEAD)[b % 4]) { if (n) { osc('square', mf(n), t, l * E8 * .92, .07, null, bus); osc('square', mf(n) * 1.006, t, l * E8 * .92, .03, null, bus); } t += l * E8; }
  }
  function music(total) {
    if (!ac) return; const t0 = ac.currentTime + .05, bus = ac.createGain(); bus.gain.value = .55; bus.connect(master); musicNodes.push({ stop() { try { bus.disconnect(); } catch (e) {} } });
    const bars = Math.ceil(total / (8 * E8)) + 1;
    for (let b = 0; b < bars; b++) musicBar(b, t0 + b * 8 * E8, bus, b >= 6 && b < 10 ? LEAD2 : LEAD);
    // final chord + fanfare at the very end
    const te = t0 + total - .9; [72, 76, 79, 84].forEach((n, i) => osc('square', mf(n), te + i * .09, .6, .06, null, bus));
  }

  /* ---------- scenes ---------- */
  const G0 = .7, G1 = 1.2;                                   // gauge scale (same as the map): 70 % → 120 % of the max, red line at 100 %
  const Y = v => (Math.max(0, Math.min(1, (v - G0) / (G1 - G0))) * 100).toFixed(1) + '%';
  const vc = (id, icon, name, tag, call) => `<div class="vc" id="${id}"><div class="row"><span class="ic">${icon}</span>
    <div class="vg">${call ? `<span class="call">${call}</span>` : ''}<div class="tube"><u></u><i></i></div><s style="bottom:${Y(1)}"><em>MAX</em></s><span class="bslot"></span></div></div>
    <span class="nm">${name}</span>${tag || ''}</div>`;
  const SCENES = [
    { d: 2.6, html: `<div class="em">⚡🔋</div><h1>HOLD THE<br>TEXAS GRID</h1>`, fx: s => { sfx('boom', .2); later(flash, 200); } },
    { d: 3.2, html: `<div class="em">🌡️🔥</div><h2>Tomorrow, a <span class="cO">heat wave</span> hits Texas.</h2><p>Everyone turns the A/C on.</p>`, fx: () => sfx('whoosh', .2) },
    { d: 4.8, html: `<div class="stage">${vc('c1', '🏙️', 'Houston', '', 'POWER GAUGE')}</div><h2>Next to every city: a <span class="cO">power gauge</span>.</h2><p>🤖 Mistral AI predicts how full it gets tomorrow.</p>`,
      fx: s => { later(() => { gauge(s, '#c1', .9, false, .97); sfx('rise'); }, 700); } },
    { d: 3.8, html: `<div class="stage">${vc('c1', '🏙️', 'Houston')}</div><h2>Past the <span class="cR">red line</span> = the city goes dark.</h2>`,
      fx: s => { gauge(s, '#c1', .9, true); later(() => gauge(s, '#c1', 1.06), 450);
        later(() => { s.querySelector('#c1').classList.add('dark'); stamp(s, '💥 BLACKOUT', 'r'); sfx('zap'); sfx('lose', .25); shake(s); }, 1750); } },
    { d: 4.8, html: `<div class="bats" id="bs"><span style="animation-delay:.3s">🔋</span><span style="animation-delay:.42s">🔋</span><span style="animation-delay:.54s">🔋</span></div><div class="stage">${vc('c1', '🏙️', 'Houston')}</div><h2>You get <span class="cG">3 batteries</span>: each pushes the red line up <span class="cG">+8 %</span>.</h2>`,
      fx: s => { gauge(s, '#c1', 1.06, true); s.querySelector('#c1').classList.add('dark'); sfx('pop', .3); sfx('pop', .42); sfx('pop', .54);
        later(() => { const b = s.querySelector('#bs span'); fly(s, b, '#c1 .bslot'); if (b) b.style.visibility = 'hidden'; sfx('whoosh'); }, 1500);
        later(() => { batOn(s, '#c1'); s.querySelector('#c1').classList.remove('dark'); sfx('coin'); }, 2250);
        later(() => { stamp(s, '✅ SAVED!', 'g'); sfx('ding'); }, 2800); } },
    { d: 5.6, html: `<div class="stage">${vc('a', '🏙️', 'Dallas', '<span class="tagx r">🔥 OVER</span>')}${vc('b', '🏘️', 'Austin', '<span class="tagx q">🤔 MAYBE</span>')}${vc('c', '🏡', 'Tyler', '<span class="tagx g">😎 SAFE</span>')}</div>
      <h2>Put them where the gauge is <span class="cO">closest to the line</span>.</h2><p>🔥 first, then 🤔. 😎 doesn't need one.</p>`,
      fx: s => { later(() => { gauge(s, '#a', 1.03, false, 1.1); gauge(s, '#b', .95, false, 1.05); gauge(s, '#c', .78, false, .84); sfx('rise'); }, 300);
        later(() => { batOn(s, '#a'); sfx('coin'); }, 2300); later(() => { batOn(s, '#b'); sfx('coin'); }, 3100); } },
    { d: 4.6, html: `<div class="phone"><span class="tap" style="animation-delay:.3s">📱<b>Scan the QR</b></span><span class="tap" style="animation-delay:.7s">👆<b>Tap 3 cities</b></span><span class="tap" style="animation-delay:1.1s">🏆<b>Top 3 win 🔋</b></span></div>
      <h2>Everyone votes on their phone.</h2><p>The <span class="cO">3 most-tapped cities</span> get the room's batteries.</p>`,
      fx: () => { sfx('coin', .3); sfx('coin', .7); sfx('ding', 1.1); } },
    { d: 3.8, html: `<div class="em">⏱️💥</div><h2>Then the <span class="cR">real day</span> hits.<br>Save more cities than the AI!</h2>`, fx: s => { sfx('boom', .2); later(flash, 200); } },
  ];
  const TOTAL = SCENES.reduce((a, s) => a + s.d, 0);

  let root = null, onEnd = null, idx = -1;
  function later(f, ms) { timers.push(setTimeout(() => { try { f(); } catch (e) {} }, ms)); }
  function flash() { if (!root) return; const f = document.createElement('div'); f.className = 'flash'; root.appendChild(f); setTimeout(() => f.remove(), 500); }
  function shake(s) { const t = s.querySelector('.stage') || s; t.classList.remove('shake'); void t.offsetWidth; t.classList.add('shake'); }
  function stamp(s, txt, c) { const st = s.querySelector('.stage'); if (!st) return; const e = document.createElement('div'); e.className = 'stamp ' + c; e.textContent = txt; st.style.position = 'relative'; st.appendChild(e); }
  function gauge(s, sel, v, instant, hi) {
    const g = s.querySelector(sel + ' .tube i'); if (!g) return;
    if (instant) { g.style.transition = 'none'; void g.offsetWidth; }
    g.style.height = Y(v); g.classList.toggle('over', v > 1);
    if (instant) { void g.offsetWidth; g.style.transition = ''; }
    const u = s.querySelector(sel + ' .tube u'); if (u && hi) { u.style.bottom = Y(v); u.style.height = `calc(${Y(hi)} - ${Y(v)})`; }
  }
  function batOn(s, sel) { const l = s.querySelector(sel + ' .vg s'), t = s.querySelector(sel + ' .bslot'); if (t) t.textContent = '🔋';
    if (l) { l.style.bottom = Y(1.08); l.classList.add('up'); l.querySelector('em').textContent = 'MAX +8 %'; } }
  function fly(s, a, toSel) {
    const b = s.querySelector(toSel); if (!a || !b) return;
    const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(), e = document.createElement('div'); e.className = 'bat'; e.textContent = '🔋';
    e.style.left = ra.left + 'px'; e.style.top = ra.top + 'px'; root.appendChild(e);
    requestAnimationFrame(() => requestAnimationFrame(() => { e.style.left = (rb.left - ra.width / 2) + 'px'; e.style.top = (rb.top - ra.height) + 'px'; e.style.transform = 'scale(.75) rotate(-15deg)'; }));
    setTimeout(() => e.remove(), 760);
  }
  function show(i) {
    if (!root) return;
    root.querySelectorAll('.sc').forEach(old => { old.classList.add('out'); setTimeout(() => old.remove(), 230); });   // old scene is gone before the new one fades in (.22 s delay)
    root.querySelectorAll('.bat').forEach(b => b.remove());
    if (i >= SCENES.length) return finish();
    idx = i; const s = document.createElement('div'); s.className = 'sc'; s.innerHTML = SCENES[i].html; root.appendChild(s);
    try { SCENES[i].fx(s); } catch (e) {}
    timers.push(setTimeout(() => show(i + 1), SCENES[i].d * 1000));
  }
  function finish() { const f = onEnd; close(); if (f) f(); }
  function close() {
    timers.forEach(clearTimeout); timers = [];
    musicNodes.forEach(n => { try { n.stop(); } catch (e) {} }); musicNodes = [];
    if (root) { root.remove(); root = null; } idx = -1;
  }
  function play(opt) {
    opt = opt || {}; close(); onEnd = opt.onEnd || null;
    if (!document.getElementById('si-css')) { const st = document.createElement('style'); st.id = 'si-css'; st.textContent = CSS; document.head.appendChild(st); }
    root = document.createElement('div'); root.id = 'si';
    root.innerHTML = `${opt.noSkip ? '' : '<button class="skip">Skip ⏭</button>'}<div class="bar"><i></i></div>`;
    const sk = root.querySelector('.skip'); if (sk) sk.onclick = e => { e.stopPropagation(); finish(); };
    document.body.appendChild(root);
    const bar = root.querySelector('.bar i'); bar.style.transition = `width ${TOTAL}s linear`; requestAnimationFrame(() => requestAnimationFrame(() => bar.style.width = '100%'));
    if (opt.sound !== false && audio()) { try { ac.resume(); } catch (e) {} music(TOTAL); }
    show(0);
  }
  function notice(html, onClick) {
    if (!root || root.querySelector('.note')) return; const n = document.createElement('div'); n.className = 'note'; n.innerHTML = html;
    n.onclick = e => { e.stopPropagation(); if (onClick) onClick(); else finish(); }; root.appendChild(n); sfx('ding');
  }
  const unlock = () => { if (audio()) try { ac.resume(); } catch (e) {} };
  window.SimIntro = { play, close, notice, unlock, sfx: (n, at) => { audio(); if (ac) { try { ac.resume(); } catch (e) {} sfx(n, at); } }, get isOpen() { return !!root; }, duration: TOTAL };
})();
