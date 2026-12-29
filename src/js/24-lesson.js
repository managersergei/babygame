/* ═══════════════ 17bc. УРОК СЛОВА ═══════════════
   Игра замирает, диктор просит сказать новое слово (REPS раз) — и оно
   становится живой командой.                                            */
function repsFor(key) { var L = LESSONS[key]; return les.short && key === les.key ? 1 : (L && L.reps) || REPS; }
/* Урок молчуна. Два урока подряд без ответа (ни голоса, ни нажатия) — следующие короткие: одна просьба, одна пауза 3 с, без
   «Ещё раз!». Ответил — со следующего урока снова полный вид. Подсказку «что с этим делать» молчуну говорим уже на ходу. */
var quietN = 0;
var les = { key: '', got: 0, said: 0, phase: '', t: 0, obj: null, from: 'play' };   // said — попытки, где ребёнок что-то сказал, ans — ответил хоть как-то

function toLesson(key, obj) {
  EV('lesson', key); rideLes++; les.from = state; state = 'lesson'; les.key = key; les.got = 0; les.said = 0; les.ans = 0; les.road = ''; les.short = quietN > 1; les.phase = 'ask'; les.t = 0; les.obj = obj || null;
  les.low = false;
  setPad();                                        // до расчёта камеры: ей нужна высота кнопок урока
  var f = lessonFocus(key), box = lessonBox(f);
  camTo(f[0], f[1], key === 'one' || key === 'two' || key === 'three' ? 1.5 : key === 'el_robot' ? 1.35 : 1.8, box);   // робот и так у левого края — сильный зум выносит его за кадр
  les.low = lessonLow(f, box);
  Mic.disarm(); Mic.cancel();
  A.engine(0, 1, false);
  A.clunk();
  var LA = LESSONS[key];
  A.say(LA.keySay && !TOUCH ? [LA.ask, LA.keySay] : LA.ask);   // «нажми пробел» на планшете — совет в пустоту
}

function lessonHeard(sample) {
  if (state !== 'lesson' || les.phase !== 'listen') return;
  if (sample) { les.said++; Voice.add(cmdKey(les.key), sample); lessonStep(true); }
  else lessonStep(null);             // промолчал — не застреваем, идём дальше
}

/* «Жми пробел, чтобы прыгать!» на касании — совет в пустоту, а голосом в езде машинка не управляется
   (VOICE_CMD выключен). Поэтому там молчим: после урока кнопку покажет стрелка — padHint(). */
/* На телефоне пробела нет: вместо «жми пробел» — «нажимай на кнопку» (записано 29.12.2026) и стрелка над кнопкой. */
function lessonTip(L) { return TOUCH && L.key === '⎵' ? '' : L.tip; }
/* Сказать, когда диктор договорит (не дольше 4 с ожидания) и если экран всё ещё тот. */
function sayAfter(text, st, fn, n) {
  n = n || 0;
  setTimeout(function () {
    if (state !== st) return;
    if (A.talking() && n < 16) return sayAfter(text, st, fn, n + 1);
    if (fn) fn(); A.say(text);
  }, 250);
}

/* good: true — сказал, false — нажал, null — промолчал. */
function lessonStep(good) {
  if (good !== null) les.ans = 1;
  les.got++; les.phase = 'good'; les.t = 0; les.ok = !!good;
  if (good) {
    A.coin(les.got * 3);
    for (var i = 0; i < 20; i++)
      /* Частицы живут в мировых координатах (y вверх от GY), а сцену урока камера
         поднимает к H*0.44 — искры улетали к верхней кромке мимо предмета. */
      P({ x: W / 2 + rnd(-160, 160) * S, y: GY - H * 0.44 + rnd(-40, 40) * S, vx: rnd(-140, 140) * S,
          vy: rnd(60, 260) * S, r: rnd(6, 14) * S, c: pick(['#ffd93d', '#fff', '#7bd66b']),
          kind: 'spark', life: rnd(0.5, 1.0), ay: 300 * S, vr: rnd(-8, 8) });
  }
  if (les.got >= repsFor(les.key)) {
    var L2 = LESSONS[les.key];
    /* «Ты выучил слово» — только тому, кто это слово произнёс. Молчуну игра
       не врёт: повторяет подсказку и позже предложит слово снова. */
    var tip = lessonTip(L2);
    if (les.said) A.say(tip ? ['Молодец! Ты выучил слово ' + L2.say + '!', tip]
                            : 'Молодец! Ты выучил слово ' + L2.say + '!');
    else if (tip && !les.ans && les.from !== 'repair' && !L2.bg && les.key.indexOf('el_') === 0 && !/перепрыгнуть/.test(tip)) les.road = tip;
    else if (tip) A.say(tip);
  }
  else A.say(good ? [praiseLine(true), les.got === 1 ? 'Ещё раз!' : 'И ещё разок!']
                  : (les.got === 1 ? 'Ещё раз!' : 'И ещё разок!'));
}

