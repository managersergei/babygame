/* ═══════════════ 17f-3D. РУЛЬ В НАСТОЯЩЕМ 3D (three.js) ═══════════════
   Меняется ТОЛЬКО картинка. Состояние заезда (ln), спавн и касания живут в 33-lane.js
   и не трогаются: здесь мы лишь читаем ln.x / ln.y / ln.wz / ln.objs и строим из них
   низкополигональную сцену по тем же hillAt() и curveAt().

   Как включается: сам, если видеокарта тянет (R3D.want в 32b-r3d.js); ?3d=1 / ?3d=0 или
   L3.on в админке — вручную. Не тянет — прежний 2D. three.js лежит в vendor/three и подгружается лениво при первом входе в «руль».
   Пока грузится, если WebGL нет, импорт упал или контекст потерян — молча рисуется 2D.

   Система координат: машинка в начале координат, дорога уходит в −Z. Глубина игры z
   (0 — машинка, 1 — горизонт) переводится в метры множителем L3.depth. Всё считается
   относительно текущего ln.wz, поэтому точность float не уплывает на длинном заезде.
   Объект с o.z ≈ 0 стоит ровно на уровне машинки — там же, где игра считает касание.   */
/* Портировано (адаптировано под три ряда и игровую глубину), подробности — vendor/НАСЛЕДИЕ.md:
   • камера-преследователь, FOV от скорости, крен, тряска — ChaseCamera (src/camera.js),
     кузов — Kart._animate (src/kart.js), сечение бордюра — extrude/curbs (src/track.js),
     небо с солнцем, свет, ACES + sRGB — src/environment.js, src/main.js:
     https://github.com/bridge-mind/turbo-kart-rally — Copyright (c) 2026 BridgeMind, MIT License;
   • дрожь кузова на скорости — Vehicle.tsx: https://github.com/pmndrs/racing-game —
     Copyright 2021 pmdrs, contributors, MIT License.
   MIT: «Permission is hereby granted, free of charge, to any person obtaining a copy of this
   software ... The above copyright notice and this permission notice shall be included in all
   copies or substantial portions of the Software.» Полный текст — в LICENSE этих репозиториев. */
var L3 = {
  on: 0,                                    // 0 — авто (3D, если устройство тянет), 1 — всегда 3D, −1 — никогда
  depth: 60,                                // метров на единицу игровой глубины
  road: 5.6,                                // полуширина асфальта, м (ряды — LN.laneK от неё)
  hillK: 0.07, curveK: 0.11,                // перевод пикселей рельефа и изгиба в метры
  pxK: 0.0125,                              // перевод игровых пикселей высоты (шарик, разлёт) в метры
  jumpK: 0.008,                             // то же для прыжка: полная высота закрывала машинкой полдороги
  camBack: 11, camUp: 4.3, fov: 56,         // камера: позади, выше, вертикальный угол обзора
  horizon: 0.40,                            // где на экране горизонт (доля высоты сверху)
  camFollow: 0.55, camHill: 0.6,            // насколько камера идёт за рядом машинки и за склоном
  fogNear: 0.55, fogFar: 1.2,               // туман в долях глубины: объекты появляются из дымки
  sideHill: 9,                              // высота холмов по сторонам дороги, м
  farK: 0.9,                                // насколько подрастают предметы игры к горизонту (0 — как есть)
  streak: 0.5,                              // яркость скоростных штрихов на большой скорости и турбо
  dpr: 1.5,                                 // потолок плотности пикселей для WebGL
  /* Камера-преследователь (порт ChaseCamera из turbo-kart-rally, см. vendor/НАСЛЕДИЕ.md) */
  camYaw: 4.5,                              // как быстро камера догоняет поворот дороги (меньше — сильнее запаздывает)
  camPos: 10, camLift: 9, camAir: 3.5,      // пружина смещения; сглаживание высоты на земле и в прыжке
  camLook: 0.22,                            // точка взгляда вперёд по дороге, доли глубины
  camStretch: 0.7,                          // на скорости и турбо камера чуть отъезжает, м
  fovSpd: 4, fovGas: 1.5, fovBoost: 4, fovMax: 64,   // угол обзора растёт от скорости, газа и турбо
  camRoll: 0.012,                           // крен камеры от скорости смены ряда
  shake: 0,                                 // тряска при ударе (гаснет за 0,2 с)
  /* Кузов (порт kart._animate): клевок в воздухе, приседание при посадке, дрожь на скорости */
  airPitch: 0.6, squash: 0.1, vib: 0.01,
  /* Сечение дороги (порт track.extrude): рельефный бордюр и обочина; полосы — только на изгибах */
  curbH: 0.12, shoulder: 1.4, curbK: 0.0015,
  /* Небо и тон (порт environment.js / main.js) */
  sunHalo: 0.45, aces: 1, expo: 1.1,
  heroK: 1.0                                // рост модели героя относительно прежней машинки из коробок
};
CFG.reg('L3', L3, {
  on:       [-1,   1,    1,     '3D-руль: 0 авто, 1 всегда, −1 никогда'],
  depth:    [20,   140,  1,     'метров на единицу глубины'],
  road:     [3,    10,   0.1,   'полуширина дороги, м'],
  hillK:    [0,    0.2,  0.005, 'высота подъёмов в 3D'],
  curveK:   [0,    0.2,  0.005, 'сила поворотов в 3D'],
  jumpK:    [0.002, 0.02, 0.0005, 'высота прыжка в 3D'],
  camBack:  [4,    20,   0.1,   'камера: отступ назад'],
  camUp:    [1,    10,   0.1,   'камера: высота'],
  fov:      [40,   75,   1,     'камера: угол обзора'],
  horizon:  [0.2,  0.6,  0.01,  'высота горизонта на экране'],
  camFollow:[0,    1,    0.01,  'камера идёт за рядом'],
  camHill:  [0,    1,    0.01,  'камера наклоняется за склоном'],
  fogNear:  [0.1,  1,    0.01,  'туман: начало'],
  fogFar:   [0.5,  1.5,  0.01,  'туман: конец'],
  sideHill: [0,    25,   0.5,   'холмы вдоль дороги, м'],
  farK:     [0,    2,    0.05,  'предметы вдали крупнее'],
  streak:   [0,    1,    0.05,  'скоростные штрихи'],
  dpr:      [0.75, 2,    0.05,  'потолок плотности пикселей 3D'],
  camYaw:   [1,    15,   0.1,   'камера: догоняет поворот (меньше — запаздывает)'],
  camPos:   [2,    30,   0.5,   'камера: жёсткость пружины'],
  camLift:  [1,    20,   0.5,   'камера: высота на земле догоняет'],
  camAir:   [0.5,  10,   0.1,   'камера: высота в прыжке догоняет'],
  camLook:  [0.05, 0.6,  0.01,  'камера: смотрит вперёд по дороге'],
  camStretch:[0,   3,    0.1,   'камера: отъезд на скорости, м'],
  fovSpd:   [0,    12,   0.5,   'угол обзора: от скорости'],
  fovGas:   [0,    6,    0.5,   'угол обзора: от газа'],
  fovBoost: [0,    12,   0.5,   'угол обзора: от турбо'],
  fovMax:   [50,   80,   1,     'угол обзора: потолок'],
  camRoll:  [0,    0.05, 0.001, 'камера: крен при смене ряда'],
  shake:    [0,    1.5,  0.05,  'камера: тряска при ударе'],
  airPitch: [0,    2,    0.05,  'кузов: клевок в прыжке'],
  squash:   [0,    0.3,  0.01,  'кузов: приседание при посадке'],
  vib:      [0,    0.04, 0.001, 'кузов: дрожь на скорости'],
  curbH:    [0,    0.4,  0.01,  'бордюр: высота, м'],
  shoulder: [0,    4,    0.1,   'обочина: ширина, м'],
  curbK:    [0,    0.006, 0.0001,'полосатый бордюр от кривизны, 1/м'],
  sunHalo:  [0,    1.5,  0.05,  'небо: ореол солнца'],
  aces:     [0,    1,    1,     'тон-маппинг ACES: 1 — включён'],
  expo:     [0.5,  2,    0.05,  'экспозиция ACES'],
  heroK:    [0.6,  1.6,  0.05,  'рост модели героя']
});
L3.on = R3D.flag(L3.on);                     // ?3d=1 — всегда 3D, ?3d=0 — никогда, без флага — как в настройках

