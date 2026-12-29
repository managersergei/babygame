// Картинки для 2D-запаса: снимки ТЕХ ЖЕ гранёных моделей, что едут в 3D: герои (32c-hero3d.js, make) со всеми скинами и без колёс,
// колесо, мастер, поезд с вагоном и тоннелем, робот, монстрики и весь мир поездки: дома, деревья, звери, техника, предметы дороги,
// дальний план (17b-plat3d.js, propParts).
//   node tools/shoot-toys.mjs                 переснять всё на свои места (png + webp)
//   node tools/shoot-toys.mjs --only fire     только имена, начинающиеся так (можно через запятую)
//   node tools/shoot-toys.mjs --out ПАПКА     снять в сторону, посмотреть
// Поменялась модель в propParts() — переснять, посмотреть глазами обновить ряды HAND в tools/check_dirs.py и прогнать его.
// Файлы игры не меняются: помощник дописывается в страницу на лету, внутрь Plat3D, и живёт только в этом запуске.
// Сервер поднимается сам на BG_PORT (8865). Нейросетей и сторонних адресов здесь нет.
import { spawn } from "node:child_process";
import { createRequire } from "node:module"; import { pathToFileURL, fileURLToPath } from "node:url";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs"; import { join, dirname } from "node:path";
async function loadChromium() { for (const b of [import.meta.url, pathToFileURL(process.cwd() + "/").href]) for (const n of ["playwright", "@playwright/test"]) { try { const r = createRequire(b); const m = await import(pathToFileURL(r.resolve(n)).href); return m.chromium ?? m.default.chromium; } catch {} } console.error("нет playwright: npm install"); process.exit(2); }

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const oi = process.argv.indexOf("--out"), OUT = oi < 0 ? "" : process.argv[oi + 1];
const ni = process.argv.indexOf("--only"), ONLY = ni < 0 ? [""] : process.argv[ni + 1].split(",");
const PORT = +process.env.BG_PORT || 8865, B = `http://127.0.0.1:${PORT}/`;
const HI = 640, SIDE = 1600, Q = 0.86;              // высота файла, сторона холста съёмки, качество webp

/* Развороты — как в 3D-поездке: робот -0,75 (updRobot), монстрики MON_RY = 4,0. Нос модели смотрит в +X,
   поэтому cos(ry) > 0 — вправо, < 0 — влево. Кадров столько, сколько было у старых картинок. */
const JOBS = [["robot", -0.75, ["robot"]], ...["a", "b", "c", "d"].map(k => ["mon_" + k, 4.0, ["monster_" + k, "monster_" + k + "_run"]]), ["master", -Math.PI / 2 - 0.35, ["master"]]];
/* Герои. Рамка файла прежняя до пикселя: по её пропорциям считается хитбокс (ASPECT в 03-images.js). Модель вписана в рамку и стоит
   на нижнем крае; у всех скинов одной машинки масштаб и место общие. _d1…_d3 — огорчён, кузов клюёт носом; _w1…_w4 — снято столько колёс
   (порядок как в 3D-ремонте: ближнее переднее, ближнее заднее, дальние), под пустыми осями — подставки. */
const CARS = { monster: [640, 549], fire: [640, 624], race: [640, 369], police: [640, 501] };
/* Поезд снят вдоль 2D-рельсов (15-background.js, railAt): голова влево-вниз, к зрителю. У паровоза и вагона рамка общая,
   начало координат модели — посередине ширины, ANCH высоты от низа: оба рисуются одним вызовом с одним масштабом. */
const TRAIN = { train: ["train", -1.99], wagon: ["wagon", -1.99], tunnel: ["tunnel", -0.42] }, TILT = 0.5;

/* МИР: имя файла → [модель, разворот, ширина, высота рамки, якорь, наклон камеры]. Рамка — как у прежнего
   файла: модель вписана в неё целиком и стоит на нижнем крае, по середине. Разворот — тот же, что ставит 3D-поездка (yaw3, POSE,
   P3.zooYaw = 3,8 с разбросом до 4,2, AUTO_RY, FLY_RY). «_b», «_c» — другая поза той же модели. Доля рамки под моделью печатается: по ней сведён PROP_H. */