function updateLesson(dt) {
  les.t += dt;
  camStep(dt);
  for (var i = 0; i < objs.length; i++) objs[i].ph = (objs[i].ph || 0) + dt * 0.7;   // мир чуть дышит
  if (les.phase === 'ask') {
    if (les.t > 0.15 && !A.talking()) {
      les.phase = 'listen'; les.t = 0; les.hint = 0;
      if (Mic.ready()) {
        /* Вторая попытка — по счёту повторов, а не по числу удачных: у застенчивого
           ребёнка первая попытка часто пустая, и запись не сохранялась вовсе.
           Пустую попытку выбросит сам recDone(!!sample). */
        if (les.got === 1) Mic.record({ word: LESSONS[les.key].word, key: les.key });
        Mic.listen(les.short ? 3 : 7, lessonHeard);
      }
    }
  } else if (les.phase === 'listen') {
    /* Молчание до 20 секунд без единого слова — ребёнок решает, что игра зависла.
       Один раз за попытку переспрашиваем; таймер слушания при этом не тратится
       (Mic.step замораживает его, пока диктор говорит). */
    if (!les.hint && !les.short && les.t > 3.5 && !A.talking() && Mic.ready() && Voice.on) { les.hint = 1; A.say(LESSONS[les.key].ask); }
    if ((!Mic.ready() || !Voice.on) && les.t > 3.0 && !A.talking()) lessonStep(null);   // микрофон выключили посреди урока — не ждём вечно
  } else if (les.phase === 'good') {
    if (les.t > (les.got >= repsFor(les.key) && les.ans ? 1.6 : 0.35) && !A.talking()) {
      if (les.got >= repsFor(les.key)) applyLesson();
      else { les.phase = 'ask'; les.t = 1.6; }
    }
  }
}

/* Слово выучено — происходит обещанное чудо (у каждого урока своё). */
function applyLesson() {
  var key = les.key, L = LESSONS[key];
  learned[key] = true; lastWord = L.word;
  quietN = les.ans ? 0 : quietN + 1;
  if (les.said) Stats.bump(L.word);   // в родительской панели — только реально сказанные слова
  /* Обещание игры — «сказал слово, и что-то произошло». У 52 предметных уроков своего
     чуда нет, поэтому отдача общая и на языке, который ребёнок уже понимает: звёзды. */
  if (les.said) {
    stars += 2; bumpRow(); A.coin(6);
    popText(L.word + '!', carX + 200 * S, 240 * S, '#ffd93d');
    burst((les.obj && les.obj.x != null) ? les.obj.x : carX, 120 * S, 22, ['#ffd93d', '#fff', '#7bd66b'], 300 * S, 'spark');
  }
  wordArmed = false; rollWord(); EV('learned', key);   // следующее слово — через wordMin..wordMax c езды
  flash = 0.12;                                   // полноэкранная вспышка для 2–4 лет запрещена: оставляем еле заметный отблеск
  A.fanfare(stars);
  if (les.from === 'lane') state = 'lane';         // «чудо» урока к «рулю» не относится
  else if (L.after) L.after();
  else { state = 'play'; armCommands(); }
  setPad();
  if (les.road) A.say(les.road);
  var jump = key === 'el_jump0';
  if (jump || /перепрыгнуть/.test(L.tip)) { hintO = jump ? schoolCone : les.obj; hintT = idleT = 0; }   // прыжок после урока удаётся, как бы рано ни нажал
  if (jump) { padHint(true); if (TOUCH && (state === 'play' || state === 'lane')) sayAfter('Нажимай на кнопку — прыгай!', state); }
}