var Lane3D = (function () {
  var st = 0;                     // 0 — не начинали, 1 — грузим, 2 — готово, −1 — отказ (навсегда 2D)
  var T3 = null, R = null, glc = null, scene, cam, sun, hemi, fog;
  var drew = false, shown = false, lastWz = 0, wheelA = 0, carKey = '', thRef = null;
  var vw = 0, vh = 0, vdpr = 0, dprNow = 1.5, slowN = 0, lastT = 0, ms = 0;
  var mats = {}, road = {}, pools = {}, scen = {}, shadowIM, player = null;

  /* ── проверка WebGL без three.js: ничего не грузим туда, где он всё равно не заведётся ── */
  /* three.js, холст и рендерер — общие (32b-r3d.js): один WebGL-контекст на всю игру. */
  function init() {
    if (st === -1 || !R3D.want(L3.on)) return;
    R3D.load();
  }
  /* Сцена собирается в первом кадре, когда three.js уже в памяти. */
  function ensure() {
    if (st === 2 || st === -1 || !R3D.want(L3.on)) return st === 2;
    if (R3D.dead()) { st = -1; return false; }
    if (!R3D.ready()) { R3D.load(); return false; }
    T3 = R3D.T(); R = R3D.renderer();
    if (!R) { st = -1; return false; }
    try { build(); st = 2; } catch (e) { fail(); }
    return st === 2;
  }
  function fail() { st = -1; }

  /* ════════ Геометрия: детали склеиваются в одну сетку с цветами вершин ════════
     Один меш на предмет = один вызов отрисовки. Всё — при постройке, не в кадре. */
  var _m, _q, _e, _p, _s, _c;
  function part(geo, col, pos, rot, scl, fn) {
    var g2 = geo.index ? geo.toNonIndexed() : geo.clone();
    _e.set(rot ? rot[0] : 0, rot ? rot[1] : 0, rot ? rot[2] : 0); _q.setFromEuler(_e);
    _m.compose(_p.set(pos ? pos[0] : 0, pos ? pos[1] : 0, pos ? pos[2] : 0), _q,
               _s.set(scl ? scl[0] : 1, scl ? scl[1] : 1, scl ? scl[2] : 1));
    g2.applyMatrix4(_m);
    return { g: g2, c: col, fn: fn };
  }
  function merge(parts) {
    var n = 0, i, k;
    for (i = 0; i < parts.length; i++) n += parts[i].g.attributes.position.count;
    var pos = new Float32Array(n * 3), col = new Float32Array(n * 3), o = 0;
    for (i = 0; i < parts.length; i++) {
      var a = parts[i].g.attributes.position.array, cnt = a.length / 3;
      pos.set(a, o * 3);
      for (k = 0; k < cnt; k += 3) {                      // цвет — на грань целиком: плоская закраска
        var hex = parts[i].c;
        if (parts[i].fn) {
          var j = k * 3;
          hex = parts[i].fn((a[j] + a[j + 3] + a[j + 6]) / 3, (a[j + 1] + a[j + 4] + a[j + 7]) / 3, (a[j + 2] + a[j + 5] + a[j + 8]) / 3);
        }
        _c.set(hex);
        for (var v = 0; v < 3; v++) { var q = (o + k + v) * 3; col[q] = _c.r; col[q + 1] = _c.g; col[q + 2] = _c.b; }
      }
      o += cnt;
    }
    var geo = new T3.BufferGeometry();
    geo.setAttribute('position', new T3.BufferAttribute(pos, 3));
    geo.setAttribute('color', new T3.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    return geo;
  }
  function box(w, h, d) { return new T3.BoxGeometry(w, h, d); }
  function ico(r, det) { return new T3.IcosahedronGeometry(r, det || 0); }
  function cyl(r1, r2, h, n) { return new T3.CylinderGeometry(r1, r2, h, n || 8); }
  function cone(r, h, n) { return new T3.ConeGeometry(r, h, n || 8); }

  /* Машинка — та, что выбрал ребёнок, игрушечная и с узнаваемым силуэтом сзади:
     монстр-трак — высокий пикап на огромных колёсах; пожарная — длинная красная с лестницей;
     «Молния» — низкая и широкая с антикрылом; полиция — белая с синей полосой и мигалкой.
     Вперёд — −Z. Мигалки — отдельные яркие плашки поверх тусклых (см. beaconSpots). */
  function tbox(w, h, d, kx, kz) {                          // короб, сужающийся кверху: игрушечная «покатость»
    var b = box(w, h, d), p = b.attributes.position;
    for (var i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * kx); p.setZ(i, p.getZ(i) * kz); }
    return b;
  }
  var DARK = '#2b2140', GLASS = '#8fd3f5', TAIL = '#ff3b3b', CHROME = '#c9ced8';
  function sedan(P, c0, c1, y0) {                           // легковой кузов: и полиция, и попутные
    P.push(part(tbox(1.95, 0.62, 3.5, 0.96, 0.97), c0, [0, y0 + 0.31, 0]));
    P.push(part(box(1.99, 0.2, 3.2), c1, [0, y0 + 0.26, 0]));                           // полоса по борту
    P.push(part(box(2.02, 0.24, 0.3), '#3a3550', [0, y0 + 0.02, 1.66]));                // бамперы
    P.push(part(box(2.02, 0.24, 0.3), '#3a3550', [0, y0 + 0.02, -1.66]));
    P.push(part(tbox(1.6, 0.62, 1.85, 0.8, 0.8), mixHex(c0, '#ffffff', 0.15), [0, y0 + 0.93, 0.15]));
    P.push(part(box(1.2, 0.42, 0.06), GLASS, [0, y0 + 0.9, 0.98]));                     // заднее стекло
    P.push(part(box(1.62, 0.32, 1.3), GLASS, [0, y0 + 0.9, 0.15]));                     // боковые окна
    P.push(part(box(0.42, 0.2, 0.08), TAIL, [-0.68, y0 + 0.42, 1.76]));                 // фонари
    P.push(part(box(0.42, 0.2, 0.08), TAIL, [0.68, y0 + 0.42, 1.76]));
    P.push(part(box(0.54, 0.16, 0.06), '#f2f6fb', [0, y0 + 0.18, 1.77]));               // номер
  }
  function carParts(c0, c1, kind) {
    var P = [], i;
    if (kind === 'monster') {
      P.push(part(box(1.5, 0.3, 3.0), '#3a3550', [0, 1.0, 0]));                         // рама
      P.push(part(cyl(0.13, 0.13, 2.3, 6), '#5a4a55', [0, 0.82, -1.15], [0, 0, Math.PI / 2]));   // мосты
      P.push(part(cyl(0.13, 0.13, 2.3, 6), '#5a4a55', [0, 0.82, 1.15], [0, 0, Math.PI / 2]));
      for (i = 0; i < 4; i++) P.push(part(cyl(0.1, 0.1, 0.8, 6), '#ffd23d',              // жёлтые амортизаторы
        [(i % 2 ? 1 : -1) * 0.62, 1.12, (i < 2 ? -1 : 1) * 1.15], [0, 0, (i % 2 ? -1 : 1) * 0.5]));
      P.push(part(tbox(2.15, 0.78, 3.5, 0.96, 0.96), c0, [0, 1.62, 0]));                 // кузов
      P.push(part(box(2.2, 0.22, 3.56), c1, [0, 1.36, 0]));
      P.push(part(box(2.3, 0.16, 1.5), c1, [0, 2.0, -1.15]));                            // крылья над колёсами
      P.push(part(box(2.3, 0.16, 1.5), c1, [0, 2.0, 1.15]));
      P.push(part(tbox(1.8, 0.8, 1.6, 0.82, 0.8), mixHex(c0, '#ffffff', 0.12), [0, 2.4, -0.45]));   // кабина
      P.push(part(box(1.36, 0.46, 0.06), GLASS, [0, 2.4, 0.36]));
      P.push(part(box(1.82, 0.4, 1.1), GLASS, [0, 2.4, -0.45]));
      P.push(part(box(2.0, 0.1, 1.5), '#3a3550', [0, 2.02, 0.95]));                      // открытый кузов пикапа
      P.push(part(box(1.5, 0.12, 0.3), DARK, [0, 2.86, -0.6]));                         // люстра на крыше
      for (i = 0; i < 4; i++) P.push(part(box(0.26, 0.22, 0.2), '#fff3a0', [-0.54 + i * 0.36, 3.0, -0.6]));
      P.push(part(box(2.24, 0.3, 0.3), '#3a3550', [0, 1.3, 1.84]));                      // задний бампер
      P.push(part(box(0.46, 0.22, 0.08), TAIL, [-0.74, 1.72, 1.77]));
      P.push(part(box(0.46, 0.22, 0.08), TAIL, [0.74, 1.72, 1.77]));
    } else if (kind === 'fire') {
      P.push(part(box(1.7, 0.3, 4.2), '#3a3550', [0, 0.6, 0]));
      P.push(part(box(2.1, 1.35, 3.0), c0, [0, 1.42, 0.55]));                            // кунг с отсеками
      P.push(part(box(2.14, 0.2, 3.04), '#ffffff', [0, 1.0, 0.55]));                     // белая полоса
      P.push(part(box(1.7, 1.0, 0.06), CHROME, [0, 1.5, 2.06], null, null, function (x, y) {   // шторка отсека
        return Math.floor((y - 0.9) * 9) % 2 ? '#aeb4c0' : CHROME; }));
      P.push(part(tbox(2.1, 1.3, 1.3, 0.92, 0.82), c0, [0, 1.35, -1.6]));                // кабина впереди
      P.push(part(box(1.7, 0.5, 0.06), GLASS, [0, 1.65, -2.2]));
      P.push(part(box(2.12, 0.4, 0.9), GLASS, [0, 1.62, -1.55]));
      P.push(part(cyl(0.34, 0.34, 1.2, 10), '#ffd23d', [0, 2.3, 1.55], [0, 0, Math.PI / 2]));   // катушка рукава
      for (i = -1; i <= 1; i += 2) P.push(part(box(0.1, 0.12, 3.9), CHROME, [i * 0.42, 2.34, 0.15]));   // лестница
      for (i = 0; i < 8; i++) P.push(part(box(0.84, 0.08, 0.08), CHROME, [0, 2.34, -1.6 + i * 0.5]));
      P.push(part(box(0.2, 0.3, 0.2), CHROME, [-0.42, 2.18, -1.2])); P.push(part(box(0.2, 0.3, 0.2), CHROME, [0.42, 2.18, -1.2]));
      P.push(part(box(2.2, 0.28, 0.3), '#3a3550', [0, 0.7, 2.12]));
      P.push(part(box(0.3, 0.42, 0.08), TAIL, [-0.86, 1.15, 2.07])); P.push(part(box(0.3, 0.42, 0.08), TAIL, [0.86, 1.15, 2.07]));
      P.push(part(box(1.2, 0.14, 0.34), DARK, [0, 2.06, -1.7]));                          // основание мигалки
    } else if (kind === 'race') {
      P.push(part(tbox(2.15, 0.55, 3.8, 0.86, 0.9), c0, [0, 0.62, 0]));                   // низкий клин
      P.push(part(box(0.55, 0.06, 3.5), c1, [0, 0.91, 0]));                               // гоночная полоса
      P.push(part(box(2.25, 0.2, 2.0), c1, [0, 0.5, 0.35]));                              // боковые понтоны
      P.push(part(tbox(1.15, 0.5, 1.4, 0.7, 0.7), '#3a4a66', [0, 1.12, -0.2]));           // тёмный колпак кабины
      P.push(part(box(0.9, 0.06, 0.06), GLASS, [0, 1.25, 0.32]));
      P.push(part(box(2.4, 0.1, 0.55), c1, [0, 1.48, 1.62]));                             // антикрыло
      P.push(part(box(0.08, 0.5, 0.66), c0, [-1.2, 1.3, 1.62])); P.push(part(box(0.08, 0.5, 0.66), c0, [1.2, 1.3, 1.62]));
      P.push(part(box(0.1, 0.55, 0.14), '#3a3550', [-0.55, 1.15, 1.62])); P.push(part(box(0.1, 0.55, 0.14), '#3a3550', [0.55, 1.15, 1.62]));
      P.push(part(cyl(0.12, 0.12, 0.3, 8), CHROME, [-0.32, 0.5, 1.95], [Math.PI / 2, 0, 0]));   // выхлопные трубы
      P.push(part(cyl(0.12, 0.12, 0.3, 8), CHROME, [0.32, 0.5, 1.95], [Math.PI / 2, 0, 0]));
      P.push(part(box(0.5, 0.14, 0.08), TAIL, [-0.72, 0.72, 1.86])); P.push(part(box(0.5, 0.14, 0.08), TAIL, [0.72, 0.72, 1.86]));
      P.push(part(box(1.9, 0.18, 0.2), '#3a3550', [0, 0.36, 1.84]));                     // диффузор
    } else {
      sedan(P, c0, c1, 0.5);
      if (kind === 'police') {
        P.push(part(box(1.3, 0.1, 0.4), DARK, [0, 1.5, 0.15]));                          // мигалка: тусклые плашки
        P.push(part(box(0.5, 0.18, 0.34), '#7a1620', [-0.36, 1.62, 0.15]));
        P.push(part(box(0.5, 0.18, 0.34), '#1d3a7a', [0.36, 1.62, 0.15]));
        P.push(part(box(2.0, 0.24, 1.4), '#ffffff', [0, 0.76, 0.1]));                    // белые двери на синей полосе
      }
    }
    return P;
  }
  /* где стоят яркие половинки мигалки; null — у машинки её нет */
  function beaconSpots(kind) {
    if (kind === 'police') return { a: [-0.36, 1.63, 0.15], b: [0.36, 1.63, 0.15], ca: '#ff3b3b', cb: '#3b8bff', s: [0.54, 0.2, 0.38] };
    if (kind === 'fire') return { a: [-0.34, 2.2, -1.7], b: [0.34, 2.2, -1.7], ca: '#3b8bff', cb: '#3b8bff', s: [0.44, 0.2, 0.36] };
    return null;
  }
  /* колесо с протектором: грани по кругу через одну темнее — вращение видно издалека */
  function wheelGeo(r, w, hub, n) {
    n = n || 12;
    return merge([part(cyl(r, r, w, n), DARK, null, [0, 0, Math.PI / 2], null, function (x, y, z) {
                    if (Math.abs(x) > w * 0.45) return '#4a4060';
                    return Math.floor((Math.atan2(y, z) + Math.PI) / (Math.PI * 2) * n) % 2 ? '#241b36' : '#3d3354'; }),
                  part(cyl(r * 0.52, r * 0.52, w + 0.04, 6), hub || CHROME, null, [0, 0, Math.PI / 2]),
                  part(cyl(r * 0.18, r * 0.18, w + 0.08, 6), '#5a4a55', null, [0, 0, Math.PI / 2])]);
  }
  function wheelSpots(kind) {
    if (kind === 'monster') return { r: 0.86, w: 0.8, hub: '#ffd23d', at: [[-1.22, 0.86, -1.15], [1.22, 0.86, -1.15], [-1.22, 0.86, 1.15], [1.22, 0.86, 1.15]] };
    if (kind === 'fire') return { r: 0.56, w: 0.5, at: [[-0.98, 0.56, -1.45], [0.98, 0.56, -1.45], [-0.98, 0.56, 1.3], [0.98, 0.56, 1.3]] };
    if (kind === 'race') return { r: 0.52, w: 0.62, hub: '#3a3550', at: [[-1.08, 0.5, -1.2], [1.08, 0.5, -1.2], [-1.1, 0.54, 1.15], [1.1, 0.54, 1.15]] };
    return { r: 0.48, w: 0.46, at: [[-0.98, 0.48, -1.1], [0.98, 0.48, -1.1], [-0.98, 0.48, 1.1], [0.98, 0.48, 1.1]] };
  }
  /* покраска из уроков (чёрная, красная, жёлтая) перекрашивает кузов, полоса — темнее него */
  var PAINT = { black: ['#2e2e3a', '#16161d'], red: ['#d62828', '#9d0208'], yellow: ['#f2c200', '#c99700'] };
  /* попутная машина: колёса вклеены в кузов, она не крутит их — один вызов отрисовки */
  function trafficGeo(col) {
    var P = carParts(col[0], col[1], ''), ws = wheelSpots('');
    for (var i = 0; i < 4; i++) {
      var a = ws.at[i];
      P.push(part(cyl(ws.r, ws.r, ws.w, 10), DARK, a, [0, 0, Math.PI / 2]));
    }
    return merge(P);
  }
  function starGeo() {
    var sh = new T3.Shape(), i;
    for (i = 0; i < 10; i++) {
      var a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.27 : 0.62;
      if (i) sh.lineTo(Math.cos(a) * r, Math.sin(a) * r); else sh.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    var ex = new T3.ExtrudeGeometry(sh, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 1 });
    ex.translate(0, 0, -0.1);
    return merge([part(ex, '#ffd23d')]);
  }
  /* Двускатная крыша: треугольник, вытянутый вдоль конька. Цилиндр из трёх граней ложился
     вершиной вбок — крыша выглядела висящим клином. */
  function roofGeo() {
    var sh = new T3.Shape(); sh.moveTo(-1.45, 0); sh.lineTo(1.45, 0); sh.lineTo(0, 1.15); sh.lineTo(-1.45, 0);
    var ex = new T3.ExtrudeGeometry(sh, { depth: 2.9, bevelEnabled: false }); ex.translate(0, 0, -1.45);
    return ex;
  }
  var BUILD = {
    star: starGeo,
    fuel: function () {
      return merge([part(box(0.8, 0.95, 0.45), '#e63946', [0, 0.48, 0]),
                    part(box(0.5, 0.12, 0.12), '#7a1620', [-0.05, 1.02, 0]),
                    part(cyl(0.09, 0.09, 0.2, 6), '#ffd23d', [0.26, 1.04, 0]),
                    part(box(0.82, 0.1, 0.47), '#ffffff', [0, 0.14, 0]),
                    /* лицо, как у канистры в поездке: это один и тот же предмет в обоих режимах */
                    part(ico(0.15, 1), '#ffffff', [-0.18, 0.62, 0.23]), part(ico(0.15, 1), '#ffffff', [0.18, 0.62, 0.23]),
                    part(ico(0.085, 1), '#3a8ee6', [-0.17, 0.61, 0.33]), part(ico(0.085, 1), '#3a8ee6', [0.17, 0.61, 0.33]),
                    part(ico(0.05, 1), '#1d1836', [-0.165, 0.605, 0.39]), part(ico(0.05, 1), '#1d1836', [0.165, 0.605, 0.39]),
                    part(new T3.TorusGeometry(0.13, 0.034, 5, 10, Math.PI), '#6b0d19', [0, 0.38, 0.235], [0, 0, Math.PI])]);
    },
    cone: function () {
      return merge([part(box(0.95, 0.08, 0.95), '#d1561a', [0, 0.04, 0]),
                    part(cone(0.42, 1.0, 8), '#ff7a1a', [0, 0.58, 0]),
                    part(cyl(0.25, 0.3, 0.2, 8), '#ffffff', [0, 0.55, 0])]);
    },
    ball: function () {
      return merge([part(ico(0.46, 1), '#e63946', [0, 0.46, 0], null, null, function (x, y) {
        var b = (y - 0.46) / 0.46; return Math.abs(b) < 0.25 ? '#ffffff' : b > 0 ? '#3b7bff' : '#e63946';
      })]);
    },
    haystack: function () {
      return merge([part(cyl(0.68, 0.68, 1.4, 10), '#f2c94c', [0, 0.68, 0], [0, 0, Math.PI / 2], null, function (x) {
        return Math.abs(x) > 0.66 ? '#d9a93a' : '#f2c94c';
      })]);
    },
    hedgehog: function () {                                   // колючий комок: иглы-конусы, светлая мордочка, большие глаза
      var Q = [part(ico(0.5, 1), '#7a4f35', [0, 0.4, -0.02], null, [1, 0.8, 1.2]),
               part(ico(0.3, 1), '#f2d2ae', [0, 0.32, 0.5], null, [1, 0.9, 1]),
               part(cone(0.12, 0.26, 6), '#f2d2ae', [0, 0.28, 0.82], [Math.PI / 2, 0, 0]),
               part(ico(0.075, 0), '#2b2140', [0, 0.28, 0.97]),
               part(ico(0.1, 1), '#ffffff', [-0.14, 0.46, 0.68]), part(ico(0.1, 1), '#ffffff', [0.14, 0.46, 0.68]),
               part(ico(0.055, 1), '#1d1836', [-0.14, 0.46, 0.76]), part(ico(0.055, 1), '#1d1836', [0.14, 0.46, 0.76]),
               part(ico(0.09, 0), '#7a4f35', [-0.26, 0.6, 0.42]), part(ico(0.09, 0), '#7a4f35', [0.26, 0.6, 0.42])], i, j;
      for (i = 0; i < 4; i++) for (j = -2; j <= 2; j++) {
        var az = j * 0.42, el = 0.25 + i * 0.3;                 // иглы веером по спине, остриём назад-вверх
        Q.push(part(cone(0.085, 0.34, 4), i % 2 ? '#5a3826' : '#8f6042',
                    [Math.sin(az) * 0.42 * Math.cos(el * 0.6), 0.42 + Math.sin(el) * 0.36, 0.25 - i * 0.24],
                    [-0.9 + i * 0.12, 0, -az * 0.9]));
      }
      return merge(Q);
    },
    balloon: function () {
      return merge([part(ico(0.5, 1), '#ff4d6d', [0, 0, 0], null, [1, 1.18, 1]),
                    part(cone(0.1, 0.16, 5), '#c9184a', [0, -0.64, 0], [Math.PI, 0, 0]),
                    part(cyl(0.015, 0.015, 1.3, 3), '#ffffff', [0, -1.35, 0])]);
    },
    tree: function () {
      return merge([part(cyl(0.22, 0.3, 1.6, 6), '#8a5a3c', [0, 0.8, 0]),
                    part(ico(1.35, 0), '#4caf50', [0, 2.5, 0]),
                    part(ico(0.9, 0), '#66c35a', [0.5, 3.2, 0.2])]);
    },
    house: function () {
      return merge([part(box(2.6, 2, 2.4), '#fff1d6', [0, 1, 0]),
                    part(roofGeo(), '#e63946', [0, 2, 0], [0, Math.PI / 2, 0]),
                    part(box(0.6, 1.0, 0.06), '#8a5a3c', [0.5, 0.5, 1.21]),
                    part(box(0.6, 0.55, 0.06), '#9fd8f5', [-0.6, 1.2, 1.21]),
                    part(box(0.3, 0.8, 0.3), '#7a4f35', [0.7, 3.2, -0.5])]);
    },
    bush: function () {
      return merge([part(ico(0.7, 0), '#3f9c4a', [0, 0.5, 0]),
                    part(ico(0.55, 0), '#57b85a', [0.6, 0.4, 0.2]),
                    part(ico(0.5, 0), '#4caf50', [-0.55, 0.38, 0.1])]);
    },
    flower: function () {
      var P = [];
      for (var i = 0; i < 3; i++) {
        var x = (i - 1) * 0.45, h = 0.55 + (i % 2) * 0.2, c = ['#ff4d6d', '#ffd23d', '#c77dff'][i];
        P.push(part(cyl(0.03, 0.03, h, 3), '#3f9c4a', [x, h / 2, 0]));
        P.push(part(ico(0.2, 0), c, [x, h, 0], null, [1, 0.5, 1]));
        P.push(part(ico(0.08, 0), '#fff3a0', [x, h + 0.08, 0.04]));
      }
      return merge(P);
    },
    cloud: function () {
      return merge([part(ico(1.6, 1), '#ffffff', [0, 0, 0]), part(ico(1.2, 1), '#ffffff', [1.5, -0.3, 0.2]),
                    part(ico(1.1, 1), '#ffffff', [-1.5, -0.35, 0]), part(ico(0.9, 1), '#f2f6fb', [0.4, 0.9, -0.3])]);
    },
    bird: function () {
      var wing = new T3.BufferGeometry();
      wing.setAttribute('position', new T3.BufferAttribute(new Float32Array([0, 0, -0.25, 0, 0, 0.25, 1.1, 0.25, 0.05,
                                                                              0, 0, 0.25, 0, 0, -0.25, -1.1, 0.25, 0.05]), 3));
      return merge([part(wing, '#2b2140'), part(ico(0.22, 0), '#3a3550', [0, 0, 0], null, [0.8, 0.7, 1.6])]);
    },
    sky_balloon: function () {
      return merge([part(ico(1.4, 1), '#ff7a1a', [0, 0, 0], null, [1, 1.15, 1], function (x) {
                      return (Math.floor((x + 2) * 1.6) % 2) ? '#ffd23d' : '#e63946'; }),
                    part(box(0.6, 0.5, 0.6), '#8a5a3c', [0, -2.4, 0]),
                    part(cyl(0.02, 0.02, 0.8, 3), '#5a4a55', [0, -1.9, 0])]);
    },
    snowman: function () {
      return merge([part(ico(0.7, 1), '#ffffff', [0, 0.65, 0]), part(ico(0.5, 1), '#ffffff', [0, 1.6, 0]),
                    part(ico(0.34, 1), '#ffffff', [0, 2.3, 0]), part(cone(0.07, 0.4, 5), '#ff7a1a', [0, 2.3, 0.45], [Math.PI / 2, 0, 0])]);
    }
  };
  /* Реквизит тем — самые частые предметы обочины. Животные и машины стоят боком к дороге
     головой к ней (справа зеркалятся), иначе сзади видна одна корма. */
  function animal(body, belly, head, legs, spots, wool) {
    var P = [];
    if (wool) {                                               // овечка — пушистые комки
      for (var i = 0; i < 6; i++) P.push(part(ico(0.42, 0), body, [-0.45 + (i % 3) * 0.42, 0.95 + (i < 3 ? 0 : 0.28), (i % 2 ? 0.16 : -0.16)]));
    } else {
      P.push(part(box(1.7, 0.8, 0.9), body, [0, 1.05, 0], null, null, spots ? function (x, y, z) {
        return hash(Math.floor(x * 2.2) * 7.1 + Math.floor(z * 2) * 3.3 + Math.floor(y * 2)) > 0.6 ? spots : body; } : null));
      P.push(part(box(1.5, 0.12, 0.8), belly, [0, 0.62, 0]));
    }
    for (var k = 0; k < 4; k++) P.push(part(box(0.2, 0.62, 0.2), legs, [(k < 2 ? -0.62 : 0.62), 0.32, (k % 2 ? 0.3 : -0.3)]));
    P.push(part(box(0.62, 0.55, 0.55), head, [1.08, 1.42, 0]));
    P.push(part(box(0.3, 0.3, 0.46), belly, [1.42, 1.3, 0]));                              // морда
    P.push(part(ico(0.07, 0), DARK, [1.3, 1.56, 0.2])); P.push(part(ico(0.07, 0), DARK, [1.3, 1.56, -0.2]));
    P.push(part(box(0.16, 0.12, 0.24), head, [0.9, 1.72, 0.32])); P.push(part(box(0.16, 0.12, 0.24), head, [0.9, 1.72, -0.32]));
    return P;
  }
  function vanGeo(c0, c1, len, tall, cross) {                 // автобус, скорая, мусоровоз — один кузов
    var P = [part(tbox(len, tall, 1.9, 0.98, 0.96), c0, [0, 0.55 + tall / 2, 0]),
             part(box(len + 0.04, 0.24, 1.94), c1, [0, 0.75, 0]),
             part(box(len * 0.8, 0.42, 1.94), GLASS, [-0.1, 0.55 + tall * 0.72, 0], null, null, function (x) {
               return Math.floor((x + len) * 1.4) % 3 === 0 ? c0 : GLASS; }),
             part(box(0.06, tall * 0.5, 1.5), GLASS, [len / 2 + 0.01, 0.55 + tall * 0.66, 0])];
    if (cross) { P.push(part(box(0.5, 0.14, 1.96), cross, [-0.4, 0.55 + tall * 0.4, 0])); P.push(part(box(0.14, 0.5, 1.96), cross, [-0.4, 0.55 + tall * 0.4, 0])); }
    for (var i = 0; i < 4; i++) P.push(part(cyl(0.42, 0.42, 0.3, 10), DARK, [(i < 2 ? -1 : 1) * len * 0.32, 0.42, (i % 2 ? 0.86 : -0.86)], [Math.PI / 2, 0, 0]));
    return P;
  }
  BUILD.cow = function () { return merge(animal('#ffffff', '#f4b6c2', '#ffffff', '#5a4a55', '#2b2140')); };
  BUILD.horse = function () { return merge(animal('#a0663a', '#7a4a2a', '#a0663a', '#5a3a22').concat([
                   part(box(0.2, 0.5, 0.16), '#3a2416', [0.7, 1.55, 0], [0, 0, -0.5]),          // грива
                   part(box(0.12, 0.6, 0.12), '#3a2416', [-0.92, 0.95, 0], [0, 0, -0.4])])); };   // хвост
  BUILD.sheep = function () { return merge(animal('#f7f4ee', '#3a3550', '#3a3550', '#3a3550', null, true)); };
  BUILD.fence = function () {
    var P = [];
    for (var i = 0; i < 4; i++) P.push(part(box(0.18, 1.1, 0.18), '#c98a54', [0, 0.55, -1.8 + i * 1.2]));
    P.push(part(box(0.1, 0.16, 3.8), '#e0a46a', [0, 0.85, 0])); P.push(part(box(0.1, 0.16, 3.8), '#e0a46a', [0, 0.45, 0]));
    return merge(P);
  };
  BUILD.windmill = function () {
    var P = [part(tbox(1.8, 4.2, 1.8, 0.6, 0.6), '#fff1d6', [0, 2.1, 0]), part(cone(1.0, 1.1, 8), '#e63946', [0, 4.75, 0]),
             part(box(0.5, 0.8, 0.06), '#8a5a3c', [0, 0.4, 0.92]), part(cyl(0.12, 0.12, 0.5, 6), '#5a4a55', [0, 4.1, 0.7], [Math.PI / 2, 0, 0])];
    for (var i = 0; i < 4; i++) {                             // крылья — крестом, лицом к дороге
      var a = i * Math.PI / 2 + 0.4;
      P.push(part(box(0.5, 2.3, 0.06), i % 2 ? '#ffffff' : '#c9d6e8', [Math.sin(a) * 1.2, 4.1 + Math.cos(a) * 1.2, 0.98], [0, 0, -a]));
    }
    return merge(P);
  };
  BUILD.tractor = function () {
    return merge([part(box(1.8, 0.7, 1.2), '#e63946', [0.2, 0.95, 0]), part(tbox(0.9, 1.0, 1.1, 0.9, 0.9), '#e63946', [-0.45, 1.8, 0]),
                  part(box(0.92, 0.5, 1.12), GLASS, [-0.45, 1.85, 0]), part(cyl(0.08, 0.08, 0.7, 6), '#3a3550', [0.8, 1.6, 0.3]),
                  part(cyl(0.85, 0.85, 0.4, 12), DARK, [-0.6, 0.85, 0.75], [Math.PI / 2, 0, 0]), part(cyl(0.85, 0.85, 0.4, 12), DARK, [-0.6, 0.85, -0.75], [Math.PI / 2, 0, 0]),
                  part(cyl(0.45, 0.45, 0.3, 10), DARK, [0.85, 0.45, 0.65], [Math.PI / 2, 0, 0]), part(cyl(0.45, 0.45, 0.3, 10), DARK, [0.85, 0.45, -0.65], [Math.PI / 2, 0, 0]),
                  part(cyl(0.4, 0.4, 0.44, 8), '#ffd23d', [-0.6, 0.85, 0], [Math.PI / 2, 0, 0])]);
  };
  BUILD.bus = function () { return merge(vanGeo('#ffcf3d', '#e0691f', 4.4, 1.6)); };
  BUILD.ambulance = function () { return merge(vanGeo('#ffffff', '#e63946', 3.0, 1.5, '#e63946')); };
  BUILD.garbage = function () { return merge(vanGeo('#4caf50', '#2f7a4c', 3.4, 1.7)); };
  BUILD.loc_umbrella = function () {
    return merge([part(cyl(0.05, 0.05, 2.4, 5), '#ffffff', [0, 1.2, 0]), part(cone(1.5, 0.6, 8), '#ff4d6d', [0, 2.5, 0], null, null, function (x, y, z) {
                    return Math.floor((Math.atan2(z, x) + Math.PI) / (Math.PI / 4)) % 2 ? '#ffffff' : '#ff4d6d'; }),
                  part(box(1.0, 0.1, 1.8), '#4fc3f7', [0.8, 0.05, 0])]);
  };
  BUILD.loc_rocket = function () {
    return merge([part(cyl(0.6, 0.6, 3.2, 8), '#f2f6fb', [0, 2.2, 0]), part(cone(0.6, 1.2, 8), '#e63946', [0, 4.4, 0]),
                  part(ico(0.28, 0), '#4fc3f7', [0, 2.9, 0.55]), part(box(0.1, 1.0, 0.9), '#e63946', [0.6, 0.9, 0]),
                  part(box(0.1, 1.0, 0.9), '#e63946', [-0.6, 0.9, 0]), part(box(0.9, 1.0, 0.1), '#e63946', [0, 0.9, 0.6])]);
  };
  BUILD.chest = function () {
    return merge([part(box(1.2, 0.7, 0.8), '#8a5a3c', [0, 0.35, 0]), part(cyl(0.4, 0.4, 1.2, 8, 1), '#a0663a', [0, 0.7, 0], [0, 0, Math.PI / 2]),
                  part(box(0.16, 1.16, 0.84), '#ffd23d', [0.3, 0.55, 0]), part(box(0.16, 1.16, 0.84), '#ffd23d', [-0.3, 0.55, 0])]);
  };
  var ALIAS = { daisies: 'flower', loc_snowman: 'snowman', loc_fir: 'pine', loc_palm: 'palm', loc_rock: 'rock',
                loc_jungle: 'tree', loc_tower: 'bld', loc_shop: 'house',
                excavator: 'tractor', tow: 'garbage', master: 'house' };
  /* Пейзаж вдоль дороги: стоит по сетке мира, геймплея не касается. Это и даёт живую обочину —
     игровых предметов обочины на экране всего два-три. */
  var SCEN = {
    rtree: function () { return BUILD.tree(); },
    pine: function () {
      return merge([part(cyl(0.2, 0.25, 1, 5), '#7a4f35', [0, 0.5, 0]), part(cone(1.3, 2.2, 7), '#2f8f4e', [0, 1.9, 0]),
                    part(cone(0.95, 1.7, 7), '#3aa35a', [0, 3.0, 0])]);
    },
    spine: function () {
      return merge([part(cyl(0.2, 0.25, 1, 5), '#7a4f35', [0, 0.5, 0]), part(cone(1.3, 2.2, 7), '#2f7a4c', [0, 1.9, 0], null, null,
                    function (x, y) { return y > 2.3 ? '#ffffff' : '#2f7a4c'; }), part(cone(0.9, 1.6, 7), '#ffffff', [0, 3.0, 0])]);
    },
    bush: function () { return BUILD.bush(); },
    house: function () { return BUILD.house(); },
    bld: function () {
      return merge([part(box(4, 9, 4), '#c9d6e8', [0, 4.5, 0], null, null, function (x, y) {
        return (Math.floor(y * 0.9) % 2) ? '#9fd8f5' : '#c9d6e8'; }), part(box(4.2, 0.4, 4.2), '#8f9bb0', [0, 9.1, 0])]);
    },
    palm: function () {
      var P = [part(cyl(0.18, 0.28, 4, 6), '#a67c52', [0, 2, 0], [0, 0, 0.12])];
      for (var i = 0; i < 6; i++) {
        var a = i * Math.PI / 3;
        P.push(part(box(2.2, 0.08, 0.6), '#3aa35a', [Math.cos(a) * 1.0 + 0.24, 4.0, Math.sin(a) * 1.0], [0, -a, -0.35]));
      }
      return merge(P);
    },
    rock: function () { return merge([part(ico(1, 0), '#9a8f86', [0, 0.5, 0], null, [1.3, 0.8, 1])]); },
    crystal: function () {
      return merge([part(cone(0.6, 2.6, 5), '#b388ff', [0, 1.3, 0]), part(cone(0.4, 1.6, 5), '#7c4dff', [0.7, 0.8, 0.2], [0, 0, -0.3])]);
    },
    cactus: function () {
      return merge([part(cyl(0.35, 0.4, 3, 6), '#4caf50', [0, 1.5, 0]), part(cyl(0.22, 0.22, 1.2, 6), '#4caf50', [0.6, 1.8, 0]),
                    part(cyl(0.22, 0.22, 0.9, 6), '#4caf50', [-0.6, 2.2, 0])]);
    },
    flowerp: function () { return BUILD.flower(); }
  };
  var SCEN_BY = { 'деревня': ['rtree', 'rtree', 'pine', 'bush', 'house', 'bush'], 'город': ['bld', 'bld', 'rtree', 'bush'],
                  'пляж': ['palm', 'palm', 'bush', 'rock'], 'джунгли': ['palm', 'rtree', 'rtree', 'bush'],
                  'закат': ['rtree', 'pine', 'bush', 'house'], 'космос': ['rock', 'rock', 'crystal'],
                  'зима': ['spine', 'spine', 'rock', 'snowman'], 'луг': ['rtree', 'bush', 'flowerp', 'bush'],
                  'пустыня': ['cactus', 'rock', 'rock'] };
  SCEN.snowman = function () { return BUILD.snowman(); };
  var SCEN_N = 48;                                         // запас экземпляров на вид пейзажа

  function haloTex(T) {
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,240,170,0.95)'); gr.addColorStop(0.35, 'rgba(255,210,60,0.45)'); gr.addColorStop(1, 'rgba(255,200,40,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    return new T.CanvasTexture(c);
  }
  var haloIM, streakIM, HALO_N = 16, STREAK_N = 28, streakA = 0;
  function mixHex(a, b, k) { return typeof mix === 'function' ? mix(a, b, k) : a; }

  /* ════════ Постройка сцены (один раз) ════════ */
  function build() {
    var T = T3;
    _m = new T.Matrix4(); _q = new T.Quaternion(); _e = new T.Euler(); _p = new T.Vector3(); _s = new T.Vector3(); _c = new T.Color();
    scene = new T.Scene();
    fog = new T.Fog(0xffffff, 10, 100); scene.fog = fog;
    cam = new T.PerspectiveCamera(56, 1, 0.3, 900);
    hemi = new T.HemisphereLight(0xffffff, 0x88aa66, 1.8); scene.add(hemi);
    sun = new T.DirectionalLight(0xfff4e0, 2.6);           // сбоку-сверху: грани читаются разной яркостью
    sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    var sc = sun.shadow.camera; sc.left = -5; sc.right = 5; sc.top = 5; sc.bottom = -5;   // монстр-трак выше и шире
    sc.near = 1; sc.far = 30;
    sun.shadow.bias = -0.002;
    scene.add(sun); scene.add(sun.target);

    mats.v = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    mats.star = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: 0xffa000, emissiveIntensity: 0.55, fog: false });
    mats.car = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: 0xffffff, emissiveIntensity: 0 });
    mats.road = new T.MeshLambertMaterial({ color: 0x5d6472, flatShading: true });
    mats.grass = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    mats.white = new T.MeshLambertMaterial({ color: 0xf7f7f2 });
    mats.hills = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false });
    /* Небо — шейдер градиента с солнцем и ореолом (порт environment.js turbo-kart-rally, MIT):
       низ = цвет тумана, так дорога уходит в дымку без шва; солнце не отдельный меш, а пятно в шейдере. */
    mats.sky = new T.ShaderMaterial({
      uniforms: { uTop: { value: new T.Color() }, uMid: { value: new T.Color() }, uLow: { value: new T.Color() },
                  uSunDir: { value: new T.Vector3(-128, 122, -640).normalize() }, uSunCol: { value: new T.Color(0xfff3b8) },
                  uSunK: { value: 1 }, uHalo: { value: L3.sunHalo } },
      vertexShader: 'varying vec3 vDir;\nvoid main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uLow; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uSunK; uniform float uHalo;\n' +
        'varying vec3 vDir;\nvoid main(){ vec3 d = normalize(vDir); float y = d.y;\n' +
        ' vec3 col = mix(uLow, uMid, smoothstep(0.0, 0.25, y)); col = mix(col, uTop, pow(smoothstep(0.25, 0.8, y), 0.75));\n' +
        ' float sd = max(dot(d, uSunDir), 0.0);\n' +
        ' col += uSunCol * uSunK * uHalo * (pow(sd, 60.0) + pow(sd, 6.0) * 0.27);\n' +
        ' gl_FragColor = vec4(min(col, vec3(1.0)), 1.0);\n#include <colorspace_fragment>\n}',
      side: T.BackSide, depthWrite: false, fog: false, toneMapped: false });
    mats.far = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false });
    mats.ridge = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false, side: T.DoubleSide });
    /* предметы игры — без тумана: звезду и конус ребёнок должен видеть с самого горизонта */
    mats.vg = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false });
    mats.beacon = new T.MeshBasicMaterial({ vertexColors: true, fog: false });
    mats.halo = new T.MeshBasicMaterial({ map: haloTex(T), transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending });
    mats.streak = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: false });
    mats.shadow = new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.26, depthWrite: false,
                                            polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });

    buildRoad();
    buildSky();
    var sg = new T.CircleGeometry(1, 14); sg.rotateX(-Math.PI / 2);
    shadowIM = new T.InstancedMesh(sg, mats.shadow, 64); shadowIM.frustumCulled = false; shadowIM.renderOrder = 1;
    scene.add(shadowIM);
    /* сияние звёзд — плашки лицом к камере одним вызовом; скоростные штрихи — тоже одним */
    haloIM = new T.InstancedMesh(new T.PlaneGeometry(1, 1), mats.halo, HALO_N); haloIM.frustumCulled = false; haloIM.renderOrder = 2; haloIM.count = 0;
    scene.add(haloIM);
    var sgeo = new T.BoxGeometry(0.07, 0.07, 1);
    streakIM = new T.InstancedMesh(sgeo, mats.streak, STREAK_N); streakIM.frustumCulled = false; streakIM.count = 0; streakIM.renderOrder = 2;
    scene.add(streakIM);
    for (var k in SCEN) {
      var im = new T.InstancedMesh(SCEN[k](), mats.v, SCEN_N);
      im.frustumCulled = false; im.count = 0; im.visible = false;
      _c.setRGB(1, 1, 1); for (var i = 0; i < SCEN_N; i++) im.setColorAt(i, _c);   // заводим instanceColor сразу
      scen[k] = im; scene.add(im);
    }
  }

  /* Дорога, бордюр, разметка и трава пересобираются каждый кадр в одни и те же буферы. */
  var Z0 = -0.25, Z1 = 1.4, STEP = 0.02, ROWS = Math.ceil((Z1 - Z0) / STEP) + 2;
  var COLS = [-140, -80, -46, -26, -15, -9, -1, 1, 9, 15, 26, 46, 80, 140];   // ±1 — край у бордюра
  var rowX, rowY, rowZ, rowRX, rowRZ, rowG, CO = 0.95, CURB_P = new Float32Array(10), shC = null;
  function quadIndex(n) {
    var ix = new Uint32Array(n * 6);
    for (var i = 0; i < n; i++) { var v = i * 4, o = i * 6; ix[o] = v; ix[o + 1] = v + 1; ix[o + 2] = v + 2; ix[o + 3] = v + 1; ix[o + 4] = v + 3; ix[o + 5] = v + 2; }
    return ix;
  }
  function dyn(nv, idx, withColor) {
    var T = T3, g2 = new T.BufferGeometry();
    var pa = new T.BufferAttribute(new Float32Array(nv * 3), 3); pa.setUsage(T.DynamicDrawUsage);
    g2.setAttribute('position', pa);
    var na = new Float32Array(nv * 3); for (var i = 1; i < na.length; i += 3) na[i] = 1;
    g2.setAttribute('normal', new T.BufferAttribute(na, 3));
    if (withColor) { var ca = new T.BufferAttribute(new Float32Array(nv * 3), 3); ca.setUsage(T.DynamicDrawUsage); g2.setAttribute('color', ca); }
    g2.setIndex(new T.BufferAttribute(idx, 1));
    return g2;
  }
  function buildRoad() {
    var T = T3, r, c;
    rowX = new Float32Array(ROWS); rowY = new Float32Array(ROWS); rowZ = new Float32Array(ROWS);
    rowRX = new Float32Array(ROWS); rowRZ = new Float32Array(ROWS); rowG = new Float64Array(ROWS);
    // асфальт: две вершины на ряд
    var ri = [];
    for (r = 0; r < ROWS - 1; r++) { var a = r * 2; ri.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    road.asph = new T.Mesh(dyn(ROWS * 2, new Uint32Array(ri)), mats.road);
    // трава: сетка ROWS × COLS
    var gi = [], nc = COLS.length;
    for (r = 0; r < ROWS - 1; r++) for (c = 0; c < nc - 1; c++) {
      if (c === 6) continue;                                // под дорогой травы нет
      var v = r * nc + c; gi.push(v, v + 1, v + nc, v + 1, v + nc + 1, v + nc);
    }
    road.grass = new T.Mesh(dyn(ROWS * nc, new Uint32Array(gi), true), mats.grass);
    road.curbN = (ROWS - 1) * 2 * 4;                        // на сторону: подъём, верх, скат бордюра и обочина
    road.curb = new T.Mesh(dyn(road.curbN * 4, quadIndex(road.curbN), true), mats.v);
    road.markN = (ROWS - 1) * 4;
    road.mark = new T.Mesh(dyn(road.markN * 4, quadIndex(road.markN)), mats.white);
    [road.asph, road.grass, road.curb, road.mark].forEach(function (m) { m.frustumCulled = false; scene.add(m); });
    road.asph.receiveShadow = true; road.curb.receiveShadow = true; road.mark.receiveShadow = true; road.grass.receiveShadow = true;
  }
  function buildSky() {
    var T = T3;
    road.sky = new T.Mesh(new T.SphereGeometry(800, 32, 16), mats.sky); road.sky.frustumCulled = false; road.sky.renderOrder = -2;
    scene.add(road.sky);
    /* Солнце с лицом — то же, что в поездке; ореол вокруг него рисует шейдер неба. */
    mats.sun = new T.SpriteMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false });
    road.sun = new T.Sprite(mats.sun); road.sun.renderOrder = -1; road.sun.visible = false; road.sky.add(road.sun);
    /* Дальние горы — три гряды друг за другом, у каждой пика плечи и шапка. Дальняя гряда
       выше и глубже в дымке — так горизонт читается слоями, а не одним рядом пирамид.
       Цвет — по темам в updTheme(): на грань хранится гряда и «шапка ли это». */
    var LAY = [{ r: 470, n: 30, h: 26 }, { r: 600, n: 24, h: 44 }, { r: 740, n: 20, h: 70 }];
    var vs = [], fl = [], L, i, sd;
    function tri(ax, ay, az, bx, by, bz, cx, cy, cz, lay, cap) { vs.push(ax, ay, az, bx, by, bz, cx, cy, cz); fl.push(lay, cap); }
    function at(a, r) { return [Math.cos(a) * r, Math.sin(a) * r]; }
    for (L = 0; L < 3; L++) {
      var ly = LAY[L], n = ly.n, step = Math.PI * 2 / n;
      for (i = 0; i < n; i++) {
        var a0 = (i + 0.3 * hash(i * 3.1 + L)) * step, a1 = (i + 1 + 0.3 * hash((i + 1) % n * 3.1 + L)) * step;
        var ap = (a0 + a1) / 2 + (hash(i * 7.7 + L * 5) - 0.5) * step * 0.4, rr = ly.r + 30 * (hash(i * 1.9 + L * 2) - 0.5);
        var hp = ly.h * (0.55 + 0.9 * hash(i * 5.3 + L * 11)), hv0 = hp * 0.22, hv1 = hp * 0.22, yb = -14;
        var V0 = at(a0, rr), V1 = at(a1, rr), PK = at(ap, rr - 10), B = at(ap, rr);
        var S0 = at(ap - (ap - a0) * 0.55, rr - 22), S1 = at(ap + (a1 - ap) * 0.5, rr - 16), hs0 = hp * 0.55, hs1 = hp * 0.5;
        var kc = 0.62, C0 = [S0[0] + (PK[0] - S0[0]) * kc, S0[1] + (PK[1] - S0[1]) * kc], C1 = [S1[0] + (PK[0] - S1[0]) * kc, S1[1] + (PK[1] - S1[1]) * kc];
        var hc0 = hs0 + (hp - hs0) * kc, hc1 = hs1 + (hp - hs1) * kc;
        tri(V0[0], yb, V0[1], V0[0], hv0, V0[1], S0[0], hs0, S0[1], L, 0);
        tri(V0[0], yb, V0[1], S0[0], hs0, S0[1], B[0], yb, B[1], L, 0);
        tri(B[0], yb, B[1], S0[0], hs0, S0[1], C0[0], hc0, C0[1], L, 0);
        tri(B[0], yb, B[1], C0[0], hc0, C0[1], C1[0], hc1, C1[1], L, 0);
        tri(C0[0], hc0, C0[1], PK[0], hp, PK[1], C1[0], hc1, C1[1], L, 1);              // шапка
        tri(B[0], yb, B[1], C1[0], hc1, C1[1], S1[0], hs1, S1[1], L, 0);
        tri(B[0], yb, B[1], S1[0], hs1, S1[1], V1[0], yb, V1[1], L, 0);
        tri(V1[0], yb, V1[1], S1[0], hs1, S1[1], V1[0], hv1, V1[1], L, 0);
      }
    }
    var hg = new T.BufferGeometry();
    hg.setAttribute('position', new T.BufferAttribute(new Float32Array(vs), 3));
    hg.setAttribute('color', new T.BufferAttribute(new Float32Array(vs.length), 3));
    hg.computeVertexNormals();
    road.ridgeF = fl;
    road.hills = new T.Mesh(hg, mats.ridge); road.hills.frustumCulled = false; road.hills.renderOrder = -1;
    scene.add(road.hills);
    var C = [];
    for (i = 0; i < 9; i++) {
      var b = -0.9 + i * 0.22 + 0.05 * Math.sin(i * 3), d = 620;
      C.push(part(BUILD.cloud(), '#ffffff', [Math.sin(b) * d, 70 + 30 * Math.abs(Math.sin(i * 2.1)), -Math.cos(b) * d], null, [7, 4, 5]));
    }
    mats.cloud = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false, emissive: '#a9c2e6', emissiveIntensity: 0.6 });   // низ облака — голубоватый, а не зелёный от травы
    road.clouds = new T.Mesh(merge(C), mats.cloud); road.clouds.frustumCulled = false; road.clouds.renderOrder = -1;
    scene.add(road.clouds);
  }

  /* ── форма дороги в метрах относительно машинки ── */
  function rX(zz) { return (curveAt(ln.wz + zz) - curveAt(ln.wz)) / S * L3.curveK; }
  function rY(zz) { return (hillAt(ln.wz + zz) - hillAt(ln.wz)) / S * L3.hillK; }
  var RA = { x: 0, y: 0, z: 0, rx: 1, rz: 0, yaw: 0 };
  function roadAt(zz, out) {
    var x = rX(zz), d = 0.01, sx = (rX(zz + d) - rX(zz - d)) / (2 * d * L3.depth), l = Math.sqrt(1 + sx * sx);
    out.x = x; out.y = rY(zz); out.z = -zz * L3.depth; out.rx = 1 / l; out.rz = sx / l; out.yaw = -Math.atan(sx);
    return out;
  }
  /* высота травы по сторонам: холмы растут от обочины наружу, привязаны к миру, а не к камере */
  function sideH(wzA, lat) {
    var a = Math.abs(lat), k = clamp((a - 14) / 40, 0, 1);
    if (k <= 0) return -0.06;
    return -0.06 + k * L3.sideHill * (0.55 + 0.45 * Math.sin(wzA * 7.3 + lat * 0.09) * Math.cos(wzA * 3.1 - lat * 0.05));
  }
  function hash(n) { var s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }

  function updRoad() {
    var D = L3.depth, Rw = L3.road, laneW = Rw * LN.laneK, g0 = Math.floor((ln.wz + Z0) / STEP), r, c, i;
    for (r = 0; r < ROWS; r++) {
      var gi = g0 + r, zz = gi * STEP - ln.wz;
      roadAt(zz, RA);
      rowX[r] = RA.x; rowY[r] = RA.y; rowZ[r] = RA.z; rowRX[r] = RA.rx; rowRZ[r] = RA.rz; rowG[r] = gi;
    }
    var ap = road.asph.geometry.attributes.position, a = ap.array;
    for (r = 0; r < ROWS; r++) {
      var o = r * 6;
      a[o] = rowX[r] - rowRX[r] * Rw; a[o + 1] = rowY[r]; a[o + 2] = rowZ[r] - rowRZ[r] * Rw;
      a[o + 3] = rowX[r] + rowRX[r] * Rw; a[o + 4] = rowY[r]; a[o + 5] = rowZ[r] + rowRZ[r] * Rw;
    }
    ap.needsUpdate = true;
    // трава
    var gp = road.grass.geometry.attributes.position, gcol = road.grass.geometry.attributes.color, ga = gp.array, gc = gcol.array, nc = COLS.length;
    for (r = 0; r < ROWS; r++) for (c = 0; c < nc; c++) {
      var lat = COLS[c] < 0 ? COLS[c] - Rw : COLS[c] + Rw, q = (r * nc + c) * 3;
      if (c === 6) lat = -Rw - CO - L3.shoulder; if (c === 7) lat = Rw + CO + L3.shoulder;   // трава начинается за обочиной
      ga[q] = rowX[r] + rowRX[r] * lat; ga[q + 1] = rowY[r] + sideH(rowG[r] * STEP, lat); ga[q + 2] = rowZ[r] + rowRZ[r] * lat;
      var v = 0.86 + 0.2 * hash(rowG[r] * 0.37 + c * 13.1);  // пятна травы — тоже по сетке мира
      gc[q] = v; gc[q + 1] = v; gc[q + 2] = v;
    }
    gp.needsUpdate = true; gcol.needsUpdate = true;
    /* Бордюр — сечение ломаной, как extrude() в track.js turbo-kart-rally (MIT): подъём от асфальта,
       плоский верх, скат наружу, за ним обочина до травы. Красно-белые полосы — только там, где дорога
       заметно гнётся (кривизна > L3.curbK, считается по сетке мира — не мерцает); на прямой — светлая кромка. */
    var cp = road.curb.geometry.attributes.position, cc = road.curb.geometry.attributes.color, ca = cp.array, cl = cc.array, n = 0;
    var ch = L3.curbH, e = 0.05, ed = e * D, P = CURB_P;
    P[0] = Rw - 0.05; P[1] = 0; P[2] = Rw + 0.1; P[3] = ch; P[4] = Rw + CO - 0.2; P[5] = ch; P[6] = Rw + CO; P[7] = -0.03;
    P[8] = Rw + CO + L3.shoulder; P[9] = -0.06;
    for (r = 0; r < ROWS - 1; r++) {
      var zz = rowG[r] * STEP - ln.wz, kv = Math.abs(rX(zz + e) - 2 * rX(zz) + rX(zz - e)) / (ed * ed);
      var bend = kv > L3.curbK, red = bend && Math.floor(rowG[r] / 2) % 2 === 0;
      var cr = red ? 0.80 : 0.93, cg = red ? 0.05 : 0.90, cb = red ? 0.03 : 0.85;
      if (!bend) { cr = 0.86; cg = 0.86; cb = 0.84; }
      for (var sd = -1; sd <= 1; sd += 2) for (var j = 0; j < 4; j++) {
        var l0 = P[j * 2] * sd, d0 = P[j * 2 + 1], l1 = P[j * 2 + 2] * sd, d1 = P[j * 2 + 3];
        if (sd < 0) quadP(ca, n, r, l1, d1, l0, d0); else quadP(ca, n, r, l0, d0, l1, d1);   // слева направо, иначе грань смотрит вниз
        var k0 = j === 3 ? shC.r : j === 2 ? cr * 0.8 : cr, k1 = j === 3 ? shC.g : j === 2 ? cg * 0.8 : cg, k2 = j === 3 ? shC.b : j === 2 ? cb * 0.8 : cb;
        for (i = 0; i < 4; i++) { var w3 = (n * 4 + i) * 3; cl[w3] = k0; cl[w3 + 1] = k1; cl[w3 + 2] = k2; }
        n++;
      }
    }
    cp.needsUpdate = true; cc.needsUpdate = true;
    // разметка: кромка сплошная, между рядами пунктир 2 через 2
    var mp = road.mark.geometry.attributes.position, ma = mp.array; n = 0;
    for (r = 0; r < ROWS - 1; r++) {
      quad(ma, n++, r, -Rw + 0.35, -Rw + 0.6, 0.03);
      quad(ma, n++, r, Rw - 0.6, Rw - 0.35, 0.03);
      var on = (rowG[r] % 4 + 4) % 4 < 2;
      for (sd = -1; sd <= 1; sd += 2) {
        if (on) quad(ma, n, r, sd * laneW * 0.5 - 0.14, sd * laneW * 0.5 + 0.14, 0.03);
        else for (i = 0; i < 12; i++) ma[n * 12 + i] = 0;  // пустая плашка — вырожденный квадрат
        n++;
      }
    }
    mp.needsUpdate = true;
  }
  function quadP(arr, n, r, l0, d0, l1, d1) {               // плашка с разной высотой краёв (скат бордюра)
    var o = n * 12, r2 = r + 1;
    arr[o] = rowX[r] + rowRX[r] * l0;  arr[o + 1] = rowY[r] + d0;  arr[o + 2] = rowZ[r] + rowRZ[r] * l0;
    arr[o + 3] = rowX[r] + rowRX[r] * l1; arr[o + 4] = rowY[r] + d1; arr[o + 5] = rowZ[r] + rowRZ[r] * l1;
    arr[o + 6] = rowX[r2] + rowRX[r2] * l0; arr[o + 7] = rowY[r2] + d0; arr[o + 8] = rowZ[r2] + rowRZ[r2] * l0;
    arr[o + 9] = rowX[r2] + rowRX[r2] * l1; arr[o + 10] = rowY[r2] + d1; arr[o + 11] = rowZ[r2] + rowRZ[r2] * l1;
  }
  function quad(arr, n, r, l0, l1, dy) {
    var o = n * 12, r2 = r + 1;
    arr[o] = rowX[r] + rowRX[r] * l0;  arr[o + 1] = rowY[r] + dy;  arr[o + 2] = rowZ[r] + rowRZ[r] * l0;
    arr[o + 3] = rowX[r] + rowRX[r] * l1; arr[o + 4] = rowY[r] + dy; arr[o + 5] = rowZ[r] + rowRZ[r] * l1;
    arr[o + 6] = rowX[r2] + rowRX[r2] * l0; arr[o + 7] = rowY[r2] + dy; arr[o + 8] = rowZ[r2] + rowRZ[r2] * l0;
    arr[o + 9] = rowX[r2] + rowRX[r2] * l1; arr[o + 10] = rowY[r2] + dy; arr[o + 11] = rowZ[r2] + rowRZ[r2] * l1;
  }

  /* ── цвета темы: пересчитываются только при смене объекта палитры ── */
  var _c2, _cT, _cM, _cL, _cB, _cH, _cS;
  /* какие горы у темы: высота гряд и снег на шапках (у космоса — камень без снега) */
  var FAR_K = { peaks: [1.35, 1], forest: [1, 0.5], jungle: [0.85, 0], sea: [0.5, 0], dunes: [0.45, 0], city: [0.75, 0] };
  function updTheme() {
    var th = TH();
    if (th === thRef) return;
    thRef = th;
    var T = T3;
    if (!_c2) { _c2 = new T.Color(); _cT = new T.Color(); _cM = new T.Color(); _cL = new T.Color(); _cB = new T.Color(); _cH = new T.Color(); _cS = new T.Color(); }
    fog.color.set(th.sky[2]);
    R.setClearColor(fog.color);
    mats.road.color.set(th.road[0]);
    mats.grass.color.set(th.grass);
    hemi.color.set(th.sky[1]); hemi.groundColor.set(mix(th.grass, '#e2cdb4', 0.5));
    var low = _cL.set(th.sky[2]), su = mats.sky.uniforms, i;
    su.uTop.value.set(th.sky[0]); su.uMid.value.set(th.sky[1]); su.uLow.value.copy(low); su.uSunK.value = th.sun ? 1 : 0; sunOn = !!th.sun;
    /* обочина — между травой и асфальтом темы, чуть светлее: гравий, а не продолжение газона */
    shC = shC || new T.Color(); shC.set(th.grass).lerp(_c2.set(th.road[0]), 0.45).lerp(_c2.set('#e8dcc0'), 0.3);
    /* Горы: ближняя гряда — цвет склона темы, дальние светлее и глубже в дымке горизонта;
       шапки — снег (с отсветом неба) там, где тема снежная, иначе просто светлая вершина. */
    var fk = FAR_K[th.far] || FAR_K.forest, snow = th.name === 'космос' ? 0 : (th.snow ? 1 : fk[1]);
    road.hills.scale.y = fk[0];
    var hc = road.hills.geometry.attributes.color, base = _cB.set(th.h2), hi = _cH.set(th.h1), F = road.ridgeF;
    _cS.set('#ffffff').lerp(low, 0.25);
    for (i = 0; i < hc.count; i += 3) {
      var f = i / 3, lay = F[f * 2], cap = F[f * 2 + 1];
      var isSnow = cap && snow >= 1 - lay * 0.5 + 0.01;
      if (isSnow) _c2.copy(_cS); else _c2.copy(base).lerp(hi, lay * 0.4 + cap * 0.35);
      _c2.lerp(low, isSnow ? 0.08 : 0.18 + lay * 0.22);
      for (var v = 0; v < 3; v++) hc.setXYZ(i + v, _c2.r, _c2.g, _c2.b);
    }
    hc.needsUpdate = true;
    /* Пейзаж новой темы не подменяется весь разом: он начинается от горизонта и
       подъезжает к машинке вместе с дорогой, старый уезжает назад сам. */
    var nk = SCEN_BY[th.name] || ['rtree', 'bush'];
    if (!scenInit) { scenInit = true; prevKinds = scenKinds = nk; switchWz = -1e9; }
    else if (nk !== scenKinds) { prevKinds = scenKinds; scenKinds = nk; switchWz = ln.wz + Z1 - 0.08; }
  }
  var scenKinds = ['rtree', 'bush'], prevKinds = scenKinds, switchWz = -1e9, scenInit = false;

  /* ── пулы мешей по виду предмета: в кадре ничего не создаётся, кроме роста пула ── */
  function geoFor(key) {
    var pl = pools[key];
    if (pl) return pl;
    var geo, mat = mats.v;
    if (key.indexOf('auto') === 0) geo = trafficGeo(TRAFFIC[+key.slice(4)] || TRAFFIC[0]);
    else if (BUILD[key]) geo = BUILD[key]();
    else if (SCEN[key]) geo = SCEN[key]();
    else geo = BUILD.bush();
    if (key === 'star') mat = mats.star;
    else if (GAMEK[key] || key.indexOf('auto') === 0) mat = mats.vg;
    pl = pools[key] = { geo: geo, mat: mat, list: [], used: 0 };
    return pl;
  }
  function take(key) {
    var pl = geoFor(key), m = pl.list[pl.used];
    if (!m) { m = new T3.Mesh(pl.geo, pl.mat); m.frustumCulled = false; scene.add(m); pl.list.push(m); }
    pl.used++; m.visible = true;
    return m;
  }
  function keyOf(o) {
    if (o.slow) { var ix = TRAFFIC.indexOf(o.col); return 'auto' + (ix < 0 ? 0 : ix); }
    if (o.sky) return o.t === 'balloon' ? 'sky_balloon' : o.t === 'bird' ? 'bird' : 'cloud';
    var t = ALIAS[o.t] || o.t;
    return BUILD[t] || SCEN[t] ? t : 'bush';
  }
  var GAMEK = { fuel: 1, cone: 1, ball: 1, haystack: 1, hedgehog: 1, balloon: 1 };
  var SHR = { cow: 1.2, horse: 1.2, sheep: 0.9, tractor: 1.4, bus: 2.2, ambulance: 1.7, garbage: 1.9, windmill: 1.3,
              loc_umbrella: 0.6, loc_rocket: 0.9, chest: 0.8, fence: 0.4, star: 0.5, fuel: 0.55, cone: 0.6, ball: 0.5, haystack: 0.95, hedgehog: 0.55, balloon: 0.35, tree: 1.4,
              house: 2.0, bush: 1.1, flower: 0.6, auto: 1.5, snowman: 0.8, palm: 1.2, rock: 1.1, pine: 1.2, bld: 2.6 };
  var nSh = 0, _sm, nHalo = 0;
  function shadowAt(x, y, z, r) {
    if (nSh >= 64) return;
    _sm.makeScale(r, 1, r * 0.8); _sm.setPosition(x, y + 0.05, z);
    shadowIM.setMatrixAt(nSh++, _sm);
  }

  function updObjs() {
    var D = L3.depth, laneW = L3.road * LN.laneK, i, k;
    for (k in pools) pools[k].used = 0;
    nHalo = 0;
    for (i = 0; i < ln.objs.length; i++) {
      var o = ln.objs[i], zz = o.z;
      if (o.done === 'take' || (o.done === 'over' && o.pop)) continue;   // лопнувший шарик не летит дальше целым
      if (state === 'lesson' && o !== les.obj && LESSON_HIDE[o.t]) continue;
      if (zz > Z1 - 0.05 || zz < Z0 + 0.02) continue;
      var key = keyOf(o), m = take(key);
      roadAt(zz, RA);
      var lat = o.decor ? (o.lane < 0 ? -1 : 1) * (Math.abs(o.lane) * laneW + 1.6) : o.sky ? o.lane * laneW * 3 : o.lane * laneW;
      if (o.fx) lat += o.fx / S * L3.pxK;
      var x = RA.x + RA.rx * lat, z = RA.z + RA.rz * lat, y = RA.y, ground = y;
      if (o.sky) y += 11 + (o.ph % 1) * 7;
      else if (o.air) y += o.air * L3.pxK;
      if (o.fy) y += o.fy / S * L3.pxK;
      var sIn = clamp((1.1 - zz) / 0.12, 0.05, 1), sc = sIn * (o.sky ? 1.3 : 1);
      /* Вдали предметы игры подрастают (у машинки — как были, касания не меняются):
         на телефоне конус на z ≈ 0,6 был в несколько пикселей. */
      /* реквизит темы (корова, автобус…) приходит без флага decor, но стоит за обочиной (|lane| > 1,4) */
      var side = o.decor || Math.abs(o.lane) > 1.4;
      if (!side && !o.sky) sc *= 1 + L3.farK * clamp((zz - 0.15) / 0.85, 0, 1);
      if (side && Math.abs(lat) > 12) ground = y = RA.y + sideH(ln.wz + zz, lat) + 0.06;
      m.position.set(x, y, z);
      m.rotation.set(0, RA.yaw, o.fly ? (o.frotA || 0) : 0);
      if (key === 'star') {
        m.position.y += 0.95 + Math.sin(T * 3 + o.ph) * 0.12; m.rotation.y += Math.sin(T * 1.8 + o.ph) * 0.61; sc *= 1.3;
        if (nHalo < HALO_N) {                                // сияние: дышит раз в ~1,3 с, не мигает
          var hs = sc * (2.3 + 0.25 * Math.sin(T * 4.8 + o.ph));
          _sm.compose(_p.set(x, m.position.y, z), cam.quaternion, _s.set(hs, hs, hs));
          haloIM.setMatrixAt(nHalo++, _sm);
        }
      }
      else if (key === 'fuel') m.rotation.y += Math.sin(T * 2 + o.ph) * 0.3;
      else if (key === 'balloon') m.position.y += Math.sin(T * 2.2 + o.ph) * 0.1;
      else if (key === 'cloud') sc *= 1.4;
      if (key === 'bird') {
        m.scale.set(sc, sc * (0.35 + 0.65 * Math.abs(Math.sin(T * 5 + o.ph))), sc);   // взмах ~1,6 раза в секунду
      } else m.scale.setScalar(sc);
      if (side && lat > 0) m.scale.x = -sc;              // справа — зеркально: животные и машины смотрят на дорогу
      if (!o.sky) shadowAt(x, ground, z, (SHR[key.indexOf('auto') === 0 ? 'auto' : key] || 0.8) * sc * (o.air ? 0.6 : 1));
    }
    for (k in pools) { var pl = pools[k]; for (i = pl.used; i < pl.list.length; i++) pl.list[i].visible = false; }
  }

  function updScenery() {
    var SC = 0.03, laneW = L3.road * LN.laneK, g0 = Math.floor((ln.wz + Z0 + 0.02) / SC), g1 = Math.floor((ln.wz + Z1 - 0.08) / SC), k, n = {};
    for (k in scen) n[k] = 0;
    var M = _sm;
    for (var gi = g0; gi <= g1; gi++) for (var sd = -1; sd <= 1; sd += 2) {
      var h1 = hash(gi * 2 + (sd > 0 ? 1 : 0)), h2 = hash(gi * 3.7 + sd * 5.1), h3 = hash(gi * 1.3 + sd * 9.7);
      if (h1 < 0.3) continue;
      var kl = gi * SC < switchWz ? prevKinds : scenKinds, kind = kl[Math.floor(h3 * kl.length)], im = scen[kind];
      if (!im || n[kind] >= SCEN_N) continue;
      var zz = gi * SC - ln.wz, lat = sd * (L3.road + 3.2 + h2 * h2 * 48 + (kind === 'bld' || kind === 'house' ? 4 : 0));
      roadAt(zz, RA);
      var x = RA.x + RA.rx * lat, z = RA.z + RA.rz * lat, y = RA.y + sideH(gi * SC, lat), s = 0.75 + h1 * 0.7;
      _q.setFromAxisAngle(_p.set(0, 1, 0), h2 * 6.283);
      M.compose(_p.set(x, y, z), _q, _s.set(s, s * (0.85 + h3 * 0.3), s));
      im.setMatrixAt(n[kind], M);
      _c.setRGB(0.85 + h2 * 0.2, 0.88 + h3 * 0.16, 0.85 + h1 * 0.15);
      im.setColorAt(n[kind], _c);
      if (Math.abs(lat) < 16) shadowAt(x, y, z, (SHR[kind] || 1) * s);
      n[kind]++;
    }
    for (k in scen) {
      var m = scen[k]; m.count = n[k]; m.visible = n[k] > 0;
      if (n[k]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    }
  }

  /* ── машинка игрока: кузов + четыре колеса (+ мигалка), пересобирается при смене машины или покраски ── */
  function updPlayer() {
    Hero3D.load();                                         // модель героя догружается сама; пока её нет — коробка
    var id = car && car.id || 'race', hero = Hero3D.has(id), key = id + '/' + (carPaint || '') + (hero ? '/h' : '');
    if (carKey !== key) {
      if (player) {
        scene.remove(player.g);
        if (player.hero) player.hero.dispose();
        else { player.body.geometry.dispose(); player.wg.dispose(); if (player.bg) { player.bg.dispose(); player.ba.material.dispose(); player.bb.material.dispose(); } }
      }
      var c = PAINT[carPaint] || CAR_BACK[id] || CAR_BACK.race, ws = wheelSpots(id), g = new T3.Group();
      var body = new T3.Mesh(merge(carParts(c[0], c[1], id)), mats.car); body.castShadow = true;
      g.add(body);
      var wg = wheelGeo(ws.r, ws.w, ws.hub, id === 'monster' ? 14 : 12), wl = [];
      for (var i = 0; i < 4; i++) {
        var w = new T3.Mesh(wg, mats.v); w.position.set(ws.at[i][0], ws.at[i][1], ws.at[i][2]); w.castShadow = true;
        g.add(w); wl.push(w);
      }
      var bs = beaconSpots(id), bg = null, ba = null, bb = null;
      if (bs) {                                            // яркие половинки мигалки: по очереди, 1,5 раза в секунду каждая
        bg = merge([part(box(bs.s[0], bs.s[1], bs.s[2]), '#ffffff')]);
        var mk = function (p, col) { var m = new T3.Mesh(bg, new T3.MeshBasicMaterial({ color: col, fog: false })); m.position.set(p[0], p[1], p[2]); g.add(m); return m; };
        ba = mk(bs.a, bs.ca); bb = mk(bs.b, bs.cb);
      }
      if (id === 'monster') g.scale.setScalar(0.86);          // огромный, но не закрывает дорогу впереди
      player = { g: g, body: body, wg: wg, wl: wl, r: ws.r, bg: bg, ba: ba, bb: bb };
      if (hero) {
        /* Та же машинка, что в гараже: модель героя ростом с прежнюю коробку, нос — от камеры. */
        g.updateMatrixWorld(true);
        var hb = new T3.Box3().setFromObject(g), hm = Hero3D.make(id, (hb.max.y - hb.min.y) * L3.heroK, carPaint);
        body.geometry.dispose(); wg.dispose(); if (bg) { bg.dispose(); ba.material.dispose(); bb.material.dispose(); }
        hm.g.rotation.y = Math.PI;
        player = { g: hm.holder, body: hm.body, wl: hm.wheels, r: hm.r, hero: hm, ws: -1 };
      }
      scene.add(player.g);
      carKey = key;
    }
    var laneW = L3.road * LN.laneK, steer = clamp(Lane.steer(), -1, 1) - ln.x;
    roadAt(0, RA);
    var lat = ln.x * laneW, x = RA.x + RA.rx * lat, z = RA.z + RA.rz * lat;
    var jump = ln.y / S * L3.jumpK, sy = (ln.sy || 0) / S * L3.pxK - ln.kick * 0.12;
    var slope = Math.atan((rY(0.02) - rY(-0.02)) / (0.04 * L3.depth));
    player.g.position.set(x, RA.y + jump + sy, z);
    CAR.x = x; CAR.z = z;
    /* Кузов по kart._animate (turbo-kart-rally, MIT). Разделение, чтобы не считать дважды:
       статический наклон даёт дорога (нормаль = уклон; поперечного крена у полотна нет),
       динамику — физика ln.pitch / ln.roll / ln.sy. В воздухе уклон дороги больше не держит
       кузов: он следует за вертикальной скоростью — нос вверх на взлёте, вниз на спуске. */
    var dt = clamp(ln.t - bodyT, 0, 0.1); bodyT = ln.t;
    var air = ln.y > 0, pT = slope;
    if (air) pT = clamp(Math.atan2(ln.vy / S * L3.jumpK, Math.max(4, ln.spd * L3.depth)) * L3.airPitch, -0.3, 0.3);
    bodyP += (pT - bodyP) * (1 - Math.exp(-(air ? 4 : 12) * dt));
    if (wasAir && !air) landT = 0.14;                     // посадка: короткое приседание ~0,14 с
    wasAir = air; landT = Math.max(0, landT - dt);
    var sq = L3.squash * Math.sin(Math.PI * (1 - landT / 0.14)) * (landT > 0 ? 1 : 0);
    player.body.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5);
    /* дрожь кузова на скорости — как chassis в pmndrs/racing-game (MIT): sin(20t)·v/vmax */
    var vRel = clamp((ln.spd - LN.spd0) / Math.max(0.01, LN.spdMax - LN.spd0), 0, 1);
    player.body.rotation.x = air ? 0 : Math.sin(ln.t * 20) * vRel * L3.vib;
    /* Порядок YXZ: сначала курс по дороге и рулю, потом клевок, потом крен. Крен — только
       из физики (ln.roll < 0 при руле вправо → верх кузова влево, наружу). Прежний добавок
       −steer·0,05 валил кузов ВНУТРЬ поворота и спорил с подвеской — убран. */
    player.g.rotation.set(bodyP + (ln.pitch || 0) - ln.kick * 0.08, RA.yaw - steer * 0.22, -(ln.roll || 0), 'YXZ');
    var dw = ln.wz - lastWz; lastWz = ln.wz;
    if (dw > 0 && dw < 0.2) wheelA -= dw * L3.depth / player.r;
    for (var j = 0; j < 4; j++) player.wl[j].rotation.x = wheelA * (player.ws || 1);   // у модели героя оси развёрнуты
    if (player.ba) { var ph = Math.floor(T * 3) % 2; player.ba.visible = ph === 0; player.bb.visible = ph === 1; }
    /* удар: кузов подсвечивается 2,5 раза в секунду — как в 2D, в пределах правила о трёх */
    mats.car.emissiveIntensity = (ln.hitT > 0 && Math.floor(ln.t * 5) % 2 === 0) ? 0.35 : 0;
    // тень от солнца — только от машинки: маленькое окно теневой камеры ездит за ней
    sun.position.set(x - 5, RA.y + 12, z + 4); sun.target.position.set(x, RA.y, z);
  }

  /* Скоростные штрихи вдоль обочины: стоят в мире и проносятся мимо, яркость плавно
     растёт со скоростью и турбо. Ничего не мигает — только плавное появление. */
  function updStreaks() {
    var vRel = clamp((ln.spd - LN.spd0) / Math.max(0.01, LN.spdMax - LN.spd0), 0, 1);
    var goal = L3.streak * (clamp((vRel - 0.45) / 0.55, 0, 1) * 0.6 + (ln.boost > 0 ? 0.55 : 0));
    streakA += (goal - streakA) * 0.08;
    mats.streak.opacity = Math.min(0.75, streakA);
    if (streakA < 0.02) { streakIM.count = 0; streakIM.visible = false; return; }
    streakIM.visible = true;
    var SG = 0.025, g0 = Math.floor((ln.wz - 0.12) / SG), n = 0, len = 3 + 5 * vRel + (ln.boost > 0 ? 3 : 0);
    for (var gi = g0; gi < g0 + 40 && n < STREAK_N; gi++) {
      var h1 = hash(gi * 4.3 + 1.7);
      if (h1 < 0.3) continue;
      var zz = gi * SG - ln.wz, sd = hash(gi * 2.9) < 0.5 ? -1 : 1, lat = sd * (L3.road + 1.2 + hash(gi * 6.1) * 3.5);
      roadAt(zz, RA);
      _q.setFromAxisAngle(_p.set(0, 1, 0), RA.yaw);
      _sm.compose(_p.set(RA.x + RA.rx * lat, RA.y + 0.4 + h1 * 2.4, RA.z + RA.rz * lat), _q, _s.set(1, 1, len));
      streakIM.setMatrixAt(n++, _sm);
    }
    streakIM.count = n; streakIM.instanceMatrix.needsUpdate = true;
  }

  /* ── экранная точка мира «руля»: надписи «+1», «ОЙ!» и кружок урока ставятся по 3D-камере ── */
  var _pv = null, RP = { x: 0, y: 0, z: 0, rx: 1, rz: 0, yaw: 0 };
  function project(zz, lane, up, out, decor, sky) {
    if (st !== 2 || !drew || !cam) return null;
    var laneW = L3.road * LN.laneK;
    roadAt(zz, RP);
    var lat = decor ? (lane < 0 ? -1 : 1) * (Math.abs(lane) * laneW + 1.6) : sky ? lane * laneW * 3 : lane * laneW;
    _pv = _pv || new T3.Vector3();
    _pv.set(RP.x + RP.rx * lat, RP.y + (up || 0), RP.z + RP.rz * lat).project(cam);
    out = out || {};
    out.x = (_pv.x + 1) / 2 * W; out.y = (1 - _pv.y) / 2 * H;
    return out;
  }
  function projObj(o, up, out) {
    var h = o.sky ? 11 + (o.ph % 1) * 7 : o.air ? o.air * L3.pxK : 0;
    return project(o.z, o.lane, h + (up || 0), out, o.decor, o.sky);
  }

  /* ── Камера-преследователь: порт ChaseCamera.update из turbo-kart-rally src/camera.js (MIT,
     BridgeMind 2026). Смещение камеры хранится ОТНОСИТЕЛЬНО машинки (нет отставания, зависящего
     от скорости) и тянется к желаемому пружиной; курс догоняет поворот дороги с запаздыванием —
     на изгибе машинку видно чуть сбоку; высота сглаживается отдельно и в мировых метрах,
     в прыжке медленнее — кадр не дёргается. Взгляд — в точку дороги впереди. Время — игровое
     (ln.t): пауза замирает, рестарт ставит камеру на место без проезда. ── */
  var CAR = { x: 0, z: 0 }, bodyT = 0, bodyP = 0, wasAir = false, landT = 0;
  var CS = { on: false, t: 0, yaw: 0, ox: 0, oz: 0, lat: 0, yw: 0, lx: 0, lz: 0, pit: 0, fov: 56, roll: 0, boost: 0, slope: 0,
             shake: 0, shT: 1, hitP: 0 }, RB = { x: 0, y: 0, z: 0, rx: 1, rz: 0, yaw: 0 };
  function kk(rate, dt) { return 1 - Math.exp(-rate * dt); }
  function updCam() {
    var D = L3.depth, laneW = L3.road * LN.laneK, c = CS, dt = ln.t - c.t, snap = !c.on || dt < 0 || dt > 0.5;
    dt = clamp(dt, 0, 0.1); c.t = ln.t;
    var vRel = clamp((ln.spd - LN.spd0) / Math.max(0.01, LN.spdMax - LN.spd0), 0, 1), boosting = ln.boost > 0;
    c.boost += ((boosting ? 1 : 0) - c.boost) * kk(boosting ? 6 : 2.5, dt);
    var tYaw = roadAt(0.03, RB).yaw, sl = (rY(0.02) - rY(-0.02)) / (0.04 * D);
    var dist = L3.camBack + L3.camStretch * (vRel + c.boost * 1.15);
    var tLat = ln.x * laneW * L3.camFollow, base = hillAt(ln.wz) / S * L3.hillK, jumpM = ln.y / S * L3.jumpK;
    var mon = carKey.indexOf('monster') === 0 ? 0.7 : 0;
    if (snap) { c.on = true; c.yaw = tYaw; c.slope = sl; c.lat = tLat; c.boost = boosting ? 1 : 0; c.shake = 0; c.shT = 1; c.hitP = ln.hitT; }
    c.yaw += (tYaw - c.yaw) * (snap ? 1 : kk(L3.camYaw, dt));
    if (ln.y <= 0) c.slope += (sl - c.slope) * (snap ? 1 : kk(3, dt));
    var lift = clamp(-c.slope * dist * 0.85, -1.6, 2.4);
    var dx = Math.sin(c.yaw) * dist, dz = Math.cos(c.yaw) * dist, kp = snap ? 1 : kk(L3.camPos, dt);
    c.ox += (dx - c.ox) * kp; c.oz += (dz - c.oz) * kp;
    var dh = Math.sqrt(c.ox * c.ox + c.oz * c.oz);          // пружина срезает углы на быстром повороте — держим дистанцию
    if (dh > 1e-3) { var f = 1 + (dist / dh - 1) * 0.5; c.ox *= f; c.oz *= f; }
    c.lat += (tLat - c.lat) * kp;
    roadAt(0, RB);
    var ax = RB.x + RB.rx * c.lat, az = RB.z + RB.rz * c.lat;
    /* высота — в мировых метрах (кадр «руля» сдвигается по высоте вместе с машинкой) */
    var wantY = base + jumpM + L3.camUp + mon + lift;
    if (snap) c.yw = wantY; else c.yw += (wantY - c.yw) * kk(ln.y > 0 ? L3.camAir : L3.camLift, dt);
    var cy = c.yw - base, czz = -c.oz / D;               // камера позади: глубина отрицательная
    cy = Math.max(cy, rY(czz) + 1.0, jumpM + 0.8);
    /* взгляд: направление на дорогу впереди, по вертикали — почти горизонт + наклон за склоном */
    var la = L3.camLook + vRel * 0.03;
    roadAt(la, RB);
    var lx = RB.x + RB.rx * c.lat - ax, lz = RB.z + RB.rz * c.lat - az, lk = snap ? 1 : kk(12, dt);
    c.lx += (lx - c.lx) * lk; c.lz += (lz - c.lz) * lk;
    var pit = Math.atan((rY(la) - rY(czz)) / ((la - czz) * D)) * L3.camHill;
    c.pit += (pit - c.pit) * lk;
    /* угол обзора: скорость, газ, турбо (порт fovTarget) */
    var fT = Math.min(L3.fovMax, L3.fov + vRel * L3.fovSpd + ln.gas * L3.fovGas + c.boost * L3.fovBoost);
    c.fov = snap ? fT : c.fov + (fT - c.fov) * kk(3.5, dt);
    /* крен от скорости смены ряда и затухающая тряска удара: не дольше 0,2 с, слабая */
    c.roll += (-(ln.vx || 0) * L3.camRoll - c.roll) * kk(4, dt);
    if (ln.hitT > c.hitP + 0.3) { c.shake = L3.shake; c.shT = 0; }
    c.hitP = ln.hitT; c.shT += dt;
    c.shake = c.shT > 0.2 ? 0 : c.shake * Math.exp(-8 * dt);
    var s = c.shake * c.shake * 0.45, t = c.shT;
    var sx = (Math.sin(t * 41.3) + Math.sin(t * 27.1 + 1.3) * 0.6) * s, sy = (Math.sin(t * 37.7 + 2.1) + Math.sin(t * 19.4) * 0.6) * s;
    var sz = Math.sin(t * 33.9 + 0.7) * s * 0.5;
    var cx = ax + c.ox + sx, cz = az + c.oz + sz;
    cam.position.set(cx, cy + sy, cz);
    var ll = Math.sqrt(c.lx * c.lx + c.lz * c.lz) || 1, tx = ax + c.lx - cx, tz = az + c.lz - cz, tl = Math.sqrt(tx * tx + tz * tz) || 1;
    cam.lookAt(cx + tx / tl * 10, cy + sy + Math.tan(c.pit) * 10, cz + tz / tl * 10);
    var rr = c.roll + Math.sin(t * 29.3) * s * 0.08;
    if (rr) cam.rotateZ(rr);
    var cb = dist / D;
    road.sky.position.copy(cam.position);
    /* Солнце на небе стоит, но за край кадра не уходит: на крутом повороте камера ведёт его за собой, иначе край резал лицо. */
    var fw = cam.getWorldDirection(new T3.Vector3()), yaw = Math.atan2(fw.x, -fw.z), lim = Math.max(0, Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect) - 0.15);
    yaw += clamp(-0.2 - yaw, -lim, lim);
    road.sun.position.copy(mats.sky.uniforms.uSunDir.value.set(Math.sin(yaw), 0.185, -Math.cos(yaw)).normalize()).multiplyScalar(640);
    var sunIm = Plat3D.prop('sun') || imgOf('sun');
    road.sun.visible = sunOn && ok(sunIm);
    if (road.sun.visible && (!mats.sun.map || mats.sun.map.image !== sunIm)) {
      if (mats.sun.map) mats.sun.map.dispose();
      var stx = new T3.Texture(sunIm); stx.colorSpace = T3.SRGBColorSpace; stx.needsUpdate = true;
      mats.sun.map = stx; mats.sun.needsUpdate = true;
      road.sun.scale.set(108 * iw(sunIm) / ih(sunIm), 108, 1);
    }
    road.hills.position.set(cam.position.x, rY(0.6) * 0.3, cam.position.z);
    road.clouds.position.set(cam.position.x, 0, cam.position.z);
    fog.near = cb * D + L3.fogNear * D; fog.far = cb * D + L3.fogFar * D;
  }

  /* Горизонт не в центре кадра: камера смотрит почти прямо, а снимок сдвинут вниз
     (внецентровая проекция) — так машинка внизу, а неба над дорогой не полкадра. */
  function fitView(dpr) {
    var hz = L3.horizon - vlift, hf = 2 * H * Math.max(hz, 1 - hz);
    cam.aspect = W / hf;                                   // при setViewOffset это пропорция ПОЛНОГО кадра
    cam.fov = 2 * Math.atan(Math.tan(CS.fov * Math.PI / 360) * hf / H) * 180 / Math.PI;
    cam.setViewOffset(W, hf, 0, hf / 2 - hz * H, W, H);
    cam.updateProjectionMatrix();
    vw = W; vh = H; vdpr = dpr; vhz = L3.horizon; vfov = CS.fov; vliftWas = vlift;
  }
  var vhz = 0, vfov = 0, sunOn = false;
  /* На телефоне лёжа экранные кнопки занимают нижнюю пятую часть кадра, и машинка уезжала под
     «ПРЫЖОК». Если кнопки отнимают больше 11 % высоты — весь вид поднимается на эту разницу. */
  var vlift = 0, vliftWas = 0, vliftT = -1;
  function padLift() {
    if (T - vliftT < 0.5 && T >= vliftT) return;
    vliftT = T;
    var el = document.getElementById('kS'), r = el && el.getBoundingClientRect();
    vlift = r && r.height > 0 ? clamp((H - r.top) / H - 0.11, 0, 0.15) : 0;
  }

  function render() {
    if (!ensure()) return;
    var t0 = performance.now();
    var dpr = R3D.frame(L3.dpr, L3.on);
    try {
      R.setClearColor(fog.color);                          // рендерер общий: платформер мог поставить свой
      _sm = _sm || new T3.Matrix4();
      nSh = 0;
      updTheme(); updRoad(); updPlayer(); updCam(); updObjs(); updScenery(); updStreaks();
      /* проекция пересчитывается, только когда угол обзора сдвинулся заметно (как в ChaseCamera) */
      padLift();
      if (W !== vw || H !== vh || dpr !== vdpr || L3.horizon !== vhz || vlift !== vliftWas || Math.abs(CS.fov - vfov) > 0.01) fitView(dpr);
      shadowIM.count = nSh; shadowIM.instanceMatrix.needsUpdate = true;
      haloIM.count = nHalo; haloIM.visible = nHalo > 0; if (nHalo) haloIM.instanceMatrix.needsUpdate = true;
      mats.sky.uniforms.uHalo.value = L3.sunHalo;
      /* ACES + sRGB (как main.js turbo-kart-rally). Рендерер общий с платформером — тон ставим
         только на свой кадр и сразу возвращаем. */
      R.toneMapping = L3.aces ? T3.ACESFilmicToneMapping : T3.NoToneMapping; R.toneMappingExposure = L3.expo;
      R.render(scene, cam);
      R.toneMapping = T3.NoToneMapping; R.toneMappingExposure = 1;
    } catch (e) { fail(); return; }
    drew = true;
    ms = performance.now() - t0;
  }
  /* Холст скрывает и контекст отдаёт R3D.post(); здесь — только своя сцена. */
  function dispose() {
    if (st !== 2) return;
    try {
      scene.traverse(function (o) { if (o.geometry) o.geometry.dispose(); });
      if (mats.sun && mats.sun.map) mats.sun.map.dispose();
      for (var k in mats) mats[k].dispose();
    } catch (e) {}
    CS.on = false;
    R = null; scene = null; pools = {}; scen = {}; player = null; carKey = ''; thRef = null; scenInit = false; mats = {}; road = {};
    vw = vh = 0; st = 0;                                   // модуль уже в памяти: следующий вход соберёт сцену заново
  }
  return {
    init: init,
    /* on() спрашивает и админка с любого экрана: сцену строим только там, где «руль» рисуется. */
    on: function () {
      if (st === -1 || !R3D.want(L3.on)) return false;
      return st === 2 || ((state === 'lane' || (state === 'lesson' && les.from === 'lane')) && ensure());
    },
    render: render,
    project: project, projObj: projObj,
    lost: fail, release: dispose,
    stats: function () { return R ? { calls: R.info.render.calls, tris: R.info.render.triangles, ms: +ms.toFixed(2), st: st, dpr: vdpr, fov: +CS.fov.toFixed(2), shake: +CS.shake.toFixed(3), roll: +CS.roll.toFixed(4) } : { st: st }; }
  };
})();
R3D.use({ lost: function () { Lane3D.lost(); }, release: function () { Lane3D.release(); } });
