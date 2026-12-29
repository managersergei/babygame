/* ═══════════════ 16в. ГЕРОЙ В 3D ═══════════════
   Одна и та же машинка во всех 3D-режимах: кузов из Car Kit (Kenney, CC0) в пропорциях «чиби» —
   короче, выше, на больших колёсах; цвета и лицо — по картинкам гаража (assets/cars/players).
   Раньше «руль» собирал машинку из коробок: ребёнок выбирал трак с глазами, а ехала безликая коробка.

   Грузится лениво и только когда three.js уже в памяти: загрузчик GLB (vendor/three/loaders) и
   четыре модели, около 0,8 МБ. Пока не загрузилось или не загрузилось вовсе — режим рисует по-старому.
   Путь импорта three в GLTFLoader обязан совпадать с 32b-r3d.js, иначе в памяти окажется второй three.
   Синтаксис нарочно старый: файл вклеивается в общий скрипт, и одна новая конструкция уронила бы
   игру целиком на старом планшете. */
var Hero3D = (function () {
  var st = 0, T3 = null, mergeG = null, M = {}, TEX = {};
  var DIR = 'assets/3d/kenney/car-kit/';
  var FILES = { truck: 'truck.glb', firetruck: 'firetruck.glb', police: 'police.glb', bigwheel: 'wheel-tractor-back.glb' };
  var KIND = { monster: 'truck', fire: 'firetruck', police: 'police', race: 'race' };
  var MODEL = { race: 'police' };                           // «Молния» — тот же седан набора: ниже, красный, со спойлером и молнией

  function load() {
    if (st !== 0) return;
    R3D.load(); if (R3D.dead()) return;
    if (state === 'garage' && !R3D.ready()) return;         // первый экран не утяжеляем: в гараже модели — после three.js
    st = 1;                                                  // при прямом входе (?s=play) — вместе с three.js: герой встаёт на секунду раньше
    Promise.all([import('./vendor/three/three.module.min.js'), import('./vendor/three/loaders/GLTFLoader.js'), import('./vendor/three/utils/BufferGeometryUtils.js')]).then(function (m) {
      T3 = m[0];
      var L = new m[1].GLTFLoader(), names = Object.keys(FILES), left = names.length;
      mergeG = m[2].mergeGeometries;
      names.forEach(function (n) {
        L.load(DIR + FILES[n], function (g) { M[n] = g.scene; if (!--left && st === 1) st = 2; }, undefined, function () { st = -1; });
      });
    }, function () { st = -1; });
  }
  function has(id) { return st === 2 && R3D.ready() && !!KIND[id]; }
  /* Модель ещё едет по сети: в меню до 2,5 с, в поездке (прямой вход) до 8 с место героя пустует. Мелькнувшая старая картинка читалась как другая машинка. */
  var ask0 = 0;
  function wait(id) {
    if (st < 0 || st === 2 || R3D.dead() || !KIND[id]) return false;
    if (!ask0) ask0 = performance.now();
    return performance.now() - ask0 < (state === 'play' || state === 'lesson' || state === 'over' ? 8000 : 2500);
  }

  /* ── перекраска палитры набора. Правило: (оттенок°, насыщенность, яркость) → новое или null ── */
  var BODY = { truck: [32, 0.9, 0.97], police: [208, 0.78, 0.78], firetruck: [357, 0.8, 0.95], race: [354, 0.84, 0.95] };
  var REPAINT = { black: [230, 0.18, 0.24], red: [357, 0.82, 0.9], yellow: [48, 0.9, 0.97] };   // покраска из уроков
  var GLASS = [225, 0.5, 0.3];
  function isGrey(s, v) { return s < 0.27 && v > 0.36 && v < 0.68; }
  function isGlass(h, s, v) { return h > 195 && h < 218 && s > 0.03 && s < 0.2 && v > 0.97; }
  function rule(name, B) {
    if (name === 'truck') return function (h, s, v) {
      return isGlass(h, s, v) ? GLASS : h > 125 && h < 175 && s > 0.3 ? [B[0], B[1], B[2] + (v - 0.7) * 0.6] : isGrey(s, v) ? [228, 0.22, v * 0.62] : null; };
    if (name === 'race') return function (h, s, v) {          // серый кузов и синяя мигалка — в цвет кузова, белое остаётся полосами
      return isGlass(h, s, v) ? GLASS : isGrey(s, v) ? [B[0], B[1], B[2] + (v - 0.45) * 0.9] : h > 190 && h < 260 && s > 0.3 ? [B[0], B[1], B[2]] : null; };
    if (name === 'police') return function (h, s, v) {
      return isGlass(h, s, v) ? GLASS : isGrey(s, v) ? [B[0], B[1], B[2] + (v - 0.45) * 0.9] : null; };
    return function (h, s, v) {
      return isGlass(h, s, v) ? GLASS : (h < 22 || h > 350) && s > 0.5 ? [B[0], B[1], v * B[2]] : null; };
  }
  function recolor(tex, fn) {
    var im = tex.image, c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    var x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
    var d = x.getImageData(0, 0, c.width, c.height), p = d.data;
    for (var i = 0; i < p.length; i += 4) {
      var r = p[i] / 255, g = p[i + 1] / 255, b = p[i + 2] / 255, v = Math.max(r, g, b), k = v - Math.min(r, g, b);
      var h = k ? (v === r ? ((g - b) / k) % 6 : v === g ? (b - r) / k + 2 : (r - g) / k + 4) * 60 : 0; if (h < 0) h += 360;
      var n = fn(h, v ? k / v : 0, v); if (!n) continue;
      var V = Math.min(1, Math.max(0, n[2]));
      for (var q = 0; q < 3; q++) {
        var t = ([5, 3, 1][q] + n[0] / 60) % 6;
        p[i + q] = (V - V * n[1] * Math.max(0, Math.min(t, 4 - t, 1))) * 255;
      }
    }
    x.putImageData(d, 0, 0);
    var o = tex.clone(); o.source = new T3.Source(c); o.needsUpdate = true; return o;
  }
  function hex(hsv) {                                     // цвет кузова для век и бампера
    var V = hsv[2], out = '#';
    for (var q = 0; q < 3; q++) {
      var t = ([5, 3, 1][q] + hsv[0] / 60) % 6, c = Math.round((V - V * hsv[1] * Math.max(0, Math.min(t, 4 - t, 1))) * 255);
      out += (c < 16 ? '0' : '') + c.toString(16);
    }
    return out;
  }

  /* body: растяжение кузова; lift: подъём; wheel: радиус, ширина, вынос вбок, места осей;
     eye и mouth — в координатах готовой машинки */
  var SPEC = {
    truck: { body: [1.12, 1.22, 0.84], lift: 0.52, wheel: { r: 0.54, w: 0.5, x: 0.74, zf: 0.74, zb: -0.74 },
      eye: { x: 0.255, y: 1.77, z: 0.56, r: 0.27, tilt: -0.42 }, mouth: { y: 1.13, z: 1.27, w: 0.74, h: 0.27 } },
    firetruck: { body: [1.06, 1.06, 0.74], lift: 0.06, wheel: { r: 0.4, w: 0.34, x: 0.6, zf: 0.72, zb: -0.62 },
      eye: { x: 0.28, y: 1.4, z: 1.03, r: 0.29, tilt: -0.05 }, mouth: { y: 0.7, z: 1.32, w: 0.78, h: 0.29 } },
    police: { body: [1.06, 1.2, 0.8], lift: 0.06, wheel: { r: 0.38, w: 0.32, x: 0.57, zf: 0.66, zb: -0.66 },
      eye: { x: 0.25, y: 1.22, z: 0.47, r: 0.26, tilt: -0.5 }, mouth: { y: 0.56, z: 1.29, w: 0.68, h: 0.25 } },
    race: { body: [1.12, 0.98, 0.94], lift: 0.02, wheel: { r: 0.36, w: 0.34, x: 0.6, zf: 0.78, zb: -0.78 },
      eye: { x: 0.26, y: 0.98, z: 0.56, r: 0.27, tilt: -0.5 }, mouth: { y: 0.46, z: 1.5, w: 0.7, h: 0.25 } }
  };

  function make(id, height, paint) {
    var name = KIND[id], S0 = SPEC[name], src = M[MODEL[name] || name], own = [], mats = [];
    function geo(g) { own.push(g); return g; }
    function mat(c, o) { o = o || {}; o.color = c; var m = new T3.MeshLambertMaterial(o); mats.push(m); return m; }
    /* Краска со своим свечением того же цвета: синее небо сверху и трава снизу уводили жёлтый в оливковый, а красный в бурый. */
    function paintM(c, k, o) { o = o || {}; o.emissive = c; o.emissiveIntensity = k; return mat(c, o); }
    function basic(c) { var m = new T3.MeshBasicMaterial({ color: c }); mats.push(m); return m; }
    function add(p, g, m, x, y, z, cast) {
      var a = new T3.Mesh(g, m); a.position.set(x || 0, y || 0, z || 0);
      a.castShadow = cast !== false; p.add(a); return a;
    }
    var B = REPAINT[paint] || BODY[name], skin = hex([B[0], B[1], Math.min(1, B[2] * 1.02)]);
    var g = new T3.Group(), body = new T3.Group(), wheels = []; g.add(body);

    /* кузов набора, перекрашенный под картинку гаража (текстура на имя и покраску — одна на всю игру) */
    var b = null; src.traverse(function (o) { if (o.name === 'body') b = o; });
    var key = name + '/' + (paint || ''), map = TEX[key] || (TEX[key] = recolor(b.material.map, rule(name, B)));
    var pm = b.material.clone(); pm.map = map; mats.push(pm);
    /* Своё свечение по той же текстуре: в тени кузов уходил в бурый, а герой должен оставаться ярким, как на картинке гаража. */
    if (pm.emissive) { pm.emissive.set('#ffffff'); pm.emissiveMap = map; pm.emissiveIntensity = 0.42; }
    var inner = b.clone(true);
    inner.traverse(function (o) { if (o.isMesh) { o.material = pm; o.castShadow = true; } });
    inner.scale.set(S0.body[0], S0.body[1], S0.body[2]);
    inner.position.set(b.position.x * S0.body[0], b.position.y * S0.body[1], b.position.z * S0.body[2]);
    body.add(inner); body.position.y = S0.lift;
    var f = new T3.Group(); f.position.y = -S0.lift; body.add(f);      // лицо качается вместе с кузовом

    /* лицо: белок, голубая радужка, зрачок, блик, веко цвета кузова */
    var E = S0.eye, ball = geo(new T3.SphereGeometry(1, 24, 16)), cap = geo(new T3.SphereGeometry(1.12, 24, 10, 0, TAU, 0, Math.PI / 2));
    var white = mat('#ffffff', { emissive: '#a9b2c8', emissiveIntensity: 0.3 }), lidM = paintM(skin, 0.42, { side: T3.DoubleSide });
    /* радужка, зрачок и блик — одной сеткой с цветами вершин: один вызов на глаз вместо трёх */
    var parts3 = [['#38b2d8', 0.52, 0, 0, 1.02], ['#15161f', 0.33, 0, 0, 1.05], ['#ffffff', 0.13, 0.15, 0.2, 1.08]].map(function (d) {
      var q = new T3.SphereGeometry(d[4], 18, 8, 0, TAU, 0, Math.asin(d[1] / d[4])); q.rotateX(Math.PI / 2); q.rotateY(d[2]); q.rotateX(-d[3]);
      var c = new T3.Color(d[0]), n = q.attributes.position.count, a = new Float32Array(n * 3);
      for (var i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
      q.setAttribute('color', new T3.BufferAttribute(a, 3)); return q;
    });
    var irisG = geo(mergeG(parts3)), irisM = new T3.MeshBasicMaterial({ vertexColors: true }); mats.push(irisM);
    parts3.forEach(function (q) { q.dispose(); });
    var lids = [], looks = [], eyes3 = [], lash = geo(new T3.TorusGeometry(1.12, 0.075, 6, 18, Math.PI)), lashM = mat('#3b2733'); lash.rotateX(Math.PI / 2);
    [-1, 1].forEach(function (s) {
      var e = new T3.Group(); e.position.set(s * E.x, E.y, E.z); e.rotation.x = E.tilt; e.scale.set(E.r, E.r * 1.14, E.r * 0.42); f.add(e); eyes3.push(e);
      add(e, ball, white, 0, 0, 0, false);
      var look = new T3.Group(); look.rotation.y = -s * 0.12; look.userData.y0 = -s * 0.12; e.add(look); looks.push(look);
      add(look, irisG, irisM, 0, 0, 0, false);
      var lid = add(e, cap, lidM, 0, 0, 0, false); lid.rotation.x = -0.72; lids.push(lid); add(lid, lash, lashM, 0, 0, 0, false).visible = false;   // прикрыта верхняя четверть глаза
    });

    /* рот: открытая улыбка с зубами и языком на бампере цвета кузова */
    var Mo = S0.mouth, w = Mo.w / 2, h = Mo.h;
    add(f, geo(new T3.ExtrudeGeometry(pill(w * 2.84, h * 1.72, h * 0.6), { depth: 0.08, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.035, bevelSegments: 3, curveSegments: 8 })), paintM(skin, 0.45), 0, Mo.y, Mo.z - 0.1);
    function top(x) { return h * (0.42 + 0.3 * (x / w) * (x / w)); }
    function bot(x) { return h * (-0.72 + 1.44 * (x / w) * (x / w)); }
    function band(fa, fb, lim) {
      var sh = new T3.Shape(), n = 20, i, x;
      for (i = 0; i <= n; i++) { x = -lim + 2 * lim * i / n; if (i) sh.lineTo(x, fa(x)); else sh.moveTo(x, fa(x)); }
      for (i = n; i >= 0; i--) { x = -lim + 2 * lim * i / n; sh.lineTo(x, Math.min(fa(x), fb(x))); }
      return geo(new T3.ShapeGeometry(sh));
    }
    var mz = Mo.z + 0.02;
    var mg = new T3.Group(); mg.position.set(0, Mo.y, mz); f.add(mg);
    add(mg, band(top, bot, w), basic('#6b1626'), 0, 0, 0, false);
    add(mg, band(top, function (x) { return Math.max(bot(x), top(x) - h * 0.3); }, w * 0.86), basic('#ffffff'), 0, 0, 0.008, false);
    add(mg, band(function (x) { return Math.max(bot(x), h * (-0.3 - 0.9 * (x / w) * (x / w))); }, bot, w * 0.5), basic('#ff7f8e'), 0, 0, 0.008, false);

    /* рот «о» — для «ой!»: тёмный овал с языком и ободком; в покое спрятан */
    var oh = new T3.Group(), disc = geo(new T3.CircleGeometry(1, 20)); oh.position.set(0, Mo.y, mz + 0.015); oh.visible = false; f.add(oh);
    var ow = h * 0.72; [['#6b1626', 1, 1.12, 0, 0], ['#ff7f8e', 0.62, 0.42, -0.6, 0.008]].forEach(function (q) { var m = add(oh, disc, basic(q[0]), 0, q[3] * ow, q[4], false); m.scale.set(ow * q[1], ow * q[2], 1); });

    /* колёса: у трака — большие тракторные с протектором, у остальных — родные */
    var W0 = S0.wheel, wsrc = name === 'truck' ? M.bigwheel : src.getObjectByName('wheel-front-left'), wm = null;
    wsrc.traverse(function (o) { if (o.isMesh && !wm) wm = o; });
    wm.geometry.computeBoundingBox();
    var wmm = wm.material.clone(); mats.push(wmm);
    if (wmm.emissive && wmm.map) { wmm.emissive.set('#ffffff'); wmm.emissiveMap = wmm.map; wmm.emissiveIntensity = 0.45; }   // диски остаются жёлтыми, шина и так тёмная
    var wb = wm.geometry.boundingBox, wr = (wb.max.y - wb.min.y) / 2, ww = wb.max.x - wb.min.x, tr = null, trM = null;
    if (name === 'truck') {                               // протектор: косые бруски по ободу, одной сеткой
      var a = [], n = 14, m4 = new T3.Matrix4(), q4 = new T3.Quaternion(), up = new T3.Vector3(0, 1, 0);
      for (var i = 0; i < n; i++) [-1, 1].forEach(function (s) {
        var bg = new T3.BoxGeometry(W0.w * 0.56, W0.r * 0.13, W0.r * 0.2); bg.applyQuaternion(q4.setFromAxisAngle(up, s * 0.45));
        bg.translate(s * W0.w * 0.24, W0.r * 0.97, 0); bg.applyMatrix4(m4.makeRotationX((i + (s > 0 ? 0.5 : 0)) / n * TAU)); a.push(bg);
      });
      tr = geo(mergeG(a)); trM = mat('#33333d');
      a.forEach(function (x) { x.dispose(); });
    }
    [-1, 1].forEach(function (s) { [W0.zf, W0.zb].forEach(function (z) {
      var wg = new T3.Group(); wg.position.set(s * W0.x, W0.r, z); g.add(wg); wheels.push(wg);
      var t = new T3.Group(); t.rotation.y = s < 0 ? Math.PI : 0; wg.add(t);
      var me = add(t, wm.geometry, wmm); me.scale.set(W0.w / ww, W0.r / wr, W0.r / wr);
      if (tr) add(wg, tr, trM);
    }); });

    if (name === 'truck') {                               // рама, мосты, фонари на крыше, пламя на бортах
      var dark = mat('#4a4b5e'), ax = geo(new T3.CylinderGeometry(0.09, 0.09, W0.x * 2, 10)), stg = geo(new T3.CylinderGeometry(0.13, 0.16, 0.42, 10));
      [W0.zf, W0.zb].forEach(function (z) { add(g, ax, dark, 0, W0.r, z).rotation.z = Math.PI / 2; add(g, stg, dark, 0, W0.r + 0.16, z); });
      add(g, geo(new T3.BoxGeometry(0.5, 0.14, 1.7)), dark, 0, W0.r + 0.2, 0);
      var lamp = geo(new T3.SphereGeometry(0.085, 12, 8)), lampM = mat('#ffc83d', { emissive: '#ffb02e', emissiveIntensity: 0.5 });
      [-0.3, 0, 0.3].forEach(function (x) { add(f, lamp, lampM, x, S0.lift + 1.3 * S0.body[1], 0.2); });
      if (!paint) {
        var fs = new T3.Shape(); fs.moveTo(0.42, 0); fs.quadraticCurveTo(0.4, 0.2, 0.2, 0.2); fs.quadraticCurveTo(0, 0.18, -0.42, 0.3); fs.quadraticCurveTo(-0.2, 0.14, -0.08, 0.1);
        fs.quadraticCurveTo(-0.3, 0.1, -0.52, 0.08); fs.quadraticCurveTo(-0.25, 0, -0.08, -0.02); fs.quadraticCurveTo(-0.25, -0.08, -0.38, -0.14); fs.quadraticCurveTo(0, -0.2, 0.25, -0.16); fs.quadraticCurveTo(0.4, -0.12, 0.42, 0);
        var fg = geo(new T3.ShapeGeometry(fs, 8));
        [-1, 1].forEach(function (s) { [[1.12, '#e8412e', 0.012], [0.78, '#ffd83d', 0.02]].forEach(function (k) {
          var fl = add(f, fg, paintM(k[1], 0.5, { side: T3.DoubleSide }), s * (0.55 * S0.body[0] + k[2]), S0.lift + 0.8 * S0.body[1], 0.06, false);
          fl.rotation.y = -Math.PI / 2; fl.scale.setScalar(k[0] * 0.9);
        }); });
      }
    }

    if (name === 'firetruck') {                           // зад: лестница и жёлтая полоса — в «руле» это самое большое пятно кадра
      g.updateMatrixWorld(true);
      var fb = new T3.Box3().setFromObject(inner), fw = fb.max.x - fb.min.x, fh = fb.max.y - fb.min.y, zr = fb.min.z - 0.025;
      var steel = paintM('#eef2f7', 0.3), yel = paintM('#ffd23d', 0.5), ly = fb.min.y + fh * 0.5;
      add(f, geo(new T3.BoxGeometry(fw * 0.86, fh * 0.09, 0.04)), yel, 0, fb.min.y + fh * 0.2, zr);
      var rail = geo(new T3.BoxGeometry(0.05, fh * 0.52, 0.05)), rung = geo(new T3.BoxGeometry(fw * 0.3, 0.04, 0.05));
      add(f, rail, steel, -fw * 0.15, ly + fh * 0.08, zr); add(f, rail, steel, fw * 0.15, ly + fh * 0.08, zr);
      for (var ri = 0; ri < 5; ri++) add(f, rung, steel, 0, ly - fh * 0.14 + ri * fh * 0.11, zr);
    }
    if (name === 'race') {                                // спойлер и жёлтая молния на бортах; крыло белое — красное сливалось с кузовом
      var wing = paintM('#ffffff', 0.3), post = geo(new T3.BoxGeometry(0.07, 0.26, 0.12)), postM = mat('#33334a');
      add(f, geo(new T3.BoxGeometry(1.3, 0.07, 0.34)), wing, 0, S0.lift + 1.0, -1.32);
      add(f, post, postM, -0.42, S0.lift + 0.86, -1.3); add(f, post, postM, 0.42, S0.lift + 0.86, -1.3);
      /* Молния на бортах — и на крашеной машинке: на жёлтой она красная, иначе это уже не «Молния». */
      var zs = new T3.Shape(); zs.moveTo(0.5, 0.2); zs.lineTo(-0.05, 0.02); zs.lineTo(0.12, -0.02); zs.lineTo(-0.5, -0.22); zs.lineTo(-0.02, 0.06); zs.lineTo(-0.2, 0.1); zs.lineTo(0.5, 0.2);
      var zg = geo(new T3.ShapeGeometry(zs)), zc = paint === 'yellow' ? '#f0371f' : '#ffd83d', zm = mat(zc, { side: T3.DoubleSide, emissive: zc, emissiveIntensity: paint === 'yellow' ? 0.5 : 0.8 });
      [-1, 1].forEach(function (sd) { var z1 = add(f, zg, zm, sd * (0.6 * S0.body[0] + 0.015), S0.lift + 0.52, -0.05, false); z1.rotation.y = -Math.PI / 2; z1.scale.setScalar(1.5); });
    }

    /* ЗАД — самое большое пятно кадра в «руле»: у каждой машинки фонари в светлой рамке и одна своя примета — у «Молнии» тёмная решётка
       с молнией, у полиции щит со звездой, у трака пламя, у пожарной лестница (выше). Всё одной сеткой с цветами вершин: один вызов. */
    var tail = [];
    function deco(c, sh, x, y, lay) {
      var q = new T3.ShapeGeometry(sh, 6), n = q.attributes.position.count, a = new Float32Array(n * 3), k = new T3.Color(c), i;
      for (i = 0; i < n; i++) { a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; }
      q.setAttribute('color', new T3.BufferAttribute(a, 3)); q.rotateY(Math.PI); q.translate(x, y, -0.014 * lay); tail.push(q);
    }
    function poly(p, k) { var s = new T3.Shape(); p.forEach(function (v, i) { s[i ? 'lineTo' : 'moveTo'](v[0] * k, v[1] * k); }); return s; }
    /* Фигура из одной половины: правый край задан, левый — его зеркало. */
    function sym(p, k) {
      var s = new T3.Shape(), i, n = p.length; s.moveTo(p[0] * k, p[1] * k);
      for (i = 2; i < n; i += 4) s.quadraticCurveTo(p[i] * k, p[i + 1] * k, p[i + 2] * k, p[i + 3] * k);
      for (i = n - 4; i > 0; i -= 4) s.quadraticCurveTo(-p[i] * k, p[i + 1] * k, -p[i - 2] * k, p[i - 1] * k);
      return s;
    }
    function pill(w, h, r) {
      var s = new T3.Shape(), x = w / 2, y = h / 2;
      s.moveTo(r - x, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, r - y); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y);
      s.lineTo(r - x, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, r - y); s.quadraticCurveTo(-x, -y, r - x, -y); return s;
    }
    function lamps(x, y, w, h, c) { [-1, 1].forEach(function (s) { deco('#ffffff', pill(w, h, 0.05), s * x, y, 2); deco(c, pill(w - 0.07, h - 0.07, 0.035), s * x, y, 3); }); }
    var tz = -1.225;
    if (name === 'race') {
      tz = -1.415;
      deco('#a3231f', pill(1.18, 0.33, 0.07), 0, 0.61, 1); lamps(0.43, 0.61, 0.24, 0.21, '#ff3b30');   // жёлтые фары и тёмная решётка читались как морда: машинка будто ехала задом
      deco(paint === 'yellow' ? '#ff5a3d' : '#ffd83d', poly([[-0.2, 0.62], [0.5, 0.62], [0.2, 0.14], [0.66, 0.14], [-0.42, -0.7], [-0.1, -0.1], [-0.6, -0.1]], 0.25), 0, 0.62, 2);
    } else if (name === 'police') {
      tz = -1.205;
      lamps(0.435, 0.885, 0.27, 0.19, '#ff3b30');
      [['#ffffff', 0.2, 2], ['#1f3f8f', 0.16, 3]].forEach(function (q) { deco(q[0], sym([0, 1.1, 0.5, 0.8, 0.95, 0.85, 1.05, -0.6, 0, -1.1], q[1]), 0, 0.8, q[2]); });
      var star = []; for (var si = 0; si < 10; si++) star.push([Math.sin(si * Math.PI / 5) * (si % 2 ? 0.48 : 1), Math.cos(si * Math.PI / 5) * (si % 2 ? 0.48 : 1)]);
      deco('#ffd83d', poly(star, 0.12), 0, 0.805, 4);
    } else if (name === 'truck') {
      lamps(0.45, 1.3, 0.34, 0.2, '#ff3b30');
      [[paint === 'red' ? '#ffffff' : '#e8412e', 0.29, 2], ['#ffd83d', 0.174, 3]].forEach(function (q) { deco(q[0], sym([0, 0, 0.95, 0, 0.8, 0.72, 0.55, 0.6, 0.5, 0.36, 0.42, 0.8, 0, 1.12], q[1]), 0, 1.055, q[2]); });
    } else lamps(0.47, 0.75, 0.15, 0.24, '#ff3b30');
    var tm = new T3.MeshBasicMaterial({ vertexColors: true }); mats.push(tm);
    add(f, geo(mergeG(tail)), tm, 0, 0, tz, false); tail.forEach(function (q) { q.dispose(); });

    g.updateMatrixWorld(true);
    var box = new T3.Box3().setFromObject(g), k = height / (box.max.y - box.min.y);
    g.scale.setScalar(k);
    var holder = new T3.Group(); holder.add(g);
    return { holder: holder, g: g, body: body, wheels: wheels, lids: lids, looks: looks, eyes: eyes3, er: E.r, mouth: mg, oh: oh, r: W0.r * k, k: k, y0: S0.lift, eyeY: E.y * k, zw: wheels.map(function (w) { return w.position.z; }),
             dispose: function () { own.forEach(function (x) { x.dispose(); }); mats.forEach(function (x) { x.dispose(); }); } };
  }

  /* ЛИЦО. md — огорчён (пустой бак, авария, яма): веки прикрыты и опущены наружу, рот дужкой вниз, без зубов.
     sc — испуг («ой!»): глаза шире и больше, рот «о». jy — радость: веки вверх, улыбка шире. c — моргание. Все — 0…1. */
  function mood(h, md, c, sc, jy) {
    sc = sc || 0; jy = jy || 0;
    var a = -0.72 + 0.5 * md - 0.5 * sc - 0.3 * jy, i, z = 1 + 0.15 * sc + 0.05 * jy;
    for (i = 0; i < 2; i++) {
      h.lids[i].rotation.x = a + c * (1.45 - a); h.lids[i].rotation.z = (i ? -0.32 : 0.32) * md; h.looks[i].visible = c < 0.6; h.lids[i].children[0].visible = c > 0.5;   // веко (1,12) выше блика (1,08), под закрытым зрачка нет вовсе
      h.eyes[i].scale.set(h.er * z, h.er * 1.14 * (z + 0.05 * sc), h.er * 0.42 * z);
    }
    var k = 1 - 1.75 * md; if (Math.abs(k) < 0.12) k = 0.12;                    // улыбка сжимается и выгибается в другую сторону
    h.mouth.scale.set(1 - 0.25 * md + 0.16 * jy, k * (1 + 0.42 * jy) * (1 - 0.6 * sc), 1);
    h.mouth.visible = sc < 0.45; h.oh.visible = !h.mouth.visible; h.oh.scale.setScalar(0.45 + 0.55 * sc);
    h.mouth.children[1].visible = h.mouth.children[2].visible = md < 0.3;
  }

  /* Моргание: пауза случайная 2–6 с, закрытие 0,25 с, в 15 % случаев двойное (урок П-07 базы практик).
     Ровный метроном читается как механизм, а не как живые глаза. */
  function blink(h, t) {
    if (!h.bt || t < h.bt - 8) { h.bt = t + 1 + Math.random() * 3; h.bn = 1; }
    var c = 0;
    if (t >= h.bt) {
      var ph = (t - h.bt) / 0.25;
      if (ph >= 1) { h.bn--; h.bt = h.bn > 0 ? t + 0.12 : t + 2 + Math.random() * 4; if (h.bn <= 0) h.bn = Math.random() < 0.15 ? 2 : 1; }
      else c = Math.sin(ph * Math.PI);
    }
    /* Старшинство чувств: грусть > испуг > радость > взгляд. Испуг 0,6 с, радость 0,5 с; появляются за 0,05 с, гаснут мягче. */
    var el = clamp(t - (h.gl || t), 0, 0.1), i, sc = !h.sad && t >= h.scT && t - h.scT < 0.6, jy = !h.sad && !sc && t >= h.jyT && t - h.jyT < 0.5;
    h.md = clamp((h.md || 0) + (h.sad ? 0.06 : -0.06), 0, 1);
    h.sc = (h.sc || 0) + ((sc ? 1 : 0) - (h.sc || 0)) * Math.min(1, el * (sc ? 30 : 9)); h.jy = (h.jy || 0) + ((jy ? 1 : 0) - (h.jy || 0)) * Math.min(1, el * (jy ? 26 : 9));
    mood(h, h.md, c, h.sc, h.jy * (1 - h.sc));
    if (sc) h.look = null;                                                      // испугался — смотрит прямо, не следит за следующим предметом
    /* Взгляд: раз в 2–5 с глаза переводятся за 0,2 с — вперёд, на зрителя или вверх (урок П-08). Неподвижные глаза — кукла. */
    if (!h.gt || t < h.gt - 8) { h.gt = t + 1.5; h.gy = h.gp = h.gy1 = h.gp1 = 0; }
    if (h.look) { h.gy1 = h.look.y; h.gp1 = h.look.p; h.gt = t + 0.35; h.gs = 1; }        // есть на что смотреть (решает поездка)
    else if (t >= h.gt) {
      var r = Math.random();                                                             // в покое — вперёд, на дорогу; изредка на зрителя
      h.gy1 = r < 0.78 || h.gs ? 0.26 : -0.22; h.gp1 = r > 0.9 ? -0.14 : r < 0.12 ? 0.1 : 0; h.gs = 0;
      h.gt = t + 2 + Math.random() * 3;
    }
    var k = Math.min(1, (t - (h.gl || t)) / 0.2 * 3); h.gl = t;
    h.gy += (h.gy1 - h.gy) * k; h.gp += (h.gp1 - h.gp) * k;
    for (i = 0; i < (h.looks || []).length; i++) { h.looks[i].rotation.y = h.looks[i].userData.y0 + h.gy; h.looks[i].rotation.x = h.gp; }
    /* Дыхание мотора: кузов чуть ходит на подвеске и покачивается (урок П-09), чтобы герой не замирал на уроке. */
    h.body.position.y += Math.sin(t * 2.3) * 0.022; h.body.rotation.z = Math.sin(t * 1.4) * 0.012;
  }

  /* Подставка под осью без колеса — та же, что на 2D-снимках (tools/shoot-toys.mjs): красная пирамидка, стальной винт и ось. */
  function stand(h, w) {
    var y = w.position.y, x = w.position.x, a = new T3.Group();
    [[0.07, 0.23, y * 0.62, 4, '#e63946', y * 0.31], [0.05, 0.05, y * 0.5, 6, '#b9c1cc', y * 0.72], [0.11, 0.11, 0.16, 10, '#8f98a6', y, 1], [0.05, 0.05, 0.3, 8, '#5c6577', y, 1]].forEach(function (q) {
      var m = new T3.Mesh(new T3.CylinderGeometry(q[0], q[1], q[2], q[3]), new T3.MeshLambertMaterial({ color: q[4], emissive: q[4], emissiveIntensity: 0.35, flatShading: true }));
      m.position.y = q[5]; if (q[6]) m.rotation.z = Math.PI / 2; else m.rotation.y = Math.PI / 4; a.add(m);
    });
    a.position.set(x - (x < 0 ? -0.1 : 0.1), 0, w.position.z); h.g.add(a);
  }

  /* Снимок модели для 2D-экранов (гараж, выбор режима, знакомство, покраска, ремонт): ребёнок выбирает ту же машинку,
     на которой потом едет. Рисуется один раз на имя, покраску и число снятых колёс; дальше это обычная картинка. */
  var SHOT = {}, SR = null, srT = 0;
  /* Свой маленький рендерер только на время снимков: общий в гараже нарочно отдан (32b-r3d.js), будить его нельзя. */
  function shotR() {
    if (!SR) SR = new T3.WebGLRenderer({ canvas: document.createElement('canvas'), antialias: true, alpha: true, powerPreference: 'default' });
    clearTimeout(srT);
    srT = setTimeout(function () { try { SR.dispose(); SR.forceContextLoss(); } catch (e) {} SR = null; }, 600);
    return SR;
  }
  /* Снимок любой сцены: рисуем в свой буфер, обрезаем пустые поля, отдаём обычный холст. */
  function snap(sc, cam, W, H) {
    var R = shotR(), rt = new T3.WebGLRenderTarget(W, H, { samples: 4 }), px = new Uint8Array(W * H * 4), i;
    R.setRenderTarget(rt); R.setClearColor(0x000000, 0); R.clear(); R.render(sc, cam);
    R.readRenderTargetPixels(rt, 0, 0, W, H, px);
    R.setRenderTarget(null); rt.dispose();
    var x0 = W, x1 = -1, y0 = H, y1 = -1, x, y, q;
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) if (px[(y * W + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return null;
    var cw = x1 - x0 + 1, ch = y1 - y0 + 1, cv2 = document.createElement('canvas'); cv2.width = cw; cv2.height = ch;
    var g2 = cv2.getContext('2d'), im = g2.createImageData(cw, ch), o = im.data;
    for (y = 0; y < ch; y++) for (x = 0; x < cw; x++) {             // буфер снизу вверх, линейный и умноженный на прозрачность
      q = ((y1 - y) * W + x0 + x) * 4; var a = px[q + 3], t = (y * cw + x) * 4;
      for (i = 0; i < 3; i++) { var v = a ? px[q + i] / a : 0; o[t + i] = Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)); }
      o[t + 3] = a;
    }
    g2.putImageData(im, 0, 0);
    return cv2;
  }
  /* Снимок целой сцены размером с экран (фон гаража): прямо с холста временного рендерера, со сглаживанием. */
  function frameOf3(sc, cam, w, h) {
    var R = shotR(), c = document.createElement('canvas'); c.width = w; c.height = h;
    R.setRenderTarget(null); R.setPixelRatio(1); R.setSize(w, h, false); R.render(sc, cam);
    c.getContext('2d').drawImage(R.domElement, 0, 0, w, h);
    return c;
  }
  /* Снимок одной модели тем же светом, что у героя: камера чуть сверху, модель целиком в кадре. */
  function pose(obj, W, H) {
    var sc = new T3.Scene(); sc.add(obj);
    sc.add(new T3.HemisphereLight('#ffffff', SHOT_GROUND, 1.7));
    var d = new T3.DirectionalLight('#ffffff', 2.3); d.position.set(3.4, 9, 5.2); sc.add(d);
    var bx = new T3.Box3().setFromObject(obj), c = bx.getCenter(new T3.Vector3()), z = bx.getSize(new T3.Vector3());
    var hw = Math.max(z.x, z.z, z.y) * 0.9, cam = new T3.OrthographicCamera(-hw, hw, hw * H / W, -hw * H / W, 0.1, 50);
    cam.position.set(c.x, c.y + Math.sin(0.21) * 12, c.z + Math.cos(0.21) * 12); cam.lookAt(c);
    return snap(sc, cam, W, H);
  }
  var SHOT_GROUND = '#e2d3c0';
  var YAW = { side: Math.PI / 2 - 0.8, back: Math.PI - 0.3 };      // сбоку лицом к зрителю; сзади — как в «руле»
  function shot(id, paint, miss, view) {
    if (!has(id)) return null;
    var key = id + '/' + (paint || '') + '/' + (miss || 0) + '/' + (view || 'side');
    if (SHOT[key] !== undefined) return SHOT[key];
    SHOT[key] = null;
    try {
      var h = make(id, 1, paint), i;
      for (i = 0; i < (miss || 0) && i < 4; i++) { h.wheels[i].visible = false; stand(h, h.wheels[i]); }
      mood(h, miss ? 1 : 0, 0);
      h.g.rotation.y = YAW[view || 'side'];
      SHOT[key] = pose(h.holder, 640, 480);
      h.dispose();
    } catch (e) { SHOT[key] = null; }
    return SHOT[key];
  }

  /* Колесо той же машинки — для мастерской: лежит на дороге и крутится само по себе. */
  function wheelShot(id) {
    if (!has(id)) return null;
    var key = 'wheel/' + id;
    if (SHOT[key] !== undefined) return SHOT[key];
    SHOT[key] = null;
    try {
      var h = make(id, 1, null), w = h.wheels[0], o = new T3.Group();
      w.position.set(0, 0, 0); w.scale.setScalar(h.k); o.add(w); o.rotation.y = Math.PI / 2 - 0.3;
      SHOT[key] = pose(o, 320, 320); h.dispose();
    } catch (e) { SHOT[key] = null; }
    return SHOT[key];
  }

  return { wheelShot: wheelShot, load: load, has: has, wait: wait, make: make, blink: blink, shot: shot, pose: pose, frame: frameOf3,
    got: function () { return Object.keys(M).length; },
    files: function () { return ['vendor/three/loaders/GLTFLoader.js', 'vendor/three/utils/BufferGeometryUtils.js', DIR + 'Textures/colormap.png'].concat(Object.keys(FILES).map(function (n) { return DIR + FILES[n]; })); },
    state: function () { return st; } };
})();