function finishLine() { objs.push({ t: 'arch', x: carX + 2200 * S, h: 340 * S, used: false }); }   // тот же размер, что у радуги-ворот: было 260*S
function resumeRun() { state = 'play'; A.say('Поехали!'); armCommands(); setPad(); }

LESSONS.jump.after = function () {
  state = 'play';
  spd = Math.max(spd, 620 * S); autoJump = true;
  A.rev();
  popText('ПРЫЖОК!', carX, carY + car.h * S, '#ffd93d');
  finishLine(); armCommands();
};

LESSONS.light.after = function () {
  state = 'play'; lights = true; A.honk();
  popText('ФАРА!', carX, carY + car.h * S, '#ffd93d');
  finishLine(); armCommands();
};

LESSONS.fuel.after = function () {
  state = 'play';
  if (story && curStage().t === 'fuelrun') {
    stageSub = 3;
    objs.push({ t: 'fuel', x: carX + 760 * S, y: 58 * S, ph: 0 });
    toAsk({ q: 'ЭТО БЕНЗИН! СОБЕРЁМ ЕГО?', bg: 'play', silent: 'yes',
            say: 'Урааа! Это бензин! Давай его соберём. Готов?',
            yes: resumeRun, no: resumeRun });
    return;
  }
  fuel = 1; outOfFuel = false; emptyShown = false; spd = CRUISE * 0.7;
  A.fuelUp();
  burst(carX, carY + car.h * S * 0.5, 26, ['#ff4d4d', '#ffd93d', '#fff'], 320 * S, 'spark');
  finishLine(); armCommands();
};

LESSONS.one.after = function () {
  state = 'repair'; toFix(true);
};
LESSONS.two.after = LESSONS.one.after;
LESSONS.three.after = LESSONS.one.after;

LESSONS.black.after = function () { doPaint(); };
LESSONS.red.after = LESSONS.black.after;

LESSONS.stop.after = function () {
  state = 'play'; spd = 0; stopHold = 2.6;
  A.clunk(); popText('СТОП!', carX, carY + car.h * S, '#ff4d4d');
  A.say('Стоп! Машинка остановилась. Ждём зелёный!');
};

LESSONS.beep.after = function () {
  state = 'play';
  A.honk();
  var sh = findObj('sheep'); if (sh) sh.run = 1;
  popText('БИ-БИ!', carX, carY + car.h * S, '#ffd93d');
  A.say('Би-би! Овечка ушла с дороги. Спасибо!');
  finishLine(); armCommands();
};

LESSONS.gas.after = function () {
  state = 'play';
  robot.flee = true;
  spd = Math.max(spd, VMAX * 0.95);
  A.rev(); popText('ГАЗ!', carX, carY + car.h * S, '#ffd93d');
  A.say('Газ! Ура, мы убежали от робота!');
  finishLine(); armCommands();
};

LESSONS.water.after = function () { doWash(); };