const ZOO = 4.15, FLY = 3.7, AUTO = -0.85, HP = Math.PI / 2;
const WORLD = {
  house: ["house", 0.06, 640, 621], bush: ["bush", 0, 563, 640], fuel: ["can", -HP + 0.4, 563, 640], fuel_empty: ["canSad", -HP + 0.4, 426, 640], star: ["star", -0.3, 640, 628], sun: ["sun", -HP, 420, 408, 1],
  chest: ["chest", -0.45, 640, 622], paint: ["bucket#2f3440", 0.3, 635, 640], paint_red: ["bucket#d62828", 0.3, 635, 640], paint_yellow: ["bucket#f2c200", 0.3, 635, 640], crossing: ["signal", -0.15, 266, 640],
  cow: ["cow", ZOO, 565, 640], horse: ["horse", ZOO, 566, 640], chicken: ["chicken", ZOO, 470, 640], sheep: ["sheep", ZOO, 569, 640],
  cat: ["cat", ZOO, 437, 640], dog: ["dog", ZOO, 518, 640], bunny: ["bunny", ZOO, 596, 640], loc_monkey: ["monkey", ZOO, 552, 640], hedgehog: ["hedgehog", ZOO - 0.1, 624, 640],
  bird: ["bird", FLY, 640, 612, 1], butterfly: ["fly", FLY, 609, 640, 1],
  plane: ["plane", Math.PI - FLY, 640, 429, 1],
  haystack: ["hay", 0, 640, 487], windmill: ["mill", 0, 640, 637], sail: ["sail", 0, 512, 512, 2], tree: ["tree", 0.35, 540, 640], fence: ["fence", 0, 640, 490], daisies: ["daisy", 0, 640, 558], flower: ["flower", 0, 436, 640], mushroom: ["mushroom", 0, 417, 485],
  loc_tower: ["tower", 0.2, 606, 640], loc_shop: ["shop", 0.15, 640, 499], loc_palm: ["palm", 0.4, 533, 640], loc_umbrella: ["umbrella", 0, 591, 640], loc_jungle: ["jtree", 0.3, 542, 640], loc_rock: ["moon", 0.4, 626, 640], loc_rocket: ["rocket", 0.15, 472, 640],
  loc_fir: ["fir2", 0.3, 573, 640], loc_snowman: ["snowman", -1.15, 514, 640], launchpad: ["pad", 0.15, 595, 640],
  car_red: ["car_red", AUTO, 640, 351], bus: ["bus", AUTO, 640, 487], ambulance: ["ambulance", AUTO, 640, 562], tractor: ["tractor", AUTO, 640, 626], garbage: ["garbage", AUTO, 640, 477], tow: ["tow", AUTO, 640, 527], excavator: ["excavator", AUTO, 640, 549],
  apple: ["apple", 0.2, 523, 640], balloon: ["balloon3", 0.2, 339, 640], coin: ["coin", 0, 615, 640], cone: ["cone3", 0.3, 485, 640], ball: ["ball3", 0.4, 611, 640, 1], arch: ["arch", 0, 900, 706], ramp: ["ramp", 0, 640, 381],
  /* новое: то, во что 3D переодевает место (ALT и низкий ряд в updProps) */
  houseB: ["houseB", 0.12, 400, 512], houseD: ["houseD", 0.12, 560, 512], cloud: ["cloud", 0, 520, 385, 1],
  mesa: ["mesa", 0.4, 400, 400], adobe: ["adobe", 0.15, 512, 512], aut: ["aut", 0.3, 460, 512], cactus: ["cactus", 0.1, 260, 360], crystal: ["crystal", 0.2, 260, 320], palmlet: ["palmlet", 0.2, 320, 280], bushA: ["bushA", 0, 400, 260],
  /* местные дома и мелочь обочины: «руль» и лужайка перед дорогой. Ширина 0 — рамка по модели, высота задана */
  barn: ["barn", 0.12, 0, 360], stilt: ["stilt", 0.12, 0, 400], hut: ["hut", 0.12, 0, 360], dome: ["dome", 0.12, 0, 300], cabin: ["cabin", 0.12, 0, 360], tent: ["tent", 0.12, 0, 320], lamp: ["lamp", 0, 0, 420], tree3: ["tree3", 0.3, 0, 460],
  stump: ["stump", 0.3, 0, 180], tulip: ["tulip", 0, 0, 200], rock: ["rock", 0.4, 0, 150], fern: ["fern", 0.2, 0, 200], planter: ["planter", -0.2, 0, 180], bench: ["bench", -0.2, 0, 180], hydrant: ["hydrant", 0, 0, 180],
  shell: ["shell", 0.3, 0, 90, 0, 0.4], starfish: ["starfish", 0.3, 0, 80, 0, 0.6], drift: ["drift", 0, 0, 110], dry: ["dry", 0.2, 0, 160], crater: ["crater", 0, 0, 90, 0, 0.35],
  /* попутные машины «руля» сзади — четыре цвета TRAFFIC (33-lane.js) */
  auto0: ["auto#0", HP, 0, 300, 0, 0.3], auto1: ["auto#1", HP, 0, 300, 0, 0.3], auto2: ["auto#2", HP, 0, 300, 0, 0.3], auto3: ["auto#3", HP, 0, 300, 0, 0.3],
  /* дальний план: белое, игра красит под место (умножением, как instanceColor в 3D) */
  far_hill: ["far_hill", 0, 640, 126, 3, 0], far_peak: ["far_peak", 0.3, 420, 185, 0, 0], far_fir: ["far_fir", 0.4, 220, 400, 0, 0.1], far_round: ["far_round", 0.4, 260, 400, 0, 0.1], far_jungle: ["far_jungle", 0.3, 320, 400, 0, 0.1], far_city: ["far_city", 0.12, 260, 420, 0, 0.1]
};
/* Кадры одной модели снимаются вместе: масштаб и место у них общие, иначе зверь прыгает при смене кадра. */
const POSES = { cow: ["", "_b", "_c"], hedgehog: ["", "_b"], bird: ["", "_b", "_c"], butterfly: ["", "_b", "_c"] };

