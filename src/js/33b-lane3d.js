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
/* Модуль НЕ входит в index.html: сборщик кладёт его в lane3d.js, а 33a-lane3d-load.js загружает и выполняет
   внутри общего замыкания — поэтому все имена игры (g, S, ln, state…) видны здесь как обычно. Значение файла —
   сам объект Lane3D: снаружи доступно только то, что в return внизу. Настройки L3 живут в 33a. */
/* Портировано (адаптировано под три ряда и игровую глубину), подробности — vendor/НАСЛЕДИЕ.md:
   • камера-преследователь, FOV от скорости, крен, тряска — ChaseCamera (src/camera.js),
     кузов — Kart._animate (src/kart.js), сечение бордюра — extrude/curbs (src/track.js):
     https://github.com/bridge-mind/turbo-kart-rally — Copyright (c) 2026 BridgeMind, MIT License;
   • дрожь кузова на скорости — Vehicle.tsx: https://github.com/pmndrs/racing-game —
     Copyright 2021 pmdrs, contributors, MIT License.
   MIT: «Permission is hereby granted, free of charge, to any person obtaining a copy of this
   software ... The above copyright notice and this permission notice shall be included in all
   copies or substantial portions of the Software.» Полный текст — в LICENSE этих репозиториев. */
(function () {
  var st = 0;                     // 0 — не начинали, 2 — готово, −1 — отказ (навсегда 2D)
  var T3 = null, R = null, K = null, scene, cam, sun, hemi, fog;
  var frames = 0, drew = false, lastWz = 0, wheelA = 0, carKey = '', thRef = null, now = null;
  var vw = 0, vh = 0, vdpr = 0, ms = 0;
  var mats = {}, road = {}, IM = {}, shadowIM, player = null;
  var _m, _q, _e, _p, _s, _c, _c2, _sm;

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
    try { build(); st = 2; } catch (e) { fail(e); }
    return st === 2;
  }
  function fail(e) { st = -1; if (e && window.console) console.warn('3D-«руль»: ' + (e.stack || e)); }

  function hash(n) { var s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
  function box(w, h, d) { return new T3.BoxGeometry(w, h, d); }
  function ico(r, det) { return new T3.IcosahedronGeometry(r, det || 0); }
  function cyl(r1, r2, h, n) { return new T3.CylinderGeometry(r1, r2, h, n || 8); }
  function cone(r, h, n) { return new T3.ConeGeometry(r, h, n || 8); }

  /* ════════ МОДЕЛИ ════════
     Дома, деревья, звери, звезда, канистра — те же, что в поездке сбоку: Plat3D.kit() (17b-plat3d.js). Второй копии здесь нет.
     Свои — только дальний лес и кварталы (в поездке это задний план), облака, пучок травы и коробочная машинка на случай,
     если модель героя не загрузилась. Каждый вид — один InstancedMesh, один вызов отрисовки. */
  var OWN = {
    pine: function (p) { return [p(cyl(0.12, 0.16, 0.7, 5), '#8a5a35', [0, 0.35, 0]), p(cone(0.75, 1.3, 7), '#4f9d4a', [0, 1.2, 0]), p(cone(0.58, 1.05, 7), '#5fb456', [0, 1.85, 0])]; },
    round: function (p) { return [p(cyl(0.12, 0.17, 0.9, 5), '#8a5a35', [0, 0.45, 0]), p(ico(0.85), '#5aa84f', [0, 1.55, 0], null, [1, 1.05, 1]), p(ico(0.55), '#6fbd5f', [0.42, 2.05, 0.15])]; },
    jung: function (p) { return [p(cyl(0.12, 0.16, 1.2, 5), '#7a4f35', [0, 0.6, 0]), p(ico(0.7), '#2f8f4e', [0, 1.5, 0], null, [1.2, 0.8, 1]), p(ico(0.5), '#3fa65b', [0.45, 1.9, 0.1]), p(ico(0.45), '#2a7f45', [-0.4, 1.8, -0.1])]; },
    block: function (p) {                                    // дом квартала: окна — на фасаде и на обоих боках
      var Q = [p(box(0.6, 1, 0.6), '#ffffff', [0, 0.5, 0]), p(box(0.64, 0.05, 0.64), '#c9ced8', [0, 1, 0])], w = new T3.PlaneGeometry(0.11, 0.07);
      for (var r = 0; r < 6; r++) for (var c = -1; c < 2; c++) for (var a = -1; a < 2; a++)
        Q.push(p(w, '#ffe9a8', a ? [a * 0.302, 0.12 + r * 0.14, c * 0.17] : [c * 0.17, 0.12 + r * 0.14, 0.302], [0, a * Math.PI / 2, 0]));
      return Q;
    },
    tuft: function (p) { return [p(cone(0.09, 0.32, 4), '#ffffff', [0, 0.16, 0]), p(cone(0.07, 0.24, 4), '#ffffff', [0.1, 0.12, 0.03], [0, 0, -0.4]), p(cone(0.07, 0.24, 4), '#ffffff', [-0.1, 0.12, -0.02], [0, 0, 0.4])]; },
    cloud: function (p, f) { return CLOUDS[f || 0].map(function (q, m) { return p(ico(q[2], 1), '#ffffff', [q[0], q[1], hash(m) * 0.4], [0, m * 1.3, 0], [1.08, 0.88, 0.9]); }); }
  };
  var CLOUDS = [[[-1.8, 0, 0.8], [-0.8, 0.45, 1.05], [0.25, 0.85, 1.25], [1.2, 0.3, 1], [2, 0, 0.7], [0.2, -0.05, 1]],
                [[-3, 0, 0.55], [-2, 0.12, 0.8], [-0.8, 0.3, 0.95], [0.6, 0.15, 0.85], [1.9, 0.22, 0.75], [3, 0, 0.5]],
                [[-0.85, 0, 0.8], [0.1, 0.4, 1.05], [0.95, 0, 0.75]]];
  /* Попутка — красная машинка из поездки в цвете TRAFFIC, без глаз на лобовом стекле, но с фонарями и номером: в «руле» её видно сзади. */
  function autoParts(ix) {
    var c = TRAFFIC[ix] || TRAFFIC[0], p = K.part;
    return K.P.car_red.slice(0, -8).map(function (q) { return q.c === '#ff3f4a' ? { g: q.g, c: c[0], fn: q.fn } : q; }).concat([
      p(box(0.05, 0.13, 0.2), '#ff3b3b', [-0.96, 0.5, -0.31]), p(box(0.05, 0.13, 0.2), '#ff3b3b', [-0.96, 0.5, 0.31]),
      p(box(0.05, 0.1, 0.26), '#f2f6fb', [-0.98, 0.4, 0]), p(box(0.05, 0.05, 0.86), c[1], [-0.965, 0.6, 0])]);
  }
  /* Мелкие и дальние виды — теми же формами, но гранью крупнее: шар из 80 граней сводим к исходным 20 (углы больших граней —
     вершины 2, 6 и 10 каждой четвёрки, см. PolyhedronGeometry). Иначе одни пальмы весили больше всей поездки. */
  var LITE = { palm: 1, sheep: 1, mushroom: 1, bush2: 1, shell: 1, flower: 1, chest: 1, moon: 1, cactus: 1, dry: 1, bushA: 1, bushS: 1, snowlump: 1, drift: 1, fern: 1, tulip: 1, planter: 1, jtree: 1 };
  function coarse(q) {
    var a = q.g.attributes.position.array; if (a.length !== 720) return q;
    var b = new Float32Array(180), g2 = new T3.BufferGeometry();
    for (var i = 0; i < 20; i++) [6, 10, 2].forEach(function (c, j) { for (var e = 0; e < 3; e++) b[(i * 3 + j) * 3 + e] = a[(i * 12 + c) * 3 + e]; });
    g2.setAttribute('position', new T3.BufferAttribute(b, 3)); return { g: g2, c: q.c, fn: q.fn };
  }
  var CAP = 64;
  /* ключ с «!» — предмет игры: без тумана, звезду и конус ребёнок должен видеть с самого горизонта */
  function kind(key) {
    var o = IM[key]; if (o) return o;
    var k = key.replace('!', ''), P = OWN[k] ? OWN[k](K.part) : k === 'star' ? K.star : k.indexOf('auto') === 0 ? autoParts(+k.slice(4)) : K.P[k] || K.P.bush;
    if (LITE[k]) P = P.filter(function (q, i) { return k === 'moon' ? !i || i % 2 : k !== 'mushroom' || i < 6 || i % 2; }).map(coarse);
    var geo = K.merge(P); geo.computeBoundingBox();
    var b = geo.boundingBox, n = k === 'tuft' ? 130 : CAP, m = new T3.InstancedMesh(geo, k === 'star' ? mats.star : k === 'cloud' ? mats.cloud : key === k ? k === 'tuft' ? mats.v : mats.toy : mats.vg, n);
    m.frustumCulled = false; _c.setRGB(1, 1, 1); for (var i = 0; i < n; i++) m.setColorAt(i, _c);
    m.receiveShadow = key !== k; scene.add(m);
    return (IM[key] = { m: m, n: 0, cap: n, h: b.max.y, r: Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z) });
  }
  /* поставить предмет ростом h: точка, разворот ry, крен rz, наклон rx вокруг своей длинной оси */
  function put(key, x, y, z, h, ry, col, rz, rx, sx) {
    var o = kind(key), s = h / o.h; if (o.n >= o.cap) return s;
    _e.set(rx || 0, ry || 0, rz || 0, 'YZX'); _q.setFromEuler(_e);
    o.m.setMatrixAt(o.n, _m.compose(_p.set(x, y, z), _q, _s.set(s * (sx || 1), s, s * (sx || 1))));
    if (typeof col === 'string') _c.set(col); else if (col) _c.copy(col); else _c.setRGB(1, 1, 1);
    o.m.setColorAt(o.n++, _c);
    if (key === 'mill') put('sail', x + Math.sin(ry) * 0.68 * s, y + 1.44 * s, z + Math.cos(ry) * 0.68 * s, s * kind('sail').h, ry, null, -T * 0.7);
    return s;
  }

  /* ════════ МЕСТА ════════ Что стоит вдоль дороги. ROW — дома, деревья и жители; LOW — низкое у самой обочины (вид, рост);
     BACK — лес, кварталы и дюны за ними. Соседние постройки в списке разные, а полный круг длиннее видимой дороги. */
  var ROW = {
    'деревня': 'house tree2 houseB fence cow barn tree houseC hay mill tree3 horse',
    'город':   'tower lamp shop tree2 tower2 lamp cafe tree3 bus tower lamp cafe dog tower2',
    'пляж':    'palm stilt umbrella palm umbrella2 chest stilt palm umbrella2 rock',
    'джунгли': 'jtree hut palm monkey jtree palm fern hut jtree',
    'закат':   'houseD aut houseE aut2 mushroom house aut3 fence',
    'космос':  'rocket crystal dome moon crystal rocket crater dome moon',
    'зима':    'cabin fir snowman houseW fir2 fir bunny cabin fir2 fir houseW',
    'луг':     'tree3 horse tree2 fence cow tree bush2 tree3 hay mushroom tree2',
    'пустыня': 'adobe cactus tent mesa adobe2 cactus mesa'
  };
  var LOW = {
    'деревня': ['bush2', 0.9, 'tulip', 0.8, 'daisy', 0.75, 'stump', 0.7, 'rock', 0.7, 'bush', 1.1, 'mushroom', 0.8],
    'луг':     ['tulip', 0.85, 'daisy', 0.8, 'bush2', 0.9, 'mushroom', 0.9, 'bush', 1, 'rock', 0.6],
    'закат':   ['bushA', 0.95, 'mushroom', 0.8, 'stump', 0.75, 'rock', 0.7, 'daisy', 0.75, 'bushA', 1.1],
    'джунгли': ['fern', 1, 'mushroom', 0.85, 'bush2', 0.85, 'rock', 0.7, 'tulip', 0.85, 'bush', 1.1],
    'город':   ['planter', 0.85, 'bench', 0.8, 'hydrant', 0.8, 'planter', 0.85, 'bush2', 0.9],
    'пляж':    ['shell', 0.24, 'palmlet', 1, 'starfish', 0.15, 'rock', 0.6, 'palmlet', 0.8],
    'зима':    ['bushS', 0.9, 'drift', 0.6, 'fir', 1.6, 'stump', 0.7, 'drift', 0.5, 'snowlump', 0.9],
    'пустыня': ['cactus', 1.1, 'rock', 0.7, 'dry', 0.7, 'mesa', 0.8, 'rock', 0.6],
    'космос':  ['crystal', 1, 'crater', 0.16, 'crystal', 0.75, 'crater', 0.2]
  };
  var BACK = { forest: ['pine', 5.4, 'pine', 6, 'round', 5.6], jungle: ['jung', 6, 'jung', 7], city: ['block', 9, 'block', 11], sea: ['palm', 5.5],
               dunes: ['mesa', 3, 'cactus', 3.4, 'mesa', 2.2], peaks: ['fir', 5.4, 'fir', 4.6] };
  var DENS = { sea: 0.1, dunes: 0.2, city: 0.6 };              // доля занятых мест второго плана; остальным — 0.52
  var TERR = { 'город': 0, 'пляж': 0.3, 'космос': 0.6, 'пустыня': 0.75 };   // холмистость обочины; у моря берег слева уходит под воду
  var BLOCKC = ['#f4a6a6', '#a6d1f4', '#f4e0a6', '#bfe8c2', '#d9c2f0'];
  var KS = 1.32;                                              // метров «руля» на единицу таблицы роста поездки (K.H)

  /* ════════ Постройка сцены (один раз) ════════ */
  function build() {
    var T = T3;
    _m = new T.Matrix4(); _sm = new T.Matrix4(); _q = new T.Quaternion(); _e = new T.Euler(); _p = new T.Vector3(); _s = new T.Vector3(); _c = new T.Color(); _c2 = new T.Color();
    K = Plat3D.kit();
    scene = new T.Scene();
    fog = new T.Fog(0xffffff, 10, 100); scene.fog = fog;
    cam = new T.PerspectiveCamera(56, 1, 0.3, 900);
    /* Свет, материалы и цвета — как в поездке: солнце справа-сверху-спереди, краска чуть светится сама (toyMat). */
    hemi = new T.HemisphereLight(0xffffff, 0xc8b8a4, P3.hemi); scene.add(hemi);
    sun = new T.DirectionalLight(0xfff4e0, P3.sun);
    sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    var sc = sun.shadow.camera; sc.left = -5; sc.right = 5; sc.top = 5; sc.bottom = -5; sc.near = 1; sc.far = 40;
    sun.shadow.bias = -0.0015; sun.shadow.normalBias = 0.02;
    scene.add(sun); scene.add(sun.target);

    mats.v = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    mats.toy = K.toy(0.42); mats.star = K.toy(0.55); mats.vg = K.toy(0.42); mats.star.fog = mats.vg.fog = false;
    mats.road = new T.MeshLambertMaterial({ color: 0x5d6472 });
    mats.sea = new T.MeshLambertMaterial({ color: 0x3cc0e0, fog: false });
    mats.far = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false });
    mats.cloud = new T.MeshLambertMaterial({ color: 0xffffff, flatShading: true, emissive: 0xffffff, emissiveIntensity: 0.45, fog: false });
    mats.halo = new T.MeshBasicMaterial({ map: tex(64, glow('255,236,150', 0.45, '255,217,61')), transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending });
    mats.streak = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: false });
    mats.shadow = new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false,
                                            polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    buildRoad();
    buildSky();
    var sg = new T.CircleGeometry(1, 14); sg.rotateX(-Math.PI / 2);
    shadowIM = inst(sg, mats.shadow, SH_N, 1);
    haloIM = inst(new T.PlaneGeometry(1, 1), mats.halo, HALO_N, 2);      // сияние канистр — как в поездке
    streakIM = inst(new T.BoxGeometry(0.07, 0.07, 1), mats.streak, STREAK_N, 2);
  }
  var haloIM, streakIM, SH_N = 96, HALO_N = 8, STREAK_N = 28, streakA = 0;
  function inst(geo, mat, n, ord) {
    var m = new T3.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.count = 0; m.renderOrder = ord || 0; scene.add(m); return m;
  }
  function tex(n, draw) {
    var c = document.createElement('canvas'); c.width = c.height = n; draw(c.getContext('2d'), n);
    var t = new T3.CanvasTexture(c); t.colorSpace = T3.SRGBColorSpace; return t;
  }
  function glow(a, k, b) {                                    // мягкий градиент, гаснущий к краю
    return function (x, n) {
      var gr = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
      gr.addColorStop(0, 'rgba(' + a + ',.95)'); gr.addColorStop(k, 'rgba(' + b + ',.4)'); gr.addColorStop(1, 'rgba(' + b + ',0)');
      x.fillStyle = gr; x.fillRect(0, 0, n, n);
    };
  }

  /* Дорога, бордюр, разметка и трава пересобираются каждый кадр в одни и те же буферы. */
  var Z0 = -0.25, Z1 = 1.4, STEP = 0.02, ROWS = Math.ceil((Z1 - Z0) / STEP) + 2;
  /* Трава — крупные грани, как холмы поездки: свой редкий шаг вдоль дороги (GS рядов полотна) и полосы GL от обочины наружу. */
  var GS = 4, GR = Math.ceil(ROWS / GS) + 2, GL = [0, 3.5, 8, 13, 20, 30, 45, 70, 110, 170], GN = GL.length;
  var rowX, rowY, rowZ, rowRX, rowRZ, rowG, CO = 0.7, CURB = [-0.05, 0, 0.08, 1, CO - 0.12, 1, CO, -0.7];   // сечение бордюра: от края асфальта, доля высоты
  var gX, gY, gZ, edge = 0, SEA_Y = 0;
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
    if (idx) g2.setIndex(new T.BufferAttribute(idx, 1));
    return g2;
  }
  function buildRoad() {
    var T = T3, r, ri = [];
    rowX = new Float32Array(ROWS); rowY = new Float32Array(ROWS); rowZ = new Float32Array(ROWS);
    rowRX = new Float32Array(ROWS); rowRZ = new Float32Array(ROWS); rowG = new Float64Array(ROWS);
    r = GR * GN * 2; gX = new Float32Array(r); gY = new Float32Array(r); gZ = new Float32Array(r);
    for (r = 0; r < ROWS - 1; r++) { var a = r * 2; ri.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }      // асфальт: две вершины на ряд
    road.asph = new T.Mesh(dyn(ROWS * 2, new Uint32Array(ri)), mats.road);
    road.grass = new T.Mesh(dyn((GR - 1) * (GN - 1) * 12, null, true), mats.v);
    road.curbN = (ROWS - 1) * 2 * 3;                        // на сторону: подъём, верх, скат
    road.curb = new T.Mesh(dyn(road.curbN * 4, quadIndex(road.curbN), true), mats.v);
    road.markN = (ROWS - 1) * 8 + 40;
    road.mark = new T.Mesh(dyn(road.markN * 4, quadIndex(road.markN), true), mats.v);
    [road.asph, road.grass, road.curb, road.mark].forEach(function (m) { m.frustumCulled = false; m.receiveShadow = true; scene.add(m); });
    road.sea = new T.Mesh(new T.PlaneGeometry(1400, 1400), mats.sea); road.sea.rotation.x = -Math.PI / 2; road.sea.visible = false; scene.add(road.sea);
  }
  /* Дуги дальнего плана (камера назад не смотрит): холмы двух рядов (h1 и h2 темы), горы, дюны — те же гранёные шары и конусы, что за дорогой в поездке. */
  var ARC = 2.9, RING = [{ r: 520, n: 9, s: 130 }, { r: 330, n: 11, s: 62 }];
  function buildSky() {
    var T = T3, i, L, P, p = K.part;
    road.skyC = document.createElement('canvas'); road.skyC.width = 2; road.skyC.height = 256;
    road.skyT = new T.CanvasTexture(road.skyC); road.skyT.colorSpace = T.SRGBColorSpace; scene.background = road.skyT;
    road.far = new T.Group(); scene.add(road.far);
    function add(geo, mat, ord) { var m = new T.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = ord; road.far.add(m); return m; }
    road.hills = RING.map(function (q, l) {
      P = [];
      for (i = 0; i < q.n; i++) {
        var a = ((i + hash(i * 3.7 + l) * 0.6) / q.n - 0.5) * ARC, hx = hash(i * 5.3 + l * 11), s = q.s * (0.72 + hx * 0.6), v = 0.92 + hash(i * 1.9 + l) * 0.16;
        P.push(p(ico(1, 1), new T.Color(v, v, v), [Math.sin(a) * q.r, -s * 0.4, -Math.cos(a) * q.r], [0, -a + hx, 0], [s * 1.5, s * 0.9, s]));
      }
      return add(K.merge(P), new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false, emissiveIntensity: 0.3 }), -1);
    });
    P = [];
    for (i = 0; i < 17; i++) {
      var b = ((i + hash(i * 1.9) * 0.6) / 17 - 0.5) * ARC, hh = 58 + hash(i * 2.7) * 34;
      P.push(p(cone(1, 1, 6), '', [Math.sin(b) * 420, hh * 0.4, -Math.cos(b) * 420], [0, hash(i) * 6, 0], [72 + hash(i * 7) * 34, hh, 72], function (hh) {
        return function (x, y) { var k = (y + hh * 0.1) / hh; return k > 0.68 ? '#ffffff' : k > 0.4 ? '#9a9ec0' : '#7d81a6'; }; }(hh)));
    }
    road.peaks = add(K.merge(P), mats.far, -1);
    P = [];
    for (i = 0; i < 5; i++) OWN.cloud(p, i % 3).forEach(function (q, n) {
      if (n % 3) q = coarse(q);
      var a = -0.9 + i * 0.42 + hash(i * 4.1) * 0.15, d = 720, s = 10 + hash(i * 9.7) * 7;
      q.g.applyMatrix4(_m.compose(_p.set(Math.sin(a) * d, 160 + hash(i * 6.3) * 54, -Math.cos(a) * d), _q.setFromEuler(_e.set(0, -a, 0, 'YZX')), _s.set(s, s, s))); P.push(q);
    });
    road.clouds = add(K.merge(P), mats.cloud, -1);
    P = [];
    for (i = 0; i < 70; i++) {                               // звёзды неба — для космоса
      var az = -1.6 + hash(i * 1.7) * 3.2, el = 0.12 + hash(i * 2.9) * 0.5, z = 1.1 + Math.pow(hash(i * 3.3), 3) * 2.2;
      P.push(p(new T.OctahedronGeometry(z), ['#ffffff', '#ffe9a8', '#cfe0ff'][i % 3], [Math.sin(az) * Math.cos(el) * 660, Math.sin(el) * 660, -Math.cos(az) * Math.cos(el) * 660]));
    }
    mats.stars = new T.MeshBasicMaterial({ vertexColors: true, fog: false });
    mats.stars.transparent = true; road.stars = add(K.merge(P), mats.stars, -2);
    /* Солнце с лицом — то же, что в поездке, и такой же ореол. */
    mats.sunH = new T.SpriteMaterial({ map: tex(128, glow('255,248,200', 0.32, '255,238,165')), transparent: true, depthWrite: false, fog: false });
    mats.sun = new T.SpriteMaterial({ transparent: true, depthWrite: false, fog: false });
    road.sunH = new T.Sprite(mats.sunH); road.sun = new T.Sprite(mats.sun); road.sunH.renderOrder = -3; road.sun.renderOrder = -2;
    scene.add(road.sunH); scene.add(road.sun);
    /* Подножие: стенка цвета луга от холмов вниз, гаснущая в дымку. На спуске дорога уходит ниже горизонта, и между лугом
       и холмами открывалась белая полоса. Рисуется первой и без глубины: дорогу и холмы не закрывает. */
    var kg = new T.CylinderGeometry(465, 465, 150, 40, 5, true); kg.translate(0, -80, 0);
    kg.setAttribute('color', new T.BufferAttribute(new Float32Array(kg.attributes.position.array.length), 3));
    mats.skirt = new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, fog: false, depthWrite: false });
    road.skirt = add(kg, mats.skirt, -1.5);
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
  /* Высота узла травы над полотном: у обочины ровно, дальше холмы и неровности граней — по сетке мира, а не камеры.
     У моря левый берег спускается к постоянному уровню воды: дорога качается на холмах, а море — нет. */
  function nodeH(gi, c, sd) {
    var d = GL[c]; if (c < 2) return -0.05;
    var wz = gi * GS * STEP, t = turn(wz), terr = num(was.terr, now.terr, t), seaK = num(was.sea, now.sea, t), k = clamp((d - 7) / 45, 0, 1), h = -0.05 + (hash(gi * 1.7 + c * 13.1 + sd * 4.9) - 0.5) * Math.min(2.2, d * 0.06) * (0.35 + 0.65 * terr);
    h += k * (2 - k) * L3.sideHill * terr * (0.55 + 0.45 * Math.sin(wz * 7.3 + d * sd * 0.09) * Math.cos(wz * 3.1 - d * sd * 0.05));
    if (sd < 0 && seaK > 0) { var q = clamp((d - 9) / 26, 0, 1) * seaK, lvl = SEA_Y - (hillAt(wz) / S * L3.hillK) - (d - 30) * 0.05; h += (lvl - h) * q * (2 - q); }
    return h;
  }
  function ground(wz, lat) {                                  // высота грани под предметом — между четырьмя узлами
    var d = Math.abs(lat) - edge, sd = lat < 0 ? -1 : 1, c = 0; if (d <= 0) return -0.05;
    while (c < GN - 2 && GL[c + 1] < d) c++;
    var f = wz / (GS * STEP), gi = Math.floor(f), a = f - gi, b = clamp((d - GL[c]) / (GL[c + 1] - GL[c]), 0, 1);
    return (nodeH(gi, c, sd) * (1 - b) + nodeH(gi, c + 1, sd) * b) * (1 - a) + (nodeH(gi + 1, c, sd) * (1 - b) + nodeH(gi + 1, c + 1, sd) * b) * a - (c > 1 ? 0.12 : 0);
  }

  function updRoad() {
    var Rw = L3.road, laneW = Rw * LN.laneK, g0 = Math.floor((ln.wz + Z0) / STEP), r, c, i, sd, seaK = PAL.sea;
    edge = Rw + CO;
    SEA_Y = -(1.55 * LN.hillAmp * 0.5 * L3.hillK) - 0.4;
    for (r = 0; r < ROWS; r++) {
      var gi = g0 + r;
      roadAt(gi * STEP - ln.wz, RA);
      rowX[r] = RA.x; rowY[r] = RA.y; rowZ[r] = RA.z; rowRX[r] = RA.rx; rowRZ[r] = RA.rz; rowG[r] = gi;
    }
    var ap = road.asph.geometry.attributes.position, a = ap.array;
    for (r = 0; r < ROWS; r++) {
      var o = r * 6;
      a[o] = rowX[r] - rowRX[r] * Rw; a[o + 1] = rowY[r]; a[o + 2] = rowZ[r] - rowRZ[r] * Rw;
      a[o + 3] = rowX[r] + rowRX[r] * Rw; a[o + 4] = rowY[r]; a[o + 5] = rowZ[r] + rowRZ[r] * Rw;
    }
    ap.needsUpdate = true;
    /* трава: узлы, потом по два треугольника на клетку, диагонали через одну; тон — на грань целиком */
    var G0 = Math.floor(g0 / GS), v = 0;
    for (sd = -1; sd <= 1; sd += 2) for (r = 0; r < GR; r++) {
      roadAt((G0 + r) * GS * STEP - ln.wz, RA);
      for (c = 0; c < GN; c++, v++) {
        var lat = sd * (edge - (c ? 0 : 0.25) + GL[c] * (c < 2 ? 1 : 0.88 + 0.24 * hash((G0 + r) * 2.3 + c * 7.7 + sd)));
        gX[v] = RA.x + RA.rx * lat; gY[v] = RA.y + nodeH(G0 + r, c, sd); gZ[v] = RA.z + RA.rz * lat;
      }
    }
    var gp = road.grass.geometry.attributes.position, gc = road.grass.geometry.attributes.color, ga = gp.array, gl = gc.array, n = 0;
    function tri(p, q, s, w) {
      var V = [p, q, s], cr = _c.r * w, cg = _c.g * w, cb = _c.b * w;
      for (var j = 0; j < 3; j++, n += 3) { ga[n] = gX[V[j]]; ga[n + 1] = gY[V[j]]; ga[n + 2] = gZ[V[j]]; gl[n] = cr; gl[n + 1] = cg; gl[n + 2] = cb; }
    }
    for (sd = 0; sd < 2; sd++) for (r = 0; r < GR - 1; r++) for (c = 0; c < GN - 1; c++) {
      var v0 = sd * GR * GN + r * GN + c, v1 = v0 + 1, v2 = v0 + GN, v3 = v2 + 1, w1 = 0.95 + 0.11 * hash((G0 + r) * 3.1 + c * 17.3 + sd), w2 = 0.95 + 0.11 * hash((G0 + r) * 5.9 + c * 11.7 + sd), tk = turn((G0 + r) * GS * STEP);
      if (tk > 0) soil(now, c, G0 + r, sd, _c); else soil(was, c, G0 + r, sd, _c);
      if (tk > 0 && tk < 1) _c.lerp(soil(was, c, G0 + r, sd, _c2), 1 - tk);
      if (!sd) { v0 = v1; v1--; v2 = v3; v3--; }              // слева наружу — в другую сторону: иначе грань смотрит вниз
      if ((G0 + r + c) & 1) { tri(v0, v1, v2, w1); tri(v1, v3, v2, w2); } else { tri(v0, v1, v3, w1); tri(v0, v3, v2, w2); }
    }
    gp.needsUpdate = true; gc.needsUpdate = true;
    /* Бордюр — сечение ломаной, как extrude() в track.js turbo-kart-rally (MIT): подъём от асфальта, верх, скат в траву.
       Красно-белый по всей дороге, как в поездке; шашка — два ряда, чтобы на скорости не рябило. */
    var cp = road.curb.geometry.attributes.position, cc = road.curb.geometry.attributes.color, ca = cp.array, cl = cc.array; n = 0;
    for (r = 0; r < ROWS - 1; r++) {
      var red = Math.floor(rowG[r] / 2) % 2 === 0; _c.set(red ? '#e63946' : '#ffffff');
      for (sd = -1; sd <= 1; sd += 2) for (var j = 0; j < 3; j++) {
        var l0 = (Rw + CURB[j * 2]) * sd, d0 = CURB[j * 2 + 1] * L3.curbH, l1 = (Rw + CURB[j * 2 + 2]) * sd, d1 = CURB[j * 2 + 3] * L3.curbH;
        if (sd < 0) quad(ca, n, r, l1, l0, d1, d0); else quad(ca, n, r, l0, l1, d0, d1);   // слева направо, иначе грань смотрит вниз
        paint(cl, n++, j === 1 ? 1 : 0.84);
      }
    }
    cp.needsUpdate = true; cc.needsUpdate = true;
    /* разметка: пунктир между рядами, 2 через 2; в городе — ещё зебра и тротуар: швы плитки и светлый бортик у газона */
    var mp = road.mark.geometry.attributes.position, mc = road.mark.geometry.attributes.color, ma = mp.array; n = 0;
    for (r = 0; r < ROWS - 1; r++) {
      var m4 = (rowG[r] % 4 + 4) % 4, city = placeAt(rowG[r] * STEP).walk, zb = city ? rowG[r] % 80 : 9;
      if (zb < 3) { _c.set('#f4f4ee'); for (i = -3; i < 4; i++) { quad(ma, n, r, i * 1.56 - 0.42, i * 1.56 + 0.42, 0.03, 0.03); paint(mc.array, n++, 1); } }
      for (sd = -1; sd <= 1; sd += 2) {
        if (m4 < 2 && zb > 3 && zb < 79) { quad(ma, n, r, sd * laneW * 0.5 - 0.14, sd * laneW * 0.5 + 0.14, 0.03, 0.03); _c.set('#f4f4ee'); paint(mc.array, n++, 1); }
        if (city) {
          _c.set('#a8967c'); l0 = sd * edge; l1 = sd * (edge + 3.4); quad(ma, n, r, Math.min(l0, l1), Math.max(l0, l1), 0, 0, 0.07); paint(mc.array, n++, 1);
          l0 = sd * (edge + 1.7); quad(ma, n, r, l0 - 0.04, l0 + 0.04, 0, 0); paint(mc.array, n++, 1);
          _c.set('#f6ecd8'); l0 = sd * (edge + 3.5); quad(ma, n, r, l0 - 0.14, l0 + 0.14, 0.02, 0.02); paint(mc.array, n++, 1);
        }
        if (n > road.markN - 3) break;
      }
    }
    for (i = n * 12; i < ma.length; i++) ma[i] = 0;          // остальные плашки — вырожденные
    mp.needsUpdate = true; mc.needsUpdate = true;
    road.sea.visible = seaK > 0;
    if (seaK > 0) road.sea.position.set(0, SEA_Y - hillAt(ln.wz) / S * L3.hillK - (1 - seaK) * 5, -300);
  }
  function paint(cl, n, k) { for (var i = 0; i < 4; i++) { var w = (n * 4 + i) * 3; cl[w] = _c.r * k; cl[w + 1] = _c.g * k; cl[w + 2] = _c.b * k; } }
  /* плашка поперёк полотна от l0 до l1 с высотами краёв d0, d1; f — какую долю ряда она длиной */
  function quad(arr, n, r, l0, l1, d0, d1, f) {
    var o = n * 12, r2 = r + 1; f = f || 1;
    for (var e = 0; e < 2; e++) {
      var k = e * f, x = rowX[r] + (rowX[r2] - rowX[r]) * k, y = rowY[r] + (rowY[r2] - rowY[r]) * k, z = rowZ[r] + (rowZ[r2] - rowZ[r]) * k;
      arr[o] = x + rowRX[r + e] * l0; arr[o + 1] = y + d0; arr[o + 2] = z + rowRZ[r + e] * l0;
      arr[o + 3] = x + rowRX[r + e] * l1; arr[o + 4] = y + d1; arr[o + 5] = z + rowRZ[r + e] * l1; o += 6;
    }
  }

  /* ── ПАЛИТРА И СМЕНА МЕСТА ── Граница нового места одна на всё: дома, земля, рельеф и тротуар начинаются от горизонта и подъезжают
     вместе с дорогой, а небо, дымка и холмы перетекают, пока граница едет к машинке (около трёх секунд). */
  var PA = null, PB = null, PAL = null, palQ = -1, switchWz = -1e9, was = null;
  /* Город — тёплая плитка, газоны и зелёные холмы вместо сплошной серой плиты; остальные места — как в таблице игры. */
  var CITY = { h1: '#9fc79a', h2: '#a3bfd2', grass: '#86bd6c', walk: '#d3c3aa' };
  function full(t) {
    var c = t.name === 'город' ? CITY : t;
    return { s0: t.sky[0], s1: t.sky[1], s2: t.sky[2], h1: c.h1, h2: c.h2, grass: c.grass, road: t.road[0], sun: t.sun ? 1 : 0, peaks: t.far === 'peaks' ? 1 : 0, sea: t.far === 'sea' ? 1 : 0,
             a: t.far === 'city' ? 0.8 : 1, b: t.far === 'sea' ? 0.8 : 1 };
  }
  function num(a, b, k) { return a + (b - a) * k; }
  function updTheme() {
    var t = THEMES[(thForce !== null ? thForce : themeIx) % THEMES.length], i, k;
    if (t !== thRef) {
      thRef = t; was = now; now = place(t); PA = PAL; PB = full(t); palQ = -1; switchWz = ln.wz + 1.24;
      if (!was || ln.t < 0.3) { was = now; PA = PB; switchWz = -1e9; }
    }
    if (switchWz - ln.wz > 1.3) switchWz = -1e9;             // новый заезд: путь пошёл с нуля
    k = Math.round(ez(1 - (switchWz - ln.wz) / 1.24) * 48); if (k === palQ) return;
    palQ = k; k /= 48; PAL = {}; for (i in PB) PAL[i] = typeof PB[i] === 'string' ? mix(PA[i], PB[i], k) : num(PA[i], PB[i], k);
    var th = PAL, x = road.skyC.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, th.s0); gr.addColorStop(0.3, mix(th.s0, th.s1, 0.55)); gr.addColorStop(0.5, th.s1); gr.addColorStop(1, th.s2);
    x.fillStyle = gr; x.fillRect(0, 0, 2, 256); road.skyT.needsUpdate = true;
    /* Дымка — цвет дальнего луга, а не неба: за последним лугом стоят холмы, и белые силуэты на них торчали бы. */
    var mead = mix(th.h1, th.grass, 0.35), haze = mix(mead, th.s2, num(0.12, 0.3, th.sun));
    fog.color.set(haze);
    mats.road.color.set(th.road);
    hemi.color.set(mix(th.s1, '#ffffff', 0.3)); hemi.groundColor.set(mix(th.grass, '#e2cdb4', 0.65));
    road.hills[0].material.color.set(mix(th.h2, th.s2, num(0.1, 0.42, th.sun))); road.hills[1].material.color.set(mix(th.h1, th.s2, num(0.03, 0.12, th.sun)));
    road.hills.forEach(function (m) { m.material.emissive.copy(m.material.color); m.material.color.multiplyScalar(0.8); });     // теневые грани холмов не проваливаются в тёмные заплаты
    /* Горы вырастают, а холмы уходят за горизонт (и наоборот) — без подмены за один кадр. */
    road.hills[1].scale.y = num(th.a, 0.62, th.peaks); road.hills[0].scale.y = Math.max(0.01, th.b * (1 - th.peaks)); road.peaks.scale.y = Math.max(0.01, th.peaks);
    road.hills[0].visible = th.peaks < 0.98; road.peaks.visible = th.peaks > 0.02;
    mats.stars.opacity = 1 - th.sun; road.stars.visible = th.sun < 0.98; road.clouds.visible = th.sun > 0.02;
    mats.sun.opacity = mats.sunH.opacity = th.sun;
    var sg = road.skirt.geometry.attributes, base = new T3.Color(mix(haze, th.h1, 0.5)), hz = new T3.Color(haze);
    for (i = 0; i < sg.color.count; i++) { _c.copy(hz).lerp(base, clamp((sg.position.getY(i) + 95) / 85, 0, 1)); sg.color.setXYZ(i, _c.r, _c.g, _c.b); }
    sg.color.needsUpdate = true;
  }
  function placeAt(wz) { return wz < switchWz ? was : now; }
  function turn(wz) { return ez((wz - switchWz) / 0.2); }      // 0 — прежнее место, 1 — новое; земля меняется на первых метрах за границей
  function place(th) {
    var n = ROW[th.name] ? th.name : 'деревня', f = full(th), city = n === 'город';
    return { id: n, row: ROW[n].split(' '), low: LOW[n], back: n === 'космос' ? ['crystal', 2.6, 'crystal', 1.8] : BACK[th.far] || BACK.forest, dens: n === 'космос' ? 0.12 : DENS[th.far] || 0.52,
             bare: n === 'космос', walk: city ? new T3.Color(CITY.walk) : null, c1: new T3.Color(f.grass), c2: new T3.Color(mix(f.grass, f.h1, 0.45)),
             terr: TERR[n] === undefined ? 1 : TERR[n], sea: f.sea, grass: f.grass, tint: mix(f.h1, '#ffffff', 0.65) };
  }
  /* Цвет клетки земли: у обочины город мощён, дальше газоны и изредка площади. */
  function soil(pl, c, r, sd, out) {
    if (pl.walk && (!c || (c < 4 && hash(Math.floor(r / 3) * 7.1 + sd * 3.3) > 0.7))) return out.copy(pl.walk);
    return out.copy(pl.c1).lerp(pl.c2, c / GN);
  }

  /* Кто как стоит у дороги: дом — фасадом к дороге и к нам, зверь и машина — мордой туда же (нос модели в +x), остальное — как выросло. */
  function yawAt(k, sd, j) {
    return (K.ZOO[k] || K.AUTO[k] || k === 'snowman' || k === 'master' ? (sd < 0 ? -0.6 : Math.PI + 0.6) + (j - 0.5) * 0.5
          : k === 'bench' || k === 'planter' ? -sd * 1.3 : K.FRONT[k] || k === 'cactus' ? -sd * (0.55 + (j - 0.5) * 0.3) : j * 6) + RA.yaw;
  }
  function sway(k, i) { return K.STILL[k] || K.AUTO[k] || k === 'rock' || k === 'stump' || k === 'cactus' ? 0 : Math.sin(T * 1.2 + i) * 0.025; }

  /* ── предметы игры ── */
  var GAME = { star: ['!star', 0.92], fuel: ['!can', 1.55], cone: ['!cone3', 1.25], ball: ['!ball3', 0.58], hedgehog: ['!hedgehog', 1.25], haystack: ['!hay', 1.5], balloon: ['!balloon3', 1.75] };
  /* Слова «дом», «дерево», «куст» в каждом месте показывает местный предмет: в космосе — купол, на пляже — домик на сваях и пальма. Вид
     выбирается один раз, по месту, где предмет родился: на границе мест он не превращается на глазах. */
  var LOCAL = {
    'город':   { house: 'tower', tree: 'tree2', bush: 'bush2' }, 'пляж': { house: 'stilt', tree: 'palm' }, 'джунгли': { house: 'hut', tree: 'jtree', bush: 'bush2' },
    'закат':   { house: 'houseD', tree: 'aut', bush: 'bushA' }, 'космос': { house: 'dome', loc_rock: 'moon' }, 'зима': { house: 'cabin', tree: 'fir', bush: 'bushS' },
    'пустыня': { house: 'adobe', tree: 'palm', bush: 'dry' }
  };
  function sideKind(o) { return o.k3 || (o.k3 = o.t === 'flower' ? o.t : (LOCAL[placeAt(ln.wz + o.z).id] || {})[o.t] || (o.t === 'loc_rock' ? 'mesa' : K.K[o.t] || 'bush')); }
  function sideH(k, t) { return k === 'flower' ? 1.7 : K.AUTO[k] || !K.H[k] ? (PROP_H[t] || 60) * 0.02 : K.H[k] * KS; }
  function isSide(o) { return !o.sky && (o.decor || Math.abs(o.lane) > 1.4); }      // реквизит темы приходит без флага decor, но стоит за обочиной
  /* Ряд предмета в метрах от оси. Предмет обочины не ближе своей полуширины к бордюру: дом не свешивается на дорогу. */
  function latOf(o) {
    var laneW = L3.road * LN.laneK;
    if (o.sky) return o.lane * laneW * 3;
    if (!isSide(o)) return o.lane * laneW;
    var k = sideKind(o), q = kind(k), r = k === 'fence' ? 0.4 : q.r * sideH(k, o.t) / q.h;
    return (o.lane < 0 ? -1 : 1) * Math.max(Math.abs(o.lane) * laneW + 1.6, edge + 0.5 + r);
  }
  var nSh = 0, nHalo = 0, SIDE = [], nSide = 0;
  function shadowAt(x, y, z, r) {
    if (nSh >= SH_N) return;
    _sm.makeScale(r, 1, r * 0.8); _sm.setPosition(x, y + 0.05, z);
    shadowIM.setMatrixAt(nSh++, _sm);
  }
  function fence(x, y, z, h, ry, sc) {                       // забор вдоль дороги: три секции встык
    var w = h / kind('fence').h * 0.99, a = ry + Math.PI / 2;
    for (var i = -1; i < 2; i++) put('fence', x + Math.cos(a) * w * i, y, z - Math.sin(a) * w * i, h * (sc || 1), a);
  }
  function bird(x, y, z, h, ry, a) {
    put('!bird', x, y, z, h, ry, null, 0.1);
    var w = h / kind('!bird').h * kind('!birdW').h; put('!birdW', x, y, z, w, ry, null, 0.1, -a); put('!birdW', x, y, z, w, ry, null, 0.1, a - Math.PI);
  }

  /* Предмет урока вырастает: ребёнок должен разглядеть, что называет. На телефоне звезда у горизонта была точкой. */
  var growT = 0;
  function tall(o) { return isSide(o) ? sideH(sideKind(o), o.t) : (GAME[o.t] || GAME.cone)[1] * (o.t === 'star' ? 2.8 : 1.5); }      // звезда растёт от середины, а не от земли — вдвое выше
  function grown(o) { return clamp((o.t === 'star' ? 7 : 4.6) / tall(o), 1, H < 500 ? 2.6 : 2.1); }
  function grow(o, dt) {
    var me = state === 'lesson' && o === les.obj && !o.sky, k = o.lk || 1;
    if (!me && k === 1) return 1;
    k += ((me ? grown(o) : 1) - k) * (1 - Math.exp(-(me ? 5 : 1.6) * dt));
    return (o.lk = !me && k < 1.02 ? 1 : k);
  }

  function updObjs() {
    nHalo = 0; nSide = 0; var dt = clamp(T - growT, 0, 0.1); growT = T;
    for (var i = 0; i < ln.objs.length; i++) {
      var o = ln.objs[i], zz = o.z;
      if (o.done === 'take' || (o.done === 'over' && o.pop)) continue;   // лопнувший шарик не летит дальше целым
      if (state === 'lesson' && o !== les.obj && LESSON_HIDE[o.t]) continue;
      if (zz > Z1 - 0.05 || zz < Z0 + 0.02) continue;
      roadAt(zz, RA);
      var lat = latOf(o) + (o.fx ? o.fx / S * L3.pxK : 0), x = RA.x + RA.rx * lat, z = RA.z + RA.rz * lat, y = RA.y;
      var sc = clamp((1.1 - zz) / 0.12, 0.05, 1), up = o.air ? o.air * L3.pxK : 0, sd = lat < 0 ? -1 : 1, lk = grow(o, dt);
      if (o.fy) up += o.fy / S * L3.pxK;
      if (o.sky) {
        y += 11 + (o.ph % 1) * 7;
        if (o.t === 'bird') bird(x, y, z, 1.5 * sc, sd < 0 ? Math.PI + 0.7 : -0.7, 0.72 + Math.sin(T * 9 + o.ph) * 0.45);
        else if (o.t === 'balloon') put('!balloon3', x, y - 2, z, 5 * sc, RA.yaw, null, Math.sin(T * 1.1 + o.ph) * 0.06);
        else put('cloud', x, y, z, 2.6 * sc, RA.yaw);
        continue;
      }
      if (isSide(o)) {
        var k = sideKind(o), h = sideH(k, o.t) * lk, q0 = kind(k); y += ground(ln.wz + zz, lat);
        var r0 = q0.r * h / q0.h; reg(zz, lat, r0, sc);
        if (k === 'fence') { fence(x, y, z, h, RA.yaw, sc); continue; }
        put(k, x, y, z, h * sc, yawAt(k, sd, o.ph % 1), null, K.STILL[k] || K.AUTO[k] ? 0 : Math.sin(T * 1.5 + o.ph) * 0.03);
        shadowAt(x, y, z, r0 * 0.9 * sc); continue;
      }
      /* Вдали предметы игры подрастают (у машинки — как были, касания не меняются): на телефоне конус был в несколько пикселей. */
      sc *= (1 + L3.farK * clamp((zz - 0.15) / 0.85, 0, 1)) * lk;
      var rz = o.fly ? o.frotA || 0 : 0, r = 0.6;
      if (o.slow) {
        put('!auto' + Math.max(0, TRAFFIC.indexOf(o.col)), x, y + up + Math.abs(Math.sin(T * 6 + o.ph)) * 0.03, z, 2.2 * sc, RA.yaw + Math.PI / 2, null, rz); r = 1.5;
      } else {
        var gk = GAME[o.t] || GAME.cone, ry = RA.yaw - (o.fly ? 0.4 : Math.PI / 2), dy = 0;            // сбитый кувыркается боком к нам: виден силуэт, а не донышко
        if (o.t === 'star') { dy = Math.max(1.05, 0.8 * sc + 0.15) + Math.sin(T * 3 + o.ph) * 0.12; ry = RA.yaw + Math.sin(T * 1.8 + o.ph) * 0.61; }
        else if (o.t === 'fuel') {
          dy = 0.16 + Math.sin(T * 2.2 + o.ph) * 0.1; ry += Math.sin(T * 0.9 + o.ph) * 0.25;
          if (nHalo < HALO_N) { r = 3.4 * sc; haloIM.setMatrixAt(nHalo++, _sm.compose(_p.set(x, y + dy + 0.7 * sc, z - 0.4), cam.quaternion, _s.set(r, r, r))); r = 0.6; }
        }
        else if (o.t === 'ball') { dy = 0.58 * sc; rz -= T * 3; }
        else if (o.t === 'balloon') dy = -1.05 * sc + Math.sin(T * 2.2 + o.ph) * 0.1;
        else if (o.t === 'hedgehog') { dy = Math.abs(Math.sin(T * 7 + o.ph)) * 0.05; ry += 0.35 * Math.sin(T * 1.3 + o.ph); r = 0.8; }
        else if (o.t === 'haystack') r = 1.15;
        put(gk[0], x, y + up + dy, z, gk[1] * sc, ry, null, rz);
      }
      shadowAt(x, y, z, r * sc * (o.air ? 0.6 : 1));
    }
  }

  /* Пейзаж вдоль дороги стоит по сетке мира и касаний не имеет. Где рядом вырос предмет игры (слово «дом»), сосед уступает место:
     сжимается ровно настолько, насколько тот показался. */
  function reg(zz, lat, r, k) { var e = SIDE[nSide] || (SIDE[nSide] = {}); nSide++; e.z = zz; e.lat = lat; e.r = r; e.k = k; }
  function free(zz, lat, r, n) {
    var k = 1;
    for (var i = 0; i < n; i++) { var e = SIDE[i]; if (Math.abs(e.lat - lat) < (e.r + r) * 0.9 && Math.abs(e.z - zz) * L3.depth < (e.r + r) * 0.9) k = Math.min(k, 1 - e.k); }
    return k;
  }
  /* Ступень 2 (R3D.lite): каждого второго места мелочи нет. На ходу редеет только то, что ещё не выехало из-за края, — на глазах
     ничего не пропадает. */
  var lite = false, thinAt = -1e9;
  function thin(i, sd, wz) { return lite && wz > thinAt && ((i + (sd > 0 ? 1 : 0)) & 1) === 1; }
  function span(sp, fn) {                                     // места через sp по обе стороны, привязаны к миру
    for (var i = Math.floor((ln.wz + Z0 + 0.02) / sp) + 1, e = Math.floor((ln.wz + 1.24) / sp); i <= e; i++) for (var sd = -1; sd <= 1; sd += 2) fn(i, sd, placeAt(i * sp), sp);
  }
  function at(wz, lat) { roadAt(wz - ln.wz, RA); _pt.x = RA.x + RA.rx * lat; _pt.y = RA.y + ground(wz, lat); _pt.z = RA.z + RA.rz * lat; return _pt; }
  /* За краем кадра не ставим: это лишние вызовы и треугольники. */
  function seen(x, z, r) {
    var dx = x - cam.position.x, dz = z - cam.position.z, dep = dx * _fw.x + dz * _fw.z;
    return dep > -r && Math.abs(dx * _fw.z - dz * _fw.x) < dep * cam.aspect * Math.tan(cam.fov * Math.PI / 360) + r * 1.6 + 1;
  }
  var _pt = { x: 0, y: 0, z: 0 };
  function updScenery() {
    var nObj = nSide;                                        // дома уступают только предметам игры, мелочь — ещё и домам
    span(0.112, function (i, sd, pl, sp) {
      var L = pl.row, len = L.length, id = sd < 0 ? i : i + (len >> 1), k = L[((id % len) + len) % len], h1 = hash(i * 2 + sd * 0.7), h2 = hash(i * 3.7 + sd * 5.1);
      var q = kind(k), h = (k === 'lamp' ? 3.9 : k === 'crater' ? 0.32 : k === 'fern' ? 1.3 : K.H[k] ? K.H[k] * (k.indexOf('tower') ? KS : 1.15) : (PROP_H[k] || 78) * 0.02) * (0.92 + h1 * 0.18), r = q.r * h / q.h, wz = (i + (h2 - 0.5) * 0.35) * sp;
      if (k === 'chest') h = 1.2;
      var lat = sd * (edge + (k === 'lamp' ? 0.55 : k === 'fence' ? 1.5 : 0.9 + r + h2 * (K.FRONT[k] ? 2.6 : 5))), f = free(wz - ln.wz, lat, r, nObj);
      if (K.ZOO[k]) f *= clamp((0.62 - wz + ln.wz) / 0.1, 0, 1);
      if (f <= 0.02) return;
      reg(wz - ln.wz, lat, r, f);
      var p = at(wz, lat), x = p.x, y = p.y, z = p.z; if (!seen(x, z, r)) return;
      if (k === 'fence') { fence(x, y, z, h, RA.yaw, f); return; }
      put(k, x, y, z, h * f, yawAt(k, sd, h1), k === 'tower' ? K.TOWER[((i % 5) + 5) % 5] : null, sway(k, i));
      if (k !== 'crater') shadowAt(x, y, z, r * f * (K.STILL[k] || K.ZOO[k] || K.AUTO[k] ? 0.95 : 0.65));
    });
    span(0.044, function (i, sd, pl, sp) {
      if (thin(i, sd, i * sp)) return;
      var h1 = hash(i * 5.1 + sd * 2.3), h2 = hash(i * 2.9 + sd * 7.1); if (h1 < 0.45) return;
      if (i * sp - ln.wz > 0.84) return;
      var L = pl.low, n = Math.floor(hash(i * 7.7 + sd * 3.3) * L.length / 2) * 2, k = L[n], h = L[n + 1] * (0.85 + h2 * 0.35), q = kind(k), r = q.r * h / q.h, wz = (i + h2 * 0.5) * sp;
      var lat = sd * (edge + 0.35 + r + h2 * h2 * 4.5), f = free(wz - ln.wz, lat, r, nSide) * clamp((0.84 - wz + ln.wz) / 0.1, 0, 1); if (f <= 0.02) return;      // мелочь подрастает с середины дороги: дальше её не разглядеть
      var p = at(wz, lat); if (seen(p.x, p.z, r)) put(k, p.x, p.y, p.z, h * f, yawAt(k, sd, h1), null, sway(k, i));
      if (h > 0.4 && Math.abs(wz - ln.wz) < 0.8) shadowAt(p.x, p.y, p.z, r * f * 0.9);
    });
    span(0.034, function (i, sd, pl, sp) {
      if (thin(i, sd, i * sp)) return;
      var h1 = hash(i * 1.9 + sd * 3.1), h2 = hash(i * 2.7 + sd * 8.3); if (h1 > pl.dens || (sd < 0 && pl.id === 'пляж')) return;
      var L = pl.back, n = Math.floor(hash(i * 4.7 + sd) * L.length / 2) * 2, k = L[n], own = !!OWN[k], city = k === 'block', wz = i * sp, lat = sd * (edge + (city ? 24 : 15) + h2 * (city ? 36 : 46));
      var p = at(wz, lat), h = L[n + 1] * (0.8 + hash(i * 6.1 + sd) * 0.45) * (city ? road.far.scale.y : 1);      // на телефоне кварталы ниже: не закрывают солнце
      if (seen(p.x, p.z, h * 0.5)) put(k, p.x, p.y - (city ? 0.3 : 0), p.z, h, city ? RA.yaw : h1 * 6, city ? BLOCKC[Math.floor(hash(i * 3.3 + sd) * 5)] : own ? pl.tint : null, 0, 0, city ? 0.8 : 1);
    });
    span(0.022, function (i, sd, pl, sp) {
      if (i * sp - ln.wz > 0.85 || thin(i, sd, i * sp)) return;
      var h1 = hash(i * 1.1 + sd * 6.7), h2 = hash(i * 2.3 + sd * 1.9); if (pl.bare || h1 < 0.4) return;
      var p = at((i + h2) * sp, sd * (edge + (pl.walk ? 3.9 : 0.2) + h2 * 9)), s = 0.45 + h1 * 0.4; _c2.set(pl.grass).multiplyScalar(0.8 + h1 * 0.28);
      if (seen(p.x, p.z, 0.3)) put('tuft', p.x, p.y, p.z, s, h1 * 6, _c2);
    });
  }

  /* ── ГЕРОЙ: та же модель, что в гараже и поездке, только спиной. Рост — как в поездке: трак 2,67 м, остальные к нему в тех же долях.
     Пока модель едет по сети, место пустует; не загрузилась — простая коробка в цвете машинки. ── */
  function heroH() { return 2.67 * car.h / 146 * L3.heroK; }
  function boxCar(id) {
    var c = CAR_BACK[id] || CAR_BACK.race, p = K.part, P = [p(box(1.95, 0.62, 3.5), c[0], [0, 0.8, 0]), p(box(2, 0.2, 3.52), c[1], [0, 0.7, 0]), p(box(1.5, 0.6, 1.8), c[0], [0, 1.4, 0.1]),
      p(box(1.2, 0.4, 1.84), '#8fd3ff', [0, 1.4, 0.1]), p(box(0.4, 0.2, 3.56), '#ff3b3b', [-0.7, 0.95, 0.02]), p(box(0.4, 0.2, 3.56), '#ff3b3b', [0.7, 0.95, 0.02])], g = new T3.Group();
    for (var i = 0; i < 4; i++) P.push(p(cyl(0.48, 0.48, 0.44, 10), '#2b2140', [i % 2 ? 0.95 : -0.95, 0.48, i < 2 ? -1.1 : 1.1], [0, 0, Math.PI / 2]));
    var m = new T3.Mesh(K.merge(P), mats.toy); m.castShadow = true; g.add(m); g.scale.setScalar(heroH() / 1.75);
    return { g: g, body: m, wl: [], r: 0.48 };
  }
  var hop = { t: 9, land: 9, amp: 0, air: false, vy: 0, tuck: 0 }, lean = 0, bodyT = 0, bodyP = 0;
  function ez(k) { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }
  /* Прыжок — тот же рисунок, что в поездке (hopStep): приседает перед отрывом, вытягивается в полёте, пружинит при посадке. Только картинка. */
  function hopStep(dt) {
    var h = hop, air = ln.y > 0, s = 1, v = ln.vy / (LN.jumpV * S);
    h.t += dt; h.land += dt;
    if (air && !h.air) h.t = 0;
    if (!air && h.air) { h.land = 0; h.amp = clamp(-h.vy / (LN.jumpV * S), 0.5, 1.2); }
    h.air = air; h.vy = ln.vy; h.tuck += ((air && h.t > 0.1 ? 1 : 0) - h.tuck) * Math.min(1, dt * 16);
    if (h.t < 0.1) s -= 0.24 * Math.sin(Math.PI * Math.sqrt(h.t / 0.1));
    if (air) s += (v > 0 ? 0.18 * Math.min(1, v) : 0.08 * Math.min(1, -v)) * ez((h.t - 0.06) / 0.09);
    else if (h.land < 0.16) s -= L3.squash * h.amp * Math.sin(Math.PI * h.land / 0.16);
    else if (h.land < 0.36) s += L3.squash * 0.3 * h.amp * Math.sin(Math.PI * (h.land - 0.16) / 0.2);
    return s;
  }
  function updPlayer() {
    Hero3D.load();                                         // модель героя догружается сама
    var id = car && car.id || 'race', hero = Hero3D.has(id), key = hero || !Hero3D.wait(id) ? id + '/' + (carPaint || '') + (hero ? '/h' : '') : '';
    if (carKey !== key) {
      if (player) { scene.remove(player.g); if (player.hero) player.hero.dispose(); else player.body.geometry.dispose(); player = null; }
      if (hero) {
        var hm = Hero3D.make(id, heroH(), carPaint);
        hm.g.rotation.y = Math.PI;                           // нос — от камеры
        hm.g.traverse(function (e) {
          if (!e.isMesh) return;
          var q = e.geometry; if ((q.index || q.attributes.position).count < 1200) e.castShadow = false;
          if (q.type === 'ExtrudeGeometry') e.visible = false;        // бампер под улыбкой
        });
        hm.eyes.concat(hm.mouth, hm.oh).forEach(function (e) { e.visible = false; });   // лица со спины не видно: дюжина лишних вызовов; в тень идут только кузов и шины
        player = { g: hm.holder, body: hm.body, wl: hm.wheels, r: hm.r, hero: hm };
      } else if (key) player = boxCar(id);
      if (player) scene.add(player.g);
      carKey = key;
    }
    var laneW = L3.road * LN.laneK, steer = clamp(Lane.steer(), -1, 1) - ln.x, dt = clamp(ln.t - bodyT, 0, 0.1); bodyT = ln.t;
    roadAt(0, RA);
    var lat = ln.x * laneW, x = RA.x + RA.rx * lat, z = RA.z + RA.rz * lat, y = RA.y;
    CAR.x = x; CAR.z = z;
    var sy = hopStep(dt), air = ln.y > 0, jump = ln.y / S * L3.jumpK * (air && hop.t < 0.1 ? ez(hop.t / 0.1) : 1);
    var slope = Math.atan((rY(0.02) - rY(-0.02)) / (0.04 * L3.depth)), pT = slope;
    /* В воздухе уклон дороги больше не держит кузов: он следует за вертикальной скоростью — нос вверх на взлёте, вниз на спуске. */
    if (air) pT = clamp(Math.atan2(ln.vy / S * L3.jumpK, Math.max(4, ln.spd * L3.depth)) * L3.airPitch, -0.3, 0.3);
    bodyP += (pT - bodyP) * (1 - Math.exp(-(air ? 4 : 12) * dt));
    /* Перестроение: корпус ложится в сторону нового ряда, как велосипедист; колёса почти не отрываются. */
    lean += (clamp(ln.vx * 0.075, -0.2, 0.2) - lean) * (1 - Math.exp(-12 * dt));
    /* Удар: корпус откатывается к нам и вскидывает нос на треть секунды — то же «ой», что в поездке. */
    var q = ln.hitT > 0 ? 0.9 - ln.hitT : 9, ow = q < 0.34 ? Math.sin(Math.PI * Math.sqrt(Math.max(0, q) / 0.34)) : 0;
    sun.position.set(x + 5.4, y + 14.4, z + 8.3); sun.target.position.set(x, y + jump * 0.3, z);   // тень — только от машинки: окно теневой камеры едет за ней
    var dw = ln.wz - lastWz; lastWz = ln.wz;
    if (!player) return;
    player.g.position.set(x, y + jump + (ln.sy || 0) / S * L3.pxK * 0.5, z + ow * 0.6);
    player.g.rotation.set(bodyP + (ln.pitch || 0) + ow * 0.12, RA.yaw - steer * 0.26, -lean * 0.3, 'YXZ');
    if (lite) {                                             // вместо настоящей тени — пятно по форме машинки; в прыжке меньше
      var sk = 1 - 0.35 * clamp(jump / 2.5, 0, 1);
      _sm.compose(_p.set(x, y + 0.05, z), _q.setFromEuler(_e.set(slope, RA.yaw, 0)), _s.set(1.2 * sk, 1, 1.95 * sk)); shadowIM.setMatrixAt(nSh++, _sm);
    }
    var b = player.body, w = 1 / Math.sqrt(sy), h3 = player.hero, vRel = clamp((ln.spd - LN.spd0) / Math.max(0.01, LN.spdMax - LN.spd0), 0, 1);
    b.scale.set(w * (1 + ow * 0.05), sy, w * (1 - ow * 0.08));
    b.rotation.z = lean * (h3 ? 1 : -1);                    // модель развёрнута носом от камеры — знак обратный
    /* дрожь кузова на скорости — как chassis в pmndrs/racing-game (MIT): sin(20t)·v/vmax */
    b.rotation.x = air ? 0 : Math.sin(ln.t * 20) * vRel * L3.vib;
    if (!h3) return;
    b.position.y = h3.y0 + Math.sin(T * 2.3) * 0.015;        // мотор «дышит»
    if (dw > 0 && dw < 0.2) wheelA += dw * L3.depth / player.r;
    for (var j = 0; j < 4; j++) {
      player.wl[j].rotation.x = wheelA;
      player.wl[j].position.y = (h3.r / h3.k) * (1 - 0.13 * hop.tuck); player.wl[j].position.z = h3.zw[j] * (1 - 0.05 * hop.tuck);
    }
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
  function project(zz, lane, up, out, lat) {
    if (st !== 2 || !drew || !cam) return null;
    roadAt(zz, RP);
    if (lat === undefined) lat = lane * L3.road * LN.laneK;
    _pv = _pv || new T3.Vector3();
    _pv.set(RP.x + RP.rx * lat, RP.y + (up || 0), RP.z + RP.rz * lat).project(cam);
    out = out || {};
    out.x = (_pv.x + 1) / 2 * W; out.y = (1 - _pv.y) / 2 * H;
    return out;
  }
  function projObj(o, up, out) {
    if (st !== 2 || !now) return null;
    var lat = latOf(o), h = o.sky ? 11 + (o.ph % 1) * 7 : o.air ? o.air * L3.pxK : isSide(o) ? ground(ln.wz + o.z, lat) : 0;
    if (state === 'lesson' && o === les.obj && !o.sky) up = Math.max(up || 0, tall(o) * grown(o) * 0.5);   // кружок урока — вокруг выросшего предмета
    return project(o.z, o.lane, h + (up || 0), out, lat);
  }

  /* Точка над крышей героя — там живёт подпись награды. */
  function roof(out) { return project(0, ln.x, ln.y / S * L3.jumpK + heroH() * 1.12, out); }

  /* ── Камера-преследователь: порт ChaseCamera.update из turbo-kart-rally src/camera.js (MIT,
     BridgeMind 2026). Смещение камеры хранится ОТНОСИТЕЛЬНО машинки (нет отставания, зависящего
     от скорости) и тянется к желаемому пружиной; курс догоняет поворот дороги с запаздыванием —
     на изгибе машинку видно чуть сбоку; высота сглаживается отдельно и в мировых метрах,
     в прыжке медленнее — кадр не дёргается. Взгляд — в точку дороги впереди. Время — игровое
     (ln.t): пауза замирает, рестарт ставит камеру на место без проезда. ── */
  var CAR = { x: 0, z: 0 }, _fw = null;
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
    var tLat = ln.x * laneW * L3.camFollow, base = hillAt(ln.wz) / S * L3.hillK, jumpM = ln.y / S * L3.jumpK, hz = L3.horizon - vlift;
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
    var wantY = base + L3.camUp + mon + lift;
    if (snap) c.yw = wantY; else c.yw += (wantY - c.yw) * kk(L3.camLift, dt);
    /* Прыжок — отдельно и без запаздывания: камера берёт только долю его высоты. Раньше она догоняла машинку и на посадке
       оставалась наверху — герой проваливался под кнопки. */
    var cy = c.yw - base + jumpM * L3.camJump * Math.min(1, jumpM / 0.5), czz = -c.oz / D;               // камера позади: глубина отрицательная
    cy = Math.max(cy, rY(czz) + 1.0, jumpM + 0.8);
    /* взгляд: направление на дорогу впереди, по вертикали — почти горизонт + наклон за склоном */
    var la = L3.camLook + vRel * 0.03;
    roadAt(la, RB);
    var lx = RB.x + RB.rx * c.lat - ax, lz = RB.z + RB.rz * c.lat - az, lk = snap ? 1 : kk(12, dt);
    c.lx += (lx - c.lx) * lk; c.lz += (lz - c.lz) * lk;
    var pit = Math.atan((rY(la) - rY(czz)) / ((la - czz) * D)) * L3.camHill;
    c.pit += (pit - c.pit) * lk;
    /* Колёса всегда выше кнопок: на перегибах камера опускается ровно настолько, чтобы низ задних колёс не дошёл до верхнего края. */
    var zr = heroH() * 0.62 + 0.3, up = Math.atan((padTop - 0.02 - hz) * 2 * Math.tan(c.fov * Math.PI / 360)) - c.pit;
    cy = Math.max(Math.min(cy, jumpM + rY(-zr / D) + (dist - zr) * Math.tan(up)), rY(czz) + 1);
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
    /* Солнце — там же, где в поездке: справа вверху. Точка экрана, а не мира: иначе на подъёме край кадра резал лицо; в повороте чуть смещается. */
    cam.getWorldDirection(_fw || (_fw = new T3.Vector3())); var ln0 = Math.sqrt(_fw.x * _fw.x + _fw.z * _fw.z) || 1, yaw = Math.atan2(_fw.x, -_fw.z);
    cam.updateMatrixWorld(); sunAt(clamp((H < 500 ? 0.7 : 0.73) - yaw * 0.12, 0.66, H < 500 ? 0.735 : 0.78), 0.13);
    _fw.x /= ln0; _fw.z /= ln0;
    var sunIm = Plat3D.prop('sun') || imgOf('sun');
    road.sun.visible = road.sunH.visible = PAL.sun > 0.02 && ok(sunIm);
    if (road.sun.visible && (!mats.sun.map || mats.sun.map.image !== sunIm)) {
      if (mats.sun.map) mats.sun.map.dispose();
      var stx = new T3.Texture(sunIm); stx.colorSpace = T3.SRGBColorSpace; stx.needsUpdate = true;
      mats.sun.map = stx; mats.sun.needsUpdate = true;
      sunK = iw(sunIm) / ih(sunIm);
    }
    road.far.position.set(cam.position.x, rY(0.6) * 0.3, cam.position.z);
    /* Холмы держатся у своей высоты в кадре: на спуске камера клюёт вниз, и они закрывали солнце. На телефоне горизонт выше — холмы ниже. */
    var fy = Math.tan(Math.min(0, c.pit)) * 270, fk = (L3.horizon - vlift) / 0.4; road.hills.concat(road.peaks, road.clouds).forEach(function (m, i) { m.position.y = fy * [1.4, 1, 1.4, 2.2][i] / fk - (i > 2 ? 260 * (1 - PAL.sun) : 0); });
    road.far.scale.y = fk; road.skirt.scale.y = 1 / fk; road.clouds.rotation.y = Math.sin(T * 0.01) * 0.25;
    fog.near = dist + L3.fogNear * D; fog.far = dist + L3.fogFar * D;
  }

  function sunAt(sx, sy) {
    var hf = 2 * Math.tan(cam.fov * Math.PI / 360) * 600 / (cam.view ? cam.view.fullHeight : H), hz = L3.horizon - vlift;   // метров на пиксель на глубине 600: облака (720) солнце не закрывают
    road.sun.position.set((sx - 0.5) * W * hf, (hz - sy) * H * hf, -600); cam.localToWorld(road.sun.position); road.sunH.position.copy(road.sun.position);
    road.sun.scale.y = 0.165 * H * hf; road.sun.scale.x = road.sun.scale.y * sunK; road.sunH.scale.setScalar(0.5 * H * hf);
  }
  var sunK = 1;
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
  var vhz = 0, vfov = 0;
  /* На телефоне лёжа экранные кнопки занимают нижнюю пятую часть кадра, и машинка уезжала под
     «ПРЫЖОК». Если кнопки отнимают больше 7 % высоты — весь вид поднимается на эту разницу. */
  var vlift = 0, vliftWas = 0, vliftT = -1, padTop = 1;
  function padLift() {
    if (T - vliftT < 0.5 && T >= vliftT) return;
    vliftT = T;
    var el = document.getElementById('kS'), r = el && el.getBoundingClientRect();
    vlift = r && r.height > 0 ? clamp((H - r.top) / H - 0.07, 0, 0.15) : 0; padTop = 1;
    ['kS', 'kL', 'kR'].forEach(function (id) { var e = document.getElementById(id), q = e && e.getBoundingClientRect(); if (q && q.height > 0) padTop = Math.min(padTop, q.top / H); });
  }

  function render() {
    if (!ensure()) return;
    var t0 = performance.now();
    var dpr = R3D.frame(L3.dpr, L3.on), k;
    try {
      nSh = 0; for (k in IM) IM[k].n = 0;
      if (!lite && R3D.lite(scene)) { lite = true; if (frames) thinAt = ln.wz + 1.24; }
      if (ln.wz + 1.24 < thinAt) thinAt = -1e9;              // новый заезд — всё сначала
      frames++;
      updTheme(); R.setClearColor(fog.color); updRoad(); updPlayer(); updCam(); updObjs(); updScenery(); updStreaks();
      /* проекция пересчитывается, только когда угол обзора сдвинулся заметно (как в ChaseCamera) */
      padLift();
      if (W !== vw || H !== vh || dpr !== vdpr || L3.horizon !== vhz || vlift !== vliftWas || Math.abs(CS.fov - vfov) > 0.01) fitView(dpr);
      for (k in IM) { var o = IM[k]; o.m.count = o.n; o.m.visible = o.n > 0; if (o.n) o.m.instanceMatrix.needsUpdate = o.m.instanceColor.needsUpdate = true; }
      shadowIM.count = nSh; shadowIM.instanceMatrix.needsUpdate = true;
      haloIM.count = nHalo; haloIM.visible = nHalo > 0; if (nHalo) haloIM.instanceMatrix.needsUpdate = true;
      R.render(scene, cam);
    } catch (e) { fail(e); return; }
    drew = true;
    ms = performance.now() - t0;
  }
  /* Холст скрывает и контекст отдаёт R3D.post(); здесь — только своя сцена. */
  function dispose() {
    if (st !== 2) return;
    try {
      if (player && player.hero) player.hero.dispose();
      scene.traverse(function (o) { if (o.geometry) o.geometry.dispose(); });
      road.hills.forEach(function (m) { m.material.dispose(); }); road.skyT.dispose();
      for (var k in mats) { if (mats[k].map) mats[k].map.dispose(); mats[k].dispose(); }
    } catch (e) {}
    CS.on = false;
    R = null; scene = null; K = null; IM = {}; player = null; carKey = ''; thRef = now = was = PAL = null; mats = {}; road = {}; drew = false;
    lite = false; thinAt = -1e9; frames = 0;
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
    project: project, projObj: projObj, roof: roof,
    lost: fail, release: dispose,
    stats: function () { return R ? { calls: R.info.render.calls, tris: R.info.render.triangles, ms: +ms.toFixed(2), st: st, dpr: vdpr, fov: +CS.fov.toFixed(2), shake: +CS.shake.toFixed(3), roll: +CS.roll.toFixed(4) } : { st: st }; }
  };
})();