/* Клавиша нарисована, а не подписана: ребёнок читать не умеет. */
function drawKeyHint(kind, cx, cy) {
  var up = kind === '⎵' && TOUCH;                              // пробела на экране нет — рисуем знак кнопки «⬆ ПРЫЖОК»
  var kw = (kind === '⎵' && !up ? 230 : 130) * S, kh = 96 * S;
  var x = cx - kw / 2, y = cy - kh / 2;
  g.save();
  g.globalAlpha = 0.5 + Math.abs(Math.sin(T * 3)) * 0.5;      // «нажимай сюда»
  g.fillStyle = '#ffd93d';
  roundRect(x - 9 * S, y - 9 * S, kw + 18 * S, kh + 18 * S, 26 * S); g.fill();
  g.globalAlpha = 1;
  g.fillStyle = 'rgba(0,0,0,.28)'; roundRect(x + 5 * S, y + 9 * S, kw, kh, 18 * S); g.fill();
  var kg = g.createLinearGradient(0, y, 0, y + kh);
  kg.addColorStop(0, '#ffffff'); kg.addColorStop(1, '#d7e0ec');
  g.fillStyle = kg; roundRect(x, y, kw, kh, 18 * S); g.fill();
  g.lineWidth = 5 * S; g.strokeStyle = '#2b2140'; roundRect(x, y, kw, kh, 18 * S); g.stroke();
  if (up) {
    var a = 30 * S;
    g.fillStyle = '#2b2140';
    g.beginPath();
    g.moveTo(cx, cy - a); g.lineTo(cx + a, cy); g.lineTo(cx + a * 0.4, cy); g.lineTo(cx + a * 0.4, cy + a);
    g.lineTo(cx - a * 0.4, cy + a); g.lineTo(cx - a * 0.4, cy); g.lineTo(cx - a, cy);
    g.closePath(); g.fill();
  } else if (kind === '⎵') {                                 // пробел — длинная планка
    g.fillStyle = '#2b2140';
    roundRect(cx - kw * 0.34, cy - 7 * S, kw * 0.68, 14 * S, 7 * S); g.fill();
  } else {                                                    // стрелка вправо
    g.fillStyle = '#2b2140';
    g.beginPath();
    g.moveTo(cx - 20 * S, cy - 26 * S); g.lineTo(cx + 26 * S, cy); g.lineTo(cx - 20 * S, cy + 26 * S);
    g.closePath(); g.fill();
  }
  g.restore();
}

/* Где под словом урока стоит ряд кружков «сколько раз ещё сказать». */
function lessonDotsY() { return H * 0.19 + 39 * S + lessonDotR() + Math.max(10 * S, 7); }
function lessonDotR() { return Math.max(22 * S, 11); }

/* Ухо кодом: r — полувысота, подсветка — волны звука, которые к нему идут. */
function drawEar(cx, cy, r) {
  g.save();
  g.translate(cx + r * 0.18, cy); g.scale(r, r);
  g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(-0.46, -0.22);
  g.bezierCurveTo(-0.44, -1.18, 0.72, -1.18, 0.72, -0.2);
  g.bezierCurveTo(0.72, 0.36, 0.3, 0.36, 0.22, 0.74);
  g.bezierCurveTo(0.1, 1.2, -0.52, 1.06, -0.44, 0.5);
  g.bezierCurveTo(-0.4, 0.26, -0.47, 0.06, -0.46, -0.22);
  g.closePath();
  g.fillStyle = '#ffc99a'; g.fill();
  g.lineWidth = 0.13; g.strokeStyle = '#7a4326'; g.stroke();
  g.beginPath();                                                  // завиток
  g.moveTo(-0.16, -0.3);
  g.bezierCurveTo(-0.12, -0.78, 0.42, -0.74, 0.4, -0.24);
  g.bezierCurveTo(0.38, 0.08, 0.04, 0.0, 0.02, 0.36);
  g.stroke();
  g.strokeStyle = '#ff8f1f'; g.lineWidth = 0.15;
  for (var i = 0; i < 2; i++) {
    g.globalAlpha = 0.35 + 0.65 * Math.max(0, Math.sin(T * 5 + i * 1.3));      // ближняя к уху волна — последняя
    g.beginPath(); g.arc(-0.2, 0, 0.66 + (1 - i) * 0.3, Math.PI - 0.5, Math.PI + 0.5); g.stroke();
  }
  g.restore();
}

/* Что сейчас делать — значком в левом верхнем углу, в стороне от машинки: ухо — слушай, микрофон — говори
   (кольцо растёт от громкости), звезда — получилось. Прежняя карточка «СЛУШАЙ…» закрывала низ машинки. */
