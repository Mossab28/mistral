var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// dist/worker.js
var ASSETS = { "/sim-carte.html": [`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Hold the Texas Grid</title>
<!-- Jeu de 30 s : le Texas en \xEEle (le r\xE9seau ERCOT est presque isol\xE9 du reste des \xC9tats-Unis), style Animal Crossing en 2,5D.
     Alerte m\xE9t\xE9o \u2192 le public corrige la pr\xE9vision depuis son t\xE9l\xE9phone \u2192 la r\xE9alit\xE9 arrive : les villes mal pr\xE9vues s'\xE9teignent.
     L'ancienne carte pixel \xAB Mario \xBB est gard\xE9e dans sim-carte-mario.html. -->
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&family=Space+Mono:wght@700&display=swap" rel="stylesheet">
<style>
:root{--cream:#fffaf0;--brown:#5b4330;--mut:#9a8670;--o:#fa500f;--y:#ffaf01;--r:#e2402b;--g:#3fae5a;--font:"Fredoka",system-ui,sans-serif}
*{box-sizing:border-box}
html,body{margin:0;height:100%;overflow:hidden;background:#6fcfe0;font-family:var(--font);color:var(--brown)}
#map{position:fixed;inset:0;width:100%;height:100%;cursor:pointer}
#bar{position:fixed;left:0;right:0;top:0;height:7px;background:linear-gradient(90deg,#ffe295,#ffaf01,#ff8204,#fa500f,#e61300);z-index:3}
#bar i{position:absolute;right:0;top:0;bottom:0;background:rgba(40,30,20,.55);transition:width .25s linear}
.card{position:fixed;background:var(--cream);border-radius:24px;box-shadow:0 6px 0 rgba(91,67,48,.18),0 14px 30px rgba(0,60,80,.18);padding:16px 18px;z-index:2}
.tag{display:inline-block;font:700 11px/1 "Space Mono",monospace;text-transform:uppercase;letter-spacing:.05em;background:var(--o);color:#fff;padding:5px 8px;border-radius:8px}
#stake{left:18px;top:22px;width:min(370px,34vw)}
#stake h1{font:700 clamp(22px,2.5vw,32px)/1.05 var(--font);margin:10px 0 12px;letter-spacing:-.01em}
#steps{display:flex;gap:6px;flex-wrap:wrap}
#steps span{font:600 14px var(--font);padding:7px 12px;border-radius:999px;background:#f1e8d6;color:var(--mut);transition:all .3s}
#steps span.on{background:var(--o);color:#fff;transform:scale(1.07)}
#alert{margin-top:12px;font:500 17px/1.3 var(--font);min-height:48px}
#alert b{font-weight:700}
.chip{display:inline-block;font:700 12px/1 var(--font);padding:4px 8px;border-radius:999px;color:#fff;vertical-align:1px;white-space:nowrap}
.chip.r{background:var(--o)}.chip.y{background:var(--y)}.chip.g{background:var(--g)}.chip.k{background:#3b3550}
#legend{display:flex;gap:6px 10px;flex-wrap:wrap;margin-top:12px;padding-top:10px;border-top:2px dashed #eadfc8;font:600 12px var(--font);color:var(--mut)}
#help{position:fixed;left:18px;top:auto;bottom:160px;z-index:2;border:0;cursor:pointer;font:700 15px var(--font);color:#fff;background:var(--o);
  padding:9px 14px;border-radius:999px;box-shadow:0 4px 0 #b83a08}
#help:active{transform:translateY(3px);box-shadow:0 1px 0 #b83a08}
#intro{position:fixed;inset:0;z-index:10;display:flex;align-items:center;justify-content:center;background:rgba(60,170,195,.55);backdrop-filter:blur(5px);transition:opacity .35s}
#intro.off{opacity:0;pointer-events:none}
#intro .box{background:var(--cream);border-radius:34px;padding:26px 30px 24px;width:min(1040px,94vw);text-align:center;
  box-shadow:0 10px 0 rgba(91,67,48,.25),0 40px 80px rgba(0,40,60,.35);border:5px solid #fff}
#intro h1{font:700 clamp(30px,3.6vw,46px)/1.05 var(--font);margin:12px 0 4px}
#intro .sub{font:500 18px var(--font);color:var(--mut);margin:0 0 20px}
#intro .cards{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
.ob{background:#fff;border-radius:24px;padding:18px 16px 16px;box-shadow:0 6px 0 #eadfc8;position:relative;opacity:0;transform:translateY(30px) scale(.9);animation:obIn .55s cubic-bezier(.2,1.6,.4,1) forwards}
.ob:nth-child(2){animation-delay:.18s}.ob:nth-child(3){animation-delay:.36s}
@keyframes obIn{to{opacity:1;transform:none}}
.ob .n{position:absolute;left:-8px;top:-10px;width:40px;height:40px;border-radius:50%;background:var(--o);color:#fff;font:700 22px/40px var(--font);box-shadow:0 4px 0 #b83a08}
.ob .ic{font-size:58px;line-height:1.1;animation:bob 2.2s ease-in-out infinite}
.ob:nth-child(2) .ic{animation-delay:.4s}.ob:nth-child(3) .ic{animation-delay:.8s}
@keyframes bob{50%{transform:translateY(-6px) rotate(-3deg)}}
.ob h3{font:700 22px/1.1 var(--font);margin:8px 0 6px}
.ob p{font:500 15px/1.35 var(--font);margin:0;color:var(--brown)}
.ob .ex{margin-top:10px;display:flex;gap:6px;justify-content:center;flex-wrap:wrap}
#intro .go{display:flex;align-items:center;justify-content:center;gap:22px;margin-top:22px}
#qr2{width:112px;height:112px;background:#fff;padding:5px;border-radius:12px;box-shadow:0 4px 0 #eadfc8}
#qr2 img,#qr2 canvas{width:100%!important;height:100%!important;display:block}
#intro .go small{display:block;font:600 14px var(--font);color:var(--mut);text-align:left;max-width:180px}
#start{border:0;cursor:pointer;font:700 26px var(--font);color:#fff;background:var(--g);padding:16px 38px;border-radius:999px;box-shadow:0 6px 0 #2b7f40;position:relative}
#start::after{content:'';position:absolute;inset:-6px;border-radius:999px;border:4px solid var(--g);opacity:.6;animation:pulse 1.6s ease-out infinite;pointer-events:none}
#start:active{transform:translateY(4px);box-shadow:0 2px 0 #2b7f40}
@keyframes pulse{from{transform:scale(.95);opacity:.7}to{transform:scale(1.18);opacity:0}}
.score{display:flex;align-items:center;justify-content:center;gap:16px;margin:8px 0 6px}
.score div{background:#fff;border-radius:16px;padding:6px 16px;box-shadow:0 4px 0 #eadfc8}
.score small{display:block;font:600 12px var(--font);color:var(--mut)}
.score b{font:700 30px/1 var(--font);color:var(--brown)}
.score .vs{background:none;box-shadow:none;font:700 16px var(--font);color:var(--mut);padding:0}
#clock{left:50%;top:22px;transform:translateX(-50%);text-align:center;padding:10px 26px;border-radius:999px}
#clock b{display:block;font:700 30px/1 "Space Mono",monospace;color:var(--brown)}
#clock small{font:600 13px var(--font);color:var(--mut)}
#qrp{right:18px;top:22px;width:200px;text-align:center}
#qrp .t{font:700 16px/1.15 var(--font)}
#qr{width:152px;height:152px;margin:10px auto 6px;background:#fff;padding:6px;border-radius:12px}
#qr img,#qr canvas{width:100%!important;height:100%!important;display:block}
#qrp .n{font:600 13px var(--font);color:var(--mut)}
#pub{width:100%;font:9px monospace;margin-top:6px;border:1px solid #eadfc8;border-radius:6px;padding:3px;background:#fff;color:#8a7a66}
#banner{position:fixed;left:50%;top:46%;transform:translate(-50%,-50%) scale(.3);opacity:0;z-index:4;text-align:center;
  background:var(--cream);border-radius:30px;padding:22px 34px;box-shadow:0 8px 0 rgba(91,67,48,.25),0 30px 60px rgba(0,0,0,.25);pointer-events:none;
  transition:transform .45s cubic-bezier(.2,1.6,.4,1),opacity .3s;max-width:min(560px,80vw);border:5px solid var(--o)}
#banner.on{transform:translate(-50%,-50%) scale(1);opacity:1}
#banner .ic{font-size:64px;line-height:1}
#banner h2{font:700 44px/1 var(--font);margin:6px 0;color:var(--o);text-transform:uppercase;letter-spacing:.02em}
#banner p{font:500 18px/1.3 var(--font);margin:0}
#res{right:18px;bottom:18px;transform:translateX(130%);transition:transform .5s cubic-bezier(.2,1.4,.4,1);text-align:center;width:min(380px,40vw)}
#res.on{transform:translateX(0)}
#res h2{font:700 26px/1.1 var(--font);margin:8px 0 6px}
#res p{margin:0;font:500 15px var(--font);color:var(--mut)}
#usa{left:18px;bottom:18px;padding:8px;border-radius:18px;line-height:0}
#usac{width:200px;height:124px}
#tip{position:fixed;pointer-events:none;background:var(--cream);color:var(--brown);font:500 13px/1.35 var(--font);padding:8px 10px;border-radius:12px;display:none;z-index:5;box-shadow:0 4px 0 rgba(91,67,48,.2)}

/* ===== version \xAB hyper-casual \xBB : une seule phrase g\xE9ante, rien d'autre ===== */
#clock,#usa,#help,#intro,#banner,#legend,#steps,#alert,#pub{display:none!important}
#stake{position:fixed;left:50%;top:22px;transform:translateX(-50%);z-index:4;text-align:center;pointer-events:none;width:94vw}
#big{display:inline-block;font:700 clamp(30px,4.4vw,64px)/1.05 var(--font);color:#fff;padding:14px 30px 18px;border-radius:30px;
  background:var(--o);box-shadow:0 8px 0 #b8380a,0 18px 40px rgba(0,40,60,.25);-webkit-text-stroke:0;text-shadow:0 3px 0 rgba(0,0,0,.18);animation:pop .45s cubic-bezier(.2,1.6,.4,1)}
#big.g{background:var(--g);box-shadow:0 8px 0 #2a7d3f,0 18px 40px rgba(0,40,60,.25)}
#big.r{background:var(--r);box-shadow:0 8px 0 #9c2416,0 18px 40px rgba(0,40,60,.25)}
#big .chip{font-size:.6em;vertical-align:middle}
#cd{margin-top:14px;font:700 clamp(60px,8vw,120px)/1 var(--font);color:#fff;-webkit-text-stroke:5px var(--brown);paint-order:stroke fill;text-shadow:0 6px 0 var(--brown)}
#cd.hurry{color:#ffe295;animation:beat .5s infinite}
@keyframes pop{0%{transform:scale(.4)}100%{transform:scale(1)}}
@keyframes beat{50%{transform:scale(1.12)}}
#qrp{right:22px;bottom:22px;top:auto;padding:14px;text-align:center;transform:scale(1.15);transform-origin:bottom right}
#qrp .t{font:700 22px var(--font)}
#res{left:50%;right:auto;bottom:24px;transform:translate(-50%,160%);width:min(560px,60vw)}
#res.on{transform:translate(-50%,0)}
#res h2{display:none}
#res .score b{font-size:56px}

/* ===== contexte de 10 s au d\xE9but de chaque manche ===== */
#qrp{z-index:5!important}
#live{display:none!important}   /* live Timestral data still loads (applyLive), the pop-up card is hidden */
#go0{position:fixed;inset:0;z-index:90;background:radial-gradient(circle at 50% 35%,#2b2140,#120d1d 70%);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:26px;text-align:center;cursor:pointer}
#go0 h1{margin:0;font:700 clamp(50px,9vw,130px)/1 var(--font);text-shadow:0 10px 0 #fa500f}
#go0 button{border:0;border-radius:30px;background:#fa500f;color:#fff;font:700 clamp(26px,3vw,44px) var(--font);padding:22px 46px;box-shadow:0 8px 0 #b43a08;cursor:pointer}
#go0 small{font:600 18px var(--font);color:#ffe9c2}
#ctx{position:fixed;inset:0;z-index:3;display:flex;align-items:center;justify-content:center;pointer-events:none;background:rgba(60,170,195,.35);transition:opacity .4s}
#ctx.off{opacity:0}
#ctx .box{position:relative;background:var(--cream);border-radius:36px;width:min(900px,86vw);height:330px;margin-top:150px;box-shadow:0 10px 0 rgba(91,67,48,.2),0 24px 50px rgba(0,60,80,.25)}
#ctx .beat{position:absolute;inset:0;padding:26px 40px;text-align:center;opacity:0;transform:scale(.85) translateY(20px);transition:all .45s cubic-bezier(.2,1.5,.4,1)}
#ctx .beat.on{opacity:1;transform:none}
#ctx .ill{font-size:84px;line-height:1.1;letter-spacing:6px}
#ctx h2{font:700 clamp(28px,3.2vw,44px)/1.1 var(--font);margin:10px 0 10px}
#ctx h2 u{text-decoration-color:var(--o);text-decoration-thickness:6px}
#ctx p{font:600 clamp(18px,1.8vw,26px)/1.3 var(--font);color:var(--mut);margin:0}
#ctx p b{color:var(--o)}
#ctx .chip{font-size:20px}
#ctx .dots{position:absolute;left:0;right:0;bottom:16px;display:flex;gap:8px;justify-content:center}
#ctx .dots i{width:12px;height:12px;border-radius:9px;background:#e6d9c0;transition:all .3s}
#ctx .dots i.on{background:var(--o);width:34px}
#live{left:22px;bottom:22px;max-width:330px;font:500 15px/1.3 var(--font);transform:translateX(-130%);transition:transform .5s cubic-bezier(.2,1.4,.4,1);z-index:5}
#live.on{transform:none}
#live b{display:block;font:700 20px var(--font);color:var(--g)}
#live small{display:block;margin-top:4px;font:700 11px "Space Mono",monospace;color:var(--mut)}
/* ===== salle d'attente pilot\xE9e par l'animateur (?admin=cl\xE9) : lobby \u2192 intro \u2192 START \u2192 manches \u2192 Stop ===== */
#lobby{position:fixed;inset:0;z-index:80;display:flex;align-items:center;justify-content:center;background:rgba(18,13,29,.6);backdrop-filter:blur(4px);transition:opacity .35s}
body.idle #stake,body.idle #ctx,body.idle #vs,body.idle #res,body.idle #banner{display:none!important}
#lobby.hide{opacity:0;pointer-events:none}
#lobby .box{background:var(--cream);border-radius:40px;padding:34px 44px;display:flex;gap:44px;align-items:center;border:6px solid #fff;box-shadow:0 12px 0 rgba(91,67,48,.3),0 40px 90px rgba(0,0,0,.45);max-width:94vw;animation:pop .5s cubic-bezier(.2,1.6,.4,1)}
#lobby .l{max-width:560px;text-align:left}
#lobby .em{font-size:clamp(50px,6vw,90px);line-height:1}
#lobby h1{margin:8px 0 10px;font:700 clamp(40px,5.4vw,88px)/.95 var(--font);color:#fff;-webkit-text-stroke:3px var(--brown);paint-order:stroke fill;text-shadow:0 7px 0 var(--o)}
#lobby p{margin:0 0 20px;font:600 clamp(18px,1.8vw,28px)/1.3 var(--font);color:var(--mut)}
#lobby p b{color:var(--o)}
#lqr{width:clamp(230px,24vw,380px);aspect-ratio:1;background:#fff;padding:12px;border-radius:22px;box-shadow:0 6px 0 #eadfc8}
#lqr img,#lqr canvas{width:100%!important;height:100%!important;display:block}
#lobby .qrw{text-align:center;font:700 clamp(20px,2vw,30px) var(--font)}
#lobby .qrw small{display:block;font:600 14px "Space Mono",monospace;color:var(--mut);margin-top:6px}
.abtn{border:0;cursor:pointer;font:700 clamp(24px,2.6vw,40px) var(--font);color:#fff;background:var(--g);padding:18px 42px;border-radius:999px;box-shadow:0 7px 0 #2b7f40;position:relative}
.abtn::after{content:'';position:absolute;inset:-7px;border-radius:999px;border:4px solid var(--g);opacity:.6;animation:pulse 1.6s ease-out infinite;pointer-events:none}
.abtn:active{transform:translateY(4px);box-shadow:0 3px 0 #2b7f40}
.abtn.o{background:var(--o);box-shadow:0 7px 0 #b8380a}.abtn.o::after{border-color:var(--o)}
.wait{font:700 clamp(20px,2vw,30px) var(--font);color:var(--brown)}
.wait i{display:inline-block;animation:beat 1s infinite}
#crowd{position:fixed;left:22px;bottom:22px;z-index:85;background:var(--cream);border-radius:999px;padding:12px 24px 12px 18px;font:700 clamp(20px,2vw,32px)/1 var(--font);color:var(--brown);box-shadow:0 6px 0 rgba(91,67,48,.25),0 14px 30px rgba(0,0,0,.2);display:flex;align-items:center;gap:10px}
#crowd b{font-size:1.35em;color:var(--o);display:inline-block;min-width:1ch;text-align:center}
#crowd b.bump{animation:pop .45s cubic-bezier(.2,1.6,.4,1)}
#crowd small{font:600 .6em var(--font);color:var(--mut)}
#adm{position:fixed;right:22px;top:22px;z-index:96;display:none;gap:8px}
#adm.on{display:flex}
#adm button{border:0;cursor:pointer;font:700 15px var(--font);color:#fff;background:rgba(40,30,20,.55);padding:9px 14px;border-radius:999px;backdrop-filter:blur(4px)}
#adm button:hover{background:var(--r)}
/* la salle contre Mistral AI : votes du public par ville vs les 3 villes que l'IA choisirait */
#vs{left:18px;top:50%;width:min(320px,22vw);transform:translate(-130%,-50%);transition:transform .5s cubic-bezier(.2,1.4,.4,1);padding:14px 16px 12px}
#vs.on{transform:translate(0,-50%)}
#vs h3{margin:0 0 8px;font:700 18px/1.15 var(--font);display:flex;justify-content:space-between;gap:8px}
#vs h3 span{font:700 11px "Space Mono",monospace;color:var(--mut);align-self:center}
#vs .r{display:grid;grid-template-columns:5.6em 1fr 1.8em 1.6em;align-items:center;gap:6px;font:600 14px var(--font);padding:3px 0}
#vs .r .bar{height:12px;border-radius:9px;background:#efe5d0;overflow:hidden}
#vs .r .bar i{display:block;height:100%;background:var(--o);border-radius:9px;transition:width .5s}
#vs .r.top .bar i{background:var(--g)}
#vs .r b{text-align:right;font-weight:700}
#vs .r .ai{text-align:center;font-size:16px}
#vs .r .n{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#vs .ft{margin-top:8px;padding-top:8px;border-top:2px dashed #eadfc8;font:600 12px/1.35 var(--font);color:var(--mut)}
#vs .ft b{color:var(--brown)}
</style>
</head>
<body>
<canvas id="map"></canvas><div id="tip"></div>
<div id="bar"><i id="barfill" style="width:0"></i></div>
<div id="ctx"><div class="box">
  <div class="beat"><div class="ill">\u{1F3DD}\uFE0F\u26A1</div><h2>Next to every city: a <u>power gauge</u>.</h2><p>Gauge past the red line = <b>blackout</b>. Texas has its own grid: nobody can help.</p></div>
  <div class="beat"><div class="ill">\u{1F916}\u{1F4C8}</div><h2>Mistral AI predicts how full each gauge gets tomorrow.</h2><p><span class="chip r">\u{1F525} OVER</span> over the line &nbsp; <span class="chip y">\u{1F914} MAYBE</span> could go over</p></div>
  <div class="beat"><div class="ill">\u{1F4F1}\u{1F50B}\u{1F50B}\u{1F50B}</div><h2>You have 3 batteries: each pushes the line +8 %.</h2><p>Put them on \u{1F525} first, then \u{1F914}. <b>Beat the AI!</b></p></div>
  <div class="dots"><i></i><i></i><i></i></div>
</div></div>
<div class="card" id="live"></div>
<div id="stake"><div id="big">\u2014</div><div id="cd"></div>
  <div id="steps" hidden><span id="s1"></span><span id="s2"></span><span id="s3"></span></div><div id="alert" hidden></div></div>
<div class="card" id="clock"><b id="hh">\u2014</b><small id="hs">Timestral forecast</small></div>
<div class="card" id="qrp">
  <div class="t">\u{1F4F1} Scan to play</div>
  <div id="qr"></div>
  <div class="n"><span id="pl">0</span> joueurs \xB7 <span id="vt">0</span> votes</div>
  <input id="pub" title="URL publique du serveur (pour le QR)">
</div>
<button id="help" title="Comment jouer (touche H)">? Comment jouer</button>
<div id="intro"><div class="box">
  <span class="tag">Comment jouer \xB7 30 secondes</span>
  <h1>Emp\xEAche le Texas de s\u2019\xE9teindre \u26A1</h1>
  <p class="sub">Une vraie journ\xE9e de novembre 2026. L\u2019IA de Mistral a fait sa pr\xE9vision. \xC0 toi de jouer.</p>
  <div class="cards">
    <div class="ob"><div class="n">1</div><div class="ic">\u{1F440}</div><h3>Regarde la carte</h3>
      <p>Les villes marqu\xE9es risquent de <b>manquer de courant</b> demain.</p>
      <div class="ex"><span class="chip r">! RISQUE</span><span class="chip y">? peut-\xEAtre</span></div></div>
    <div class="ob"><div class="n">2</div><div class="ic">\u{1F4F1}\u{1F50B}</div><h3>Pose tes 3 batteries</h3>
      <p>Scanne le QR, puis <b>touche les villes en danger</b>. Chaque batterie leur donne +8 % de courant.</p>
      <div class="ex"><span class="chip k">20 secondes</span></div></div>
    <div class="ob"><div class="n">3</div><div class="ic">\u26A1\u{1F3C6}</div><h3>Verdict</h3>
      <p>La vraie journ\xE9e tombe. Les villes sans assez de courant <b>s\u2019\xE9teignent</b>. Fais mieux que l\u2019IA !</p>
      <div class="ex"><span class="chip g">SAUV\xC9E \u2713</span><span class="chip r">\u26A1 PANNE</span></div></div>
  </div>
  <div class="go"><div id="qr2"></div><small>Scanne maintenant avec ton t\xE9l\xE9phone pour \xEAtre pr\xEAt.</small><button id="start">C\u2019est parti !</button></div>
</div></div>
<div id="lobby" class="hide"><div class="box"><div class="l" id="lbl"></div><div class="qrw"><div id="lqr"></div>\u{1F4F1} Scan to join<small id="lurl"></small></div></div></div>
<div id="crowd">\u{1F465} <b id="onl">0</b> <span>players in<br><small id="onl2">scan the QR to join</small></span></div>
<div id="adm"><button id="aStop" title="Stop the game and go back to the lobby">\u23F9 Stop</button></div>
<div class="card" id="vs"><h3>\u{1F465} Room vs \u{1F916} AI <span>BATTERY VOTES</span></h3><div id="vsr"></div><div class="ft" id="vsf"></div></div>
<div class="card" id="usa"><canvas id="usac"></canvas><span id="src" hidden></span></div>
<div id="banner"><div class="ic" id="bi">\u26A1</div><h2 id="bh">\u2014</h2><p id="bp"></p></div>
<div class="card" id="res"><span class="tag" id="rl">Verdict</span><h2 id="rh">\u2014</h2><p id="rt"></p></div>

<script src="sim-days.js"><\/script>
<script src="sim-intro.js"><\/script>
<script>
(function(){
const $ = id => document.getElementById(id);
const TX = [[-103.04,36.5],[-100.0,36.5],[-100.0,34.56],[-99.7,34.4],[-99.4,34.45],[-99.2,34.33],[-98.95,34.2],[-98.6,34.15],[-98.1,34.13],[-97.95,33.88],[-97.6,33.9],[-97.2,33.75],[-96.9,33.95],[-96.6,33.85],[-96.4,33.75],[-96.0,33.85],[-95.5,33.88],[-95.2,33.95],[-94.8,33.75],[-94.48,33.64],[-94.04,33.55],
 [-94.04,33.0],[-94.04,31.99],[-93.8,31.6],[-93.55,31.2],[-93.6,30.6],[-93.72,30.1],[-93.84,29.7],[-94.4,29.55],[-94.75,29.35],[-95.1,29.1],[-95.5,28.8],[-96.2,28.5],[-96.8,28.15],[-97.0,27.85],[-97.25,27.5],[-97.38,27.0],[-97.4,26.5],[-97.15,25.95],
 [-97.5,25.88],[-97.7,26.03],[-98.3,26.2],[-99.1,26.5],[-99.3,26.9],[-99.5,27.5],[-99.85,27.8],[-100.3,28.3],[-100.6,28.9],[-100.8,29.3],[-101.4,29.77],[-102.0,29.8],[-102.4,29.78],[-102.7,29.6],[-102.9,29.2],[-103.15,28.98],[-103.5,29.15],[-103.8,29.3],
 [-104.3,29.5],[-104.5,29.65],[-104.7,30.2],[-105.0,30.7],[-105.6,31.1],[-106.0,31.4],[-106.53,31.78],[-106.62,32.0],[-103.06,32.0]];
/* reste des \xC9tats-Unis (48 \xC9tats, simplifi\xE9) et Mexique : d\xE9cor de fond */
const TXC=TX.slice(TX.findIndex(p=>p[0]===-93.84), TX.findIndex(p=>p[0]===-106.53)+1);
const USA=[[-124.7,48.4],[-122.8,49.0],[-95.15,49.0],[-94.8,49.3],[-94.6,48.7],[-91.4,48.05],[-89.6,48.0],[-84.8,46.5],[-82.5,45.3],[-82.4,43.0],[-83.1,42.0],[-79.0,42.8],[-79.0,43.3],[-76.3,44.2],[-74.7,45.0],[-71.5,45.0],[-70.0,46.7],[-69.2,47.45],[-67.8,47.1],[-67.0,44.8],
 [-70.6,43.1],[-70.8,42.2],[-70.0,41.7],[-71.9,41.3],[-73.9,40.6],[-74.1,39.7],[-75.0,38.9],[-75.9,37.0],[-75.5,35.6],[-76.5,34.7],[-78.0,33.9],[-79.2,33.2],[-80.9,32.0],[-81.4,30.7],[-81.3,29.9],[-80.6,28.4],[-80.0,26.7],[-80.4,25.2],[-81.1,25.1],[-81.8,26.1],[-82.6,27.5],[-82.8,28.6],[-83.7,29.9],[-84.5,30.0],[-85.4,29.7],[-86.5,30.4],[-88.0,30.5],[-89.4,30.2],[-89.6,29.2],[-90.2,29.1],[-91.3,29.3],[-92.3,29.6]]
 .concat(TXC,[[-108.2,31.78],[-108.2,31.33],[-111.07,31.33],[-114.8,32.5],[-117.1,32.5],[-117.3,33.2],[-118.4,33.8],[-120.6,34.6],[-120.6,35.2],[-121.9,36.6],[-122.5,37.8],[-123.7,38.9],[-123.8,39.8],[-124.4,40.4],[-124.2,41.8],[-124.5,42.8],[-124.0,44.6],[-123.9,46.2]]);
const MEX=[[-97.15,25.95],[-97.7,24.0],[-97.8,22.3],[-97.2,20.6],[-96.1,19.1],[-94.5,18.2],[-92.0,18.6],[-90.5,19.9],[-90.4,21.0],[-87.5,21.5],[-86.8,20.9],[-87.6,19.3],[-88.3,18.5],[-91.4,17.3],[-92.2,14.5],[-94.0,16.0],[-96.5,15.7],[-98.5,16.3],[-101.0,17.6],[-104.3,19.1],[-105.6,20.5],[-105.2,21.9],[-106.4,23.2],[-108.0,25.0],[-109.4,26.6],[-110.6,27.9],[-112.2,29.9],[-113.1,31.2],[-114.8,31.8],[-114.8,32.5],[-111.07,31.33],[-108.2,31.33],[-108.2,31.78]]
 .concat(TXC.slice(TXC.findIndex(p=>p[0]===-97.15)).reverse());
const STATELINES=[[[-109.05,31.33],[-109.05,41.0]],[[-114.05,37.0],[-94.62,37.0]],[[-103.0,36.5],[-103.0,37.0]],[[-100,36.5],[-94.43,36.5]],[[-94.62,37],[-94.43,35.4],[-94.48,33.64]],[[-94.04,33.0],[-91.15,33.0]],[[-91.6,31.0],[-89.73,31.0],[-89.6,30.2]],[[-91.15,33.0],[-91.2,32.0],[-91.6,31.0]],[[-90.3,35.0],[-88.2,35.0],[-85.6,35.0]],[[-95.3,40.0],[-102.05,40.0]],[[-102.05,37],[-102.05,41.0]],[[-89.6,36.5],[-89.5,33.0],[-88.4,30.4]],[[-94.62,37],[-94.62,39.1],[-95.3,40.0]]];
const NEIGH=[['NOUVEAU-MEXIQUE',-106.4,34.4],['OKLAHOMA',-97.2,35.4],['ARKANSAS',-92.4,34.9],['LOUISIANE',-92.2,31.1],['MISSISSIPPI',-89.9,32.6],['MEXIQUE',-102.6,26.9]];
const CITY = { NORTH:[-98.5,33.9,'Wichita Falls'], NCENT:[-97.0,32.8,'Dallas'], EAST:[-95.3,32.35,'Tyler'], FWEST:[-102.1,31.9,'Midland'],
  WEST:[-99.9,32.0,'Abilene'], SCENT:[-98.0,29.9,'Austin'], COAST:[-95.4,29.76,'Houston'], SOUTH:[-98.6,27.0,'Corpus Christi'] };
const LINKS = [['FWEST','WEST'],['WEST','NORTH'],['WEST','SCENT'],['NORTH','NCENT'],['NCENT','EAST'],['NCENT','SCENT'],['EAST','COAST'],['SCENT','COAST'],['SCENT','SOUTH'],['COAST','SOUTH']];
const ZIDS = Object.keys(CITY);

/* ---------- projection : Texas vu de haut, l\xE9g\xE8rement inclin\xE9 ---------- */
const KX=Math.cos(31*Math.PI/180), TILT=0.8;
const P0=(lon,lat)=>[(lon+99.8)*KX, -(lat-31.2)*TILT];
const unP=(X,Y)=>[X/KX-99.8, 31.2-Y/TILT];
function chaikin(p,n){ for(let k=0;k<n;k++){ const q=[]; for(let i=0;i<p.length;i++){ const a=p[i], b=p[(i+1)%p.length];
  q.push([a[0]*.75+b[0]*.25,a[1]*.75+b[1]*.25],[a[0]*.25+b[0]*.75,a[1]*.25+b[1]*.75]); } p=q; } return p; }
const ISL0=chaikin(TX.map(([a,b])=>P0(a,b)),1);
const BX=[Math.min(...ISL0.map(p=>p[0])),Math.max(...ISL0.map(p=>p[0]))], BY=[Math.min(...ISL0.map(p=>p[1])),Math.max(...ISL0.map(p=>p[1]))];
function inPoly(x,y,P){ let c=false; for(let i=0,j=P.length-1;i<P.length;j=i++){ const [xi,yi]=P[i],[xj,yj]=P[j];
  if(((yi>y)!==(yj>y)) && (x < (xj-xi)*(y-yi)/(yj-yi)+xi)) c=!c; } return c; }
function zoneAt(lon,lat){ let best=null,bd=1e9; for(const id in CITY){ const [x,y]=CITY[id]; const d=(x-lon)**2*0.7+(y-lat)**2; if(d<bd){bd=d;best=id;} } return best; }
function rng(a){ return ()=>{ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)), lerp=(a,b,t)=>a+(b-a)*t, ease=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2;

const cv=$('map'), ctx=cv.getContext('2d');
let W=0,H=0,DPR=1,SCL=80,CX=0,CY=0,D=16,U=4, ISL=[], island=null, cliffP=null, stat=null, bgc=null, masks={}, objs=[], links=[], cityS={}, waves=[], leaves=[];
const toS=(lon,lat)=>{ const [X,Y]=P0(lon,lat); return [CX+X*SCL, CY+Y*SCL]; };
const fromS=(x,y)=>unP((x-CX)/SCL,(y-CY)/SCL);

function resize(){
  DPR=Math.min(2,devicePixelRatio||1); W=innerWidth; H=innerHeight; cv.width=W*DPR; cv.height=H*DPR;
  SCL=Math.min(W*0.7/(BX[1]-BX[0]), H*0.8/(BY[1]-BY[0]));
  CX=W*0.52-(BX[0]+BX[1])/2*SCL; CY=H*0.555-(BY[0]+BY[1])/2*SCL; D=Math.max(10,SCL*0.2); U=SCL/17;
  ISL=ISL0.map(([X,Y])=>[CX+X*SCL,CY+Y*SCL]);
  island=new Path2D(); ISL.forEach(([x,y],i)=>i?island.lineTo(x,y):island.moveTo(x,y)); island.closePath();
  for(const id of ZIDS) cityS[id]=toS(CITY[id][0],CITY[id][1]);
  buildMasks(); buildObjects(); buildStatic(); buildBg(); drawUsa();
  const r=rng(3); waves=[]; for(let i=0;i<70;i++) waves.push({x:r()*W,y:r()*H,p:r()*6,s:.4+r()*.8});
  leaves=[]; for(let i=0;i<26;i++) leaves.push({x:r()*W,y:r()*H,p:r()*6,c:r()<.5?'#7cc35a':'#e8c95a'});
}

/* ---------- masques des 8 zones (pour teinter une zone enti\xE8re : alerte / panne) ---------- */
const G=4; let gw=0,gh=0,zgrid=null;
function buildMasks(){
  gw=Math.ceil(W/G); gh=Math.ceil(H/G); zgrid=new Int8Array(gw*gh).fill(-1);
  const x0=Math.floor(Math.min(...ISL.map(p=>p[0]))/G), x1=Math.ceil(Math.max(...ISL.map(p=>p[0]))/G), y0=Math.floor(Math.min(...ISL.map(p=>p[1]))/G), y1=Math.ceil(Math.max(...ISL.map(p=>p[1]))/G);
  for(let j=Math.max(0,y0);j<Math.min(gh,y1);j++) for(let i=Math.max(0,x0);i<Math.min(gw,x1);i++){ const x=i*G+G/2, y=j*G+G/2;
    if(inPoly(x,y,ISL)){ const [lo,la]=fromS(x,y); zgrid[j*gw+i]=ZIDS.indexOf(zoneAt(lo,la)); } }
  const mk=(zi,rgb)=>{ const c=document.createElement('canvas'); c.width=gw; c.height=gh; const g=c.getContext('2d'), im=g.createImageData(gw,gh);
    for(let k=0;k<zgrid.length;k++) if(zgrid[k]===zi){ im.data[k*4]=rgb[0]; im.data[k*4+1]=rgb[1]; im.data[k*4+2]=rgb[2]; im.data[k*4+3]=255; }
    g.putImageData(im,0,0); return c; };
  masks={}; ZIDS.forEach((id,zi)=>{ masks[id]={dark:mk(zi,[27,32,66]), alert:mk(zi,[255,120,30]), ok:mk(zi,[80,220,120])}; });
}
const zoneOfS=(x,y)=>{ const i=Math.floor(x/G), j=Math.floor(y/G); if(i<0||j<0||i>=gw||j>=gh) return null; const z=zgrid[j*gw+i]; return z<0?null:ZIDS[z]; };

/* ---------- d\xE9cor : maisons, tours, \xE9oliennes, panneaux solaires, derricks, arbres, pyl\xF4nes ---------- */
function buildObjects(){
  const r=rng(11); objs=[]; links=[];
  const ROOF=['#e8665a','#5aa0e8','#f2b84b','#9b7be0','#5cc2a0','#ef8fb0'];
  const NH={NCENT:7,COAST:7,SCENT:6,SOUTH:4,NORTH:4,EAST:4,WEST:4,FWEST:4};
  for(const id of ZIDS){ const [cx,cy]=cityS[id];
    for(let k=0;k<NH[id];k++){ const a=k*2.4+r(), d=U*(2.2+k*0.9); objs.push({t:'house',x:cx+Math.cos(a)*d*1.3,y:cy+Math.sin(a)*d*0.8,z:id,roof:ROOF[(k+id.length)%ROOF.length],s:.85+r()*.3}); }
    if(id==='NCENT'||id==='COAST'){ objs.push({t:'tower',x:cx-U*1.2,y:cy-U*.6,z:id,h:U*7}); objs.push({t:'tower',x:cx+U*1.6,y:cy-U*.2,z:id,h:U*5}); } }
  const pick=(zid,n,minD)=>{ const out=[]; let tries=0; while(out.length<n&&tries++<4000){ const [cx,cy]=cityS[zid], x=cx+(r()-.5)*SCL*2.6, y=cy+(r()-.5)*SCL*2;
      if(zoneOfS(x,y)!==zid||!inPoly(x,y,ISL)) continue; if(Math.hypot(x-cx,y-cy)<U*9) continue;
      if(objs.concat(out).some(o=>Math.hypot(o.x-x,o.y-y)<minD)) continue; out.push({x,y}); } return out; };
  const add=(zid,n,t,minD,extra)=>pick(zid,n,minD).forEach(p=>objs.push(Object.assign({t,x:p.x,y:p.y,z:zid,ph:r()*6},extra||{})));
  add('WEST',8,'turb',U*4); add('FWEST',6,'turb',U*4); add('NORTH',5,'turb',U*4); add('SOUTH',3,'turb',U*4);
  add('FWEST',2,'solar',U*6); add('SCENT',2,'solar',U*6); add('SOUTH',2,'solar',U*6); add('COAST',1,'solar',U*6);
  add('FWEST',3,'pump',U*4);
  for(let k=0;k<260;k++){ const x=CX+(BX[0]+r()*(BX[1]-BX[0]))*SCL, y=CY+(BY[0]+r()*(BY[1]-BY[0]))*SCL; if(!inPoly(x,y,ISL)) continue;
    let near=false; for(const p of ISL){ if(Math.hypot(p[0]-x,p[1]-y)<U*3.5){near=true;break;} } if(near) continue;
    const [lo]=fromS(x,y); if(r()>(lo+106)/12+.1) continue;
    if(ZIDS.some(id=>Math.hypot(cityS[id][0]-x,cityS[id][1]-y)<U*8)) continue; if(objs.some(o=>Math.hypot(o.x-x,o.y-y)<U*2.6)) continue;
    objs.push({t: lo<-101.3?'cactus':'tree', x,y,z:zoneOfS(x,y),s:.8+r()*.5}); }
  for(const [a,b] of LINKS){ const [ax,ay]=cityS[a],[bx,by]=cityS[b], L=Math.hypot(bx-ax,by-ay), n=Math.max(1,Math.round(L/(U*11))), pts=[[ax,ay-U*1.5]];
    for(let k=1;k<n;k++){ const t=k/n, x=lerp(ax,bx,t), y=lerp(ay,by,t); objs.push({t:'pylon',x,y,z:zoneOfS(x,y)}); pts.push([x,y-U*3.4]); }
    pts.push([bx,by-U*1.5]); links.push({a,b,pts,ph:r()}); }
}


/* ---------- arri\xE8re-plan : le reste de l'Am\xE9rique, plat et p\xE2le ; le Texas en relief au milieu ---------- */
function polyPath(P,f){ const q=new Path2D(); P.forEach(([a,b],i)=>{ const [x,y]=f(a,b); i?q.lineTo(x,y):q.moveTo(x,y); }); q.closePath(); return q; }
function buildBg(){
  const m=1.5; bgc=document.createElement('canvas'); bgc.width=W*m*DPR; bgc.height=H*m*DPR; const g=bgc.getContext('2d'); g.scale(DPR,DPR); g.translate(W*(m-1)/2,H*(m-1)/2);
  const us=polyPath(USA,toS), mx=polyPath(MEX,toS);
  g.save(); g.translate(0,U*1.2); g.fillStyle='rgba(30,100,120,.18)'; g.fill(us); g.fill(mx); g.restore();
  g.fillStyle='#e4dcbc'; g.fill(us); g.fillStyle='#ead6b8'; g.fill(mx);
  g.save(); g.clip(us); const r=rng(9); g.fillStyle='rgba(120,140,80,.16)';
  for(let k=0;k<500;k++){ const x=r()*W*m-W*(m-1)/2, y=r()*H*m-H*(m-1)/2; g.beginPath(); g.arc(x,y,U*(.5+r()*.9),0,7); g.fill(); } g.restore();
  g.lineWidth=2; g.strokeStyle='rgba(255,255,255,.45)'; g.stroke(us); g.stroke(mx);
  g.setLineDash([U*1.2,U*1.2]); g.lineWidth=1.5; g.strokeStyle='rgba(140,120,90,.35)';
  for(const L of STATELINES){ g.beginPath(); L.forEach(([a,b],i)=>{ const [x,y]=toS(a,b); i?g.lineTo(x,y):g.moveTo(x,y); }); g.stroke(); }
  g.setLineDash([]);
  g.textAlign='center'; g.textBaseline='middle';
  for(const [t,a,b] of NEIGH){ const [x,y]=toS(a,b); g.font=\`600 \${Math.round(U*2.3)}px Fredoka, sans-serif\`; g.fillStyle= t==='MEXIQUE'?'rgba(150,100,60,.45)':'rgba(110,90,60,.42)';
    if(g.letterSpacing!==undefined) g.letterSpacing=\`\${Math.round(U*.5)}px\`; g.fillText(t,x,y); }
  const [gx,gy]=toS(-92.6,27.6); g.font=\`italic 500 \${Math.round(U*2.6)}px Fredoka, sans-serif\`; g.fillStyle='rgba(255,255,255,.75)'; g.fillText('Golfe du Mexique',gx,gy);
}
/* mini-carte : les \xC9tats-Unis entiers, le Texas en orange */
function drawUsa(){ const c=$('usac'); if(!c) return; const w=200,h=124,d=Math.min(2,devicePixelRatio||1); c.width=w*d; c.height=h*d; const g=c.getContext('2d'); g.scale(d,d);
  const k=Math.cos(38*Math.PI/180), sx=(w-16)/((125.5-66.5)*k), sy=sx, f=(a,b)=>[8+(a+125.5)*k*sx, 8+(49.6-b)*sy*1.0];
  g.fillStyle='#d8ecf0'; g.beginPath(); g.roundRect(0,0,w,h,12); g.fill();
  g.fillStyle='#e4dcbc'; g.fill(polyPath(USA,f)); g.fillStyle='#ead6b8'; g.fill(polyPath(MEX,f));
  g.strokeStyle='#fff'; g.lineWidth=1; g.stroke(polyPath(USA,f));
  const tx=polyPath(TX,f); g.fillStyle='#fa500f'; g.fill(tx); g.strokeStyle='#fff'; g.lineWidth=1.5; g.stroke(tx);
  g.font='700 11px "Space Mono", monospace'; g.fillStyle='#8a7a66'; g.textAlign='left'; g.fillText('USA',12,h-10);
  const [x,y]=f(-99.5,31.3); g.fillStyle='#fff'; g.font='700 9px "Space Mono", monospace'; g.textAlign='center'; g.fillText('TX',x,y+3); }

/* ---------- fond fixe : \xEEle, falaise, plage, herbe, fronti\xE8res des zones ---------- */
function buildStatic(){
  stat=document.createElement('canvas'); stat.width=W*DPR; stat.height=H*DPR; const g=stat.getContext('2d'); g.scale(DPR,DPR);
  g.save(); g.filter='blur(12px)'; g.translate(8,D+12); g.fillStyle='rgba(20,80,100,.35)'; g.fill(island); g.restore();
  for(let i=Math.round(D);i>=1;i--){ g.save(); g.translate(0,i); g.fillStyle= i>D*0.62?'#a8744a': i>D*0.3?'#c08b5c':'#d39d6a'; g.fill(island); g.restore(); }
  const gr=g.createLinearGradient(ISL.reduce((m,p)=>Math.min(m,p[0]),1e9),0,ISL.reduce((m,p)=>Math.max(m,p[0]),0),0);
  gr.addColorStop(0,'#c6d374'); gr.addColorStop(.3,'#a6d368'); gr.addColorStop(.65,'#86ca5e'); gr.addColorStop(1,'#6fbf58');
  g.fillStyle=gr; g.fill(island);
  g.save(); g.clip(island);
  const r=rng(5);
  for(let k=0;k<1400;k++){ const x=r()*W, y=r()*H; if(!inPoly(x,y,ISL)) continue; g.strokeStyle='rgba(50,110,40,.28)'; g.lineWidth=1.3; g.beginPath(); g.moveTo(x-2.5,y-2); g.lineTo(x-1,y+1); g.lineTo(x,y-1.5); g.lineTo(x+1,y+1); g.lineTo(x+2.5,y-2); g.stroke(); }
  for(let k=0;k<160;k++){ const x=r()*W, y=r()*H; if(!inPoly(x,y,ISL)) continue; g.fillStyle=['#fff','#ffd6e6','#fff3a0'][k%3]; g.beginPath(); g.arc(x,y,1.6,0,7); g.fill(); }
  for(let j=0;j<gh-1;j++) for(let i=0;i<gw-1;i++){ const a=zgrid[j*gw+i]; if(a<0) continue; const b=zgrid[j*gw+i+1], c=zgrid[(j+1)*gw+i];
    if(((b>=0&&b!==a)||(c>=0&&c!==a)) && (i+j)%3===0){ g.fillStyle='rgba(255,255,255,.7)'; g.beginPath(); g.arc(i*G+G,j*G+G,1.7,0,7); g.fill(); } }
  g.lineWidth=U*3.4; g.strokeStyle='#f6e2a4'; g.stroke(island);
  g.lineWidth=U*1.2; g.strokeStyle='#fbefc8'; g.stroke(island);
  g.restore();
  g.lineWidth=2; g.strokeStyle='rgba(255,255,255,.55)'; g.stroke(island);
}

/* ---------- petits dessins ---------- */
function shadow(x,y,rx,ry){ ctx.fillStyle='rgba(30,60,30,.22)'; ctx.beginPath(); ctx.ellipse(x,y,rx,ry,0,0,7); ctx.fill(); }
function rrect(x,y,w,h,r){ ctx.beginPath(); ctx.roundRect(x,y,w,h,r); }
function house(o,lit,t){ const s=U*o.s, x=o.x, y=o.y; shadow(x+s*.4,y+s*.2,s*2.1,s*.8);
  ctx.fillStyle='#fff3dc'; rrect(x-s*1.5,y-s*2.2,s*3,s*2.2,s*.4); ctx.fill();
  ctx.fillStyle=o.roof; ctx.beginPath(); ctx.moveTo(x-s*1.95,y-s*2); ctx.quadraticCurveTo(x,y-s*4.4,x+s*1.95,y-s*2); ctx.closePath(); ctx.fill();
  ctx.fillStyle='rgba(255,255,255,.3)'; ctx.beginPath(); ctx.ellipse(x-s*.5,y-s*3,s*.6,s*.25,-.4,0,7); ctx.fill();
  ctx.fillStyle= lit ? '#ffd23f' : '#3a3f5c'; rrect(x-s*.9,y-s*1.6,s*.8,s*.75,s*.15); ctx.fill(); rrect(x+s*.15,y-s*1.6,s*.8,s*.75,s*.15); ctx.fill();
  if(lit){ ctx.fillStyle='rgba(255,220,90,.25)'; ctx.beginPath(); ctx.arc(x,y-s*1.2,s*1.8,0,7); ctx.fill(); }
  ctx.fillStyle='#b0794c'; rrect(x-s*.3,y-s*.8,s*.6,s*.8,s*.2); ctx.fill(); }
function tower(o,lit){ const w=U*2, x=o.x, y=o.y, h=o.h; shadow(x+w*.5,y,w*1.3,w*.45);
  ctx.fillStyle='#cfe3f0'; rrect(x-w/2,y-h,w,h,w*.3); ctx.fill(); ctx.fillStyle='#a9c6da'; rrect(x+w*.1,y-h,w*.4,h,w*.2); ctx.fill();
  ctx.fillStyle= lit?'#ffd23f':'#3a3f5c'; for(let k=1;k<h/(U*1.3);k++){ ctx.fillRect(x-w*.3,y-h+k*U*1.3,w*.22,U*.5); ctx.fillRect(x+w*.08,y-h+k*U*1.3,w*.22,U*.5); } }
function tree(o){ const s=U*o.s, x=o.x, y=o.y; shadow(x+s*.3,y,s*1.6,s*.6); ctx.fillStyle='#9a6a42'; rrect(x-s*.25,y-s*1.4,s*.5,s*1.4,s*.2); ctx.fill();
  ctx.fillStyle='#3f9a46'; ctx.beginPath(); ctx.arc(x,y-s*2.2,s*1.45,0,7); ctx.fill();
  ctx.fillStyle='#57b85a'; ctx.beginPath(); ctx.arc(x-s*.25,y-s*2.5,s*1.1,0,7); ctx.fill();
  ctx.fillStyle='rgba(255,255,255,.35)'; ctx.beginPath(); ctx.arc(x-s*.6,y-s*2.95,s*.35,0,7); ctx.fill(); }
function cactus(o){ const s=U*o.s, x=o.x, y=o.y; shadow(x+s*.3,y,s*1.1,s*.4); ctx.fillStyle='#4fa765';
  rrect(x-s*.4,y-s*2.6,s*.8,s*2.6,s*.4); ctx.fill(); rrect(x-s*1.2,y-s*1.9,s*.55,s*1.1,s*.28); ctx.fill(); rrect(x+s*.65,y-s*2.2,s*.55,s*1.2,s*.28); ctx.fill();
  ctx.fillStyle='rgba(255,255,255,.3)'; ctx.fillRect(x-s*.2,y-s*2.3,s*.15,s*1.8); }
function turb(o,ang){ const x=o.x, y=o.y, h=U*6; shadow(x+U,y,U*1.4,U*.5); ctx.strokeStyle='#f4f6f8'; ctx.lineWidth=U*.55; ctx.lineCap='round';
  ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x,y-h); ctx.stroke(); ctx.strokeStyle='#ffffff'; ctx.lineWidth=U*.5;
  for(let k=0;k<3;k++){ const a=ang+k*2.094; ctx.beginPath(); ctx.moveTo(x,y-h); ctx.lineTo(x+Math.cos(a)*U*3.4,y-h+Math.sin(a)*U*3.4); ctx.stroke(); }
  ctx.fillStyle='#dfe6ec'; ctx.beginPath(); ctx.arc(x,y-h,U*.55,0,7); ctx.fill(); ctx.lineCap='butt'; }
function solar(o,dim,t){ const x=o.x, y=o.y, w=U*2.2, h=U*1.3;
  for(let i=0;i<3;i++) for(let j=0;j<2;j++){ const px=x+(i-1)*w*1.15+j*U*.6, py=y+(j-.5)*h*1.4; shadow(px+U*.4,py+U*.4,w*.55,h*.3);
    ctx.fillStyle= dim?'#4d5b7c':'#3b7fd6'; ctx.beginPath(); ctx.moveTo(px-w/2,py); ctx.lineTo(px+w/2,py); ctx.lineTo(px+w/2+U*.4,py-h); ctx.lineTo(px-w/2+U*.4,py-h); ctx.closePath(); ctx.fill();
    ctx.strokeStyle='rgba(255,255,255,.35)'; ctx.lineWidth=1; ctx.beginPath(); ctx.moveTo(px+U*.2,py); ctx.lineTo(px+U*.6,py-h); ctx.stroke();
    if(!dim && Math.sin(t/400+i+j*2+o.ph)>.92){ ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(px,py-h*.6,U*.35,0,7); ctx.fill(); } } }
function pump(o,t){ const x=o.x, y=o.y, a=Math.sin(t/500+o.ph)*.35; shadow(x,y,U*1.6,U*.5); ctx.strokeStyle='#5b4a3a'; ctx.lineWidth=U*.45; ctx.lineCap='round';
  ctx.beginPath(); ctx.moveTo(x-U,y); ctx.lineTo(x,y-U*2.2); ctx.lineTo(x+U,y); ctx.stroke();
  ctx.strokeStyle='#e0703a'; ctx.lineWidth=U*.6; ctx.beginPath(); ctx.moveTo(x-Math.cos(a)*U*2,y-U*2.2-Math.sin(a)*U*2); ctx.lineTo(x+Math.cos(a)*U*2,y-U*2.2+Math.sin(a)*U*2); ctx.stroke(); ctx.lineCap='butt'; }
function pylon(o){ const x=o.x, y=o.y, h=U*3.4; shadow(x+U*.5,y,U*.9,U*.3); ctx.strokeStyle='#8b8f99'; ctx.lineWidth=Math.max(1,U*.3);
  ctx.beginPath(); ctx.moveTo(x-U*.7,y); ctx.lineTo(x,y-h); ctx.lineTo(x+U*.7,y); ctx.moveTo(x-U*.9,y-h*.75); ctx.lineTo(x+U*.9,y-h*.75); ctx.stroke(); }
function bubbleSize(txt,big){ ctx.font=\`700 \${big?Math.max(14,U*3.6):Math.max(12,U*2.9)}px Fredoka, system-ui\`; return [ctx.measureText(txt).width+U*3.2, big?Math.max(26,U*6.4):Math.max(22,U*5)]; }
function bubble(x,y,txt,bg,fg,big){ ctx.font=\`700 \${big?Math.max(14,U*3.6):Math.max(12,U*2.9)}px Fredoka, system-ui\`; const w=ctx.measureText(txt).width+U*3.2, h=big?Math.max(26,U*6.4):Math.max(22,U*5);
  ctx.fillStyle='rgba(60,40,20,.25)'; rrect(x-w/2,y-h+3,w,h,h/2); ctx.fill();
  ctx.fillStyle=bg; rrect(x-w/2,y-h,w,h,h/2); ctx.fill(); ctx.beginPath(); ctx.moveTo(x-U,y-1); ctx.lineTo(x+U,y-1); ctx.lineTo(x,y+U*1.2); ctx.fill();
  ctx.fillStyle=fg; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(txt,x,y-h/2+1); }
function pillC(x,y,txt,bg){ ctx.font=\`700 \${Math.max(10,U*2.1)}px Fredoka, system-ui\`; const w=ctx.measureText(txt).width+U*1.8, h=Math.max(16,U*3.4);
  ctx.fillStyle=bg; rrect(x-w/2,y-h/2,w,h,h/2); ctx.fill(); ctx.fillStyle='#fff'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(txt,x,y+1); }
function pill(x,y,txt){ ctx.font=\`600 \${Math.max(12,U*2.7)}px Fredoka, system-ui\`; const w=ctx.measureText(txt).width+U*2.6, h=Math.max(20,U*4.4);
  ctx.fillStyle='rgba(91,67,48,.2)'; rrect(x-w/2,y+2,w,h,h/2); ctx.fill(); ctx.fillStyle='#fffaf0'; rrect(x-w/2,y,w,h,h/2); ctx.fill();
  ctx.fillStyle='#6b4e2e'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(txt,x,y+h/2+1); }

/* ---------- particules (\xE9tincelles, fum\xE9e, confettis) ---------- */
let parts=[];
function burst(x,y,kind){ const n=kind==='spark'?26:kind==='smoke'?8:22;
  for(let i=0;i<n;i++){ const a=Math.random()*6.28, v=kind==='smoke'?.3+Math.random()*.4:1.5+Math.random()*3.5;
    parts.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-(kind==='smoke'?.8:1.5),life:0,max:kind==='smoke'?90+Math.random()*60:35+Math.random()*25,k:kind,
      c:kind==='spark'?(Math.random()<.5?'#fff3a0':'#ffb020'):kind==='conf'?['#5cd27a','#ffd23f','#5aa0e8','#ef8fb0'][i%4]:'#59606e'}); } }
function drawParts(){ parts=parts.filter(p=>p.life<p.max);
  for(const p of parts){ p.life++; p.x+=p.vx; p.y+=p.vy; const f=1-p.life/p.max;
    if(p.k==='spark'){ p.vy+=.12; ctx.strokeStyle=p.c; ctx.globalAlpha=f; ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(p.x,p.y); ctx.lineTo(p.x-p.vx*2,p.y-p.vy*2); ctx.stroke(); }
    else if(p.k==='smoke'){ p.vx*=.98; ctx.fillStyle=p.c; ctx.globalAlpha=f*.45; ctx.beginPath(); ctx.arc(p.x,p.y,U*(1+2*(1-f)),0,7); ctx.fill(); }
    else { p.vy+=.08; p.vx*=.98; ctx.fillStyle=p.c; ctx.globalAlpha=f; ctx.fillRect(p.x,p.y,U*.8,U*.5); } }
  ctx.globalAlpha=1; }

/* ---------- jeu : 30 s par manche, sur de vraies journ\xE9es du Texas ----------
   Timestral (Mistral) pr\xE9voit la pointe de demain dans chaque zone (m\xE9diane + fourchette q10\u2013q90).
   La salle a 3 r\xE9serves (+8 % de capacit\xE9 chacune) \xE0 poser depuis le t\xE9l\xE9phone. Puis la vraie journ\xE9e se joue :
   une zone dont la vraie pointe d\xE9passe sa capacit\xE9 (+ r\xE9serve \xE9ventuelle) s'\xE9teint. On compare au choix de l'IA seule. */
const DAYS=window.SimDays.days, DUR={vote:10, reveal:35, next:50}, NRES=3, RES=0.08;
let round=0, t0=performance.now(), phase='calm', day=null, Z={}, aiPick=[], pick=[], counts={}, players=0, fails=[], aiFails=[], popAt={}, popped={}, dropAt={}, shakeT=-1e9, flashT=-1e9, hover=null;
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const fmtDate=d=>{ const [y,m,dd]=d.split('-'); return \`\${+dd} \${MON[+m-1]} \${y}\`; };
function loadDay(i,d){ day=d||DAYS[i%DAYS.length]; Z={};
  for(const z of ZIDS){ const q=day.zones[z]; Z[z]={m:q.m/q.cap, lo:q.q10/q.cap, hi:q.q90/q.cap, a:q.a/q.cap, raw:q}; }
  aiPick=ZIDS.slice().sort((a,b)=>Z[b].hi-Z[a].hi).slice(0,NRES); }
/* Vraies pr\xE9visions servies par le serveur de l'\xE9quipe (/api/grid/day, ClickHouse) ; sinon copie locale sim-days.js. */
const MAPZ={COAST:'COAST',EAST:'EAST',FAR_WEST:'FWEST',NORTH:'NORTH',NORTH_C:'NCENT',SOUTHERN:'SOUTH',SOUTH_C:'SCENT',WEST:'WEST'};
let gridLive=false;
async function liveGrid(){ let ok=0;
  for(const d of DAYS){ const j=await api(\`api/grid/day?date=\${d.date}&dataset=ercot_eia\`); if(!j || !j.zones) continue; const zs={};
    for(const z of j.zones){ const id=MAPZ[z.zone], f=z.forecast||{}, mx=a=>Math.round(Math.max(...(a||[]).filter(v=>v!=null)));
      if(!id || !z.capacity_mw || !f.median || !z.actual) continue; zs[id]={cap:Math.round(z.capacity_mw),a:mx(z.actual.value),m:mx(f.median),q10:mx(f.q10),q90:mx(f.q90)}; }
    if(Object.keys(zs).length===8){ d.zones=zs; d.model=j.zones[0].model_id; ok++; } }
  gridLive= ok===DAYS.length; if($('src')) $('src').textContent= gridLive ? 'live from the team server (/api/grid, ClickHouse)' : 'local copy of the server data'; }
const risky=()=>ZIDS.filter(z=>Z[z].m>=.99);   // risque probable : la m\xE9diane touche la capacit\xE9
const maybe=z=>Z[z].hi>1 && Z[z].m<.99;          // risque possible : seule la fourchette haute d\xE9passe
const holds=(z,p)=>Z[z].a<=1+(p.includes(z)?RES:0);
function crowdPick(){ const v=ZIDS.filter(z=>(counts[z]||0)>0).sort((a,b)=>(counts[b]-counts[a])||(Z[b].hi-Z[a].hi)); return v.slice(0,NRES); }
const api=(p,b)=>fetch(p,b?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}:{cache:'no-store'}).then(r=>r.json()).catch(()=>null);
let srv=null;   // l'horloge de la partie est tenue par le serveur (sim_server.py) : l'\xE9cran la suit
function say(h,c){ const e=$('big'); if(e.dataset.h===h) return; e.dataset.h=h; e.innerHTML=h; e.className=c||''; e.style.animation='none'; void e.offsetWidth; e.style.animation=''; }
function setSteps(n){ ['s1','s2','s3'].forEach((id,i)=>$(id).classList.toggle('on',i+1===n)); }
const names=l=>l.map(z=>CITY[z][2]).join(', ');
function startRound(){ counts={}; players=0; pick=[]; fails=[]; aiFails=[]; popAt={}; popped={}; dropAt={}; t0=performance.now(); phase='calm';
  setSteps(1); $('res').classList.remove('on'); drawVs();
  say('\u{1F52E} How it works'); }
/* se caler sur la manche du serveur (m\xEAme journ\xE9e, m\xEAme seconde) */
let liveOn=0;
function applyLive(r){ const L=r&&r.live; if(!L || !L.ok || L.date!==day.date || liveOn===r.round || phase==='reveal') return; liveOn=r.round;
  loadDay(0,{...day,zones:L.zones,model:L.model}); const b=$('live'); b.innerHTML=\`<b>\u26A1 Pr\xE9vision en direct</b>Timestral (Mistral) vient de calculer cette journ\xE9e<small>\${L.rows||192} heures \xB7 \${String(L.seconds).slice(0,3).replace('.',',')} s \xB7 \${L.run_id}</small>\`; b.classList.add('on'); }
function follow(r){ if(!r || !r.t0) return; setMode(r); if(r.mode && r.mode!=='play') return; applyLive(r); const off=performance.now()-(r.now-r.t0)*1000;
  if(r.round===round){ if(Math.abs(off-t0)>400) t0=off; return; }
  const di=DAYS.findIndex(d=>d.date===r.scenario); if(di<0) return; round=r.round; loadDay(di); startRound(); t0=off; $('live').classList.remove('on'); applyLive(r); }
function strike(){ phase='vote'; setSteps(2); shakeT=performance.now(); flashT=shakeT; const r=risky();
  $('bi').textContent= r.length>=4?'\u{1F6A8}':'\u26A1'; $('bh').textContent= r.length ? \`\${r.length} cit\${r.length>1?'ies':'y'} over the line!\` : 'Quiet day\u2026 ?';
  $('bp').innerHTML= \`\u{1F4F1} Grab your phone and place your <b>\${NRES} batteries \u{1F50B}</b>\`;
  $('banner').classList.add('on'); setTimeout(()=>{ $('banner').classList.remove('on'); },2800); drawVs();
  say('\u{1F4F1} Scan &amp; TAP the cities near the red line \u{1F50B}');
}
function reveal(){ phase='reveal'; setSteps(3); say('\u26A1 The real day\u2026'); $('alert').innerHTML=\`\u26A1 <b>The real day hits\u2026</b><br>Cities past their line go dark.\`; if(!pick.length) pick=aiPick.slice();
  fails=ZIDS.filter(z=>!holds(z,pick)); aiFails=ZIDS.filter(z=>!holds(z,aiPick)); drawVs();
  const order=ZIDS.slice().sort((a,b)=>cityS[a][0]-cityS[b][0]); order.forEach((z,i)=>popAt[z]=DUR.reveal+2.2+i*.35);
}
function showResult(){ const n=fails.length, crowd=players>0;
  $('rl').textContent='Verdict \xB7 '+fmtDate(day.date);
  $('rh').innerHTML = n===0 ? '\u2728 Texas holds!' : \`\u26A1 \${n} cit\${n>1?'ies':'y'} in the dark\`; $('rh').style.color = n===0 ? '#3fae5a' : '#e2402b';
  const a=aiFails.length;
  $('rt').innerHTML = crowd
    ? \`<div class="score"><div><small>The room</small><b>\${n}</b> \u26A1</div><div class="vs">VS</div><div><small>Mistral AI</small><b>\${a}</b> \u26A1</div></div>\${n<a?'\u{1F3C6} The room beats the AI!':n===a?'\u{1F91D} Tie with the AI.':'\u{1F916} The AI did better this te fois.'}\`
    : \`Nobody played: the AI placed the batteries alone.<br>\u{1F4F1} Scan the QR to beat it next day!\`;
  $('alert').innerHTML= n===0 ? \`\u2728 <b>All of Texas held!</b><br>Next day in a moment.\` : \`\u26A1 <b>\${n} cit\${n>1?'ies':'y'} in the dark.</b><br>Next day in a moment.\`;
  say(n===0?'\u2728 TEXAS HOLDS!':\`\u{1F4A5} \${n}&nbsp;CIT\${n>1?'IES':'Y'} IN THE DARK\`, n===0?'g':'r');
  $('res').classList.add('on'); }
function tick(now){ const s=(now-t0)/1000; if(phase==='idle') return 0;
  if(phase==='calm' && s>=DUR.vote) strike();
  else if(phase==='vote' && s>=DUR.reveal) reveal();
  if(phase==='reveal' && s>=DUR.reveal+2.2+8*.35+.5 && !$('res').classList.contains('on')) showResult();
  { const on=phase==='calm', k=on?Math.min(2,Math.floor(s/(DUR.vote/3))):-1; $('ctx').classList.toggle('off',!on);
    document.querySelectorAll('#ctx .beat').forEach((b,i)=>b.classList.toggle('on',i===k)); document.querySelectorAll('#ctx .dots i').forEach((b,i)=>b.classList.toggle('on',i===k)); }
  { const cd=$('cd'), L= phase==='calm'?DUR.vote-s : phase==='vote'?DUR.reveal-s : -1;
    cd.textContent= L>0? Math.ceil(L) : ''; cd.classList.toggle('hurry', phase==='vote' && L<=5 && L>0); }
  $('barfill').style.width=(100-Math.min(100,s/DUR.next*100))+'%';
  $('hh').textContent=fmtDate(day.date).replace(/ 20\\d\\d$/,'').toUpperCase();
  $('hs').textContent= phase==='calm'?'Mistral AI forecast' : phase==='vote'?\`\u23F1 \${Math.max(0,Math.ceil(DUR.reveal-s))} s to place your batteries\` : s<DUR.reveal+2.2?'The real day plays out\u2026':'Real ERCOT data';
  for(const z in popAt){ if(!popped[z] && s>=popAt[z]){ popped[z]=now; const [x,y]=cityS[z];
    if(fails.includes(z)){ shakeT=now; burst(x,y-U*3,'spark'); burst(x,y-U*2,'smoke'); } else if(pick.includes(z)||Z[z].a>1) burst(x,y-U*6,'conf'); } }
  return s; }
async function pollVotes(){ const v=await api('api/votes'); if(!v) return; $('pl').textContent=v.players; $('vt').textContent=v.votes;
  if(phase!=='vote') return; counts=v.count||{}; players=v.players||0;
  const np=crowdPick(); for(const z of np) if(!pick.includes(z)) dropAt[z]=performance.now(); pick=np; drawVs(); }
/* panneau \xAB la salle contre l'IA \xBB : votes du public par ville (barres) et les 3 villes que l'IA (pr\xE9vision Timestral) choisirait (\u{1F916}) */
function drawVs(){ const on=phase==='vote'||phase==='reveal'; $('vs').classList.toggle('on',on); if(!on||!day) return;
  const mx=Math.max(1,...ZIDS.map(z=>counts[z]||0)), cp=crowdPick();
  $('vsr').innerHTML=ZIDS.slice().sort((a,b)=>Z[b].hi-Z[a].hi).map(z=>\`<div class="r \${cp.includes(z)?'top':''}"><span class="n">\${cp.includes(z)?'\u{1F50B} ':''}\${CITY[z][2]}</span><span class="bar"><i style="width:\${(counts[z]||0)/mx*100}%"></i></span><b>\${counts[z]||0}</b><span class="ai">\${aiPick.includes(z)?'\u{1F916}':''}</span></div>\`).join('');
  $('vsf').innerHTML= players ? \`<b>\u{1F465} Room</b> \u2192 \${cp.length?names(cp):'\u2026'}<br><b>\u{1F916} Timestral AI</b> \u2192 \${names(aiPick)}\` : \`<b>\u{1F916} Timestral AI</b> \u2192 \${names(aiPick)}<br>\u{1F4F1} Vote to beat it!\`; }
setInterval(pollVotes,1000);
setInterval(async()=>{ const r=await api('api/round'); if(r){ srv=r; follow(r); } },1000);

/* ---------- jauge d'une ville : demande pr\xE9vue vs capacit\xE9 (m\xEAme dessin que l'intro sim-intro.js) ----------
   tube blanc cercl\xE9 de brun, remplissage = pointe pr\xE9vue (vraie pointe \xE0 la r\xE9v\xE9lation), trait rouge MAX = capacit\xE9, +8 % par batterie */
const G0=.7, G1=1.2;
function gaugeBox(x,y){ const w=U*3.8, h=U*15; return {x, y, w, h, top:y-h}; }
function gauge(z,x,y,now,s){ const {w,h,top}=gaugeBox(x,y), gy=v=>y-clamp((v-G0)/(G1-G0),0,1)*h, q=Z[z], res=pick.includes(z) && phase!=='calm', o=Math.max(2,U*.5);
  if(phase==='calm'){ const k=.5+.5*Math.sin(now/260); ctx.fillStyle=\`rgba(255,240,150,\${.25+.35*k})\`; rrect(x-w/2-o*3,top-o*3,w+o*6,h+o*6,w); ctx.fill(); }
  ctx.fillStyle='rgba(40,25,10,.3)'; rrect(x-w/2-o+2,top-o+4,w+o*2,h+o*2,w); ctx.fill();
  ctx.fillStyle='#5b4330'; rrect(x-w/2-o,top-o,w+o*2,h+o*2,w); ctx.fill();
  ctx.fillStyle='#fffaf0'; rrect(x-w/2,top,w,h,w/2); ctx.fill();
  ctx.save(); rrect(x-w/2,top,w,h,w/2); ctx.clip();
  if(phase!=='reveal'){ ctx.fillStyle='rgba(90,160,232,.35)'; ctx.fillRect(x-w/2,gy(q.hi),w,gy(Math.max(q.m,q.lo))-gy(q.hi)); }
  if(phase==='reveal'){ const f=ease(clamp((s-DUR.reveal)/2.2,0,1)), v=lerp(G0,q.a,f), bad=v>1+(res?RES:0);
    ctx.fillStyle= bad?'#e2402b':'#3fae5a'; ctx.fillRect(x-w/2,gy(v),w,y-gy(v)); }
  else { ctx.fillStyle= q.m>=.99?'#fa500f': q.m>=.92?'#ffaf01':'#3fae5a'; ctx.fillRect(x-w/2,gy(q.m),w,y-gy(q.m)); }
  ctx.fillStyle='rgba(255,255,255,.35)'; ctx.fillRect(x-w*.3,top,w*.16,h);
  ctx.restore();
  const lab=(v,c,t)=>{ ctx.strokeStyle=c; ctx.lineWidth=Math.max(3,U*.8); ctx.lineCap='round'; ctx.beginPath(); ctx.moveTo(x-w*.95,gy(v)); ctx.lineTo(x+w*.95,gy(v)); ctx.stroke(); ctx.lineCap='butt';
    if(U>3.2){ ctx.font=\`700 \${Math.max(10,U*2)}px Fredoka, system-ui\`; ctx.textAlign='left'; ctx.textBaseline='middle'; ctx.lineWidth=3; ctx.strokeStyle='#fffaf0'; ctx.strokeText(t,x+w*1.05,gy(v)); ctx.fillStyle=c; ctx.fillText(t,x+w*1.05,gy(v)); } };
  if(res) lab(1+RES,'#2d9a4c','MAX +8%'); else lab(1,'#e2402b','MAX');
  return top; }
function battery(x,y,sc){ const w=U*2.6*sc, h=U*3.8*sc; ctx.fillStyle='rgba(30,60,30,.25)'; rrect(x-w/2+2,y-h+3,w,h,U*.6); ctx.fill();
  ctx.fillStyle='#3fae5a'; rrect(x-w/2,y-h,w,h,U*.6); ctx.fill(); ctx.fillStyle='#2d8a45'; rrect(x-w*.2,y-h-U*.6*sc,w*.4,U*.7*sc,U*.2); ctx.fill();
  ctx.fillStyle='#fff6b0'; ctx.beginPath(); ctx.moveTo(x+U*.3*sc,y-h*.85); ctx.lineTo(x-U*.6*sc,y-h*.45); ctx.lineTo(x,y-h*.45); ctx.lineTo(x-U*.3*sc,y-h*.12); ctx.lineTo(x+U*.6*sc,y-h*.55); ctx.lineTo(x,y-h*.55); ctx.closePath(); ctx.fill(); }

/* ---------- rendu ---------- */
function draw(now,s){
  ctx.setTransform(DPR,0,0,DPR,0,0);
  const sea=ctx.createLinearGradient(0,0,0,H); sea.addColorStop(0,'#8be0ec'); sea.addColorStop(1,'#56bcd6'); ctx.fillStyle=sea; ctx.fillRect(0,0,W,H);
  ctx.strokeStyle='rgba(255,255,255,.55)'; ctx.lineWidth=2; ctx.lineCap='round';
  for(const w of waves){ const a=(Math.sin(now/900*w.s+w.p)+1)/2; if(a<.3) continue; const x=(w.x+now*.006*w.s)%W; ctx.globalAlpha=a*.8; ctx.beginPath(); ctx.arc(x,w.y,U*1.4,.2*Math.PI,.8*Math.PI); ctx.stroke(); }
  ctx.globalAlpha=1; ctx.lineCap='butt';
  const intro=ease(clamp(now/1400,0,1)), tens= phase==='vote'? ease(clamp((s-DUR.vote)/(DUR.reveal-DUR.vote),0,1))*.04 : 0;
  const sh=Math.max(0,1-(now-shakeT)/450)*U*2.2, zoom=lerp(.9,1,intro)+tens;
  ctx.translate(W*.52+(Math.random()-.5)*sh, H*.555+(Math.random()-.5)*sh+(1-intro)*40); ctx.scale(zoom,zoom); ctx.translate(-W*.52,-H*.555);
  ctx.drawImage(bgc,-W*.25,-H*.25,W*1.5,H*1.5);
  ctx.save(); ctx.lineJoin='round'; ctx.translate(0,D*.5); ctx.strokeStyle='#7fd3e3'; ctx.lineWidth=U*7; ctx.stroke(island); ctx.fillStyle='#7fd3e3'; ctx.fill(island); ctx.restore();
  ctx.save(); ctx.translate(0,D); ctx.lineJoin='round';
  ctx.strokeStyle='rgba(255,255,255,.25)'; ctx.lineWidth=U*(6+Math.sin(now/700)*1.2); ctx.stroke(island);
  ctx.strokeStyle='rgba(255,255,255,.6)'; ctx.lineWidth=U*1.6; ctx.setLineDash([U*3,U*2.5]); ctx.lineDashOffset=-now/60; ctx.stroke(island); ctx.setLineDash([]); ctx.restore();
  ctx.globalAlpha=intro; ctx.drawImage(stat,0,0,W,H); ctx.globalAlpha=1;
  const isRisk=z=>Z[z].m>=.99;
  for(const z of ZIDS){ let m=null, a=0;
    if(phase==='reveal' && popped[z]){ const f=clamp((now-popped[z])/500,0,1); if(fails.includes(z)){ m='dark'; a=.6*f; } else if(isRisk(z)||pick.includes(z)){ m='ok'; a=.25*f*(1-clamp((now-popped[z]-1500)/1500,0,1)); } }
    else if(phase==='vote' && isRisk(z)){ m= pick.includes(z)?'ok':'alert'; a= pick.includes(z)? .2 : .24+.14*Math.sin(now/260); }
    else if(phase==='reveal' && isRisk(z)){ m='alert'; a=.12; }
    if(m && a>0){ ctx.globalAlpha=a; ctx.imageSmoothingEnabled=true; ctx.drawImage(masks[z][m],0,0,gw*G,gh*G); ctx.globalAlpha=1; } }
  const out = z => phase==='reveal' && popped[z] && fails.includes(z);
  objs.sort((a,b)=>a.y-b.y);
  for(const o of objs){ const lit=!out(o.z);
    if(o.t==='house') house(o,lit,now); else if(o.t==='tower') tower(o,lit); else if(o.t==='tree') tree(o); else if(o.t==='cactus') cactus(o);
    else if(o.t==='turb'){ o.ang=(o.ang||o.ph)+(out(o.z)?0:0.06); turb(o,o.ang); }
    else if(o.t==='solar') solar(o,out(o.z),now); else if(o.t==='pump') pump(o,now); else if(o.t==='pylon') pylon(o); }
  for(const L of links){ const dead=out(L.a)||out(L.b), p=L.pts;
    ctx.strokeStyle= dead ? (Math.floor(now/120)%2?'#ff4d2e':'#5a2a2a') : 'rgba(70,70,85,.75)'; ctx.lineWidth=Math.max(1,U*.28);
    ctx.beginPath(); ctx.moveTo(p[0][0],p[0][1]); for(let i=1;i<p.length;i++){ const mx=(p[i-1][0]+p[i][0])/2, my=(p[i-1][1]+p[i][1])/2+U*1.1; ctx.quadraticCurveTo(mx,my,p[i][0],p[i][1]); } ctx.stroke();
    if(dead){ if(Math.random()<.05){ const k=1+Math.floor(Math.random()*(p.length-1)); burst(p[k][0],p[k][1],'spark'); } continue; }
    for(let d=0;d<3;d++){ const tt=((now/2400+L.ph+d/3)%1)*(p.length-1), i=Math.min(p.length-2,Math.floor(tt)), f=tt-i;
      const x=lerp(p[i][0],p[i+1][0],f), y=lerp(p[i][1],p[i+1][1],f)+Math.sin(f*Math.PI)*U*.55;
      ctx.fillStyle='rgba(255,220,80,.35)'; ctx.beginPath(); ctx.arc(x,y,U*1.1,0,7); ctx.fill(); ctx.fillStyle='#fff6b0'; ctx.beginPath(); ctx.arc(x,y,U*.45,0,7); ctx.fill(); } }
  ctx.lineCap='round'; for(const l of leaves){ l.x+=1.2; l.y+=Math.sin(now/500+l.p)*.4; if(l.x>W+10) l.x=-10; ctx.fillStyle=l.c; ctx.globalAlpha=.8; ctx.beginPath(); ctx.ellipse(l.x,l.y,U*.7,U*.35,Math.sin(now/300+l.p),0,7); ctx.fill(); } ctx.globalAlpha=1;
  drawParts();
  // villes : nom, jauge, batterie pos\xE9e sur la jauge, bulle d'\xE9tat (plac\xE9es ensuite sans se chevaucher)
  const obst=[], bub=[];
  for(const z of ZIDS){ const [x,y]=cityS[z]; pill(x,y+U*1.8,CITY[z][2]);
    const gx=x+U*5.4, gy0=y+U*1, top=gauge(z,gx,gy0,now,s), bw=U*3.8, picked=pick.includes(z) && phase!=='calm';
    obst.push({l:gx-bw, r:gx+bw*2.6, t:top-(picked?U*6.5:U*1), b:gy0+U});
    if(picked){ const t=dropAt[z]?clamp((now-dropAt[z])/550,0,1):1, bb=t<1? -(1-t)*(1-t)*U*30 : Math.abs(Math.sin((now-dropAt[z])/120))*U*Math.max(0,1-(now-dropAt[z]-550)/600)*2;
      if(dropAt[z] && t>=1 && !dropAt[z+'_b']){ dropAt[z+'_b']=1; burst(gx,top-U*2,'conf'); }
      battery(gx,top-U*1.2+bb,1.25); }
    const bob=Math.sin(now/220+x)*U*.5, by=top-(picked?U*7:U*1.6)+bob;
    if(phase==='vote' && isRisk(z) && !pick.includes(z)) bub.push({x:gx,y:by,txt:' \u{1F525} OVER ',bg:'#e2402b',big:true});
    else if(phase==='vote' && maybe(z) && !pick.includes(z)) bub.push({x:gx,y:by,txt:' \u{1F914} MAYBE ',bg:'#ffaf01'});
    else if(phase==='reveal' && popped[z]){ const pop=1+Math.max(0,1-(now-popped[z])/300)*.4;
      if(fails.includes(z)) bub.push({x:gx,y:by,txt:'\u26A1 BLACKOUT',bg:'#e2402b',big:true,pop}); else if(pick.includes(z)&&Z[z].a>1) bub.push({x:gx,y:by,txt:'SAVED \u2713',bg:'#3fae5a',big:true,pop}); else if(isRisk(z)||maybe(z)) bub.push({x:gx,y:by,txt:'HELD \u2713',bg:'#3fae5a',pop}); }
    if(z===hover){ ctx.strokeStyle='#fffaf0'; ctx.lineWidth=3; ctx.beginPath(); ctx.ellipse(x,y,U*7,U*4,0,0,7); ctx.stroke(); } }
  // mise en place : de bas en haut, chaque bulle remonte jusqu'\xE0 ne toucher ni une autre bulle ni la jauge d'une autre ville
  bub.sort((a,b)=>b.y-a.y); const placed=[];
  for(const q of bub){ const [w,h]=bubbleSize(q.txt,q.big); q.w=w*(q.pop||1); q.h=h*(q.pop||1);
    for(let k=0;k<12;k++){ const box={l:q.x-q.w/2-3,r:q.x+q.w/2+3,t:q.y-q.h-3,b:q.y+U*1.2};
      const hit=placed.concat(obst.filter(o=>!(o.l<=q.x && q.x<=o.r && o.b>=q.y && o.t<=q.y+U*8))).find(o=>o.l<box.r && box.l<o.r && o.t<box.b && box.t<o.b);
      if(!hit) break; q.y=hit.t-U*1.3; }
    placed.push({l:q.x-q.w/2-3,r:q.x+q.w/2+3,t:q.y-q.h-3,b:q.y+U*1.2}); }
  for(const q of bub){ ctx.save(); ctx.translate(q.x,q.y); if(q.pop) ctx.scale(q.pop,q.pop); bubble(0,0,q.txt,q.bg,'#fff',q.big); ctx.restore(); }
  ctx.setTransform(DPR,0,0,DPR,0,0);
  const fl=Math.max(0,1-(now-flashT)/350); if(fl>0){ ctx.fillStyle=\`rgba(255,255,255,\${fl*.8})\`; ctx.fillRect(0,0,W,H); }
  if(phase==='reveal' && s<DUR.reveal+2.1){ ctx.fillStyle=\`rgba(20,30,60,\${.2*Math.sin(clamp((s-DUR.reveal)/2.1,0,1)*Math.PI)})\`; ctx.fillRect(0,0,W,H); }
  if(phase==='reveal' && fails.length>=3 && s>DUR.reveal+2.5){ const g=ctx.createRadialGradient(W/2,H/2,Math.min(W,H)*.35,W/2,H/2,Math.max(W,H)*.75); g.addColorStop(0,'rgba(226,64,43,0)'); g.addColorStop(1,\`rgba(226,64,43,\${.22+.08*Math.sin(now/300)})\`); ctx.fillStyle=g; ctx.fillRect(0,0,W,H); }
}

/* ---------- QR : page t\xE9l\xE9phone ---------- */
const q0=new URLSearchParams(location.search);
const pubEl=$('pub'); pubEl.value=(q0.get('pub')||location.origin).replace(/\\/$/,'')+'/sim-mobile.html';
function drawQR(){ $('lurl').textContent=pubEl.value.replace(/^https?:\\/\\//,'').replace(/\\/sim-mobile\\.html$/,''); for(const id of ['qr','qr2','lqr']){ const el=$(id); el.innerHTML=''; const n=id==='lqr'?380:152; if(window.QRCode) new QRCode(el,{text:pubEl.value,width:n,height:n,correctLevel:QRCode.CorrectLevel.M}); else el.innerHTML='<div style="font:10px monospace;padding:8px;word-break:break-all">'+pubEl.value+'</div>'; } }
pubEl.onchange=drawQR; { const sc=document.createElement('script'); sc.src='https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js'; sc.onload=drawQR; sc.onerror=drawQR; document.head.appendChild(sc); }
drawQR();

/* ---------- onboarding \xAB comment jouer \xBB : affich\xE9 \xE0 l'ouverture (?intro=0 pour le sauter), rouvert par le bouton ou la touche H ---------- */
const intro=$('intro'), showIntro=on=>{ intro.classList.toggle('off',!on); if(on) intro.querySelectorAll('.ob').forEach(c=>{ c.style.animation='none'; void c.offsetWidth; c.style.animation=''; }); };
if(q0.get('intro')==='0') showIntro(false);
$('start').onclick=()=>showIntro(false); intro.addEventListener('click',e=>{ if(e.target===intro) showIntro(false); });
showIntro(false);   // old 3-card onboarding replaced by the cinematic (sim-intro.js)
/* ---------- l'animateur pilote la salle : ouvrir avec ?admin=<cl\xE9> (gard\xE9e pour l'onglet). Sans cl\xE9, l'\xE9cran suit seulement ----------
   lobby : QR g\xE9ant + joueurs connect\xE9s \xB7 \xAB \u25B6 Start the game \xBB lance l'intro partout \xB7 \xE0 la fin \xAB \u25B6 START \xBB lance les manches \xB7 \u23F9 Stop revient au lobby */
if(q0.has('admin')) try{ sessionStorage.simAdmin=q0.get('admin'); }catch(_){}
let ADMIN=null; try{ ADMIN=sessionStorage.simAdmin ?? null; }catch(_){ ADMIN=q0.get('admin'); }
const isAdmin=ADMIN!==null;
let mode=null, ready=false, lastOn=-1;
async function admin(action){ SimIntro.unlock(); const r=await fetch('api/admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,key:ADMIN||''})}).then(x=>x.json().then(j=>({ok:x.ok,j}))).catch(()=>null);
  if(!r||!r.ok){ alert(r&&r.j&&r.j.error==='bad key'?'Wrong admin key (open the page with ?admin=YOUR_KEY)':'Server unreachable'); return; }
  srv=r.j; follow(r.j); }
function lobbyView(){ const L=$('lbl');
  if(mode==='lobby') L.innerHTML=\`<div class="em">\u26A1\u{1F50B}</div><h1>HOLD THE<br>TEXAS GRID</h1><p>Scan the QR code with your phone to join.<br>Then <b>save Texas from blackouts</b> together.</p>\`+
      (isAdmin?\`<button class="abtn o" id="aGo">\u25B6 Start the game</button>\`:\`<div class="wait"><i>\u23F3</i> Waiting for the host\u2026</div>\`);
  else L.innerHTML=\`<div class="em">\u{1F4F1}\u{1F50B}</div><h1>READY?</h1><p>Phones out: you'll have <b>25 seconds</b> to place your 3 batteries.<br>First day coming up!</p>\`+
      (isAdmin?\`<button class="abtn" id="aGo">\u25B6 START</button> <button class="abtn o" id="aRe" style="font-size:20px;padding:12px 22px">\u{1F3AC} Replay intro</button>\`:\`<div class="wait"><i>\u23F3</i> Get ready\u2026</div>\`);
  const g=$('aGo'); if(g) g.onclick=()=>admin(mode==='lobby'?'intro':'start'); const re=$('aRe'); if(re) re.onclick=()=>admin('intro'); }
function setLobby(on){ $('lobby').classList.toggle('hide',!on); if(on) lobbyView(); }
function introOn(){ ready=false; setLobby(false); SimIntro.play({sound:true, noSkip:!isAdmin, onEnd:()=>{ if(mode==='intro'){ ready=true; setLobby(true); } }}); }
function setMode(r){ const n=r.online??r.players??0;
  if(n!==lastOn){ const b=$('onl'); b.textContent=n; b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); if(lastOn>=0 && n>lastOn && mode!=='play') try{ SimIntro.sfx('coin'); }catch(_){} lastOn=n; }
  $('onl2').textContent= n ? (mode==='play'?\`\${r.players||0} voted this round\`:'scan the QR to join') : 'scan the QR to join';
  const m=r.mode||'play', introAgain= m==='intro' && mode==='intro' && r.t0 && r.t0!==setMode.at; setMode.at=r.t0;
  if(m===mode && !introAgain) return; mode=m; $('adm').classList.toggle('on',isAdmin && m==='play');
  document.body.classList.toggle('idle',m!=='play');
  if(m!=='play'){ phase='idle'; round=0; pick=[]; counts={}; popAt={}; popped={}; $('vs').classList.remove('on'); $('res').classList.remove('on'); $('ctx').classList.add('off'); }
  if(m==='lobby'){ SimIntro.close(); setLobby(true); }
  else if(m==='intro') introOn();
  else { SimIntro.close(); setLobby(false); } }
$('aStop').onclick=()=>{ if(confirm('Stop the game and go back to the lobby?')) admin('stop'); };
const playIntro=()=>SimIntro.play({sound:true});
$('help').onclick=playIntro;
addEventListener('keydown',e=>{ if(e.key==='h'||e.key==='H'||e.key==='?'||e.key==='i') playIntro(); else if(e.key==='Escape'){ SimIntro.close(); if(mode==='intro'){ ready=true; setLobby(true); } } });

/* ---------- survol d'une ville ---------- */
cv.addEventListener('mousemove',ev=>{ let best=null,bd=(U*9)**2; for(const z of ZIDS){ const d=(cityS[z][0]-ev.clientX)**2+(cityS[z][1]-ev.clientY)**2; if(d<bd){bd=d;best=z;} }
  hover=best; const tip=$('tip'); if(!best || !day){ tip.style.display='none'; return; } const q=Z[best].raw, k=v=>(v/1000).toFixed(1).replace('.',',')+' GW';
  tip.style.display='block'; tip.style.left=ev.clientX+14+'px'; tip.style.top=ev.clientY+14+'px';
  tip.innerHTML=\`<b>\${CITY[best][2]}</b><br>capacity \${k(q.cap)}<br>forecast peak \${k(q.m)} (\${k(q.q10)} to \${k(q.q90)})\${phase==='reveal'?\`<br>real peak \${k(q.a)}\`:''}\${(counts[best]||0)?\`<br>\${counts[best]} battery vote(s)\`:''}\`; });

addEventListener('resize',resize);
let lastS=0; function frame(now){ lastS=tick(now); draw(now,lastS); requestAnimationFrame(frame); }
setInterval(()=>{ if(document.visibilityState!=='visible') tick(performance.now()); },500);  // onglet cach\xE9 : la partie avance quand m\xEAme
resize(); loadDay(0);
liveGrid().finally(()=>{ api('api/round').then(r=>{ srv=r; follow(r); }); }); requestAnimationFrame(frame);
})();
<\/script>
</body>
</html>
`, "text/html; charset=utf-8"], "/sim-mobile.html": [`<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="theme-color" content="#fff6e4">
<title>Hold the Texas Grid \xB7 phone</title>
<link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&display=swap" rel="stylesheet">
<style>
:root{--bg:#fff6e4;--card:#fffdf7;--ink:#5b4330;--mut:#9a8670;--or:#fa500f;--y:#ffaf01;--gr:#3fae5a;--grL:#effbef;--red:#e2402b;--blue:#5aa0e8;
  --spring:cubic-bezier(.34,1.56,.64,1);--out:cubic-bezier(.16,1,.3,1)}
*{box-sizing:border-box}
html,body{touch-action:manipulation;-webkit-user-select:none;user-select:none;-webkit-text-size-adjust:100%;margin:0;background:var(--bg);color:var(--ink);font-family:"Fredoka",system-ui,sans-serif;-webkit-tap-highlight-color:transparent;overscroll-behavior:none}
body{min-height:100dvh}
.wrap{max-width:480px;margin:0 auto;padding:0 14px calc(28px + env(safe-area-inset-bottom))}
/* ---------- en-t\xEAte collant : d\xE9grad\xE9 Mistral = minuteur ---------- */
.top{position:sticky;top:0;z-index:5;background:var(--bg);margin:0 -14px;padding:0 14px 8px}
.timer{height:8px;margin:0 -14px 12px;background:#f1e3c6;position:relative;overflow:hidden}
.timer i{position:absolute;inset:0;transform-origin:left;background:linear-gradient(90deg,#ffe295,#ffaf01,#ff8204,#fa500f,#e61300);transition:transform .25s linear}
.timer.hurry i{animation:blink .5s steps(2) infinite}
.row1{display:flex;align-items:center;justify-content:space-between;gap:8px}
.tag{display:inline-block;font:700 11px ui-monospace,monospace;letter-spacing:.04em;text-transform:uppercase;background:var(--or);color:#fff;padding:4px 8px;border-radius:8px}
.sec{font-weight:700;font-size:15px;color:var(--mut);font-variant-numeric:tabular-nums;min-width:44px;text-align:right}
.sec.hurry{color:var(--red);animation:pulse .5s ease-in-out infinite alternate}
h1{font-size:27px;line-height:1.05;margin:10px 0 2px}
.sub{color:var(--mut);font-weight:500;font-size:14px}
/* piles restantes */
.res{display:flex;align-items:center;justify-content:space-between;margin-top:10px;background:var(--card);border-radius:16px;padding:8px 12px;box-shadow:0 3px 0 rgba(91,67,48,.12)}
.res span{font-weight:600}
.slots{display:flex;gap:6px}
.slot{width:28px;height:40px;border-radius:8px;display:grid;place-items:center;font-size:24px;background:#f1e8d6;transition:transform .35s var(--spring),opacity .25s}
.slot.full{background:transparent}
.slot.used{opacity:.35;transform:scale(.8)}
.slot.pop{animation:popIn .45s var(--spring)}
.res.nudge{animation:shake .45s}
.hint{font-size:13px;color:var(--red);font-weight:600;height:0;overflow:hidden;transition:height .25s var(--out)}
.hint.on{height:24px;line-height:24px;margin-top:4px}
/* ---------- cartes des villes : 2 colonnes, tout tient sur un \xE9cran ---------- */
.grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:8px}
.z{position:relative;display:flex;flex-direction:column;gap:6px;text-align:left;background:var(--card);border:3px solid transparent;border-radius:20px;padding:10px 10px 10px 12px;
  box-shadow:0 4px 0 rgba(91,67,48,.15);font:inherit;color:inherit;cursor:pointer;overflow:hidden;
  opacity:0;transform:translateY(14px) scale(.97);animation:enter .5s var(--out) forwards;animation-delay:calc(var(--i)*55ms);transition:border-color .2s,background .2s,box-shadow .2s}
.z:active{transform:scale(.96)!important;box-shadow:0 1px 0 rgba(91,67,48,.15)}
.z.risk{border-color:#ffd0b8}
.z.on{border-color:var(--gr);background:var(--grL)}
.z.in{opacity:1;transform:none}
.z.bump{animation:bump .42s var(--spring) forwards}
.z .hd{display:flex;align-items:center;justify-content:space-between;gap:4px}
.z b{font-size:16px;line-height:1.1}
.z small{color:var(--mut);font-weight:500;font-size:12.5px;white-space:nowrap}
.z small em{font-style:normal;font-weight:700;color:var(--ink)}
.badge{flex:none;font-size:11px;font-weight:700;color:#fff;background:var(--or);border-radius:999px;padding:2px 7px}
.badge.r{animation:pulse 1s ease-in-out infinite alternate}
.badge.q{background:var(--y)}
/* jauge horizontale : remplissage anim\xE9, fourchette q10\u2013q90, trait rouge = capacit\xE9 */
.g{position:relative;height:10px;border-radius:6px;background:#f1e8d6;overflow:hidden}
.g u{position:absolute;top:0;bottom:0;background:rgba(90,160,232,.28)}
.g i{position:absolute;left:0;top:0;bottom:0;border-radius:6px;width:0;transition:width .9s var(--out)}
.g s{position:absolute;top:-2px;bottom:-2px;width:3px;background:var(--red)}
.pile{position:absolute;right:8px;bottom:6px;font-size:22px;opacity:0;transform:scale(.3) rotate(-25deg);transition:opacity .2s,transform .45s var(--spring)}
.z.on .pile{opacity:1;transform:none}
.z.on small{visibility:hidden}
.ripple{position:absolute;border-radius:50%;background:rgba(63,174,90,.35);transform:scale(0);animation:ripple .6s var(--out) forwards;pointer-events:none}
.fly{position:fixed;z-index:20;font-size:24px;pointer-events:none;transition:transform .5s var(--out),opacity .5s}
/* ---------- attente ---------- */
.state{padding:28px 0;text-align:center;color:var(--mut);font-size:17px;animation:fade .5s var(--out)}
.loader{display:flex;justify-content:center;gap:10px;margin:18px 0 14px}
.loader span{width:14px;height:14px;border-radius:50%;background:var(--or);animation:hop 1s var(--out) infinite}
.loader span:nth-child(2){background:var(--y);animation-delay:.12s}.loader span:nth-child(3){background:#ff8204;animation-delay:.24s}
.big{font-size:44px;font-weight:700;color:var(--ink)}
/* ---------- verdict ---------- */
.suspense{margin:22px 0 6px;text-align:center}
.clock{font:700 44px/1 ui-monospace,monospace;color:var(--ink);font-variant-numeric:tabular-nums}
.track{height:12px;border-radius:8px;background:#f1e3c6;margin:12px 0 4px;overflow:hidden}
.track i{display:block;height:100%;width:0;background:linear-gradient(90deg,#ffe295,#ffaf01,#fa500f);border-radius:8px}
.out{display:flex;flex-direction:column;gap:8px;margin-top:14px}
.o{display:flex;align-items:center;gap:10px;background:var(--card);border-radius:16px;padding:10px 12px;box-shadow:0 3px 0 rgba(91,67,48,.12);
  opacity:0;transform:translateX(-18px);animation:slide .45s var(--out) forwards;animation-delay:calc(var(--i)*160ms + .1s)}
.o .ic{font-size:22px;width:30px;text-align:center}
.o b{flex:1}
.o .t{font-weight:700;font-size:13px;border-radius:999px;padding:3px 9px;color:#fff}
.o.ok .t{background:var(--gr)}.o.ko .t{background:var(--red)}.o.mid .t{background:var(--mut)}
.o.ko{animation:slide .45s var(--out) forwards,shake .5s .6s;animation-delay:calc(var(--i)*160ms + .1s),calc(var(--i)*160ms + .55s)}
.score{margin-top:16px;text-align:center;background:var(--card);border-radius:20px;padding:14px;box-shadow:0 4px 0 rgba(91,67,48,.15);opacity:0;animation:popIn .6s var(--spring) forwards;animation-delay:var(--d)}
.score .w{font-size:22px;font-weight:700;margin-top:4px}
.conf{position:fixed;top:-12px;width:9px;height:14px;z-index:30;pointer-events:none;border-radius:2px;animation:fall linear forwards}
/* ---------- animations ---------- */
@keyframes enter{to{opacity:1;transform:none}}
@keyframes fade{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@keyframes slide{to{opacity:1;transform:none}}
@keyframes bump{0%{opacity:1;transform:scale(1)}40%{opacity:1;transform:scale(1.06)}100%{opacity:1;transform:none}}
@keyframes popIn{0%{opacity:0;transform:scale(.6)}100%{opacity:1;transform:none}}
@keyframes pulse{from{transform:scale(1)}to{transform:scale(1.08)}}
@keyframes blink{50%{opacity:.55}}
@keyframes shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-6px)}40%{transform:translateX(6px)}60%{transform:translateX(-4px)}80%{transform:translateX(3px)}}
@keyframes ripple{to{transform:scale(1);opacity:0}}
@keyframes hop{0%,100%{transform:translateY(0)}40%{transform:translateY(-14px)}}
@keyframes fall{to{transform:translateY(110vh) rotate(720deg)}}
.help{background:none;border:0;font:700 15px inherit;font-family:inherit;color:var(--mut);width:28px;height:28px;border-radius:50%;border:2px solid #e6d6b6;line-height:1;padding:0;margin-left:6px}
@media (prefers-reduced-motion:reduce){*,*:before,*:after{animation-duration:1ms!important;animation-delay:0s!important;transition-duration:1ms!important}}

/* ===== hyper-casual : un tap = une batterie, z\xE9ro chiffre ===== */
#sub{display:none!important}
h1#title{font-size:30px!important;line-height:1.05;text-align:center}
.grid{grid-template-columns:1fr 1fr!important;gap:12px!important}
.z{min-height:118px;padding:14px 10px!important;text-align:center!important;display:flex!important;flex-direction:column;align-items:center;justify-content:center;gap:6px;border-width:4px!important}
.z .nm{font:700 20px/1.05 var(--font,inherit)}
.z .st{font:700 15px/1 var(--font,inherit);padding:6px 10px;border-radius:999px;background:#eee3cf}
.z.risk .st{background:#e2402b;color:#fff;animation:beat 1s infinite}
.z .st.q{background:#ffaf01;color:#fff}
.z .bt{font-size:30px;height:34px;line-height:34px}
.z.on{transform:scale(1.04)}
.big{font:700 28px/1.15 inherit;text-align:center;margin:30px 10px}
.big small{display:block;font-size:18px;opacity:.7;margin-top:12px}
@keyframes beat{50%{transform:scale(1.08)}}
.vs{font:700 22px inherit;margin-bottom:6px}
button{touch-action:manipulation}
.z .g2{position:relative;width:100%;height:14px;border-radius:999px;background:#eee3cf;overflow:visible}
.z .g2 i{position:absolute;left:0;top:0;bottom:0;border-radius:999px;background:linear-gradient(90deg,#3fae5a,#ffaf01 70%,#fa500f)}
.z .g2 u{position:absolute;top:0;bottom:0;border-radius:999px;background:repeating-linear-gradient(45deg,rgba(250,80,15,.35) 0 5px,transparent 5px 10px)}
.z .g2 s{position:absolute;top:-5px;bottom:-5px;width:4px;border-radius:3px;background:#e2402b;transition:left .5s cubic-bezier(.2,1.6,.4,1)}
.z.on .g2 s{background:#3fae5a;box-shadow:0 0 8px #3fae5a}
.rule{text-align:center;font-weight:600;font-size:14px;color:var(--mut);margin-top:6px}
.rule b{color:var(--ink)}
.z.dup{animation:shake .4s}
.z{flex-direction:row!important;gap:12px!important;justify-content:flex-start!important;text-align:left!important}
.z .info{display:flex;flex-direction:column;align-items:flex-start;gap:6px;min-width:0;flex:1}
.z .bt{position:absolute;right:8px;top:6px;font-size:26px!important;height:auto!important;line-height:1!important}
.vg{position:relative;flex:none;width:22px;height:86px;margin:4px 30px 4px 2px}
.vg .tube{position:absolute;inset:0;border-radius:999px;background:#fffaf0;border:3px solid #fff;box-shadow:0 0 0 2.5px #5b4330;overflow:hidden}
.vg .tube i{position:absolute;left:0;right:0;bottom:0;background:#3fae5a}
.vg .tube i.y{background:#ffaf01}.vg .tube i.r{background:#fa500f}
.vg .tube u{position:absolute;left:0;right:0;background:repeating-linear-gradient(45deg,rgba(90,160,232,.5) 0 4px,transparent 4px 8px)}
.vg s{position:absolute;left:-6px;right:-6px;height:4px;margin-bottom:-2px;border-radius:3px;background:#e2402b;transition:bottom .5s cubic-bezier(.2,1.6,.4,1)}
.vg s em{position:absolute;left:100%;top:50%;transform:translate(3px,-50%);font:700 10px "Fredoka",sans-serif;font-style:normal;color:#e2402b;white-space:nowrap}
.z.on .vg s{background:#3fae5a;box-shadow:0 0 8px #3fae5a}.z.on .vg s em{color:#2d9a4c}
.lobby{text-align:center;padding:26px 6px}
.lobby .ok{font-size:64px;line-height:1;animation:hop 1.2s var(--out) infinite}
.lobby h2{font:700 28px/1.1 "Fredoka",sans-serif;margin:12px 0 8px}
.lobby p{font:600 17px/1.35 "Fredoka",sans-serif;color:var(--mut);margin:0 0 18px}
.lobby .n{display:inline-block;background:var(--card);border-radius:999px;padding:8px 18px;font:700 18px "Fredoka",sans-serif;box-shadow:0 4px 0 #eadfc8;margin-bottom:18px}
.lobby .n b{color:var(--or);font-size:22px}
.lobby button{border:0;border-radius:18px;background:var(--or);color:#fff;font:700 19px "Fredoka",sans-serif;padding:14px 22px;box-shadow:0 5px 0 #b43a08}
#splash{position:fixed;inset:0;z-index:50;background:radial-gradient(circle at 50% 35%,#2b2140,#120d1d 70%);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;text-align:center;padding:24px}
#splash h1{font-size:40px;margin:0;line-height:1;text-shadow:0 5px 0 #fa500f}
#splash .go{border:0;border-radius:22px;background:#fa500f;color:#fff;font:700 24px "Fredoka",sans-serif;padding:18px 26px;box-shadow:0 6px 0 #b43a08}
#splash .no{border:0;background:none;color:#ffe9c2;font:600 16px "Fredoka",sans-serif;text-decoration:underline}</style></head><body><div class="wrap">
<div class="top">
  <div class="timer" id="timer"><i id="tbar" style="transform:scaleX(0)"></i></div>
  <div class="row1"><span class="tag">Hold the Texas Grid</span><span><span class="sec" id="sec"></span><button class="help" id="help" aria-label="How to play">?</button></span></div>
  <h1 id="title">Connecting\u2026</h1>
  <div class="sub" id="sub"></div>
  <div id="resbox"></div>
</div>
<div id="game"></div>
<div id="wait" class="state" style="display:none"></div>
</div>
<script src="sim-days.js"><\/script>
<script src="sim-intro.js"><\/script>
<script>
const DAYS = SimDays.days, NRES = 3, RES = 0.08, ORDER = ['NORTH','NCENT','EAST','FWEST','WEST','SCENT','COAST','SOUTH'];
const ROUND_S = 50, VOTE_AT = 10, REVEAL_AT = 35;     // m\xEAme d\xE9coupage que sim_server.py
const NAME = { NORTH:'Wichita Falls', NCENT:'Dallas', EAST:'Tyler', FWEST:'Midland', WEST:'Abilene', SCENT:'Austin', COAST:'Houston', SOUTH:'Corpus Christi' };
let client; try { client = localStorage.cid || (localStorage.cid = Math.random().toString(36).slice(2, 10)); } catch (e) { client = Math.random().toString(36).slice(2, 10); }
const mine = {}; let cur = { round: 0, phase: '', scenario: '' }, skew = 0, shown = '';
const $ = id => document.getElementById(id);
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const fmt = d => { const [y, m, dd] = d.split('-'); return \`\${MON[+m - 1]} \${+dd}\`; };
const GX = v => Math.max(0, Math.min(100, (v - .7) / .45 * 100)).toFixed(1) + '%';   // gauge: 70 % \u2192 115 % of capacity, red line at 100 %
const GY = v => (Math.max(0, Math.min(1, (v - .7) / .5)) * 100).toFixed(1) + '%';   // vertical gauge, same scale as the map: 70 % \u2192 120 %
const pct = v => Math.max(0, Math.min(100, (v - .85) / .3 * 100));
const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const dayOf = () => (cur.live && cur.live.ok && cur.live.date === cur.scenario) ? { date: cur.scenario, zones: cur.live.zones } : DAYS.find(d => d.date === cur.scenario);   // pr\xE9vision Timestral en direct si le serveur l'a calcul\xE9e \xE0 temps
const zonesOf = day => ORDER.map(id => { const q = day.zones[id]; return { id, m: q.m / q.cap, lo: q.q10 / q.cap, hi: q.q90 / q.cap, a: q.a / q.cap }; });
const holds = (z, p) => z.a <= 1 + (p.includes(z.id) ? RES : 0);   // m\xEAme r\xE8gle que l'\xE9cran (sim-carte.html)

/* ---------- rendu par phase (re-rendu complet seulement quand la phase change) ---------- */
function render() {
  const day = dayOf(), key = cur.round + cur.phase + cur.scenario;
  if (key === shown) return; shown = key;
  $('game').innerHTML = ''; $('resbox').innerHTML = ''; $('wait').style.display = 'none';
  if (cur.phase === 'lobby' || cur.phase === 'intro') { $('title').textContent = cur.phase === 'intro' ? '\u{1F3AC} Watch the big screen' : '\u2705 You\\'re in!';
    $('game').innerHTML = \`<div class="lobby"><div class="ok">\${cur.phase === 'intro' ? '\u{1F3AC}' : '\u{1F44B}'}</div><h2>\${cur.phase === 'intro' ? 'How to play\u2026' : 'Look at the big screen'}</h2><p>The host starts the game soon.<br>You'll get <b>3 batteries \u{1F50B}</b> to save cities.</p><div class="n">\u{1F465} <b id="onl">\${cur.online || 1}</b> players in</div><br><button onclick="intro()">\u25B6 How to play (25 s)</button></div>\`; return; }
  if (!day) { $('title').textContent = 'Look at the big screen'; $('sub').textContent = 'Next day coming\u2026'; waitView('Waiting for the forecast.'); return; }
  const sel = mine[cur.round] || (mine[cur.round] = []);
  $('sub').textContent = fmt(day.date) + ' \xB7 Mistral AI forecast';
  if (cur.phase === 'vote') return voteView(day, sel);
  if (cur.phase === 'reveal') return revealView(day, sel);
  $('title').textContent = '\u{1F52E} The AI is forecasting tomorrow\u2026'; waitView('<div class="big">Get your finger ready \u{1F446}<small>3 batteries \u{1F50B} \xB7 put them on the cities closest to the red line</small></div><button class="z" style="opacity:1;transform:none;margin:0 auto;min-height:0;display:inline-flex!important;padding:12px 18px!important" onclick="intro()">\u25B6 How to play (25 s)</button>');
}
function waitView(msg) { const w = $('wait'); w.style.display = 'block'; w.innerHTML = \`<div class="loader"><span></span><span></span><span></span></div>\${msg}\`; }

function voteView(day, sel) {
  $('title').textContent = '\u{1F446} Tap the cities closest to the red line';
  $('resbox').innerHTML = \`<div class="res" id="res"><span>Your batteries</span><div class="slots" id="slots">\${'<div class="slot"></div>'.repeat(NRES)}</div></div><div class="hint" id="hint"></div><div class="rule">1 tap = 1 \u{1F50B} = red line <b>+8 %</b> \xB7 out of \u{1F50B}? the oldest one moves</div>\`;
  const Z = zonesOf(day).sort((a, b) => b.hi - a.hi);
  $('game').innerHTML = \`<div class="grid">\` + Z.map((z, i) => { const risk = z.m >= .99, maybe = !risk && z.hi > 1;
    return \`<button class="z \${risk ? 'risk' : ''}" data-z="\${z.id}" style="--i:\${i}">
      <div class="vg"><div class="tube"><u style="bottom:\${GY(z.m)};height:calc(\${GY(z.hi)} - \${GY(z.m)})"></u><i class="\${risk ? 'r' : z.m >= .92 ? 'y' : ''}" style="height:\${GY(z.m)}"></i></div><s style="bottom:\${GY(1)}"><em>MAX</em></s></div>
      <div class="info"><div class="nm">\${NAME[z.id]}</div><div class="st \${maybe ? 'q' : ''}">\${risk ? '\u{1F525} OVER' : maybe ? '\u{1F914} MAYBE' : '\u{1F60E} SAFE'}</div></div>
      <div class="bt"></div></button>\`; }).join('') + \`</div>\`;
  // remplissage des jauges apr\xE8s l'entr\xE9e des cartes
  requestAnimationFrame(() => setTimeout(() => document.querySelectorAll('.g i').forEach((g, k) => setTimeout(() => g.style.width = g.dataset.w + '%', k * 55)), 120));
  paintSel(sel, false);
}
function paintSel(sel, anim) {
  document.querySelectorAll('.z').forEach(b => { const on = sel.includes(b.dataset.z); b.classList.toggle('on', on); const t = b.querySelector('.bt'); if (t) t.textContent = on ? '\u{1F50B}' : ''; const l = b.querySelector('.vg s'); if (l) { l.style.bottom = GY(on ? 1 + RES : 1); l.firstChild.textContent = on ? '+8%' : 'MAX'; } });
  const s = [...document.querySelectorAll('.slot')];
  s.forEach((el, k) => { const full = k < NRES - sel.length; const was = el.classList.contains('full');
    el.className = 'slot ' + (full ? 'full' : 'used'); el.textContent = full ? '\u{1F50B}' : '';
    if (anim && full && !was) { el.classList.add('pop'); } });
  const h = $('hint'); if (h && sel.length === NRES) { h.textContent = ''; h.classList.remove('on'); }
}
function flyBattery(fromEl, toEl) {
  if (reduce || !fromEl || !toEl) return;
  const a = fromEl.getBoundingClientRect(), b = toEl.getBoundingClientRect(), f = document.createElement('div');
  f.className = 'fly'; f.textContent = '\u{1F50B}'; f.style.left = a.left + a.width / 2 - 12 + 'px'; f.style.top = a.top + a.height / 2 - 14 + 'px';
  document.body.appendChild(f);
  requestAnimationFrame(() => { f.style.transform = \`translate(\${b.right - 30 - a.left - a.width / 2 + 12}px,\${b.bottom - 34 - a.top - a.height / 2 + 14}px) scale(.9) rotate(-12deg)\`; });
  setTimeout(() => f.remove(), 520);
}
function ripple(btn, e) {
  const r = btn.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2.2, s = document.createElement('span');
  s.className = 'ripple'; s.style.width = s.style.height = d + 'px'; s.style.left = (e.clientX - r.left - d / 2) + 'px'; s.style.top = (e.clientY - r.top - d / 2) + 'px';
  btn.appendChild(s); setTimeout(() => s.remove(), 620);
}
const lastTap = {};
document.addEventListener('gesturestart', e => e.preventDefault());
document.addEventListener('dblclick', e => e.preventDefault());
document.addEventListener('click', e => {
  const b = e.target.closest('button[data-z]'); if (!b || cur.phase !== 'vote') return;
  const z = b.dataset.z, sel = mine[cur.round] || (mine[cur.round] = []), i = sel.indexOf(z); let adj;
  const now = performance.now(); if (now - (lastTap[z] || 0) < 450) return; lastTap[z] = now;   // double taps count once
  const slots = [...document.querySelectorAll('.slot.full')];
  if (i >= 0) { b.classList.remove('dup'); void b.offsetWidth; b.classList.add('dup'); buzz(8); const h = $('hint'); if (h) { h.textContent = 'Already charged \u2713 \u2014 tap another city'; h.classList.add('on'); } return; }
  if (sel.length >= NRES) send(sel.shift(), 0); sel.push(z); adj = 1; buzz([18, 30, 18]); try { SimIntro.sfx('pop'); } catch (_) {}
  flyBattery(slots[slots.length - 1], b); ripple(b, e);
  b.classList.add('in'); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump');
  paintSel(sel, true); send(z, adj);
});
function send(zone, adj) { fetch('api/vote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ client, zone, adj }) }).catch(() => {}); }

/* ---------- verdict personnel : suspense 0 h \u2192 24 h, puis vos villes une \xE0 une ---------- */
function revealView(day, sel) {
  $('title').textContent = '\u26A1 The real day\u2026';
  const Z = zonesOf(day), ai = Z.slice().sort((a, b) => b.hi - a.hi).slice(0, NRES).map(z => z.id);
  const mineFails = Z.filter(z => !holds(z, sel)), aiFails = Z.filter(z => !holds(z, ai));
  // villes \xE0 montrer : vos r\xE9serves + toutes les pannes
  const rows = [...sel.map(id => Z.find(z => z.id === id)), ...mineFails.filter(z => !sel.includes(z.id))];
  $('game').innerHTML = \`<div class="suspense"><div class="clock" id="clk">00:00</div><div class="track"><i id="trk"></i></div></div><div id="res2"></div>\`;
  const t0 = performance.now(), D = reduce ? 1 : 2600;
  (function tick() { const k = Math.min(1, (performance.now() - t0) / D), h = Math.floor(k * 24);
    if (!$('clk')) return; $('clk').textContent = (k >= 1 ? '24' : String(Math.min(h, 23)).padStart(2, '0')) + ':00'; $('trk').style.width = k * 100 + '%';
    if (k < 1) requestAnimationFrame(tick); else showOutcome(); })();
  function showOutcome() {
    const out = rows.map((z, i) => { const p = sel.includes(z.id), ok = holds(z, sel);
      const [cls, ic, t] = !ok ? ['ko', '\u26A1', p ? 'Blackout despite \u{1F50B}' : 'Blackout'] : p && z.a > 1 ? ['ok', '\u{1F50B}', 'Saved \u2713'] : ['mid', '\u{1F60C}', 'Held (\u{1F50B} not needed)'];
      return \`<div class="o \${cls}" style="--i:\${i}"><span class="ic">\${ic}</span><b>\${NAME[z.id]}</b><span class="t">\${t}</span></div>\`; }).join('');
    const n = mineFails.length, a = aiFails.length, win = sel.length && n < a, tie = sel.length && n === a;
    const d = (rows.length * 160 + 350) + 'ms';
    $('res2').innerHTML = (rows.length ? \`<div class="out">\${out}</div>\` : \`<div class="state">You placed no battery.</div>\`) +
      \`<div class="score" style="--d:\${d}"><div class="vs">You <b>\${n}</b> \u{1F4A5} &nbsp;VS&nbsp; AI <b>\${a}</b> \u{1F4A5}</div>
       <div class="w">\${!sel.length ? 'Next round!' : win ? '\u{1F3C6} You beat the AI!' : tie ? '\u{1F91D} Tie with the AI' : n === 0 ? '\u2728 Zero blackout!' : 'The AI did better this time'}</div></div>\`;
    if (n) setTimeout(() => buzz([60, 40, 60]), rows.length * 160);
    if (win || (sel.length && n === 0)) setTimeout(() => { confetti(); buzz([20, 40, 20, 40, 80]); }, rows.length * 160 + 350);
  }
}
function confetti() {
  if (reduce) return; const C = ['#ffaf01', '#ff8204', '#fa500f', '#3fae5a', '#5aa0e8', '#e61300'];
  for (let i = 0; i < 60; i++) { const c = document.createElement('i'); c.className = 'conf';
    c.style.left = Math.random() * 100 + 'vw'; c.style.background = C[i % C.length];
    c.style.animationDuration = 1.6 + Math.random() * 1.6 + 's'; c.style.animationDelay = Math.random() * .4 + 's';
    document.body.appendChild(c); setTimeout(() => c.remove(), 3800); }
}

/* ---------- minuteur : d\xE9grad\xE9 qui se vide + secondes restantes ---------- */
let lastSec = -1;
function tickTimer() {
  if (cur.phase === 'lobby' || cur.phase === 'intro') { $('tbar').style.transform = 'scaleX(0)'; $('sec').textContent = ''; }
  else if (cur.t0) {
    const e = Date.now() / 1000 + skew - cur.t0;
    const [a, b, lbl] = cur.phase === 'vote' ? [VOTE_AT, REVEAL_AT, ''] : cur.phase === 'reveal' ? [REVEAL_AT, ROUND_S, 'next in '] : [0, VOTE_AT, ''];
    const left = Math.max(0, b - e), k = Math.max(0, Math.min(1, left / (b - a))), sec = Math.ceil(left), hurry = cur.phase === 'vote' && left <= 5;
    $('tbar').style.transform = \`scaleX(\${k})\`; $('timer').classList.toggle('hurry', hurry);
    $('sec').textContent = cur.phase === 'vote' || cur.phase === 'reveal' ? lbl + sec + ' s' : '';
    $('sec').classList.toggle('hurry', hurry);
    if (hurry && sec !== lastSec) { const sel = mine[cur.round] || [];
      if (sel.length < NRES && $('res')) { const r = $('res'); r.classList.remove('nudge'); void r.offsetWidth; r.classList.add('nudge');
        const h = $('hint'); h.textContent = \`\${NRES - sel.length} \${NRES - sel.length > 1 ? 'batteries' : 'battery'} left to place!\`; h.classList.add('on'); buzz(15); } }
    lastSec = sec;
  }
  requestAnimationFrame(tickTimer);
}
async function poll() {
  try { const r = await (await fetch('api/round?c=' + client, { cache: 'no-store' })).json();
    if (r.now) skew = r.now - Date.now() / 1000;
    if ($('onl') && r.online) $('onl').textContent = r.online;
    if (r.phase === 'intro' && (cur.phase !== 'intro' || r.t0 !== cur.t0)) { const sp = $('splash'); if (sp) sp.remove(); SimIntro.play({ sound: true }); }
    if (r.phase === 'wait' && cur.phase === 'intro' && SimIntro.isOpen) SimIntro.close();
    if (r.round !== cur.round || r.phase !== cur.phase || r.scenario !== cur.scenario) { const cur0 = cur.phase; cur = r; if (r.phase === 'vote') { buzz(30); if (SimIntro.isOpen) SimIntro.notice('\u{1F5F3}\uFE0F Voting is open \u2014 tap to play!'); } render(); } else cur = r; }
  catch (e) { $('title').textContent = 'Offline'; }
}
/* ---------- accueil \xAB comment jouer \xBB : mockup/sim-onboard.js (s'ouvre seul la 1re fois, \xAB ? \xBB pour le revoir) ---------- */
function intro() { const sp = $('splash'); if (sp) sp.remove(); try { localStorage.seenIntro = 1; } catch (_) {} SimIntro.play({ sound: true }); }
$('help').onclick = intro;
(function splash() { const d = document.createElement('div'); d.id = 'splash';
  d.innerHTML = '<div style="font-size:64px">\u26A1\u{1F50B}</div><h1>HOLD THE<br>TEXAS GRID</h1><button class="go">\u25B6 JOIN THE GAME \u{1F50A}</button><button class="no">How to play (25 s)</button>';
  document.body.appendChild(d);
  d.querySelector('.go').onclick = () => { SimIntro.unlock(); SimIntro.sfx('coin'); buzz(20); d.remove(); };
  d.querySelector('.no').onclick = () => { SimIntro.unlock(); intro(); }; })();
poll(); setInterval(poll, 1000); requestAnimationFrame(tickTimer);
<\/script></body></html>
`, "text/html; charset=utf-8"], "/sim-days.js": ['/* Journ\xE9es r\xE9elles du r\xE9seau du Texas pour le jeu (g\xE9n\xE9r\xE9 depuis data/grid/*.json de la branche msitral).\n   Charge horaire EIA-930 par zone ERCOT (MW) ; pr\xE9vision J+1 Timestral (m\xE9diane, q10, q90) ; pic = max du jour.\n   cap = capacit\xE9 du jeu : 95 % du pic des 7 jours pr\xE9c\xE9dents (hypoth\xE8se de jeu, pas une capacit\xE9 ERCOT r\xE9elle). */\nwindow.SimDays = {"source":"EIA-930 via ClickHouse, run texas-test-champion","days":[{"date":"2026-11-20","model":"mistralai/Timestral-123M","zones":{"COAST":{"cap":13764,"a":13576,"m":13782,"q10":13256,"q90":14301,"act":[13405,13193,12999,12751,12279,11729,11306,11056,10893,10844,11007,11455,12036,12285,12593,12810,13011,13234,13413,13576,13539,13503,13440,13384],"med":[13545,13332,13083,12740,12253,11746,11281,11014,10826,10772,10912,11342,11964,12273,12528,12746,12916,13098,13295,13537,13713,13782,13686,13618],"hist":[13209,13051,12833,12508,12050,11574,11214,10978,10832,10810,10981,11427,12048,12283,12510,12683,12835,12962,13076,13279,13431,13583,13512,13465]},"EAST":{"cap":1815,"a":1756,"m":1776,"q10":1653,"q90":1892,"act":[1707,1669,1729,1664,1549,1493,1435,1413,1401,1387,1425,1488,1640,1635,1540,1467,1405,1498,1504,1566,1514,1547,1674,1756],"med":[1776,1736,1722,1690,1618,1537,1441,1406,1384,1387,1420,1497,1572,1579,1491,1434,1427,1416,1420,1434,1471,1516,1630,1710],"hist":[1727,1674,1757,1725,1651,1555,1472,1461,1435,1461,1491,1587,1640,1652,1532,1466,1477,1386,1406,1415,1467,1489,1581,1672]},"FWEST":{"cap":7284,"a":7495,"m":7428,"q10":7334,"q90":7634,"act":[7429,7422,7438,7471,7426,7415,7412,7396,7381,7394,7385,7429,7495,7319,7388,7371,7281,7221,7233,7257,7271,7333,7418,7490],"med":[7396,7370,7343,7323,7313,7302,7395,7378,7357,7338,7330,7338,7346,7336,7348,7365,7373,7378,7393,7414,7428,7421,7387,7366],"hist":[7471,7409,7273,7172,7204,7229,7276,7308,7298,7231,7270,7347,7444,7439,7416,7469,7304,7266,7287,7331,7319,7381,7344,7335]},"NORTH":{"cap":1800,"a":1494,"m":1548,"q10":1421,"q90":1655,"act":[1463,1494,1479,1455,1415,1357,1317,1322,1251,1226,1239,1277,1359,1385,1431,1421,1398,1421,1405,1395,1389,1398,1418,1475],"med":[1489,1466,1436,1406,1378,1350,1318,1300,1297,1311,1343,1405,1475,1519,1546,1548,1533,1514,1503,1501,1499,1490,1477,1472],"hist":[1485,1438,1441,1424,1407,1420,1371,1354,1380,1404,1399,1464,1572,1602,1627,1609,1562,1545,1490,1424,1470,1459,1435,1440]},"NCENT":{"cap":14921,"a":15363,"m":14609,"q10":13839,"q90":15325,"act":[14692,14700,14529,14299,13666,12848,12239,11752,11550,11509,11801,12392,13534,13915,14108,14343,14603,14694,14834,15021,15335,15363,15321,15325],"med":[14332,14192,13931,13543,12886,12133,12131,11599,11276,11166,11358,11982,13080,13718,13965,14117,14131,14172,14233,14380,14503,14524,14530,14609],"hist":[14385,14264,13993,13641,13034,12282,11710,11278,11041,11057,11418,12165,13357,13822,13897,13892,13936,14004,14055,14276,14476,14573,14673,14485]},"SOUTH":{"cap":4840,"a":4534,"m":4453,"q10":4240,"q90":4685,"act":[4421,4340,4270,4175,3995,3807,3639,3527,3463,3459,3454,3535,3838,3884,3832,3796,4001,4104,4160,4370,4376,4425,4508,4534],"med":[4341,4294,4224,4119,3971,3806,3665,3577,3515,3500,3505,3615,3822,3840,3859,3897,3944,4061,4184,4287,4347,4400,4453,4452],"hist":[4294,4228,4159,4096,3978,3776,3634,3573,3448,3468,3438,3556,3867,3854,3821,3818,3893,3942,4034,4071,4184,4243,4295,4372]},"SCENT":{"cap":8528,"a":8658,"m":8640,"q10":8249,"q90":9019,"act":[8658,8591,8429,8151,7774,7342,7026,6774,6691,6659,6790,7117,7706,7999,8079,8011,7964,7967,8040,8207,8374,8508,8534,8634],"med":[8640,8567,8375,8090,7742,7337,7016,6764,6608,6552,6652,6980,7547,7869,8006,8047,8022,8002,8048,8171,8304,8427,8494,8556],"hist":[8617,8523,8373,8112,7755,7341,7021,6809,6691,6643,6797,7167,7771,7995,8089,8069,8042,7970,7944,8060,8151,8244,8351,8516]},"WEST":{"cap":2355,"a":2065,"m":2106,"q10":1900,"q90":2370,"act":[2065,1929,1810,1473,1476,1611,1605,1649,1612,1611,1626,1714,1741,1827,1800,1601,1491,1453,1384,1367,1404,1472,1427,1646],"med":[2097,2106,2080,2029,1963,1901,1654,1688,1720,1776,1859,1976,2080,2079,2001,1905,1841,1806,1793,1800,1805,1820,1853,1928],"hist":[2098,2222,2236,2159,2026,1942,2003,2114,2160,2132,2197,2297,2423,2479,2211,1976,1884,1648,1779,1764,1710,1664,1604,1999]}}},{"date":"2026-11-17","model":"mistralai/Timestral-123M","zones":{"COAST":{"cap":13764,"a":12869,"m":13090,"q10":12566,"q90":13605,"act":[12869,12742,12610,12313,11850,11362,11054,10869,10778,10805,11031,11587,12312,12505,12625,12621,12573,12571,12514,12610,12653,12757,12747,12841],"med":[12539,12421,12268,12006,11556,11125,10996,10757,10597,10578,10723,11104,11643,11917,12157,12349,12464,12590,12719,12866,12970,13012,13020,13090],"hist":[12674,12614,12470,12205,11779,11306,10925,10708,10615,10627,10863,11387,12093,12406,12582,12630,12643,12617,12553,12579,12591,12592,12580,12769]},"EAST":{"cap":3141,"a":1882,"m":1757,"q10":1570,"q90":1991,"act":[1794,1772,1779,1756,1676,1635,1588,1569,1545,1604,1620,1745,1882,1813,1605,1418,1387,1393,1327,1304,1248,1274,1483,1667],"med":[1757,1738,1704,1656,1577,1501,1587,1556,1547,1564,1594,1651,1715,1692,1549,1414,1332,1321,1312,1298,1299,1345,1511,1697],"hist":[1897,1888,1848,1794,1697,1605,1551,1517,1518,1512,1551,1656,1759,1711,1564,1466,1438,1458,1413,1314,1278,1283,1514,1736]},"FWEST":{"cap":7422,"a":7558,"m":7382,"q10":7294,"q90":7618,"act":[7147,7310,7370,7312,7300,7392,7374,7371,7370,7395,7382,7378,7396,7233,7556,7392,7461,7558,7451,7528,7528,7471,7403,7386],"med":[7379,7381,7378,7367,7349,7326,7382,7354,7325,7304,7289,7278,7272,7258,7256,7265,7277,7278,7270,7256,7244,7223,7185,7156],"hist":[7506,7526,7505,7464,7521,7507,7446,7359,7278,7293,7272,7269,7347,7376,7359,7274,7141,7192,7183,7195,7211,7134,6957,7040]},"NORTH":{"cap":1800,"a":1684,"m":1680,"q10":1300,"q90":1999,"act":[1627,1684,1574,1524,1458,1385,1318,1312,1317,1353,1376,1438,1492,1493,1535,1533,1485,1416,1385,1383,1351,1348,1380,1454],"med":[1680,1663,1641,1621,1600,1583,1349,1332,1323,1323,1335,1373,1427,1467,1497,1509,1509,1498,1491,1486,1472,1444,1413,1393],"hist":[1732,1767,1816,1835,1806,1813,1807,1784,1777,1787,1783,1825,1868,1879,1895,1875,1812,1806,1816,1793,1767,1614,1554,1583]},"NCENT":{"cap":15858,"a":15706,"m":15543,"q10":14185,"q90":16747,"act":[14915,14855,14751,14339,13672,13001,12609,12389,12286,12382,12853,13813,15226,15706,15401,14973,14492,14101,13869,13825,13726,13648,13858,14383],"med":[15543,15307,14921,14374,13580,12754,12369,11967,11734,11708,11907,12555,13501,14095,14354,14492,14442,14327,14229,14304,14446,14547,14686,15005],"hist":[15372,15268,14914,14397,13620,12808,12201,11818,11660,11673,11946,12721,13987,14581,14721,14747,14544,14163,13826,13690,13655,13660,13821,14387]},"SOUTH":{"cap":4840,"a":4252,"m":4257,"q10":3936,"q90":4589,"act":[4241,4193,4230,4167,3960,3729,3612,3581,3549,3540,3535,3684,3907,3886,3859,3854,3868,3887,3921,3993,4066,4151,4177,4252],"med":[4129,4075,3974,3842,3701,3565,3579,3486,3417,3396,3426,3514,3671,3729,3774,3803,3834,3914,4001,4080,4128,4166,4217,4257],"hist":[4881,4807,4671,4501,4255,3910,3700,3558,3470,3415,3440,3550,3803,3884,3993,4021,4040,3993,3970,3972,3925,3913,3996,4089]},"SCENT":{"cap":8646,"a":8887,"m":8744,"q10":8162,"q90":9326,"act":[8887,8883,8759,8500,8099,7683,7407,7239,7180,7210,7412,7868,8574,8866,8723,8335,8014,7806,7690,7654,7718,7814,7989,8262],"med":[8655,8586,8398,8089,7675,7254,7323,7064,6909,6883,7023,7362,7877,8215,8358,8393,8358,8320,8297,8313,8340,8423,8563,8744],"hist":[8569,8511,8384,8118,7694,7266,6967,6777,6698,6700,6869,7251,7893,8255,8448,8494,8489,8350,8302,8162,8016,8095,8239,8519]},"WEST":{"cap":2126,"a":2064,"m":2032,"q10":1828,"q90":2178,"act":[1961,1965,1944,1997,1946,1902,1819,1819,1854,1891,1882,1978,2049,2047,2064,2014,1934,1851,1785,1795,1843,1888,1807,1867],"med":[2026,2032,2030,2022,2006,1986,1879,1861,1850,1852,1876,1923,1964,1979,1973,1959,1942,1926,1914,1900,1890,1891,1898,1920],"hist":[1870,1837,1942,2123,2025,2054,2094,2057,2019,2003,2062,2112,2188,2214,2223,2238,2208,2224,2173,2126,2069,1957,1792,1849]}}},{"date":"2026-11-24","model":"mistralai/Timestral-123M","zones":{"COAST":{"cap":14080,"a":13325,"m":12899,"q10":12312,"q90":13453,"act":[13086,12954,12797,12539,12129,11695,11298,11044,10873,10848,10982,11363,11838,12182,12494,12759,12934,12886,12782,12790,12878,12941,13028,13325],"med":[12899,12780,12619,12328,11863,11380,11293,11040,10875,10822,10937,11314,11866,12176,12374,12525,12605,12649,12638,12643,12627,12596,12644,12820],"hist":[14046,13636,13260,12846,12290,11695,11225,10922,10735,10685,10837,11177,11625,11955,12372,12697,12902,13040,12959,12926,12910,12879,12868,13094]},"EAST":{"cap":1815,"a":2034,"m":1871,"q10":1711,"q90":2040,"act":[1866,1821,1797,1750,1706,1610,1547,1556,1534,1535,1526,1654,1772,1841,1884,1822,1759,1767,1783,1827,1832,1888,1962,2034],"med":[1766,1757,1744,1701,1629,1557,1548,1521,1525,1555,1614,1718,1836,1871,1800,1688,1613,1568,1514,1463,1449,1498,1676,1826],"hist":[1777,1723,1686,1614,1496,1414,1403,1372,1363,1383,1403,1486,1597,1672,1678,1555,1492,1448,1409,1366,1364,1357,1606,1802]},"FWEST":{"cap":7420,"a":7819,"m":7634,"q10":7562,"q90":7805,"act":[7619,7752,7658,7703,7623,7647,7655,7695,7651,7666,7672,7742,7701,7773,7731,7675,7774,7819,7756,7698,7692,7668,7625,7500],"med":[7520,7521,7512,7495,7473,7447,7634,7619,7605,7592,7582,7584,7590,7580,7576,7580,7588,7594,7597,7603,7602,7589,7554,7531],"hist":[7710,7810,7805,7764,7695,7625,7579,7603,7618,7635,7632,7679,7773,7790,7716,7696,7722,7740,7724,7661,7635,7674,7621,7576]},"NORTH":{"cap":1634,"a":1880,"m":1657,"q10":1505,"q90":1796,"act":[1556,1559,1549,1596,1589,1560,1552,1584,1587,1577,1630,1693,1780,1845,1873,1862,1880,1873,1832,1824,1810,1803,1773,1765],"med":[1499,1482,1456,1428,1399,1367,1521,1489,1468,1462,1475,1515,1576,1623,1652,1657,1631,1592,1562,1545,1533,1516,1509,1525],"hist":[1625,1629,1629,1614,1561,1516,1458,1414,1401,1389,1410,1464,1573,1644,1693,1720,1667,1561,1531,1502,1499,1467,1435,1482]},"NCENT":{"cap":14921,"a":17241,"m":16096,"q10":15101,"q90":17196,"act":[15301,15306,15184,14866,14161,13519,13118,12828,12765,12825,13110,13821,14724,15442,15995,16372,16601,16613,16536,16501,16422,16413,16614,17241],"med":[14072,14112,13966,13626,13051,12325,13052,12809,12786,12923,13297,14083,15298,16009,16096,16024,15810,15497,15181,14983,14822,14724,14862,15283],"hist":[13639,13621,13448,13194,12725,11787,11398,11324,11567,11694,11930,12668,13759,14739,15233,15603,15505,15190,14783,14478,14266,13965,14045,14622]},"SOUTH":{"cap":4418,"a":4358,"m":4264,"q10":3983,"q90":4565,"act":[4264,4192,4100,4087,3999,3836,3696,3600,3539,3517,3426,3593,3796,3952,3963,4032,4154,4191,4153,4041,4170,4202,4243,4358],"med":[4264,4233,4171,4069,3925,3773,3702,3623,3563,3539,3542,3614,3799,3844,3812,3800,3782,3786,3792,3816,3837,3862,3927,4018],"hist":[4583,4511,4279,4123,4056,3914,3742,3650,3557,3540,3535,3491,3717,3800,3758,3739,3717,3725,3728,3745,3763,3811,3915,4095]},"SCENT":{"cap":8443,"a":9459,"m":8730,"q10":8350,"q90":9173,"act":[8741,8723,8624,8433,8104,7771,7451,7241,7112,7079,7213,7540,7960,8351,8566,8684,8687,8767,8836,8846,8916,8987,9121,9459],"med":[8571,8559,8391,8116,7754,7361,7483,7284,7188,7190,7348,7738,8374,8730,8711,8526,8320,8138,8012,7968,7987,8048,8202,8468],"hist":[8409,8231,8058,7836,7471,7083,6817,6664,6609,6630,6825,7201,7780,8257,8401,8411,8296,8158,8001,7940,7956,8025,8165,8429]},"WEST":{"cap":2355,"a":2392,"m":2261,"q10":2144,"q90":2561,"act":[2186,2276,2301,2292,2266,2230,2199,2200,2182,2188,2221,2250,2304,2368,2374,2377,2392,2356,2221,2070,2182,2168,2170,2300],"med":[2169,2186,2154,2106,2059,1991,2194,2171,2155,2151,2189,2222,2250,2261,2254,2232,2192,2155,2105,2063,2022,2011,2033,2113],"hist":[2329,2302,2306,2256,2241,2184,2130,2071,2120,2148,2271,2378,2345,2310,2289,2218,2179,2162,2132,2093,2016,1985,1989,2116]}}},{"date":"2026-11-10","model":"mistralai/Timestral-123M","zones":{"COAST":{"cap":16062,"a":13582,"m":13715,"q10":12730,"q90":14730,"act":[13006,12861,12683,12365,11852,11376,11031,10784,10643,10607,10791,11252,11834,12026,12303,12631,12858,13025,13300,13582,13421,13283,13170,13230],"med":[12696,12605,12473,12224,11830,11456,11015,10800,10656,10726,10979,11439,11894,12124,12446,12788,13044,13277,13456,13629,13715,13677,13576,13563],"hist":[12686,12606,12464,12225,11751,11275,10933,10679,10545,10556,10771,11255,11792,12012,12302,12588,12767,12857,12871,12847,12710,12650,12631,12869]},"EAST":{"cap":2013,"a":1732,"m":1760,"q10":1636,"q90":1877,"act":[1728,1654,1645,1609,1515,1451,1390,1305,1266,1267,1297,1377,1443,1453,1446,1404,1334,1386,1529,1585,1575,1603,1697,1732],"med":[1738,1689,1635,1582,1512,1442,1401,1378,1357,1350,1380,1446,1512,1512,1491,1489,1498,1505,1513,1534,1563,1604,1703,1760],"hist":[1481,1442,1414,1427,1405,1383,1324,1327,1305,1300,1345,1380,1450,1443,1457,1471,1481,1430,1471,1519,1493,1491,1612,1678]},"FWEST":{"cap":7407,"a":7615,"m":7402,"q10":7035,"q90":7698,"act":[7248,7168,7008,6990,6899,6891,6860,6792,6771,6756,6828,6982,6985,6996,7137,7447,7494,7515,7548,7575,7615,7605,7411,7173],"med":[7188,7174,7162,7152,7152,7143,6900,6908,6916,6928,6945,6968,6993,7015,7085,7156,7235,7308,7353,7384,7402,7384,7306,7203],"hist":[7038,7039,7050,7054,7144,7168,7100,7123,7183,7187,7160,7163,7206,7206,7123,7047,7148,7165,7067,7016,7075,6998,7005,7098]},"NORTH":{"cap":1571,"a":1679,"m":1566,"q10":1434,"q90":1688,"act":[1580,1461,1378,1330,1283,1219,1174,1132,1115,1104,1167,1311,1343,1338,1529,1623,1657,1676,1663,1662,1679,1675,1624,1530],"med":[1480,1455,1418,1374,1337,1295,1180,1176,1180,1198,1232,1295,1363,1408,1439,1465,1488,1509,1533,1554,1566,1562,1550,1539],"hist":[1367,1350,1270,1208,1420,1255,1270,1223,1176,1162,1175,1262,1422,1498,1518,1553,1597,1549,1541,1549,1478,1393,1377,1487]},"NCENT":{"cap":17059,"a":15788,"m":15710,"q10":14896,"q90":16534,"act":[15073,14906,14571,14016,13214,12315,11636,11246,11014,10941,11130,11742,12735,13205,13441,13789,14214,14466,14827,15293,15614,15788,15608,15656],"med":[15054,14810,14403,13820,13034,12299,11566,11153,10944,10939,11295,12081,12866,13229,13552,13938,14280,14626,14997,15360,15632,15710,15687,15685],"hist":[14010,13712,13319,12875,12323,11910,11338,10875,10742,10707,10923,11610,12616,13164,13445,13811,13933,14082,14140,14273,14522,14463,14428,14810]},"SOUTH":{"cap":5538,"a":4321,"m":4618,"q10":4275,"q90":4959,"act":[4321,4302,4241,4088,3947,3833,3748,3663,3575,3545,3590,3620,3877,3881,3877,3968,3922,3972,3950,3999,3956,3930,4010,4052],"med":[4618,4573,4492,4364,4219,4078,3707,3606,3565,3578,3631,3724,3795,3812,3874,3939,4009,4092,4171,4229,4288,4321,4335,4336],"hist":[4529,4496,4449,4330,4228,4071,3873,3614,3559,3616,3693,3764,3819,3898,3992,4089,4079,4102,4073,4058,4097,4077,4139,4247]},"SCENT":{"cap":10429,"a":8688,"m":8791,"q10":8393,"q90":9207,"act":[8688,8613,8407,8116,7725,7269,6930,6697,6563,6477,6616,6884,7443,7730,7878,7968,8082,8140,8204,8228,8231,8223,8268,8469],"med":[8593,8483,8274,7967,7562,7179,6864,6615,6471,6459,6616,6948,7375,7666,7840,7970,8075,8179,8281,8385,8497,8586,8657,8791],"hist":[8432,8343,8182,7910,7528,7118,6786,6555,6454,6422,6527,6837,7378,7694,7857,7915,8034,8192,8177,8093,8081,8117,8183,8453]},"WEST":{"cap":2130,"a":1892,"m":2118,"q10":2014,"q90":2202,"act":[1889,1892,1865,1863,1726,1615,1712,1705,1693,1661,1706,1752,1818,1821,1745,1777,1801,1805,1779,1748,1747,1747,1763,1821],"med":[2118,2108,2083,2050,2004,1961,1630,1639,1652,1670,1699,1752,1804,1824,1820,1813,1827,1853,1872,1892,1910,1935,1945,1946],"hist":[2150,2147,2112,2094,2057,2014,1965,1928,1823,1725,1727,1766,1795,1824,1804,1771,1798,1786,1777,1766,1769,1654,1800,1809]}}},{"date":"2026-11-27","model":"mistralai/Timestral-123M","zones":{"COAST":{"cap":14080,"a":12920,"m":13576,"q10":13063,"q90":14173,"act":[12288,12226,12272,12279,12132,11981,11811,11723,11679,11681,11841,12130,12429,12580,12823,12920,12818,12620,12394,12201,12117,12128,12163,12434],"med":[13576,13565,13475,13297,12985,12612,11811,11678,11582,11587,11701,11974,12330,12578,12778,12855,12837,12773,12644,12533,12434,12363,12380,12519],"hist":[13430,13433,13427,13334,13071,12770,12496,12293,12165,12163,12284,12548,12853,13029,13239,13301,13247,13088,12833,12548,12318,12154,12065,12267]},"EAST":{"cap":2042,"a":2203,"m":2100,"q10":1928,"q90":2286,"act":[1844,1886,1909,1870,1875,1845,1859,1865,1886,1921,1972,2065,2152,2203,1998,1753,1619,1515,1439,1387,1402,1388,1524,1686],"med":[2076,2093,2100,2085,2053,2001,1801,1792,1798,1836,1879,1948,2035,2030,1870,1640,1490,1420,1375,1345,1347,1378,1509,1647],"hist":[2012,2028,2052,2047,2023,1957,1923,1897,1904,1943,1995,2065,2145,2150,1985,1845,1766,1620,1525,1397,1393,1334,1532,1736]},"FWEST":{"cap":7600,"a":7716,"m":7946,"q10":7704,"q90":8161,"act":[7486,7561,7596,7590,7511,7516,7588,7573,7589,7616,7605,7659,7716,7380,7321,7384,7391,7365,7293,7229,7279,7259,7301,7438],"med":[7408,7383,7367,7350,7330,7312,7499,7478,7470,7477,7495,7554,7620,7670,7770,7857,7888,7914,7921,7937,7946,7913,7796,7646],"hist":[7267,7279,7256,7234,7218,7208,7164,7086,7136,7333,7424,7631,7663,7721,7888,7984,8000,7968,7913,7876,7825,7793,7735,7514]},"NORTH":{"cap":1818,"a":1766,"m":1739,"q10":1585,"q90":1880,"act":[1595,1615,1610,1581,1555,1503,1427,1401,1504,1530,1572,1655,1712,1756,1766,1722,1676,1609,1549,1520,1493,1516,1517,1435],"med":[1548,1547,1523,1489,1458,1425,1465,1450,1452,1470,1508,1577,1660,1716,1739,1718,1674,1622,1581,1554,1533,1519,1514,1527],"hist":[1513,1612,1579,1500,1471,1455,1526,1457,1479,1661,1695,1755,1819,1874,1914,1878,1828,1760,1648,1552,1510,1508,1525,1548]},"NCENT":{"cap":17030,"a":16462,"m":16325,"q10":14980,"q90":17682,"act":[14149,14201,14437,14566,14401,14215,14068,14047,14165,14398,14766,15371,16045,16462,16157,15421,14602,13915,13296,12916,12679,12763,12809,13218],"med":[16112,16212,16160,15914,15423,14840,14045,13941,13935,14085,14402,14981,15833,16325,16202,15861,15389,14930,14447,14087,13823,13727,13788,14028],"hist":[16004,16098,16166,16092,15742,15294,14951,14725,14710,14892,15250,15803,16462,17053,17123,16908,16472,15863,15077,14329,13686,13345,13277,13789]},"SOUTH":{"cap":4418,"a":4147,"m":4376,"q10":4081,"q90":4687,"act":[4006,4046,4090,4084,4046,4004,3927,3842,3795,3772,3770,3878,3984,4058,4140,4147,4054,4039,3983,3927,3956,4026,4029,4075],"med":[4367,4376,4343,4302,4218,4095,3916,3877,3815,3788,3795,3882,4055,4097,4029,3992,3978,3968,3956,3968,3980,4029,4085,4167],"hist":[4332,4343,4352,4376,4311,4276,4188,4134,4091,4082,4151,4225,4413,4470,4290,4402,4350,4227,4110,3964,3859,3860,3852,3907]},"SCENT":{"cap":9759,"a":9322,"m":9179,"q10":8689,"q90":9668,"act":[8046,8085,8200,8236,8153,8034,7905,7823,7844,7917,8097,8398,8799,9142,9322,9031,8516,8062,7729,7582,7519,7637,7711,7935],"med":[9080,9179,9121,8983,8773,8495,7892,7798,7762,7807,7962,8262,8692,8992,8998,8727,8376,8070,7841,7711,7653,7673,7761,7944],"hist":[9123,9224,9278,9241,9095,8884,8715,8578,8553,8593,8714,9013,9393,9735,9803,9593,9251,8854,8435,8069,7823,7715,7679,7825]},"WEST":{"cap":2443,"a":2386,"m":2288,"q10":2124,"q90":2440,"act":[2162,2173,2168,2159,2120,2122,2043,2116,2092,2182,2238,2257,2319,2353,2386,2254,1873,1935,1926,1901,1886,1928,1897,1933],"med":[2192,2243,2240,2221,2201,2165,2107,2101,2103,2126,2166,2211,2266,2288,2257,2137,1999,1914,1876,1854,1842,1848,1888,1971],"hist":[2186,2204,2207,2202,2227,2216,2195,2210,2216,2243,2280,2354,2420,2497,2473,2386,2309,2222,2127,2010,1996,1957,1947,2083]}}},{"date":"2026-11-13","model":"mistralai/Timestral-123M","zones":{"COAST":{"cap":15409,"a":14489,"m":14601,"q10":13959,"q90":15149,"act":[13710,13358,13053,12649,12058,11485,11060,10787,10595,10524,10613,11053,11654,11905,12269,12538,12792,13103,13422,13863,14257,14489,14358,13986],"med":[13875,13579,13249,12797,12156,11637,11060,10794,10570,10514,10664,11034,11486,11758,12088,12462,12768,13140,13572,14045,14418,14601,14498,14249],"hist":[13796,13609,13353,12937,12216,11804,11398,11103,10894,10832,10964,11400,11958,12159,12480,12793,13092,13372,13617,14016,14275,14463,14349,13992]},"EAST":{"cap":3141,"a":1684,"m":3193,"q10":1753,"q90":3713,"act":[1623,1679,1566,1528,1479,1412,1327,1338,1304,1277,1304,1391,1456,1431,1283,1238,1285,1278,1313,1310,1320,1371,1557,1684],"med":[3193,3146,3092,3037,2964,2909,1346,1308,1281,1267,1270,1301,1369,1368,1268,1219,1223,1235,1247,1260,1295,1343,1457,1541],"hist":[3271,3211,3112,3088,3014,2984,2957,2935,2894,2938,2910,3008,3084,3048,2867,2181,1291,1329,1367,1393,1412,1447,1581,1560]},"FWEST":{"cap":7422,"a":7667,"m":7721,"q10":7502,"q90":7912,"act":[7020,6974,7040,7269,7186,7125,7021,6937,6913,6979,6917,6805,6944,6955,7457,7573,7568,7620,7593,7606,7645,7667,7550,7526],"med":[7228,7188,7173,7166,7162,7149,7114,7099,7082,7073,7077,7107,7147,7194,7338,7461,7542,7615,7665,7711,7721,7677,7521,7366],"hist":[7005,6954,6936,6774,6724,6790,6798,6780,6814,6910,6979,7051,7113,7211,7406,7517,7612,7675,7720,7757,7804,7813,7456,7072]},"NORTH":{"cap":1648,"a":1555,"m":1499,"q10":1339,"q90":1634,"act":[1372,1295,1258,1338,1156,1097,1032,967,1172,1324,1235,1220,1302,1308,1512,1555,1549,1423,1428,1376,1343,1273,1231,1273],"med":[1435,1394,1343,1294,1253,1216,1116,1154,1172,1179,1198,1239,1291,1337,1384,1421,1442,1454,1466,1483,1499,1499,1469,1422],"hist":[1324,1289,1260,1213,1158,1164,1205,1339,1322,1297,1286,1311,1370,1394,1451,1528,1530,1545,1569,1572,1614,1663,1619,1379]},"NCENT":{"cap":15858,"a":14701,"m":14167,"q10":13223,"q90":15448,"act":[14701,14263,13972,13934,13075,12279,11580,11077,10839,10796,11007,11597,12555,13095,13348,13560,13565,13762,13789,14029,14225,14245,14200,14199],"med":[13793,13409,12901,12193,11294,10496,11502,10967,10582,10368,10322,10654,11411,11951,12410,12836,13043,13284,13531,13803,14038,14151,14094,14167],"hist":[13897,13391,12911,12216,11264,10308,9936,9426,9121,8926,9136,9719,10696,11250,11675,12624,13720,13967,14272,14773,15187,15457,15461,15033]},"SOUTH":{"cap":5091,"a":4650,"m":4656,"q10":4315,"q90":5005,"act":[4463,4365,4194,4124,4003,3849,3729,3623,3548,3499,3494,3573,3769,3786,3870,3950,3987,4191,4346,4490,4466,4499,4650,4534],"med":[4360,4309,4199,4045,3902,3767,3720,3594,3512,3487,3478,3537,3660,3706,3785,3864,3971,4146,4320,4471,4588,4644,4656,4623],"hist":[4255,4237,4152,3925,3837,3721,3618,3579,3511,3479,3528,3553,3849,3917,3866,3766,3847,4081,4267,4375,4456,4493,4529,4417]},"SCENT":{"cap":9607,"a":8977,"m":9020,"q10":8514,"q90":9497,"act":[8671,8458,8204,7825,7668,7212,6842,6602,6466,6396,6478,6753,7305,7603,7799,7970,7990,8001,8217,8492,8766,8977,8957,8858],"med":[8881,8619,8255,7768,7246,6798,6857,6554,6355,6283,6350,6552,6968,7248,7477,7629,7758,7910,8152,8431,8709,8932,9020,8938],"hist":[8781,8613,8228,7486,7043,6576,6816,6671,6510,6422,6557,6795,7342,7590,7819,7826,7854,8000,8213,8532,8824,9052,9101,8729]},"WEST":{"cap":2042,"a":2073,"m":1941,"q10":1779,"q90":2100,"act":[2073,2034,1813,1819,1785,1742,1717,1711,1712,1764,1811,1877,1996,1996,2030,1993,1932,1962,1956,1915,1998,1986,2001,2029],"med":[1920,1927,1913,1879,1834,1790,1724,1721,1727,1739,1769,1822,1876,1891,1864,1834,1830,1835,1842,1847,1858,1883,1911,1941],"hist":[1875,1920,1909,1882,1828,1780,1744,1746,1779,1815,1854,1910,1983,1993,1899,1832,1809,1811,1907,1913,1759,1846,1910,2062]}}},{"date":"2026-11-06","model":"mistralai/Timestral-123M","zones":{"COAST":{"cap":16795,"a":16220,"m":16304,"q10":15489,"q90":16905,"act":[15056,14623,14260,13784,13081,12390,11902,11494,11248,11143,11310,11691,12175,12433,12976,13473,14043,14643,15198,15804,16178,16220,15830,15297],"med":[14824,14507,14116,13610,12950,12343,11838,11488,11225,11170,11340,11727,12090,12380,12884,13456,14006,14537,15150,15718,16146,16304,16045,15497],"hist":[14424,13992,13644,13213,12599,11994,11518,11197,10983,10848,10980,11426,11951,12212,12644,13100,13550,14059,14591,15221,15777,16117,15974,15459]},"EAST":{"cap":2014,"a":1849,"m":1794,"q10":1686,"q90":1888,"act":[1849,1771,1707,1660,1572,1466,1389,1325,1347,1284,1284,1348,1416,1445,1371,1356,1404,1395,1416,1428,1527,1532,1653,1687],"med":[1794,1748,1701,1630,1527,1431,1391,1355,1326,1308,1329,1408,1480,1427,1312,1279,1288,1299,1304,1353,1423,1509,1654,1746],"hist":[1751,1700,1676,1620,1526,1404,1335,1288,1266,1253,1266,1349,1445,1430,1250,1249,1332,1361,1409,1438,1512,1599,1770,1851]},"FWEST":{"cap":7583,"a":7797,"m":7510,"q10":7281,"q90":7718,"act":[7446,7398,7406,7349,7337,7346,7454,7501,7449,7453,7419,7436,7496,7526,7603,7686,7686,7747,7755,7780,7797,7765,7419,7335],"med":[7270,7237,7211,7186,7174,7162,7336,7319,7304,7292,7291,7306,7319,7324,7358,7391,7426,7456,7482,7503,7510,7496,7460,7432],"hist":[7326,7374,7474,7467,7435,7426,7405,7404,7403,7424,7456,7581,7769,7724,7653,7682,7732,7708,7677,7692,7721,7663,7569,7462]},"NORTH":{"cap":1580,"a":1649,"m":1476,"q10":1411,"q90":1620,"act":[1617,1593,1551,1524,1508,1487,1407,1380,1388,1396,1403,1458,1531,1595,1641,1648,1639,1636,1638,1638,1649,1642,1579,1573],"med":[1468,1439,1397,1344,1299,1258,1458,1424,1400,1388,1389,1403,1421,1434,1442,1446,1450,1452,1457,1465,1474,1476,1469,1457],"hist":[1511,1428,1403,1402,1350,1269,1231,1262,1324,1179,1185,1122,1284,1322,1282,1330,1370,1399,1437,1478,1486,1511,1527,1555]},"NCENT":{"cap":17115,"a":15978,"m":15552,"q10":14708,"q90":16312,"act":[15978,15578,15195,14545,13553,12536,11762,11183,10772,10624,10774,11283,12209,12711,13024,13361,13484,13656,13852,14126,14225,14267,14201,14324],"med":[15552,15219,14695,13991,13007,12108,11671,11151,10830,10726,10949,11539,12267,12744,13092,13402,13640,13931,14266,14570,14815,14959,14920,14853],"hist":[15292,14934,14469,13896,12967,12028,11338,10962,10716,10563,10712,11348,12363,12762,13156,13490,13847,14206,14753,15301,15755,16131,16067,16054]},"SOUTH":{"cap":5663,"a":5359,"m":5365,"q10":5102,"q90":5755,"act":[5359,5281,5137,4944,4900,4654,4490,4361,4252,4164,4171,4196,4416,4402,4481,4469,4581,4736,4774,4872,4993,5120,5140,5009],"med":[5365,5254,5101,4892,4658,4443,4410,4230,4127,4056,4048,4115,4201,4254,4389,4558,4742,4910,5091,5212,5298,5346,5308,5220],"hist":[5195,5054,4919,4751,4527,4289,4097,3960,3823,3687,3622,3694,3921,4047,4223,4384,4640,4896,4996,5103,5172,5226,5333,5313]},"SCENT":{"cap":10429,"a":10113,"m":9912,"q10":9394,"q90":10399,"act":[10113,9743,9438,9084,8604,8076,7581,7136,6847,6681,6681,6838,7263,7475,7576,7679,7825,7922,8066,8392,8666,8880,8946,8883],"med":[9912,9645,9317,8862,8227,7677,7580,7210,6942,6808,6832,7022,7328,7585,7835,8061,8249,8442,8718,8997,9249,9428,9447,9283],"hist":[9487,9215,8891,8507,7972,7444,7034,6747,6563,6428,6547,6807,7336,7558,7779,8000,8279,8519,8925,9350,9714,10129,10465,10277]},"WEST":{"cap":2130,"a":1998,"m":1992,"q10":1828,"q90":2130,"act":[1998,1946,1723,1701,1848,1784,1742,1741,1769,1778,1783,1810,1896,1933,1941,1939,1928,1874,1867,1828,1859,1710,1762,1751],"med":[1992,1976,1948,1902,1848,1800,1745,1741,1740,1747,1773,1810,1846,1861,1862,1857,1855,1854,1863,1867,1875,1894,1900,1908],"hist":[1779,1847,1892,1918,1862,1694,1688,1631,1716,1718,1733,1766,1839,1867,1850,1838,1830,1881,1959,1983,1928,2003,2046,1997]}}},{"date":"2026-11-03","model":"mistralai/Timestral-123M","zones":{"COAST":{"cap":16795,"a":16907,"m":17239,"q10":15602,"q90":18764,"act":[16709,16281,15864,15415,14750,14079,13549,13131,12767,12576,12665,13039,13476,13720,14134,15092,15931,16763,16907,16438,15954,15659,15286,15056],"med":[15970,15609,15164,14607,13958,13368,13524,13130,12921,12946,13201,13579,13805,14098,14709,15418,16110,16664,17051,17239,17007,16615,16033,15369],"hist":[16314,15810,15359,14844,14179,13469,12873,12424,12123,12044,12183,12594,13130,13430,14032,14731,15532,16279,16909,17508,17679,17564,17223,16794]},"EAST":{"cap":2014,"a":2119,"m":2041,"q10":1907,"q90":2174,"act":[2119,2064,1989,1907,1785,1681,1641,1601,1591,1525,1548,1619,1703,1684,1648,1661,1553,1433,1388,1373,1404,1495,1705,1724],"med":[2041,1995,1913,1824,1719,1639,1610,1574,1536,1523,1543,1604,1648,1655,1664,1682,1695,1698,1694,1712,1728,1750,1793,1818],"hist":[1961,1900,1820,1727,1626,1521,1444,1385,1356,1346,1359,1431,1551,1542,1497,1557,1611,1709,1740,1836,1938,1997,2095,2120]},"FWEST":{"cap":7583,"a":7617,"m":7562,"q10":7261,"q90":7801,"act":[7385,7401,7206,7106,7307,7322,7245,7178,7188,7191,7262,7310,7386,7118,7508,7590,7541,7589,7594,7579,7573,7617,7592,6804],"med":[7413,7402,7391,7368,7337,7294,7282,7254,7231,7213,7193,7187,7193,7206,7250,7315,7383,7447,7501,7539,7562,7532,7444,7349],"hist":[7383,7399,7460,7494,7500,7429,7383,7340,7329,7320,7340,7347,7405,7384,7458,7493,7549,7685,7766,7830,7957,7982,7972,7598]},"NORTH":{"cap":1718,"a":1654,"m":1573,"q10":1461,"q90":1685,"act":[1654,1636,1575,1521,1443,1366,1358,1249,1214,1196,1203,1223,1327,1387,1398,1366,1389,1386,1395,1426,1448,1445,1461,1318],"med":[1573,1546,1507,1445,1387,1336,1322,1300,1290,1299,1325,1362,1394,1413,1424,1435,1445,1454,1464,1473,1484,1486,1478,1466],"hist":[1546,1530,1508,1473,1409,1347,1298,1277,1258,1248,1281,1291,1360,1399,1392,1440,1505,1562,1599,1627,1626,1619,1650,1642]},"NCENT":{"cap":17289,"a":17957,"m":17940,"q10":16877,"q90":18963,"act":[17957,17584,17124,16641,15706,14736,13802,12980,12516,12154,12076,12343,12962,13203,13588,13901,14225,14556,14842,15207,15526,15652,15446,15016],"med":[17940,17518,16895,15992,14972,14074,13868,13271,12903,12809,13021,13562,14010,14258,14542,14876,15158,15526,15881,16157,16366,16381,16208,15993],"hist":[16182,15846,15446,14906,14018,13091,12364,11821,11590,11459,11671,12247,13159,13641,14230,15033,16045,16917,17493,17986,18016,17912,17878,17848]},"SOUTH":{"cap":5663,"a":5829,"m":5785,"q10":5370,"q90":6131,"act":[5829,5662,5466,5301,5043,4801,4606,4411,4376,4307,4288,4325,4529,4556,4765,4872,5067,5279,5346,5464,5523,5622,5531,5378],"med":[5587,5468,5286,5011,4755,4522,4563,4411,4327,4295,4362,4496,4550,4584,4753,4962,5168,5378,5572,5705,5778,5785,5702,5581],"hist":[5455,5345,5186,4974,4709,4495,4266,4148,4092,4040,4037,4127,4274,4377,4544,4790,4958,5374,5659,5832,5904,5961,5949,5830]},"SCENT":{"cap":10392,"a":10978,"m":10732,"q10":10277,"q90":11454,"act":[10978,10753,10411,9992,9439,8912,8458,8146,7932,7839,7778,7879,8169,8275,8422,8605,8780,9048,9406,9818,10157,10379,10282,9709],"med":[10732,10496,10096,9551,8933,8377,8451,8139,7933,7876,7975,8249,8461,8649,8870,9134,9398,9634,9842,10031,10204,10264,10133,9934],"hist":[10268,9988,9652,9225,8664,8097,7636,7310,7115,7046,7202,7521,8060,8336,8652,8979,9362,9716,10071,10410,10658,10747,10843,10939]},"WEST":{"cap":2142,"a":2242,"m":2141,"q10":2046,"q90":2231,"act":[2092,2080,2242,1981,1963,1863,1783,1799,1707,1676,1708,1740,1863,1831,1866,1800,1886,1963,1889,1914,2029,2066,1963,1862],"med":[2141,2116,2080,2027,1956,1894,1842,1830,1826,1832,1856,1895,1928,1938,1937,1932,1930,1934,1941,1948,1966,1984,1992,2004],"hist":[2104,2094,2064,1999,1887,1916,1869,1833,1771,1821,1847,1869,1939,1958,1878,1737,1828,1855,1846,1959,2040,2100,2103,2050]}}}]};\n', "text/javascript; charset=utf-8"], "/sim-core.js": [`/* Simulateur de forecast du r\xE9seau Texas \u2014 noyau commun (\xE9cran 3D + t\xE9l\xE9phone).
   DONN\xC9ES SYNTH\xC9TIQUES calibr\xE9es fa\xE7on ERCOT (GW) : \xE0 remplacer par la table ClickHouse ahead.series
   via SimCore.loadSeries(). Cible : charge nette = charge \u2212 \xE9olien \u2212 solaire, par zone, horizon 1..6 h. */
(function (root) {
  const ZONES = [
    { id: 'NORTH', name: 'Nord', c: 1, r: 0, base: 5.2, wind: 0.6, solar: 0.4 },
    { id: 'NCENT', name: 'Nord-centre', c: 2, r: 0, base: 15.5, wind: 0.5, solar: 0.8 },
    { id: 'EAST', name: 'Est', c: 3, r: 0, base: 3.4, wind: 0.2, solar: 0.3 },
    { id: 'FWEST', name: 'Far West', c: 0, r: 1, base: 4.6, wind: 4.2, solar: 3.2 },
    { id: 'WEST', name: 'Ouest', c: 1, r: 1, base: 6.0, wind: 6.8, solar: 1.6 },
    { id: 'SCENT', name: 'Sud-centre', c: 2, r: 1, base: 12.0, wind: 0.9, solar: 2.2 },
    { id: 'COAST', name: 'C\xF4te', c: 3, r: 1, base: 14.0, wind: 3.4, solar: 0.7 },
    { id: 'SOUTH', name: 'Sud', c: 2, r: 2, base: 6.8, wind: 2.4, solar: 1.4 },
  ];
  const HIST_DAYS = 7, T0 = 12;         // jour de test = jour 7, "maintenant" = 12 h
  const H = (HIST_DAYS + 1) * 24;
  const METHODS = [
    { id: 'naive', name: 'Persistance', note: 'la derni\xE8re valeur, tout droit' },
    { id: 'season', name: 'Saisonnier 7 j', note: 'moyenne de la m\xEAme heure, 7 jours' },
    { id: 'decomp', name: 'D\xE9compos\xE9', note: 'charge (m\xE9t\xE9o) + vent + soleil s\xE9par\xE9s' },
    { id: 'crowd', name: 'D\xE9compos\xE9 + salle', note: 'le mod\xE8le corrig\xE9 par le vote du public' },
  ];
  const SCENARIOS = {
    heat:  { name: 'Canicule', head: 'Alerte : +7 \xB0C d\xE8s 11 h, la clim d\xE9marre partout dans l\u2019Ouest et le Sud.', tip: 'La charge monte plus que d\u2019habitude.' },
    wind:  { name: 'Le vent tombe', head: 'Front froid : le vent s\u2019effondre \xE0 partir de 16 h dans l\u2019Ouest.', tip: 'L\u2019\xE9olien dispara\xEEt, la charge nette grimpe.' },
    storm: { name: 'Orage', head: 'Orage sur la c\xF4te et le Sud : le solaire chute de 13 h \xE0 17 h.', tip: 'Le solaire s\u2019\xE9teint au pire moment.' },
  };
  // zones touch\xE9es par chaque alerte (affich\xE9es en \xAB ! \xBB sur l'\xE9cran et en t\xEAte sur le t\xE9l\xE9phone)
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

  /* pr\xE9visions k = 1..6 h \xE0 partir de "maintenant" = jour test, T0 h. Renvoie {method:{zone:[6 valeurs]}} */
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

  /* votes : { zid: meanAdjPct } ; ajustement en % du forecast d\xE9compos\xE9, plafonn\xE9 \xE0 \xB115 */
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

  // Branchement donn\xE9es r\xE9elles : s\xE9ries {zone:{load,wind,solar}} horaires, 8 jours.
  function loadSeries(raw, temp) { const d = { zones: {}, temp, tempFc: temp.slice(), scenario: 'real' }; Object.keys(raw).forEach(k => { const s = raw[k]; d.zones[k] = { load: s.load, wind: s.wind, solar: s.solar, net: s.load.map((v, i) => v - s.wind[i] - s.solar[i]) }; }); return d; }

  root.SimCore = { ZONES, METHODS, SCENARIOS, IMPACT, T0, HIST_DAYS, H, generate, forecast, crowdForecast, actual, scoreAll, mae, loadSeries, testIndex: HIST_DAYS * 24 + T0 };
})(typeof window !== 'undefined' ? window : globalThis);
`, "text/javascript; charset=utf-8"], "/sim-onboard.js": [`/* Accueil \xAB comment jouer \xBB du t\xE9l\xE9phone (Tenir le r\xE9seau du Texas).
   Autonome : injecte son CSS et son HTML. 5 \xE9tapes, chacune montre en petit ce que fait vraiment l'app :
   1 le probl\xE8me (une ville d\xE9passe sa limite \u2192 panne) \xB7 2 la pr\xE9vision (les 3 \xE9tiquettes des cartes)
   3 ton geste (taper \u2192 la batterie part sur la ville) \xB7 4 le verdict (la vraie journ\xE9e) \xB7 5 le d\xE9fi (toi contre l'IA).
   API : SimOnboard.open(), SimOnboard.close(). S'ouvre seul la premi\xE8re fois (localStorage.seenHow2).
   Inspir\xE9 de la vid\xE9o de r\xE9f\xE9rence : grande illustration anim\xE9e, sur-titre, titre, phrase courte,
   barre du bas \xAB \u2190 chemin d'\xE9tapes \u2192 \xBB, dernier \xE9cran avec un gros bouton. */
(function () {
  const CSS = \`
#sob{--or:#fa500f;--y:#ffaf01;--gr:#3fae5a;--red:#e2402b;--ink:#5b4330;--mut:#9a8670;--card:#fffdf7;--spring:cubic-bezier(.34,1.56,.64,1);--out:cubic-bezier(.16,1,.3,1);
  position:fixed;inset:0;z-index:60;background:#fff6e4;color:var(--ink);font-family:"Fredoka",system-ui,sans-serif;display:flex;flex-direction:column;
  padding:calc(12px + env(safe-area-inset-top)) 18px calc(16px + env(safe-area-inset-bottom));transition:opacity .35s,transform .5s var(--out)}
#sob.bye{opacity:0;transform:translateY(30px);pointer-events:none}
#sob *{box-sizing:border-box}
#sob .skip{align-self:flex-end;background:none;border:0;font:600 15px inherit;font-family:inherit;color:var(--mut);padding:4px 6px;margin-bottom:6px}
#sob .stage{flex:1;position:relative;overflow:hidden}
#sob .st{position:absolute;inset:0;display:flex;flex-direction:column;opacity:0;transform:translateX(50px);transition:opacity .35s,transform .5s var(--out);pointer-events:none}
#sob .st.on{opacity:1;transform:none;pointer-events:auto}#sob .st.past{transform:translateX(-50px)}
/* grande illustration : carte orang\xE9e comme la vid\xE9o */
#sob .ill{position:relative;flex:1;min-height:250px;max-height:54vh;border-radius:30px;overflow:hidden;
  background:radial-gradient(120% 90% at 50% 0%,#ffe7b0 0%,#ffd27a 45%,#ffbe4d 100%);box-shadow:inset 0 -30px 60px rgba(255,255,255,.35);display:flex;align-items:center;justify-content:center}
#sob .txt{text-align:center;padding:18px 6px 4px;margin-bottom:auto}
#sob .eye{font:700 11px ui-monospace,monospace;letter-spacing:.08em;text-transform:uppercase;color:var(--or)}
#sob h2{font-size:25px;line-height:1.1;text-wrap:balance;margin:6px 0 8px;font-weight:700}
#sob p{margin:0 auto;max-width:330px;color:var(--mut);font-size:15.5px;line-height:1.35;font-weight:500}
#sob p b{color:var(--ink)}
/* barre du bas : \u2190 chemin \u2192 */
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
/* \xE9l\xE9ments communs des mini-sc\xE8nes : m\xEAmes cartes que le jeu */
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

/* ===== cadres modernes : pile \xE0 5 couches (mesh anim\xE9 \u2192 contenu \u2192 \xE9talonnage \u2192 grain \u2192 vignette), verre, ressorts ===== */
#sob{background:#fff6e4}
#sob .ill{border-radius:32px;background:#fff1d6;border:1px solid rgba(255,255,255,.85);
  box-shadow:0 30px 60px -30px rgba(170,70,0,.55),0 2px 0 rgba(255,255,255,.9) inset;isolation:isolate}
#sob .mesh{position:absolute;inset:0;z-index:0;overflow:hidden}
#sob .mesh i{position:absolute;border-radius:50%;filter:blur(38px);opacity:.85}
#sob .mesh i:nth-child(1){width:120%;height:90%;left:-35%;top:-30%;background:radial-gradient(circle,#ffaf01aa,transparent 62%);animation:sobDrift1 9s ease-in-out infinite alternate}
#sob .mesh i:nth-child(2){width:110%;height:90%;right:-40%;bottom:-35%;background:radial-gradient(circle,#fa500f66,transparent 64%);animation:sobDrift2 11s ease-in-out infinite alternate}
#sob .mesh i:nth-child(3){width:70%;height:60%;left:20%;top:30%;background:radial-gradient(circle,#ffe29599,transparent 66%);animation:sobDrift1 7s ease-in-out infinite alternate-reverse}
#sob .fx{position:relative;z-index:2;width:100%;height:100%;display:flex;align-items:center;justify-content:center;animation:sobFloat 5s ease-in-out infinite alternate}
#sob .grade{position:absolute;inset:0;z-index:3;pointer-events:none;background:#fa500f;mix-blend-mode:soft-light;opacity:.08}
#sob .grain{position:absolute;inset:-50%;z-index:4;pointer-events:none;opacity:.07;mix-blend-mode:multiply;animation:sobGrain .6s steps(4) infinite;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='180' height='180' filter='url(%23n)' opacity='.6'/%3E%3C/svg%3E")}
#sob .vig{position:absolute;inset:0;z-index:5;pointer-events:none;background:radial-gradient(ellipse at center,transparent 58%,rgba(120,50,0,.08) 100%)}
/* surfaces en verre (cartes ville, lignes du verdict, compteur, podium) */
#sob .zc,#sob .row,#sob .res,#sob .av,#sob .pod{background:rgba(255,255,255,.66);-webkit-backdrop-filter:blur(14px) saturate(1.4);backdrop-filter:blur(14px) saturate(1.4);
  border:1px solid rgba(255,255,255,.95);box-shadow:0 18px 36px -18px rgba(150,60,0,.45),0 1px 0 #fff inset}
#sob .zc.on{background:rgba(232,250,236,.82);border:3px solid var(--gr)}
#sob .pod.win{background:linear-gradient(#ffe08a,#ffbe4d);border-color:#fff3c4}
#sob .meter{background:rgba(255,255,255,.55);border:1px solid rgba(255,255,255,.9);box-shadow:0 10px 24px -14px rgba(150,60,0,.5)}
#sob .bld i{background:rgba(255,255,255,.85);box-shadow:0 14px 26px -14px rgba(150,60,0,.55)}
/* sur-titre en pastille, titre r\xE9v\xE9l\xE9 mot \xE0 mot, un mot mis en avant */
#sob .eye{display:inline-flex;align-items:center;gap:7px;background:rgba(250,80,15,.09);border-radius:999px;padding:5px 11px;letter-spacing:.1em}
#sob .eye:before{content:"";width:6px;height:6px;border-radius:50%;background:var(--or);box-shadow:0 0 0 3px rgba(250,80,15,.18)}
#sob h2{letter-spacing:-.02em}
#sob h2 .w{display:inline-block;opacity:0;transform:translateY(18px) scale(.96);filter:blur(4px)}
#sob .st.on h2 .w{animation:sobWord .55s var(--spring) forwards;animation-delay:calc(.18s + var(--k)*55ms)}
#sob h2 .hl{position:relative;display:inline-block;color:#fff;padding:0 .2em;margin:0 .04em;isolation:isolate}
#sob h2 .hl:before{content:"";position:absolute;inset:.08em -.02em .02em;border-radius:.32em;background:var(--or);z-index:-1;transform:scaleX(0);transform-origin:left;box-shadow:0 8px 20px -8px rgba(250,80,15,.7)}
#sob .st.on h2 .hl:before{animation:sobPill .5s var(--out) forwards;animation-delay:calc(.45s + var(--k)*55ms)}
#sob .txt>p,#sob .txt>.eye{opacity:0;transform:translateY(12px)}
#sob .st.on .txt>.eye{animation:sobUp .45s var(--out) .05s forwards}
#sob .st.on .txt>p{animation:sobUp .5s var(--out) .55s forwards}
/* sortie plus rapide que l'entr\xE9e */
#sob .st.past{transition:opacity .2s,transform .25s cubic-bezier(.7,0,.84,0)}
/* barre du bas : ic\xF4nes SVG dans les couleurs du th\xE8me, halo sur l'\xE9tape en cours seulement */
#sob .path .ms{background:#f3e6cc;color:#b9a27c}#sob .path .ms svg{width:14px;height:14px}
#sob .path .ms.done{background:#ffd98a;color:#8a5a00}
#sob .path .ms.cur{background:var(--or);color:#fff;box-shadow:0 0 0 5px rgba(250,80,15,.16),0 0 22px rgba(250,80,15,.55)}
#sob .rb{background:#1f1712;box-shadow:0 12px 24px -12px rgba(0,0,0,.6)}
#sob .cta{border-radius:20px;background:linear-gradient(180deg,#ff6a1f,#fa500f);box-shadow:0 4px 0 #c43c08,0 18px 36px -14px rgba(250,80,15,.7)}
@keyframes sobDrift1{to{transform:translate(18%,12%) scale(1.12)}}
@keyframes sobDrift2{to{transform:translate(-16%,-10%) scale(1.15)}}
@keyframes sobFloat{from{transform:translateY(-3px)}to{transform:translateY(3px)}}
@keyframes sobGrain{0%{transform:translate(0,0)}25%{transform:translate(-6%,4%)}50%{transform:translate(5%,-5%)}75%{transform:translate(-3%,-7%)}100%{transform:translate(4%,6%)}}
@keyframes sobWord{to{opacity:1;transform:none;filter:none}}
@keyframes sobPill{to{transform:scaleX(1)}}
@keyframes sobUp{to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){#sob *{transition-duration:1ms!important;animation-duration:1ms!important;animation-delay:0s!important}}
\`;
  const STEPS = [
    { ic: '\u{1F3DD}\uFE0F', eye: 'Le probl\xE8me', h: 'Le Texas a *son propre* r\xE9seau \xE9lectrique.', p: 'S\u2019il manque de courant, personne ne peut l\u2019aider : <b>coupure</b>.',
      ill: \`<div class="city" id="s1c"><div class="bld"><i style="height:62px"></i><i style="height:92px"></i><i style="height:74px"></i><i style="height:50px"></i></div><span class="boom" id="s1b">\u26A1</span></div>
            <div style="position:absolute;bottom:34px;left:0;right:0;display:flex;flex-direction:column;align-items:center;gap:6px"><div class="meter"><b id="s1m"></b><s></s></div><span class="lim">\u2014 limite de la ville</span></div>\` },
    { ic: '\u{1F916}', eye: 'La pr\xE9vision', h: 'Chaque jour, l\u2019*IA Mistral* pr\xE9voit la conso de chaque ville.', p: '<b>\u{1F525} EN DANGER</b> elle est s\xFBre \xB7 <b>\u{1F914} peut-\xEAtre</b> elle h\xE9site',
      ill: \`<div style="display:flex;flex-direction:column;gap:10px;align-items:center">
              <div style="display:flex;gap:10px"><div class="zc" id="s2a"><div class="nm">Austin</div><span class="tg">\u{1F525} EN DANGER</span></div><div class="zc" id="s2b"><div class="nm">Dallas</div><span class="tg q">\u{1F914} peut-\xEAtre</span></div></div>
              <div class="zc" id="s2c"><div class="nm">Houston</div><span class="tg ok">\u{1F60E} \xE7a va</span></div>
              <div id="s2t" style="font-weight:600;font-size:14px;text-align:center;min-height:38px;max-width:270px;transition:opacity .3s"></div></div>\` },
    { ic: '\u{1F50B}', eye: 'Ton r\xF4le', h: 'Toi, tu as *3 batteries.*', p: 'Mets-les o\xF9 l\u2019IA se trompe. <b>Un tap sur une ville = une batterie</b> (+8 % de courant), 25 s.',
      ill: \`<div class="res" id="s3r">Tes batteries <span>\u{1F50B}</span><span>\u{1F50B}</span><span>\u{1F50B}</span></div>
            <div style="display:flex;gap:10px;margin-top:40px"><div class="zc in" id="s3a"><div class="nm">Austin</div><span class="tg">\u{1F525} EN DANGER</span><span class="bt">\u{1F50B}</span></div>
            <div class="zc in" id="s3b"><div class="nm">Midland</div><span class="tg">\u{1F525} EN DANGER</span><span class="bt">\u{1F50B}</span></div></div>
            <span class="finger" id="s3f">\u{1F446}</span>\` },
    { ic: '\u26A1', eye: 'Le verdict', h: 'La *vraie* journ\xE9e tombe', p: 'On rejoue la <b>vraie</b> conso du Texas, heure par heure. Batterie au bon endroit = <b>ville sauv\xE9e</b>.',
      ill: \`<div style="display:flex;flex-direction:column;align-items:center;gap:12px"><div><div class="clock" id="s4k">00:00</div><div class="trk"><i id="s4t"></i></div></div>
            <div class="row" id="s4a"><span>\u{1F50B}</span><b>Austin</b><span class="pill" style="background:#3fae5a">Sauv\xE9e \u2713</span></div>
            <div class="row" id="s4b"><span>\u26A1</span><b>Midland</b><span class="pill" style="background:#e2402b">Panne</span></div></div>\` },
    { ic: '\u{1F3C6}', eye: 'Le d\xE9fi', h: '*Bats* l\u2019IA !', p: 'L\u2019IA pose aussi ses 3 batteries. <b>Moins de pannes qu\u2019elle = tu gagnes.</b> R\xE9sultat sur ton t\xE9l\xE9phone et sur l\u2019\xE9cran.',
      ill: \`<span class="trophy" id="s5t">\u{1F3C6}</span><div class="vs" style="margin-top:56px">
              <div class="pl"><div class="av">\u{1F64B}</div><div class="pod win" id="s5a">0</div><span class="cap">Toi</span></div>
              <div class="pl"><div class="av">\u{1F916}</div><div class="pod" id="s5b">0</div><span class="cap">L\u2019IA</span></div></div>\` }
  ];
  const SVG = p => \`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">\${p}</svg>\`;
  const ICONS = [SVG('<path d="M3 17c2 0 2-1.5 4.5-1.5S10 17 12 17s2.5-1.5 4.5-1.5S19 17 21 17"/><path d="M12 13V4M12 4l5 3M12 4 7 7"/>'),
    SVG('<path d="M3 17l5-5 4 3 7-8"/><path d="M15 7h4v4"/>'),
    SVG('<rect x="7" y="5" width="10" height="16" rx="2"/><path d="M10 2h4M12 9v6M9 12h6"/>'),
    SVG('<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>'),
    SVG('<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 6h3a3 3 0 0 1-3 4M7 6H4a3 3 0 0 0 3 4"/>')];
  // titre \xAB mot \xE0 mot \xBB ; le passage entre *\u2026* est mis en avant (pastille orange qui se d\xE9roule derri\xE8re)
  const words = h => { let k = 0; return h.split('*').map((seg, j) => { const ws = seg.split(' ').filter(Boolean).map(w => \`<span class="w" style="--k:\${k++}">\${w}</span>\`).join(' ');
      return j % 2 ? \`<span class="hl" style="--k:\${k - 1}">\${ws}</span>\` : ws; }).join(' ').replace(/\u2019 <span/g, '\u2019<span'); };
  let el, i = 0, timers = [];
  const $ = id => document.getElementById(id);
  const later = (ms, f) => timers.push(setTimeout(f, ms));
  const stop = () => { timers.forEach(clearTimeout); timers = []; };
  const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };

  /* ---------- mini-sc\xE8nes : chacune rejoue en boucle tant que l'\xE9tape est affich\xE9e ---------- */
  const PLAY = [
    function s1() { const m = $('s1m'), c = $('s1c'), b = $('s1b');
      m.style.transition = 'none'; m.style.width = '20%'; m.style.background = '#5aa0e8'; c.classList.remove('dark'); b.classList.remove('go');
      later(60, () => { m.style.transition = ''; m.style.width = '92%'; });
      later(1000, () => { m.style.background = '#fa500f'; });
      later(1700, () => { c.classList.add('dark'); b.classList.add('go'); buzz(30); });
      later(4200, s1); },
    function s2() { const ids = ['s2a', 's2b', 's2c'], t = $('s2t'), TXT = ['\u{1F525} <b>EN DANGER</b> : elle est s\xFBre', '\u{1F914} <b>peut-\xEAtre</b> : elle h\xE9site', '\u{1F60E} <b>\xE7a va</b> : pas de risque'];
      ids.forEach(k => $(k).classList.remove('in')); t.style.opacity = 0;
      ids.forEach((k, n) => later(250 + n * 1300, () => { $(k).classList.add('in'); t.innerHTML = TXT[n]; t.style.opacity = 1; }));
      later(5200, s2); },
    function s3() { const f = $('s3f'), r = $('s3r'), a = $('s3a'), b = $('s3b'), st = $('sob').querySelector('.st.on .ill'), sl = [...r.querySelectorAll('span')];
      a.classList.remove('on'); b.classList.remove('on'); sl.forEach(s => s.classList.remove('used')); f.style.left = '58%'; f.style.top = '82%';
      const tap = (card, slot, at) => {
        later(at, () => { const R = st.getBoundingClientRect(), C = card.getBoundingClientRect(); f.style.left = (C.left - R.left + C.width * .55) + 'px'; f.style.top = (C.top - R.top + C.height * .45) + 'px'; });
        later(at + 750, () => { f.classList.add('tap'); buzz(18);
          const R = st.getBoundingClientRect(), S = slot.getBoundingClientRect(), C = card.getBoundingClientRect(), y = document.createElement('span');
          y.className = 'fly'; y.textContent = '\u{1F50B}'; y.style.left = (S.left - R.left) + 'px'; y.style.top = (S.top - R.top) + 'px'; st.appendChild(y); slot.classList.add('used');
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
      later(300, () => { b.style.height = '96px'; b.textContent = '1 \u26A1'; });
      later(800, () => { a.style.height = '120px'; a.textContent = '0 \u26A1'; });
      later(1400, () => { tr.classList.add('go'); buzz([20, 40, 20]);
        const C = ['#fa500f', '#ffaf01', '#3fae5a', '#5aa0e8', '#e61300'];
        for (let n = 0; n < 26; n++) { const s = document.createElement('i'); s.className = 'spark'; s.style.left = Math.random() * 100 + '%'; s.style.top = '-10px'; s.style.background = C[n % C.length]; s.style.animationDelay = Math.random() * .5 + 's'; ill.appendChild(s); } });
      later(5000, s5); }
  ];

  function build() {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    el = document.createElement('div'); el.id = 'sob'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Comment jouer'); el.className = 'bye';
    const n = STEPS.length;
    el.innerHTML = \`<button class="skip" data-a="skip">Passer</button><div class="stage">\` +
      STEPS.map((s, k) => \`<div class="st" data-k="\${k}"><div class="ill"><div class="mesh"><i></i><i></i><i></i></div><div class="fx">\${s.ill}</div><div class="grade"></div><div class="grain"></div><div class="vig"></div></div><div class="txt"><div class="eye">\${k + 1}/\${n} \xB7 \${s.eye}</div><h2>\${words(s.h)}</h2><p>\${s.p}</p></div></div>\`).join('') +
      \`</div><div class="nav"><button class="rb pv" data-a="prev" aria-label="Pr\xE9c\xE9dent">\u2190</button>
       <div class="path"><div class="ln"><i></i></div>\${STEPS.map((s, k) => \`<span class="ms" style="left:calc(12px + (100% - 24px) * \${k / (n - 1)})">\${ICONS[k]}</span>\`).join('')}</div>
       <button class="cta" data-a="go">C\u2019est parti \u{1F50B}</button><button class="rb nx" data-a="next" aria-label="Suivant">\u2192</button></div>\`;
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
  const boot = () => { let seen = false; try { seen = !!localStorage.seenHow2; } catch (e) {} if (!seen && !/[?&]noob\\b/.test(location.search)) open(); };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', boot) : boot();
})();
`, "text/javascript; charset=utf-8"], "/sim-intro.js": [`/* sim-intro.js : 25-second "how to play" cinematic, shared by the big screen (sim-carte.html) and the phone (sim-mobile.html).
   One rule, shown with one picture: every city has a power gauge; past the red line = blackout; a battery pushes the line +8 %.
   Arcade chiptune music and sound effects are synthesised with WebAudio (no audio files). Needs a user gesture before play() for the sound.
   API: SimIntro.play({sound, onEnd}) \xB7 SimIntro.close() \xB7 SimIntro.isOpen \xB7 SimIntro.notice(html) (banner, e.g. "voting is open") */
(function () {
  const CSS = \`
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
@keyframes siFlash{0%{opacity:.85}100%{opacity:0}}\`;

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

  /* arcade chiptune: 150 bpm, C\u2013G\u2013Am\u2013F, square lead + square arpeggio + triangle bass + noise drums */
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
  const W = v => (v / 1.2 * 100).toFixed(1) + '%';   // gauge scale: 0 \u2192 120 % of capacity, red line at 100 %
  const city = (id, icon, name, extra) => \`<div class="city" id="\${id}"><span class="ic">\${icon}</span><span class="nm">\${name}</span><div class="gauge"><u></u><i></i><s data-l="MAX"></s></div><span class="bslot"></span>\${extra || ''}</div>\`;
  const SCENES = [
    { d: 2.8, html: \`<div class="em">\u26A1</div><h1>HOLD THE<br>TEXAS GRID</h1>\`, fx: s => { sfx('boom'); flash(); } },
    { d: 3.4, html: \`<div class="em">\u{1F321}\uFE0F\u{1F525}</div><h2>Tomorrow, a <span class="cO">heat wave</span> hits Texas.</h2><p>Everyone turns the A/C on.</p>\`, fx: () => sfx('whoosh') },
    { d: 4.2, html: \`\${city('c1', '\u{1F3D9}\uFE0F', 'Houston')}<h2>Every city has a <span class="cO">power gauge</span>.</h2><p>\u{1F916} Mistral AI predicts how full it gets tomorrow.</p>\`,
      fx: s => { sfx('rise'); later(() => gauge(s, '#c1', .9), 250); } },
    { d: 3.6, html: \`\${city('c1', '\u{1F3D9}\uFE0F', 'Houston')}<div class="boom" style="visibility:hidden" id="bm">\u{1F4A5} BLACKOUT</div><h2>Past the <span class="cR">red line</span> = the city goes dark.</h2>\`,
      fx: s => { gauge(s, '#c1', .9, true); later(() => { gauge(s, '#c1', 1.12); }, 300); later(() => { s.querySelector('#c1').classList.add('dark'); s.querySelector('#bm').style.visibility = 'visible'; sfx('zap'); sfx('lose', .25); shake(s); }, 1500); } },
    { d: 4.4, html: \`\${city('c1', '\u{1F3D9}\uFE0F', 'Houston')}<div class="bats" id="bs"><span>\u{1F50B}</span><span style="animation-delay:.12s">\u{1F50B}</span><span style="animation-delay:.24s">\u{1F50B}</span></div><h2>You get <span class="cG">3 batteries</span>.</h2><p>Each one pushes the red line <b class="cG">+8 %</b>.</p><div class="save" id="sv" style="visibility:hidden">\u2705 SAVED!</div>\`,
      fx: s => { gauge(s, '#c1', 1.06, true); s.querySelector('#c1').classList.add('dark'); sfx('pop'); sfx('pop', .12); sfx('pop', .24);
        later(() => { const b = s.querySelector('#bs span'); if (b) b.style.visibility = 'hidden'; fly(s, '#bs', '#c1 .gauge s'); sfx('whoosh'); }, 1200);
        later(() => { const l = s.querySelector('#c1 .gauge s'); l.style.left = W(1.08); l.dataset.l = 'MAX +8 %'; s.querySelector('#c1').classList.remove('dark'); s.querySelector('#sv').style.visibility = 'visible'; sfx('ding'); }, 1950); } },
    { d: 5.2, html: \`\${city('a', '\u{1F3D9}\uFE0F', 'Dallas', '<span class="tagx r">\u{1F525} OVER</span>')}\${city('b', '\u{1F3D8}\uFE0F', 'Austin', '<span class="tagx q">\u{1F914} MAYBE</span>')}\${city('c', '\u{1F3E1}', 'Tyler', '<span class="tagx g">\u{1F60E} SAFE</span>')}
      <h2>Put them where the gauge is <span class="cO">closest to the line</span>.</h2><p>\u{1F525} first, then \u{1F914}. \u{1F60E} doesn't need one.</p>\`,
      fx: s => { gauge(s, '#a', 1.02); gauge(s, '#b', .95, false, 1.07); gauge(s, '#c', .62); sfx('rise');
        later(() => { batOn(s, '#a'); sfx('coin'); }, 1700); later(() => { batOn(s, '#b'); sfx('coin'); }, 2500); later(() => sfx('ding'), 2700); } },
    { d: 4.6, html: \`<div class="phone"><span class="tap" style="animation-delay:.3s">\u{1F4F1}<b>Scan the QR</b></span><span class="tap" style="animation-delay:.7s">\u{1F446}<b>Tap 3 cities</b></span><span class="tap" style="animation-delay:1.1s">\u{1F3C6}<b>Top 3 win \u{1F50B}</b></span></div>
      <h2>Everyone votes on their phone.</h2><p>The <span class="cO">3 most-tapped cities</span> get the room's batteries.</p>\`,
      fx: () => { sfx('coin', .3); sfx('coin', .7); sfx('ding', 1.1); } },
    { d: 4.2, html: \`<div class="em">\u23F1\uFE0F\u{1F4A5}</div><h2>Then the <span class="cR">real day</span> hits.<br>Save more cities than the AI!</h2>\`, fx: s => { sfx('boom'); flash(); } },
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
  function batOn(s, sel) { const l = s.querySelector(sel + ' .gauge s'); const t = s.querySelector(sel + ' .bslot'); if (t) t.textContent = '\u{1F50B}'; if (l) { l.style.left = W(1.08); l.dataset.l = '+8 %'; } }
  function fly(s, fromSel, toSel) {
    const a = s.querySelector(fromSel), b = s.querySelector(toSel); if (!a || !b) return;
    const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(), e = document.createElement('div'); e.className = 'bat'; e.textContent = '\u{1F50B}';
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
    root.innerHTML = \`\${opt.noSkip ? '' : '<button class="skip">Skip \u23ED</button>'}<div class="bar"><i></i></div>\`;
    const sk = root.querySelector('.skip'); if (sk) sk.onclick = e => { e.stopPropagation(); finish(); };
    document.body.appendChild(root);
    const bar = root.querySelector('.bar i'); bar.style.transition = \`width \${TOTAL}s linear\`; requestAnimationFrame(() => requestAnimationFrame(() => bar.style.width = '100%'));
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
`, "text/javascript; charset=utf-8"] };
var DAYS = ["2026-11-20", "2026-11-17", "2026-11-24"];
var ROUND_S = 50;
var VOTE_AT = 10;
var REVEAL_AT = 35;
var J = /* @__PURE__ */ __name((o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } }), "J");
var Room = class {
  static {
    __name(this, "Room");
  }
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.clock = null;
    this.votes = {};
    this.ws = null;
    this.wait = /* @__PURE__ */ new Map();
    this.seq = 0;
    this.live = {};
    this.asked = {};
    this.mode = null;
    this.seen = /* @__PURE__ */ new Map();
  }
  /* ---- relais : le serveur de l'équipe (canvas) ouvre un WebSocket sortant vers /_relay, les requêtes /api/grid/* passent dedans ---- */
  relay(method, path, body, ms = 2e4) {
    if (!this.ws) return Promise.resolve({ status: 503, body: JSON.stringify({ zones: null, note: "serveur de l'\xE9quipe non reli\xE9" }) });
    const id = ++this.seq;
    return new Promise((res) => {
      const t = setTimeout(() => {
        this.wait.delete(id);
        res({ status: 504, body: '{"zones":null,"note":"d\xE9lai d\xE9pass\xE9"}' });
      }, ms);
      this.wait.set(id, (r) => {
        clearTimeout(t);
        res(r);
      });
      try {
        this.ws.send(JSON.stringify({ id, method, path, body }));
      } catch (_) {
        this.wait.delete(id);
        clearTimeout(t);
        res({ status: 503, body: '{"zones":null}' });
      }
    });
  }
  /* prévision Timestral EN DIRECT de la journée de la manche (une fois par manche), partagée par l'écran et les téléphones */
  async goLive(rnd, date) {
    const t = Date.now(), r = await this.relay("POST", "/api/grid/forecast-live", JSON.stringify({ date }), 15e3);
    let j = null;
    try {
      j = JSON.parse(r.body);
    } catch (_) {
    }
    if (r.status !== 200 || !j || !j.zones) {
      this.live[rnd] = { ok: false, date };
      return;
    }
    const MAPZ = { COAST: "COAST", EAST: "EAST", FAR_WEST: "FWEST", NORTH: "NORTH", NORTH_C: "NCENT", SOUTHERN: "SOUTH", SOUTH_C: "SCENT", WEST: "WEST" };
    const mx = /* @__PURE__ */ __name((a) => Math.round(Math.max(...(a || []).filter((v) => v != null))), "mx"), zones = {};
    for (const z of j.zones) {
      const id = MAPZ[z.zone], f = z.forecast || {};
      if (!id || !z.capacity_mw || !f.median || !z.actual) continue;
      zones[id] = { cap: Math.round(z.capacity_mw), a: mx(z.actual.value), m: mx(f.median), q10: mx(f.q10), q90: mx(f.q90) };
    }
    if (Object.keys(zones).length !== 8) {
      this.live[rnd] = { ok: false, date };
      return;
    }
    const L = j.live || {};
    if (this.clock.round !== rnd || Date.now() / 1e3 > this.clock.t0 + VOTE_AT - 0.5) {
      this.live[rnd] = { ok: false, date, late: true };
      return;
    }
    this.live[rnd] = { ok: true, date, zones, run_id: L.run_id || j.zones[0].run_id, model: L.model_id || j.zones[0].model_id, seconds: L.seconds ?? (Date.now() - t) / 1e3, rows: L.rows };
    for (const k of Object.keys(this.live)) if (+k < rnd - 1) delete this.live[k];
  }
  async load() {
    if (!this.clock) this.clock = await this.state.storage.get("clock") || { round: 1, t0: Date.now() / 1e3, base: 1 };
    if (!this.mode) this.mode = await this.state.storage.get("mode") || { mode: "lobby", at: Date.now() / 1e3 };
  }
  online() {
    const now = Date.now();
    for (const [c, t] of this.seen) if (now - t > 8e3) this.seen.delete(c);
    return this.seen.size;
  }
  /* l'animateur pilote la salle : lobby (QR + joueurs connectés) → intro (cinématique partout) → play (manches en boucle) → stop */
  async admin(a) {
    const now = Date.now() / 1e3;
    if (a === "lobby" || a === "stop") {
      this.mode = { mode: "lobby", at: now };
      this.votes = {};
    } else if (a === "intro") this.mode = { mode: "intro", at: now };
    else if (a === "start") {
      this.mode = { mode: "play", at: now };
      this.votes = {};
      const r = (this.clock.round || 0) + 1;
      this.clock = { round: r, t0: now, base: r };
      this.asked = {};
      await this.state.storage.put("clock", this.clock);
    } else return false;
    await this.state.storage.put("mode", this.mode);
    return true;
  }
  st() {
    const now = Date.now() / 1e3, c = this.clock;
    if (this.mode.mode !== "play") return { mode: this.mode.mode, phase: this.mode.mode, round: c.round, scenario: "", t0: this.mode.at, now, players: 0, online: this.online(), linked: !!this.ws, live: null };
    const k = Math.floor((now - c.t0) / ROUND_S);
    if (k > 0) {
      c.round += k;
      c.t0 += k * ROUND_S;
      for (const r of Object.keys(this.votes)) if (+r < c.round) delete this.votes[r];
      this.state.storage.put("clock", c);
    }
    const e = now - c.t0, phase = e < VOTE_AT ? "wait" : e < REVEAL_AT ? "vote" : "reveal";
    const scenario = DAYS[((c.round - (c.base || 1)) % DAYS.length + DAYS.length) % DAYS.length];
    if (this.ws && !this.asked[c.round]) {
      this.asked[c.round] = 1;
      for (const k2 of Object.keys(this.asked)) if (+k2 < c.round - 2) delete this.asked[k2];
      this.goLive(c.round, scenario);
    }
    return { mode: "play", online: this.online(), round: c.round, scenario, phase, t0: c.t0, now, players: Object.keys(this.votes[c.round] || {}).length, linked: !!this.ws, live: this.live[c.round] || null };
  }
  agg(rnd) {
    const per = this.votes[rnd] || {}, zones = {};
    for (const cl of Object.values(per)) for (const [z, a] of Object.entries(cl)) (zones[z] ||= []).push(a);
    const mean = {}, count = {};
    let votes = 0;
    for (const [z, v] of Object.entries(zones)) {
      mean[z] = v.reduce((s, x) => s + x, 0) / v.length;
      count[z] = v.reduce((s, x) => s + x, 0);
      votes += v.filter(Boolean).length;
    }
    return { round: rnd, players: Object.keys(per).length, votes, mean, count };
  }
  async fetch(req) {
    await this.load();
    const u0 = new URL(req.url);
    if (u0.pathname === "/_relay") {
      if (!this.env.RELAY_KEY || u0.searchParams.get("key") !== this.env.RELAY_KEY) return new Response("non", { status: 403 });
      if (req.headers.get("Upgrade") !== "websocket") return new Response("websocket attendu", { status: 426 });
      const [c, s] = Object.values(new WebSocketPair());
      s.accept();
      if (this.ws) try {
        this.ws.close(1e3, "remplac\xE9");
      } catch (_) {
      }
      this.ws = s;
      this.asked = {};
      s.addEventListener("message", (ev) => {
        let m;
        try {
          m = JSON.parse(ev.data);
        } catch (_) {
          return;
        }
        if (m.ping) return;
        const f = this.wait.get(m.id);
        if (f) {
          this.wait.delete(m.id);
          f(m);
        }
      });
      const bye = /* @__PURE__ */ __name(() => {
        if (this.ws === s) this.ws = null;
      }, "bye");
      s.addEventListener("close", bye);
      s.addEventListener("error", bye);
      return new Response(null, { status: 101, webSocket: c });
    }
    if (u0.pathname.startsWith("/api/grid/")) {
      const r = await this.relay(req.method, u0.pathname + u0.search, req.method === "GET" ? null : await req.text());
      return new Response(r.body, { status: r.status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
    }
    const p = new URL(req.url).pathname, st = this.st();
    if (req.method === "GET") {
      if (p === "/api/round") {
        const cl = (u0.searchParams.get("c") || "").slice(0, 40);
        if (cl) this.seen.set(cl, Date.now());
        return J(cl ? { ...st, online: this.online() } : st);
      }
      if (p === "/api/votes") return J(this.agg(st.round));
      return J({ error: "not found" }, 404);
    }
    let b = {};
    try {
      b = await req.json();
    } catch (_) {
    }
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
      if (!await this.admin(String(b.action || ""))) return J({ ok: false, error: "action ?" }, 400);
      return J(this.st());
    }
    if (p === "/api/reset") {
      this.votes = {};
      this.clock = { round: 1, t0: Date.now() / 1e3 };
      await this.state.storage.put("clock", this.clock);
      return J(this.st());
    }
    return J({ error: "not found" }, 404);
  }
};
var worker_default = {
  async fetch(req, env) {
    const p = new URL(req.url).pathname;
    if (p === "/" || p === "/index.html") return Response.redirect(new URL("/sim-carte.html", req.url).toString(), 302);
    if (p.startsWith("/api/") || p === "/_relay") return env.ROOM.get(env.ROOM.idFromName("salle-v2")).fetch(req);
    const a = ASSETS[p];
    if (a) return new Response(a[0], { headers: { "Content-Type": a[1], "Cache-Control": "no-cache" } });
    return J({ error: "not found" }, 404);
  }
};
export {
  Room,
  worker_default as default
};
//# sourceMappingURL=worker.js.map
