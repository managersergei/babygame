/* ═══════════════ 17f. РУЛЬ — дорога от третьего лица ═══════════════
   Машинка едет «от нас», ребёнок рулит влево-вправо (стрелки, кнопки внизу или
   телефон-руль) и объезжает то, что едет навстречу. Проигрыша нет: удар — «ой»,
   звёздочка — «ура». Машинки со спины и обочина — снимки
   гранёных моделей (tools/shoot-toys.mjs).                */
/* Настройки режима в одном месте: скорость, зазоры, зона удара, прыжок.
   Раньше эти числа были рассыпаны по коду тремя разными системами координат. */
var LN = {
  laneK: 0.74,                              // насколько ряды расходятся к краям: при 0,6 четверть асфальта не работала
  spd0: 0.30, spdMax: 0.70, spdK: 0.9,       // глубина в секунду: старт, потолок (турбо от канистры), скорость выхода на цель
  gasK: 0.45, wzGain: 0.0016, wzCap: 0.12,   // прибавка от газа и медленный рост базы от пройденного пути
  gapMin: 0.62, gapMax: 1.00,                // зазор между объектами ПО ГЛУБИНЕ, а не по времени
  pStar: 0.55, pFuel: 0.66,                  // доли выпадения: звезда, бензин, дальше препятствие
  trailT: 4.0, trailGap: 0.45,               // дорожка звёзд: столько секунд без звезды по курсу; прибавка к зазору после неё
  praiseEvery: 20, pairFrom: 80,             // звёзд до фанфары, до второго препятствия в ряд
  placeFirst: 40, placeEvery: 58,            // секунд езды до первого нового места и между следующими; место открывает звезда
  hazFrom: 17, hazMin: 6, hazMax: 8, hazStar: 5.2,   // препятствие по курсу: с какой секунды, как часто; дольше hazStar без звезды — сначала звёзды
  hardOn: 14, hardHurt: 40, hardIdle: 65, handsT: 10,  // секунд между теми, что бьют: играет / только что ударился / не нажимает дольше handsT
  schoolT: 3.7, talkT: 6,                    // после урока ПРЫЖОК до учебного конуса; столько тишины — и диктор что-нибудь скажет
  hitHi: 0.010, hitLo: -0.10,                // окно проверки касания
  forgive: 0.72, greedy: 1.30,               // зона: препятствие строже картинки, бонус щедрее
  jumpV: 1000, grav: 2600, overK: 0.60,      // прыжок и доля высоты объекта, с которой он «перепрыгнут»
  carW: 168, carH: 88, carY: 0.90,           // машинка ниже: раньше её силуэт закрывал место решения
  camUp: 90,                                 // камера поднята: перепад горизонт→машинка вырос на треть
  hzHalf: 62, nearHalf: 0.50, pow: 2.1, zMax: 1.9,
  hillAmp: 120, hillA: 1.9, hillB: 0.83,     // рельеф: две синусоиды, амплитуда в пикселях у камеры
  curvAmp: 620, curvA: 0.55, curvB: 0.27,     // изгибы дороги: тот же приём, что и рельеф, но по горизонтали
  decorGap: [0.45, 0.95], skyGap: [2.6, 5.0],  // обочина вдвое плотнее: пустая обочина не даёт ощущения движения
  steerW: 9, steerZ: 0.8, steerHi: 0.2,     // руль: резкость, сцепление (гашение заноса), насколько мягче на скорости
  rollK: 0.11, rollW: 12,                    // крен кузова от бокового ускорения и его жёсткость
  pitchK: 0.15, pitchW: 9, landPitch: 0.8,   // клевок: от разгона/торможения, жёсткость, кивок при посадке
  suspW: 12, suspZ: 0.45, landK: 0.14,       // подвеска: жёсткость, гашение, приседание от посадки
  hillK: 6, curbK: 40                         // подвеска на перегибах холмов и удар о бордюр
};
CFG.reg('LN', LN);

/* lane — ряд, который выбрал ребёнок (−1, 0, 1), x — где машинка сейчас; lean — куда наклонён телефон-руль. vx — боковая скорость (ряды в секунду). roll — крен (рад, + верх кузова к правому краю
   экрана), pitch — клевок (рад, + нос вверх), sy — подвеска (px, + кузов вверх). Их же
   читает 3D-отрисовка — имена и знаки не менять. */
var ln = { x: 0, lane: 0, lean: 0, vx: 0, roll: 0, rollV: 0, pitch: 0, pitchV: 0, sy: 0, syV: 0, accF: 0, vPrev: 0, dsl: 0,
           y: 0, vy: 0, spd: 0, gas: 0, brake: 0, boost: 0, kick: 0, recShown: 0, dash: 0, run: 0, wz: 0, slope: 0,
           objs: [], spawnZ: 0, decorZ: 0, skyZ: 0, midT: 0, side: 1,   // midT — секунд езды с последней звезды по курсу; side — где была третья звезда дорожки
           t: 0, hitT: 0, jumps: 0, autoT: 0, best: 0, fl: [] };   // fl — звёзды, летящие к счётчику
var LANE_KINDS = [
  { t:'star',     h: 70,  good: true },
  { t:'fuel',     h: 78,  good: true },
  { t:'cone',     h: 44,  jump: true, soft: true },            // soft — не бьёт: «Их можно сбивать!»
  { t:'ball',     h: 46,  jump: true },
  { t:'hedgehog', h: 42,  jump: true },
  { t:'haystack', h: 78,  jump: true },                     // был выше машинки и без прыжка — глухая стена
  { t:'balloon',  h: 60,  jump: true, pop: true, air: 190 }, // шарик на уровне прыжка, а не в небе
  { t:'auto',     h: 92,  slow: 0.55 }                      // попутная машина: её объезжают, а не перепрыгивают
];
var LANE_DECOR = [ { t:'tree', h: 170 }, { t:'house', h: 160 }, { t:'bush', h: 70 }, { t:'flower', h: 56 } ];
/* Обочина «руля» была одна и та же в любой локации: дерево, дом, куст, цветок.
   PROP_H уже сводит высоты всего реквизита к общей шкале — берём оттуда предметы темы. */
/* Предметы темы (корова, мельница…) — только обочина: decor обязателен, иначе каждый
   проезд мимо коровы засчитывался как «объехал препятствие» и давал звезду. */
function laneKindProp(t) { return PROP_H[t] ? { t: t, h: PROP_H[t], decor: true } : null; }
/* У каждого места — только своё. Общие дом, дерево, куст и цветок стояли везде: деревенский дом — в космосе, цветы — на снегу. 
   «Дом» и «дерево» показывает местный предмет (купол, хижина, пальма, ель — LOCAL в 33b-lane3d.js, LOOK в 15-background.js), и слово остаётся; чего в месте
   честно не бывает — не ставим и не называем: слово подождёт следующего места. */
var LANE_NO = { 'космос': 'tree bush flower bird cloud', 'пляж': 'bush flower', 'зима': 'flower', 'пустыня': 'flower' };
function laneHas(t) { return (' ' + (LANE_NO[TH().name] || '') + ' ').indexOf(' ' + t + ' ') < 0; }
function lane3dOn() { return typeof Lane3D !== 'undefined' && Lane3D.on(); }
function laneDecorPool() {
  var th = TH(), own = (th.props || []).concat(th.extra || []);
  var pool = LANE_DECOR.filter(function (k) { return laneHas(k.t); });
  return pool.concat(own.map(laneKindProp).filter(Boolean));
}
var LANE_SKY   = [ { t:'bird', h: 56 }, { t:'cloud', h: 90 }, { t:'balloon', h: 92 } ];
/* Какие слова этот режим умеет показать: дорога, обочина и небо. */
var LANE_SHOW = { star:1, fuel:1, cone:1, ball:1, hedgehog:1, haystack:1,
                  tree:1, house:1, bush:1, flower:1, bird:1, cloud:1, balloon:1, jump0:1 };
['tree', 'house', 'bush', 'flower', 'bird', 'cloud'].forEach(function (t) { Object.defineProperty(LANE_SHOW, t, { get: function () { return laneHas(t) ? 1 : 0; } }); });
function laneKind(t) {
  var all = LANE_KINDS.concat(LANE_DECOR, LANE_SKY);
  for (var i = 0; i < all.length; i++) if (all[i].t === t) return all[i];
  return null;
}
var CAR_BACK = { monster: ['#ff9a22', '#d9691a'], fire: ['#e63946', '#a4161a'], race: ['#ef3b4a', '#b3122a'], police: ['#3f8fe0', '#2b6cb0'] };   // запасная коробочная машинка 3D
var TRAFFIC = [['#4fc3f7', '#2b6cb0'], ['#f4a261', '#c1121f'], ['#b7e4c7', '#40916c'], ['#ffcf3d', '#e0691f']];                            // попутные; снимки auto0…auto3 — в тех же цветах
/* Машинка сзади: снимок той же модели, что в гараже (tools/shoot-toys.mjs, <машинка>_back). w — ширина места под неё. */
function drawRearCar(x, y, w) { spr(car.id + '_back', x, y, w * 0.78); }

/* Профиль рельефа. Две несоразмерные синусоиды дают неповторяющуюся череду подъёмов
   и спусков без таблицы сегментов. */