function lessonSign() {
  var r = clamp(H * 0.115, 42, 84);
  return { r: r, x: Math.max(24, W * 0.03) + r, y: Math.max(H * 0.19, r + 14) };
}
function drawLessonSign() {
  var q = lessonSign(), r = q.r, x = q.x, y = q.y;
  var say = les.phase === 'listen' && Voice.on && Mic.ready(), won = les.phase === 'good' && les.ok;
  var p = say ? 1 + Math.sin(T * 6) * 0.04 : 1;
  g.save();
  g.translate(x, y); g.scale(p, p);
  g.fillStyle = 'rgba(20,30,60,.28)'; g.beginPath(); g.arc(3, 6, r, 0, TAU); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
  g.lineWidth = r * 0.12; g.strokeStyle = say || won ? '#4ade80' : '#ffb703'; g.stroke();
  if (won) { if (!spr('star', 0, 0, r * 1.35, { mid: true })) outText('⭐', 0, 0, r, '#ffd93d', '#7a4b00'); }
  else if (say) {
    outText('🎤', 0, r * 0.05, r * 1.05, '#2b2140', 'rgba(255,255,255,0)');
    var lv = clamp(Mic.level(), 0, 1);
    if (lv > 0.02) {
      g.lineWidth = r * 0.2; g.strokeStyle = '#22c55e'; g.lineCap = 'round';
      g.beginPath(); g.arc(0, 0, r * 1.12, Math.PI / 2 - Math.PI * lv, Math.PI / 2 + Math.PI * lv); g.stroke();
    }
  } else drawEar(0, 0, r * 0.62);
  g.restore();
}

function drawLesson() {
  var L = LESSONS[les.key], bg = lessonBg(), own = lane3d(), f = own && lessonFocus(les.key);
  if (f) { cam.fx = f[0]; cam.fy = f[1]; }                        // 3D «руля» могло поднять кадр под кнопки
  function scene() {
    if (bg === 'lane') Lane.scene();
    else if (bg === 'repair') drawRepair();
    else if (bg === 'paint') drawPaintScene();
    else if (bg === 'wash') drawWashScene();
    else drawPlayScene();
    // круг внимания вокруг предмета разговора; на уроках клавиш предмета нет — круг обводил бы воздух
    if (!L.key) {
      var z = own ? 1 : cam.z;
      g.save();
      g.globalAlpha = 0.35 + Math.abs(Math.sin(cam.t * 2.2)) * 0.35;
      g.strokeStyle = '#ffd93d'; g.lineWidth = 6 / z;
      g.beginPath(); g.arc(cam.fx, cam.fy, (own ? 60 : 110 + Math.sin(cam.t * 2.2) * 10) * S / z, 0, TAU); g.stroke();
      g.restore();
    }
  }
  if (own) scene(); else withCam(scene);
  spotlight(clamp(cam.t * 2.2, 0, 1));   // виньетка набирается за ~0,45 с, а не включается рывком

  /* У большинства уроков есть собственный нарисованный спрайт предмета — он и должен
     стоять в заголовке. Эмодзи остаётся откатом: spr возвращает 0, если картинки нет. */
  var sn = les.key.indexOf('el_') === 0 ? les.key.slice(3) : '';
  var tx = W / 2, ty = H * 0.19, q = 1;                           // q — ужать длинное слово сбоку от машинки
  if (les.low) {
    tx = W * (bg === 'lane' ? 0.80 : 0.72); ty = H * 0.56;
    q = Math.min(1, W * 0.34 / ((L.word.length * 54 + 90) * S)); tx += 34 * S * q;
  }
  var sw = sn ? spr(sn, tx - (L.word.length * 22 + 60) * S * q, ty + 34 * S * q, 76 * S * q) : 0;
  outText(sw > 0 ? L.word : L.icon + '  ' + L.word + '  ' + L.icon, tx, ty, 78 * S * q, '#ffd93d', '#7a4b00');

  if (L.key && !(TOUCH && L.key === '⎵')) drawKeyHint(L.key, W * 0.82, H * 0.40);   // кнопка картинкой, в стороне от машинки
  drawLessonSign();

  /* «Сколько раз ещё сказать» — сразу под словом. Внизу кружки ложились на колёса машинки. */
  var need = repsFor(les.key), r = lessonDotR();
  for (var i = 0; i < need; i++) {
    g.save();
    g.fillStyle = i < les.got ? '#4ade80' : 'rgba(255,255,255,.45)';
    g.beginPath(); g.arc(tx + (i - (need - 1) / 2) * r * 2.7, lessonDotsY() + ty - H * 0.19, r, 0, TAU); g.fill();
    g.lineWidth = r * 0.17; g.strokeStyle = '#fff'; g.stroke();
    g.restore();
  }
  drawParts(false);
}
