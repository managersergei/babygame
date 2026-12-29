/* ═══════════════ 17f. РУЛЬ — дорога от третьего лица ═══════════════
   Машинка едет «от нас», ребёнок рулит влево-вправо (стрелки, кнопки внизу или
   телефон-руль) и объезжает то, что едет навстречу. Проигрыша нет: удар — «ой»,
   звёздочка — «ура». Вид машинки сзади пока рисуем сами: настоящие спрайты
   «сзади» — после согласования с владельцем (ПРАВИЛА-КОНТЕНТА).                */
/* Настройки режима в одном месте: скорость, зазоры, зона удара, прыжок.
   Раньше эти числа были рассыпаны по коду тремя разными системами координат. */
var LN = {
  laneK: 0.74,                              // насколько ряды расходятся к краям: при 0,6 четверть асфальта не работала
  spd0: 0.30, spdMax: 0.70, spdK: 0.9,       // глубина в секунду: старт, потолок (турбо от канистры), скорость выхода на цель
  gasK: 0.45, wzGain: 0.0016, wzCap: 0.12,   // прибавка от газа и медленный рост базы от пройденного пути
  gapMin: 0.62, gapMax: 1.00,                // зазор между объектами ПО ГЛУБИНЕ, а не по времени
  pStar: 0.55, pFuel: 0.66,                  // доли выпадения: звезда, бензин, дальше препятствие
  trailT: 4.0, trailGap: 0.45,               // дорожка звёзд: столько секунд без звезды в средней полосе; прибавка к зазору после неё
  praiseEvery: 20, pairFrom: 80,             // звёзд до фанфары, до второго препятствия в ряд
  placeFirst: 40, placeEvery: 58,            // секунд езды до первого нового места и между следующими; место открывает звезда
  hazFrom: 17, hazMin: 6, hazMax: 8, hazStar: 5.2,   // препятствие по курсу: с какой секунды, как часто; дольше hazStar без звезды — сначала звёзды
  hardOn: 14, hardHurt: 30, hardIdle: 65, handsT: 10,  // секунд между теми, что бьют: играет / только что ударился / не нажимает дольше handsT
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
CFG.reg('LN', LN, {
  laneK:    [ 0.3,    1.2, 0.01, 'насколько ряды расходятся к краям'],
  spd0:     [ 0.1,    0.6, 0.01, 'глубина в секунду на старте'],
  spdMax:   [ 0.3,    1.5, 0.01, 'потолок скорости'],
  spdK:     [ 0.2,      4, 0.05, 'как быстро выходим на цель'],
  gasK:     [   0,      2, 0.01, 'прибавка от газа'],
  wzGain:   [   0, 0.0100, 0.0001, 'рост базовой скорости от пути'],
  wzCap:    [   0,    0.5, 0.01, 'потолок этого роста'],
  gapMin:   [ 0.2,      2, 0.01, 'зазор между объектами по глубине: мин'],
  gapMax:   [ 0.3,      3, 0.01, '…макс'],
  pStar:    [   0,      1, 0.01, 'доля выпадения звезды'],
  pFuel:    [   0,      1, 0.01, 'доля выпадения бензина'],
  trailT:   [   1,     20, 0.5,  'с без звезды в средней полосе — ставим дорожку'],
  trailGap: [   0,      2, 0.05, 'прибавка к зазору после дорожки'],
  praiseEvery: [ 3,   100, 1,    'звёзд до фанфары'],
  placeFirst:  [ 5,   300, 1,    'с езды до первого нового места'],
  placeEvery:  [ 10,  300, 1,    'с езды между новыми местами'],
  hazFrom:  [   0,     60, 1,    'с какой секунды препятствия стоят по курсу'],
  hazMin:   [   2,     40, 0.5,  'с между препятствиями по курсу: мин'],
  hazMax:   [   2,     60, 0.5,  '…макс'],
  hazStar:  [   2,     20, 0.1,  'с без звезды — вместо препятствия дорожка'],
  hardOn:   [   3,    120, 1,    'с между теми, что бьют: ребёнок играет'],
  hardHurt: [   3,    120, 1,    '…только что ударился'],
  hardIdle: [   3,    300, 1,    '…не нажимает'],
  handsT:   [   2,     60, 1,    'с без нажатий — «не нажимает»'],
  schoolT:  [   2,      8, 0.1,  'с от урока ПРЫЖОК до учебного конуса'],
  talkT:    [   3,     60, 0.5,  'с тишины до слов диктора'],
  pairFrom:    [ 0,   300, 5,    'звёзд до второго препятствия в ряд'],
  forgive:  [ 0.3,    1.5, 0.01, 'зона препятствия (меньше — легче)'],
  greedy:   [ 0.8,      2, 0.01, 'зона бонуса (больше — щедрее)'],
  jumpV:    [ 400,   2000, 10,   'сила прыжка'],
  grav:     [1000,   5000, 50,   'притяжение'],
  overK:    [ 0.2,      1, 0.01, 'с какой доли высоты объект считается перепрыгнутым'],
  carW:     [  80,    320,  2,   'ширина машинки'],
  carH:     [  40,    200,  2,   'высота машинки'],
  carY:     [ 0.6,   0.99, 0.01, 'как низко стоит машинка'],
  camUp:    [   0,    240,  2,   'подъём камеры'],
  hillAmp:  [   0,    400,  5,   'высота холмов'],
  curvAmp:  [   0,   1500, 10,   'сила изгибов дороги'],
  steerW:   [   3,     20, 0.5,  'резкость руля'],
  steerZ:   [ 0.3,    1.5, 0.01, 'сцепление: меньше — машинку заносит дальше ряда'],
  steerHi:  [   0,    0.6, 0.01, 'на скорости руль мягче'],
  rollK:    [   0,    0.4, 0.01, 'крен кузова в повороте'],
  rollW:    [   4,     30, 0.5,  'жёсткость крена'],
  pitchK:   [   0,    0.6, 0.01, 'клевок на разгоне и торможении'],
  pitchW:   [   3,     30, 0.5,  'жёсткость клевка'],
  landPitch:[   0,      3, 0.05, 'кивок кузова при посадке'],
  suspW:    [   4,     30, 0.5,  'жёсткость подвески'],
  suspZ:    [ 0.1,    1.5, 0.01, 'гашение подвески'],
  landK:    [   0,    0.5, 0.01, 'приседание при посадке'],
  hillK:    [   0,     20, 0.5,  'подвеска на перегибах холмов'],
  curbK:    [   0,    200, 5,    'удар о бордюр']
});

/* vx — боковая скорость (ряды в секунду). roll — крен (рад, + верх кузова к правому краю
   экрана), pitch — клевок (рад, + нос вверх), sy — подвеска (px, + кузов вверх). Их же
   читает 3D-отрисовка — имена и знаки не менять. */
var ln = { x: 0, vx: 0, roll: 0, rollV: 0, pitch: 0, pitchV: 0, sy: 0, syV: 0, accF: 0, vPrev: 0, dsl: 0,
           y: 0, vy: 0, spd: 0, gas: 0, brake: 0, boost: 0, kick: 0, recShown: 0, dash: 0, run: 0, wz: 0, slope: 0,
           objs: [], spawnZ: 0, decorZ: 0, skyZ: 0, midT: 0, side: 1,   // midT — секунд езды с последней звезды в средней; side — где была третья звезда дорожки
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
/* У каждого места — только своё. Общие дом, дерево, куст и цветок стояли везде: деревенский дом — в космосе, цветы — на снегу. В 3D
   «дом» и «дерево» показывает местный предмет (купол, хижина, пальма, ель — LOCAL в 33b-lane3d.js), и слово остаётся; чего в месте
   честно не бывает — не ставим и не называем: слово подождёт следующего места. */
var LANE_NO = { 'космос': 'tree bush flower bird cloud', 'пляж': 'bush flower', 'зима': 'flower', 'пустыня': 'flower' };
function laneHas(t) { return (' ' + (LANE_NO[TH().name] || '') + ' ').indexOf(' ' + t + ' ') < 0; }
function lane3dOn() { return typeof Lane3D !== 'undefined' && Lane3D.on(); }
function laneDecorPool() {
  var th = TH(), d3 = lane3dOn(), own = (th.props || []).concat(th.extra || []);
  var pool = LANE_DECOR.filter(function (k) { return laneHas(k.t) && (d3 || !/^loc_/.test(own[0])); });   // в 2D местных картинок для «дома» нет — там обходимся предметами темы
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
/* Цвета «вида сзади» сняты с картинок машинок в гараже (assets/cars/players): раньше монстр-трак
   здесь был зелёным, «Молния» жёлтой, полиция белой — ребёнок выбирал одну машинку, а ехала другая. */
var CAR_BACK = { monster: ['#ff9a22', '#d9691a'], fire: ['#e63946', '#a4161a'], race: ['#ef3b4a', '#b3122a'], police: ['#3f8fe0', '#2b6cb0'] };
/* Попутные машины рисуются тем же drawRearCar, что и машинка игрока: отдельного
   спрайта не нужно, а «сзади» — единственный ракурс, который в этом режиме и виден. */
var TRAFFIC = [['#4fc3f7', '#2b6cb0'], ['#f4a261', '#c1121f'], ['#b7e4c7', '#40916c'], ['#ffcf3d', '#e0691f']];

/* Тень рисуется отдельно от кузова и остаётся на земле — иначе прыжка не видно. */
function drawRearShadow(x, y, w, lift) {
  var k = clamp(1 - lift / (260 * S), 0.35, 1);
  g.save(); g.globalAlpha = 0.28 * k;
  g.fillStyle = '#000'; g.beginPath(); g.ellipse(x, y + 6 * S, w * 0.56 * k, 14 * S * k, 0, 0, TAU); g.fill();
  g.restore();
}
function drawRearCar(x, y, w, h, tilt, blink, col, bd) {
  var c = col || CAR_BACK[car.id] || CAR_BACK.race, big = !col && car.id === 'monster';
  g.save(); g.translate(x, y); g.rotate(clamp(tilt, -1, 1) * 0.07);
  var wr = big ? h * 0.36 : h * 0.26, wy = -wr * 0.9;
  g.fillStyle = '#2b2140';
  roundRect(-w * 0.5 - wr * 0.2, wy - wr, wr * 1.3, wr * 2, wr * 0.5); g.fill();
  roundRect(w * 0.5 - wr * 1.1, wy - wr, wr * 1.3, wr * 2, wr * 0.5); g.fill();
  /* Кузов на подвеске: колёса на асфальте, кузов кренится, приседает и клюёт.
     Сзади клевок виден так: нос вверх — корма садится. */
  if (bd) {
    g.save();
    g.translate(0, -h * 0.2 - bd.sy + bd.pitch * h * 0.5);
    g.rotate(bd.roll);
    g.translate(0, h * 0.2);
  }
  if (blink) g.globalAlpha = 0.55;
  g.fillStyle = c[0]; roundRect(-w * 0.46, -h * 0.72, w * 0.92, h * 0.62, 22 * S); g.fill();
  g.fillStyle = c[1]; roundRect(-w * 0.46, -h * 0.30, w * 0.92, h * 0.2, 14 * S); g.fill();
  g.fillStyle = c[0]; roundRect(-w * 0.32, -h * 1.05, w * 0.64, h * 0.42, 18 * S); g.fill();
  g.fillStyle = '#bfe9ff'; roundRect(-w * 0.27, -h * 1.0, w * 0.54, h * 0.28, 12 * S); g.fill();
  g.fillStyle = '#ff5252';
  roundRect(-w * 0.44, -h * 0.5, w * 0.12, h * 0.1, 6 * S); g.fill();
  roundRect(w * 0.32, -h * 0.5, w * 0.12, h * 0.1, 6 * S); g.fill();
  /* Крыша и кусок капота: камера стоит чуть сверху, и передний край корпуса даёт
     точку отсчёта — без неё непонятно, где машинка кончается и когда прыгать. */
  g.fillStyle = mix(c[0], '#ffffff', 0.18);
  g.beginPath();
  g.moveTo(-w * 0.30, -h * 1.05); g.lineTo(w * 0.30, -h * 1.05);
  g.lineTo(w * 0.26, -h * 1.30); g.lineTo(-w * 0.26, -h * 1.30); g.closePath(); g.fill();
  g.fillStyle = c[0];
  g.beginPath();
  g.moveTo(-w * 0.26, -h * 1.30); g.lineTo(w * 0.26, -h * 1.30);
  g.lineTo(w * 0.22, -h * 1.52); g.lineTo(-w * 0.22, -h * 1.52); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,.55)';
  roundRect(-w * 0.22, -h * 1.55, w * 0.44, 3 * S, 1.5 * S); g.fill();   // светлая кромка переднего края
  if (car.id === 'police') {                       // плавное перетекание вместо мигания 3 раза в секунду
    var pk = 0.5 + Math.sin(T * 3.4) * 0.5;
    g.fillStyle = mix('#ff3b3b', '#2b6cb0', pk);
    roundRect(-w * 0.12, -h * 1.15, w * 0.24, h * 0.1, 5 * S); g.fill();
  }
  if (car.id === 'fire') { g.fillStyle = '#c0c0c0'; roundRect(-w * 0.05, -h * 1.62, w * 0.1, h * 0.28, 4 * S); g.fill(); }
  if (bd) g.restore();
  g.restore();
}

/* ЕДИНСТВЕННЫЙ источник правды о геометрии дороги. По нему строятся края, разметка,
   объекты, машинка И зоны столкновения — раньше это были три разные системы. */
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
/* ЕДИНСТВЕННЫЙ источник правды о геометрии. Рельеф встроен ВНУТРЬ проекции и вычитает
   высоту под самой машинкой — поэтому при z = 0 смещение всегда ноль, и вся арифметика
   столкновений остаётся ровно такой же, как без холмов. */
/* Проекция глубины в экранные координаты. Вариант с out нужен горячим циклам:
   без него разметка и объекты создавали по две с лишним сотни объектов за кадр —
   это десятки килобайт мусора в секунду и работа сборщику на слабом телефоне. */
function laneProjTo(z, out) {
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
function laneProj(z) { return laneProjTo(z, {}); }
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

/* Подписи наград живут НАД крышей и едут вместе с машинкой, как в поездке сбоку: раньше «+1» и «ОЙ!» печатались поверх кузова.
   Подряд идущие «+1» — одна надпись, она считает и растёт. */
function roofText(txt, col) {
  var up = 0, n = txt === '+1' ? 1 : 0, i, q;
  for (i = 0; i < texts.length; i++) {
    q = texts[i];
    if (n && q.roof && q.sum && q.life > 0.2) { q.t = '+' + (++q.sum); q.k = Math.min(1.5, q.k + 0.1); q.life = q.max; return; }
  }
  while (texts.some(function (t) { return t.roof && t.life > 0 && t.up === up; })) up++;
  texts.push({ t: txt, x: 0, y: 0, c: col, life: 1.2, max: 1.2, sum: n, k: 1, roof: 1, up: up });
}
function roofPt(out) {
  if (lane3dOn() && Lane3D.roof(out)) return out;
  var n = laneProjTo(0, lpC); out.x = n.cx + ln.x * n.half * LN.laneK; out.y = H * LN.carY - ln.y - LN.carH * S * 1.7;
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
    g.save(); g.globalAlpha = clamp(t.life / t.max * 2.5, 0, 1);
    outText(t.t, clamp(p.x, 90 * r, W - 90 * r), Math.max(p.y - 34 * r - t.up * 66 * r - (1 - t.life / t.max) * 26 * r, 44 * r), 52 * r * textK(t), t.c, '#2b2140');
    g.restore();
  });
}

/* Слова диктора зависят от настоящего звука (договорил или нет), а дорога — от зерна: случайность для речи берём свою, иначе
   одна и та же поездка каждый раз складывалась бы по-разному. */
function laneSpeak(fn) { var r = RNG; RNG = Math.random; try { return fn(); } finally { RNG = r; } }

var Lane = {
  start: function () {
    A.init(); car = CARS[sel]; tune(); clearPaint();
    ln.x = 0; ln.y = 0; ln.vy = 0; ln.spd = LN.spd0; ln.gas = 0; ln.brake = 0; ln.boost = 0; ln.kick = 0; ln.recShown = 0; ln.dash = 0; ln.run = 0; ln.wz = 0; ln.slope = 0;
    ln.vx = 0; ln.roll = ln.rollV = ln.pitch = ln.pitchV = ln.sy = ln.syV = ln.accF = ln.dsl = 0; ln.vPrev = ln.spd;
    ln.objs = []; ln.spawnZ = 0.5; ln.decorZ = 0.3; ln.skyZ = 1.5;
    ln.t = 0; ln.hitT = 0; ln.jumps = 0; ln.autoT = 0; ln.hits = 0; ln.overs = 0; ln.takes = 0; ln.fl = [];
    ln.hazT = 0; ln.hazDue = LN.hazFrom; ln.hardT = 0; ln.hurt = 0; ln.hands = 99; ln.hush = 0; ln.talkN = 0; ln.told = {}; ln.school = null; ln.hop = 0; ln.placeT = LN.placeFirst;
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
  steer: function () {
    if (AUTO) return ln.autoT;
    if (Pult.on && Pult.fresh()) return Pult.steer;
    return (K.left ? -1 : 0) + (K.right ? 1 : 0);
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
    var target = clamp(Lane.steer(), -1, 1);
    ln.hands = target ? 0 : ln.hands + dt;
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
      if (!o.done && !o.decor && !o.sky && o.z < LN.hitHi && o.z > LN.hitLo) {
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
      if (!o.done && o.z <= LN.hitLo) {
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
      var q = laneProjTo(o.z, lpC);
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
      function () { return row > 1 && laneSpeak(praiseSay); },
      function () { return ahead(function (o) { return o.jump && !o.pop && !(o.soft && metEl.cone); }) && tell('Объезжай препятствия!', 16); },
      function () { return ahead(function (o) { return o.t === 'star'; }) && tell('Собирай звёздочки!', 16); }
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
  /* Курс ребёнка — ряд, в котором он едет. Молчун едет по средней. */
  course: function () { return clamp(Math.round(ln.x), -1, 1); },
  /* Пора ли ставить по курсу то, что бьёт: тому, кто не нажимает, — раз в минуту, ударившемуся — реже. */
  hardOk: function () { return metEl.jump0 && ln.hardT >= (ln.hands > LN.handsT ? LN.hardIdle : ln.hurt ? LN.hardHurt : LN.hardOn); },
  onRoad: function (kind) { return kind.jump && !kind.pop && (kind.soft || kind.t !== 'hedgehog' && Lane.hardOk()); },   // предмет слова — прямо по курсу; ёжик «гуляет у дороги»
  freeLane: function (kind, on) {
    if (LANE_DECOR.indexOf(kind) >= 0 || (kind && PROP_H[kind.t] && !kind.good && !kind.jump))
      return (RNG() < 0.5 ? -1 : 1) * rnd(1.55, 3.1);   // обочина уходит вглубь, а не стоит в одну линию
    if (LANE_SKY.indexOf(kind) >= 0)   return rnd(-1.2, 1.2);
    var free = [];                                          // попутная — только в боковых: средняя полоса для дорожки
    var c = Lane.course(), no = kind.jump && !kind.pop && (!metEl.jump0 || !kind.soft && !Lane.hardOk());   // до урока ПРЫЖОК по курсу — только звёзды
    for (var i = -1; i <= 1; i++) if (!(kind.slow && !i) && !Lane.busy(i, 1) && !(on && i !== c) && !(no && i === c)) free.push(i);
    return free[Math.floor(RNG() * free.length)];           // всё занято — undefined
  },
  push: function (kind, lane, z) {
    var o = { t: kind.t, lane: lane, z: z, good: !!kind.good, jump: !!kind.jump, h: kind.h,
              pop: !!kind.pop, soft: !!kind.soft, air: kind.air || 0,   // шарик: висит на высоте прыжка и лопается
              slow: kind.slow || 0, col: kind.slow ? pick(TRAFFIC) : null,   // попутная машина едет, а не стоит
              decor: LANE_DECOR.indexOf(kind) >= 0 || !!kind.decor, sky: LANE_SKY.indexOf(kind) >= 0,
              ph: rnd(0, TAU), done: false };
    ln.objs.push(o);
    if (o.t === 'star' && !lane) ln.midT = 0;
    if (o.jump && !o.pop && lane === Lane.course()) {        // встало по курсу — отсчёт до следующего заново
      ln.hazT = 0; ln.hazDue = rnd(LN.hazMin, LN.hazMax);
      if (!o.soft) ln.hardT = 0;
    }
    markFirst(o, o.t);
    return o;
  },
  /* Дорожка: две звезды прямо, третья зовёт в боковую полосу. Кто не рулит — собирает две, кто рулит — три.
     Стороны чередуются; нужная занята — другая, заняты обе — третья тоже прямо. */
  trail: function () {
    var s = !Lane.busy(-ln.side) ? -ln.side : !Lane.busy(ln.side) ? ln.side : 0;
    Lane.push(LANE_KINDS[0], 0, 1); Lane.push(LANE_KINDS[0], 0, 1.15); Lane.push(LANE_KINDS[0], s, 1.45);
    if (s) ln.side = s;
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
      var l1 = kind ? Lane.freeLane(kind, on) : Lane.busy(0, 1) ? null : 0;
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
    var p = laneProj(o.z), px = p.cx + o.lane * p.half * LN.laneK, py = p.y;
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
        if (stars % LN.praiseEvery === 0) { celebrate = 2; A.fanfare(stars); laneSpeak(praiseSay); track('lane_praise', { stars: stars }); }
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
    var q = laneProj(z); q.x = q.cx + lane * q.half * LN.laneK;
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
    drawSky(); drawClouds(); drawFar();
    bgX = null;
    var far = laneProj(1);
    /* Трава заливается по верхней кромке САМОЙ дальней точки дороги: с рельефом
       горизонт гуляет, и прямоугольник от постоянного hy срезал бы полотно на гребне. */
    var gy0 = Math.min(far.y, far.hy) - LN.hillAmp * S;
    var gg2 = g.createLinearGradient(0, gy0, 0, H);
    gg2.addColorStop(0, mix(TH().grass, TH().sky[2], 0.35)); gg2.addColorStop(0.35, TH().grass);
    g.fillStyle = gg2; g.fillRect(0, gy0, W, H - gy0);
    // край дороги — по той же кривой, что и всё остальное, а не двумя прямыми
    /* Проекции считаем один раз на кадр: раньше те же 40 точек прогонялись через
       laneProj трижды (полотно, кромка, бордюр) — 120 объектов в мусор на кадр. */
    var SEG = 40, zs = [], PR = [], i;                        // чаще у камеры: там экранный шаг наибольший
    for (i = 0; i <= SEG; i++) { zs.push(1 - 1.35 * Math.pow(i / SEG, 1.4)); PR.push(laneProj(zs[i])); }
    g.fillStyle = TH().road[0];
    g.beginPath();
    for (i = 0; i <= SEG; i++) { var a = PR[i]; if (i === 0) g.moveTo(a.cx - a.half, a.y); else g.lineTo(a.cx - a.half, a.y); }
    for (i = SEG; i >= 0; i--) { var b = PR[i]; g.lineTo(b.cx + b.half, b.y); }
    g.closePath(); g.fill();

    /* Полосатый бордюр. На идеально прямой дороге разметка по центру — единственный
       источник скорости, и его мало: обочина, бегущая мимо, читается куда сильнее.
       Фаза привязана к ln.dash — тому же счётчику, что и пунктир. */
    for (i = 0; i < SEG; i++) {
      var ra = PR[i], rb = PR[i + 1];
      /* Дальние сегменты у точки схода занимают доли пикселя — рисовать их незачем.
         Отсекаем по экранной высоте отрезка: это снимает примерно треть заливок. */
      if (ra.p <= 0.001 && rb.p <= 0.001) continue;
      if (rb.y - ra.y < 0.7) continue;
      g.fillStyle = ((i + Math.floor(ln.dash)) % 2) ? '#e8402f' : '#f7f2ea';
      for (var sd = -1; sd <= 1; sd += 2) {
        g.beginPath();
        g.moveTo(ra.cx + sd * ra.half, ra.y);
        g.lineTo(ra.cx + sd * (ra.half + 20 * S * ra.k), ra.y);
        g.lineTo(rb.cx + sd * (rb.half + 20 * S * rb.k), rb.y);
        g.lineTo(rb.cx + sd * rb.half, rb.y);
        g.closePath(); g.fill();
      }
    }

    /* Кромка сужается к горизонту, как и всё остальное: постоянные 6*S у точки схода
       выходили толще самой полосы. Рисуем отрезками, каждый со своей толщиной. */
    /* Кромка сужается к горизонту, но обводить каждый из сорока отрезков отдельно
       дорого. Группируем в четыре ступени толщины: на глаз это та же плавность,
       а вызовов stroke() восемь вместо восьмидесяти. */
    g.strokeStyle = '#f2f6fb'; g.lineCap = 'round';
    for (var side = -1; side <= 1; side += 2) {
      for (var step = 0; step < 4; step++) {
        g.lineWidth = Math.max(1.2 * S, 6 * S * (0.14 + step * 0.29));
        g.beginPath();
        var open = false;
        for (i = 0; i <= SEG; i++) {
          var c = PR[i];
          var bucket = Math.min(3, Math.max(0, Math.floor(c.k * 4)));
          if (bucket !== step) { open = false; continue; }
          if (!open) { g.moveTo(c.cx + side * c.half, c.y); open = true; }
          else g.lineTo(c.cx + side * c.half, c.y);
          if (i > 0 && Math.min(3, Math.max(0, Math.floor(PR[i - 1].k * 4))) === step) { /* уже соединено */ }
        }
        g.stroke();
      }
    }
    g.lineCap = 'butt';
    g.fillStyle = 'rgba(255,255,255,.85)';
    for (i = 0; i < 16; i++) {
      var z0 = (((i - ln.dash) % 16) + 16) % 16 / 16, z1 = Math.min(1, z0 + 0.035);
      laneProjTo(z1, lpA); laneProjTo(z0, lpB);
      for (var j = 0; j < 2; j++) {
        var l = j ? 0.5 : -0.5;
        var ax = lpA.cx + l * lpA.half * LN.laneK, bx2 = lpB.cx + l * lpB.half * LN.laneK;
        g.beginPath(); g.moveTo(ax - 3 * S * lpA.k, lpA.y); g.lineTo(ax + 3 * S * lpA.k, lpA.y);
        g.lineTo(bx2 + 4 * S * lpB.k, lpB.y); g.lineTo(bx2 - 4 * S * lpB.k, lpB.y); g.closePath(); g.fill();
      }
    }
    // массив уже упорядочен по спавну: дальние впереди, ближние в конце — сортировать не нужно
    for (i = 0; i < ln.objs.length; i++) {
      var o = ln.objs[i], p = laneProj(o.z);
      if (p.p <= 0.001) continue;
      var hpx = laneH(o, p.k), x = p.cx + o.lane * p.half * LN.laneK + (o.fx || 0) * p.k;
      var y = o.sky ? p.y - (140 + (o.ph % 1) * 90) * S * p.k - 40 * S
            : o.air ? p.y - o.air * S * p.k
            : p.y + 4 * S * p.k;
      if (o.fy) y -= o.fy * p.k;
      var a = clamp(1 + o.z / 0.28, 0, 1);                  // на выезде гаснет, а не пропадает хлопком
      if (o.done === 'take' || (o.done === 'over' && o.pop)) continue;   // лопнувший шарик не должен лететь дальше целым
      if (state === 'lesson' && o !== les.obj && LESSON_HIDE[o.t]) continue;
      g.save(); g.globalAlpha = a;
      if (!o.sky) {
        /* Тень — единственная подсказка «объект близко», а раньше она пряталась под спрайтом.
           Ниже, шире, у камеры темнее и пульсирует: это и подсказка дистанции, и таймер прыжка. */
        var near0 = o.z < 0.35, pu = near0 ? 1 + 0.12 * Math.sin(T * 12) : 1;
        g.save(); g.globalAlpha = a * (near0 ? 0.45 : 0.32); g.fillStyle = '#000';
        /* Тень была 1,24 ширины объекта (0,62 полуоси × 2) — шире самого предмета.
           И одной высоты у камеры и у горизонта. Теперь 0,86 ширины и высота от глубины. */
        var shw = (o.slow ? hpx * 1.9 : sprW(o.t, hpx)) * 0.43 * pu;
        g.beginPath(); g.ellipse(x, p.y + 10 * S * p.k, shw, Math.max(2 * S, shw * 0.3), 0, 0, TAU);
        g.fill(); g.restore();
      }
      if (o.slow) drawRearCar(x, y, hpx * 1.9, hpx, 0, false, o.col);
      else {
        var fo = { sx: laneFace(o, x) };
        if (o.fly) fo.rot = o.frotA || 0;
        spr(frameOf(o.t, o.ph), x, y, hpx, withMove(o.t, o.ph, hpx, fo));
      }
      g.restore();
    }
    /* Скоростные штрихи от точки схода — единственная безопасная для дошкольника подсказка
       скорости: она не двигает кадр, в отличие от тряски и наплыва камеры. */
    var r0 = clamp((ln.spd - LN.spd0) / (LN.spdMax - LN.spd0), 0, 1);
    if (r0 > 0.35) {
      g.save(); g.globalAlpha = (r0 - 0.35) * 0.5; g.strokeStyle = '#ffffff'; g.lineWidth = 2.5 * S;
      for (var q3 = 0; q3 < 8; q3++) {
        var ph3 = ((ln.t * (0.9 + r0) + q3 * 0.125) % 1), zz = 1 - ph3;
        var pa = laneProjTo(zz, lpA), pb2 = laneProjTo(Math.max(-0.2, zz - 0.06), lpB);
        var lx = (q3 % 2 ? 1 : -1) * (0.86 + (q3 % 3) * 0.06);
        g.beginPath(); g.moveTo(pa.cx + lx * pa.half, pa.y); g.lineTo(pb2.cx + lx * pb2.half, pb2.y); g.stroke();
      }
      g.restore();
    }
    var near = laneProj(0), cx = near.cx + ln.x * near.half * LN.laneK;
    drawRearShadow(cx, H * LN.carY, LN.carW * S, ln.y);
    /* На удар кузов приседает и клюёт вниз — это заметно не хуже тряски кадра,
       но не двигает весь мир и не нарушает возрастное правило. */
    var squat = (ln.gas ? 0.96 : 1) * (1 - ln.kick * 0.10);
    drawRearCar(cx, H * LN.carY - ln.y + ln.kick * 10 * S, LN.carW * S, LN.carH * S * squat,
                clamp(Lane.steer(), -1, 1) - ln.x, ln.hitT > 0 && Math.floor(ln.t * 5) % 2 === 0, null, ln);   // 2,5 вспышки в секунду — в пределах правила о трёх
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
    if (celebrate > 0) { g.save(); g.globalAlpha = Math.min(1, celebrate); outText('УРА!', W / 2, H * 0.3, 90 * S, '#ffd93d', '#e0691f'); g.restore(); }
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