function hillAt(wz) {
  return (Math.sin(wz * LN.hillA) + 0.55 * Math.sin(wz * LN.hillB + 1.7)) * LN.hillAmp * S * 0.5;
}
/* Изгиб дороги. Читается как «поворот», хотя управление не меняется: боковой снос,
   как и рельеф, вычитается по камере — под машинкой он всегда ноль, и все расчёты
   касаний (они в координатах рядов) остаются нетронутыми. */
function curveAt(wz) {
  return (Math.sin(wz * LN.curvA) + 0.5 * Math.sin(wz * LN.curvB + 1.3)) * LN.curvAmp * S * 0.5;
}
/* ЕДИНСТВЕННЫЙ источник правды о ЗОНАХ: по ней считаются касания и когда предмет убрать. Рисуют своё — laneViewTo() в 2D
   и камера в 3D. Рельеф встроен ВНУТРЬ проекции и вычитает
   высоту под самой машинкой — поэтому при z = 0 смещение всегда ноль, и вся арифметика
   столкновений остаётся ровно такой же, как без холмов. */
/* Проекция глубины в экранные координаты. Вариант с out нужен горячим циклам:
   без него разметка и объекты создавали по две с лишним сотни объектов за кадр —
   это десятки килобайт мусора в секунду и работа сборщику на слабом телефоне. */
function laneZoneTo(z, out) {
  var hy = roadTop() - LN.camUp * S, by = H * LN.carY;
  var p = Math.pow(clamp(1 - z, 0, LN.zMax), LN.pow);
  var half = LN.hzHalf * S + (W * LN.nearHalf - LN.hzHalf * S) * p;
  var dy = (hillAt(ln.wz + z) - hillAt(ln.wz)) * p;
  /* У рельефа смещение гасится множителем p — горизонт по вертикали неподвижен.
     У изгиба наоборот: боковой снос должен РАСТИ к горизонту, иначе поворот не читается.
     Отсюда zc*zc — та же квадратичная накачка, что и в классических псевдо-3D-гонках. */
  var zc = clamp(z, 0, 1);
  var dx = (curveAt(ln.wz + zc) - curveAt(ln.wz)) * zc * zc;
  out.p = p; out.y = hy + (by - hy) * p - dy; out.half = half; out.k = 0.12 + 0.88 * p;
  out.hy = hy; out.by = by; out.dy = dy; out.cx = W / 2 + dx;
  return out;
}
/* Урок наводит кружок на то, что на экране, — ему точка картинки, а не зоны. */
function laneProj(z) { return state === 'lesson' ? laneViewTo(z, {}) : laneZoneTo(z, {}); }
var lpA = {}, lpB = {}, lpC = {}, lp3 = {};      // рабочие проекции для горячих циклов
function laneH(o, k) { return o.h * S * k * 1.6; }        // экранная высота объекта

/* Кто куда смотрит в «руле». Живое и летящее — по ходу своего движения ПО ЭКРАНУ (предмет
   расходится от точки схода: правый едет вправо, левый влево), с порогом, чтобы не мигало
   на изгибах. Кто стоит на обочине — лицом к дороге. */
var LANE_MOVER = { bird:1, plane:1, butterfly:1, hedgehog:1 };
function laneFace(o, x) {
  if (!FACE[o.t]) return 1;
  if (!LANE_MOVER[o.t]) return faceTo(o.t, o.lane < 0 ? 1 : -1);
  if (!o.fdir) o.fdir = o.lane < 0 ? -1 : 1;
  if (o.fT != null && T > o.fT) {
    o.fv = (o.fv || 0) + ((x - o.fX) / (T - o.fT) - (o.fv || 0)) * 0.2;
    if (Math.abs(o.fv) > 14 * S) o.fdir = o.fv < 0 ? -1 : 1;
  }
  o.fX = x; o.fT = T;
  return faceTo(o.t, o.fdir);
}

/* ════════ 2D-КАРТИНКА «РУЛЯ» ════════ Камера, дорога и обочина — как в 3D (33b-lane3d.js), только снимками моделей. Касания, полосы и
   спавн считает laneZoneTo() в своих единицах, картинка на них не влияет — так же, как у 3D.
   d — метры от камеры: до машинки LV.d; k — масштаб (у машинки 1); laneM() — пикселей в метре у машинки. */