/* Выполняется внутри Plat3D: видит TT, propParts, merge, toyMat, temps. Свет и наклон камеры — как в Hero3D.pose(). */
function shoot(kind, ry, n, SIDE, HI, Q) {
  if (st !== 2) { TT = R3D.T(); temps(); }
  var P = propParts()[kind], raw = [], x0 = SIDE, y0 = SIDE, x1 = -1, y1 = -1, f, x, y;
  /* шаг: у монстриков детали 6–8 и 9–11 — ступня, рука, ладонь каждой стороны (mon() в propParts) */
  function step(ph) {
    return P.map(function (p, i) {
      if (n < 2 || i < 6 || i > 11) return p;
      var s = i < 9 ? -1 : 1, fw = s * ph, q = { g: p.g.clone(), c: p.c, fn: p.fn }, m = new TT.Matrix4(), t = new TT.Matrix4();
      if ((i - 6) % 3 === 0) {                                              // ступня: одна впереди на земле, другая сзади на носке
        var cx = 0.08, cz = s * 0.18;
        m.makeTranslation(cx + fw * 0.13, fw > 0 ? 0.08 : 0.14, cz); m.multiply(t.makeRotationZ(fw > 0 ? 0.2 : -0.6)); m.multiply(t.makeTranslation(-cx, -0.07, -cz));
      } else {                                                              // руки — навстречу ногам
        m.makeTranslation(0.06, 0.55, s * 0.36); m.multiply(t.makeRotationY(s * fw * 0.5)); m.multiply(t.makeRotationX(-s * (fw > 0 ? -0.15 : 0.2))); m.multiply(t.makeTranslation(-0.06, -0.55, -s * 0.36));
      }
      q.g.applyMatrix4(m); return q;
    }).concat(n < 2 ? [] : [-1, 1].map(function (s) {                        // короткая ножка: сбоку видно, что ступня не висит отдельно от тела
      var fw = s * ph; return part(cyl(0.06, 0.055, 0.26, 7), P[7].c, [0.05 + fw * 0.09, 0.22, s * 0.17], [0, 0, fw * 0.35]);
    }));
  }
  for (f = 0; f < n; f++) {
    var geo = merge(step(f ? -1 : 1)), mt = toyMat(0.42), sc = new TT.Scene(), o = new TT.Mesh(geo, mt), hw = 0.95;
    o.rotation.y = ry; sc.add(o);
    sc.add(new TT.HemisphereLight('#ffffff', '#e2d3c0', 1.7));
    var d = new TT.DirectionalLight('#ffffff', 2.3); d.position.set(3.4, 9, 5.2); sc.add(d);
    var cam = new TT.OrthographicCamera(-hw, hw, hw, -hw, 0.1, 50);
    cam.position.set(0, 0.76 + Math.sin(0.21) * 12, Math.cos(0.21) * 12); cam.lookAt(0, 0.76, 0);
    raw.push(Hero3D.frame(sc, cam, SIDE, SIDE)); geo.dispose(); mt.dispose();
  }
  /* поля обрезаем общей рамкой: spr() ставит кадр по низу и высоте файла, у пары они обязаны совпасть */
  raw.forEach(function (c) {
    var a = c.getContext('2d').getImageData(0, 0, SIDE, SIDE).data;
    for (y = 0; y < SIDE; y++) for (x = 0; x < SIDE; x++) if (a[(y * SIDE + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  });
  var w = x1 - x0 + 1, h = y1 - y0 + 1, k = HI / Math.max(w, h);
  return raw.map(function (c) {
    var r = document.createElement('canvas'); r.width = Math.round(w * k); r.height = Math.round(h * k);
    var g2 = r.getContext('2d'); g2.imageSmoothingQuality = 'high'; g2.drawImage(c, x0, y0, w, h, 0, 0, r.width, r.height);
    return { w: r.width, h: r.height, png: r.toDataURL('image/png'), webp: r.toDataURL('image/webp', Q) };
  });
}

/* Внутри Plat3D: один предмет мира. mid: 0 — стоит на нижнем крае рамки, 1 — по центру, 2 — начало координат модели в центре (вертушка),
   3 — срезан по земле. Возвращает и масштаб: точек файла на единицу модели, где в рамке начало координат. */
function shootWorld(poses, kind, ry, W, H, mid, tilt, SIDE, Q) {
  if (st !== 2) { TT = R3D.T(); temps(); }
  var PP = propParts(), b = kind.split('#');
  function pose(v) {
  var P = PP[b[0]];
  function moved(p, m) { var g2 = p.g.clone(); g2.applyMatrix4(m); return { g: g2, c: p.c, fn: p.fn }; }
  function box3(p) { p.g.computeBoundingBox(); return p.g.boundingBox; }
  if (b[0] === 'star') P = starParts();
  else if (b[0] === 'canSad') P = PP.can.map(function (p) { return p.c !== '#6b0d19' ? p : part(new TT.TorusGeometry(0.1, 0.026, 5, 10, Math.PI), p.c, [0.155, 0.22, 0], [0, Math.PI / 2, 0]); });
  else if (b[0] === 'bucket') P = P.concat(PP.paint.map(function (p) { return { g: p.g, c: '#' + b[1], fn: p.fn }; }));
  else if (b[0] === 'bird' || b[0] === 'fly') {                           // взмах: крылья вверху, посередине, внизу
    var up = v === '_b' ? 0.6 : v === '_c' ? 0 : 1.1;
    [-up, up - Math.PI].forEach(function (a) { P = P.concat(PP[b[0] + 'W'].map(function (p) { return moved(p, new TT.Matrix4().makeRotationX(a)); })); });
  } else if (b[0] === 'plane') P = P.concat(PP.planeW.map(function (p) { return moved(p, new TT.Matrix4().makeTranslation(0.8, 0.05, 0)); }));
  else if (b[0] === 'cow' && v) {                                // голова ниже (щиплет) и чуть выше обычного
    var a = v === '_b' ? -0.3 : 0.16, m = new TT.Matrix4().makeTranslation(0.42, 0.7, 0).multiply(new TT.Matrix4().makeRotationZ(a)).multiply(new TT.Matrix4().makeTranslation(-0.42, -0.7, 0));
    P = P.map(function (p, i) { return i < 9 || box3(p).max.x < 0.3 ? p : moved(p, m); });
  } else if (b[0] === 'hedgehog') P = P.map(function (p) {                // шаг: лапы крест-накрест
    var q = box3(p), s = v === '_b' ? 1 : -1; if (q.max.y > 0.14) return p;
    return moved(p, new TT.Matrix4().makeTranslation(s * Math.sign(q.max.x + q.min.x) * Math.sign(q.max.z + q.min.z) * 0.05, 0, 0));
  });
  else if (b[0] === 'ramp') {                                             // как M.ramp в buildObjs(), масштаб сразу 1,32 × 0,76, ширина 1,5
    var sh = new TT.Shape(); sh.moveTo(0, 0); sh.lineTo(1, 0); sh.lineTo(1, 1); sh.lineTo(0, 0);
    var wd = new TT.ExtrudeGeometry(sh, { depth: 1, bevelEnabled: false }); wd.translate(0, 0, -0.5);
    P = [part(wd, '#ffb703', null, null, null, function (x, y, z) { return Math.abs(z) > 0.49 ? '#e07b22' : x > 0.99 ? '#c96f1e' : y < 0.01 ? '#7a4a20' : '#ffb703'; })];
    for (var i = 1; i < 5; i++) P.push(part(box(0.07, 0.012, 0.96), '#e63946', [i / 5, i / 5 + 0.006, 0], [0, 0, Math.PI / 4], [1.41, 1, 1]));
    P = P.map(function (p) { return moved(p, new TT.Matrix4().makeScale(1.32, 0.76, 1.5)); });
  } else if (b[0] === 'far_hill') P = [part(ico(1, 1), '#a8a8a8', [0, -0.4, 0], null, [1.4, 0.95, 1])];
  else if (b[0] === 'far_peak') P = [part(cone(1, 1, 6), '#8b8fb3', [0, 0.5, 0], null, [1.2, 1, 1], function (x, y) { return y > 0.68 ? '#ffffff' : y > 0.4 ? '#9a9ec0' : '#7d81a6'; })];
  else if (b[0] === 'far_fir') P = [part(cyl(0.12, 0.16, 0.7, 5), '#8a5a35', [0, 0.35, 0]), part(cone(0.75, 1.3, 7), '#4f9d4a', [0, 1.2, 0]), part(cone(0.58, 1.05, 7), '#5fb456', [0, 1.85, 0])];
  else if (b[0] === 'far_round') P = [part(cyl(0.12, 0.17, 0.9, 5), '#8a5a35', [0, 0.45, 0]), part(ico(0.85, 0), '#5aa84f', [0, 1.55, 0], null, [1, 1.05, 1]), part(ico(0.55, 0), '#6fbd5f', [0.42, 2.05, 0.15])];
  else if (b[0] === 'far_jungle') P = [part(cyl(0.12, 0.16, 1.2, 5), '#7a4f35', [0, 0.6, 0]), part(ico(0.7, 0), '#2f8f4e', [0, 1.5, 0], null, [1.2, 0.8, 1]), part(ico(0.5, 0), '#3fa65b', [0.45, 1.9, 0.1]), part(ico(0.45, 0), '#2a7f45', [-0.4, 1.8, -0.1])];
  else if (b[0] === 'far_city') {
    P = [part(box(1, 1.7, 0.9), '#cfcfcf', [0, 0.85, 0]), part(box(1.06, 0.08, 0.96), '#aab0ba', [0, 1.7, 0])];
    for (var r2 = 0; r2 < 7; r2++) for (var cc = 0; cc < 3; cc++) P.push(part(box(0.18, 0.12, 0.02), '#ffe9a8', [-0.28 + cc * 0.28, 0.17 + r2 * 0.21, 0.455]));
  }
  else if (b[0] === 'cloud') P = [[-1.8, 0, 0.8], [-0.8, 0.45, 1.05], [0.25, 0.85, 1.25], [1.2, 0.3, 1], [2, 0, 0.7], [0.2, -0.05, 1]].map(function (q, m) { return part(ico(q[2], 1), '#ffffff', [q[0], q[1], hash(m) * 0.4], [0, m * 1.3, 0], [1.08, 0.88, 0.9]); });      // как M.cloud в buildDecor()
  else if (b[0] === 'auto') {                                             // как autoParts() в 33b-lane3d.js: без глаз, с фонарями и номером
    var tc = TRAFFIC[+b[1]];
    P = PP.car_red.slice(0, -8).map(function (q) { return q.c === '#ff3f4a' ? { g: q.g, c: tc[0], fn: q.fn } : q; }).concat([
      part(box(0.05, 0.13, 0.2), '#ff3b3b', [-0.96, 0.5, -0.31]), part(box(0.05, 0.13, 0.2), '#ff3b3b', [-0.96, 0.5, 0.31]),
      part(box(0.05, 0.1, 0.26), '#f2f6fb', [-0.98, 0.4, 0]), part(box(0.05, 0.05, 0.86), tc[1], [-0.965, 0.6, 0])]);
  }
  if (!P) throw new Error('нет модели ' + kind);
  return P;
  }
  var mt = toyMat(0.42), sc = new TT.Scene(), d = new TT.DirectionalLight('#ffffff', 1.95), bb = new TT.Box3(), x, y, x0 = SIDE, y0 = SIDE, x1 = -1, y1 = -1;
  sc.add(new TT.HemisphereLight('#ffffff', '#e2d3c0', 1.45)); d.position.set(3.4, 9, 5.2); sc.add(d);
  var O = poses.map(function (v) { var o = new TT.Mesh(merge(pose(v)), mt); o.rotation.y = ry; o.updateMatrixWorld(true); bb.expandByObject(o); return o; });
  var c0 = bb.getCenter(new TT.Vector3()), hw = bb.getSize(new TT.Vector3()).length() / 2 * 1.04, cam = new TT.OrthographicCamera(-hw, hw, hw, -hw, 0.1, 80), U = SIDE / 2 / hw;
  cam.position.set(c0.x, c0.y + Math.sin(tilt) * 30, c0.z + Math.cos(tilt) * 30); cam.lookAt(c0); cam.updateMatrixWorld();
  var raw = O.map(function (o) { sc.add(o); var c = Hero3D.frame(sc, cam, SIDE, SIDE); sc.remove(o); o.geometry.dispose(); return c; }), or = new TT.Vector3().project(cam); mt.dispose();
  raw.forEach(function (c) {
    var q = c.getContext('2d'), im = q.getImageData(0, 0, SIDE, SIDE), a = im.data, top = 0, i;
    for (y = 0; y < SIDE; y++) for (x = 0; x < SIDE; x++) if (a[(y * SIDE + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (b[0] !== 'far_hill') return;                                      // холм красят умножением: самая светлая грань — чистый белый
    for (i = 0; i < a.length; i += 4) if (a[i + 3] > 250) top = Math.max(top, a[i], a[i + 1], a[i + 2]);
    for (i = 0; i < a.length; i += 4) a[i] = a[i + 1] = a[i + 2] = Math.min(255, Math.pow((a[i] + a[i + 1] + a[i + 2]) / 3 / top, 2) * 255);
    q.putImageData(im, 0, 0);
  });
  var ox = (or.x + 1) / 2 * SIDE, oy = (1 - or.y) / 2 * SIDE, w, h, k;
  if (mid === 3) y1 = Math.round(oy) - 1;
  if (mid === 2) { h = Math.max(ox - x0, x1 - ox, oy - y0, y1 - oy) + 2; x0 = ox - h; y0 = oy - h; w = h = 2 * h; } else { w = x1 - x0 + 1; h = y1 - y0 + 1; }
  if (!W) W = Math.ceil(w * H / h);
  k = Math.min(W / w, H / h);
  var dx = (W - w * k) / 2, dy = mid === 1 ? (H - h * k) / 2 : H - h * k;
  return raw.map(function (c) {
    var r = document.createElement('canvas'), g2 = r.getContext('2d'); r.width = W; r.height = H; g2.imageSmoothingQuality = 'high'; g2.drawImage(c, x0, y0, w, h, dx, dy, w * k, h * k);
    return { w: W, h: H, note: ', модель ' + Math.round(w * k) + '×' + Math.round(h * k) + ', единица ' + (U * k).toFixed(1) + ' т., начало ' + (dx + (ox - x0) * k).toFixed(0) + ':' + (dy + (oy - y0) * k).toFixed(0),
             png: r.toDataURL('image/png'), webp: r.toDataURL('image/webp', Q) };
  });
}

/* Внутри Hero3D: видит T3, make, mood, frameOf3. */
function shootCar(id, W, H, SIDE, Q) {
  var V = [['', 0, 0, 0, null], ['_black', 0, 0, 0, 'black'], ['_red', 0, 0, 0, 'red'], ['_yellow', 0, 0, 0, 'yellow'],
           ['_d1', 0.75, 0.02, 0, null], ['_d2', 1, 0.045, 0, null], ['_d3', 1, 0.07, 0, null], ['_w1', 1, 0, 1, null], ['_w2', 1, 0, 2, null], ['_w3', 1, 0, 3, null], ['_w4', 1, 0, 4, null]];
  function stand(h, w) {                                                   // подставка: красная пирамидка, стальной винт и ось
    var y = w.position.y, x = w.position.x, s = Math.sign(x), a = new T3.Group();
    function add(geo, c, px, py, rz) { var m = new T3.Mesh(geo, new T3.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: 0.35, flatShading: true })); m.position.set(px, py, 0); m.rotation.z = rz || 0; if (!rz) m.rotation.y = Math.PI / 4; a.add(m); }
    add(new T3.CylinderGeometry(0.07, 0.23, y * 0.62, 4), '#e63946', 0, y * 0.31); add(new T3.CylinderGeometry(0.05, 0.05, y * 0.5, 6), '#b9c1cc', 0, y * 0.72);
    add(new T3.CylinderGeometry(0.11, 0.11, 0.16, 10), '#8f98a6', 0, y, Math.PI / 2); add(new T3.CylinderGeometry(0.05, 0.05, 0.3, 8), '#5c6577', 0, y, Math.PI / 2);
    a.position.set(x - s * 0.1, 0, w.position.z); h.g.add(a);
  }
  var hw = 1.35, raw = V.map(function (v) {
    var h = make(id, 1, v[4]), sc = new T3.Scene(), i, d = new T3.DirectionalLight('#ffffff', 2.3), cam = new T3.OrthographicCamera(-hw, hw, hw, -hw, 0.1, 50);
    for (i = 0; i < v[3]; i++) { h.wheels[i].visible = false; stand(h, h.wheels[i]); }
    mood(h, v[1], 0); h.body.rotation.x = v[2]; h.g.rotation.y = Math.PI / 2 - (YAWS[id] || 0.8);
    sc.add(h.holder); sc.add(new T3.HemisphereLight('#ffffff', SHOT_GROUND, 1.7)); d.position.set(3.4, 9, 5.2); sc.add(d);
    cam.position.set(0, 0.5 + Math.sin(0.21) * 12, Math.cos(0.21) * 12); cam.lookAt(0, 0.5, 0);
    var c = frameOf3(sc, cam, SIDE, SIDE); h.dispose(); return c;
  }), x0 = SIDE, x1 = -1, y0 = SIDE, y1 = -1, b1 = -1;
  raw.forEach(function (c, n) {
    var a = c.getContext('2d').getImageData(0, 0, SIDE, SIDE).data, x, y;
    for (y = 0; y < SIDE; y++) for (x = 0; x < SIDE; x++) if (a[(y * SIDE + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (!n && y > b1) b1 = y; }
  });
  if (x0 < 4 || x1 > SIDE - 5 || y0 < 4 || y1 > SIDE - 5) throw new Error(id + ': модель не влезла в кадр съёмки');
  var k = Math.min(W / (x1 - x0 + 1), H / (y1 - y0 + 1));
  return raw.map(function (c, n) {
    var r = document.createElement('canvas'); r.width = W; r.height = H;
    var g2 = r.getContext('2d'), w = (x1 - x0 + 1) * k, h = (y1 - y0 + 1) * k; g2.imageSmoothingQuality = 'high'; g2.drawImage(c, x0, y0, x1 - x0 + 1, y1 - y0 + 1, (W - w) / 2, H - h, w, h);
    return { name: id + V[n][0], w: W, h: H, fill: Math.round(w) + '×' + Math.round(h), png: r.toDataURL('image/png'), webp: r.toDataURL('image/webp', Q) };
  });
}
/* Внутри Hero3D: герой со спины, как его видит камера 3D-«руля»: 11 м позади, 4,3 м над дорогой, рост трака 2,67 м. Лица не видно. */
function shootBack(id, H, SIDE, Q) {
  var h = make(id, 1, null), sc = new T3.Scene(), d = new T3.DirectionalLight('#ffffff', 2.3), cam = new T3.PerspectiveCamera(24, 1, 0.1, 50), x, y, x0 = SIDE, y0 = SIDE, x1 = -1, y1 = -1;
  h.g.rotation.y = Math.PI; h.g.traverse(function (e) { if (e.isMesh && e.geometry.type === 'ExtrudeGeometry') e.visible = false; });
  h.eyes.concat(h.mouth, h.oh).forEach(function (e) { e.visible = false; });
  sc.add(h.holder); sc.add(new T3.HemisphereLight('#ffffff', SHOT_GROUND, 1.7)); d.position.set(3.4, 9, 5.2); sc.add(d);
  cam.position.set(0, 4.3 / 2.67, 11 / 2.67); cam.lookAt(0, 0.45, 0);
  var c = frameOf3(sc, cam, SIDE, SIDE), a = c.getContext('2d').getImageData(0, 0, SIDE, SIDE).data; h.dispose();
  for (y = 0; y < SIDE; y++) for (x = 0; x < SIDE; x++) if (a[(y * SIDE + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x0 < 4 || x1 > SIDE - 5 || y0 < 4 || y1 > SIDE - 5) throw new Error(id + ': модель не влезла в кадр съёмки');
  var w = x1 - x0 + 1, hh = y1 - y0 + 1, r = document.createElement('canvas'), g2 = r.getContext('2d'); r.width = Math.round(w * H / hh); r.height = H; g2.imageSmoothingQuality = 'high'; g2.drawImage(c, x0, y0, w, hh, 0, 0, r.width, H);
  return { w: r.width, h: H, png: r.toDataURL('image/png'), webp: r.toDataURL('image/webp', Q) };
}
/* Внутри Hero3D: колесо, как лежит в 3D-ремонте (wheelShot), по центру рамки — картинка крутится вокруг середины. */
function shootWheel(id, HI, SIDE, Q) {
  var h = make(id, 1, null), w = h.wheels[0], o = new T3.Group(), sc = new T3.Scene(), d = new T3.DirectionalLight('#ffffff', 2.3), hw = 0.34, cam = new T3.OrthographicCamera(-hw, hw, hw, -hw, 0.1, 50);
  w.position.set(0, 0, 0); w.scale.setScalar(h.k); o.add(w); o.rotation.y = Math.PI / 2 - 0.3; sc.add(o); sc.add(new T3.HemisphereLight('#ffffff', SHOT_GROUND, 1.7)); d.position.set(3.4, 9, 5.2); sc.add(d);
  cam.position.set(0, Math.sin(0.21) * 12, Math.cos(0.21) * 12); cam.lookAt(0, 0, 0);
  return frameOf3(sc, cam, SIDE, SIDE);
}
/* Внутри Plat3D: поезд и ворота тоннеля. U — точек файла на единицу модели, W×H — рамка, anch — доля высоты под началом координат. */
function shootTrain(kind, ry, tilt, U, W, H, anch, Q) {
  if (st !== 2) { TT = R3D.T(); temps(); }
  var geo = merge(propParts()[kind]), mt = toyMat(0.42), sc = new TT.Scene(), o = new TT.Mesh(geo, mt), d = new TT.DirectionalLight('#ffffff', 2.3), q = 3;
  o.rotation.y = ry; sc.add(o); sc.add(new TT.HemisphereLight('#ffffff', '#e2d3c0', 1.7)); d.position.set(3.4, 9, 5.2); sc.add(d);
  var cam = new TT.OrthographicCamera(-W / 2 / U, W / 2 / U, H * (1 - anch) / U, -H * anch / U, 0.1, 50);
  cam.position.set(0, Math.sin(tilt) * 12, Math.cos(tilt) * 12); cam.lookAt(0, 0, 0);
  var c = Hero3D.frame(sc, cam, W * q, H * q), r = document.createElement('canvas'), g2; r.width = W; r.height = H; g2 = r.getContext('2d'); g2.imageSmoothingQuality = 'high'; g2.drawImage(c, 0, 0, W, H);
  geo.dispose(); mt.dispose();
  return { w: W, h: H, png: r.toDataURL('image/png'), webp: r.toDataURL('image/webp', Q) };
}

const server = spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1"], { cwd: ROOT, stdio: "ignore" });
process.on("exit", () => server.kill());
for (let i = 0; i < 40; i++) { try { if ((await fetch(B + "sw.js")).ok) break; } catch {} await new Promise(r => setTimeout(r, 250)); }

const ANCHOR = "function prop(kind, col) {", cfg = JSON.parse(readFileSync(join(ROOT, "src/build.json"), "utf8"));
/* Страница — прямо из src/: в собранном index.html пробелы сняты, и якоря там другие. */
const src = readFileSync(join(ROOT, cfg.template), "utf8").replace("<!--BUILD:JS-->", () => "var BUILD_ID = 'shoot';\n" + cfg.js.map(f => readFileSync(join(ROOT, "src/js", f), "utf8")).join("\n"));
if (src.split(ANCHOR).length !== 2) { console.error("якорь съёмки в src/ не один: " + ANCHOR); process.exit(1); }
const ANCH2 = "return { wheelShot: wheelShot,";
if (src.split(ANCH2).length !== 2) { console.error("якорь съёмки героя в src/ не один: " + ANCH2); process.exit(1); }
const YAWS = {};                                    // разворот к зрителю, рад; нет в списке — 0,8, как в 3D-поездке (P3.heroYaw)
const html = src.replace(ANCHOR, () => "window.__shoot = " + shoot + ";\nwindow.__shootTrain = " + shootTrain + ";\nwindow.__shootWorld = " + shootWorld + ";\n" + ANCHOR)
  .replace(ANCH2, () => `var YAWS = ${JSON.stringify(YAWS)};\nwindow.__shootCar = ${shootCar};\nwindow.__shootWheel = ${shootWheel};\nwindow.__shootBack = ${shootBack};\n${ANCH2}`);

const chromium = await loadChromium();
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: "block" });
await ctx.route("**/*", (r) => { const u = new URL(r.request().url()); if (u.port !== String(PORT)) return r.abort(); return u.pathname === "/" ? r.fulfill({ contentType: "text/html; charset=utf-8", body: html }) : r.continue(); });
await ctx.addInitScript(() => { localStorage.setItem("babygame.parent", "1"); localStorage.setItem("babygame.mic", "0"); });
const p = await ctx.newPage(); p.on("pageerror", e => { console.error("PAGEERROR", e.message); process.exitCode = 1; });
await p.goto(B + "?s=play&test=1&seed=5&3d=1");
await p.waitForFunction(() => window.__shoot && window.__bg && window.__bg().p3d.st === 2 && window.__bg().hero3d === 2, null, { timeout: 60000 });

/* Куда класть: имя уже есть в игре — на его место, новое — рядом с роднёй. */
const paths = JSON.parse(readFileSync(join(ROOT, "assets/paths.js"), "utf8").match(/\{.*\}/s)[0]);
const NEWDIR = n => /_back$/.test(n) ? "cars/players/" : /^auto/.test(n) ? "cars/traffic/" : "world/" + (/^(tree3|stump|tulip|rock|fern|shell|starfish|drift|dry|aut|cactus|palmlet|bushA|crystal|far_(fir|round|jungle|hill|peak))$/.test(n) ? "nature/" : /^(barn|stilt|hut|dome|cabin|tent|crater|sail|house[BD]|adobe|mesa|far_city)$/.test(n) ? "places/" : /^(wheel|lamp|planter|bench|hydrant)/.test(n) ? "road/" : /^paint/.test(n) ? "pickups/" : "vehicles/");
function save(name, im, note = "") {
  const kb = {}, to = OUT ? join(OUT, name) : join(ROOT, "assets", paths[name] || NEWDIR(name) + name);
  mkdirSync(dirname(to), { recursive: true });
  for (const e of ["png", "webp"]) { const b = Buffer.from(im[e].split(",")[1], "base64"); writeFileSync(to + "." + e, b); kb[e] = Math.round(b.length / 1024); }
  console.log(`  ${name}: ${im.w}×${im.h}${note}, png ${kb.png} КБ, webp ${kb.webp} КБ`);
}
const want = n => ONLY.some(o => n.startsWith(o));
for (const [kind, ry, names] of JOBS) if (want(names[0])) {
  const r = await p.evaluate(([k, ry, n, S, H, Q]) => window.__shoot(k, ry, n, S, H, Q), [kind, ry, names.length, SIDE, HI, Q]);
  r.forEach((im, i) => save(names[i], im, `, смотрит ${Math.cos(ry) > 0 ? "вправо" : "влево"}`));
}
for (const n in WORLD) if (want(n)) {
  const [k, ry, W, H, mid = 0, tilt = 0.21] = WORLD[n], ps = POSES[n] || [""];
  (await p.evaluate(a => window.__shootWorld(...a), [ps, k, ry, W, H, mid, tilt, SIDE, Q])).forEach((im, i) => save(n + ps[i], im, im.note));
}
for (const id in CARS) if (want(id) && !ONLY.includes(id + "_back")) for (const im of await p.evaluate(a => window.__shootCar(...a), [id, ...CARS[id], 2000, Q])) save(im.name, im, `, модель ${im.fill}`);
for (const id in CARS) if (want(id + "_back")) save(id + "_back", await p.evaluate(a => window.__shootBack(...a), [id, 420, SIDE, Q]));
for (const n in TRAIN) if (want(n)) save(n, await p.evaluate(a => window.__shootTrain(...a), [TRAIN[n][0], TRAIN[n][1], TILT, 170, 420, 440, 0.25, Q]));
for (const id in CARS) { const nm = id === "monster" ? "wheel" : "wheel_" + id; if (want(nm)) save(nm, await p.evaluate(([id, H, S, Q]) => {
  const c = window.__shootWheel(id, H, S, Q), a = c.getContext("2d").getImageData(0, 0, S, S).data; let m = 0;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (a[(y * S + x) * 4 + 3] > 8) m = Math.max(m, Math.abs(x - S / 2), Math.abs(y - S / 2));
  const r = document.createElement("canvas"), g = r.getContext("2d"); r.width = r.height = H; g.imageSmoothingQuality = "high"; g.drawImage(c, S / 2 - m, S / 2 - m, 2 * m, 2 * m, 0, 0, H, H);
  return { w: H, h: H, png: r.toDataURL("image/png"), webp: r.toDataURL("image/webp", Q) };
}, [id, 320, SIDE, Q])); }
await browser.close(); process.exit();
