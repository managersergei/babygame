/* ═══════════════ 17d. ЭКРАН «ВО ЧТО ИГРАЕМ» ═══════════════ */
/* Ребёнок не читает: после имени машинки диктор называет карточки по очереди, названная подпрыгивает.
   Не нажали GM_GO секунд — едем сами в обычную поездку; за 2 с до этого выбор переходит на её карточку.
   Окно взрослого останавливает отсчёт, любое нажатие начинает его заново (idleStep, 19-screen-garage). */
var GM_GO = 10;
var gmCue = { n: 0, gap: 0, hop: -1, t: 0, sel: 0 };      // n — сколько карточек названо, gap — тишина после реплики, hop/t — кто и сколько прыгает
function gmHop(i) { gmCue.hop = i; gmCue.t = 0; gmCue.gap = 0; }
function gameModeStep(dt) {
  idleStep(dt);
  gmCue.t += dt;
  if (gmSel !== gmCue.sel) { gmCue.sel = gmSel; gmCue.n = GAMEMODES.length; gmHop(gmSel); }   // листает сам — имя уже звучит, перечень не нужен
  gmCue.gap = A.talking() || topOverlay() ? 0 : gmCue.gap + dt;
  if (gmCue.n < GAMEMODES.length && gmCue.gap > 0.35 && (gmCue.hop < 0 || gmCue.t > 1.2)) {
    A.say(GAMEMODES[gmCue.n].say); gmHop(gmCue.n++);
  }
  if (idle.t < GM_GO - 4) return;
  idleMark(true);
  var ride = ixById(GAMEMODES, 'endless', 0);
  if (idle.t > GM_GO - 2 && gmSel !== ride) {
    gmSel = gmCue.sel = ride; modeSel = ixById(MODES, 'full', 0);
    A.whoosh(); A.say(GAMEMODES[ride].say); gmHop(ride);
  }
  if (idle.t >= GM_GO) keyDown('space');
}

function drawGameMode(dt) {
  gmT += dt; tapReset();
  drawSky(); drawClouds(); drawFar(); drawRoad(); drawProps();

  var hh = car.h * S * 1.0, bob = Math.sin(gmT * 2) * 6 * S, cwid = vehW(car.id, hh);
  g.save(); g.fillStyle = 'rgba(255,255,255,.8)';
  g.beginPath(); g.ellipse(W / 2, H * 0.3 + 6 * S, cwid * 0.46, 22 * S, 0, 0, TAU); g.fill();
  g.restore();
  drawVehicle(car.id, W / 2, H * 0.3 + bob, hh, {});

  outText('ВО ЧТО ИГРАЕМ?', W / 2, 58 * S, 46 * S, '#fff', '#2b6cb0');

  var cw = Math.min(W * 0.34, 430 * S), chh = Math.min(H * 0.26, 220 * S);
  var gap = W * 0.03, x0 = W / 2 - (GAMEMODES.length * cw + (GAMEMODES.length - 1) * gap) / 2;
  GAMEMODES.forEach(function (m, i) {
    var isSel = i === gmSel, k = isSel ? 1 + Math.sin(gmT * 4) * 0.015 : 0.92;
    var up = gmCue.hop === i && gmCue.t < 0.9 ? Math.abs(Math.sin(gmCue.t / 0.9 * TAU)) * (1 - gmCue.t / 0.9) : 0;   // два затухающих прыжка
    var x = x0 + i * (cw + gap), cy = H * 0.44;
    tapZone(x + cw / 2, cy + chh / 2, cw, chh, function () { tapGameMode(i); });
    g.save();
    g.translate(x + cw / 2, cy + chh / 2 - up * 26 * S); g.scale(k + up * 0.06, k + up * 0.06); g.translate(-cw / 2, -chh / 2);
    g.fillStyle = 'rgba(0,0,0,.22)'; roundRect(6 * S, 10 * S, cw, chh, 28 * S); g.fill();
    /* Оба режима доступны всегда (не пришёл 3D-файл — «руль» едет в 2D), поэтому обе карточки белые и цветные:
       полупрозрачная серая читалась как выключенная. Выбранную отличают рамка, размер и покачивание. */
    g.fillStyle = '#fff';
    roundRect(0, 0, cw, chh, 28 * S); g.fill();
    g.lineWidth = isSel ? 9 * S : 4 * S;
    g.strokeStyle = isSel ? '#ffb703' : '#7fb2e0';
    roundRect(0, 0, cw, chh, 28 * S); g.stroke();
    /* Значки «∞» и «🛞» для 2–4 лет — пустое место. Показываем то единственное,
       чем режимы отличаются: как видно машинку — сбоку или сзади. И именно ту,
       которую ребёнок только что выбрал. */
    if (m.id === 'lane') drawVehicleRear(cw / 2, 100 * S, 72 * S);
    else drawVehicle(car.id, cw / 2, 100 * S, 72 * S, {});
    outText(m.title, cw / 2, 128 * S, 34 * S, isSel ? '#e0691f' : '#2b6cb0', '#fff');
    outText(m.sub, cw / 2, 172 * S, Math.max(14, 20 * S), '#5a6472', 'rgba(255,255,255,.9)');
    g.restore();
  });

  g.save(); g.globalAlpha = TOUCH ? 0 : 0.55 + Math.sin(gmT * 4.5) * 0.45;   // на тачскрине то же самое написано на кнопке
  outText(KEYW('ДАЛЬШЕ'), W / 2, Math.min(H * 0.80, H - 110), 36 * S, '#fff', '#e0691f');
  g.restore();
  var pulse = 1 + Math.sin(gmT * 5) * 0.08;
  g.save(); g.globalAlpha = 0.85;
  outText('◀', 46 * S, H * 0.55, 60 * S * pulse, '#fff', '#2b6cb0');
  outText('▶', W - 46 * S, H * 0.55, 60 * S * pulse, '#fff', '#2b6cb0');
  tapArrows(46 * S, H * 0.55, 72 * S);
  g.restore();
  gameModeStep(dt);                                // в конце: поедем сами — кадр уже дорисован, пустого не будет
}

/* Касание карточки: выбрать и сразу поехать. Первые 0,25 с не слушаем — как и пробел,
   иначе двойное касание машинки в гараже выбрало бы режим за ребёнка. */
function tapGameMode(i) {
  if (gmT < 0.25) return;
  while (gmSel !== i) moveSel(i > gmSel ? 1 : -1);
  keyDown('space');
}

function toGameMode(quiet) {                       // quiet — пришли голосом, машинку только что назвали вслух
  A.init(); car = CARS[sel]; state = 'gamemode'; gmT = 0;
  gmCue.n = 0; gmCue.gap = 0; gmCue.hop = -1; gmCue.sel = gmSel;
  Lane3DFile.load();                               // код 3D-«руля»: обычно уже пришёл в гараже
  parts.length = 0; texts.length = 0;
  A.whoosh(); if (!quiet) A.say(car.say);
  setPad();
}