var LV = { d: 11.5, up: 4.4, road: 5.6, edge: 6.3, curve: 0.28, hill: 0.03, far: 1.24, step: 0.04 };
function laneM() { return Math.min(H * 0.105, W * 0.079); }
function laneViewTo(z, out) {
  var w = ln.wz, m = laneM(), k = LV.d / Math.max(2.2, LV.d + z * L3.depth), by = H * (LN.carY - (H < 500 ? 0 : 0.03));      // на высоком экране колёса — с запасом над кнопками
  var X = (curveAt(w + z) - curveAt(w) - (curveAt(w + 0.01) - curveAt(w - 0.01)) * 50 * z) / S * LV.curve;       // камера смотрит вдоль дороги: виден изгиб, а не снос
  var Y = (hillAt(w + z) - hillAt(w) - (hillAt(w + 0.01) - hillAt(w - 0.01)) * 30 * z) / S * LV.hill;
  out.k = out.p = k; out.half = LV.road * m * k; out.hy = by - LV.up * m;
  out.cx = W / 2 + (X - ln.x * LV.road * LN.laneK * L3.camFollow) * m * k;
  out.y = out.hy + (LV.up - Y) * m * k;
  return out;
}
/* Краски места по дальности: 0 — у камеры, 24 — у горизонта, в дымке. Город, как в 3D, — плитка и газоны. */
var laneInk = {};
function laneInks(ix) {
  if (laneInk[ix]) return laneInk[ix];
  var t = THEMES[ix], city = t.name === 'город', gr = city ? '#86bd6c' : t.grass, fog = mix(mix(city ? '#9fc79a' : t.h1, gr, 0.35), t.sky[2], t.sun ? 0.3 : 0.12), o = { t: t, city: city, sea: t.far === 'sea', fog: fog };
  function row(c) { var r = []; for (var i = 0; i < 25; i++) r.push(mix(c, fog, clamp((i - 7) / 17, 0, 1))); return r; }
  o.grass = row(gr); o.lite = row(mix(gr, '#ffffff', 0.07)); o.dark = row(mix(gr, '#10261c', 0.07)); o.blade = mix(gr, '#0c2a18', 0.22);
  o.road = row(t.road[0]); o.walk = row('#d3c3aa'); o.seam = row('#a8967c'); o.water = row('#3cc0e0'); o.foam = row('#eafcff');
  o.red = row('#e63946'); o.redD = row('#b42c38'); o.wh = row('#ffffff'); o.whD = row('#c9d2d3');
  return (laneInk[ix] = o);
}
/* Новое место начинается у горизонта и подъезжает вместе с дорогой: предметы и земля не подменяются на глазах. */
var laneNow = 0, laneWas = 0, laneCut = -9;
function laneAt(wz) { return laneInks(wz < laneCut ? laneWas : laneNow); }
/* Рост на обочине: у таблиц поездки трак — 146 точек, в «руле» он 2,67 м. */
function sideM(nm) { return nm === 'bush' ? 2.45 : (PROP_H[nm] || lowH(nm)) / 54.7; }
var laneItems = [];
/* Предмет сцены: z — глубина, lat — метры от оси, h — рост в метрах, up — над землёй. */
function laneItem(nm, z, lat, h, ph, o, up) { laneItems.push({ nm: nm, z: z, lat: lat, h: h, ph: ph, o: o, up: up || 0 }); }
/* Обочина стоит по сетке мира, касаний не имеет. Где вырос предмет игры (слово «дом»), сосед уступает место. */
function laneSpan(sp, far, fn) {
  for (var i = Math.floor((ln.wz - 0.12) / sp) + 1; i * sp < ln.wz + far; i++) for (var sd = -1; sd <= 1; sd += 2) fn(i, sd, laneAt(i * sp), h1r(i * 2.3 + sd * 5.1), h1r(i * 3.7 + sd * 1.3));
}
function laneScenery() {
  var own = laneItems.slice();
  function put(nm, wz, sd, gap, h) {
    var r = sprW(nm, h) * (/tree|aut|palm|jungle|fir/.test(nm) ? 0.34 : 0.5), lat = sd * (LV.edge + gap + r), z = wz - ln.wz;
    if (own.some(function (o) {                                              // и не заслоняет его от камеры: слово показывают на нём; одинаковых домов рядом нет
      var d = o.z - z; return Math.abs(o.lat - lat) < r + o.h * 0.55 && Math.abs(d) < 0.045 || o.nm === nm && Math.abs(d) < 0.18 && o.lat * lat > 0 || o.o.decor && d > 0 && d < 0.2 && o.lat * lat > 0 && h > o.h * 0.3 && Math.abs(lat) < Math.abs(o.lat) + r;
    })) return;
    laneItem(nm, z, lat, h, Math.floor(wz * 97), null);
  }
  laneSpan(0.112, LV.far, function (i, sd, q, a, b) {
    var L = PLACE[q.t.name][0].split(' '), nm = L[(((sd < 0 ? i : i + (L.length >> 1)) % L.length) + L.length) % L.length];
    put(nm, (i + (b - 0.5) * 0.35) * 0.112, sd, nm === 'lamp' ? 0.4 : 0.9 + b * 2.6, sideM(nm) * (0.92 + a * 0.18));
  });
  laneSpan(0.05, 0.8, function (i, sd, q, a, b) {
    if (a < 0.42) return;
    var L = PLACE[q.t.name][1].split(' '), nm = L[Math.floor(h1r(i * 7.7 + sd * 3.3) * L.length)];
    put(nm, (i + b * 0.5) * 0.05, sd, 0.4 + b * b * 4.5, lowH(nm) / 54.7 * (0.9 + b * 0.3));
  });
  laneSpan(0.034, LV.far, function (i, sd, q, a, b) {                      // лес, кварталы и барханы за ними
    var f = q.t.far; if (a > (f === 'city' ? 0.6 : f === 'sea' ? 0.1 : f === 'dunes' ? 0.2 : q.t.name === 'космос' ? 0 : 0.5) || (q.sea && sd < 0)) return;
    var nm = f === 'city' ? 'far_city' : f === 'sea' ? 'loc_palm' : f === 'dunes' ? (b < 0.6 ? 'mesa' : 'cactus') : f === 'peaks' ? 'loc_fir' : f === 'jungle' ? 'far_jungle' : b < 0.6 ? 'far_fir' : 'far_round';
    laneItem(nm, i * 0.034 - ln.wz, sd * (LV.edge + (f === 'city' ? 22 : 15) + b * 42), (f === 'city' ? 8 : f === 'dunes' ? 3 : 5.4) * (0.8 + h1r(i * 6.1 + sd) * 0.45), i, null);
  });
}
/* Предметы игры в метрах — те же числа, что GAME в 3D: рост и место над дорогой. */
var LANE_M = { star: 1.85, fuel: 1.55, cone: 1.25, ball: 1.16, hedgehog: 1.25, haystack: 1.5, balloon: 1.75, auto: 2.2 };
function laneThings() {
  ln.objs.forEach(function (o) {
    if (o.done === 'take' || (o.done === 'over' && o.pop)) return;         // лопнувший шарик не летит дальше целым
    if (o.z > LV.far || (state === 'lesson' && o !== les.obj && LESSON_HIDE[o.t])) return;
    var side = !o.sky && (o.decor || Math.abs(o.lane) > 1.4), lat = o.lane * LV.road * LN.laneK, sg = o.lane < 0 ? -1 : 1, up = o.air ? o.air * L3.pxK - 1.05 : 0, h, nm;
    if (side) {
      nm = o.nm || (o.nm = (LOOK[laneAt(ln.wz + o.z).t.name] || {})[o.t] || o.t); h = o.t === 'bush' && nm !== 'bush' ? lowH(nm) / 46 : sideM(nm);
      lat = sg * Math.max(Math.abs(lat) + 1.6, LV.edge + 0.5 + sprW(nm, h) * 0.5);
    } else if (o.sky) { nm = o.t; h = o.t === 'balloon' ? 4 : o.t === 'bird' ? 2.4 : 3.4; up = 6 + (o.ph % 1) * 4; lat *= 2.4; }
    else {
      nm = o.slow ? 'auto' + Math.max(0, TRAFFIC.indexOf(o.col)) : o.t;
      h = (LANE_M[o.t] || 1.3) * (1 + L3.farK * clamp((o.z - 0.15) / 0.85, 0, 1));       // вдали подрастают: на телефоне конус был в несколько точек
      if (o.t === 'star') up = 0.15 + Math.sin(T * 3 + o.ph) * 0.1; else if (o.t === 'fuel') up = 0.12 + Math.sin(T * 2.2 + o.ph) * 0.08;
      lat += (o.fx || 0) / S * L3.pxK; up += (o.fy || 0) / S * L3.pxK;
    }
    laneItem(nm, o.z, lat, h, o.ph, o, up);
  });
}
function laneDrawItem(q) {
  if (q.nm === 'hero') { laneHero(); return; }
  var p = laneViewTo(q.z, lpC), m = laneM() * p.k, h = q.h * m, x = p.cx + q.lat * m, y = p.y - q.up * m, o = q.o, w = sprW(q.nm, h);
  if (x + w < 0 || x - w > W || y - h > H) return;
  var a = clamp((LV.far - q.z) / 0.25, 0, 1) * clamp(1 + (q.z + 0.03) / 0.1, 0, 1); if (a <= 0) return;      // из дымки проявляется, у самой камеры тает
  if (!(o && o.sky) && !/crater|shell|starfish/.test(q.nm)) {
    g.globalAlpha = 0.24 * a; g.fillStyle = '#0a1420';
    var sw = o && o.air ? 0.5 * m : /^far_/.test(q.nm) ? w * 0.2 : footW(q.nm, h) * 1.05; g.beginPath(); g.ellipse(x, p.y - sw * 0.04, sw, Math.max(S, sw * 0.24), 0, 0, TAU); g.fill();
  }
  g.globalAlpha = a;
  if (/^far_/.test(q.nm)) {
    var im = tinted(q.nm, q.nm === 'far_city' ? CITY_COL[Math.floor(h1r(q.ph * 2.3) * 5)] : mix(laneAt(ln.wz + q.z).fog, '#ffffff', 0.45)); if (im) g.drawImage(im, x - w / 2, y - h, w, h);
  } else {
    if (o && o.t === 'fuel') {                                             // сияние канистры — градиент, гаснущий к краю, как в поездке
      var r = 1.5 * m, gl = g.createRadialGradient(x, y - h / 2, 0, x, y - h / 2, r);
      gl.addColorStop(0, 'rgba(255,236,150,.6)'); gl.addColorStop(0.45, 'rgba(255,217,61,.24)'); gl.addColorStop(1, 'rgba(255,217,61,0)'); g.fillStyle = gl; g.fillRect(x - r, y - h / 2 - r, 2 * r, 2 * r);
    }
    var fo = { sx: o ? laneFace(o, x) : faceTo(q.nm, FACE[q.nm] ? (q.lat < 0 ? 1 : -1) : 1) };
    if (o && o.fly) fo.rot = o.frotA || 0;
    if (o && o.t === 'ball') { fo.rot = -T * 3; fo.mid = true; y -= h / 2; }
    spr(frameOf(q.nm, q.ph), x, y, h, o && o.t === 'ball' ? fo : withMove(q.nm, q.ph, h, fo));
  }
  g.globalAlpha = 1;
}
/* Герой: снимок со спины. Перестроение и крен — наклоном, прыжок, посадка и удар — растяжением; колёса остаются на дороге. */
function laneHero() {
  var p = laneViewTo(0, lpC), m = laneM(), h = 2.6 * car.h / 146 * m, x = p.cx + ln.x * p.half * LN.laneK, up = ln.y / S * L3.jumpK * m, w = sprW(car.id + '_back', h), k = clamp(1 - up / (3.2 * m), 0.55, 1);
  g.fillStyle = '#0a1420'; g.globalAlpha = 0.3 * k; g.beginPath(); g.ellipse(x, p.y - 0.12 * m, w * 0.56 * k, w * 0.15 * k, 0, 0, TAU); g.fill(); g.globalAlpha = 1;
  var ow = Math.sin(Math.PI * clamp((ln.hitT - 0.5) / 0.4, 0, 1)), sy = (ln.gas ? 0.97 : 1) + clamp(ln.sy / S, -18, 14) * 0.007 - ow * 0.12 - ln.pitch * 0.3 + (ln.y > 0 ? clamp(ln.vy / (LN.jumpV * S), -0.5, 1) * 0.08 : 0);
  g.save(); g.translate(x, p.y - up + (ow * 0.16 + 0.05) * m);
  g.rotate(clamp(ln.vx * 0.03, -0.1, 0.1) + ln.roll * 0.5); g.scale(1 + (1 - sy) * 0.6, sy);
  spr(car.id + '_back', 0, 0, h); g.restore();
}
/* Земля: от горизонта к камере, лентами по сетке мира; предметы — между лентами, поэтому гребень холма честно их закрывает.
   Предмет ждёт ещё одну ленту: она ближе него и срезала бы ему тень. */
