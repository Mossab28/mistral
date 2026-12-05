/* Accueil « comment jouer » du téléphone (Tenir le réseau du Texas).
   Autonome : injecte son CSS et son HTML. 5 étapes, chacune montre en petit ce que fait vraiment l'app :
   1 le problème (une ville dépasse sa limite → panne) · 2 la prévision (les 3 étiquettes des cartes)
   3 ton geste (taper → la batterie part sur la ville) · 4 le verdict (la vraie journée) · 5 le défi (toi contre l'IA).
   API : SimOnboard.open(), SimOnboard.close(). S'ouvre seul la première fois (localStorage.seenHow2).
   Inspiré de la vidéo de référence : grande illustration animée, sur-titre, titre, phrase courte,
   barre du bas « ← chemin d'étapes → », dernier écran avec un gros bouton. */
(function () {
  const CSS = `
#sob{--or:#fa500f;--y:#ffaf01;--gr:#3fae5a;--red:#e2402b;--ink:#5b4330;--mut:#9a8670;--card:#fffdf7;--spring:cubic-bezier(.34,1.56,.64,1);--out:cubic-bezier(.16,1,.3,1);
  position:fixed;inset:0;z-index:60;background:#fff6e4;color:var(--ink);font-family:"Fredoka",system-ui,sans-serif;display:flex;flex-direction:column;
  padding:calc(12px + env(safe-area-inset-top)) 18px calc(16px + env(safe-area-inset-bottom));transition:opacity .35s,transform .5s var(--out)}
#sob.bye{opacity:0;transform:translateY(30px);pointer-events:none}
#sob *{box-sizing:border-box}
#sob .skip{align-self:flex-end;background:none;border:0;font:600 15px inherit;font-family:inherit;color:var(--mut);padding:4px 6px;margin-bottom:6px}
#sob .stage{flex:1;position:relative;overflow:hidden}
#sob .st{position:absolute;inset:0;display:flex;flex-direction:column;opacity:0;transform:translateX(50px);transition:opacity .35s,transform .5s var(--out);pointer-events:none}
#sob .st.on{opacity:1;transform:none;pointer-events:auto}#sob .st.past{transform:translateX(-50px)}
/* grande illustration : carte orangée comme la vidéo */
#sob .ill{position:relative;flex:1;min-height:250px;max-height:54vh;border-radius:30px;overflow:hidden;
  background:radial-gradient(120% 90% at 50% 0%,#ffe7b0 0%,#ffd27a 45%,#ffbe4d 100%);box-shadow:inset 0 -30px 60px rgba(255,255,255,.35);display:flex;align-items:center;justify-content:center}
#sob .txt{text-align:center;padding:18px 6px 4px;margin-bottom:auto}
#sob .eye{font:700 11px ui-monospace,monospace;letter-spacing:.08em;text-transform:uppercase;color:var(--or)}
#sob h2{font-size:25px;line-height:1.1;text-wrap:balance;margin:6px 0 8px;font-weight:700}
#sob p{margin:0 auto;max-width:330px;color:var(--mut);font-size:15.5px;line-height:1.35;font-weight:500}
#sob p b{color:var(--ink)}
/* barre du bas : ← chemin → */
#sob .nav{display:flex;align-items:center;gap:10px;margin-top:14px}
#sob .rb{flex:none;width:52px;height:52px;border-radius:50%;border:0;background:#2b2118;color:#fff;font-size:22px;display:grid;place-items:center;transition:transform .15s,opacity .25s}
#sob .rb:active{transform:scale(.92)}#sob .rb.off{opacity:.15;pointer-events:none}
#sob .path{flex:1;position:relative;height:34px}
#sob .path .ln{position:absolute;left:12px;right:12px;top:50%;height:4px;margin-top:-2px;background:#ecdcbc;border-radius:4px}
#sob .path .ln i{display:block;height:100%;width:0;background:linear-gradient(90deg,#ffaf01,#fa500f);border-radius:4px;transition:width .5s var(--out)}
#sob .path .ms{position:absolute;top:50%;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;background:#ecdcbc;display:grid;place-items:center;font-size:13px;transition:transform .4s var(--spring),background .3s}
#sob .path .ms.done{background:#ffd27a}#sob .path .ms.cur{background:var(--or);transform:scale(1.25);box-shadow:0 0 0 4px rgba(250,80,15,.18)}
#sob .cta{display:none;flex:1;height:56px;border:0;border-radius:18px;background:var(--or);color:#fff;font:700 19px inherit;font-family:inherit;box-shadow:0 4px 0 #c43c08;animation:sobPulse 1.6s ease-in-out infinite}
#sob .cta:active{transform:translateY(3px);box-shadow:0 1px 0 #c43c08}
#sob.last .path,#sob.last .nx{display:none}#sob.last .cta{display:block}
/* éléments communs des mini-scènes : mêmes cartes que le jeu */
#sob .city{position:relative;display:flex;flex-direction:column;align-items:center;gap:6px}
#sob .bld{display:flex;align-items:flex-end;gap:5px}
#sob .bld i{display:block;width:26px;border-radius:6px 6px 2px 2px;background:#fffdf7;box-shadow:0 3px 0 rgba(91,67,48,.18);position:relative;transition:background .3s}
#sob .bld i:after{content:"";position:absolute;left:6px;right:6px;top:8px;bottom:10px;background:repeating-linear-gradient(#ffcf4a 0 6px,transparent 6px 11px);opacity:1;transition:opacity .2s}
#sob .dark .bld i{background:#6d6258}#sob .dark .bld i:after{opacity:0}
#sob .meter{width:200px;height:16px;border-radius:9px;background:rgba(255,255,255,.65);position:relative;overflow:hidden}
#sob .meter b{position:absolute;left:0;top:0;bottom:0;width:20%;border-radius:9px;background:#5aa0e8;transition:width 1.6s cubic-bezier(.45,0,.2,1),background .3s}
#sob .meter s{position:absolute;top:-3px;bottom:-3px;left:75%;width:4px;background:var(--red)}
#sob .lim{font:700 11px ui-monospace,monospace;color:var(--red);text-transform:uppercase;letter-spacing:.05em}
#sob .pill{display:inline-block;font-weight:700;font-size:14px;border-radius:999px;padding:5px 12px;color:#fff}
#sob .boom{position:absolute;top:-6px;right:-26px;font-size:40px;opacity:0;transform:scale(.3)}
#sob .boom.go{animation:sobPop .5s var(--spring) forwards}
#sob .zc{width:142px;background:var(--card);border-radius:18px;padding:10px 10px 12px;box-shadow:0 4px 0 rgba(91,67,48,.15);border:3px solid transparent;text-align:left;position:relative;
  opacity:0;transform:translateY(16px) scale(.95);transition:opacity .4s,transform .5s var(--spring),border-color .25s,background .25s}
#sob .zc.in{opacity:1;transform:none}
#sob .zc .nm{font-weight:700;font-size:16px}
#sob .zc .tg{margin-top:6px;font-weight:700;font-size:12.5px;border-radius:999px;padding:3px 8px;display:inline-block;background:#ffe2d3;color:#c43c08}
#sob .zc .tg.q{background:#fff0c4;color:#9a6a00}#sob .zc .tg.ok{background:#e1f4e4;color:#2c7f43}
#sob .zc.on{border-color:var(--gr);background:#effbef}
#sob .zc .bt{position:absolute;right:8px;top:8px;font-size:22px;opacity:0;transform:scale(.3) rotate(-25deg);transition:opacity .2s,transform .45s var(--spring)}
#sob .zc.on .bt{opacity:1;transform:none}
#sob .zc.ko{border-color:var(--red);animation:sobShake .5s}
#sob .res{position:absolute;top:16px;left:50%;transform:translateX(-50%);background:var(--card);border-radius:14px;padding:6px 12px;display:flex;gap:6px;align-items:center;white-space:nowrap;font-weight:700;font-size:14px;box-shadow:0 3px 0 rgba(91,67,48,.12)}
#sob .res span{font-size:20px;transition:opacity .3s,transform .35s var(--spring)}#sob .res span.used{opacity:.2;transform:scale(.7)}
#sob .finger{position:absolute;font-size:40px;left:58%;top:78%;transition:left .7s var(--out),top .7s var(--out),transform .15s;pointer-events:none;filter:drop-shadow(0 3px 2px rgba(0,0,0,.15))}
#sob .finger.tap{transform:scale(.82)}
#sob .fly{position:absolute;font-size:22px;transition:left .55s var(--out),top .55s var(--out),opacity .3s;pointer-events:none}
#sob .clock{font:700 40px/1 ui-monospace,monospace;color:var(--ink);text-align:center}
#sob .trk{width:210px;height:10px;border-radius:6px;background:rgba(255,255,255,.6);margin:8px auto 0;overflow:hidden}
#sob .trk i{display:block;height:100%;width:0;background:linear-gradient(90deg,#ffe295,#ffaf01,#fa500f);border-radius:6px}
#sob .row{display:flex;align-items:center;gap:8px;background:var(--card);border-radius:14px;padding:8px 10px;width:230px;box-shadow:0 3px 0 rgba(91,67,48,.12);
  opacity:0;transform:translateX(-16px);transition:opacity .35s,transform .45s var(--out)}
#sob .row.in{opacity:1;transform:none}#sob .row b{flex:1}
#sob .vs{display:flex;align-items:flex-end;gap:16px}
#sob .pl{display:flex;flex-direction:column;align-items:center;gap:6px}
#sob .av{width:70px;height:70px;border-radius:50%;background:var(--card);display:grid;place-items:center;font-size:40px;box-shadow:0 4px 0 rgba(91,67,48,.15)}
#sob .pod{width:84px;border-radius:14px 14px 6px 6px;background:var(--card);display:flex;align-items:flex-start;justify-content:center;padding-top:8px;font:700 26px ui-monospace,monospace;transition:height .8s var(--spring);height:30px;box-shadow:0 4px 0 rgba(91,67,48,.15)}
#sob .pod.win{background:linear-gradient(#ffe08a,#ffbe4d)}
#sob .cap{font-weight:700;font-size:13px;color:var(--mut)}
#sob .trophy{position:absolute;top:18px;left:50%;font-size:46px;transform:translateX(-50%) scale(0);transition:transform .6s var(--spring)}
#sob .trophy.go{transform:translateX(-50%) scale(1)}
#sob .spark{position:absolute;width:8px;height:12px;border-radius:2px;animation:sobFall 1.8s linear forwards}
@keyframes sobPop{to{opacity:1;transform:none}}
@keyframes sobShake{0%,100%{transform:none}20%{transform:translateX(-7px)}40%{transform:translateX(7px)}60%{transform:translateX(-4px)}80%{transform:translateX(3px)}}
@keyframes sobPulse{0%,100%{transform:scale(1)}50%{transform:scale(1.03)}}
@keyframes sobFall{from{transform:translateY(-20px) rotate(0)}to{transform:translateY(380px) rotate(540deg);opacity:.2}}
@keyframes sobBlink{0%,100%{opacity:1}50%{opacity:.35}}
@media (prefers-reduced-motion:reduce){#sob *{transition-duration:1ms!important;animation-duration:1ms!important}}
`;
  const STEPS = [
    { ic: '🏝️', eye: 'Le problème', h: 'Le Texas a <u>son propre</u> réseau électrique.', p: 'S’il manque de courant, personne ne peut l’aider : <b>coupure</b>.',
      ill: `<div class="city" id="s1c"><div class="bld"><i style="height:62px"></i><i style="height:92px"></i><i style="height:74px"></i><i style="height:50px"></i></div><span class="boom" id="s1b">⚡</span></div>
            <div style="position:absolute;bottom:34px;left:0;right:0;display:flex;flex-direction:column;align-items:center;gap:6px"><div class="meter"><b id="s1m"></b><s></s></div><span class="lim">— limite de la ville</span></div>` },
    { ic: '🤖', eye: 'La prévision', h: 'Chaque jour, l’IA Mistral prévoit la conso de chaque ville.', p: '<b>🔥 EN DANGER</b> elle est sûre · <b>🤔 peut-être</b> elle hésite',
      ill: `<div style="display:flex;flex-direction:column;gap:10px;align-items:center">
              <div style="display:flex;gap:10px"><div class="zc" id="s2a"><div class="nm">Austin</div><span class="tg">🔥 EN DANGER</span></div><div class="zc" id="s2b"><div class="nm">Dallas</div><span class="tg q">🤔 peut-être</span></div></div>
              <div class="zc" id="s2c"><div class="nm">Houston</div><span class="tg ok">😎 ça va</span></div>
              <div id="s2t" style="font-weight:600;font-size:14px;text-align:center;min-height:38px;max-width:270px;transition:opacity .3s"></div></div>` },
    { ic: '🔋', eye: 'Ton rôle', h: 'Toi, tu as 3 batteries.', p: 'Mets-les où l’IA se trompe. <b>Un tap sur une ville = une batterie</b> (+8 % de courant), 25 s.',
      ill: `<div class="res" id="s3r">Tes batteries <span>🔋</span><span>🔋</span><span>🔋</span></div>
            <div style="display:flex;gap:10px;margin-top:40px"><div class="zc in" id="s3a"><div class="nm">Austin</div><span class="tg">🔥 EN DANGER</span><span class="bt">🔋</span></div>
            <div class="zc in" id="s3b"><div class="nm">Midland</div><span class="tg">🔥 EN DANGER</span><span class="bt">🔋</span></div></div>
            <span class="finger" id="s3f">👆</span>` },
    { ic: '⚡', eye: 'Le verdict', h: 'La vraie journée<br>tombe', p: 'On rejoue la <b>vraie</b> conso du Texas, heure par heure. Batterie au bon endroit = <b>ville sauvée</b>.',
      ill: `<div style="display:flex;flex-direction:column;align-items:center;gap:12px"><div><div class="clock" id="s4k">00:00</div><div class="trk"><i id="s4t"></i></div></div>
            <div class="row" id="s4a"><span>🔋</span><b>Austin</b><span class="pill" style="background:#3fae5a">Sauvée ✓</span></div>
            <div class="row" id="s4b"><span>⚡</span><b>Midland</b><span class="pill" style="background:#e2402b">Panne</span></div></div>` },
    { ic: '🏆', eye: 'Le défi', h: 'Bats l’IA !', p: 'L’IA pose aussi ses 3 batteries. <b>Moins de pannes qu’elle = tu gagnes.</b> Résultat sur ton téléphone et sur l’écran.',
      ill: `<span class="trophy" id="s5t">🏆</span><div class="vs" style="margin-top:56px">
              <div class="pl"><div class="av">🙋</div><div class="pod win" id="s5a">0</div><span class="cap">Toi</span></div>
              <div class="pl"><div class="av">🤖</div><div class="pod" id="s5b">0</div><span class="cap">L’IA</span></div></div>` }
  ];
  let el, i = 0, timers = [];
  const $ = id => document.getElementById(id);
  const later = (ms, f) => timers.push(setTimeout(f, ms));
  const stop = () => { timers.forEach(clearTimeout); timers = []; };
  const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };

  /* ---------- mini-scènes : chacune rejoue en boucle tant que l'étape est affichée ---------- */
  const PLAY = [
    function s1() { const m = $('s1m'), c = $('s1c'), b = $('s1b');
      m.style.transition = 'none'; m.style.width = '20%'; m.style.background = '#5aa0e8'; c.classList.remove('dark'); b.classList.remove('go');
      later(60, () => { m.style.transition = ''; m.style.width = '92%'; });
      later(1000, () => { m.style.background = '#fa500f'; });
      later(1700, () => { c.classList.add('dark'); b.classList.add('go'); buzz(30); });
      later(4200, s1); },
    function s2() { const ids = ['s2a', 's2b', 's2c'], t = $('s2t'), TXT = ['🔥 <b>EN DANGER</b> : elle est sûre', '🤔 <b>peut-être</b> : elle hésite', '😎 <b>ça va</b> : pas de risque'];
      ids.forEach(k => $(k).classList.remove('in')); t.style.opacity = 0;
      ids.forEach((k, n) => later(250 + n * 1300, () => { $(k).classList.add('in'); t.innerHTML = TXT[n]; t.style.opacity = 1; }));
      later(5200, s2); },
    function s3() { const f = $('s3f'), r = $('s3r'), a = $('s3a'), b = $('s3b'), st = $('sob').querySelector('.st.on .ill'), sl = [...r.querySelectorAll('span')];
      a.classList.remove('on'); b.classList.remove('on'); sl.forEach(s => s.classList.remove('used')); f.style.left = '58%'; f.style.top = '82%';
      const tap = (card, slot, at) => {
        later(at, () => { const R = st.getBoundingClientRect(), C = card.getBoundingClientRect(); f.style.left = (C.left - R.left + C.width * .55) + 'px'; f.style.top = (C.top - R.top + C.height * .45) + 'px'; });
        later(at + 750, () => { f.classList.add('tap'); buzz(18);
          const R = st.getBoundingClientRect(), S = slot.getBoundingClientRect(), C = card.getBoundingClientRect(), y = document.createElement('span');
          y.className = 'fly'; y.textContent = '🔋'; y.style.left = (S.left - R.left) + 'px'; y.style.top = (S.top - R.top) + 'px'; st.appendChild(y); slot.classList.add('used');
          requestAnimationFrame(() => { y.style.left = (C.right - R.left - 30) + 'px'; y.style.top = (C.bottom - R.top - 34) + 'px'; });
          later(560, () => { y.remove(); card.classList.add('on'); }); });
        later(at + 900, () => f.classList.remove('tap')); };
      tap(a, sl[2], 400); tap(b, sl[1], 2000);
      later(5200, s3); },
    function s4() { const k = $('s4k'), t = $('s4t'), a = $('s4a'), b = $('s4b'); a.classList.remove('in'); b.classList.remove('in'); t.style.width = '0';
      const t0 = performance.now(); (function run() { const x = Math.min(1, (performance.now() - t0) / 1800); if (!$('s4k')) return;
        k.textContent = String(Math.floor(x * 24)).padStart(2, '0') + ':00'; t.style.width = x * 100 + '%'; if (x < 1 && el.querySelector('.st.on #s4k')) requestAnimationFrame(run); })();
      later(1950, () => a.classList.add('in')); later(2450, () => { b.classList.add('in'); buzz([40, 30, 40]); });
      later(5200, s4); },
    function s5() { const a = $('s5a'), b = $('s5b'), tr = $('s5t'), ill = el.querySelector('.st.on .ill');
      a.style.height = b.style.height = '30px'; a.textContent = b.textContent = '0'; tr.classList.remove('go'); ill.querySelectorAll('.spark').forEach(s => s.remove());
      later(300, () => { b.style.height = '96px'; b.textContent = '1 ⚡'; });
      later(800, () => { a.style.height = '120px'; a.textContent = '0 ⚡'; });
      later(1400, () => { tr.classList.add('go'); buzz([20, 40, 20]);
        const C = ['#fa500f', '#ffaf01', '#3fae5a', '#5aa0e8', '#e61300'];
        for (let n = 0; n < 26; n++) { const s = document.createElement('i'); s.className = 'spark'; s.style.left = Math.random() * 100 + '%'; s.style.top = '-10px'; s.style.background = C[n % C.length]; s.style.animationDelay = Math.random() * .5 + 's'; ill.appendChild(s); } });
      later(5000, s5); }
  ];

  function build() {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    el = document.createElement('div'); el.id = 'sob'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Comment jouer'); el.className = 'bye';
    const n = STEPS.length;
    el.innerHTML = `<button class="skip" data-a="skip">Passer</button><div class="stage">` +
      STEPS.map((s, k) => `<div class="st" data-k="${k}"><div class="ill">${s.ill}</div><div class="txt"><div class="eye">${k + 1}/${n} · ${s.eye}</div><h2>${s.h}</h2><p>${s.p}</p></div></div>`).join('') +
      `</div><div class="nav"><button class="rb pv" data-a="prev" aria-label="Précédent">←</button>
       <div class="path"><div class="ln"><i></i></div>${STEPS.map((s, k) => `<span class="ms" style="left:calc(12px + (100% - 24px) * ${k / (n - 1)})">${s.ic}</span>`).join('')}</div>
       <button class="cta" data-a="go">C’est parti 🔋</button><button class="rb nx" data-a="next" aria-label="Suivant">→</button></div>`;
    document.body.appendChild(el);
    el.addEventListener('click', e => { const a = e.target.closest('[data-a]'); if (!a) return; const t = a.dataset.a; buzz(10);
      if (t === 'next') show(Math.min(n - 1, i + 1)); else if (t === 'prev') show(Math.max(0, i - 1)); else close(); });
    let x0 = null; el.addEventListener('touchstart', e => x0 = e.touches[0].clientX, { passive: true });
    el.addEventListener('touchend', e => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (dx < -45) show(Math.min(n - 1, i + 1)); else if (dx > 45) show(Math.max(0, i - 1)); });
  }
  function show(k) {
    stop(); i = k; const n = STEPS.length;
    el.querySelectorAll('.st').forEach((s, j) => { s.classList.toggle('on', j === k); s.classList.toggle('past', j < k); });
    el.querySelectorAll('.ms').forEach((m, j) => { m.classList.toggle('done', j < k); m.classList.toggle('cur', j === k); });
    el.querySelector('.ln i').style.width = (k / (n - 1)) * 100 + '%';
    el.querySelector('.pv').classList.toggle('off', k === 0); el.classList.toggle('last', k === n - 1);
    later(380, PLAY[k]);
  }
  function open() { if (!el) build(); el.classList.remove('bye'); show(0); }
  function close() { if (!el) return; stop(); el.classList.add('bye'); try { localStorage.seenHow2 = 1; } catch (e) {} }
  window.SimOnboard = { open, close, get isOpen() { return !!el && !el.classList.contains('bye'); } };
  const boot = () => { let seen = false; try { seen = !!localStorage.seenHow2; } catch (e) {} if (!seen && !/[?&]noob\b/.test(location.search)) open(); };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', boot) : boot();
})();
