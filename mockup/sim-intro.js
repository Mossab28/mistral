/* sim-intro.js : 25-second "how to play" cinematic, shared by the big screen (sim-carte.html) and the phone (sim-mobile.html).
   One rule, shown with one picture: every city has a power gauge; past the red line = blackout; a battery adds 500 MW to the limit.
   Arcade chiptune music and sound effects are synthesised with WebAudio (no audio files). Needs a user gesture before play() for the sound.
   API: SimIntro.play({sound, onEnd}) · SimIntro.close() · SimIntro.isOpen · SimIntro.notice(html) (banner, e.g. "voting is open") */
(function () {
  const CSS = `
#si{position:fixed;inset:0;z-index:100;background:radial-gradient(circle at 50% 35%,#2b2140,#120d1d 70%);color:#fff;font-family:"Fredoka",system-ui,sans-serif;overflow:hidden;display:flex;align-items:center;justify-content:center;user-select:none;-webkit-user-select:none;touch-action:manipulation}
#si .sc{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3vmin;padding:6vmin;text-align:center;animation:siIn .45s cubic-bezier(.2,1.4,.4,1) .22s both}
#si .sc.out{animation:siOut .22s ease-in forwards;pointer-events:none}
#si h1{margin:0;font:700 clamp(34px,9vmin,120px)/1 "Fredoka",sans-serif;letter-spacing:.02em;color:#fff;-webkit-text-stroke:.35vmin #5b4330;paint-order:stroke fill;text-shadow:0 1.2vmin 0 #fa500f}
#si h2{margin:0;font:700 clamp(24px,6vmin,76px)/1.12 "Fredoka",sans-serif}
#si p{margin:0;font:600 clamp(17px,3.6vmin,44px)/1.25 "Fredoka",sans-serif;color:#ffe9c2;max-width:22ch}
#si .em{font-size:clamp(60px,18vmin,220px);line-height:1;animation:siPop .6s cubic-bezier(.2,1.6,.4,1) both}
#si .cO{color:#ffaf01}#si .cR{color:#ff5a3c}#si .cG{color:#5fd27a}
#si .city{display:flex;align-items:center;gap:2.5vmin;width:min(86vw,900px)}
#si .city .ic{font-size:clamp(34px,9vmin,110px);transition:filter .3s,transform .3s}
#si .city.dark .ic{filter:grayscale(1) brightness(.35);transform:scale(.9)}
#si .city .nm{font:700 clamp(15px,3.2vmin,38px) "Fredoka";min-width:5.5em;text-align:left}
#si .gauge{position:relative;flex:1;height:clamp(26px,6vmin,70px);border-radius:999px;background:#3a3150;box-shadow:inset 0 .6vmin 0 rgba(0,0,0,.35);overflow:visible}
#si .gauge i{position:absolute;left:0;top:0;bottom:0;width:0;border-radius:999px;background:linear-gradient(90deg,#5fd27a,#ffaf01 70%,#fa500f);transition:width 1.6s cubic-bezier(.3,.9,.3,1)}
#si .gauge i.over{background:linear-gradient(90deg,#ffaf01,#fa500f 60%,#ff2a1a)}
#si .gauge u{position:absolute;top:0;bottom:0;border-radius:999px;background:repeating-linear-gradient(45deg,rgba(255,255,255,.28) 0 8px,transparent 8px 16px)}
#si .gauge s{position:absolute;top:-1.6vmin;bottom:-1.6vmin;width:.9vmin;min-width:4px;background:#ff2a1a;border-radius:4px;left:83.3%;transition:left .8s cubic-bezier(.2,1.6,.4,1);box-shadow:0 0 2vmin #ff2a1a}
#si .gauge s:after{content:attr(data-l);position:absolute;top:-4.4vmin;left:50%;transform:translateX(-50%);font:700 clamp(11px,2.4vmin,26px) "Fredoka";color:#ff8b78;white-space:nowrap;text-decoration:none}
#si .bslot{flex:none;width:clamp(28px,7vmin,80px);text-align:center;font-size:clamp(24px,6vmin,70px)}
#si .city .tagx{flex:none;width:6.2em;text-align:center}
#si .tagx{font:700 clamp(13px,2.8vmin,32px) "Fredoka";padding:.6vmin 2vmin;border-radius:999px;background:#fff;color:#5b4330;white-space:nowrap}
#si .tagx.r{background:#e2402b;color:#fff}#si .tagx.q{background:#ffaf01;color:#fff}#si .tagx.g{background:#3fae5a;color:#fff}
#si .bat{position:absolute;font-size:clamp(30px,8vmin,96px);transition:all .7s cubic-bezier(.3,1.3,.5,1);z-index:3}
#si .boom{font:700 clamp(30px,8vmin,100px) "Fredoka";color:#ff5a3c;animation:siPop .5s cubic-bezier(.2,1.6,.4,1) both;-webkit-text-stroke:.3vmin #2b0d06;paint-order:stroke fill}
#si .save{font:700 clamp(28px,7vmin,90px) "Fredoka";color:#5fd27a;animation:siPop .5s cubic-bezier(.2,1.6,.4,1) both}
#si .bats{font-size:clamp(44px,12vmin,150px);letter-spacing:2vmin}
#si .bats span{display:inline-block;animation:siPop .5s cubic-bezier(.2,1.6,.4,1) both}
#si .phone{display:flex;gap:2vmin;align-items:center;justify-content:center;flex-wrap:wrap}
#si .tap{display:inline-flex;flex-direction:column;align-items:center;gap:.6vmin;background:#fffaf0;color:#5b4330;border-radius:2.4vmin;padding:1.4vmin 2.4vmin;font:700 clamp(13px,2.8vmin,30px) "Fredoka";box-shadow:0 .8vmin 0 rgba(0,0,0,.35);animation:siPop .45s cubic-bezier(.2,1.6,.4,1) both}
#si .tap b{font-size:clamp(18px,4vmin,44px)}
#si .bar{position:absolute;left:0;right:0;bottom:0;height:1vmin;min-height:5px;background:rgba(255,255,255,.12)}
#si .bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#ffe295,#ffaf01,#ff8204,#fa500f,#e61300)}
#si .skip{position:absolute;right:3vmin;top:3vmin;z-index:5;border:0;border-radius:999px;background:rgba(255,255,255,.14);color:#fff;font:700 clamp(14px,2.6vmin,24px) "Fredoka";padding:1.4vmin 3vmin;cursor:pointer}
#si .note{position:absolute;left:50%;bottom:5vmin;max-width:92vw;text-align:center;transform:translateX(-50%);z-index:5;background:#3fae5a;color:#fff;border-radius:999px;padding:1.4vmin 3.4vmin;font:700 clamp(14px,2.8vmin,26px) "Fredoka";animation:siPop .5s cubic-bezier(.2,1.6,.4,1) both;cursor:pointer}
#si .shake{animation:siShake .5s}
#si .flash{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none;animation:siFlash .45s ease-out}
@keyframes siIn{from{opacity:0;transform:scale(.8) translateY(4vmin)}to{opacity:1;transform:none}}
@keyframes siOut{to{opacity:0;transform:scale(1.08)}}
@keyframes siPop{0%{opacity:0;transform:scale(.2) rotate(-12deg)}100%{opacity:1;transform:none}}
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

  /* arcade chiptune: 150 bpm, C-G-Am-F, square lead + square arpeggio + triangle bass + noise drums */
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
  const W = v => (v / 1.2 * 100).toFixed(1) + '%';   // gauge scale: 0 → 120 % of capacity, red line at 100 %
  const city = (id, icon, name, extra) => `<div class="city" id="${id}"><span class="ic">${icon}</span><span class="nm">${name}</span><div class="gauge"><u></u><i></i><s data-l="MAX"></s></div><span class="bslot"></span>${extra || ''}</div>`;
  const SCENES = [
    { d: 2.8, html: `<div class="em">⚡</div><h1>HOLD THE<br>TEXAS GRID</h1>`, fx: s => { sfx('boom'); flash(); } },
    { d: 3.4, html: `<div class="em">🌡️🔥</div><h2>Tomorrow, a <span class="cO">heat wave</span> hits Texas.</h2><p>Everyone turns the A/C on.</p>`, fx: () => sfx('whoosh') },
    { d: 4.2, html: `${city('c1', '🏙️', 'Houston')}<h2>Every city has a <span class="cO">power gauge</span>.</h2><p>🤖 Mistral AI predicts how full it gets tomorrow.</p>`,
      fx: s => { sfx('rise'); later(() => gauge(s, '#c1', .9), 250); } },
    { d: 3.6, html: `${city('c1', '🏙️', 'Houston')}<div class="boom" style="visibility:hidden" id="bm">💥 BLACKOUT</div><h2>Past the <span class="cR">red line</span> = the city goes dark.</h2>`,
      fx: s => { gauge(s, '#c1', .9, true); later(() => { gauge(s, '#c1', 1.12); }, 300); later(() => { s.querySelector('#c1').classList.add('dark'); s.querySelector('#bm').style.visibility = 'visible'; sfx('zap'); sfx('lose', .25); shake(s); }, 1500); } },
    { d: 4.4, html: `${city('c1', '🏙️', 'Houston')}<div class="bats" id="bs"><span>🔋</span><span style="animation-delay:.12s">🔋</span><span style="animation-delay:.24s">🔋</span></div><h2>You get <span class="cG">3 batteries</span>.</h2><p>Each one pushes the red line <b class="cG">+500 MW</b>.</p><div class="save" id="sv" style="visibility:hidden">✅ SAVED!</div>`,
      fx: s => { gauge(s, '#c1', 1.06, true); s.querySelector('#c1').classList.add('dark'); sfx('pop'); sfx('pop', .12); sfx('pop', .24);
        later(() => { const b = s.querySelector('#bs span'); if (b) b.style.visibility = 'hidden'; fly(s, '#bs', '#c1 .gauge s'); sfx('whoosh'); }, 1200);
        later(() => { const l = s.querySelector('#c1 .gauge s'); l.style.left = W(1.08); l.dataset.l = 'MAX +500 MW'; s.querySelector('#c1').classList.remove('dark'); s.querySelector('#sv').style.visibility = 'visible'; sfx('ding'); }, 1950); } },
    { d: 5.2, html: `${city('a', '🏙️', 'Dallas', '<span class="tagx r">🔥 OVER</span>')}${city('b', '🏘️', 'Austin', '<span class="tagx q">🤔 MAYBE</span>')}${city('c', '🏡', 'Tyler', '<span class="tagx g">😎 SAFE</span>')}
      <h2>Put them where the gauge is <span class="cO">closest to the line</span>.</h2><p>🔥 first, then 🤔. 😎 doesn't need one.</p>`,
      fx: s => { gauge(s, '#a', 1.02); gauge(s, '#b', .95, false, 1.07); gauge(s, '#c', .62); sfx('rise');
        later(() => { batOn(s, '#a'); sfx('coin'); }, 1700); later(() => { batOn(s, '#b'); sfx('coin'); }, 2500); later(() => sfx('ding'), 2700); } },
    { d: 4.6, html: `<div class="phone"><span class="tap" style="animation-delay:.3s">📱<b>Scan the QR</b></span><span class="tap" style="animation-delay:.7s">👆<b>Tap 3 cities</b></span><span class="tap" style="animation-delay:1.1s">🏆<b>Top 3 win 🔋</b></span></div>
      <h2>Everyone votes on their phone.</h2><p>The <span class="cO">3 most-tapped cities</span> get the room's batteries.</p>`,
      fx: () => { sfx('coin', .3); sfx('coin', .7); sfx('ding', 1.1); } },
    { d: 5.2, html: `<div class="phone"><span class="tap" style="animation-delay:.2s">🗄️<b>ClickHouse data</b></span><span class="tap" style="animation-delay:.55s">📈<b>Timestral forecast</b></span><span class="tap" style="animation-delay:.9s">✍️⚖️<b>Drafter ⇄ Critic</b></span><span class="tap" style="animation-delay:1.25s">🧑<b>Human OK</b></span></div>
      <h2>Your opponent: <span class="cO">Mistral's team of AI agents</span>.</h2><p>After your vote, they play the <b>same day</b>, live.</p>`,
      fx: () => { sfx('coin', .2); sfx('coin', .55); sfx('coin', .9); sfx('ding', 1.25); } },
    { d: 4.2, html: `<div class="em">⏱️💥</div><h2>Then the <span class="cR">real day</span> hits.<br>Save more cities than Mistral!</h2>`, fx: s => { sfx('boom'); flash(); } },
  ];
  const TOTAL = SCENES.reduce((a, s) => a + s.d, 0);

  let root = null, onEnd = null, idx = -1;
  function later(f, ms) { timers.push(setTimeout(() => { try { f(); } catch (e) {} }, ms)); }
  function flash() { if (!root) return; const f = document.createElement('div'); f.className = 'flash'; root.appendChild(f); setTimeout(() => f.remove(), 500); }
  function shake(s) { s.classList.remove('shake'); void s.offsetWidth; s.classList.add('shake'); }
  function gauge(s, sel, v, instant, hi) {
    const g = s.querySelector(sel + ' .gauge i'); if (!g) return;
    if (instant) { g.style.transition = 'none'; void g.offsetWidth; }
    g.style.width = W(v); g.classList.toggle('over', v > 1);
    if (instant) { void g.offsetWidth; g.style.transition = ''; }
    if (hi) { const u = s.querySelector(sel + ' .gauge u'); u.style.left = W(v); u.style.width = 'calc(' + W(hi) + ' - ' + W(v) + ')'; }
  }
  function batOn(s, sel) { const l = s.querySelector(sel + ' .gauge s'); const t = s.querySelector(sel + ' .bslot'); if (t) t.textContent = '🔋'; if (l) { l.style.left = W(1.08); l.dataset.l = '+500 MW'; } }
  function fly(s, fromSel, toSel) {
    const a = s.querySelector(fromSel), b = s.querySelector(toSel); if (!a || !b) return;
    const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(), e = document.createElement('div'); e.className = 'bat'; e.textContent = '🔋';
    e.style.left = ra.left + 'px'; e.style.top = ra.top + 'px'; root.appendChild(e);
    requestAnimationFrame(() => requestAnimationFrame(() => { e.style.left = (rb.left - 20) + 'px'; e.style.top = (rb.top - 10) + 'px'; e.style.transform = 'scale(.7) rotate(-15deg)'; }));
    setTimeout(() => e.remove(), 900);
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