function laneGround(hy) {
  var ix = (thForce !== null ? thForce : themeIx) % THEMES.length, G = Math.floor(ln.wz / LV.step), n = Math.floor(LV.far / LV.step), A = {}, B = {}, i, j, sd, c;
  if (ln.t < 0.3 || ln.wz + LV.far < laneCut) { laneNow = laneWas = ix; laneCut = -9; }
  else if (ix !== laneNow) { laneWas = laneNow; laneNow = ix; laneCut = ln.wz + LV.far; }
  laneItems.length = 0; laneThings(); laneScenery(); laneItem('hero', 0, 0, 0, 0);
  laneItems.sort(function (a, b) { return b.z - a.z; });
  function lx(p, lat) { return p.cx + lat * p.half / LV.road; }
  function quad(col, a, l0, l1, b, l2, l3, u0, u1) {                       // плашка поперёк дороги: дальний край a от l0 до l1, ближний b от l2 до l3; u — подъём, м; дальний край заходит на соседа, иначе на наезде камеры урока между лентами щели
    var ma = a.half / LV.road, mb = b.half / LV.road; u0 = u0 || 0; u1 = u1 || 0;
    g.fillStyle = col; g.beginPath(); g.moveTo(a.cx + l0 * ma, a.y - u0 * ma - 1); g.lineTo(a.cx + l1 * ma, a.y - u1 * ma - 1); g.lineTo(b.cx + l3 * mb, b.y - u1 * mb); g.lineTo(b.cx + l2 * mb, b.y - u0 * mb); g.fill();
  }
  function row(z, o) { laneViewTo(z, o); o.y = Math.round(o.y * DPR) / DPR; }      // стык лент — ровно по точкам экрана, иначе между ними просвечивает щель
  row((G + n) * LV.step - ln.wz, A);
  var q = laneAt(ln.wz + LV.far); g.fillStyle = q.fog; g.fillRect(0, hy - S, W, Math.max(0, A.y - hy) + 2 * S);
  if (A.y < hy) g.fillRect(0, A.y, W, hy - A.y);
  for (i = n, j = 0; i > -5; i--) {
    var gi = G + i - 1, z = gi * LV.step - ln.wz; c = clamp(Math.round((z + 0.02) / LV.far * 24), 0, 24); q = laneAt(gi * LV.step);
    row(z, B);
    if (B.y > A.y) {
      g.fillStyle = q.grass[c]; g.fillRect(0, A.y, W, B.y - A.y);
      if (!(gi & 1)) for (sd = -1; sd <= 1; sd += 2) for (var r = 0; r < 4; r++) {      // грани лужайки: клинья чуть светлее и темнее
        var l0 = sd * [LV.edge, 12, 21, 36][r], l1 = sd * [12, 21, 36, 64][r], h = h1r(gi * 1.3 + r * 7.1 + sd);
        g.fillStyle = h < 0.5 ? q.lite[c] : q.dark[c]; g.beginPath(); g.moveTo(lx(A, h1r(h) < 0.5 ? l0 : l1), A.y); g.lineTo(lx(B, l0), B.y); g.lineTo(lx(B, l1), B.y); g.fill();
      }
      if (q.sea) { quad(q.foam[c], A, -400, -17.5, B, -400, -17.5); quad(q.water[c], A, -400, -18.2, B, -400, -18.2); }
      if (q.city) for (sd = -1; sd <= 1; sd += 2) {
        quad(q.walk[c], A, sd * 6.2, sd * 9.8, B, sd * 6.2, sd * 9.8); quad(q.seam[c], A, sd * 7.95, sd * 8.05, B, sd * 7.95, sd * 8.05);
        if (A.k > 0.16) quad(q.seam[c], { cx: B.cx, y: B.y - 0.07 * B.half / LV.road, half: B.half }, sd * 6.2, sd * 9.8, B, sd * 6.2, sd * 9.8);
      }
      quad(q.road[c], A, -LV.road, LV.road, B, -LV.road, LV.road);
      if (q.city && (gi % 40 + 40) % 40 === 5) for (r = -3; r < 4; r++) quad(q.wh[c], A, r * 1.56 - 0.42, r * 1.56 + 0.42, B, r * 1.56 - 0.42, r * 1.56 + 0.42);
      else if (gi & 1) for (sd = -1; sd <= 1; sd += 2) { r = sd * LV.road * LN.laneK / 2; quad(q.wh[c], A, r - 0.14, r + 0.14, B, r - 0.14, r + 0.14); }
      for (sd = -1; sd <= 1; sd += 2) {                                      // бордюр: внутренняя грань темнее, верх — светлый
        if (A.k > 0.14) quad((gi & 1 ? q.redD : q.whD)[c], A, sd * 5.56, sd * 5.7, B, sd * 5.56, sd * 5.7, 0, 0.2);
        quad((gi & 1 ? q.red : q.wh)[c], A, sd * 5.7, sd * 6.3, B, sd * 5.7, sd * 6.3, 0.2, 0.2);
      }
      if (z < 0.6 && !q.city && q.t.name !== 'космос') {
        var L = []; for (r = 0; r < 3; r++) { h = h1r(gi * 2.7 + r * 3.1); if (h > 0.45) L.push([lx(B, (r & 1 ? 1 : -1) * (LV.edge + 0.4 + h1r(gi * 1.1 + r) * 9)), B.y, (0.4 + h * 0.35) * laneM() * B.k]); }
        blades(L, q.t.grass);
      }
    }
    for (; j < laneItems.length && laneItems[j].z >= z + LV.step; j++) laneDrawItem(laneItems[j]);
    q = A; A = B; B = q;
  }
  for (; j < laneItems.length; j++) laneDrawItem(laneItems[j]);
}

/* Подписи наград живут НАД крышей и едут вместе с машинкой, как в поездке сбоку: раньше «+1» и «ОЙ!» печатались поверх кузова.
   Подряд идущие «+1» — одна надпись, она считает и растёт. Мест над крышей три (up — номер места), каждая надпись стоит на своём;
   заняты все — новая ждёт очереди (up < 0). «УРА!» — тоже здесь: посреди экрана оно ложилось поверх «+2». */
function roofFree() {
  for (var up = 0; up < 3; up++) if (!texts.some(function (t) { return t.roof && t.life > 0 && t.up === up; })) return up;
  return -1;
}
function roofText(txt, col, k) {
  var n = txt === '+1' ? 1 : 0, i, q;
  for (i = 0; i < texts.length; i++) {
    q = texts[i];
    if (n && q.roof && q.sum && q.life > 0.2) { q.t = '+' + (++q.sum); q.k = Math.min(1.3, q.k + 0.1); q.life = q.max; return; }
  }
  texts.push({ t: txt, x: 0, y: 0, c: col, life: 1.2, max: 1.2, sum: n, k: k || 1, roof: 1, up: roofFree() });
}
function roofPt(out) {
  if (lane3dOn() && Lane3D.roof(out)) return out;
  var n = laneViewTo(0, lpC); out.x = n.cx + ln.x * n.half * LN.laneK; out.y = n.y - (ln.y / S * L3.jumpK + 2.8 * car.h / 146) * laneM();
  return out;
}
/* Награда видна всегда: крупные искры над крышей, а собранная звезда ещё и летит к счётчику.
   Случайность — своя (Math.random): из общей rnd() берёт спавн, и украшение не должно сдвигать, где встанет следующая звезда. */
function roofPop(cols, star) {
  var p = roofPt({}), r = Math.max(S, 0.62);
  for (var i = 0; i < 12; i++) {
    var a = i / 12 * TAU + (Math.random() - 0.5) * 0.4, v = (170 + Math.random() * 130) * r;
    P({ x: p.x, y: GY - p.y - 10 * r, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 90 * r, r: (11 + Math.random() * 7) * r, c: cols[i % cols.length], kind: 'spark', life: 0.45 + Math.random() * 0.3, ay: 500 * r, vr: (Math.random() - 0.5) * 14 });
  }
  if (star) ln.fl.push({ x: p.x, y: p.y, t: 0 });
}
function drawRoof(dt) {
  var p = roofPt(lpB), r = Math.max(S, 0.62);
  for (var i = ln.fl.length - 1; i >= 0; i--) {
    var f = ln.fl[i]; f.t += dt / 0.65;
    if (f.t >= 1) { ln.fl.splice(i, 1); starPopT = T; continue; }   // долетела — счётчик подпрыгнул
    var e = f.t * f.t * (3 - 2 * f.t), tx = W - (92 + 36 * String(stars).length) * S, ty = 80 * S + HUDTOP();
    g.save(); g.translate(f.x + (tx - f.x) * e, f.y + (ty - f.y) * e - Math.sin(Math.PI * f.t) * 60 * r); g.rotate(Math.sin(f.t * 9) * 0.25);
    spr('star', 0, 40 * r, (96 * r + (68 * S - 96 * r) * e) * (0.7 + 0.3 * Math.min(1, f.t * 6))); g.restore();
  }
  texts.forEach(function (t) {
    if (!t.roof) return;
    if (t.up < 0) { t.life = t.max; t.up = roofFree(); if (t.up < 0) return; }
    g.save(); g.globalAlpha = clamp(t.life / t.max * 2.5, 0, 1);
    outText(t.t, clamp(p.x, 90 * r, W - 90 * r), Math.max(p.y - 34 * r - t.up * 70 * r - (1 - t.life / t.max) * 8 * r, 44 * r), 52 * r * textK(t), t.c, '#2b2140');
    g.restore();
  });
}

/* Слова диктора зависят от настоящего звука (договорил или нет), а дорога — от зерна: случайность для речи берём свою, иначе
   одна и та же поездка каждый раз складывалась бы по-разному. */
function laneSpeak(fn) { var r = RNG; RNG = Math.random; try { return fn(); } finally { RNG = r; } }

