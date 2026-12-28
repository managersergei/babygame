/* ═══════════════ 17bb. ЗНАКОМСТВО — ПЕРВАЯ КАЛИБРОВКА ═══════════════
   «Как тебя зовут?» три раза, пока слушает микрофон; без него или по нажатию — один. Ребёнок привыкает, что игра слушает,
   а игра снимает базовый уровень его голоса и шума в комнате.        */
var nm = { got: 0, phase: '', t: 0, age: 0 };           // age — сколько открыт экран

/* Знакомый ли ребёнок. Раньше «Как тебя зовут?» спрашивали на КАЖДОМ старте: факт знакомства
   нигде не сохранялся. Есть имя, пройденное знакомство или любой прогресс — уже знакомы. */
var Kid = {
  name: (function () { try { return localStorage.getItem('babygame.name') || ''; } catch (e) { return ''; } })(),
  setName: function (v) {
    this.name = String(v || '').replace(/\s+/g, ' ').trim().slice(0, 14);
    try { if (this.name) localStorage.setItem('babygame.name', this.name); else localStorage.removeItem('babygame.name'); } catch (e) {}
  },
  met: function () {
    try { if (localStorage.getItem('babygame.met') === '1') return true; } catch (e) {}
    return !!this.name || Stats.list().length > 0 || best > 0 || total > 0;
  },
  setMet: function () { try { localStorage.setItem('babygame.met', '1'); } catch (e) {} }
};
/* Приветствие в гараже. Имя вписывает взрослый в ⚙: сама игра слышит голос, но не знает букв. */
function drawHello() {
  if (!Kid.name) return;
  var t = 'Привет, ' + Kid.name.toUpperCase() + '!', fs = 30 * S, maxW = W * 0.27;
  g.save();
  g.font = '900 ' + fs + 'px "Arial Rounded MT Bold","Trebuchet MS",system-ui,sans-serif';
  var tw = g.measureText(t).width;
  if (tw > maxW) { fs *= maxW / tw; tw = maxW; }
  g.fillStyle = 'rgba(43,33,64,.26)';
  roundRect(16 * S, 18 * S, tw + 44 * S, 56 * S, 28 * S); g.fill();
  outText(t, 38 * S, 47 * S, fs, '#ffd93d', '#7a4b00', 'left');
  g.restore();
}

function toName() {
  state = 'name'; nm.got = 0; nm.phase = 'ask'; nm.t = 0; nm.age = 0;
  parts.length = 0;
  Mic.request();
  A.say('Привет! Как тебя зовут?');
  setPad();
}

function nameHeard(sample) {
  if (state !== 'name' || nm.phase !== 'listen') return;
  if (sample) Voice.add('name', sample);
  nameStep(!!sample);
}

/* last — сразу прощаемся: ребёнок нажал сам или слушать некому. Переспрашивать без микрофона незачем. */
function nameStep(good, last) {
  nm.got = last ? 3 : nm.got + 1; nm.phase = 'good'; nm.t = 0;
  if (good) {
    A.coin(nm.got * 3);
    for (var i = 0; i < 24; i++)
      P({ x: W / 2 + rnd(-180, 180) * S, y: H * 0.42 + rnd(-60, 60) * S, vx: rnd(-140, 140) * S,
          vy: rnd(60, 280) * S, r: rnd(6, 15) * S, c: pick(['#ffd93d', '#fff', '#7bd66b', '#4fc3f7']),
          kind: 'spark', life: rnd(0.6, 1.2), ay: 320 * S, vr: rnd(-8, 8) });
  }
  A.say(nm.got >= 3 ? 'Очень приятно! Поехали кататься!'
                    : (nm.got === 1 ? 'Как-как? Ещё раз!' : 'И ещё разок!'));
}

/* Большая кнопка или касание экрана: реплика обрывается, и знакомство заканчивается — «Очень приятно!».
   Второе нажатие обрывает и прощание. Если ребёнок в этот момент говорит — дослушиваем.
   Первые 0,25 с не слушаем: сюда попадает двойное нажатие с прошлого экрана. */
function nameSpace() {
  if (nm.age < 0.25 || Mic.hearing()) return;
  A.hush();
  if (nm.phase === 'good') nameNext();
  else { Mic.cancel(); nameStep(false, true); }
}
function nameNext() {
  if (nm.got >= 3) { Kid.setMet(); startStage(); }
  else { nm.phase = 'ask'; nm.t = 1.4; }
}

function updateName(dt) {
  nm.t += dt; nm.age += dt;
  if (!story && !voiceCtl) { Kid.setMet(); startStage(); return; }
  if (nm.phase === 'ask') {
    if (nm.t > 0.15 && !A.talking()) {
      nm.phase = 'listen'; nm.t = 0;
      if (Mic.ready()) Mic.listen(6, nameHeard);
    }
  } else if (nm.phase === 'listen') {
    if ((!Mic.ready() || !Voice.on) && nm.t > 1.2) nameStep(false, true);   // без микрофона (или его выключили) не переспрашиваем
  } else if (nm.phase === 'good') {
    if (nm.t > (nm.got >= 3 ? 1.4 : 0.35) && !A.talking()) nameNext();
  }
}

function drawName() {
  drawSky(); drawClouds(); drawFar(); drawRoad(); drawProps();   // обочина не должна пустовать и на этом экране
  var bob = Math.sin(T * 2) * 8 * S;
  shadow(W * 0.5, GY + 10 * S, vehW(car.id, car.h * S * 1.15) * 0.42, 0.3);
  drawVehicle(car.id, W * 0.5, GY + bob, car.h * S * 1.15, {});

  outText('ДАВАЙ ЗНАКОМИТЬСЯ!', W / 2, 62 * S, 46 * S, '#fff', '#2b6cb0');
  drawMicBubble(W / 2, Math.min(168 * S, H * 0.24),
    nm.phase === 'listen' ? '🎤 ГОВОРИ!' : nm.phase === 'good' ? 'ПРИЯТНО!' : 'ВОПРОС:',
    nm.phase === 'good' && nm.got >= 3 ? 'ПОЕХАЛИ!' : 'КАК ТЕБЯ ЗОВУТ?',
    nm.phase === 'listen');

  /* Прогресс — звёздочками игры, а не безымянными белыми кружками: звезда для
     ребёнка уже что-то значит, кружок не значит ничего. */
  for (var i = 0; i < 3; i++) {
    var x = W / 2 + (i - 1) * 62 * S, y = Math.min(168 * S, H * 0.24) + 122 * S;   // под пузырём
    g.save(); g.globalAlpha = i < nm.got ? 1 : 0.3;
    if (!spr('star', x, y + 22 * S, 46 * S)) {
      g.fillStyle = i < nm.got ? '#4ade80' : 'rgba(255,255,255,.5)';
      g.beginPath(); g.arc(x, y, 20 * S, 0, TAU); g.fill();
      g.lineWidth = 4 * S; g.strokeStyle = '#fff'; g.stroke();
    }
    g.restore();
  }
  drawParts(false);
}