var Lane = {
  start: function () {
    A.init(); car = CARS[sel]; tune(); clearPaint();
    ln.x = ln.lane = ln.lean = 0; ln.y = 0; ln.vy = 0; ln.spd = LN.spd0; ln.gas = 0; ln.brake = 0; ln.boost = 0; ln.kick = 0; ln.recShown = 0; ln.dash = 0; ln.run = 0; ln.wz = 0; ln.slope = 0;
    ln.vx = 0; ln.roll = ln.rollV = ln.pitch = ln.pitchV = ln.sy = ln.syV = ln.accF = ln.dsl = 0; ln.vPrev = ln.spd;
    ln.objs = []; ln.spawnZ = 0.5; ln.decorZ = 0.3; ln.skyZ = 1.5;
    ln.t = 0; ln.hitT = 0; ln.jumps = 0; ln.autoT = 0; ln.hits = 0; ln.overs = 0; ln.takes = 0; ln.fl = [];
    ln.hazT = 0; ln.hazDue = LN.hazFrom; ln.hardT = 0; ln.hurt = 0; ln.hands = 99; ln.hush = 0; ln.talkN = 0; ln.told = { 'Объезжай препятствия!': 20 }; ln.school = null; ln.hop = 0; ln.placeT = LN.placeFirst;
    parts.length = 0; texts.length = 0; objs.length = 0;
    stars = 0; totSeen = 0; row = 0; celebrate = 0; shake = 0; flash = 0; themeIx = 0; themeFrom = 0; themeK = 1;
    learned = {}; metEl = {}; resetRhythm(); seedKnown();     // уроки слов — общие с бесконечным режимом
    ln.side = 1;                                              // встреча: три звезды прямо по курсу, первая — на третьей секунде
    for (var i = 0; i < 3; i++) Lane.push(LANE_KINDS[0], 0, 0.75 + i * 0.15);
    ln.best = 0; try { ln.best = +(localStorage.getItem('babygame.best') || 0) || 0; } catch (e) {}
    state = 'lane'; setPad();
    Lane3D.init();                                           // three.js — лениво и только под флагом L3.on
    track('start', { game: 'lane' });
    A.rev(); A.fanfare(1);
    setTimeout(function () { A.say(['Поехали!', 'Объезжай препятствия!']); }, 300);   // сначала зажигание
    EV('lane', 'start');
  },
  steer: function () { return AUTO ? ln.autoT : ln.lane; },
  /* Одно нажатие — один ряд, и ряд держится до следующего: ребёнок тычет, а не держит. Удержание дальше не ведёт: палец, забытый на
     кнопке, не должен уводить машинку к краю, а рядов всего три — от края до края два нажатия. Дальше края — толчок о бордюр. */
  turn: function (d) {
    var t = clamp(ln.lane + d, -1, 1);
    ln.hands = 0;
    if (t === ln.lane) ln.vx += d * 2; else ln.lane = t;
  },
  action: function () {                     // пробел / большая кнопка: прыжок (как и во всей остальной игре)
    ln.hands = 0;
    if (ln.y > 0) return;
    if (ln.school && !ln.school.done) ln.hop = 1;
    ln.vy = LN.jumpV * S * (car.jump || 1); ln.jumps++;
    A.jump(); EV('lane', 'jump');
  },
  update: function (dt) {
    ln.t += dt;
    /* Телефон-руль — так же: наклонил — ряд, выровнял и наклонил снова — ещё ряд. */
    var tl = Pult.on && Pult.fresh() ? Pult.steer : 0, lean = tl < -0.45 ? -1 : tl > 0.45 ? 1 : Math.abs(tl) < 0.2 ? 0 : ln.lean;
    if (lean !== ln.lean) { ln.lean = lean; if (lean) Lane.turn(lean); }
    var target = clamp(Lane.steer(), -1, 1);
    ln.hands = K.left || K.right || lean ? 0 : ln.hands + dt;
    /* Руль — пружина с гашением, а не плавный подвод: машинка набирает боковую скорость,
       сцепление гасит её у ряда, и она встаёт в ряд с лёгкой раскачкой, без проскока.
       На скорости руль чуть мягче — как у настоящей машины. */
    var vRel = clamp((ln.spd - LN.spd0) / Math.max(0.01, LN.spdMax - LN.spd0), 0, 1);
    var stw = LN.steerW * (1 - LN.steerHi * vRel);
    var ax = stw * stw * (target - ln.x) - 2 * LN.steerZ * stw * ln.vx;
    ln.vx += ax * dt; ln.x += ln.vx * dt;
    if (ln.x > 1.05 || ln.x < -1.05) {                    // бордюр: упёрлись — кузов подбросило
      ln.x = clamp(ln.x, -1.05, 1.05); ln.vx = 0; ln.syV += LN.curbK * S;
    }
    /* Крен: в повороте кузов валится наружу (вправо руль — верх кузова влево). */
    var rollT = clamp(-ax / 100 * LN.rollK, -0.12, 0.12);
    ln.rollV += (LN.rollW * LN.rollW * (rollT - ln.roll) - 2 * LN.suspZ * LN.rollW * ln.rollV) * dt;
    ln.roll += ln.rollV * dt;
    if (ln.hitT > 0) ln.hitT -= dt;
    var wasUp = ln.y > 0;
    if (ln.y > 0 || ln.vy > 0) {
      ln.y += ln.vy * dt; ln.vy -= LN.grav * S * dt;
      if (ln.y <= 0) {
        if (wasUp) { ln.syV += Math.max(ln.vy, -1800 * S) * LN.landK; ln.pitchV -= LN.landPitch; }   // посадка: кузов приседает и кивает
        ln.y = 0; ln.vy = 0;
        if (wasUp) {                                        // приземление: звук и пыль из-под колёс
          A.land();
          var nn = Lane.pos(0, ln.x), cxl = nn.x;
          for (var d0 = 0; d0 < 7; d0++)
            P({ x: cxl + rnd(-60, 60) * S, y: GY - nn.y, vx: rnd(-70, 70) * S, vy: rnd(20, 90) * S,
                r: rnd(5, 11) * S, c: pick(['#e8e0cd', '#d4c9ae']), kind: 'puff', life: rnd(0.3, 0.55), ay: 60 * S });
        }
      }
    }
    /* Газ: удержание кнопки на пульте или стрелка вверх. Скорость идёт К ЦЕЛИ, а не растёт
       линейно — раньше прирост был 0,85 % в секунду и его просто не было видно. */
    ln.gas = (K.gas || (Pult.on && Pult.gas) ? 1 : 0);
    ln.brake = Math.max(0, ln.brake - dt / 0.9);
    if (ln.boost > 0) ln.boost -= dt;                     // турбо от канистры
    if (ln.kick > 0) ln.kick = Math.max(0, ln.kick - dt * 3.5);   // отдача кузова после удара
    var base = LN.spd0 + Math.min(LN.wzCap, ln.wz * LN.wzGain);
    var goal = base * (1 + ln.gas * LN.gasK + (ln.boost > 0 ? 0.5 : 0)) * (1 - ln.slope * 0.18);   // в гору чуть медленнее, под гору чуть быстрее
    ln.spd += (Math.min(LN.spdMax, goal) - ln.spd) * Math.min(1, dt * LN.spdK);
    var b = ln.brake * ln.brake * (3 - 2 * ln.brake);       // плавное торможение вместо ступеньки ×0,45
    var v = ln.spd * (1 - 0.55 * b);
    ln.dash = (ln.dash + dt * v * 16) % 16;
    ln.wz += dt * v;
    /* Горизонт поворачивается вместе с дорогой. Раньше он ехал вбок с путём: машинка
       катится от нас прямо, а холмы и облака неслись влево, как в виде сбоку. */
    ln.run = (curveAt(ln.wz + 0.01) - curveAt(ln.wz - 0.01)) / 0.02 * 3;
    var slopeWas = ln.slope;
    ln.slope = (hillAt(ln.wz + 0.06) - hillAt(ln.wz)) / (0.06 * LN.hillAmp * S);   // + в гору, − под гору
    /* Клевок: разгон задирает нос, торможение (и удар) — опускает. Ускорение сглажено. */
    ln.accF += ((v - ln.vPrev) / dt - ln.accF) * Math.min(1, dt * 8); ln.vPrev = v;
    var pitchT = ln.y > 0 ? 0 : clamp(ln.accF * LN.pitchK, -0.08, 0.08);
    ln.pitchV += (LN.pitchW * LN.pitchW * (pitchT - ln.pitch) - 2 * LN.suspZ * LN.pitchW * ln.pitchV) * dt;
    ln.pitch += ln.pitchV * dt;
    /* Подвеска: в ложбине кузов прижимает, на гребне он легчает. */
    ln.dsl += ((ln.slope - slopeWas) / dt - ln.dsl) * Math.min(1, dt * 4);
    var syT = ln.y > 0 ? 0 : clamp(-LN.hillK * ln.dsl * S, -8 * S, 8 * S);
    ln.syV += (LN.suspW * LN.suspW * (syT - ln.sy) - 2 * LN.suspZ * LN.suspW * ln.syV) * dt;
    ln.sy = clamp(ln.sy + ln.syV * dt, -18 * S, 14 * S);   // упоры хода подвески
    A.engine(clamp((ln.spd - LN.spd0) / (LN.spdMax - LN.spd0), 0, 1) * (1 - 0.5 * b), 1, true);
    if (ln.gas && ln.y === 0 && Math.floor(ln.t * 22) !== Math.floor((ln.t - dt) * 22)) {
      var nz = Lane.pos(0, ln.x), cxg = nz.x;
      P({ x: cxg + rnd(-50, 50) * S, y: GY - nz.y, vx: rnd(-40, 40) * S, vy: rnd(10, 50) * S,
          r: rnd(4, 9) * S, c: pick(['#e8e0cd', '#d4c9ae']), kind: 'puff', life: rnd(0.25, 0.5), ay: 40 * S });
    }
    Lane.rhythm(dt);
    Lane.spawn(dt, v);
    var near = laneProj(0);
    for (var i = ln.objs.length - 1; i >= 0; i--) {
      var o = ln.objs[i];
      o.z -= dt * v * (o.fly ? 0.3 : o.slow ? 1 - o.slow : 1);   // попутная едет в ту же сторону — сближение медленнее; сбитый предмет бампер уносит с собой
      if (o.lesson && o.z < 0.62 && o.z > 0.18) {            // предмет заказанного слова доехал до кадра
        o.lesson = false; Lane.learn(o.lessonKey, o); return;
      }
      if (!o.done && !o.decor && !o.sky && o.z < LN.hitHi && (o.pend || o.z > LN.hitLo)) {   // прыжок судим в верхней точке, даже если предмет уже проехал зону: запас был в один кадр
        var hpx = laneH(o, near.k);
        var ow = (o.slow ? hpx * 1.9 : sprW(o.t, hpx)) * 0.5;   // у попутной машины спрайта нет — ширину знает только отрисовка
        var dx = Math.abs(o.lane - ln.x) * near.half * LN.laneK;
        var reach = (LN.carW * S * 0.42 + ow) * (o.good ? LN.greedy : LN.forgive);
        /* Раньше исход решался в ОДИН кадр: прыжок на пять сотых позже уже считался ударом.
           Пока машинка поднимается, решение откладывается и берётся максимум высоты за окно. */
        if (o.pend) {
          o.peak = Math.max(o.peak || 0, ln.y);
          if (ln.vy <= 0) { o.pend = 0; Lane.touch(o, near, o.peak); }
        } else if (dx < reach) {
          if (o.jump && !o.good && ln.vy > 0) { o.pend = 1; o.peak = ln.y; }
          else Lane.touch(o, near);
        }
      }
      if (!o.done && !o.pend && o.z <= LN.hitLo) {
        o.done = 'passed';
        if (!o.decor && !o.sky && !o.good) {                 // объехал — тоже молодец
          /* Раньше звезда за объезд падала молча и без картинки: ребёнок не понимал,
             за что. Теперь награда привязана к месту объезда, а близкий — заметнее. */
          var d0 = Math.abs(o.lane - ln.x), pp = Lane.pos(0, o.lane);
          stars++; row++; Lane.note(); ln.dodge = (ln.dodge || 0) + 1;
          if (d0 < 0.75) {
            A.coin(Math.min(row, 6) + 2); A.whoosh();
            roofText('ВЖУХ!', '#7bd66b');
            burst(pp.x, GY - (pp.y - 30 * S), 8, ['#fff', '#cfe9f7'], 200 * S, 'dot');
          } else {
            A.coin(Math.min(row, 6));
            roofText('+1', '#ffd93d');
          }
        }
      }
      if (o.fly) {                                       // разлёт сбитого предмета
        o.fx = (o.fx || 0) + o.fvx * dt; o.fy = (o.fy || 0) + o.fvy * dt;
        o.fvy -= 900 * S * dt; o.frotA = (o.frotA || 0) + o.frot * dt;
      }
      var q = laneZoneTo(o.z, lpC);
      if (q.y - laneH(o, q.k) > H + 40 * S || o.z < -1.2) ln.objs.splice(i, 1);
    }
  },
  /* Ритм уроков — тот же, что в бесконечном режиме: слово раз в 15–30 с, общий прогресс. */
  rhythm: function (dt) {
    wordT += dt;
    ln.hush = A.talking() ? 0 : ln.hush + dt;
    if (learned.el_jump0 && !ln.school) Lane.schoolCone();
    var q = ln.school;                      // нажал после слов хоть немного рано — над учебным конусом машинка подскочит ещё раз
    if (q && !q.done && ln.hop && ln.y <= 0 && q.z > 0 && q.z < ln.spd * 0.16 && Math.abs(q.lane - ln.x) < 0.6) Lane.action();
    if (wantEl) {
      wantT += dt;
      if (wantT > 5 && !wordArmed) Lane.force(wantEl);
      if (wantT > 12) { wantEl = null; wantT = 0; }
    }
    if (wordArmed && !armedObj()) wordArmed = false;
    if (wantEl || wordArmed) return;
    var nk = nextLessonKey(), due = nk && wordT >= wordDue - TUNE.wordLead;
    if (ln.hush >= LN.talkT || (due && ln.hush > 3.5)) Lane.talk();   // перед уроком — тоже: заказанный предмет едет до 7 с
    if (!due || A.talking()) return;                       // урок не обрывает диктора
    if (nk === 'jump0') {                                  // предмета не нужно; что стоит прямо перед носом — сначала проедем
      if (wordT < wordDue + 3 && ln.objs.some(function (o) { return !o.good && !o.done && o.lane === Lane.course() && o.z > 0; })) return;
      metEl.jump0 = 1; Lane.learn('el_jump0', null); return;
    }
    orderWord(nk);
  },
  learn: function (key, o) { ln.hush = 0; ln.told[LESSONS[key].ask] = ln.t + 50; toLesson(key, o); },   // сразу после урока то же слово ещё раз не называем
  /* Тишина — диктор называет знакомый предмет впереди, хвалит или подсказывает, по очереди. Новых слов вперёд урока не говорит,
     одну и ту же реплику — не чаще раза в 16 с, название — раза в 50 с. */
  talk: function () {
    function tell(text, rest) {
      if (ln.told[text] > ln.t || !A.have(text)) return false;
      ln.told[text] = ln.t + rest; A.say(text); return true;
    }
    function ahead(fn) { return ln.objs.some(function (o) { return !o.done && o.z > 0.45 && o.z < 0.98 && fn(o); }); }
    var ways = [
      function () { return ahead(function (o) { var L = LESSONS['el_' + o.t]; return L && metEl[o.t] && tell(L.ask, 50); }); },
      function () { return row > 1 && T - praiseT > 10 && cheerNow(); },
      function () { return ahead(function (o) { return o.jump && !o.pop && !(o.soft && metEl.cone); }) && tell('Объезжай препятствия!', 16); },
      function () { return ahead(function (o) { return o.t === 'star'; }) && starTime() && tell('Собирай звёздочки!', 16); }
    ];
    for (var i = 0; i < 4; i++) if (ways[(ln.talkN + i) % 4]()) { ln.talkN += i + 1; ln.hush = 0; return; }
  },
  /* Сразу после урока ПРЫЖОК есть через что прыгать. Конус рождается дальше видимого края; то, чего ещё не видно, уступает ему место. */
  schoolCone: function () {
    var c = Lane.course(), z;
    ln.boost = 0; ln.spd = Math.min(ln.spd, LN.spd0 + LN.wzCap / 2); z = 0;   // остаток турбо не должен менять время до него
    for (var i = 0; i < LN.schoolT * 20; i++) z += ln.spd * (1 - (hillAt(ln.wz + z + 0.06) - hillAt(ln.wz + z)) / (0.06 * LN.hillAmp * S) * 0.18) / 20;   // путь с учётом горок впереди
    ln.objs = ln.objs.filter(function (o) { return o.decor || o.sky || o.z < 0.95 || (o.good && Math.abs(o.z - z) > 0.13); });
    while (ln.objs.some(function (o) { return o.lane === c && !o.good && Math.abs(o.z - z) < 0.3; })) z += 0.04;
    ln.school = Lane.push(laneKind('cone'), c, z); ln.hop = 0;
    ln.spawnZ = Math.max(ln.spawnZ, z - 0.65);               // звёзды — сразу за местом посадки
    EV('school', 'cone');
  },
  force: function (k) {                     // заказ завис — ставим предмет сами
    var kind = laneKind(k);
    if (!kind || !LANE_SHOW[k]) { wantEl = null; return; }   // место сменилось, и предмета здесь не бывает
    var l = Lane.freeLane(kind, Lane.onRoad(kind));
    if (l != null) Lane.push(kind, l, 1);                   // занято всё — попробуем в следующем кадре
  },
  /* Чем занят ряд у места рождения предметов. Попутная едет, и всё, что родилось за ней, её догоняет —
     поэтому её ряд занят дольше. good — считать ли звёзды и канистры. */
  busy: function (l, good) {
    return ln.objs.some(function (o) {
      return o.lane === l && !o.decor && !o.sky && (good || !o.good) && o.z > (o.slow ? 0.4 : 0.55);
    });
  },
  /* Курс ребёнка — ряд, который он выбрал. Молчун едет по средней. */
  course: function () { return Lane.steer(); },
  /* Пора ли ставить по курсу то, что бьёт: тому, кто не нажимает, — раз в минуту, ударившемуся — реже. */
  hardOk: function () { return metEl.jump0 && ln.hardT >= (ln.hands > LN.handsT ? LN.hardIdle : ln.hurt ? LN.hardHurt : LN.hardOn); },
  onRoad: function (kind) { return kind.jump && !kind.pop && (kind.soft || kind.t !== 'hedgehog' && Lane.hardOk()); },   // предмет слова — прямо по курсу; ёжик «гуляет у дороги»
  freeLane: function (kind, on) {
    if (LANE_DECOR.indexOf(kind) >= 0 || (kind && PROP_H[kind.t] && !kind.good && !kind.jump))
      return (RNG() < 0.5 ? -1 : 1) * rnd(1.55, 3.1);   // обочина уходит вглубь, а не стоит в одну линию
    if (LANE_SKY.indexOf(kind) >= 0)   return rnd(-1.2, 1.2);
    /* Нажал — и уже в другом ряду, поэтому до урока ПРЫЖОК и сразу после удара того, что бьёт, нет ни в одном. */
    if ((kind.slow || kind.jump && !kind.pop && !kind.soft) && (!metEl.jump0 || ln.hurt && ln.hardT < LN.hardOn)) return;
    var free = [];                                          // попутная — только в боковых и не по курсу: её не перепрыгнуть
    var c = Lane.course(), no = kind.jump && !kind.pop && (!metEl.jump0 || !kind.soft && !Lane.hardOk());   // до урока ПРЫЖОК по курсу — только звёзды
    for (var i = -1; i <= 1; i++) if (!(kind.slow && (!i || i === c)) && !Lane.busy(i, 1) && !(on && i !== c) && !(no && i === c)) free.push(i);
    return free[Math.floor(RNG() * free.length)];           // всё занято — undefined
  },
  push: function (kind, lane, z) {
    var o = { t: kind.t, lane: lane, z: z, good: !!kind.good, jump: !!kind.jump, h: kind.h,
              pop: !!kind.pop, soft: !!kind.soft, air: kind.air || 0,   // шарик: висит на высоте прыжка и лопается
              slow: kind.slow || 0, col: kind.slow ? pick(TRAFFIC) : null,   // попутная машина едет, а не стоит
              decor: LANE_DECOR.indexOf(kind) >= 0 || !!kind.decor, sky: LANE_SKY.indexOf(kind) >= 0,
              ph: rnd(0, TAU), done: false };
    ln.objs.push(o);
    if (o.t === 'star' && lane === Lane.course()) ln.midT = 0;
    if (o.jump && !o.pop && lane === Lane.course()) {        // встало по курсу — отсчёт до следующего заново
      ln.hazT = 0; ln.hazDue = rnd(LN.hazMin, LN.hazMax);
      if (!o.soft) ln.hardT = 0;
    }
    markFirst(o, o.t);
    return o;
  },
  /* Дорожка: две звезды прямо по курсу, третья зовёт в соседнюю полосу. Кто не рулит — собирает две, кто рулит — три.
     Из средней стороны чередуются; нужная занята — другая, заняты обе — третья тоже прямо. Из боковой зовём в среднюю. */
  trail: function () {
    var c = Lane.course(), s = c ? (Lane.busy(0) ? c : 0) : !Lane.busy(-ln.side) ? -ln.side : !Lane.busy(ln.side) ? ln.side : 0;
    Lane.push(LANE_KINDS[0], c, 1); Lane.push(LANE_KINDS[0], c, 1.15); Lane.push(LANE_KINDS[0], s, 1.45);
    if (s && !c) ln.side = s;
    ln.spawnZ += LN.trailGap;
  },
  spawn: function (dt, v) {
    ln.midT += dt; ln.hazT += dt; ln.hardT += dt;
    ln.spawnZ -= dt * v; ln.decorZ -= dt * v; ln.skyZ -= dt * v;
    if (ln.spawnZ <= 0) {
      ln.spawnZ = rnd(LN.gapMin, LN.gapMax);
      var kind = null, on = false;
      if (wantEl && LANE_SHOW[wantEl] && !wordArmed) kind = laneKind(wantEl);
      if (kind) on = Lane.onRoad(kind);
      if (!kind || kind.decor || LANE_DECOR.indexOf(kind) >= 0 || LANE_SKY.indexOf(kind) >= 0) {
        var w = RNG();
        kind = w < LN.pStar ? LANE_KINDS[0] : w < LN.pFuel ? LANE_KINDS[1] : pick(LANE_KINDS.slice(2));
        on = metEl.jump0 && ln.hazT >= ln.hazDue && ln.midT < LN.hazStar;  // пора поставить то, что объезжают или перепрыгивают, — прямо по курсу
        if (on) kind = Lane.hardOk() ? pick(LANE_KINDS.filter(function (k) { return k.jump && !k.pop && !k.soft; })) : laneKind('cone');
        else if (ln.midT >= LN.trailT) kind = null;         // дорожка
      }
      if (ln.midT >= LN.hazStar) { kind = null; on = false; }   // давно без звезды — дорожка важнее даже предмета заказанного слова
      var l1 = kind ? Lane.freeLane(kind, on) : Lane.busy(Lane.course(), 1) ? null : 0;
      if (l1 == null) ln.spawnZ = 0.1;                      // негде поставить — чуть позже
      else if (!kind) Lane.trail();
      else { Lane.push(kind, l1, 1); if (on) ln.spawnZ = LN.gapMin; }
      /* Когда ребёнок освоился, изредка ставим второе препятствие в другой ряд:
         иначе полосу выбирать не приходится — препятствие всегда одно на всю ширину.
         freeLane отдаёт незанятый ряд, так что проезд остаётся всегда (попутную мы догоняем — при ней второго не ставим). */
      if (stars > LN.pairFrom && l1 != null && kind && !kind.good && RNG() < 0.35 && !ln.objs.some(function (o) { return o.slow; })) {
        var k2 = pick(LANE_KINDS.slice(2)), free2 = Lane.freeLane(k2);
        if (free2 != null) Lane.push(k2, free2, 1.02);
      }
    }
    if (ln.decorZ <= 0 && themeK >= 1) {                      // пока место меняется, новых предметов обочины не ставим: они были бы чужими
      ln.decorZ = rnd(LN.decorGap[0], LN.decorGap[1]);
      var dk = (wantEl && LANE_SHOW[wantEl] && !wordArmed && laneKind(wantEl) && LANE_DECOR.indexOf(laneKind(wantEl)) >= 0)
             ? laneKind(wantEl) : pick(laneDecorPool());
      Lane.push(dk, Lane.freeLane(dk), 1);
    }
    if (ln.skyZ <= 0) {
      ln.skyZ = rnd(LN.skyGap[0], LN.skyGap[1]);
      var sk = (wantEl && LANE_SHOW[wantEl] && !wordArmed && laneKind(wantEl) && LANE_SKY.indexOf(laneKind(wantEl)) >= 0)
             ? laneKind(wantEl) : pick(LANE_SKY.filter(function (k) { return laneHas(k.t); }));
      Lane.push(sk, Lane.freeLane(sk), 1);
    }
  },
  touch: function (o, near, peak) {
    var p = laneViewTo(o.z, {}), px = p.cx + o.lane * p.half * LN.laneK, py = p.y;
    /* В 3D надписи и искры ставим по 3D-камере: 2D-проекция там с картинкой не совпадает. */
    if (typeof Lane3D !== 'undefined' && Lane3D.on()) {
      var q3 = o.pop ? Lane3D.projObj(o, 0, lp3) : Lane3D.project(o.z, o.lane, 0, lp3);
      if (q3) { px = q3.x; py = q3.y + (o.pop ? o.air * S : 0); }
    }
    var high = Math.max(ln.y, peak || 0);
    if (o.pop) {                                            // шарик: допрыгнул — лопнул, не допрыгнул — пролетел мимо
      if (high > o.air * S * 0.55) {
        o.done = 'over'; stars++; row++; Lane.note(); A.pop(); A.coin(row + 2);
        roofText('ХЛОП!', '#ffd93d');
        burst(px, GY - (py - o.air * S), 10, ['#ff6b6b', '#ffd93d', '#fff'], 260 * S, 'conf'); EV('lane', 'pop');
        ln.overs++;
      } else o.done = 'passed';
      return;
    }
    if (o.good) {
      o.done = 'take';
      if (o.t === 'star') {
        stars++; row++; Lane.note(); A.coin(row);
        roofText('+1', '#ffd93d'); roofPop(['#ffd93d', '#fff', '#ffb52e'], 1);
        burst(px, GY - (py - 30 * S), 7, ['#ffd93d', '#fff'], 260 * S, 'spark', [0.3, 0.6]); EV('lane', 'star'); ln.takes++;
        if (stars % LN.praiseEvery === 0) { roofText('УРА!', '#ffd93d', 1.4); A.fanfare(stars); laneSpeak(praiseSay); track('lane_praise', { stars: stars }); }
        /* Раньше «руль» был заперт в одной деревне на всю сессию. Без вспышки:
           смена места — по времени езды (как в поездке сбоку, первая на 40-й секунде), открывает её звезда; конфетти и реплика, полноэкранный белый для 2–4 лет запрещён. */
        if (ln.t >= ln.placeT && !wantEl && !wordArmed) {
          ln.placeT = ln.t + LN.placeEvery;
          setTheme(themeIx + 1); A.cheer(); if (!A.talking()) A.say('Молодец! Поехали!');
          roofText('НОВОЕ МЕСТО!', '#ffd93d');
          burst(W / 2, GY - H * 0.5, 26, ['#ff4d6d', '#ffd93d', '#4fc3f7', '#7bd66b'], 320 * S, 'conf');
        }
      } else {
        /* Канистра ничего не давала — ни звезды, ни скорости. Теперь это турбо:
           два с лишним секунды заметно быстрее, и это видно, а не написано. */
        stars++; row++; Lane.note(); A.fuelUp(); ln.boost = 2.2;
        roofText('ТУРБО!', '#7bd66b'); roofPop(['#7bd66b', '#ffd93d', '#fff']);
        burst(px, GY - (py - 30 * S), 12, ['#7bd66b', '#ffd93d', '#fff'], 260 * S, 'spark'); EV('lane', 'fuel');
      }
      return;
    }
    if (o.jump && high > laneH(o, near.k) * LN.overK) {     // перепрыгнул — награда, а не удар
      o.done = 'over'; stars++; row++; Lane.note(); A.coin(row + 2);
      roofText('ОП!', '#ffd93d'); if (!o.soft) ln.hurt = 0;
      laneSpeak(o === ln.school ? function () { praiseT = -99; praiseSay(); } : praiseJump);   // пул похвал уже озвучен, сам держит паузу 12 с
      roofPop(['#ffd93d', '#fff']); burst(px, GY - (py - 40 * S), 8, ['#ffd93d', '#fff'], 240 * S, 'spark'); EV('lane', 'over ' + o.t); ln.overs++;
      return;
    }
    /* Диктор обещает «Их можно сбивать!» — обещание держим, как в поездке сбоку: конус весело отлетел, ни «ой», ни торможения.
       Звезды за это нет: она — за прыжок. */
    o.done = o.soft ? 'knock' : 'hit';
    if (o.soft) { A.clatter(); A.coin(2); roofPop(['#fff', '#ffd93d', '#ffb703']); }
    else {
      /* Тряска всего кадра для 2–4 лет запрещена — отдачу отыгрывает сама машинка. */
      ln.hitT = 0.9; ln.brake = 1; ln.kick = 1; ln.hurt = 1; row = 0; ln.hits++; A.clunk();
      texts.forEach(function (t) { if (t.roof) t.life = 0; }); roofText('ОЙ!', '#ff6b6b');
      track('lane_hit', { t: o.t });
    }
    /* Раньше конус после удара оставался стоять — будто въехали в стену. Разлёт
       живёт в экранных пикселях объекта и на расчёты глубины не влияет. */
    /* Конус и мелочь отлетают выше крыши и дальше борта — иначе за машинкой удара не видно; попутная только отскакивает. */
    var fk = o.slow ? 0.55 : 1;
    o.fly = 1; o.fvx = (o.lane - ln.x >= 0 ? 1 : -1) * rnd(400, 500) * fk * S;
    o.fvy = rnd(600, 680) * fk * S; o.frot = (o.fvx > 0 ? 1 : -1) * rnd(3, 9);   // крутится туда, куда летит
    burst(px + (o.fvx > 0 ? 1 : -1) * LN.carW * S * 0.5, GY - (py - 60 * S), 12, ['#ffffff', '#c9c9c9', '#ffd93d'], 260 * S, 'dot'); EV('lane', o.done + ' ' + o.t);
  },
  note: function () {                        // рекорд общий с бесконечным режимом, но всплывашка — экранная
    if (stars <= ln.best) return;
    var first = ln.best > 0;
    ln.best = stars;
    try { localStorage.setItem('babygame.best', String(stars)); } catch (e) {}
    /* Раньше это кричалось на КАЖДУЮ звезду после побития рекорда — к десятой
       звезде слово «рекорд» переставало что-либо значить. */
    if (first && !ln.recShown) {
      ln.recShown = 1; A.fanfare(2);
      roofText('РЕКОРД!', '#ffd93d');
      burst(W / 2, GY - H * 0.45, 22, ['#ffd93d', '#fff'], 300 * S, 'spark');
    }
  },
  pos: function (z, lane) {
    var q = laneViewTo(z, {}); q.x = q.cx + lane * q.half * LN.laneK;
    if (typeof Lane3D !== 'undefined' && Lane3D.on()) { var q3 = Lane3D.project(z, lane, 0, lp3); if (q3) { q.x = q3.x; q.y = q3.y; } }   // 3D: точка по 3D-камере
    return q;
  },
  /* Сцена без HUD: нужна и самому режиму, и уроку, начатому из него. */
  scene: function () {
    /* 3D готов — мир рисует WebGL-холст под этим; здесь только прозрачная очистка и частицы. */
    if (typeof Lane3D !== 'undefined' && Lane3D.on()) {
      Lane3D.render();
      if (Lane3D.on()) {                                     // мог отказать прямо в этом кадре — тогда ниже 2D
        g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.restore();
        drawParts(false);
        return;
      }
    }
    bgX = ln.run;
    drawSky(); drawClouds();
    /* Дальний план — тот же, что в поездке, опущен к горизонту «руля» и прижат: неба на телефоне мало. */
    var v0 = laneViewTo(0, {}), hy = v0.hy, fk = hy / grassTop() * (H < 500 ? 0.75 : 1);
    g.save(); g.translate(0, hy - grassTop() * fk); g.scale(1, fk); drawFar(); g.restore();
    bgX = null;
    laneGround(hy);
    /* Скоростные штрихи от точки схода — единственная безопасная для дошкольника подсказка
       скорости: она не двигает кадр, в отличие от тряски и наплыва камеры. */
    var r0 = clamp((ln.spd - LN.spd0) / (LN.spdMax - LN.spd0), 0, 1);
    if (r0 > 0.35) {
      g.save(); g.globalAlpha = (r0 - 0.35) * 0.5; g.strokeStyle = '#ffffff'; g.lineWidth = 2.5 * S;
      for (var q3 = 0; q3 < 8; q3++) {
        var ph3 = ((ln.t * (0.9 + r0) + q3 * 0.125) % 1), zz = 0.6 * (1 - ph3) - 0.05;
        var pa = laneViewTo(zz + 0.02, lpA), pb2 = laneViewTo(zz, lpB);
        var lx = (q3 % 2 ? 1 : -1) * (1.3 + (q3 % 3) * 0.3);
        g.beginPath(); g.moveTo(pa.cx + lx * pa.half, pa.y - 30 * S * pa.k); g.lineTo(pb2.cx + lx * pb2.half, pb2.y - 30 * S * pb2.k); g.stroke();
      }
      g.restore();
    }
    drawParts(false);
  },
  draw: function (dt) {
    Lane.scene();
    drawRoof(Math.min(dt || 0, 0.05));
    texts.forEach(function (t) {
      if (t.roof) return;
      g.save(); g.globalAlpha = clamp((t.life || 0) / (t.max || 1.1), 0, 1);
      /* Общий обновлятор двигает тексты в МИРОВЫХ координатах (вверх = плюс), а здесь
         координаты экранные, и «+1» уползало вниз. Вычитаем накопленное и добавляем подъём. */
      outText(t.t, t.x, t.y - ((t.max || 1.1) - t.life) * 120 * S, 34 * S * textK(t), t.c || t.col || '#fff', '#2b2140');
      g.restore();
    });
    drawStarCount();
    if (ln.best > 0) drawBest(ln.best, HUDTOP());
  },
  auto: function () {                        // автоигра: полоса без препятствий, лучше со звездой
    var bestLane = 0, bestScore = -9;
    for (var l = -1; l <= 1; l++) {
      var danger = 1.2, bonus = 0;
      for (var i = 0; i < ln.objs.length; i++) {
        var o = ln.objs[i];
        if (o.done || o.decor || o.sky || o.lane !== l || o.z < -0.05) continue;
        if (o.good) bonus += 0.25; else if (o.z < danger) danger = o.z;
      }
      var score = danger + bonus - Math.abs(l - ln.x) * 0.05;
      if (score > bestScore) { bestScore = score; bestLane = l; }
    }
    ln.autoT = bestLane;
    if (!AUTO) return;
    for (var q = 0; q < ln.objs.length; q++) {              // прыжок через то, что прыгается
      var oo = ln.objs[q];
      if (!oo.done && oo.jump && Math.abs(oo.lane - ln.x) < 0.5 && oo.z < 0.22 && oo.z > 0.10) { Lane.action(); break; }
    }
  },
  dbg: function () {
    var o = ln.objs[0] || {};
    return { x: +ln.x.toFixed(2), y: Math.round(ln.y), objs: ln.objs.length, spd: +ln.spd.toFixed(3),
             boost: +Math.max(0, ln.boost).toFixed(2),   // турбо от канистры искажает замер скорости в тесте
             hit: ln.hitT > 0, want: wantEl, armed: wordArmed, jumps: ln.jumps,
             hits: ln.hits, overs: ln.overs, takes: ln.takes, best: ln.best,
             maxZ: ln.objs.length ? +Math.min.apply(null, ln.objs.map(function (o) { return o.z; })).toFixed(2) : null,
             first: o.t ? { t: o.t, lane: o.lane, z: +o.z.toFixed(2) } : null };
  }
};

