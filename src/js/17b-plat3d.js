/* ═══════════════ 14-3D. ПЛАТФОРМЕР В НАСТОЯЩЕМ 3D (2.5D) ═══════════════
   Меняется ТОЛЬКО картинка: мир, физика, касания и спавн живут в 08/10/13/16 и не трогаются.
   Здесь мы читаем carX/carY/objs/… и ставим по ним объёмную сцену: мир 3D, игра — в плоскости.

   Как включается: сам, если видеокарта тянет (R3D.want в 32b-r3d.js); ?3d=1 / ?3d=0 или P3.on в админке — вручную. Рендерер и WebGL-холст общие
   с «рулём» (32b-r3d.js) — один контекст на всю игру. Пока three.js грузится, если WebGL нет
   или контекст потерян — молча рисуется прежний 2D.

   Система координат: 1 единица = 100 игровых пикселей при S = 1 (u = 1/(100·S)). Машинка —
   всегда в x = 0 (всё считается относительно carX, float не уплывает на длинном заезде), y — вверх,
   z — к зрителю. Плоскость игры — z = 0: там стоят машинка и всё, чего она касается, и там масштаб
   камеры ровно 100·S px на единицу — объект стоит там же, где его считает игра.
   Глубина декораций берётся из 2D-вёрстки: y экрана ниже/выше GY → z ближе/дальше (Zd()).     */
var P3 = {
  on: 0,                                    // 0 — авто (3D, если устройство тянет), 1 — всегда 3D, −1 — никогда
  fov: 32,                                  // вертикальный угол обзора, градусы (дальняя штанга)
  pitch: 0.21,                              // наклон камеры вниз, рад: видно полотно дороги, срез земли — тонкая полоса
  camK: 6,                                  // скорость догоняния камеры по вертикали: 1−exp(−k·dt)
  camY: 0.7,                                // доля высоты платформы, на которую поднимается камера
  hemi: 1.7, sun: 2.3,                      // свет: небо/земля и солнце сбоку-сверху
  dpr: 1.5,                                 // потолок плотности пикселей
  zooYaw: 3.8,                              // звери у дороги: разворот мордой навстречу герою и к зрителю, рад
  heroK: 1.15, heroYaw: 0.8                 // модель героя: рост относительно картинки и разворот лицом к зрителю, рад
};
CFG.reg('P3', P3);
P3.on = R3D.flag(P3.on);                     // ?3d=1 — всегда 3D, ?3d=0 — никогда, без флага — как в настройках

var Plat3D = (function () {
  var st = 0;                               // 0 — не строили, 2 — сцена готова, −1 — отказ (навсегда 2D)
  var TT = null, R = null, scene, cam, hemi, sun, spot, fog;
  var M = {}, mats = {}, tex = new Map(), ctex = {}, thRef = null, nightRef = -1;
  var pool = [], glows = [], misc = [], bbN = 0, glN = 0, miN = 0;
  var camYs = 0, lastNow = 0, ms = 0, dyPx = 0, wasGround = true, frameId = 0;
  var _m, _q, _e, _p, _s, _c, _c2, _v;
  var tint = 1, tintB = 1;                  // ночное затемнение спрайтов (они не освещаются)
  var u = 0.01;                             // единиц на игровой пиксель в этом кадре

  /* ── сборка: детали склеиваются в одну сетку с цветами вершин, один меш = один вызов ── */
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
      for (k = 0; k < cnt; k += 3) {
        var hex = parts[i].c, j = k * 3;
        if (parts[i].fn) hex = parts[i].fn((a[j] + a[j + 3] + a[j + 6]) / 3, (a[j + 1] + a[j + 4] + a[j + 7]) / 3, (a[j + 2] + a[j + 5] + a[j + 8]) / 3);
        _c.set(hex);
        for (var v = 0; v < 3; v++) { var q = (o + k + v) * 3; col[q] = _c.r; col[q + 1] = _c.g; col[q + 2] = _c.b; }
      }
      o += cnt;
    }
    var geo = new TT.BufferGeometry();
    geo.setAttribute('position', new TT.BufferAttribute(pos, 3));
    geo.setAttribute('color', new TT.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    return geo;
  }
  function box(w, h, d, n) { return new TT.BoxGeometry(w, h, d, 1, 1, n); }
  function ico(r, det) { return new TT.IcosahedronGeometry(r, det || 0); }
  function cyl(r1, r2, h, n) { return new TT.CylinderGeometry(r1, r2, h, n || 8); }
  function cone(r, h, n) { return new TT.ConeGeometry(r, h, n || 8); }
  function hash(n) { var s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
  function inst(n, geo, mat, shadow) {
    var im = new TT.InstancedMesh(geo, mat, n);
    im.frustumCulled = false; im.count = 0;
    _c.setRGB(1, 1, 1); for (var i = 0; i < n; i++) im.setColorAt(i, _c);
    if (shadow) im.receiveShadow = true;
    scene.add(im); return im;
  }
  function put(im, i, x, y, z, sx, sy, sz, rz, ry) {
    _e.set(0, ry || 0, rz || 0); _q.setFromEuler(_e);
    _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
    im.setMatrixAt(i, _m);
  }
  function done(im, n) { im.count = n; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }

  /* ── нарисованные кодом картинки: свет, светофор ── */
  function canvasTex(w, h, draw) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    var t = new TT.CanvasTexture(c); t.colorSpace = TT.SRGBColorSpace; return t;
  }
  function glowTex(c, w, h) {
    var gr = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,236,150,1)'); gr.addColorStop(0.45, 'rgba(255,217,61,.4)'); gr.addColorStop(1, 'rgba(255,217,61,0)');
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
  }
  function tlightTex(red) {
    return function (c) {
      c.fillStyle = '#48505f'; c.fillRect(26, 92, 12, 176);
      c.fillStyle = '#2d3340'; c.beginPath(); c.roundRect(4, 0, 56, 100, 13); c.fill();
      c.fillStyle = red ? '#ff3b30' : '#5a2b2b'; c.beginPath(); c.arc(32, 27, 17, 0, TAU); c.fill();
      c.fillStyle = red ? '#24422c' : '#34c759'; c.beginPath(); c.arc(32, 73, 17, 0, TAU); c.fill();
    };
  }
  /* ореол солнца: мягкий градиент, гаснущий к краю (плоский диск на небе читается пятном) */
  function haloTex(c, w) {
    var gr = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,248,200,.9)'); gr.addColorStop(0.3, 'rgba(255,240,170,.45)');
    gr.addColorStop(0.65, 'rgba(255,236,160,.14)'); gr.addColorStop(1, 'rgba(255,236,160,0)');
    c.fillStyle = gr; c.fillRect(0, 0, w, w);
  }
  /* пятно фар на асфальте: расходится от бампера и гаснет ко всем краям — ни торца, ни кромки */
  function poolTex(c, w, h) {
    var im = c.createImageData(w, h), d = im.data, x, y;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      var a = x / w, v = (y / h * 2 - 1) / (0.34 + 0.42 * a), q = (y * w + x) * 4, edge = 1 - Math.pow(Math.abs(y / h * 2 - 1), 4);
      d[q] = d[q + 1] = d[q + 2] = 255;
      d[q + 3] = 255 * Math.min(1, a / 0.22) * Math.pow(1 - a, 1.5) * Math.exp(-2.2 * v * v) * edge;
    }
    c.putImageData(im, 0, 0);
  }
  function discTex(c, w) {
    c.fillStyle = '#fff'; c.beginPath(); c.arc(w / 2, w / 2, w / 2 - 1, 0, TAU); c.fill();
  }

  /* ── текстура из картинки игры: sRGB, мипмапы; кеш по самому объекту Image ── */
  function texOf(im) {
    var t = tex.get(im);
    if (!t) {
      t = new TT.Texture(im); t.colorSpace = TT.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true;
      tex.set(im, t);
    }
    return t;
  }

  function temps() {
    var T = TT;
    _m = new T.Matrix4(); _q = new T.Quaternion(); _e = new T.Euler(); _p = new T.Vector3(); _s = new T.Vector3();
    _c = new T.Color(); _c2 = new T.Color(); _v = new T.Vector3();
  }
  /* «Игрушечный» материал: тот же свет, но цвет детали чуть светится сам — тень не уводит жёлтый в болотный, а белый в серый. */
  function toyMat(k) {
    var m = new TT.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: 0xffffff, emissiveIntensity: k });
    m.onBeforeCompile = function (sh) {
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= vColor.rgb;');
    };
    return m;
  }

  /* ════════ Постройка сцены (один раз) ════════ */
  var PITD = -1.5;                                 // дно ямы
  var ZB = -1.5, ZF = 2.6, ZC = 2.85, ZE = 6.5;     // дальний край асфальта, ближний, бордюр, срез земли
  /* ZE — край ближней обочины. Широкая травяная полоса с цветами занимает низ кадра, а срез земли
     внизу остаётся тонкой лентой (≤ 12 % высоты): пустой коричневой стены больше нет. */
  var XL = -40, XR = 90;                            // полотно от камеры назад/вперёд, единиц
  function build() {
    var T = TT;
    temps();
    scene = new T.Scene();
    fog = new T.Fog(0xffffff, 26, 120); scene.fog = fog;
    cam = new T.PerspectiveCamera(P3.fov, 1, 0.5, 600);
    hemi = new T.HemisphereLight(0xffffff, 0xc8b8a4, P3.hemi); scene.add(hemi);
    sun = new T.DirectionalLight(0xfff4e0, P3.sun);
    sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);       // тень только от машинки: 1024², больше не надо
    var sc = sun.shadow.camera; sc.left = -3.5; sc.right = 3.5; sc.top = 3.5; sc.bottom = -3.5; sc.near = 0.5; sc.far = 30;
    sun.shadow.bias = -0.0015; sun.shadow.normalBias = 0.02;
    scene.add(sun); scene.add(sun.target);
    spot = new T.SpotLight(0xfff2c0, 0, 14, 0.5, 1, 1.2);          // фары: светят только ночью
    scene.add(spot); scene.add(spot.target);

    mats.v = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    mats.earth = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    mats.toy = toyMat(1);                                          // сила свечения — mats.toy.emissive, ночью гаснет (updCar)
    mats.flat = new T.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
    mats.road = new T.MeshLambertMaterial({ color: 0x5d6472 });
    mats.grass = new T.MeshLambertMaterial({ color: 0x6ab04c });
    mats.grassF = new T.MeshLambertMaterial({ color: 0x6ab04c });
    mats.sea = new T.MeshLambertMaterial({ color: 0x3cc0e0 });
    mats.cloud = new T.MeshLambertMaterial({ color: 0xffffff, flatShading: true, emissive: 0xffffff, emissiveIntensity: 0.45, fog: false });
    /* Звезда светится своим цветом: ярко-жёлтое лицо и тёмно-янтарная кромка видны и на небе, и на траве, и у забора. */
    mats.star = toyMat(0.55);
    mats.blob = new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false,
                                          polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    mats.puddle = toyMat(0.42); mats.puddle.polygonOffset = true; mats.puddle.polygonOffsetFactor = mats.puddle.polygonOffsetUnits = -4;
    ctex.pool = canvasTex(256, 128, poolTex);
    mats.beam = new T.MeshBasicMaterial({ map: ctex.pool, color: 0xffe9b0, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending });
    mats.moon = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, fog: false });
    mats.stars = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, fog: false });
    mats.sun = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false });
    mats.lamp = new T.MeshBasicMaterial({ color: 0xff3b3b });

    ctex.glow = canvasTex(128, 128, glowTex);
    ctex.tlR = canvasTex(64, 270, tlightTex(true)); ctex.tlG = canvasTex(64, 270, tlightTex(false));
    ctex.disc = canvasTex(64, 64, discTex);
    ctex.halo = canvasTex(256, 256, haloTex);
    mats.halo = new T.MeshBasicMaterial({ map: ctex.halo, transparent: true, depthWrite: false, fog: false });
    ctex.sky = document.createElement('canvas'); ctex.sky.width = 2; ctex.sky.height = 256;
    ctex.skyT = new T.CanvasTexture(ctex.sky); ctex.skyT.colorSpace = T.SRGBColorSpace;
    scene.background = ctex.skyT;

    buildGround();
    buildDecor();
    buildObjs();
    buildCar();
  }

  function mesh(geo, mat, shadow) {
    var m = new TT.Mesh(geo, mat); m.frustumCulled = false; if (shadow) m.receiveShadow = true; scene.add(m); return m;
  }
  function buildGround() {
    var L = XR - XL, cx = (XL + XR) / 2;
    M.road = inst(9, box(1, 0.12, ZC - ZB + 0.2), mats.road, true);                       // полотно кусками: между ними — настоящие ямы (roadCut)
    M.grassF = mesh(box(L, 0.36, ZE - ZC), mats.grassF, true); M.grassF.position.set(cx, -0.12, (ZE + ZC) / 2);
    /* Срез земли спереди — «торт в разрезе»: трава кромкой, потом слои грунта. */
    M.earth = mesh(merge([
      part(box(L, 0.7, 0.2), '#ffffff', [cx, -0.83, ZE - 0.1]),
      part(box(L, 0.8, 0.2), '#e0d8d2', [cx, -1.58, ZE - 0.1]),
      part(box(L, 6, 0.2), '#b8aca4', [cx, -4.98, ZE - 0.1])]), mats.earth);
    mats.lip = new TT.MeshLambertMaterial({ color: 0x5b9a3e });
    M.lip = mesh(box(L, 0.3, 0.22), mats.lip); M.lip.position.set(cx, -0.33, ZE - 0.1);   // кромка травы над срезом — цвет темы
    /* склон под рельсами переезда: лужайка сама стекает к зрителю, поезд съезжает по ней за край кадра */
    var sg = box(1, 1, 1, 9), sp = sg.attributes.position;
    for (var i = 0; i < sp.count; i++) { var z = 9.1 + sp.getZ(i) * 6.6, top = sp.getY(i) > 0, y = railY(z), pc = railPt(0, (z + 2.6) / 6.2)[0]; sp.setXYZ(i, pc + sp.getX(i) * (top ? 2.2 - y * 0.35 : 7), top ? y - 0.01 : y - 6, z); }
    sg = sg.toNonIndexed(); sg.computeVertexNormals(); M.slope = inst(3, sg, mats.grassF, true);
    M.grassB = mesh(new TT.PlaneGeometry(L * 3, 160), mats.grass, true);
    M.grassB.rotation.x = -Math.PI / 2; M.grassB.position.set(cx, 0, ZB - 0.2 - 80);
    M.sea = mesh(new TT.PlaneGeometry(L * 4, 300), mats.sea); M.sea.rotation.x = -Math.PI / 2;
    M.sea.position.set(cx, 0.03, -14 - 150); M.sea.visible = false;
    M.bar = inst(560, merge([part(box(1, 1, 1), '#ffffff')]), mats.v, true);              // бордюры, разметка, швы тротуара и рельсы — одним вызовом
    M.stone = inst(80,merge([part(ico(0.5, 0), '#ffffff', null, null, [1, 0.6, 0.35])]), mats.flat);
    M.tuft = inst(160, merge([part(cone(0.09, 0.32, 4), '#ffffff', [0, 0.16, 0]), part(cone(0.07, 0.24, 4), '#ffffff', [0.1, 0.12, 0.03], [0, 0, -0.4]),
                             part(cone(0.07, 0.24, 4), '#ffffff', [-0.1, 0.12, -0.02], [0, 0, 0.4])]), mats.v);
  }

  /* ── дальний план: низкополигональные холмы, деревья, дома, горы, дюны; облака ── */
  var FAR = {}, cloudK = -1;
  function buildDecor() {
    var hill = ico(1, 1);
    M.hill = inst(28, merge([part(hill, '#ffffff')]), mats.flat);
    FAR.forest = inst(40, merge([part(cyl(0.12, 0.16, 0.7, 5), '#8a5a35', [0, 0.35, 0]),
                                 part(cone(0.75, 1.3, 7), '#4f9d4a', [0, 1.2, 0]), part(cone(0.58, 1.05, 7), '#5fb456', [0, 1.85, 0])]), mats.v);
    M.forR = inst(30, merge([part(cyl(0.12, 0.17, 0.9, 5), '#8a5a35', [0, 0.45, 0]), part(ico(0.85, 0), '#5aa84f', [0, 1.55, 0], null, [1, 1.05, 1]),
                             part(ico(0.55, 0), '#6fbd5f', [0.42, 2.05, 0.15])]), mats.v);                       // опушка: круглые деревья вперемешку с елями
    FAR.jungle = inst(40, merge([part(cyl(0.12, 0.16, 1.2, 5), '#7a4f35', [0, 0.6, 0]),
                                 part(ico(0.7, 0), '#2f8f4e', [0, 1.5, 0], null, [1.2, 0.8, 1]), part(ico(0.5, 0), '#3fa65b', [0.45, 1.9, 0.1]),
                                 part(ico(0.45, 0), '#2a7f45', [-0.4, 1.8, -0.1])]), mats.v);
    var city = [part(box(1, 1, 1), '#ffffff', [0, 0.5, 0]), part(box(1.06, 0.06, 1.06), '#c9ced8', [0, 1.0, 0])];
    for (var r = 0; r < 7; r++) for (var cc = 0; cc < 3; cc++)
      city.push(part(box(0.18, 0.07, 0.02), '#ffe9a8', [-0.28 + cc * 0.28, 0.1 + r * 0.12, 0.51]));
    FAR.city = inst(40, merge(city), mats.v);
    FAR.peaks = inst(20, merge([part(cone(1, 1, 6), '#8b8fb3', [0, 0.5, 0], null, null, function (x, y) {
      return y > 0.68 ? '#ffffff' : y > 0.4 ? '#9a9ec0' : '#7d81a6'; })]), mats.v);
    FAR.dunes = inst(20, merge([part(ico(1, 1), '#e8c98a', [0, 0, 0])]), mats.flat);
    FAR.sea = inst(10, merge([part(ico(1, 1), '#7fd18c', [0, 0, 0], null, null, function (x, y) { return y > 0.25 ? '#5fb456' : '#f2dfa8'; })]), mats.v);
    /* облака трёх форм: пышное с башенкой, длинное пологое и круглый барашек */
    var k;
    M.cloud = [[[-1.8, 0, 0.8], [-0.8, 0.45, 1.05], [0.25, 0.85, 1.25], [1.2, 0.3, 1], [2, 0, 0.7], [0.2, -0.05, 1]],
               [[-3, 0, 0.55], [-2, 0.12, 0.8], [-0.8, 0.3, 0.95], [0.6, 0.15, 0.85], [1.9, 0.22, 0.75], [3, 0, 0.5]],
               [[-0.85, 0, 0.8], [0.1, 0.4, 1.05], [0.95, 0, 0.75]]].map(function (f, n) {
      return inst(6, merge(f.map(function (q, m) { return part(ico(q[2], 1), '#ffffff', [q[0], q[1], hash(m + n * 5) * 0.4], [0, m * 1.3, 0], [1.08, 0.88, 0.9]); })), mats.cloud);
    });
    M.sun = mesh(new TT.PlaneGeometry(1, 1), mats.sun); M.sun.renderOrder = -1;
    M.halo = mesh(new TT.PlaneGeometry(1, 1), mats.halo); M.halo.renderOrder = -2;
    /* ночное небо: гранёная луна с кратерами и россыпь звёзд — один InstancedMesh, стоит в кадре неподвижно */
    M.sky = new TT.Group(); scene.add(M.sky);
    M.moon = mesh(merge([part(ico(1, 2), '#fff', null, null, null, function (x, y, z) {
      var pit = [[0.3, 0.35, 0.28], [-0.35, 0.05, 0.22], [0.1, -0.45, 0.2], [-0.2, 0.6, 0.15]].some(function (c) { return z > 0 && Math.hypot(x - c[0], y - c[1]) < c[2]; });
      return mix('#8d8fb8', pit ? '#dcc68c' : '#fff8dc', clamp(0.62 + 0.5 * (-0.55 * x + 0.5 * y + 0.35 * z), 0, 1));
    })]), mats.moon); M.moon.renderOrder = -1;
    M.stars = inst(STARN, new TT.OctahedronGeometry(1, 0), mats.stars); M.stars.renderOrder = -2;
    M.sky.add(M.stars); M.sky.add(M.moon);
    for (k = 0; k < STARN; k++) {
      var sr = 0.0021 + Math.pow(hash(k * 3.3), 3) * 0.0034;
      put(M.stars, k, -0.9 + hash(k * 1.7) * 3.4, 0.09 + hash(k * 2.9) * 0.62, 0, sr, sr * 1.25, sr);
      _c.set(['#ffffff', '#ffe9a8', '#cfe0ff'][k % 3]); M.stars.setColorAt(k, _c);
    }
    done(M.stars, STARN);
    buildProps3();
  }
  var sunX = 0.72, STARN = 150, SUN_X = [0.72, 0.89];       // место солнца, доли ширины кадра: в поездке и там, где сверху по центру длинная надпись

  /* ── объёмный реквизит обочины в стиле деревьев дальнего плана: дом, дерево, куст, стог,
        забор, ромашки, ёлка, звери, транспорт, реквизит тем. Каждый вид — один InstancedMesh (один вызов,
        и только пока экземпляр есть в кадре), модель стоит на y = 0, BH — высота модели (нет в таблице —
        меряется по сетке), BR — её полуширина для тени; масштаб экземпляра = нужная высота / BH.
        Картинкой осталось только облако-слово. ── */
  var P3K = { house: 'house', tree: 'tree', bush: 'bush', haystack: 'hay', fence: 'fence', daisies: 'daisy', loc_fir: 'fir',
              cow: 'cow', horse: 'horse', chicken: 'chicken', cat: 'cat',
              sheep: 'sheep', dog: 'dog', bunny: 'bunny', loc_monkey: 'monkey', windmill: 'mill', mushroom: 'mushroom', master: 'master',
              loc_tower: 'tower', loc_shop: 'shop', loc_palm: 'palm', loc_umbrella: 'umbrella', chest: 'chest', loc_jungle: 'jtree',
              loc_rock: 'moon', loc_rocket: 'rocket', loc_snowman: 'snowman',
              car_red: 'car_red', tractor: 'tractor', bus: 'bus', ambulance: 'ambulance', garbage: 'garbage', tow: 'tow', excavator: 'excavator' };
  var ZOO = { cow: 1, horse: 1, chicken: 1, cat: 1, sheep: 1, dog: 1, bunny: 1, monkey: 1 };   // звери: стоят мордой к дороге, а не случайным боком
  var AUTO = { car_red: 1, tractor: 1, bus: 1, ambulance: 1, garbage: 1, tow: 1, excavator: 1 };   // транспорт: носом вправо, как едет герой
  var AUTO_RY = -0.85;                                         // и лицом к зрителю — как герой (P3.heroYaw)
  var FRONT = { house: 1, houseB: 1, houseC: 1, houseD: 1, houseE: 1, houseW: 1, barn: 1, cabin: 1, stilt: 1, hut: 1, adobe: 1, adobe2: 1, tent: 1, dome: 1, tower2: 1, cafe: 1, umbrella2: 1, shop: 1, tower: 1, mill: 1, umbrella: 1, chest: 1, rocket: 1, mushroom: 1 };   // фасад — к зрителю
  var STILL = { house: 1, houseB: 1, houseC: 1, houseD: 1, houseE: 1, houseW: 1, barn: 1, cabin: 1, stilt: 1, hut: 1, adobe: 1, adobe2: 1, tent: 1, dome: 1, tower2: 1, cafe: 1, umbrella2: 1, hay: 1, tower: 1, shop: 1, mill: 1, chest: 1, moon: 1, mesa: 1, rocket: 1, umbrella: 1, crystal: 1, crater: 1 };   // твёрдое не качается
  function yaw3(k, i) {                                        // разворот вида: i — номер места, чтобы соседи стояли по-разному
    var j = hash(i * 3) - 0.5;
    return ZOO[k] ? P3.zooYaw + j * 0.8 : AUTO[k] ? AUTO_RY : k === 'snowman' || k === 'master' ? -1.15 + j * 0.5 : FRONT[k] ? j * 0.5 : hash(i) * 6;
  }
  function k3of(nm) { return nm === 'loc_rock' && !inSpace() ? 'mesa' : P3K[nm]; }   // «валун»: в космосе лунный с кратерами, в пустыне песчаник
  /* ВИДЫ ПО МЕСТУ. Место называет, что стоит в ряду (дом, дерево, мельница), а каким оно будет — решает эта таблица: у каждого
     места свои постройки и деревья. Номер захода по кругу — соседние дома в кадре всегда разные. */
  var ALT = {
    'деревня': { house: ['house', 'houseB', 'houseC'], tree: ['tree', 'tree2', 'tree3'], mill: ['mill', 'barn'] },
    'луг':     { tree: ['tree3', 'tree2', 'tree'], bush: ['tree2', 'bush'] },
    'закат':   { house: ['houseD', 'houseE', 'house'], tree: ['aut', 'aut2', 'aut3'] },
    'город':   { tower: ['tower', 'tower2'], shop: ['shop', 'cafe'], dog: ['dog', 'tree2', 'tree3'] },
    'пляж':    { palm: ['palm', 'stilt', 'palm'], umbrella: ['umbrella', 'umbrella2'] },
    'джунгли': { jtree: ['jtree', 'hut', 'palm'] },
    'зима':    { fir: ['fir', 'cabin', 'fir2', 'houseW'] },
    'пустыня': { mesa: ['mesa', 'cactus'], house: ['adobe', 'tent', 'adobe2'] },
    'космос':  { moon: ['moon', 'crystal', 'moon'], rocket: ['rocket', 'dome'] }
  };
  function vary(k, n) { var a = ALT[thRef && thRef.name], v = a && a[k]; return v ? v[((n % v.length) + v.length) % v.length] : k; }
  /* Порядок ряда в каждом заходе свой (шаг и начало — от номера захода): дом, дерево, забор не идут одной и той же строкой. */
  function slot(i, len) {
    if (len < 4) return ((i % len) + len) % len;
    function raw(j) {
      var c = Math.floor(j / len), st0 = [1, 3, 5, len - 1][Math.floor(hash(c * 2.7) * 4)];
      while (len % st0 === 0 && st0 > 1) st0++;
      return ((j - c * len) * st0 + Math.floor(hash(c * 5.3) * len)) % len;
    }
    var a = raw(i); return a === raw(i - 1) ? (a + 2) % len : a;
  }
  /* Попадает ли в кадр: место за краем не рисуем — это лишние вызовы и треугольники. */
  function seen(x, z, half) { var s = 1 / depthK(z), r = (half || 0) * s + 1; return x * s < (W - CARX) * u + r && x * s > -CARX * u - r; }
  function inSpace() { return !!(thRef && thRef.props && thRef.props.indexOf('loc_rocket') >= 0); }
  function inDesert() { return !!(thRef && thRef.props && thRef.props.indexOf('loc_rock') >= 0 && !inSpace()); }
  var BR = {};
  var BH = { house: 1.12, tree: 1.02, bush: 0.44, hay: 0.7, fence: 0.6, daisy: 0.3, fir: 1.22, cow: 1.3, horse: 1.5, chicken: 0.78, cat: 0.86, can: 1.0, cone3: 0.66, balloon3: 1.0, ball3: 1.0,
            shell: 0.1, starfish: 0.06, palmlet: 0.56, hydrant: 0.44, bench: 0.42, lamp: 0.9, drift: 0.26, snowlump: 0.62,
            bird: 1, birdW: 1, fly: 1, flyW: 1, plane: 1, planeW: 1, sail: 1, flame: 1, paint: 1 };      // у летающих и составных частей масштаб — прямой
  var P3N = { house: 16, tree: 30, bush: 40, hay: 16, fence: 48, daisy: 80, fir: 60, cow: 6, horse: 6, chicken: 8, cat: 6, can: 8, cone3: 12, balloon3: 8, ball3: 6,
              shell: 40, starfish: 30, palmlet: 30, hydrant: 20, bench: 24, lamp: 24, drift: 50, snowlump: 20,
              tower: 14, shop: 14, palm: 14, umbrella: 14, jtree: 14, monkey: 14, moon: 30, mesa: 30, rocket: 14, snowman: 12, bunny: 12, dog: 12, mushroom: 14,
              cactus: 40, dry: 40, crystal: 40, crater: 40 }, n3 = {};      // остальные — по 6
  function propParts() {                     // все модели реквизита списком деталей: сцене — экземплярами, снимкам — поштучно
    var T = TT, i, P = {};
    P.tree = [part(cyl(0.05, 0.08, 0.44, 6), '#8a5a35', [0, 0.22, 0]),
              part(ico(0.3, 0), '#5cb85c', [0, 0.62, 0]), part(ico(0.24, 0), '#6cc66a', [0.22, 0.52, 0.06]),
              part(ico(0.24, 0), '#4ea84e', [-0.21, 0.54, -0.04]), part(ico(0.19, 0), '#79d073', [0.03, 0.84, 0.05])];
    P.bush = [part(ico(0.25, 0), '#5cb85c', [0, 0.2, 0], null, [1.3, 0.9, 1]), part(ico(0.19, 0), '#6cc66a', [0.27, 0.15, 0.05]),
              part(ico(0.18, 0), '#4ea84e', [-0.27, 0.14, -0.03]),
              part(ico(0.035, 0), '#ff5d73', [0.1, 0.34, 0.18]), part(ico(0.035, 0), '#ff5d73', [-0.14, 0.27, 0.17]),
              part(ico(0.035, 0), '#ff5d73', [0.3, 0.22, 0.17])];
    var tri = new T.Shape(); tri.moveTo(-0.62, 0); tri.lineTo(0.62, 0); tri.lineTo(0, 0.5); tri.lineTo(-0.62, 0);
    var roof = new T.ExtrudeGeometry(tri, { depth: 1, bevelEnabled: false }); roof.translate(0, 0, -0.5); roof.rotateY(Math.PI / 2);
    P.house = [part(box(1, 0.6, 0.9), '#fff1d6', [0, 0.3, 0]), part(roof, '#e8553f', [0, 0.6, 0], null, [1, 1, 1.18]),
               part(box(0.12, 0.24, 0.12), '#b5523f', [0.3, 0.92, -0.12]),
               part(box(0.2, 0.34, 0.03), '#8a5a35', [0.2, 0.17, 0.455]), part(box(0.26, 0.22, 0.02), '#ffffff', [-0.2, 0.36, 0.452]),
               part(box(0.2, 0.16, 0.03), '#8fd3ff', [-0.2, 0.36, 0.46]), part(box(1.04, 0.05, 0.94), '#d9c7a6', [0, 0.025, 0])];
    buildHomes(P, roof);
    P.hay = [part(cyl(0.48, 0.52, 0.42, 10), '#e9c46a', [0, 0.21, 0]), part(ico(0.49, 1), '#f2d27a', [0, 0.42, 0], null, [1, 0.58, 1]),
             part(cyl(0.53, 0.53, 0.06, 10), '#c99a3a', [0, 0.3, 0])];
    P.fence = [part(box(1.0, 0.07, 0.04), '#b9ae9c', [0, 0.16, -0.04]), part(box(1.0, 0.07, 0.04), '#b9ae9c', [0, 0.38, -0.04])];   // светлый, серый: рыжий сливался со звёздами
    for (i = 0; i < 4; i++) P.fence.push(part(box(0.1, 0.5, 0.05), '#e6dfd1', [-0.375 + i * 0.25, 0.25, 0]),
                                         part(cone(0.072, 0.1, 4), '#e6dfd1', [-0.375 + i * 0.25, 0.55, 0], [0, Math.PI / 4, 0]));
    P.daisy = [part(cone(0.13, 0.16, 5), '#4ea84e', [0, 0.08, 0])];
    for (i = 0; i < 5; i++) {
      var dx = (i - 2) * 0.09 + hash(i) * 0.03, dh = 0.17 + hash(i + 7) * 0.1, dz = hash(i + 2) * 0.08 - 0.04;
      P.daisy.push(part(box(0.016, dh, 0.016), '#3f8f3f', [dx, dh / 2, dz]),
                   part(cyl(0.06, 0.06, 0.016, 8), i % 3 === 1 ? '#ffd84d' : '#ffffff', [dx, dh, dz], [1.1, 0, 0]),
                   part(cyl(0.024, 0.024, 0.02, 6), '#ffb703', [dx, dh + 0.006, dz + 0.008], [1.1, 0, 0]));
    }
    P.fir = [part(cyl(0.06, 0.08, 0.3, 5), '#7a4f35', [0, 0.15, 0]),
             part(cone(0.44, 0.5, 7), '#2f6b4a', [0, 0.47, 0]), part(cone(0.34, 0.42, 7), '#357a52', [0, 0.74, 0]),
             part(cone(0.24, 0.36, 7), '#3b8659', [0, 0.98, 0]), part(cone(0.13, 0.17, 7), '#ffffff', [0, 1.13, 0]),
             part(cone(0.2, 0.08, 7), '#f4f8ff', [0, 0.84, 0]), part(cone(0.3, 0.08, 7), '#f4f8ff', [0, 0.6, 0])];
    /* ближний план тем без цветов: пляж (ракушки, морские звёзды, кустики пальм),
       город (гидрант, скамейка, фонарик), зима (сугробы, ёлочки, снежные комья) */
    P.shell = [part(ico(0.13, 1), '#ffe1cf', [0, 0.03, 0], null, [1, 0.42, 0.85]), part(cone(0.05, 0.05, 5), '#f1b39a', [0, 0.02, -0.12], [-1.4, 0, 0]),
               part(ico(0.08, 1), '#ffc2b8', [0.2, 0.02, 0.06], [0, 0.6, 0], [1, 0.45, 0.85])];
    for (i = 0; i < 5; i++) P.shell.push(part(box(0.012, 0.012, 0.2), '#e9a88c', [(i - 2) * 0.045, 0.055 - Math.abs(i - 2) * 0.008, 0], [0, (i - 2) * 0.28, 0]));
    var sf = new T.Shape();
    for (i = 0; i < 10; i++) {
      var sa = Math.PI / 2 + i * Math.PI / 5, sr = i % 2 ? 0.06 : 0.17;
      if (i) sf.lineTo(Math.cos(sa) * sr, Math.sin(sa) * sr); else sf.moveTo(Math.cos(sa) * sr, Math.sin(sa) * sr);
    }
    var sfg = new T.ExtrudeGeometry(sf, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1 });
    sfg.rotateX(-Math.PI / 2);
    P.starfish = [part(sfg, '#ff8a5c', [0, 0.02, 0]), part(ico(0.03, 0), '#ffb38a', [0, 0.07, 0])];
    P.palmlet = [part(cyl(0.035, 0.05, 0.22, 6), '#a0703f', [0, 0.11, 0], [0, 0, 0.12]), part(ico(0.045, 0), '#7a4f2a', [0.035, 0.22, 0.03])];
    for (i = 0; i < 7; i++) {
      var la = i / 7 * TAU, lt = 0.75 + hash(i + 11) * 0.35;
      P.palmlet.push(part(cone(0.07, 0.36, 4), i % 2 ? '#3fae5a' : '#55c46a', [Math.cos(la) * 0.15, 0.27, Math.sin(la) * 0.15],
                          [Math.sin(la) * lt, 0, -Math.cos(la) * lt], [1, 1, 0.3]));
    }
    P.hydrant = [part(cyl(0.12, 0.13, 0.05, 8), '#b8202c', [0, 0.025, 0]), part(cyl(0.09, 0.1, 0.3, 8), '#e63946', [0, 0.2, 0]),
                 part(ico(0.095, 1), '#e63946', [0, 0.35, 0], null, [1, 0.7, 1]), part(cyl(0.03, 0.03, 0.06, 6), '#f4c542', [0, 0.42, 0]),
                 part(cyl(0.04, 0.04, 0.28, 6), '#c42a36', [0, 0.25, 0], [0, 0, Math.PI / 2]), part(cyl(0.11, 0.11, 0.035, 8), '#f4c542', [0, 0.31, 0])];
    P.bench = [part(box(0.8, 0.04, 0.24), '#c9853f', [0, 0.22, 0]), part(box(0.8, 0.12, 0.03), '#b87638', [0, 0.36, -0.12], [-0.2, 0, 0]),
               part(box(0.04, 0.22, 0.2), '#4a4f5a', [-0.32, 0.11, 0]), part(box(0.04, 0.22, 0.2), '#4a4f5a', [0.32, 0.11, 0]),
               part(box(0.03, 0.2, 0.03), '#4a4f5a', [-0.32, 0.3, -0.12]), part(box(0.03, 0.2, 0.03), '#4a4f5a', [0.32, 0.3, -0.12])];
    P.lamp = [part(cyl(0.035, 0.05, 0.07, 6), '#3b414c', [0, 0.035, 0]), part(cyl(0.013, 0.017, 0.74, 6), '#4a5260', [0, 0.42, 0]),
              part(cyl(0.05, 0.022, 0.05, 6), '#3b414c', [0, 0.785, 0]), part(cyl(0.062, 0.045, 0.085, 6), '#fff2b0', [0, 0.845, 0]), part(cone(0.078, 0.04, 6), '#3b414c', [0, 0.905, 0])];
    P.drift = [part(ico(0.3, 1), '#f4f9ff', [0, 0, 0], null, [1.7, 0.85, 1]), part(ico(0.2, 1), '#e6f0fa', [0.38, 0, 0.05], null, [1.4, 0.8, 1]),
               part(ico(0.16, 1), '#ffffff', [-0.36, 0, -0.02], null, [1.3, 0.75, 1])];
    P.snowlump = [part(ico(0.22, 1), '#f4f9ff', [0, 0.18, 0], null, [1, 0.85, 1]), part(ico(0.15, 1), '#ffffff', [0.02, 0.45, 0]),
                  part(cone(0.03, 0.12, 5), '#ff8c2a', [0.04, 0.46, 0.17], [Math.PI / 2, 0, 0]),
                  part(ico(0.018, 0), '#2b2140', [-0.03, 0.5, 0.13]), part(ico(0.018, 0), '#2b2140', [0.08, 0.5, 0.12])];
    /* ── звери: собраны из тех же гранёных форм, что деревья и дома, и с такими же большими глазами, как у героев.
       Картинки зверей в 3D-мире были другой техникой (глянец, дыры в вырезке) — решение 28.12.2026. Нос в +x. ── */
    function eye(x, y, z, r, zs) {                                  // zs: +1 — глаз на ближнем к зрителю боку
      return [part(ico(r, 1), '#ffffff', [x, y, z]), part(ico(r * 0.58, 1), '#3a8ee6', [x + r * 0.55, y - r * 0.04, z + zs * r * 0.18]),
              part(ico(r * 0.34, 1), '#1d1836', [x + r * 0.9, y - r * 0.06, z + zs * r * 0.26]),
              part(ico(r * 0.16, 0), '#ffffff', [x + r * 1.1, y + r * 0.2, z + zs * r * 0.42])];
    }
    /* Пропорции игрушки: голова почти с туловище, ноги-тумбы, глаза в треть головы. */
    function quad(o) {
      var Q = [], L = o.len, by = o.legH + o.bodyH * 0.5, R = o.headR, hx = L * 0.5 + R * 0.35 + o.neck * 0.55, hY = by + o.bodyH * 0.22 + o.neck, i;
      Q.push(part(ico(0.5, 1), o.body, [0, by, 0], null, [L, o.bodyH, o.wide], o.spots));
      for (i = 0; i < 4; i++) {
        var lx = (i < 2 ? -1 : 1) * L * 0.28, lz = (i % 2 ? 1 : -1) * o.wide * 0.24;
        Q.push(part(cyl(o.leg, o.leg * 0.9, o.legH + 0.12, 7), o.legs || o.body, [lx, (o.legH + 0.12) / 2, lz]));
        Q.push(part(cyl(o.leg * 1.1, o.leg * 1.1, o.legH * 0.3, 7), o.hoof, [lx, o.legH * 0.15, lz]));
      }
      if (o.neck > 0.1) Q.push(part(cyl(R * 0.62, R * 0.8, o.neck + 0.3, 7), o.body, [hx - R * 0.35 - o.neck * 0.3, hY - o.neck * 0.6, 0], [0, 0, -0.55]));
      Q.push(part(ico(R, 1), o.head || o.body, [hx, hY, 0], null, [1, 0.95, 1], o.face));
      Q.push(part(ico(R * 0.7, 1), o.muzzle, [hx + R * (0.6 + o.snout), hY - R * 0.36, 0], null, [0.9 + o.snout, 0.7, 1.08]));
      Q.push(part(ico(R * 0.1, 0), o.nose, [hx + R * (1.22 + o.snout * 1.7), hY - R * 0.24, -R * 0.2]),
             part(ico(R * 0.1, 0), o.nose, [hx + R * (1.22 + o.snout * 1.7), hY - R * 0.24, R * 0.2]));
      Q = Q.concat(eye(hx + R * 0.66, hY + R * 0.26, -R * 0.44, R * 0.36, -1), eye(hx + R * 0.66, hY + R * 0.26, R * 0.44, R * 0.36, 1));
      for (i = -1; i <= 1; i += 2) {                                 // уши и рога
        if (o.ear === 'up') Q.push(part(cone(R * 0.36, R * 0.7, 4), o.head || o.body, [hx - R * 0.15, hY + R * 0.98, i * R * 0.52]),
                                   part(cone(R * 0.2, R * 0.42, 4), o.inner, [hx - R * 0.06, hY + R * 0.92, i * R * 0.52]));
        else if (o.ear === 'flop') Q.push(part(ico(R * 0.4, 1), o.inner, [hx - R * 0.12, hY + R * 0.22, i * R * 1.0], [i * -0.28, 0, 0.12], [0.75, 1.75, 0.5]));
        else Q.push(part(ico(R * 0.42, 0), o.inner, [hx - R * 0.3, hY + R * 0.34, i * R * 1.08], [i * 0.5, 0, 0], [0.45, 0.7, 1.3]));
        if (o.horn) Q.push(part(cone(R * 0.2, R * 0.66, 6), o.horn, [hx - R * 0.22, hY + R * 1.0, i * R * 0.56], [i * 0.5, 0, 0.15]));
      }
      if (o.mane) {
        for (i = 0; i < 5; i++) Q.push(part(ico(R * 0.36, 0), o.mane, [hx - R * 0.62 - i * o.neck * 0.22, hY + R * 0.7 - i * o.neck * 0.26, 0], null, [1, 1, 0.7]));
        Q.push(part(ico(R * 0.36, 0), o.mane, [hx + R * 0.1, hY + R * 0.98, 0]));
      }
      if (o.tuft) Q.push(part(ico(R * 0.4, 0), o.tuft, [hx - R * 0.05, hY + R * 0.95, 0], null, [1.1, 0.6, 1]));
      if (o.dog) Q.push(part(ico(R * 0.24, 1), '#2b2140', [hx + R * (1.28 + o.snout * 1.7), hY - R * 0.16, 0], null, [0.8, 0.8, 1.15]),       // один чёрный нос, язык, ошейник
                        part(box(R * 0.5, R * 0.1, R * 0.36), '#ff6f86', [hx + R * 1.1, hY - R * 0.88, 0], [0, 0, -0.35]),
                        part(cyl(R * 0.8, R * 0.86, 0.075, 10), '#ff3f4a', [hx - R * 0.42, hY - R * 0.82, 0], [0, 0, -0.45]), part(ico(R * 0.17, 1), '#ffd23d', [hx + R * 0.36, hY - R * 1.2, 0]));
      if (o.udder) Q.push(part(ico(0.12, 1), o.muzzle, [-L * 0.14, o.legH + 0.02, 0], null, [1.2, 0.8, 1]));
      if (o.tail === 'rope') Q.push(part(cyl(0.025, 0.025, 0.44, 5), o.body, [-L * 0.5 - 0.04, by - 0.02, 0], [0, 0, -0.3]),
                                    part(ico(0.08, 0), o.tuft || o.hoof, [-L * 0.5 - 0.1, by - 0.26, 0], null, [0.8, 1.4, 0.8]));
      else if (o.tail === 'hair') Q.push(part(ico(0.15, 1), o.mane, [-L * 0.5 - 0.06, by - 0.1, 0], [0, 0, -0.35], [0.7, 2.2, 0.7]));
      else if (o.tail === 'up') Q.push(part(cyl(0.045, 0.055, 0.5, 6), o.body, [-L * 0.5 + 0.02, by + 0.26, 0], [0, 0, 0.35]),
                                      part(ico(0.065, 0), o.tip || o.body, [-L * 0.5 - 0.07, by + 0.52, 0]));
      return Q;
    }
    P.cow = quad({ len: 1.05, bodyH: 0.74, wide: 0.72, legH: 0.24, leg: 0.105, neck: 0.04, headR: 0.36, snout: 0.1, body: '#ffffff', hoof: '#6b4634',
                   muzzle: '#ffb3c4', nose: '#d9778d', inner: '#ffb3c4', horn: '#f6a93b', tuft: '#8a5236', udder: 1, tail: 'rope',
                   spots: function (x, y, z) { return Math.sin(x * 5.2 + 0.8) + Math.sin(y * 6.1 + 2.1) + Math.sin(z * 4.3 + 0.4) > 1.0 ? '#8a5236' : '#ffffff'; } });
    P.horse = quad({ len: 1.1, bodyH: 0.66, wide: 0.62, legH: 0.42, leg: 0.09, neck: 0.3, headR: 0.3, snout: 0.3, body: '#c97b3f', hoof: '#4a3226',
                     muzzle: '#e8b98a', nose: '#6b432c', inner: '#9a5d34', ear: 'up', mane: '#5a3524', tail: 'hair' });
    P.cat = quad({ len: 0.72, bodyH: 0.5, wide: 0.48, legH: 0.16, leg: 0.075, neck: 0.03, headR: 0.3, snout: -0.22, body: '#ff9f3d', hoof: '#ffffff',
                   muzzle: '#fff6ea', nose: '#f47a94', inner: '#ffb3c4', ear: 'up', tail: 'up', tip: '#ffffff',
                   spots: function (x, y, z) { return Math.sin(x * 10 + 1) > 0.5 && y > 0.4 ? '#e07a22' : '#ff9f3d'; } });
    P.chicken = [part(ico(0.3, 1), '#ffffff', [0, 0.36, 0], null, [1.05, 0.95, 0.85]),
                 part(ico(0.22, 1), '#ffffff', [0.2, 0.64, 0]),
                 part(cone(0.16, 0.34, 5), '#f4f1ea', [-0.3, 0.5, 0], [0, 0, 0.9], [1, 1, 0.5]),                  // хвост
                 part(ico(0.16, 0), '#ece6da', [-0.02, 0.38, 0.22], null, [1.2, 0.8, 0.35]), part(ico(0.16, 0), '#ece6da', [-0.02, 0.38, -0.22], null, [1.2, 0.8, 0.35]),
                 part(cone(0.06, 0.15, 4), '#f5a623', [0.44, 0.62, 0], [0, 0, -Math.PI / 2]),                      // клюв
                 part(ico(0.055, 0), '#e63946', [0.39, 0.5, 0], null, [0.7, 1.3, 0.7]),                             // серёжка
                 part(ico(0.065, 0), '#e63946', [0.12, 0.87, 0]), part(ico(0.075, 0), '#e63946', [0.22, 0.89, 0]), part(ico(0.06, 0), '#e63946', [0.31, 0.84, 0]),
                 part(cyl(0.025, 0.025, 0.16, 5), '#f5a623', [0.04, 0.08, 0.09]), part(cyl(0.025, 0.025, 0.16, 5), '#f5a623', [0.04, 0.08, -0.09]),
                 part(box(0.14, 0.025, 0.1), '#f5a623', [0.08, 0.012, 0.09]), part(box(0.14, 0.025, 0.1), '#f5a623', [0.08, 0.012, -0.09])]
                .concat(eye(0.33, 0.7, 0.12, 0.085, 1), eye(0.33, 0.7, -0.12, 0.085, -1));
    /* ── предметы дороги: те же гранёные формы вместо глянцевых картинок (арт-директор 28.12, AD-05). Лицо — в +x. ── */
    P.can = [part(box(0.3, 0.7, 0.62), '#ff4a55', [0, 0.37, 0]), part(box(0.26, 0.1, 0.5), '#ff5d66', [0, 0.76, 0]),
             part(box(0.32, 0.05, 0.64), '#b81f2c', [0, 0.04, 0]),
             part(box(0.07, 0.16, 0.06), '#b81f2c', [0, 0.87, -0.2]), part(box(0.07, 0.16, 0.06), '#b81f2c', [0, 0.87, 0.04]),
             part(box(0.08, 0.06, 0.32), '#b81f2c', [0, 0.96, -0.08]),                                       // ручка
             part(cyl(0.06, 0.07, 0.14, 8), '#ffc83d', [0, 0.86, 0.22]),                                    // горлышко
             part(new TT.TorusGeometry(0.1, 0.026, 5, 10, Math.PI), '#6b0d19', [0.155, 0.3, 0], [Math.PI, Math.PI / 2, 0]),   // улыбка
             part(ico(0.045, 0), '#ff9aa8', [0.15, 0.36, -0.22]), part(ico(0.045, 0), '#ff9aa8', [0.15, 0.36, 0.22])]
            .concat(eye(0.15, 0.52, -0.13, 0.115, -1), eye(0.15, 0.52, 0.13, 0.115, 1));
    P.cone3 = [part(box(0.5, 0.05, 0.5), '#e25f10', [0, 0.025, 0]), part(cone(0.2, 0.6, 10), '#ff7a1a', [0, 0.35, 0]),
               part(cyl(0.105, 0.145, 0.12, 10), '#ffffff', [0, 0.27, 0]), part(cyl(0.05, 0.085, 0.1, 10), '#ffffff', [0, 0.47, 0])];
    P.balloon3 = [part(ico(0.34, 1), '#ff4d6d', [0, 0.62, 0], null, [1, 1.14, 1]), part(cone(0.05, 0.07, 6), '#e03a59', [0, 0.22, 0]),
                  part(box(0.012, 0.22, 0.012), '#ffffff', [0, 0.1, 0]), part(ico(0.07, 0), '#ffd0d9', [0.12, 0.76, 0.24])];
    var BALL = ['#ff4d4d', '#ffd83d', '#3d9bff', '#4ecb5f', '#ffffff', '#ff8a3d'];
    P.ball3 = [part(ico(0.5, 1), '#ffffff', [0, 0, 0], null, null, function (x, y, z) {
      return Math.abs(y) > 0.43 ? '#ffffff' : BALL[Math.floor((Math.atan2(z, x) + Math.PI) / TAU * 6) % 6]; })];
    buildMore(P, eye, quad);
    return P;
  }
  function buildProps3() {
    var P = psP || propParts();
    M.p3 = {};
    for (var k in P) {
      var geo = merge(P[k]); geo.computeBoundingBox();
      if (!BH[k]) BH[k] = geo.boundingBox.max.y;
      BR[k] = Math.max(geo.boundingBox.max.x, -geo.boundingBox.min.x);
      if (!P3N[k]) P3N[k] = 6;
      M.p3[k] = inst(P3N[k], geo, mats.toy, true);
    }
  }
  /* Снимок реквизита для шкал и карточек: та же канистра и та же звезда, что на дороге. Рисует временный рендерер героя
     (32c-hero3d.js), общий 3D-контекст не занят. Снимок один на вид, дальше это обычная картинка. */
  var hpi = Math.PI / 2, PS = {}, PSQ = ['star', 'can', 'sun', 'bird', 'bird_b', 'chest', 'canSad', 'house', 'bush', 'master'], psP = null;
  var POSE = { sun: [-hpi, 0], robot: [-hpi + 0.35, 0], mon_a: [-hpi + 0.3, 0], mon_b: [-hpi + 0.3, 0], mon_c: [-hpi + 0.3, 0], mon_d: [-hpi + 0.3, 0], star: [-0.3, 0], can: [-Math.PI / 2 + 0.4, 0], canSad: [-Math.PI / 2 + 0.4, -0.16], chest: [-0.45, 0],
               house: [0.06, 0], bush: [0, 0], master: [-Math.PI / 2 - 0.35, 0], bucket: [0.3, 0], bird: [Math.PI + 0.45, 0], bird_b: [Math.PI + 0.45, 0] };   // птица — клювом влево, как её картинка (FACE)
  function wings(up) {
    function wing(a) { return psP.birdW.map(function (p) { var g2 = p.g.clone(); g2.applyMatrix4(new TT.Matrix4().makeRotationX(a)); return { g: g2, c: p.c, fn: p.fn }; }); }
    return psP.bird.concat(wing(-up), wing(up - Math.PI));
  }
  function prop(kind, col) {
    var key = kind + (col || '');
    if (PS[key] !== undefined) return PS[key];
    if ((Hero3D.state() !== 2 || !R3D.ready())) return null;                         // модели героя ещё едут: снимать рано, рисуется картинка
    PS[key] = null;
    try {
      if (st !== 2) { TT = R3D.T(); temps(); }
      psP = psP || propParts();
      var P = kind === 'star' ? starParts() : kind === 'canSad' ? psP.can.map(function (p) {      // бензин кончился: та же канистра, улыбка перевёрнута
        if (p.c !== '#6b0d19') return p;
        return part(new TT.TorusGeometry(0.1, 0.026, 5, 10, Math.PI), p.c, [0.155, 0.22, 0], [0, Math.PI / 2, 0]);
      }) : kind === 'bird' ? wings(0.75) : kind === 'bird_b' ? wings(-0.25)
        : kind === 'bucket' ? psP.bucket.concat(psP.paint.map(function (p) { return { g: p.g, c: col, fn: p.fn }; })) : psP[kind];
      var geo = merge(P), mt = toyMat(0.42), obj = new TT.Group();
      obj.add(new TT.Mesh(geo, mt)); obj.rotation.set(0, POSE[kind][0], POSE[kind][1]);
      var z0 = kind === 'house' || kind === 'master' || kind === 'sun' ? 448 : 256; PS[key] = Hero3D.pose(obj, z0, z0);
      geo.dispose(); mt.dispose();
    } catch (e) { PS[key] = null; }
    return PS[key];
  }

  /* Фон 2D-экранов (гараж, выбор режима, знакомство, покраска, ремонт): пустая сцена той же местности, снятая один раз
     временным рендерером. Гранёная машинка больше не стоит среди плоских деревьев-леденцов. Сцена тут же разбирается;
     помним два последних места. Новый размер окна — новый снимок, но только когда размер устоялся. */
  var BD = [], bdKey = '', bdT = 0, bdDead = false, bdMs = 0, BD_X = 11;
  function backdrop() {
    if (kept) { if ((state === 'repair' || state === 'lesson' || state === 'ask') && kept.w === W && kept.h === H) return kept; kept = null; }
    var th = TH(), i, b = null, now = performance.now();
    for (i = 0; i < BD.length; i++) if (BD[i].name === th.name) b = BD[i];
    var k = Math.min(DPR || 1, 1.5), w = Math.round(W * k), h = Math.round(H * k), key = th.name + w + 'x' + h + '@' + Math.round(GY);
    if (b && b.key === key) return b;
    if (key !== bdKey) { bdKey = key; bdT = now; }
    if (!bdDead && st === 0 && Hero3D.state() === 2 && R3D.ready() && PS.bird_b !== undefined && now - bdT > (b ? 400 : 0)) {
      var c = shootScene(w, h); bdMs = Math.round(performance.now() - now);
      if (c) { b = { name: th.name, key: key, c: c, t0: b ? 0 : now }; BD = BD.filter(function (x) { return x.name !== th.name; }).slice(-1); BD.push(b); }
    }
    return b;
  }
  /* Мастерская стоит там, где сломались: снимок того же места без машинки, предметов дороги и домов за мастерской. */
  var kept = null, keeping = false;
  function keep() {
    kept = null;
    if (st !== 2 || !R || !HERE[state]) return;
    var o0 = objs, r0 = robot.on, c = document.createElement('canvas'), d = R.domElement;
    objs = []; robot.on = false; keeping = true; camYs = 0;
    render();
    objs = o0; robot.on = r0; keeping = false;
    if (st !== 2) return;
    car3.g.visible = true; c.width = d.width; c.height = d.height; c.getContext('2d').drawImage(d, 0, 0);
    kept = { c: c, t0: 0, w: W, h: H };
  }
  function shootScene(w, h) {
    var o0 = objs, n0 = night, c = null;
    try {
      objs = []; night = 0; noFace = true; TT = R3D.T(); u = 1 / (100 * S);
      build(); st = 2;
      bbN = glN = miN = nB = 0; pitN = rails.length = 0; decor = {}; for (var k in P3N) n3[k] = 0;
      updTheme();
      var D0 = H / (200 * S * Math.tan(P3.fov * Math.PI / 360));
      cam.fov = P3.fov; cam.aspect = W / H; cam.position.set(0, D0 * Math.sin(P3.pitch), D0 * Math.cos(P3.pitch)); cam.rotation.set(-P3.pitch, 0, 0);
      cam.setViewOffset(W, H, W / 2 - CARX, H / 2 - GY, W, H); cam.updateProjectionMatrix();
      updGround(BD_X); updFar(BD_X); updProps(BD_X, 0); updObjs(); updPts(0);
      car3.g.visible = M.beam.visible = false; sun.castShadow = false;
      sun.position.set(3.4, 9, 5.2); mats.toy.emissive.setScalar(0.42);
      done(M.blob, nB); p3done();
      c = Hero3D.frame(scene, cam, w, h);
    } catch (e) { bdDead = true; }
    objs = o0; night = n0; decor = {}; noFace = false;
    if (st === 2) release(); else { scene = null; st = 0; }
    return c;
  }
  function warm() {                                               // в гараже — по одному снимку за кадр, чтобы первый кадр поездки не ждал
    if ((Hero3D.state() !== 2 || !R3D.ready())) return;
    for (var i = 0; i < PSQ.length; i++) if (PS[PSQ[i]] === undefined) { prop(PSQ[i]); return; }
    psP = null;
  }

  /* ── помощники форм: боковой силуэт с фаской, сужающийся ящик, точки по шару, поворот «вдоль направления» ── */
  function prof(pts, depth, bev) {
    var s = new TT.Shape(), b = bev == null ? 0.04 : bev, i;
    s.moveTo(pts[0][0], pts[0][1]); for (i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
    var e = new TT.ExtrudeGeometry(s, { depth: depth - 2 * b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1 });
    e.translate(0, 0, -(depth - 2 * b) / 2); return e;
  }
  function around(n, fn) {
    for (var i = 0; i < n; i++) { var y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996; fn(Math.cos(a) * r, y, Math.sin(a) * r, i); }
  }
  function along(x, y, z) {
    var e = new TT.Euler().setFromQuaternion(new TT.Quaternion().setFromUnitVectors(new TT.Vector3(0, 1, 0), new TT.Vector3(x, y, z).normalize()));
    return [e.x, e.y, e.z];
  }
  function lathe(pts, n) {
    var v = []; for (var i = 0; i < pts.length; i++) v.push(new TT.Vector2(pts[i][0], pts[i][1]));
    return new TT.LatheGeometry(v, n || 10);
  }
  function starShape(R1, r1) {
    var s = new TT.Shape();
    for (var i = 0; i < 10; i++) { var a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? r1 : R1; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    return s;
  }
  function smile(x, y, r, col) { return part(new TT.TorusGeometry(r, r * 0.22, 5, 12, Math.PI), col || '#6b0d19', [x, y, 0], [Math.PI, Math.PI / 2, 0], [1.4, 0.8, 1]); }

  /* ── остальные предметы мира (28.12.2026, AD-05): звери, транспорт, реквизит тем.
     Лицо и нос — в +x, у домов фасад — в +z; низ на y = 0 (у летающих — середина в нуле). ── */
  function buildMore(P, eye, quad) {
    var T = TT, i, k, GL = '#8fdcff', DK = '#353a4a', hp = Math.PI / 2;
    /* колёса: шина, светлый диск, ступица; zs — вылет вбок */
    function wheels(Q, xs, r, zc, w, hub) {
      for (var a = 0; a < xs.length; a++) for (var s = -1; s <= 1; s += 2)
        Q.push(part(cyl(r, r, w, 12), DK, [xs[a], r, s * zc], [hp, 0, 0]), part(cyl(r * 0.6, r * 0.6, w + 0.03, 10), hub || '#eef3fa', [xs[a], r, s * zc], [hp, 0, 0]),
               part(cyl(r * 0.22, r * 0.22, w + 0.06, 6), '#9aa6ba', [xs[a], r, s * zc], [hp, 0, 0]));
    }
    function lights(Q, x, y, z, r) { for (var s = -1; s <= 1; s += 2) Q.push(part(ico(r, 1), '#fff3b0', [x, y, s * z], null, [0.6, 1, 1])); }
    function eyes(x, y, z, r) { return eye(x, y, -z, r, -1).concat(eye(x, y, z, r, 1)); }

    /* глаза машин: плоские, лежат на лобовом стекле (шары торчали из него, как у рака); tl — наклон стекла */
    function wsEyes(x, y, z, r, tl) {
      var R = []; for (var s = -1; s <= 1; s += 2) R.push(part(ico(r, 2), '#ffffff', [x, y, s * z], [0, 0, tl || 0], [0.42, 1.12, 1]),
        part(ico(r * 0.6, 2), '#3a8ee6', [x + r * 0.32, y - r * 0.08, s * z + r * 0.12], [0, 0, tl || 0], [0.3, 1.05, 1]),
        part(ico(r * 0.38, 1), '#1d1836', [x + r * 0.44, y - r * 0.1, s * z + r * 0.15], [0, 0, tl || 0], [0.3, 1.05, 1]),
        part(ico(r * 0.15, 0), '#ffffff', [x + r * 0.5, y + r * 0.16, s * z + r * 0.02], null, [0.5, 1, 1]));
      return R;
    }

    /* ═ звери ═ */
    P.sheep = [part(ico(0.4, 1), '#fff6e6', [0, 0.6, 0], null, [1.08, 0.82, 0.84])];
    around(34, function (x, y, z, n) { P.sheep.push(part(ico(0.15, 1), n % 3 ? '#fffaf0' : '#f4e8d2', [x * 0.41, 0.6 + y * 0.3, z * 0.32])); });
    for (i = 0; i < 4; i++) P.sheep.push(part(cyl(0.075, 0.07, 0.32, 7), '#f2bd92', [(i < 2 ? -1 : 1) * 0.24, 0.17, (i % 2 ? 1 : -1) * 0.17]),
                                         part(cyl(0.085, 0.085, 0.09, 7), '#7a5548', [(i < 2 ? -1 : 1) * 0.24, 0.045, (i % 2 ? 1 : -1) * 0.17]));
    P.sheep.push(part(ico(0.27, 1), '#ffd0a6', [0.56, 0.88, 0], null, [0.95, 1, 0.92]), part(ico(0.17, 1), '#ffe0c2', [0.74, 0.78, 0], null, [0.8, 0.7, 1.05]),
                 part(ico(0.045, 0), '#e8798c', [0.88, 0.83, 0], null, [0.7, 0.7, 1.3]), smile(0.865, 0.77, 0.05, '#8a3a44'));
    [[0.5, 1.13, 0], [0.58, 1.1, 0.14], [0.58, 1.1, -0.14], [0.42, 1.06, 0.17], [0.42, 1.06, -0.17], [0.66, 1.12, 0], [0.36, 1.0, 0]].forEach(function (p) { P.sheep.push(part(ico(0.13, 1), '#fffaf0', p)); });
    for (k = -1; k <= 1; k += 2) P.sheep.push(part(ico(0.15, 1), '#ffb79a', [0.5, 0.88, k * 0.33], [k * 0.5, 0, 0], [0.5, 0.6, 1.2]));
    P.sheep = P.sheep.concat(eyes(0.73, 0.94, 0.125, 0.1));

    P.hedgehog = [part(ico(0.36, 1), '#8a5d3e', [-0.06, 0.38, 0], null, [1.12, 0.92, 0.9]), part(ico(0.3, 1), '#ffdcb0', [0.12, 0.26, 0], null, [1.15, 0.7, 0.9])];
    around(150, function (x, y, z, n) {
      if (y < -0.3 || x > 0.5 || (x > 0.2 && y < 0.35)) return;
      P.hedgehog.push(part(cone(0.055, 0.27, 4), n % 3 === 0 ? '#c08a58' : n % 3 === 1 ? '#7a4e33' : '#5f3b28', [-0.06 + x * 0.46, 0.38 + y * 0.4, z * 0.4], along(x - 0.45, y + 0.12, z)));
    });
    P.hedgehog.push(part(ico(0.25, 1), '#ffdcb0', [0.34, 0.38, 0], null, [1, 0.95, 1]), part(cone(0.15, 0.34, 7), '#ffdcb0', [0.6, 0.33, 0], [0, 0, -hp - 0.05]),
                    part(ico(0.075, 1), '#2b2140', [0.77, 0.34, 0]), smile(0.6, 0.24, 0.05, '#8a3a44'));
    for (k = -1; k <= 1; k += 2) P.hedgehog.push(part(ico(0.09, 1), '#e8ab78', [0.27, 0.6, k * 0.19], null, [0.6, 1, 1]), part(ico(0.075, 0), '#ff9c8a', [0.48, 0.29, k * 0.17]),
      part(ico(0.1, 1), '#e8ab78', [0.26, 0.06, k * 0.17], null, [1.3, 0.6, 1]), part(ico(0.1, 1), '#e8ab78', [-0.24, 0.06, k * 0.17], null, [1.3, 0.6, 1]));
    P.hedgehog = P.hedgehog.concat(eyes(0.5, 0.48, 0.115, 0.1));

    P.dog = quad({ len: 0.86, bodyH: 0.52, wide: 0.5, legH: 0.24, leg: 0.085, neck: 0.1, headR: 0.32, snout: 0.12, body: '#b9703a', hoof: '#fff1dd', muzzle: '#fff1dd',
                   nose: '#b9703a', inner: '#7a4426', ear: 'flop', tail: 'up', tip: '#fff1dd', dog: 1,
                   spots: function (x, y, z) { return y < 0.38 ? '#ffe3c4' : '#b9703a'; } });

    var FU = '#d9a878';
    P.bunny = [part(ico(0.3, 1), FU, [-0.02, 0.32, 0], null, [0.95, 1.05, 0.92]), part(ico(0.22, 1), '#ffffff', [0.11, 0.3, 0], null, [0.9, 1.05, 0.9]),
               part(ico(0.27, 1), FU, [0.1, 0.78, 0]), part(ico(0.15, 1), '#ffffff', [0.29, 0.69, 0], null, [0.8, 0.75, 1.15]),
               part(ico(0.045, 0), '#ff6f91', [0.42, 0.74, 0], null, [0.7, 0.8, 1.2]), part(box(0.03, 0.08, 0.08), '#ffffff', [0.4, 0.61, 0]), part(ico(0.12, 1), '#ffffff', [-0.32, 0.22, 0])];
    for (k = -1; k <= 1; k += 2) P.bunny.push(part(ico(0.1, 1), FU, [0, 1.24, k * 0.15], [k * 0.18, 0, 0.1], [0.75, 3.4, 1]), part(ico(0.065, 1), '#ff9fb8', [0.05, 1.24, k * 0.155], [k * 0.18, 0, 0.1], [0.6, 3.8, 1]),
      part(ico(0.13, 1), '#ffffff', [0.2, 0.07, k * 0.17], null, [1.6, 0.55, 0.9]), part(ico(0.085, 1), FU, [0.23, 0.42, k * 0.17], [0, 0, -0.7], [0.8, 1.5, 0.8]), part(ico(0.05, 0), '#ff9fb8', [0.3, 0.74, k * 0.2]));
    P.bunny = P.bunny.concat(eyes(0.28, 0.86, 0.125, 0.105));

    var MB = '#a0602f', MF = '#ffd3a3';
    P.monkey = [part(ico(0.28, 1), MB, [-0.02, 0.36, 0], null, [0.9, 1.1, 0.9]), part(ico(0.2, 1), MF, [0.1, 0.34, 0], null, [0.85, 1.05, 0.85]),
                part(ico(0.31, 1), MB, [0.04, 0.9, 0]), part(ico(0.2, 1), MF, [0.24, 0.78, 0], null, [0.75, 0.75, 1.25]),
                part(ico(0.15, 1), MF, [0.21, 0.95, 0.105], null, [0.85, 1.1, 1]), part(ico(0.15, 1), MF, [0.21, 0.95, -0.105], null, [0.85, 1.1, 1]),
                part(ico(0.03, 0), '#7a4426', [0.4, 0.83, 0.035]), part(ico(0.03, 0), '#7a4426', [0.4, 0.83, -0.035]), smile(0.385, 0.76, 0.075),
                part(cone(0.07, 0.16, 5), MB, [0.06, 1.24, 0], [0, 0, -0.4]),
                part(new T.TorusGeometry(0.2, 0.045, 6, 12, Math.PI * 1.5), MB, [-0.42, 0.36, 0], [0, 0, -2.6])];
    for (k = -1; k <= 1; k += 2) P.monkey.push(part(ico(0.16, 1), MB, [0.02, 0.92, k * 0.36], null, [0.5, 1, 1]), part(ico(0.11, 1), '#ffb98e', [0.06, 0.92, k * 0.375], null, [0.5, 1, 1]),
      part(cyl(0.065, 0.06, 0.38, 6), MB, [0.1, 0.36, k * 0.27], [k * -0.15, 0, 0.35]), part(ico(0.075, 1), MF, [0.17, 0.18, k * 0.3]),
      part(ico(0.13, 1), MB, [0.12, 0.13, k * 0.17], null, [1.5, 0.9, 0.9]), part(ico(0.09, 1), MF, [0.31, 0.07, k * 0.18], null, [1.3, 0.75, 1]));
    P.monkey = P.monkey.concat(eyes(0.29, 0.98, 0.115, 0.1));

    /* летающие: тельце и крылья — разные сетки, крылья машут (p3wings). Крыло растёт в +z от нуля. */
    P.bird = [part(ico(0.28, 1), '#ff6fa3', [-0.04, 0, 0], [0, 0, 0.25], [1.25, 0.95, 0.9]), part(ico(0.2, 1), '#ffd0df', [0.06, -0.08, 0], [0, 0, 0.25], [1.05, 0.85, 0.95]),
              part(ico(0.23, 1), '#ff6fa3', [0.29, 0.24, 0]), part(cone(0.085, 0.24, 5), '#ffb21f', [0.58, 0.22, 0], [0, 0, -hp - 0.1]),
              part(cone(0.05, 0.18, 4), '#ff3d7f', [0.2, 0.49, 0], [0, 0, 0.45]), part(cone(0.05, 0.16, 4), '#ff3d7f', [0.3, 0.5, 0], [0, 0, 0.05])];
    for (i = -1; i <= 1; i++) P.bird.push(part(ico(0.1, 1), ['#5cc8ff', '#8f7bff', '#5cc8ff'][i + 1], [-0.5, -0.06, i * 0.1], [0, i * -0.35, 0.2], [2.4, 0.35, 0.8]));
    P.bird = P.bird.concat(eyes(0.42, 0.31, 0.12, 0.1));
    P.birdW = [part(ico(0.2, 1), '#ffd23d', [-0.04, 0, 0.2], [0, 0.2, 0], [1.05, 0.2, 1.3]), part(ico(0.2, 1), '#6fdc7c', [-0.12, 0, 0.42], [0, 0.35, 0], [0.85, 0.16, 1.5]),
               part(ico(0.2, 1), '#4fb4ff', [-0.22, 0, 0.58], [0, 0.55, 0], [0.62, 0.13, 1.4])];
    P.fly = [part(ico(0.09, 1), '#7a4a9e', [0, 0, 0], null, [2.4, 1, 1]), part(ico(0.085, 1), '#9a63c4', [-0.24, -0.02, 0], null, [1.7, 0.85, 0.85]), part(ico(0.15, 1), '#9a63c4', [0.27, 0.05, 0]), smile(0.41, 0.03, 0.04)];
    for (k = -1; k <= 1; k += 2) P.fly.push(part(cyl(0.012, 0.016, 0.26, 5), '#5a3478', [0.36, 0.27, k * 0.09], [k * 0.4, 0, -0.45]), part(ico(0.035, 0), '#ffd23d', [0.42, 0.39, k * 0.14]));
    P.fly = P.fly.concat(eyes(0.35, 0.1, 0.07, 0.068));
    P.flyW = [part(ico(0.3, 1), '#b8420f', [0.13, 0, 0.36], [0, -0.45, 0], [0.92, 0.06, 1.22]), part(ico(0.3, 1), '#ff9a1f', [0.13, 0, 0.35], [0, -0.45, 0], [0.78, 0.1, 1.06]),
              part(ico(0.22, 1), '#b8420f', [-0.2, 0, 0.26], [0, 0.6, 0], [0.95, 0.07, 1.2]), part(ico(0.22, 1), '#ffb52e', [-0.2, 0, 0.25], [0, 0.6, 0], [0.78, 0.13, 1.02]),
              part(ico(0.1, 1), '#ffee7a', [0.18, 0, 0.47], null, [0.9, 0.42, 1.1]), part(ico(0.07, 1), '#ffee7a', [0.05, 0, 0.27], null, [0.9, 0.55, 1.1]), part(ico(0.075, 1), '#ffffff', [-0.23, 0, 0.3], null, [0.9, 0.5, 1])];
    P.plane = [part(ico(0.3, 1), '#ee4a55', [0, 0, 0], null, [2.3, 1, 0.95]), part(ico(0.2, 1), GL, [0.2, 0.2, 0], null, [1.25, 0.95, 1]), part(ico(0.13, 1), '#ffffff', [0.68, 0, 0], null, [0.8, 1, 1]),
               part(prof([[-0.72, 0.05], [-0.42, 0.1], [-0.62, 0.5], [-0.8, 0.5]], 0.08, 0.02), '#ffffff'), part(box(0.2, 0.05, 0.72), '#ffffff', [-0.6, 0.08, 0]),
               part(box(0.36, 0.07, 1.5), '#ffffff', [0.04, -0.08, 0]), part(box(0.37, 0.08, 0.22), '#e8404a', [0.04, -0.08, 0.7]), part(box(0.37, 0.08, 0.22), '#e8404a', [0.04, -0.08, -0.7])];
    for (i = 0; i < 3; i++) P.plane.push(part(cyl(0.055, 0.055, 0.6 - i * 0.045, 8), GL, [-0.1 - i * 0.15, 0.08, 0], [hp, 0, 0]));
    P.plane = P.plane.concat(eyes(0.4, 0.21, 0.1, 0.105)); P.plane.push(smile(0.6, -0.1, 0.07));
    P.planeW = [part(ico(0.06, 1), '#ffd23d', [0, 0, 0]), part(box(0.03, 0.72, 0.1), '#7a4a3a', [0, 0, 0]), part(box(0.03, 0.1, 0.72), '#7a4a3a', [0, 0, 0])];

    /* ═ транспорт: нос в +x, глаза на лобовом стекле, как у героев ═ */
    var Q = P.car_red = [part(prof([[-0.94, 0.2], [0.94, 0.2], [1.0, 0.36], [0.94, 0.6], [0.5, 0.7], [-0.62, 0.74], [-0.96, 0.62]], 0.94, 0.06), '#ff3f4a'),
      part(prof([[-0.66, 0.68], [0.5, 0.66], [0.2, 1.12], [-0.42, 1.12]], 0.78, 0.04), GL), part(prof([[-0.5, 1.07], [0.26, 1.07], [0.18, 1.18], [-0.4, 1.18]], 0.84, 0.03), '#ff3f4a'),
      part(box(0.08, 0.44, 0.82), '#ff3f4a', [-0.14, 0.9, 0]), part(box(0.1, 0.1, 0.9), '#eef3fa', [0.98, 0.26, 0]), part(box(0.1, 0.1, 0.9), '#eef3fa', [-0.95, 0.26, 0]), smile(0.985, 0.5, 0.14)];
    for (k = -1; k <= 1; k += 2) Q.push(part(box(0.07, 0.5, 0.07), '#ff3f4a', [0.36, 0.9, k * 0.37], [0, 0, 0.58]), part(box(0.07, 0.48, 0.07), '#ff3f4a', [-0.55, 0.9, k * 0.37], [0, 0, -0.48]),
      part(box(0.1, 0.03, 0.02), '#ffd6d9', [-0.24, 0.62, k * 0.475]));
    wheels(Q, [-0.56, 0.58], 0.22, 0.42, 0.18); lights(Q, 0.96, 0.5, 0.36, 0.09); P.car_red = Q.concat(wsEyes(0.41, 0.9, 0.18, 0.18, 0.5));

    Q = P.bus = [part(prof([[-1.22, 0.28], [1.2, 0.28], [1.26, 0.5], [1.2, 0.84], [0.8, 0.92], [0.74, 1.46], [0.62, 1.56], [-1.12, 1.56], [-1.22, 1.44]], 1.02, 0.06), '#ffc62e'),
      part(box(1.94, 0.09, 1.05), '#3d4254', [-0.24, 0.78, 0]), part(box(0.05, 0.44, 0.84), GL, [0.79, 1.17, 0], [0, 0, 0.1]), part(box(0.12, 0.12, 1.0), '#3d4254', [1.2, 0.34, 0]),
      part(box(1.5, 0.06, 0.7), '#ffe08a', [-0.26, 1.57, 0]), smile(1.24, 0.64, 0.17)];
    for (i = 0; i < 5; i++) Q.push(part(box(0.27, 0.36, 1.05), GL, [-1.0 + i * 0.36, 1.14, 0]));
    wheels(Q, [-0.72, 0.74], 0.27, 0.46, 0.2); lights(Q, 1.21, 0.68, 0.37, 0.09); P.bus = Q.concat(wsEyes(0.83, 1.18, 0.22, 0.22, 0.08));

    Q = P.ambulance = [part(prof([[-0.94, 0.26], [0.94, 0.26], [1.0, 0.46], [0.94, 0.74], [0.66, 0.82], [0.38, 1.34], [0.26, 1.42], [-0.84, 1.42], [-0.94, 1.32]], 0.98, 0.06), '#ffffff'),
      part(box(1.72, 0.13, 1.01), '#ff3f4a', [-0.1, 0.62, 0]), part(box(0.05, 0.5, 0.8), GL, [0.55, 1.08, 0], [0, 0, 0.5]), part(box(0.3, 0.3, 1.01), GL, [0.16, 1.08, 0]),
      part(box(0.42, 0.14, 1.02), '#ff3f4a', [-0.46, 1.04, 0]), part(box(0.14, 0.42, 1.02), '#ff3f4a', [-0.46, 1.04, 0]), part(box(0.12, 0.11, 0.94), '#c9d4e4', [0.96, 0.31, 0]),
      part(box(0.22, 0.05, 0.56), '#c9d4e4', [0, 1.44, 0]), part(ico(0.11, 1), '#ff3f4a', [0, 1.5, 0.16], null, [1, 0.9, 1.2]), part(ico(0.11, 1), '#2f86ff', [0, 1.5, -0.16], null, [1, 0.9, 1.2]), smile(0.98, 0.6, 0.15)];
    wheels(Q, [-0.55, 0.58], 0.25, 0.44, 0.2); lights(Q, 0.96, 0.6, 0.37, 0.085); P.ambulance = Q.concat(wsEyes(0.57, 1.1, 0.2, 0.2, 0.45));

    Q = P.garbage = [part(prof([[0.28, 0.32], [1.0, 0.32], [1.06, 0.5], [1.02, 0.82], [0.84, 1.3], [0.74, 1.36], [0.28, 1.36]], 0.96, 0.05), '#5ed05f'), part(box(2.1, 0.16, 0.7), '#4a5164', [-0.1, 0.36, 0]),
      part(prof([[-1.24, 0.62], [-1.0, 0.42], [0.2, 0.42], [0.2, 1.42], [0.06, 1.54], [-0.66, 1.54], [-1.24, 1.02]], 1.02, 0.05), '#2fa84f'),
      part(box(0.05, 0.48, 0.8), GL, [0.97, 1.05, 0], [0, 0, 0.36]), part(box(0.3, 0.32, 0.99), GL, [0.58, 1.08, 0]), part(box(0.12, 0.12, 0.96), '#ffd23d', [1.02, 0.38, 0]),
      part(box(0.9, 0.1, 1.05), '#ffd23d', [-0.38, 0.6, 0]), smile(1.045, 0.68, 0.16)];
    for (i = 0; i < 3; i++) Q.push(part(box(0.07, 0.8, 1.06), '#23903f', [-0.72 + i * 0.36, 1.06, 0]));
    wheels(Q, [-0.86, -0.34, 0.66], 0.25, 0.44, 0.2); lights(Q, 1.03, 0.66, 0.34, 0.08); P.garbage = Q.concat(wsEyes(1.0, 1.06, 0.2, 0.2, 0.33));

    Q = P.tow = [part(prof([[-0.12, 0.32], [1.04, 0.32], [1.1, 0.52], [1.02, 0.82], [0.68, 0.9], [0.44, 1.36], [0.34, 1.42], [-0.12, 1.42]], 0.96, 0.05), '#ff8f1f'), part(box(1.0, 0.24, 0.92), '#e87410', [-0.62, 0.5, 0]),
      part(box(1.0, 0.05, 0.96), '#ffd23d', [-0.62, 0.64, 0]), part(box(0.05, 0.5, 0.78), GL, [0.6, 1.14, 0], [0, 0, 0.46]), part(box(0.34, 0.34, 0.99), GL, [0.14, 1.12, 0]),
      part(box(0.14, 1.3, 0.16), '#ffd23d', [-0.68, 1.16, 0], [0, 0, 0.72]), part(box(0.12, 0.62, 0.14), '#e87410', [-0.62, 0.92, 0]), part(cyl(0.02, 0.02, 0.5, 5), '#4a5164', [-1.1, 1.4, 0]),
      part(ico(0.08, 0), '#4a5164', [-1.1, 1.14, 0]), part(new T.TorusGeometry(0.11, 0.035, 6, 10, Math.PI * 1.4), '#4a5164', [-1.1, 1.0, 0], [0, 0, 2.6]),
      part(box(0.12, 0.12, 0.96), '#eef3fa', [1.04, 0.38, 0]), part(ico(0.1, 1), '#ffe14d', [0.1, 1.48, 0]), smile(1.08, 0.68, 0.16)];
    wheels(Q, [-0.7, 0.68], 0.27, 0.44, 0.2); lights(Q, 1.05, 0.68, 0.34, 0.085); P.tow = Q.concat(wsEyes(0.62, 1.15, 0.2, 0.2, 0.42));

    Q = P.tractor = [part(prof([[-0.2, 0.42], [0.92, 0.42], [1.0, 0.66], [0.94, 1.0], [-0.2, 1.08]], 0.6, 0.06), '#43bb4c'), part(box(0.8, 0.5, 0.62), '#2f9a3c', [-0.42, 0.78, 0]),
      part(box(0.66, 0.56, 0.66), GL, [-0.44, 1.32, 0]), part(prof([[-0.92, 1.58], [0.04, 1.58], [-0.04, 1.72], [-0.84, 1.72]], 0.84, 0.03), '#43bb4c'), part(cyl(0.05, 0.05, 0.5, 7), DK, [0.52, 1.24, 0.16]),
      part(cyl(0.075, 0.075, 0.08, 7), DK, [0.52, 1.5, 0.16]), smile(0.99, 0.74, 0.14)];
    for (k = -1; k <= 1; k += 2) { Q.push(part(box(0.07, 0.6, 0.07), '#43bb4c', [-0.76, 1.32, k * 0.32]), part(box(0.07, 0.6, 0.07), '#43bb4c', [-0.12, 1.32, k * 0.32]), part(box(0.8, 0.07, 0.26), '#43bb4c', [-0.48, 1.06, k * 0.46]));
      for (i = 0; i < 12; i++) { var ta = i / 12 * TAU; Q.push(part(box(0.1, 0.1, 0.28), DK, [-0.48 + Math.cos(ta) * 0.48, 0.5 + Math.sin(ta) * 0.48, k * 0.48], [0, 0, ta])); } }
    wheels(Q, [-0.48], 0.49, 0.48, 0.24, '#ffc62e'); wheels(Q, [0.68], 0.27, 0.38, 0.2, '#ffc62e'); lights(Q, 0.97, 0.88, 0.2, 0.075); P.tractor = Q.concat(wsEyes(-0.09, 1.33, 0.17, 0.175, 0));

    Q = P.excavator = [part(prof([[-0.78, 0.44], [0.5, 0.44], [0.54, 0.84], [-0.62, 0.96], [-0.86, 0.86]], 0.86, 0.05), '#ffbe1f'), part(prof([[-0.2, 0.86], [0.5, 0.82], [0.42, 1.52], [-0.2, 1.52]], 0.52, 0.03), GL, [0, 0, 0.16]),
      part(box(0.76, 0.08, 0.6), '#ffbe1f', [0.12, 1.55, 0.16]), part(box(0.08, 0.7, 0.55), '#ffbe1f', [-0.2, 1.18, 0.16]), part(box(0.5, 0.2, 0.7), '#e89a10', [-0.6, 0.98, -0.04]),
      part(box(0.2, 1.26, 0.18), '#ffbe1f', [0.72, 1.2, -0.27], [0, 0, -0.66]), part(box(0.16, 0.98, 0.15), '#e89a10', [1.24, 1.28, -0.27], [0, 0, 0.36]), part(cyl(0.12, 0.12, 0.24, 8), '#4a5164', [1.07, 1.68, -0.27], [hp, 0, 0]),
      part(prof([[1.2, 0.86], [1.56, 0.9], [1.6, 0.56], [1.4, 0.36], [1.12, 0.46]], 0.5, 0.03), '#7d8ba6', [0, 0, -0.27]), part(cyl(0.05, 0.05, 0.6, 6), '#c9d4e4', [0.62, 0.9, -0.27], [0, 0, -0.95]), smile(0.53, 0.72, 0.13)];
    for (i = -1; i <= 1; i++) Q.push(part(cone(0.05, 0.16, 4), '#eef3fa', [1.1, 0.42, -0.27 + i * 0.17], [0, 0, 2.2]));
    for (k = -1; k <= 1; k += 2) { Q.push(part(prof([[-0.78, 0.12], [-0.64, 0], [0.64, 0], [0.78, 0.12], [0.78, 0.3], [0.64, 0.42], [-0.64, 0.42], [-0.78, 0.3]], 0.28, 0.03), DK, [0, 0, k * 0.36]));
      for (i = 0; i < 4; i++) Q.push(part(cyl(0.12, 0.12, 0.31, 9), '#ffbe1f', [-0.52 + i * 0.35, 0.21, k * 0.36], [hp, 0, 0])); }
    P.excavator = Q.concat(wsEyes(0.47, 1.22, 0.145, 0.15, 0.1).map(function (q) { q.g.translate(0, 0, 0.16); return q; }));

    /* поезд: паровозик с лицом и вагончик с мячами */
    Q = P.train = [part(cyl(0.36, 0.36, 1.0, 12), '#ff4a55', [0.36, 0.78, 0], [0, 0, hp]), part(cyl(0.38, 0.38, 0.1, 12), '#ffd23d', [0.12, 0.78, 0], [0, 0, hp]), part(cyl(0.38, 0.38, 0.1, 12), '#ffd23d', [0.56, 0.78, 0], [0, 0, hp]),
      part(cyl(0.37, 0.37, 0.12, 12), '#ffe9c4', [0.88, 0.78, 0], [0, 0, hp]), part(box(0.62, 1.0, 0.86), '#22a8a0', [-0.5, 0.86, 0]), part(box(0.32, 0.34, 0.89), '#d8f4ff', [-0.5, 1.08, 0]), part(prof([[-0.92, 1.36], [-0.08, 1.36], [-0.18, 1.5], [-0.82, 1.5]], 1.02, 0.03), '#ff4a55'),
      part(box(1.75, 0.16, 0.7), '#4a5164', [0.02, 0.4, 0]), part(cyl(0.13, 0.1, 0.34, 9), '#4a5164', [0.6, 1.26, 0]), part(cyl(0.2, 0.13, 0.14, 9), '#ffd23d', [0.6, 1.48, 0]), part(ico(0.12, 1), '#ffd23d', [0.2, 1.16, 0]),
      part(prof([[0.86, 0.1], [1.22, 0.1], [0.92, 0.46], [0.86, 0.46]], 0.8, 0.02), '#ffd23d'), smile(0.95, 0.72, 0.15), part(ico(0.06, 1), '#ff9c8a', [0.93, 0.7, 0.24]), part(ico(0.06, 1), '#ff9c8a', [0.93, 0.7, -0.24])];
    for (i = -2; i <= 2; i++) Q.push(part(box(0.05, 0.46, 0.07), '#ff4a55', [1.07, 0.27, i * 0.16], [0, 0, 0.69]));      // решётка метельника
    wheels(Q, [-0.5, 0.1, 0.6], 0.24, 0.4, 0.12, '#ffd23d'); P.train = Q.concat(eyes(0.93, 0.92, 0.15, 0.14));
    Q = P.wagon = [part(box(1.5, 0.56, 0.84), '#3f97f2', [0, 0.76, 0]), part(box(1.6, 0.1, 0.94), '#ffd23d', [0, 1.05, 0]), part(box(1.75, 0.14, 0.7), '#4a5164', [0, 0.42, 0])];
    ['#ff4d4d', '#ffd83d', '#4ecb5f', '#ff8a3d', '#c77dff'].forEach(function (c, n) { Q.push(part(ico(0.23, 1), c, [-0.52 + n * 0.26, 1.16 + (n % 2) * 0.06, n % 2 ? 0.14 : -0.12])); });
    for (i = 0; i < 4; i++) Q.push(part(box(0.06, 0.5, 0.87), '#2b78cf', [-0.6 + i * 0.4, 0.76, 0]));
    wheels(Q, [-0.46, 0.46], 0.24, 0.4, 0.12, '#ffd23d');

    /* ═ город ═ */
    Q = P.tower = [part(box(1.1, 2.5, 0.9), '#ffb27a', [0.12, 1.25, 0]), part(box(0.7, 1.7, 1.0), '#ff9a66', [-0.36, 0.85, 0.06]), part(box(1.18, 0.1, 0.98), '#fff1d6', [0.12, 2.53, 0]), part(box(0.78, 0.08, 1.08), '#fff1d6', [-0.36, 1.72, 0.06]),
      part(box(0.6, 0.3, 0.5), '#ff9a66', [0.16, 2.7, -0.05]), part(box(0.66, 0.06, 0.56), '#fff1d6', [0.16, 2.87, -0.05]), part(cyl(0.02, 0.02, 0.4, 5), '#6b7488', [0.32, 3.05, -0.05]), part(ico(0.055, 0), '#ff3f4a', [0.32, 3.26, -0.05]),
      part(box(1.5, 0.08, 1.16), '#d5dbe6', [0, 0.04, 0.03]), part(box(0.26, 0.42, 0.04), '#3f7fd6', [0.36, 0.29, 0.46]), part(box(0.44, 0.07, 0.22), '#ff4a55', [0.36, 0.56, 0.54])];
    for (i = 0; i < 6; i++) for (k = 0; k < 2; k++) if (i > 0) Q.push(part(box(0.24, 0.24, 0.03), (i * 3 + k) % 5 === 1 ? '#ffe680' : '#63cdf5', [0.2 + k * 0.32, 0.42 + i * 0.36, 0.455]));
    for (i = 0; i < 4; i++) { for (k = 0; k < 2; k++) Q.push(part(box(0.22, 0.24, 0.03), (i + k * 2) % 5 === 2 ? '#ffe680' : '#63cdf5', [-0.52 + k * 0.32, 0.36 + i * 0.36, 0.565])); }
    for (i = 0; i < 6; i++) for (k = -1; k <= 1; k += 2) Q.push(part(box(0.03, 0.24, 0.5), '#63cdf5', [k > 0 ? 0.675 : -0.715 + (i > 3 ? 0.275 : 0), 0.42 + i * 0.36, 0]));

    Q = P.shop = [part(box(1.6, 1.0, 1.0), '#ffd9a0', [0, 0.55, 0]), part(box(1.72, 0.1, 1.12), '#d5dbe6', [0, 0.05, 0.02]), part(box(1.68, 0.12, 1.08), '#ff8a4c', [0, 1.1, 0]), part(box(0.86, 0.5, 0.04), '#ffffff', [-0.26, 0.5, 0.505]), part(box(0.78, 0.42, 0.05), '#a6e6ff', [-0.26, 0.5, 0.51]),
      part(box(0.8, 0.05, 0.1), '#b5713a', [-0.26, 0.29, 0.54]), part(box(0.38, 0.68, 0.05), '#3f8fe0', [0.5, 0.44, 0.51]), part(box(0.24, 0.26, 0.06), '#a6e6ff', [0.5, 0.58, 0.515]), part(ico(0.03, 0), '#ffd23d', [0.36, 0.4, 0.55]),
      part(box(0.9, 0.38, 0.08), '#ffffff', [0, 1.36, 0.42]), part(box(0.96, 0.44, 0.05), '#ff4a55', [0, 1.36, 0.4])];
    ['#ff4d4d', '#ffb21f', '#4ecb5f', '#ff8a3d'].forEach(function (c, n) { Q.push(part(ico(0.085, 1), c, [-0.54 + n * 0.19, 0.38, 0.56])); });
    Q.push(part(prof([[-0.2, 1.42], [0.2, 1.42], [0.14, 1.26], [-0.14, 1.26]], 0.05, 0.01), '#3f8fe0', [0, 0, 0.48]), part(cyl(0.03, 0.03, 0.05, 8), DK, [-0.08, 1.225, 0.48], [hp, 0, 0]), part(cyl(0.03, 0.03, 0.05, 8), DK, [0.1, 1.225, 0.48], [hp, 0, 0]),
           part(box(0.14, 0.03, 0.04), '#3f8fe0', [-0.25, 1.46, 0.48], [0, 0, -0.5]));                                   // вывеска: тележка
    for (i = 0; i < 9; i++) Q.push(part(box(0.186, 0.05, 0.46), i % 2 ? '#ffffff' : '#ff4a55', [-0.744 + i * 0.186, 0.94, 0.68], [0.5, 0, 0]), part(cyl(0.093, 0.093, 0.05, 8), i % 2 ? '#ffffff' : '#ff4a55', [-0.744 + i * 0.186, 0.83, 0.885], [hp, 0, 0]));

    /* ═ пляж, джунгли ═ */
    Q = P.palm = []; var px = 0, py = 0;
    for (i = 0; i < 8; i++) { var pa = 0.34 - i * 0.055; Q.push(part(cyl(0.115 - i * 0.006, 0.09 - i * 0.004, 0.27, 7), i % 2 ? '#b57a45' : '#9c6536', [px, py + 0.12, 0], [0, 0, -pa])); px += Math.sin(pa) * 0.24; py += Math.cos(pa) * 0.24; }
    Q.push(part(ico(0.13, 0), '#6fbf3f', [px, py, 0]));
    for (i = 0; i < 9; i++) {
      var fa = i / 9 * TAU + 0.2, cf = Math.cos(fa), sf = Math.sin(fa), gc = i % 2 ? '#35b552' : '#5bd062', up = 0.24 + (i % 3) * 0.12;
      Q.push(part(ico(0.2, 1), gc, [px + cf * 0.3, py + up * 0.55, sf * 0.3], along(cf, up * 1.1, sf), [0.85, 1.75, 0.32]), part(ico(0.18, 1), gc, [px + cf * 0.72, py + up * 0.4 - 0.05, sf * 0.72], along(cf, -0.55, sf), [0.8, 1.6, 0.3]),
             part(cone(0.11, 0.36, 4), gc, [px + cf * 0.98, py + up * 0.2 - 0.32, sf * 0.98], along(cf * 0.6, -1, sf * 0.6), [1, 1, 0.4]));
    }
    for (i = 0; i < 3; i++) Q.push(part(ico(0.1, 1), '#7a4a2a', [px + Math.cos(i * 2.1 + 1) * 0.13, py - 0.1, Math.sin(i * 2.1 + 1) * 0.13]));

    Q = P.jtree = [part(cyl(0.17, 0.27, 1.2, 8), '#8f5a34', [0, 0.6, 0]), part(cyl(0.07, 0.11, 0.6, 6), '#8f5a34', [0.24, 1.2, 0], [0, 0, -0.7]), part(cyl(0.07, 0.11, 0.6, 6), '#8f5a34', [-0.24, 1.15, 0.05], [0, 0, 0.7])];
    for (i = 0; i < 6; i++) { var ra = i / 6 * TAU + 0.3; Q.push(part(cone(0.13, 0.55, 5), '#7a4a2a', [Math.cos(ra) * 0.24, 0.16, Math.sin(ra) * 0.24], along(-Math.cos(ra) * 0.7, 0.8, -Math.sin(ra) * 0.7))); }
    [[0, 1.85, 0, 0.56, '#38b25a'], [0.52, 1.6, 0.1, 0.42, '#55c964'], [-0.52, 1.58, 0.08, 0.42, '#2f9e50'], [0.24, 1.62, 0.36, 0.38, '#46bd5e'], [-0.22, 1.66, 0.38, 0.36, '#62d06c'], [0.02, 1.62, -0.4, 0.42, '#2f9e50'], [0.24, 2.14, 0.08, 0.32, '#62d06c'], [-0.28, 2.06, 0.02, 0.32, '#46bd5e']]
      .forEach(function (b) { Q.push(part(ico(b[3], 1), b[4], [b[0], b[1], b[2]], null, [1.12, 0.82, 1])); });
    [[0.62, 0.3, 0.55], [-0.6, 0.25, 0.7], [0.3, 0.6, 0.42]].forEach(function (l, n) { Q.push(part(cyl(0.022, 0.022, l[2], 5), '#2f8f47', [l[0], 1.38 - l[2] / 2, l[1]]), part(ico(0.07, 0), n % 2 ? '#ff6fa3' : '#ffd23d', [l[0], 1.38 - l[2], l[1]])); });

    Q = P.umbrella = [part(cyl(0.035, 0.035, 1.5, 7), '#ffffff', [0, 0.72, 0], [0, 0, -0.12]), part(new T.ConeGeometry(0.88, 0.42, 10), '#ff4a5f', [0.09, 1.48, 0], [0, 0, -0.12], null, function (x, y, z) {
        return Math.floor((Math.atan2(z, x - 0.09) + Math.PI) / TAU * 10) % 2 ? '#ffffff' : '#ff4a5f'; }), part(ico(0.06, 1), '#ffd23d', [0.12, 1.72, 0]),
      part(box(1.0, 0.05, 0.5), '#3fb4f2', [0.55, 0.03, 0.32]), part(box(0.12, 0.055, 0.5), '#ffffff', [0.3, 0.032, 0.32]), part(box(0.12, 0.055, 0.5), '#ffffff', [0.8, 0.032, 0.32]), part(ico(0.3, 1), '#ffe2a0', [0, -0.02, 0], null, [1.2, 0.35, 1])];
    var BL = ['#ff4d4d', '#ffffff', '#ffd83d', '#ffffff', '#3d9bff', '#ffffff'];
    Q.push(part(ico(0.23, 1), '#ffffff', [-0.6, 0.23, 0.3], null, null, function (x, y, z) { return BL[Math.floor((Math.atan2(y - 0.23, x + 0.6) + Math.PI) / TAU * 6) % 6]; }));

    Q = P.chest = [part(box(1.0, 0.46, 0.66), '#b06a34', [0, 0.23, 0]), part(prof([[-0.33, 0], [0.33, 0], [0.33, 0.12], [0.2, 0.26], [-0.2, 0.26], [-0.33, 0.12]], 1.0, 0.02), '#9a5728', [0, 0.66, -0.42], [0, hp, 1.9]), part(ico(0.42, 1), '#ffc928', [0, 0.44, 0.02], null, [1.05, 0.48, 0.68])];
    for (i = 0; i < 12; i++) Q.push(part(cyl(0.085, 0.085, 0.03, 9), i % 3 ? '#ffe066' : '#ffb81f', [(hash(i) - 0.5) * 0.72, 0.56 + hash(i + 3) * 0.08, (hash(i + 8) - 0.5) * 0.4], [hash(i) * 1.2 - 0.2, 0, hash(i + 5) - 0.5]));
    [-0.36, 0.36].forEach(function (cx) { Q.push(part(box(0.1, 0.48, 0.7), '#ffd23d', [cx, 0.235, 0])); }); Q.push(part(box(1.03, 0.07, 0.69), '#ffd23d', [0, 0.44, 0]), part(box(0.18, 0.2, 0.06), '#ffb81f', [0, 0.36, 0.35]), part(ico(0.035, 0), '#5a3420', [0, 0.36, 0.385]));

    /* ═ камни, кактус, космос ═ */
    Q = P.moon = [part(ico(0.55, 2), '#b9b4e0', [0, 0.42, 0], null, [1.05, 0.88, 0.95], function (x, y, z) { return hash(Math.floor(x * 5) + Math.floor(z * 5) * 7) > 0.6 ? '#a9a3d6' : '#bdb8e6'; })];
    [[0.25, 0.35, 0.9, 0.17], [-0.6, 0.35, 0.7, 0.13], [0.8, 0.1, 0.5, 0.12], [-0.12, -0.25, 1, 0.1], [0, 0.95, 0.25, 0.14], [-0.95, 0.1, 0.1, 0.13], [0.3, 0.4, -0.85, 0.16]].forEach(function (c) {
      var l = Math.sqrt(c[0] * c[0] + c[1] * c[1] + c[2] * c[2]), a = c[0] / l, b = c[1] / l, d = c[2] / l, ps = [a * 0.565, 0.42 + b * 0.475, d * 0.515], rt = along(a, b, d);
      Q.push(part(cyl(c[3] * 1.3, c[3] * 1.45, 0.05, 10), '#d4d0f2', ps, rt), part(cyl(c[3], c[3], 0.06, 10), '#7a74b0', [ps[0] * 1.01, ps[1], ps[2] * 1.01], rt)); });
    P.mesa = [part(cyl(0.62, 0.72, 0.3, 7), '#d9834a', [0, 0.15, 0]), part(cyl(0.52, 0.62, 0.22, 7), '#f0a565', [0.02, 0.41, 0], [0, 0.3, 0]), part(cyl(0.46, 0.5, 0.22, 7), '#d9834a', [-0.02, 0.63, 0], [0, 0.7, 0]),
              part(cyl(0.34, 0.46, 0.2, 7), '#f7bd7e', [0, 0.84, 0], [0, 0.2, 0]), part(ico(0.24, 0), '#e39355', [0.68, 0.14, 0.22]), part(ico(0.16, 0), '#f0a565', [-0.66, 0.1, 0.34])];
    Q = P.cactus = [part(cyl(0.15, 0.17, 0.95, 8), '#3fae5a', [0, 0.47, 0]), part(ico(0.15, 1), '#3fae5a', [0, 0.95, 0]), part(ico(0.075, 0), '#ff5f9a', [0, 1.11, 0], null, [1.2, 0.8, 1.2]), part(ico(0.035, 0), '#ffe14d', [0, 1.17, 0]),
      part(cyl(0.085, 0.085, 0.26, 7), '#4fc06a', [0.24, 0.46, 0], [0, 0, hp]), part(cyl(0.085, 0.085, 0.34, 7), '#4fc06a', [0.35, 0.62, 0]), part(ico(0.085, 1), '#4fc06a', [0.35, 0.79, 0]), part(ico(0.085, 1), '#4fc06a', [0.35, 0.46, 0]),
      part(cyl(0.075, 0.075, 0.24, 7), '#4fc06a', [-0.22, 0.6, 0], [0, 0, hp]), part(cyl(0.075, 0.075, 0.26, 7), '#4fc06a', [-0.32, 0.72, 0]), part(ico(0.075, 1), '#4fc06a', [-0.32, 0.85, 0]), part(ico(0.075, 1), '#4fc06a', [-0.32, 0.6, 0]), part(ico(0.05, 0), '#ff5f9a', [0.35, 0.89, 0])];
    for (i = 0; i < 18; i++) { var ca = i * 2.4, cy0 = 0.14 + (i % 6) * 0.145; Q.push(part(cone(0.012, 0.07, 3), '#fff6d8', [Math.cos(ca) * 0.18, cy0, Math.sin(ca) * 0.18], along(Math.cos(ca), 0.2, Math.sin(ca)))); }
    P.dry = [part(ico(0.09, 0), '#a8703c', [0, 0.05, 0])];
    around(26, function (x, y, z, n) { if (y > -0.05) P.dry.push(part(cone(0.026, 0.42, 4), n % 2 ? '#c98b45' : '#e0ab62', [x * 0.2, 0.05 + y * 0.2, z * 0.2], along(x, y + 0.25, z)), part(ico(0.036, 0), '#f2c46a', [x * 0.4, 0.09 + y * 0.42, z * 0.4])); });
    P.crystal = []; [[0, 0, 0.8, 0.15, '#7fe3ff'], [0.2, 0.35, 0.52, 0.11, '#b48cff'], [-0.2, -0.32, 0.56, 0.12, '#ff9be0'], [0.05, -0.1, 0.36, 0.1, '#b48cff']].forEach(function (c, n) {
      var z = n === 3 ? 0.18 : (n - 1) * 0.06, r = [0, 0, -c[1]]; P.crystal.push(part(cyl(c[3], c[3] * 0.7, c[2] * 0.7, 6), c[4], [c[0], c[2] * 0.35, z], r), part(cone(c[3], c[2] * 0.34, 6), '#e8fbff', [c[0] + Math.sin(c[1]) * c[2] * 0.52, c[2] * 0.35 + Math.cos(c[1]) * c[2] * 0.52, z], r)); });
    P.crater = [part(new T.TorusGeometry(0.4, 0.1, 5, 14), '#8f88c8', [0, 0.02, 0], [hp, 0, 0], [1, 1, 0.8]), part(cyl(0.36, 0.36, 0.03, 14), '#4d4787', [0, 0.02, 0])];

    /* ═ зима, луг, деревня ═ */
    Q = P.snowman = [part(ico(0.4, 1), '#ffffff', [0, 0.34, 0], null, [1, 0.9, 1]), part(ico(0.29, 1), '#ffffff', [0, 0.84, 0]), part(ico(0.25, 1), '#ffffff', [0, 1.24, 0]), part(cone(0.055, 0.3, 6), '#ff8a1f', [0.36, 1.21, 0], [0, 0, -hp]),
      part(new T.TorusGeometry(0.22, 0.065, 6, 12), '#ff3f4a', [0, 1.04, 0], [hp, 0, 0]), part(box(0.07, 0.32, 0.12), '#ff3f4a', [0.27, 0.88, 0.13], [0, 0, 0.12]), part(cyl(0.3, 0.3, 0.045, 10), '#3f6fd6', [-0.02, 1.43, 0], [0, 0, 0.1]), part(cyl(0.18, 0.2, 0.26, 10), '#3f6fd6', [-0.03, 1.57, 0], [0, 0, 0.1]),
      part(cyl(0.203, 0.208, 0.07, 10), '#ffd23d', [-0.025, 1.48, 0], [0, 0, 0.1]), smile(0.23, 1.17, 0.09)];
    [[0.39, 0.42], [0.36, 0.56], [0.285, 0.82]].forEach(function (b) { Q.push(part(ico(0.045, 0), '#2b2140', [b[0], b[1], 0])); });
    for (k = -1; k <= 1; k += 2) Q.push(part(cyl(0.025, 0.035, 0.5, 5), '#8a5a35', [0.02, 0.98, k * 0.46], [k * 1.0, 0, 0]), part(cyl(0.018, 0.02, 0.16, 4), '#8a5a35', [0.02, 1.16, k * 0.6], [k * 0.2, 0, 0]));
    P.snowman = Q.concat(eyes(0.17, 1.31, 0.095, 0.08));

    Q = P.mushroom = [part(cyl(0.13, 0.18, 0.42, 9), '#fff6e6', [0, 0.21, 0]), part(new T.SphereGeometry(0.44, 11, 5, 0, TAU, 0, hp), '#ff3b45', [0, 0.38, 0], null, [1, 0.9, 1]), part(cyl(0.44, 0.3, 0.05, 11), '#ffe3c4', [0, 0.365, 0]),
      part(cyl(0.06, 0.08, 0.2, 7), '#fff6e6', [0.4, 0.1, 0.16]), part(new T.SphereGeometry(0.18, 9, 4, 0, TAU, 0, hp), '#ff3b45', [0.4, 0.18, 0.16]), part(ico(0.04, 0), '#ffffff', [0.44, 0.34, 0.24])];
    around(26, function (x, y, z, n) { if (y > 0.12 && n % 2 === 0) Q.push(part(cyl(0.055 + (n % 3) * 0.018, 0.075 + (n % 3) * 0.018, 0.035, 8), '#ffffff', [x * 0.435, 0.38 + y * 0.392, z * 0.435], along(x, y, z))); });
    for (i = 0; i < 6; i++) Q.push(part(cone(0.04, 0.18, 4), '#4ea84e', [Math.cos(i) * 0.27, 0.08, Math.sin(i) * 0.24], [0, 0, (hash(i) - 0.5) * 0.6]));

    Q = P.mill = [part(cyl(0.4, 0.6, 1.5, 8), '#fff1d6', [0, 0.75, 0]), part(cyl(0.63, 0.66, 0.14, 8), '#c9a27a', [0, 0.07, 0]), part(cyl(0.45, 0.45, 0.08, 8), '#b5523f', [0, 1.5, 0]), part(cone(0.54, 0.56, 8), '#e8553f', [0, 1.82, 0]), part(cyl(0.05, 0.06, 0.34, 7), '#8a5a35', [0, 1.44, 0.5], [hp, 0, 0]),
      part(box(0.3, 0.5, 0.1), '#8a5a35', [0, 0.32, 0.55], [-0.12, 0, 0]), part(cyl(0.15, 0.15, 0.1, 9), '#8a5a35', [0, 0.57, 0.52], [hp, 0, 0]), part(cyl(0.12, 0.12, 0.08, 8), '#8fd3ff', [0, 0.95, 0.46], [hp - 0.12, 0, 0])];
    P.sail = [part(cyl(0.1, 0.1, 0.12, 8), '#e8553f', [0, 0, 0], [hp, 0, 0])];
    for (i = 0; i < 4; i++) { var sa = i * hp + 0.4, sx = Math.sin(sa), sy = Math.cos(sa), ox = Math.cos(sa) * 0.1, oy = -Math.sin(sa) * 0.1;
      P.sail.push(part(box(0.05, 1.0, 0.05), '#8a5a35', [sx * 0.52, sy * 0.52, 0], [0, 0, -sa]), part(box(0.24, 0.72, 0.03), '#ffffff', [sx * 0.66 + ox, sy * 0.66 + oy, 0], [0, 0, -sa]));
      for (k = 0; k < 3; k++) P.sail.push(part(box(0.25, 0.05, 0.04), '#ff8a7a', [sx * (0.42 + k * 0.24) + ox, sy * (0.42 + k * 0.24) + oy, 0], [0, 0, -sa])); }

    Q = P.master = [part(box(0.3, 0.34, 0.44), '#3f86e0', [0, 0.52, 0]), part(cyl(0.2, 0.22, 0.32, 9), '#ffc62e', [0, 0.74, 0]), part(box(0.1, 0.22, 0.26), '#3f86e0', [0.17, 0.74, 0]), part(ico(0.29, 1), '#ffd3ad', [0.02, 1.12, 0]), part(ico(0.05, 0), '#ffb08a', [0.32, 1.06, 0]),
      part(ico(0.3, 1), '#7a4426', [-0.05, 1.16, 0], null, [0.95, 0.95, 1.04]), part(new T.SphereGeometry(0.31, 10, 4, 0, TAU, 0, hp), '#ff8a1f', [0, 1.24, 0]), part(cyl(0.2, 0.2, 0.04, 9), '#ff8a1f', [0.26, 1.26, 0], null, [1.1, 1, 1]), smile(0.29, 1.0, 0.07)];
    for (k = -1; k <= 1; k += 2) Q.push(part(cyl(0.09, 0.09, 0.34, 7), '#3f86e0', [0, 0.23, k * 0.12]), part(box(0.28, 0.12, 0.17), '#8a5a35', [0.05, 0.06, k * 0.12]), part(cyl(0.065, 0.06, 0.32, 7), '#ffc62e', [0.08, 0.72, k * 0.28], [k * -0.5, 0, 0.5]), part(ico(0.075, 1), '#ffd3ad', [0.18, 0.58, k * 0.34]));
    Q.push(part(cyl(0.028, 0.028, 0.34, 6), '#b5713a', [0.22, 0.74, 0.34]), part(box(0.05, 0.09, 0.16), '#c9d4e4', [0.22, 0.94, 0.34]), part(box(0.05, 0.14, 0.15), '#ff4a55', [0.22, 1.04, 0.34]));
    P.master = Q.concat(eyes(0.23, 1.14, 0.115, 0.09));

    Q = P.flower = [part(cyl(0.035, 0.04, 0.6, 6), '#3f9f45', [0, 0.3, 0]), part(ico(0.13, 1), '#ffd23d', [0, 0.7, 0.05], null, [1, 1, 0.6])];
    for (i = 0; i < 6; i++) { var fl = i / 6 * TAU; Q.push(part(ico(0.135, 1), i % 2 ? '#ff7a3d' : '#ff9152', [Math.sin(fl) * 0.21, 0.7 + Math.cos(fl) * 0.21, 0], [0, 0, -fl], [0.9, 1.15, 0.4])); }
    for (k = -1; k <= 1; k += 2) Q.push(part(ico(0.13, 1), '#55c25a', [k * 0.17, 0.17, 0.02], [0, 0, k * -1.0], [0.6, 1.6, 0.3]));

    /* ═ ракета, стартовый стол, огонь ═ */
    Q = P.rocket = [part(lathe([[0, 0.24], [0.24, 0.24], [0.33, 0.55], [0.36, 0.95], [0.32, 1.35], [0.24, 1.62], [0.13, 1.85], [0, 2.0]], 12), '#ffffff', null, null, null, function (x, y) { return y > 1.44 ? '#ff3f4a' : y < 0.4 ? '#c9d4e4' : '#ffffff'; }),
      part(cyl(0.16, 0.22, 0.14, 10), '#6b7488', [0, 0.19, 0]), part(new T.TorusGeometry(0.17, 0.045, 6, 14), '#ff3f4a', [0, 1.06, 0.33], [0.02, 0, 0]), part(ico(0.165, 1), '#4fc3f7', [0, 1.06, 0.31], null, [1, 1, 0.4]), part(ico(0.04, 0), '#ffffff', [-0.05, 1.12, 0.38]),
      part(cyl(0.355, 0.35, 0.08, 12), '#ffd23d', [0, 0.66, 0])];
    for (i = 0; i < 4; i++) Q.push(part(prof([[0.26, 0.72], [0.46, 0.5], [0.6, 0.06], [0.5, 0], [0.24, 0.32]], 0.09, 0.02), '#ff3f4a', null, [0, i * hp + hp / 2, 0]));
    Q = P.pad = [part(cyl(0.95, 1.05, 0.14, 12), '#c3cad8', [0, 0.07, 0]), part(cyl(0.6, 0.6, 0.02, 12), '#ffd23d', [0, 0.15, 0]), part(cyl(0.5, 0.5, 0.025, 12), '#8d97ab', [0, 0.15, 0])];
    [[-0.92, -0.14], [-0.92, 0.14], [-0.66, -0.14], [-0.66, 0.14]].forEach(function (c) { Q.push(part(box(0.06, 1.9, 0.06), '#ff6a3d', [c[0], 1.0, c[1]])); });
    for (i = 0; i < 5; i++) Q.push(part(box(0.32, 0.05, 0.34), '#ffb21f', [-0.79, 0.4 + i * 0.36, 0]), part(box(0.04, 0.42, 0.04), '#ffd98a', [-0.79, 0.4 + i * 0.36 - 0.17, 0.14], [0, 0, i % 2 ? 0.65 : -0.65]));
    Q.push(part(box(0.4, 0.07, 0.12), '#ff6a3d', [-0.5, 1.3, 0]), part(ico(0.07, 0), '#ff3f4a', [-0.79, 2.0, 0]));
    P.flame = [part(cone(0.2, 0.8, 8), '#ff8a1f', [0, -0.4, 0], [Math.PI, 0, 0]), part(cone(0.13, 0.5, 8), '#ffe14d', [0, -0.24, 0.09], [Math.PI, 0, 0])];

    /* ═ предметы над дорогой ═ */
    P.apple = [part(lathe([[0, 0.08], [0.16, 0], [0.34, 0.12], [0.45, 0.4], [0.42, 0.66], [0.27, 0.8], [0.1, 0.77], [0, 0.68]], 14), '#ff3340', null, null, null, function (x, y) { return y < 0.14 ? '#d9202f' : '#ff3340'; }), part(cyl(0.025, 0.035, 0.3, 6), '#7a4a2a', [0.02, 0.86, 0], [0, 0, -0.2]),
               part(ico(0.13, 1), '#55c94f', [0.2, 0.94, 0], [0, 0, -1.1], [0.62, 1.5, 0.3]), part(ico(0.07, 1), '#ffb3b8', [-0.22, 0.58, 0.33], null, [0.8, 1.3, 0.5])];
    var cst = new T.ExtrudeGeometry(starShape(0.27, 0.12), { depth: 0.15, bevelEnabled: false }); cst.translate(0, 0, -0.075);
    P.coin = [part(cyl(0.44, 0.44, 0.09, 20), '#ffc61a', [0, 0.5, 0], [hp, 0, 0]), part(new T.TorusGeometry(0.44, 0.065, 6, 20), '#ffab0f', [0, 0.5, 0]), part(cst, '#fff0a0', [0, 0.5, 0])];
    P.bucket = [part(cyl(0.42, 0.31, 0.62, 14), '#b9cbe8', [0, 0.31, 0]), part(new T.TorusGeometry(0.42, 0.035, 6, 16), '#e6eefa', [0, 0.62, 0], [hp, 0, 0]), part(cyl(0.345, 0.335, 0.05, 14), '#8fa6cc', [0, 0.12, 0]),
                part(new T.TorusGeometry(0.44, 0.022, 5, 14, Math.PI), '#6b7c9e', [0, 0.6, 0], [0.75, 0, 0]), part(cyl(0.035, 0.03, 0.5, 6), '#e8944a', [-0.26, 0.86, -0.06], [0, 0, 0.5]), part(ico(0.05, 0), '#e8944a', [-0.38, 1.08, -0.06])];
    P.paint = [part(cyl(0.39, 0.39, 0.04, 14), '#ffffff', [0, 0.63, 0]), part(ico(0.2, 1), '#ffffff', [0, 1.18, 0], null, [1, 0.95, 1]), part(cone(0.155, 0.32, 9), '#ffffff', [0, 1.42, 0])];
    [[-0.6, 0.3], [-0.2, 0.44], [0.15, 0.22], [0.5, 0.36]].forEach(function (d) { var x = Math.sin(d[0]) * 0.41, z = Math.cos(d[0]) * 0.41;
      P.paint.push(part(ico(0.075, 1), '#ffffff', [x, 0.61, z], null, [1.2, 0.7, 0.7]), part(cyl(0.055, 0.055, d[1], 7), '#ffffff', [x * 0.96, 0.62 - d[1] / 2, z * 0.96], [0.17, 0, 0]), part(ico(0.068, 1), '#ffffff', [x * 0.91, 0.62 - d[1], z * 0.91])); });

    /* солнце: гранёный диск с лучами и тем же добрым лицом; на небе — снимок этой модели (prop) */
    Q = P.sun = [part(ico(0.8, 2), '#ffd02e', [0, 0, 0], null, [0.4, 1, 1]), part(ico(0.68, 2), '#ffe05c', [0.08, 0, 0], null, [0.42, 1, 1])];
    for (i = 0; i < 14; i++) { var sg = i / 14 * TAU, sl = i % 2 ? 0.26 : 0.36; Q.push(part(cone(0.17, sl, 4), i % 2 ? '#ffb52b' : '#ff9d1f', [0, Math.cos(sg) * (0.76 + sl / 2), Math.sin(sg) * (0.76 + sl / 2)], [sg, 0, 0], [0.6, 1, 1])); }
    for (k = -1; k <= 1; k += 2) Q.push(part(ico(0.1, 2), '#3b2418', [0.36, 0.12, k * 0.25], null, [0.4, 1.35, 1]), part(ico(0.036, 1), '#ffffff', [0.41, 0.185, k * 0.25 + 0.03], null, [0.5, 1, 1]),
      part(ico(0.1, 1), '#ff9a5c', [0.31, -0.1, k * 0.4], null, [0.3, 0.7, 1]));
    function grin(r, c, x, y, h) { var p = []; for (var n = 0; n <= 10; n++) p.push([Math.cos(n / 10 * Math.PI) * r, -Math.sin(n / 10 * Math.PI) * r * h]); return part(prof(p, 0.08, 0), c, [x, y, 0], [0, hp, 0]); }
    Q.push(grin(0.21, '#8c2f1e', 0.36, -0.06, 0.95), grin(0.11, '#ff7f8e', 0.38, -0.155, 0.75));

    /* робот-догонялка: озорной, не злой — большие глаза, улыбка, антенны, четыре колёсика */
    var RB = '#35b3a6', RL = '#d9fff6';
    Q = P.robot = [part(box(0.62, 0.12, 0.34), DK, [0, 0.2, 0]), part(cyl(0.07, 0.07, 0.16, 8), '#9aa6ba', [0, 0.3, 0]), part(cyl(0.3, 0.24, 0.4, 8), RB, [0, 0.52, 0], null, [1, 1, 1.25]),
      part(cyl(0.1, 0.1, 0.04, 8), '#ffd23d', [0.28, 0.52, 0], [0, 0, hp]), part(cyl(0.08, 0.08, 0.1, 8), '#9aa6ba', [0, 0.75, 0]),
      part(prof([[-0.24, 0.8], [0.2, 0.8], [0.26, 0.9], [0.24, 1.22], [0.12, 1.32], [-0.2, 1.32], [-0.27, 1.2]], 0.62, 0.05), RB), part(box(0.06, 0.37, 0.5), RL, [0.235, 1.05, 0], [0, 0, 0.06]), smile(0.28, 0.97, 0.105)];
    wheels(Q, [-0.24, 0.24], 0.17, 0.24, 0.16, '#ffd23d');
    for (k = -1; k <= 1; k += 2) Q.push(part(cyl(0.13, 0.13, 0.08, 10), '#ff5a5f', [-0.02, 1.06, k * 0.34], [hp, 0, 0]), part(cyl(0.02, 0.02, 0.16, 5), '#9aa6ba', [-0.02, 1.38, k * 0.15], [k * 0.4, 0, 0]),
      part(ico(0.065, 1), '#ff5a5f', [-0.02, 1.47, k * 0.19]), part(cyl(0.05, 0.05, 0.3, 6), '#9aa6ba', [0.14, 0.56, k * 0.41], [0, 0, 1.1]), part(ico(0.1, 1), '#ffd23d', [0.31, 0.65, k * 0.41]), part(ico(0.045, 0), '#ff9aa8', [0.27, 0.97, k * 0.2]));
    P.robot = Q.concat(eyes(0.24, 1.12, 0.135, 0.135));

    /* монстрики: круглые и смешные; цвет, рога и глаза — как у картинок для 2D */
    function mon(c, dark, belly, H) {
      var R = [part(ico(0.4, 1), c, [0, 0.52, 0], null, [0.95, H, 1]), part(ico(0.3, 1), belly, [0.14, 0.44, 0], null, [0.85, 0.85 * H, 0.9]),
        part(ico(0.13, 1), '#6b0d19', [0.34, 0.46, 0], null, [0.5, 0.8, 1.35]), part(ico(0.075, 1), '#ff7f8e', [0.375, 0.41, 0], null, [0.5, 0.7, 1.3]), part(box(0.03, 0.05, 0.07), '#ffffff', [0.39, 0.53, 0.045]), part(box(0.03, 0.05, 0.07), '#ffffff', [0.39, 0.53, -0.045])];
      for (var s = -1; s <= 1; s += 2) R.push(part(ico(0.12, 1), dark, [0.08, 0.07, s * 0.18], null, [1.5, 0.65, 1]), part(cyl(0.05, 0.05, 0.3, 6), c, [0.06, 0.62, s * 0.47], [s * 0.95, 0, 0]), part(ico(0.075, 1), dark, [0.06, 0.72, s * 0.59]));
      return R;
    }
    function horn(x, y, z, r, h, c, a) { return part(cone(r, h, 6), c, [x, y, z], [a || 0, 0, 0.1]); }
    P.mon_a = mon('#8ccf3c', '#5fa52a', '#c9ee86', 1.2).concat(eyes(0.28, 0.8, 0.125, 0.125), [horn(0, 1.1, 0, 0.09, 0.3, '#3f8f3f')]);
    P.mon_b = mon('#a266d9', '#7a45b5', '#d2a8f4', 1).concat(eyes(0.3, 0.72, 0.13, 0.115), [horn(0, 0.98, 0.21, 0.08, 0.28, '#ffb08a', 0.35), horn(0, 0.98, -0.21, 0.08, 0.28, '#ffb08a', -0.35)]);
    around(46, function (x, y, z) { if (y > -0.5 && x < 0.35) P.mon_b.push(part(cone(0.075, 0.17, 4), y > 0.2 ? '#b77be8' : '#8f55c8', [x * 0.4, 0.52 + y * 0.42, z * 0.42], along(x, y - 0.3, z))); });
    P.mon_c = mon('#35b8d6', '#1f86ab', '#b0ecf7', 0.98).concat(eyes(0.28, 0.74, 0.15, 0.14), [horn(0, 0.94, 0.19, 0.07, 0.22, '#1c5d86', 0.4), horn(0, 0.94, -0.19, 0.07, 0.22, '#1c5d86', -0.4)]);
    P.mon_d = mon('#ff9a2e', '#e86a1c', '#ffd08a', 0.98).concat(eye(0.3, 0.76, 0, 0.19, 0.4));
    for (i = -2; i <= 2; i++) P.mon_d.push(part(cone(0.09, 0.24, 4), '#f0503c', [-0.04, 0.52 + Math.cos(i * 0.55) * 0.46, Math.sin(i * 0.55) * 0.47], [i * 0.55, 0, 0]));

    /* радуга-финиш: дуги, облачка у опор, флажки */
    Q = P.arch = [];
    ['#ff4a55', '#ff9a2e', '#ffe14d', '#55cf5f', '#3fa8ff', '#9a6bff'].forEach(function (c, n) { var r = 1.0 - n * 0.082; Q.push(part(new T.TorusGeometry(r, 0.045, 5, 22, Math.PI), c, [0, 0.36, 0], null, [1, 1, 2.2]));
      for (var s = -1; s <= 1; s += 2) Q.push(part(box(0.082, 0.38, 0.19), c, [s * r, 0.18, 0])); });
    for (k = -1; k <= 1; k += 2) for (i = 0; i < 4; i++) Q.push(part(ico([0.19, 0.16, 0.15, 0.13][i], 1), i % 2 ? '#eaf4ff' : '#ffffff', [k * 0.8 + [0, 0.2, -0.2, 0.06][i], [0.12, 0.08, 0.08, 0.24][i], 0.1]));
    for (i = 0; i < 5; i++) { var ga = Math.PI * (0.14 + i * 0.18), gx = Math.cos(ga) * 1.05, gy = 0.36 + Math.sin(ga) * 1.05; Q.push(part(cyl(0.012, 0.012, 0.22, 5), '#8a5a35', [gx, gy + 0.08, 0]), part(cone(0.07, 0.17, 3), i % 2 ? '#ffd23d' : '#ff6f91', [gx + 0.085, gy + 0.13, 0], [0, 0, -hp], [1, 1, 0.3])); }
  }
  /* ── дома и деревья разных мест: один набор деталей, разные крыша, этажность и цвета. Фасад — в +z. ── */
  function buildHomes(P, prism) {
    var T = TT, i, k, hp = Math.PI / 2, pyr = new T.ConeGeometry(Math.SQRT1_2, 1, 4); pyr.rotateY(Math.PI / 4);      // пирамида 1×1×1
    function win(Q, x, y, z, w, h, sh) {
      Q.push(part(box(w + 0.07, h + 0.07, 0.03), '#ffffff', [x, y, z]), part(box(w, h, 0.04), '#8fd3ff', [x, y, z + 0.004]), part(box(0.02, h, 0.045), '#ffffff', [x, y, z + 0.006]));
      if (sh) for (var s = -1; s <= 1; s += 2) Q.push(part(box(0.07, h + 0.07, 0.04), sh, [x + s * (w / 2 + 0.075), y, z]));
    }
    function door(Q, x, z, w, h, c) { Q.push(part(box(w + 0.06, h + 0.03, 0.03), '#ffffff', [x, h / 2 + 0.015, z]), part(box(w, h, 0.045), c, [x, h / 2, z + 0.004]), part(ico(0.02, 0), '#ffd23d', [x + w * 0.32, h * 0.5, z + 0.035])); }
    /* крыша: 'side' — скат к зрителю, 'front' — фронтоном к зрителю (торец цвета стен), 'hip' — четырёхскатная; снег — вторая крыша выше первой */
    function top(Q, o, w, d, y) {
      function one(c, dy, k2) {
        if (o.type === 'hip') Q.push(part(pyr, c, [0, y + dy + o.rh / 2, 0], null, [(w + 0.24) * k2, o.rh, (d + 0.24) * k2]));
        else { var f = o.type === 'front', lim = (f ? d : w) / 2; Q.push(part(prism, c, [0, y + dy, 0], [0, f ? hp : 0, 0], [(f ? d : w) * 1 + 0.18 * k2, o.rh / 0.5, ((f ? w : d) + 0.22 * k2) / 1.24], dy ? null : function (x, yy, z) { return Math.abs(f ? z : x) > lim + 0.08 ? o.wall : c; })); }
      }
      one(o.roof, 0, 1); if (o.snow) one('#ffffff', 0.07, 0.94);
    }
    function home(o) {
      var Q = [part(box(o.w, o.h, o.d), o.wall, [0, o.h / 2, 0]), part(box(o.w + 0.06, 0.07, o.d + 0.06), o.base || '#c9b592', [0, 0.035, 0])], z = o.d / 2 + (o.out || 0);
      top(Q, o, o.w, o.d, o.h);
      if (o.two) Q.push(part(box(o.w + 0.04, 0.04, o.d + 0.04), o.trim || '#ffffff', [0, o.h * 0.52, 0]));
      (o.win || []).forEach(function (q) { win(Q, q[0], q[1], z, q[2] || 0.18, q[3] || 0.18, o.shut); });
      door(Q, o.dx || 0, z, 0.21, 0.38, o.door || '#8a5a35');
      if (o.chim) Q.push(part(box(0.13, 0.34, 0.13), o.chim, [o.w * 0.28, o.h + o.rh * 0.72, -0.1]), part(box(0.17, 0.05, 0.17), o.snow ? '#ffffff' : '#fff1d6', [o.w * 0.28, o.h + o.rh * 0.72 + 0.19, -0.1]));
      return Q;
    }
    function porch(Q, x, z, y, c) { Q.push(part(box(0.44, 0.045, 0.24), c, [x, y, z + 0.11], [0.28, 0, 0]), part(box(0.035, y, 0.035), '#ffffff', [x - 0.18, y / 2, z + 0.2]), part(box(0.035, y, 0.035), '#ffffff', [x + 0.18, y / 2, z + 0.2])); }
    function round(Q, x, y, z, c) { Q.push(part(cyl(0.12, 0.12, 0.03, 10), '#ffffff', [x, y, z], [hp, 0, 0]), part(cyl(0.085, 0.085, 0.04, 10), c || '#8fd3ff', [x, y, z + 0.004], [hp, 0, 0])); }
    function boxFl(Q, x, y, z) { Q.push(part(box(0.3, 0.06, 0.08), '#a8703f', [x, y, z + 0.04])); for (var s = -1; s < 2; s++) Q.push(part(ico(0.045, 0), ['#ff5d73', '#ffd23d', '#ff8ad0'][s + 1], [x + s * 0.09, y + 0.055, z + 0.05])); }

    var A = P.houseB = home({ w: 0.92, d: 0.8, h: 1.08, wall: '#ffe7a8', roof: '#4b7fd6', type: 'hip', rh: 0.5, two: 1, win: [[-0.25, 0.8], [0.25, 0.8], [-0.27, 0.3]], shut: '#4b7fd6', dx: 0.2, door: '#e8553f', chim: '#d9765a' });
    porch(A, 0.2, 0.4, 0.5, '#4b7fd6'); boxFl(A, -0.27, 0.15, 0.4);
    function cosy(wall, roof2, door2, sh) {                                     // домик фронтоном к зрителю, сбоку низкая пристройка
      var Q = home({ w: 0.92, d: 0.95, h: 0.56, wall: wall, roof: roof2, type: 'front', rh: 0.62, win: [[-0.26, 0.32]], shut: sh, dx: 0.14, door: door2 });
      round(Q, 0, 0.78, 0.565); boxFl(Q, -0.26, 0.17, 0.475);
      Q.push(part(box(0.52, 0.42, 0.66), wall, [0.7, 0.21, -0.06]), part(box(0.62, 0.05, 0.8), roof2, [0.73, 0.47, -0.05], [0, 0, -0.24])); win(Q, 0.72, 0.24, 0.27, 0.16, 0.16);
      return Q;
    }
    P.houseC = cosy('#ffffff', '#9b67c8', '#4aa7a2', '#9b67c8');
    P.houseD = cosy('#ffe2b4', '#a5433d', '#6e4a78', '#a5433d');
    P.houseE = home({ w: 0.92, d: 0.8, h: 1.08, wall: '#f7cd9a', roof: '#6d4b80', type: 'hip', rh: 0.5, two: 1, trim: '#8a5a35', win: [[-0.25, 0.8], [0.25, 0.8], [-0.27, 0.3]], shut: '#8a5a35', dx: 0.2, door: '#6d4b80', chim: '#a5433d' });
    porch(P.houseE, 0.2, 0.4, 0.5, '#6d4b80');
    P.houseW = home({ w: 0.92, d: 0.8, h: 1.02, wall: '#7fb2e0', roof: '#3f6ea8', type: 'side', rh: 0.5, snow: 1, base: '#eef5fb', two: 1, win: [[-0.25, 0.77], [0.25, 0.77], [-0.27, 0.3]], shut: '#3f6ea8', dx: 0.2, door: '#e8553f', chim: '#b5523f' });
    A = P.cabin = home({ w: 1.06, d: 0.9, h: 0.56, wall: '#b5713f', roof: '#7a4a2a', type: 'side', rh: 0.5, snow: 1, out: 0.045, base: '#eef5fb', win: [[-0.26, 0.32, 0.24, 0.2]], dx: 0.24, door: '#e8553f', chim: '#9a8f86' });
    for (i = 0; i < 4; i++) A.push(part(cyl(0.07, 0.07, 1.2, 6), i % 2 ? '#a5632f' : '#c48249', [0, 0.1 + i * 0.13, 0.41], [0, 0, hp]));               // брёвна
    A.push(part(ico(0.2, 1), '#ffffff', [-0.56, 0.02, 0.5], null, [1.5, 0.7, 1]), part(ico(0.16, 1), '#f0f6fc', [0.62, 0.02, 0.48], null, [1.4, 0.7, 1]));
    /* сарай: ломаная крыша, белые кресты на воротах */
    var gb = prof([[-0.6, 0], [0.6, 0], [0.6, 0.5], [0.42, 0.86], [0, 1.08], [-0.42, 0.86], [-0.6, 0.5]], 1.0, 0.001), rf = prof([[0.68, 0.46], [0.47, 0.9], [0, 1.15], [-0.47, 0.9], [-0.68, 0.46], [-0.6, 0.46], [-0.42, 0.84], [0, 1.05], [0.42, 0.84], [0.6, 0.46]], 1.16, 0.001);
    A = P.barn = [part(gb, '#d8503f', [0, 0, 0]), part(rf, '#7d8596', [0, 0, 0]), part(box(1.26, 0.07, 1.06), '#c9b592', [0, 0.035, 0]), part(box(0.6, 0.56, 0.04), '#ffffff', [0, 0.28, 0.51]), part(box(0.52, 0.5, 0.05), '#b83e32', [0, 0.27, 0.512])];
    for (k = -1; k <= 1; k += 2) A.push(part(box(0.045, 0.66, 0.055), '#ffffff', [0, 0.27, 0.515], [0, 0, k * 0.8]));
    A.push(part(box(0.045, 0.5, 0.055), '#ffffff', [0, 0.27, 0.518]), part(box(0.24, 0.2, 0.05), '#ffffff', [0, 0.78, 0.5]), part(box(0.17, 0.14, 0.06), '#5a3524', [0, 0.78, 0.503]), part(ico(0.07, 0), '#f2d27a', [0, 0.73, 0.52], null, [1.3, 0.7, 0.5]));

    /* пляж: домик на сваях под соломой, с лесенкой; второй зонт — сине-жёлтый */
    function thatch(Q, r0, y, c) { [[1, 0.42, 0], [0.74, 0.4, 0.2], [0.44, 0.34, 0.4]].forEach(function (t, n) { Q.push(part(cone(r0 * t[0], t[1], 9), n % 2 ? c[1] : c[0], [0, y + t[2] + t[1] / 2, 0], [0, n * 0.35, 0])); }); }
    A = P.stilt = [part(box(1.06, 0.07, 0.96), '#c98d4f', [0, 0.5, 0.06]), part(box(0.8, 0.5, 0.62), '#ffd98f', [0, 0.78, -0.06])];
    for (i = 0; i < 4; i++) A.push(part(cyl(0.045, 0.05, 0.52, 6), '#9c6536', [i % 2 ? 0.44 : -0.44, 0.25, i > 1 ? 0.44 : -0.32]));
    A.push(part(box(0.22, 0.38, 0.03), '#3fb4c8', [0.17, 0.73, 0.255]), part(box(1.02, 0.035, 0.035), '#ffffff', [-0.0, 0.72, 0.51]));
    for (i = 0; i < 5; i++) A.push(part(box(0.035, 0.2, 0.035), '#ffffff', [-0.49 + i * 0.245, 0.62, 0.51]));
    win(A, -0.2, 0.82, 0.255, 0.2, 0.18);
    for (i = 0; i < 4; i++) A.push(part(box(0.26, 0.035, 0.1), '#c98d4f', [0.17, 0.44 - i * 0.12, 0.58 + i * 0.09]));
    thatch(A, 0.78, 1.0, ['#e0ac55', '#f0c673']);
    P.umbrella2 = [part(cyl(0.035, 0.035, 1.5, 7), '#ffffff', [0, 0.72, 0], [0, 0, 0.1]), part(new T.ConeGeometry(0.88, 0.42, 10), '#3f8fe0', [-0.08, 1.48, 0], [0, 0, 0.1], null, function (x, y, z) {
        return Math.floor((Math.atan2(z, x + 0.08) + Math.PI) / TAU * 10) % 2 ? '#ffd83d' : '#3f8fe0'; }), part(ico(0.06, 1), '#ffffff', [-0.1, 1.72, 0]), part(ico(0.3, 1), '#ffe2a0', [0, -0.02, 0], null, [1.2, 0.35, 1]),
      part(cyl(0.16, 0.12, 0.24, 8), '#ff5f7a', [0.62, 0.12, 0.3]), part(cone(0.17, 0.2, 7), '#f2d28a', [0.62, 0.3, 0.3]), part(ico(0.2, 0), '#f2d28a', [0.95, 0.03, 0.34], null, [1.2, 0.8, 1])];      // ведёрко и куличик
    /* джунгли: круглая хижина */
    A = P.hut = [part(cyl(0.52, 0.56, 0.62, 10), '#d9a05c', [0, 0.31, 0], null, null, function (x, y, z) { return Math.floor((Math.atan2(z, x) + Math.PI) / TAU * 20) % 2 ? '#c98d4a' : '#dfab68'; }), part(cyl(0.58, 0.62, 0.07, 10), '#8f5a34', [0, 0.035, 0]), part(cyl(0.545, 0.545, 0.05, 10), '#8f5a34', [0, 0.44, 0])];
    A.push(part(box(0.3, 0.46, 0.08), '#8f5a34', [0.1, 0.23, 0.5]), part(box(0.22, 0.4, 0.09), '#ff9a4a', [0.1, 0.2, 0.505]), part(cyl(0.1, 0.1, 0.1, 8), '#8f5a34', [-0.28, 0.32, 0.44], [hp, 0, 0.55]), part(cyl(0.07, 0.07, 0.115, 8), '#fff0a8', [-0.28, 0.32, 0.445], [hp, 0, 0.55]));
    thatch(A, 0.84, 0.56, ['#8fae4a', '#a9c65c']);
    /* пустыня: глинобитные домики (плоская крыша, балки, арка-дверь; второй — с куполом и башенкой) и полосатый шатёр */
    function clay(Q, w, h, d, x, z, c) {
      Q.push(part(box(w, h, d), c, [x, h / 2, z]), part(box(w + 0.06, 0.09, d + 0.06), '#f3c78e', [x, h, z]));
      for (var n = 0; n < 4; n++) Q.push(part(cyl(0.028, 0.028, 0.14, 5), '#8a5a35', [x - w * 0.36 + n * w * 0.24, h - 0.12, z + d / 2 + 0.04], [hp, 0, 0]));
    }
    function arch(Q, x, z, c) { Q.push(part(box(0.26, 0.34, 0.03), '#fff0d2', [x, 0.17, z]), part(cyl(0.13, 0.13, 0.03, 10), '#fff0d2', [x, 0.34, z], [hp, 0, 0]), part(box(0.18, 0.32, 0.045), c, [x, 0.16, z]), part(cyl(0.09, 0.09, 0.045, 10), c, [x, 0.32, z], [hp, 0, 0])); }
    A = P.adobe = []; clay(A, 1.0, 0.62, 0.8, 0, 0, '#e6ab6c'); clay(A, 0.5, 0.95, 0.6, -0.3, -0.12, '#dc9d5d');
    arch(A, 0.18, 0.405, '#2f9fb5'); win(A, -0.22, 0.36, 0.4, 0.15, 0.15, '#2f9fb5'); win(A, -0.3, 0.74, 0.18, 0.13, 0.12); A.push(part(cyl(0.09, 0.06, 0.18, 7), '#c9673a', [0.56, 0.09, 0.44]), part(ico(0.1, 0), '#4fc06a', [0.56, 0.24, 0.44]));
    A = P.adobe2 = []; clay(A, 0.86, 0.6, 0.76, 0.12, 0, '#f0c08a'); clay(A, 0.36, 1.12, 0.4, -0.42, -0.06, '#e6ab6c');
    A.push(part(new T.SphereGeometry(0.34, 9, 5, 0, TAU, 0, hp), '#3fb3c4', [0.12, 0.62, 0]), part(cone(0.03, 0.14, 5), '#ffd23d', [0.12, 1.01, 0]), part(pyr, '#c9673a', [-0.42, 1.27, -0.06], null, [0.44, 0.22, 0.48]));
    arch(A, 0.2, 0.385, '#c9673a'); win(A, -0.12, 0.34, 0.385, 0.13, 0.15); win(A, -0.42, 0.84, 0.145, 0.11, 0.15);
    A = P.tent = [part(cone(0.8, 0.62, 8), '#ff8a4c', [0, 0.72, 0], null, null, function (x, y, z) { return Math.round((Math.atan2(z, x) + Math.PI) / TAU * 8 - 0.5) % 2 ? '#fff1d6' : '#ef6a4a'; }),
      part(cyl(0.74, 0.8, 0.42, 8), '#fff1d6', [0, 0.21, 0], null, null, function (x, y, z) { return Math.round((Math.atan2(z, x) + Math.PI) / TAU * 8 - 0.5) % 2 ? '#fff1d6' : '#ef6a4a'; }),
      part(cyl(0.02, 0.02, 0.34, 5), '#8a5a35', [0, 1.14, 0]), part(cone(0.07, 0.22, 3), '#3fb3c4', [0.12, 1.24, 0], [0, 0, -hp], [1, 1, 0.3]), part(cone(0.24, 0.44, 4), '#7a3f3a', [0, 0.22, 0.68], [-0.06, 0, 0], [1, 1, 0.4])];
    /* город: круглая высотка и кафе с мороженым; космос: купол станции */
    A = P.tower2 = [part(cyl(0.58, 0.62, 2.7, 12), '#7fd0c8', [0, 1.35, 0]), part(cyl(0.4, 0.58, 0.24, 12), '#ffffff', [0, 2.82, 0]), part(cyl(0.02, 0.02, 0.4, 5), '#6b7488', [0, 3.1, 0]), part(ico(0.06, 0), '#ff3f4a', [0, 3.32, 0]), part(cyl(0.72, 0.76, 0.08, 12), '#d5dbe6', [0, 0.04, 0])];
    for (i = 0; i < 6; i++) A.push(part(cyl(0.605, 0.61, 0.2, 12), '#eafaff', [0, 0.62 + i * 0.36, 0], null, null, function (x, y, z) { var q = Math.floor((Math.atan2(z, x) + Math.PI) / TAU * 12 + 0.01); return q % 5 === 1 ? '#ffe680' : '#63cdf5'; }), part(cyl(0.63, 0.63, 0.035, 12), '#ffffff', [0, 0.77 + i * 0.36, 0]));
    A.push(part(box(0.3, 0.42, 0.06), '#ff8a4c', [0, 0.25, 0.6]), part(box(0.5, 0.06, 0.24), '#ffffff', [0, 0.5, 0.68]));
    A = P.cafe = [part(box(1.3, 0.86, 0.9), '#ffc6d6', [0, 0.46, 0]), part(box(1.42, 0.1, 1.02), '#d5dbe6', [0, 0.05, 0.02]), part(box(1.4, 0.1, 1.0), '#ffffff', [0, 0.92, 0]), part(box(0.6, 0.4, 0.05), '#a6e6ff', [-0.26, 0.46, 0.45]), part(box(0.3, 0.58, 0.05), '#8a5fc0', [0.38, 0.39, 0.45])];
    for (i = 0; i < 7; i++) A.push(part(box(0.186, 0.04, 0.36), i % 2 ? '#ffffff' : '#4aa7a2', [-0.56 + i * 0.186, 0.78, 0.6], [0.42, 0, 0]));
    A.push(part(cone(0.17, 0.42, 8), '#e0a13c', [0, 1.18, 0.1], [Math.PI, 0, 0]), part(ico(0.19, 1), '#ff8fb0', [-0.09, 1.46, 0.1]), part(ico(0.19, 1), '#fff1d6', [0.1, 1.46, 0.1]), part(ico(0.18, 1), '#8fe0c0', [0, 1.62, 0.1]), part(ico(0.06, 0), '#ff3f4a', [0, 1.82, 0.1]));
    A = P.dome = [part(cyl(0.86, 0.94, 0.16, 12), '#c3cad8', [0, 0.08, 0]), part(new T.SphereGeometry(0.78, 12, 6, 0, TAU, 0, hp), '#7fe3ff', [0, 0.16, 0], null, [1, 0.86, 1], function (x, y, z) { return y > 0.72 ? '#ffffff' : Math.floor((Math.atan2(z, x) + Math.PI) / TAU * 12 + 0.01) % 4 === 0 ? '#ffffff' : y > 0.42 ? '#9fecff' : '#6fcff0'; }),
      part(box(0.4, 0.42, 0.34), '#e6ebf4', [0, 0.27, 0.72]), part(box(0.28, 0.34, 0.05), '#ff8a4c', [0, 0.24, 0.885]), part(cyl(0.02, 0.02, 0.36, 5), '#c3cad8', [0.6, 0.72, -0.2]), part(cone(0.18, 0.12, 8), '#ffffff', [0.62, 0.92, -0.16], [2.4, 0, 0.3]), part(ico(0.045, 0), '#ff3f4a', [0.62, 1.0, -0.08])];

    /* деревья: округлое, высокое берёзой и низкая широкая яблоня; те же три — в осенних цветах */
    function crown(kind, c) {
      var Q;
      if (kind === 1) return [part(cyl(0.05, 0.08, 0.44, 6), '#8a5a35', [0, 0.22, 0]), part(ico(0.3, 0), c[0], [0, 0.62, 0]), part(ico(0.24, 0), c[1], [0.22, 0.52, 0.06]), part(ico(0.24, 0), c[2], [-0.21, 0.54, -0.04]), part(ico(0.19, 0), c[3], [0.03, 0.84, 0.05])];
      if (kind === 2) {
        Q = [part(cyl(0.04, 0.06, 0.62, 6), '#f4f1ea', [0, 0.31, 0]), part(ico(0.25, 0), c[2], [0, 0.66, 0], null, [1, 1.1, 1]), part(ico(0.23, 0), c[0], [0.05, 0.94, 0.03], [0, 0.6, 0], [1, 1.15, 1]), part(ico(0.16, 0), c[3], [-0.02, 1.2, 0], [0, 0.3, 0], [1, 1.2, 1]), part(ico(0.13, 0), c[1], [0.2, 0.72, 0.1])];
        for (var n = 0; n < 4; n++) Q.push(part(box(0.05, 0.022, 0.03), '#4a4a55', [n % 2 ? 0.022 : -0.022, 0.1 + n * 0.09, 0.045]));
        return Q;
      }
      Q = [part(cyl(0.08, 0.13, 0.4, 7), '#8a5a35', [0, 0.2, 0]), part(cyl(0.04, 0.06, 0.26, 5), '#8a5a35', [0.14, 0.4, 0], [0, 0, -0.7]), part(ico(0.34, 1), c[0], [0, 0.66, 0], null, [1.25, 0.78, 1]), part(ico(0.25, 0), c[1], [0.36, 0.56, 0.06], null, [1, 0.85, 1]), part(ico(0.25, 0), c[2], [-0.36, 0.58, 0], null, [1, 0.85, 1]), part(ico(0.2, 0), c[3], [0.06, 0.9, 0.04], null, [1.2, 0.8, 1])];
      [[0.12, 0.62, 0.34], [-0.2, 0.52, 0.3], [0.38, 0.5, 0.29], [-0.44, 0.62, 0.2], [0.24, 0.84, 0.22], [-0.08, 0.8, 0.29]].forEach(function (a) { Q.push(part(ico(0.05, 0), c[4], a)); });
      return Q;
    }
    P.tree2 = crown(2, ['#8fcf5a', '#b4e07a', '#74bd4c', '#a4db6c']); P.tree3 = crown(3, ['#3f9f55', '#58b865', '#368c4a', '#66c470', '#ff4f55']);
    P.aut = crown(1, ['#f08a35', '#f7a648', '#dd6f2c', '#ffc35c']); P.aut2 = crown(2, ['#ffc83d', '#ffdf74', '#f2ad2e', '#ffe48a']); P.aut3 = crown(3, ['#d9503c', '#ec6a48', '#bf4034', '#f58455', '#ffd23d']);
    /* ближний план: пенёк с опёнком, камень со мхом, тюльпаны, цветущий и осенний куст, папоротник, клумба, куст под снегом */
    P.stump = [part(cyl(0.2, 0.25, 0.3, 9), '#94623a', [0, 0.15, 0]), part(cyl(0.205, 0.205, 0.03, 9), '#f0cf9a', [0, 0.31, 0]), part(cyl(0.13, 0.13, 0.034, 9), '#d9a968', [0, 0.311, 0]), part(cyl(0.07, 0.07, 0.038, 8), '#f0cf9a', [0, 0.312, 0]),
      part(cyl(0.035, 0.05, 0.14, 6), '#fff6e6', [0.3, 0.07, 0.12]), part(new T.SphereGeometry(0.1, 8, 4, 0, TAU, 0, hp), '#ff8a3d', [0.3, 0.12, 0.12]), part(cyl(0.03, 0.04, 0.09, 6), '#fff6e6', [0.4, 0.045, 0.2]), part(new T.SphereGeometry(0.07, 8, 4, 0, TAU, 0, hp), '#ff8a3d', [0.4, 0.08, 0.2])];
    [[0.2, 0.14], [-0.22, 0.1], [0.02, 0.24]].forEach(function (q) { P.stump.push(part(cone(0.09, 0.2, 5), '#7f5230', [q[0], 0.06, q[1]], [q[1] * 2, 0, -q[0] * 2])); });
    P.rock = [part(ico(0.26, 0), '#a9b1bc', [0, 0.15, 0], [0.3, 0.4, 0], [1.25, 0.95, 1]), part(ico(0.17, 0), '#c3cad3', [0.27, 0.09, 0.1], [0, 0.7, 0.3], [1.1, 0.9, 1]), part(ico(0.11, 0), '#929ba8', [-0.29, 0.06, 0.12]), part(ico(0.15, 0), '#7cc257', [-0.05, 0.34, 0], null, [1.35, 0.4, 1])];
    P.tulip = [part(cone(0.1, 0.12, 5), '#3f9f45', [0, 0.05, 0])];
    [[-0.26, 0.3, 0.02, '#ff5d73'], [-0.12, 0.4, -0.05, '#ffd23d'], [0.02, 0.31, 0.08, '#ff8ad0'], [0.15, 0.42, -0.02, '#ff5d73'], [0.29, 0.29, 0.05, '#ffffff']].forEach(function (q) {
      P.tulip.push(part(cyl(0.013, 0.016, q[1], 5), '#3f9f45', [q[0], q[1] / 2, q[2]]), part(cyl(0.075, 0.035, 0.1, 6), q[3], [q[0], q[1] + 0.03, q[2]]), part(cone(0.04, 0.07, 4), q[3], [q[0] - 0.036, q[1] + 0.1, q[2]]), part(cone(0.04, 0.07, 4), q[3], [q[0] + 0.036, q[1] + 0.1, q[2]]),
        part(ico(0.05, 0), '#58b865', [q[0] + 0.045, q[1] * 0.4, q[2] + 0.02], [0, 0, -0.5], [0.45, 2, 0.4])); });
    function shrub(c, dot) {
      var Q = [part(ico(0.27, 1), c[0], [0, 0.2, 0], null, [1.15, 0.95, 1]), part(ico(0.2, 1), c[1], [0.31, 0.15, 0.05], null, [1.1, 0.9, 1]), part(ico(0.2, 1), c[2], [-0.31, 0.16, 0.02], null, [1.1, 0.9, 1])];
      [[0.05, 0.36, 0.2], [-0.13, 0.27, 0.25], [0.18, 0.22, 0.25], [0.36, 0.26, 0.19], [-0.34, 0.27, 0.19], [-0.44, 0.14, 0.15], [0.02, 0.13, 0.28]].forEach(function (q, n) { Q.push(part(ico(0.042, 0), dot[n % dot.length], q)); });
      return Q;
    }
    P.bush2 = shrub(['#4fae5c', '#67c06c', '#3f9c4e'], ['#ffffff', '#ffb3d1']); P.bushA = shrub(['#e88a3a', '#f4a94e', '#cf6a2e'], ['#ffe27a', '#c73a34']);
    P.bushS = shrub(['#4a9f88', '#5bb09a', '#3f8f7a'], ['#ff4f55']).concat([part(ico(0.2, 1), '#ffffff', [0, 0.4, 0], null, [1.25, 0.42, 1]), part(ico(0.15, 1), '#ffffff', [0.32, 0.31, 0.04], null, [1.2, 0.4, 1]), part(ico(0.15, 1), '#ffffff', [-0.32, 0.32, 0], null, [1.2, 0.4, 1])]);
    P.planter = [part(box(0.9, 0.2, 0.32), '#c98d4f', [0, 0.1, 0]), part(box(0.96, 0.05, 0.38), '#e3ad6d', [0, 0.21, 0])];
    for (i = 0; i < 5; i++) P.planter.push(part(ico(0.13, 0), i % 2 ? '#67c06c' : '#4fae5c', [-0.34 + i * 0.17, 0.28, 0]), part(ico(0.055, 0), ['#ff5d73', '#ffd23d', '#ffffff'][i % 3], [-0.34 + i * 0.17, 0.4, 0.06]));
    P.fern = [];
    for (i = 0; i < 9; i++) { var fa = i / 9 * TAU, fu = 0.75 + (i % 3) * 0.35; P.fern.push(part(ico(0.1, 0), ['#4fbf62', '#2f9e50', '#7ad872'][i % 3], [Math.cos(fa) * 0.2, 0.07 + fu * 0.16, Math.sin(fa) * 0.2], along(Math.cos(fa), fu, Math.sin(fa)), [0.8, 2.7, 0.3])); }
    P.fern.push(part(ico(0.075, 0), '#ff6fa3', [0.03, 0.42, 0.05]), part(ico(0.04, 0), '#ffd23d', [0.03, 0.45, 0.11]));
    /* переезд: каменные ворота тоннеля, холм над ними и столбик с лампами под козырьками */
    P.tunnel = [part(cyl(0.72, 0.72, 0.04, 14), '#2b2533', [0, 0.95, -0.3], [hp, 0, 0]), part(box(1.44, 0.95, 0.04), '#2b2533', [0, 0.47, -0.3])];
    for (i = 0; i < 9; i++) P.tunnel.push(part(box(0.3, 0.27, 0.6), i % 2 ? '#b9c1cc' : '#9da6b3', [Math.cos(i * hp / 4) * 0.84, 0.95 + Math.sin(i * hp / 4) * 0.84, -0.1], [0, 0, i * hp / 4]));
    for (i = 0; i < 6; i++) P.tunnel.push(part(box(0.32, 0.29, 0.62), i % 4 && i % 4 < 3 ? '#9da6b3' : '#b9c1cc', [i % 2 ? 0.85 : -0.85, 0.14 + (i >> 1) * 0.29, -0.1]));
    P.mound = [part(ico(1, 1), '#ffffff', [0, 0.15, -1.9], null, [2.15, 2.25, 1.62]), part(ico(1, 1), '#eef5e8', [1.35, 0, -1.8], null, [1.2, 1.3, 1.25]), part(ico(1, 1), '#eef5e8', [-1.4, 0, -1.9], null, [1.15, 1.05, 1.2])];
    P.signal = [part(box(0.72, 0.36, 0.08), '#39404d', [0, 1.12, 0]), part(cyl(0.09, 0.12, 0.08, 8), '#39404d', [0, 0.04, 0])];
    for (i = 0; i < 7; i++) P.signal.push(part(cyl(0.05, 0.05, 0.2, 8), i % 2 ? '#ffffff' : '#e63946', [0, 0.16 + i * 0.2, -0.05]));
    for (i = -1; i <= 1; i += 2) P.signal.push(part(cyl(0.12, 0.12, 0.05, 10), '#6d2830', [i * 0.17, 1.12, 0.04], [hp, 0, 0]), part(box(0.28, 0.04, 0.2), '#39404d', [i * 0.17, 1.27, 0.12]), part(box(0.8, 0.12, 0.05), '#ffffff', [0, 1.55, 0.02 + i * 0.02], [0, 0, i * 0.6]));
    P.fir2 = [part(cyl(0.08, 0.1, 0.24, 6), '#7a4f35', [0, 0.12, 0]), part(cone(0.52, 0.5, 8), '#3f8f7a', [0, 0.42, 0]), part(cone(0.4, 0.44, 8), '#4a9f88', [0, 0.68, 0]), part(cone(0.28, 0.36, 8), '#55ab93', [0, 0.92, 0]), part(cone(0.18, 0.23, 8), '#ffffff', [0, 1.0, 0]), part(ico(0.13, 1), '#ffffff', [0.26, 0.6, 0.27], null, [1.3, 0.5, 1]), part(ico(0.13, 1), '#ffffff', [-0.24, 0.33, 0.4], null, [1.5, 0.5, 1]), part(ico(0.11, 1), '#ffffff', [0.38, 0.32, 0.26], null, [1.3, 0.5, 1])];
  }
  /* поставить объёмный реквизит: kind — ключ модели, h — высота в единицах */
  function p3(kind, x, z, h, sway, ry, y, col) {
    var im = M.p3[kind]; if (!im || n3[kind] >= P3N[kind]) return 0;
    var sc = h / BH[kind];
    if (col) { _c.set(col); im.setColorAt(n3[kind], _c); }
    put(im, n3[kind]++, x, y || 0, z, sc, sc, sc, sway || 0, ry || 0);
    if (kind === 'mill') p3('sail', x + Math.sin(ry || 0) * 0.68 * sc, z + Math.cos(ry || 0) * 0.68 * sc, sc, -T * 0.7 , ry, 1.44 * sc);   // крылья крутятся
    return sc;
  }
  /* то же с креном вокруг своей продольной оси: сначала rx, потом rz, потом разворот ry */
  function p3turn(kind, x, y, z, h, rx, ry, rz) {
    var im = M.p3[kind]; if (!im || n3[kind] >= P3N[kind]) return;
    var sc = h / BH[kind];
    _e.set(rx, ry, rz, 'YZX'); _q.setFromEuler(_e); _e.order = 'XYZ';
    im.setMatrixAt(n3[kind]++, _m.compose(_p.set(x, y, z), _q, _s.set(sc, sc, sc)));
  }
  function p3fly(kind, x, y, z, h, ry, rz, a) {      // летун с двумя крыльями: a — подъём крыла, рад
    p3turn(kind, x, y, z, h, 0, ry, rz);
    p3turn(kind + 'W', x, y, z, h, -a, ry, rz); p3turn(kind + 'W', x, y, z, h, a - Math.PI, ry, rz);
  }
  var TOWER = ['#ffffff', '#ffe9a8', '#d6e6ff', '#ffd3dc', '#d2f5d8'];   // дома-башни: оттенок по номеру места
  function p3done() { for (var k in M.p3) { done(M.p3[k], n3[k] || 0); n3[k] = 0; } }
  function p3fence(x, z, h, n) {          // забор — сквозные секции встык, без щелей
    var sc = h / BH.fence;
    for (var k = 0; k < n; k++) p3('fence', x + (k - (n - 1) / 2) * sc * 0.99, z, h);
  }

  /* Звезда-награда: гранёная жёлтая на тёмно-янтарной подложке чуть больше неё — кромка держит силуэт на любом фоне. */
  function starParts() {
    function star(R1, r1, depth, bev) {
      var s = new TT.Shape(), i, a, r;
      for (i = 0; i < 10; i++) { a = Math.PI / 2 + i * Math.PI / 5; r = i % 2 ? r1 : R1; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
      return new TT.ExtrudeGeometry(s, { depth: depth, bevelEnabled: true, bevelThickness: bev, bevelSize: 0.035, bevelSegments: 1 });
    }
    return [part(star(0.38, 0.185, 0.07, 0.02), '#a85a00', [0, 0, -0.09]), part(star(0.31, 0.145, 0.06, 0.07), '#ffd92e', [0, 0, 0])];
  }

  /* ── предметы на дороге: трамплины, платформы, звёзды, ямы, лужи, тени; пулы спрайтов ── */
  var bbGeoB, bbGeoM;
  function buildObjs() {
    var T = TT;
    /* Трамплин: клин 1×1×1 (подъём слева направо), на скате — полосы; масштаб экземпляра — w, h, ширина. */
    var sh = new T.Shape(); sh.moveTo(0, 0); sh.lineTo(1, 0); sh.lineTo(1, 1); sh.lineTo(0, 0);
    var wedge = new T.ExtrudeGeometry(sh, { depth: 1, bevelEnabled: false }); wedge.translate(0, 0, -0.5);
    var rp = [part(wedge, '#ffb703', null, null, null, function (x, y, z) {
      return Math.abs(z) > 0.49 ? '#e07b22' : x > 0.99 ? '#c96f1e' : y < 0.01 ? '#7a4a20' : '#ffb703'; })];
    for (var i = 1; i < 5; i++) rp.push(part(box(0.07, 0.012, 0.96), '#e63946', [i / 5, i / 5 + 0.006, 0], [0, 0, Math.PI / 4], [1.41, 1, 1]));
    M.ramp = inst(6, merge(rp), mats.v, true); M.ramp.castShadow = false;
    /* Платформа — цельный земляной блок от дороги до верха (верх ровно o.h): слои грунта,
       камешки, травяная шапка с напуском и свесами. Модель 1×1×1, низ в 0, верх в 1. */
    var pl = [part(box(1, 0.32, 1), '#7a4a2a', [0, 0.16, 0]), part(box(1, 0.3, 1), '#8d5a33', [0, 0.47, 0]),
              part(box(1, 0.26, 1), '#a8703f', [0, 0.75, 0]),
              part(box(1.05, 0.13, 1.06), '#78c850', [0, 0.935, 0], null, null, function (x, y) { return y > 0.99 ? '#8ad85e' : '#5fae43'; })];
    /* свесы травы — неровные капли: разный шаг, ширина и длина, скруглённые снизу (ящики читались как зубцы стены) */
    for (var dxp = -0.5; dxp < 0.47; ) {
      var dw = 0.03 + hash(dxp * 91) * 0.04, dl = 0.04 + hash(dxp * 37 + 5) * 0.11;
      dxp += dw + 0.01 + hash(dxp * 53 + 2) * 0.05;
      if (dxp > 0.49) break;
      pl.push(part(ico(1, 1), hash(dxp * 17) > 0.5 ? '#5fae43' : '#54a03c', [dxp, 0.875 - dl * 0.5, 0.515 + hash(dxp * 13) * 0.01], null, [dw, dl * 0.5 + 0.035, 0.022]));
      dxp += dw;
    }
    for (i = 0; i < 6; i++) pl.push(part(ico(0.05, 0), i % 2 ? '#5e3a22' : '#c49061', [-0.4 + i * 0.16 + hash(i * 3) * 0.05, 0.12 + hash(i * 5) * 0.55, 0.5]));
    M.plat = inst(6, merge(pl), mats.v, true);
    M.post = inst(24, merge([part(cyl(0.07, 0.08, 1, 6), '#8a5a28', [0, 0.5, 0])]), mats.v);
    /* Звезда — главная награда: настоящая объёмная, золотая, крутится. */
    M.star = inst(28, merge(starParts()), mats.star);
    var cg = new T.CircleGeometry(1, 18); cg.rotateX(-Math.PI / 2);
    M.blob = inst(64, cg, mats.blob); M.blob.renderOrder = 1;
    /* Лужа: неровный гранёный контур, мокрая кромка, вода гранями двух тонов и светлые блики неба. */
    function pool0(k, y, n, sd, x, z, sz) {
      var v = [], a, r, p = []; for (var q = 0; q < n; q++) { a = q / n * TAU; r = k * (0.9 + 0.1 * Math.sin(a * 2 + sd) + 0.09 * Math.sin(a * 3 + sd * 2.3) + 0.05 * hash(q + sd)); p.push([x + Math.cos(a) * r, z + Math.sin(a) * r * (sz || 1)]); }
      for (q = 0; q < n; q++) { var e = p[(q + 1) % n]; v.push(x, y, z, e[0], y, e[1], p[q][0], y, p[q][1]); }
      var gg = new T.BufferGeometry(); gg.setAttribute('position', new T.BufferAttribute(new Float32Array(v), 3)); return gg;
    }
    function wet(x, y, z) { return hash(Math.round(x * 9) + Math.round(z * 9) * 5) > 0.5 ? '#2784cc' : '#3695da'; }
    M.pud = inst(6, merge([part(pool0(1.12, 0.004, 15, 1, 0, 0), '#2a5486'), part(pool0(1, 0.01, 15, 1, 0, 0), '#2784cc', null, null, null, wet), part(pool0(0.62, 0.016, 11, 1.6, 0.06, -0.06), '#4fafe8'),
      part(pool0(0.26, 0.022, 8, 3, -0.34, -0.3, 0.4), '#d4f0ff'), part(pool0(0.1, 0.022, 6, 2, 0.02, -0.42, 0.5), '#d4f0ff')]), mats.puddle);
    /* Яма — настоящая выемка: стенки слоями земли, как у платформы, и тёплое дно с камешками. Ширина 1, верх на уровне дороги. */
    var pt = [part(box(1, 0.1, 5), '#6f4527', [0, PITD - 0.05, 0.6])], ly = ['#b67c48', '#9c6538', '#84522d', '#6f4527'];
    for (i = 0; i < 4; i++) { var lh = -(PITD + 0.12) / 4, yy = -0.12 - lh * (i + 0.5);
      pt.push(part(box(1.2, lh, 0.1), ly[i], [0, yy, ZB - 0.25]), part(box(0.1, lh, 5), ly[i], [-0.55, yy, 0.6]), part(box(0.1, lh, 5), ly[i], [0.55, yy, 0.6])); }
    for (i = 0; i < 9; i++) pt.push(part(ico(0.07, 0), i % 2 ? '#7a4a2a' : '#d0a070', i < 4 ? [-0.4 + i * 0.26, -0.3 - hash(i) * 0.55, ZB - 0.19] : [-0.42 + hash(i) * 0.84, PITD, ZB + 0.3 + (i - 4) * 0.5], null, i < 4 ? [1, 0.8, 0.4] : [1, 0.6, 1.4]));
    M.pit = inst(6, merge(pt), mats.toy, true);
    bbGeoB = new T.PlaneGeometry(1, 1); bbGeoB.translate(0, 0.5, 0);
    bbGeoM = new T.PlaneGeometry(1, 1);
    for (i = 0; i < 72; i++) {
      var bm = new T.Mesh(bbGeoB, new T.MeshBasicMaterial({ transparent: true, alphaTest: 0.06, side: T.DoubleSide }));
      bm.visible = false; bm.frustumCulled = false; scene.add(bm); pool.push(bm);
    }
    for (i = 0; i < 8; i++) {
      var gm = new T.Mesh(bbGeoM, new T.MeshBasicMaterial({ map: ctex.glow, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
      gm.visible = false; gm.frustumCulled = false; scene.add(gm); glows.push(gm);
    }
    var sph = ico(1, 1);
    for (i = 0; i < 6; i++) {
      var mm = new T.Mesh(sph, new T.MeshBasicMaterial({ color: 0xffffff }));
      mm.visible = false; mm.frustumCulled = false; scene.add(mm); misc.push(mm);
    }
    /* Пыль при посадке и искры звезды — одни Points на 32 точки, буферы на всю жизнь. */
    var pg = new T.BufferGeometry();
    pg.setAttribute('position', new T.BufferAttribute(new Float32Array(32 * 3), 3));
    pg.setAttribute('color', new T.BufferAttribute(new Float32Array(32 * 3), 3));
    M.pts = new T.Points(pg, new T.PointsMaterial({ size: 0.24, map: ctex.disc, vertexColors: true, transparent: true,
                                                    depthWrite: false, alphaTest: 0.02 }));
    M.pts.frustumCulled = false; scene.add(M.pts);
    M.puff = inst(72, merge([part(ico(1, 1), '#ffffff')]), mats.toy);
  }

  /* ── машинка: кузов и колёса — плоскости со спрайтами; тень — настоящая, от силуэта ── */
  var car3 = {};
  function carPlane(z) {
    var T = TT, mt = new T.MeshBasicMaterial({ transparent: true, alphaTest: 0.06, side: T.DoubleSide });
    var m = new T.Mesh(bbGeoM, mt);
    m.customDepthMaterial = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, alphaTest: 0.5, side: T.DoubleSide });
    m.castShadow = true; m.frustumCulled = false; m.position.z = z; m.renderOrder = 2;
    return m;
  }
  function buildCar() {
    car3.g = new TT.Group(); scene.add(car3.g);
    car3.body = carPlane(0.03); car3.t1 = carPlane(0); car3.t2 = carPlane(0);
    car3.g.add(car3.body); car3.g.add(car3.t1); car3.g.add(car3.t2);
    var bg = new TT.PlaneGeometry(1, 1); bg.translate(0.5, 0, 0); bg.rotateX(-Math.PI / 2);
    M.beam = mesh(bg, mats.beam); M.beam.renderOrder = 3;
  }
  function setMap(mesh0, im) {
    var t = texOf(im), mt = mesh0.material;
    if (mt.map !== t) { mt.map = t; if (!mt.__had) { mt.needsUpdate = true; mt.__had = 1; }
                        if (mesh0.customDepthMaterial) { mesh0.customDepthMaterial.map = t; mesh0.customDepthMaterial.needsUpdate = true; } }
  }

  /* ════════ Кадр ════════ */
  function Zd(y2d) { return (y2d - GY) * u * 2.9; }   // глубина из 2D: обочина (roadTop) ≈ дальний край асфальта
  function X(x) { return (x - carX) * u; }

  /* Спрайт-плоскость: якорь низ-центр (или центр при mid), как spr() в 2D. */
  function bb(name, x, y, z, h, o) {
    var im = imgOf(name);
    if (!ok(im) || bbN >= pool.length) return 0;
    var m = pool[bbN++], w = iw(im) * (h / ih(im));
    setMap(m, im);
    m.geometry = (o && o.mid) ? bbGeoM : bbGeoB;
    m.position.set(x, y - (o && o.dy ? o.dy * u : 0), z);
    m.rotation.set(0, 0, o && o.rot ? -o.rot : 0);
    m.scale.set(w * (o && o.sx ? o.sx : 1), h * (o && o.sy ? o.sy : 1), 1);
    m.material.opacity = o && o.alpha != null ? o.alpha : 1;
    m.material.color.setRGB(tint, tint, tintB);
    m.visible = true;
    return w;
  }
  function bbTex(t, x, y, z, w, h, mid) {
    if (bbN >= pool.length) return;
    var m = pool[bbN++], mt = m.material;
    if (mt.map !== t) { mt.map = t; if (!mt.__had) { mt.needsUpdate = true; mt.__had = 1; } }
    m.geometry = mid ? bbGeoM : bbGeoB;
    m.position.set(x, y, z); m.rotation.set(0, 0, 0); m.scale.set(w, h, 1);
    mt.opacity = 1; mt.color.setRGB(tint, tint, tintB); m.visible = true;
  }
  function glow(x, y, z, r, op) {
    if (glN >= glows.length) return;
    var m = glows[glN++]; m.position.set(x, y, z); m.scale.set(r * 2, r * 2, 1); m.material.opacity = op; m.visible = true;
  }
  function lamp(x, y, z, r, hex, k) {
    if (miN >= misc.length) return;
    var m = misc[miN++]; m.position.set(x, y, z); m.scale.set(r, r, r);
    m.material.color.set(hex); if (k != null) m.material.color.multiplyScalar(k); m.visible = true;
  }
  var nB = 0;
  function blob(x, z, rx, rz, y) { if (nB < 64) put(M.blob, nB++, x, y || 0.012, z, rx, 1, rz); }

  var lessonHide = false;
  function hidden(o) { return lessonHide && o !== les.obj && LESSON_HIDE[o.t]; }

  function updObjs() {
    var nS = 0, nR = 0, nP = 0, nPo = 0, nPt = 0, nPd = 0, k; M.slope.count = 0;
    var xmin = (-CARX - 500 * S) * u, xmax = (W - CARX + 600 * S) * u, zO = -0.15;
    lessonHide = state === 'lesson';
    for (var i = 0; i < objs.length; i++) {
      var o = objs[i], x = X(o.x);
      if (o.t === 'ramp' || o.t === 'plat') { if (x + o.w * u < xmin || x > xmax) continue; }
      else if (x < xmin || x > xmax) continue;
      if (hidden(o)) continue;
      var t = o.t;
      if (t === 'ramp') {
        if (nR < 6) put(M.ramp, nR++, x, 0, -0.1, o.w * u, o.h * u, 2.6);
      } else if (t === 'plat') {
        /* Платформа целиком ЗА плоскостью игры: машинка под ней проезжает спереди, а не сквозь
           опоры (в 2D платформа тоже рисуется до машинки); на ней — стоит у самой кромки. */
        var pw = o.w * u + 0.12 * 100 * S * u;
        if (nP < 6) put(M.plat, nP++, x + o.w * u / 2, 0, -0.82, pw, o.h * u, 1.6);
      } else if (t === 'star') {
        var sb = Math.sin(o.ph * 2.4) * 10 * S;
        if (nS < 28) put(M.star, nS++, x, (o.y + sb) * u, zO, 1.05 * S * u * 100, 1.05 * S * u * 100, 1.05 * S * u * 100,
                         Math.sin(o.ph * 1.7) * 0.12, Math.sin(T * 1.8 + (o.ph || 0)) * 0.61);      // лицом к зрителю, ±35°: полный оборот ребром читался жёлтым столбиком
        blob(x, zO, 0.22, 0.12);
        o.__p3 = frameId; trackStar(o, x, (o.y + sb) * u);
      } else if (t === 'fuel') {
        var fy = o.y + Math.sin(o.ph * 2.2) * 8 * S;
        if (o.help) {                                              // канистра-помощница крупнее обычной; заливая, наклоняется носиком к машинке
          var hh3 = 0.61 * TRUCK, pk = o.pour > 0 ? 1 - o.pour / EMPTY.pour : 0, tp = clamp((pk - 0.22) * 4, 0, 1), sz3 = clamp((1 - pk) * 8, 0, 1);
          fy = (fy - 46 * S) * u; if (pk <= 0) glow(x, fy + hh3 * 0.5, zO - 0.05, 0.85, 0.55);
          p3turn('can', x + tp * 0.25, fy, pk > 0 ? 0.5 : 0, hh3 * sz3, tp * 1.9, -Math.PI / 2 + (1 - tp) * Math.sin(T * 1.6) * 0.2, 0);
          if (pk <= 0) blob(x, 0, 0.42, 0.2);
          continue;
        }
        glow(x, (fy - 12 * S) * u, zO - 0.05, (54 * S + Math.sin(o.ph * 3) * 4 * S) * u, 0.55);
        p3('can', x, zO, 0.42 * TRUCK, Math.sin(o.ph * 1.4) * 0.08, -Math.PI / 2 + Math.sin(o.ph * 0.9) * 0.25, (fy - 46 * S) * u);      // только вид: зона сбора — в 13-physics
        blob(x, zO, 0.28, 0.15);
      } else if (t === 'balloon') {
        var by = o.y + Math.sin(o.ph * 1.6) * 16 * S;
        p3('balloon3', x, zO, 84 * S * u, Math.sin(o.ph * 1.1) * 0.12, o.ph, (by - 42 * S) * u);
      } else if (t === 'cone') {
        blob(x, zO, 0.22, 0.14);
        p3('cone3', x, zO, 44 * S * u, o.rot || 0, 0.3, (o.y || 0) * u);
      } else if (t === 'puddle') {
        if (nPd < 6) put(M.pud, nPd++, x, 0.004, 0.45, o.w * 0.52 * u, 1, 0.68);
      } else if (t === 'pit') {
        if (nPt < 6) put(M.pit, nPt++, x, 0, 0, o.w * u, 1, 1);
        /* Из ямы выглядывает монстрик — тот же, что бегает по дороге. Не перепрыгнули — весело выскакивает ЗА машинкой, лица героя не закрывая. */
        var up = o.bite > 0 ? Math.sin(clamp((1.1 - o.bite) / 0.9, 0, 1) * Math.PI) : 0, mk = 'mon_' + 'abc'[Math.floor(hash(Math.round(o.x / 7)) * 3)];
        p3(mk, x + (0.2 + up * 0.5) * o.w * u, -1.15, 0.6 * TRUCK, Math.sin(T * 3) * 0.05, -hpi + 0.35, -1.14 + Math.sin((o.ph || 0) * 2.2) * 0.08 + up * 1.82);
      } else if (t === 'bird') {
        p3fly('bird', x, Y(o.y + Math.sin((o.ph || 0) * 7) * 8 * S), -1, 0.88, FLY_RY, 0.1, 0.72 + Math.sin(T * 9 + (o.ph || 0)) * 0.45);
      } else if (t === 'plane') {
        var sk6 = ez(1.5 - Math.abs(CARX + x * 100 * S / depthK(-2) - W * sunX) / (0.14 * W));      // лицо солнца облетает снизу
        var ply = Y(o.y + Math.max(0, H * 0.29 - o.y) * sk6 + Math.sin((o.ph || 0) * 1.6) * 7 * S), nose = 0.8 * 1.05;
        p3turn('plane', x, ply, -2, 1.05, 0.22, FLY_RY, 0.06);
        p3turn('planeW', x + Math.cos(FLY_RY) * nose, ply + 0.05, -2 - Math.sin(FLY_RY) * nose, 1.05, T * 14, FLY_RY, 0.06);
      } else if (t === 'flower') {
        p3('flower', x, Zd(roadTop() - 8 * S), 82 * S * u, Math.sin(T * 1.7 + (o.ph || 0)) * 0.06, Math.sin(T * 0.8) * 0.15);
      } else if (t === 'apple') {
        p3('apple', x, zO, 66 * S * u, 0, Math.sin(T * 1.5 + (o.ph || 0)) * 0.5, (o.y - 30 * S + Math.sin((o.ph || 0) * 2.4 + T * 2) * 8 * S) * u);
        blob(x, zO, 0.24, 0.12);
      } else if (t === 'coin') {
        if (o.got) continue;
        p3('coin', x, zO, 60 * S * u, 0, T * 2.4 + (o.ph || 0), (o.y - 30 * S + Math.sin((o.ph || 0) * 2.2 + T * 2.4) * 7 * S) * u);
        blob(x, zO, 0.22, 0.12);
      } else if (t === 'ball') {
        var bh = ballH(o), bk = clamp(1 - bh / (70 * S), 0.35, 1);
        blob(x, zO, 0.26 * bk, 0.14 * bk);
        p3('ball3', x, zO, 58 * S * u, -T * 3, 0.4, (bh + 25 * S) * u);
      } else if (t === 'hedgehog') {
        var zh = Zd(roadTop() - 6 * S); blob(x, zh, 0.3, 0.14);              // идёт влево: туда и нос
        p3('hedgehog', x, zh, 52 * S * u, Math.sin(T * 7 + (o.ph || 0)) * 0.04, P3.zooYaw - 0.1, Math.abs(Math.sin(T * 7 + (o.ph || 0))) * 0.03);
      } else if (t === 'butterfly') {
        p3fly('fly', x, Y(o.y + Math.sin(T * 5) * 12 * S), -0.8, 0.82, FLY_RY, 0.35, 0.75 + Math.sin(T * 8 + (o.ph || 0)) * 0.45);
      } else if (t === 'rocket') {
        var zr = Zd(roadTop() - 6 * S) - 0.6;
        var rsc = 178 * S * u / BH.rocket, ry0 = (o.h || 0) * u + 0.15 * rsc;      // ракета стоит на столе, а не в нём
        if (!o.gone) { p3turn('pad', x, 0, zr, rsc * BH.pad, 0, 0.15, 0); blob(x, zr, 1.15 * rsc, 0.5); }
        p3('rocket', x, zr, 178 * S * u, (o.h || 0) > 0 ? -0.06 : 0, 0.15, ry0);
        if ((o.h || 0) > 0) { p3('flame', x, zr, rsc * (1 + Math.sin(T * 14) * 0.12), -0.06, 0, ry0 + 0.15 * rsc); glow(x, ry0 - 0.2, zr + 0.05, 0.9, 0.8); }
      } else if (t === 'rail') {
        rail(o, x);
      } else if (t === 'prop') {
        var zp = Zd(roadTop() - 10 * S) - 0.2, phh = (PROP_H[o.kind] || 130) * S * u;
        if (o.kind === 'fence') { p3fence(x, zp, phh * 1.6, 4); continue; }
        if (o.__v === undefined) o.__v = o.ph || 0;   // вид дома и дерева — один на предмет: ph растёт каждый кадр, и дом на уроке мелькал разными домами
        var k3d = k3of(o.kind) || 'bush', sd = o.__v;
        if (k3d === 'house' || k3d === 'tree') { k3d = vary(k3d, Math.round(sd * 100)); if (k3d === 'tent') k3d = 'adobe'; }      // слово «дом» — всегда дом с дверью и окном
        if (faced(k3d)) x += shift3(o, x, zp, 0.6);
              // объёмная версия: крупнее спрайта, живое покачивается
        var sc3 = p3(k3d, x, zp, VIEW3[k3d] || H3[k3d] ? (VIEW3[k3d] || H3[k3d] * 0.49) * TRUCK * depthK(zp) : phh * (k3d === 'daisy' ? 2.2 : AUTO[k3d] ? 1.25 : 1.45),
                     STILL[k3d] || AUTO[k3d] ? 0 : Math.sin(T * (ZOO[k3d] ? 1.6 : 1.3) + sd) * (ZOO[k3d] ? 0.03 : 0.025),
                     ZOO[k3d] ? P3.zooYaw : yaw3(k3d, Math.round(sd * 100)), 0, k3d === 'tower' ? TOWER[Math.floor(sd * 7) % 5] : null);
        if (k3d !== 'daisy') blob(x, zp, BR3(k3d) * sc3, 0.32);
      } else if (t === 'traffic') {
        var zt = Zd(roadTop() + 30 * S), kT = AUTO[o.kind] ? o.kind : 'car_red', thh = (PROP_H[kT] || 118) * S * (kT === 'car_red' ? 1.2 : 1.0) * u;
        var tsc = p3(kT, x, zt, thh, Math.sin(T * 6 + (o.ph || 0)) * 0.008, AUTO_RY, Math.abs(Math.sin(T * 6 + (o.ph || 0))) * 1.6 * S * u);
        blob(x, zt, BR[kT] * tsc * 0.95, 0.3);
      } else if (t === 'cloudy') {
        bb('cloud', x, Y(o.y), -3, 110 * S * u, { mid: true });
      } else if (t === 'bucket') {
        var b2 = Math.sin((o.ph || 0) * 2.4) * 7 * S;
        var bsc = 66 * S * u / 0.66, bry = Math.sin(T * 1.2) * 0.25;                // ведро и краска цвета, в который перекрасит
        p3turn('bucket', x, (b2 + 8 * S) * u, zO, bsc * BH.bucket, 0, bry, 0);
        p3('paint', x, zO, bsc, 0, bry, (b2 + 8 * S) * u, o.col.c);
        blob(x, zO, 0.35, 0.16);
      } else if (t === 'mon') {
        var hop2 = Math.abs(Math.sin((o.ph || 0) * 5)) * 10 * S;
        blob(x, zO, 0.45 - hop2 * u, 0.19);                                             // бежит навстречу — влево, туда и лицом
        var duck = grounded ? 1 : 1 - clamp((1.3 - Math.abs(x)) * 3, 0, 1) * clamp(1 - carY * u / 1.1, 0, 0.45);      // машинка прямо над ним — пригибается, колёса не задевают
        p3((o.skin || 'monster_a').replace('ster', ''), x, zO, 0.6 * TRUCK * duck, 0, MON_RY + Math.sin((o.ph || 0) * 5) * 0.12, hop2 * 1.6 * u);
      } else if (t === 'tlight') {
        bbTex(o.green ? ctex.tlG : ctex.tlR, x, 0, -1.0, 0.64 * 100 * S * u, 2.7 * 100 * S * u, false);
        blob(x, -1.0, 0.18, 0.1);
      } else if (t === 'sheep') {
        var hop = Math.abs(Math.sin((o.ph || 0) * (o.run ? 9 : 2.2))) * (o.run ? 30 : 5) * S;
        blob(x, -0.3, 0.42, 0.16);
        p3('sheep', x, -0.3, VIEW3.sheep * TRUCK, o.run ? Math.sin(o.ph * 9) * 0.12 : 0, o.run ? -0.6 : P3.zooYaw, hop * u);      // убегает вправо — туда и мордой
      } else if (t === 'arch') {
        p3('arch', x, -0.6, o.h * u);
      }
    }
    done(M.star, nS); done(M.ramp, nR); done(M.plat, nP); done(M.post, nPo);
    done(M.pit, nPt); done(M.pud, nPd); done(M.bar, barN);
  }
  /* во сколько раз поднять предмет на глубине z, чтобы на экране он был в долях трака */
  function depthK(z) { var D = cam.position.z || 12; return (D - z) / D; }
  function Y(y2d) { return (GY - y2d) * u; }
  function BR3(k) { return ZOO[k] || AUTO[k] || STILL[k] ? BR[k] * 0.9 : BR[k] * 0.6; }      // крона шире ствола — тень уже
  var FLY_RY = 3.7, MON_RY = 4.0, TRAIN_K = 92;                 // летуны летят влево, лицом чуть к зрителю; масштаб поезда

  /* Переезд. Состав выходит из тоннеля в холме за дорогой, пересекает её наискось, на ближней лужайке поворачивает к зрителю и
     съезжает по склону за нижний край кадра. q — доля пути рельсов: 0,05 — ворота тоннеля, 1,4 — кромка лужайки, 1,9 — уже за кадром. */
  var TUN = 0.05, CPL = 0.285;                     // ворота тоннеля; шаг сцепки
  function railY(z) { var d = z - 6.1; return (z > ZC ? 0.06 : 0) - (d < 0 ? 0 : d < 1 ? 0.35 * d * d : 0.7 * d - 0.35); }
  function railPt(x, q) {
    var t = Math.max(0, q - 0.55), b = Math.min(t, 0.4);
    return [x + 0.78 - 1.82 * Math.min(q, 0.55) - 1.82 * b + 1.65 * b * b - 0.5 * (t - b), -2.6 + 6.2 * q];
  }
  /* Где вагоны на картинке: сцепка постоянная (в игре шаг растёт к зрителю), ход ровный, а хвост уже на склоне, когда игра
     отпускает машинку (o.p ≈ 2): перед её носом вагоны не едут. Игра закончила переезд (o.done) — состав доезжает сам, пока не скроется. */
  function trainAt(o) {
    if (o.train) o.pT = T;
    var p = o.p + (T - (o.pT || 0)) * (o.hz || 1) / TUNE.trainPass, s = [], i;
    p = Math.min(p, 0.46) + 0.77 * clamp(p - 0.46, 0, 1.54) + 2.2 * Math.max(0, p - 2) - 0.5 * Math.max(0, 0.3 - p);
    for (i = 0; i <= (o.cars || 0); i++) s.push(p - i * CPL);
    return s;
  }
  function rail(o, x) {
    var q, k, a = railPt(x, TUN - 0.08), b, m, y0, dy, len, ang, rz, n = 0;
    for (q = TUN + 0.02; q < 2.05; q += 0.1) {      // звено: два рельса и две шпалы
      b = railPt(x, q); y0 = railY(a[1]); dy = railY(b[1]) - y0; m = Math.hypot(b[0] - a[0], b[1] - a[1]); len = Math.hypot(m, dy);
      ang = Math.atan2(a[1] - b[1], b[0] - a[0]); rz = Math.atan2(dy, m);
      for (k = -1; k <= 1; k += 2) bar('#8f98a6', (a[0] + b[0]) / 2 + Math.sin(ang) * k * 0.32, y0 + dy / 2 + 0.06, (a[1] + b[1]) / 2 + Math.cos(ang) * k * 0.32, len + 0.03, 0.07, 0.07, ang, rz);
      for (k = 0.25; k < 1; k += 0.5) bar('#7a5a3a', lerp(a[0], b[0], k), y0 + dy * k + 0.025, lerp(a[1], b[1], k), 0.16, 0.05, 0.95, ang, rz);
      a = b;
    }
    a = railPt(x, TUN); put(M.slope, M.slope.count++, x, 0, 0, 1, 1, 1); M.slope.instanceMatrix.needsUpdate = true;
    p3('mound', a[0], a[1], BH.mound, 0, -0.29, 0, mix(thRef.grass, '#1c3a2a', 0.1)); p3('tunnel', a[0], a[1], BH.tunnel, 0, -0.29);
    p3('signal', x + 1.95, -1.95, BH.signal, 0, -0.15); blob(x + 1.95, -1.95, 0.2, 0.1);
    if (!o.train && !o.done) return;
    var ph = Math.sin(T * 4.4), segs = trainAt(o);                      // лампы переезда — плавно, < 1 раза в секунду
    if (o.train) for (k = -1; k <= 1; k += 2) lamp(x + 1.95 + k * 0.17, 1.12, -1.87, 0.095, '#ff4b4b', 0.45 + 0.55 * clamp(k * ph * 0.5 + 0.5, 0, 1));
    for (k = segs.length - 1; k >= 0; k--) {
      q = segs[k]; if (q < -0.5 || q > 2) continue;                     // в холме не видно: ворота закрыты тьмой, она и прячет состав
      a = railPt(x, q - 0.1); b = railPt(x, q + 0.1); y0 = railY(a[1]); dy = railY(b[1]) - y0; m = k ? 'wagon' : 'train';
      p3(m, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, TRAIN_K * S * u * BH[m], Math.sin(T * 22 + k) * 0.008 + Math.atan2(dy, 1.25), Math.atan2(a[1] - b[1], b[0] - a[0]), y0 + dy / 2 + 0.06);
      if (q > 0.1 && b[1] < 6.2) blob((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.7, 0.6, railY(b[1]) + 0.012);
    }
  }
  var rails = [];                                  // переезды рядом: на рельсах и у тоннеля ничего не растёт
  function offRail(x, c, r) { for (var k = 0; k < rails.length; k++) if (Math.abs(rails[k] + c - x) < r) return false; return true; }

  /* ── звезда собрана: поп ×1.3 и искры (рядом с машинкой исчезла из objs) ── */
  var sCur = [], sPrev = [], sPop = [];
  for (var _i = 0; _i < 16; _i++) { sCur.push({ o: null, x: 0, y: 0 }); sPrev.push({ o: null, x: 0, y: 0 }); }
  for (_i = 0; _i < 4; _i++) sPop.push({ t: -1, x: 0, y: 0 });
  var sN = 0, sPrevN = 0;
  function trackStar(o, x, y) { if (sN < 16) { var s = sCur[sN++]; s.o = o; s.x = x; s.y = y; } }
  function checkStars(dt) {
    for (var i = 0; i < sPrevN; i++) {
      var s = sPrev[i];
      if (s.o && s.o.__p3 !== frameId && Math.abs(s.x) < 3) {
        for (var k = 0; k < 4; k++) if (sPop[k].t < 0) { sPop[k].t = 0; sPop[k].x = s.x; sPop[k].y = s.y; burst(s.x, s.y, 0, 8, '#ffd23d', 2.2, 0.5); break; }
      }
      s.o = null;
    }
    var sw = sPrev; sPrev = sCur; sCur = sw; sPrevN = sN; sN = 0;
  }
  function drawPops(dt, nS) {
    for (var k = 0; k < 4; k++) {
      var p = sPop[k]; if (p.t < 0) continue;
      p.t += dt;
      if (p.t > 0.3) { p.t = -1; continue; }
      var sc = p.t < 0.15 ? 1 + 0.3 * p.t / 0.15 : 1.3 * (1 - (p.t - 0.15) / 0.15);
      var z = 1.05 * S * u * 100 * sc;
      if (nS < 28) put(M.star, nS++, p.x, p.y, -0.15, z, z, z, 0, T * 9);
    }
    done(M.star, nS);
  }

  /* ── пыль и искры: 32 точки одним Points ── */
  var PT = [];
  for (_i = 0; _i < 32; _i++) PT.push({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, c: '#fff' });
  var ptI = 0;
  function burst(x, y, z, n, col, sp, life) {
    for (var i = 0; i < n; i++) {
      var p = PT[ptI = (ptI + 1) % 32], a = (i / n) * TAU + hash(i + T) * 0.6;
      p.life = p.max = life * (0.7 + hash(i * 3.1 + T) * 0.5); p.x = x; p.y = y; p.z = z;
      p.vx = Math.cos(a) * sp; p.vy = Math.abs(Math.sin(a)) * sp * 0.8 + 0.4; p.vz = (hash(i * 7.7) - 0.5) * sp * 0.6;
      p.g = col === '#ffd23d' ? 3 : 2.2; p.c = col;
    }
  }
  function updPts(dt) {
    var pa = M.pts.geometry.attributes.position, ca = M.pts.geometry.attributes.color;
    for (var i = 0; i < 32; i++) {
      var p = PT[i];
      if (p.life > 0) {
        p.life -= dt; p.vy -= p.g * dt; p.x += p.vx * dt; p.y = Math.max(0.02, p.y + p.vy * dt); p.z += p.vz * dt;
        p.vx *= 1 - dt * 2.5;
      }
      var a = clamp(p.life / p.max, 0, 1);
      pa.setXYZ(i, p.x, a > 0 ? p.y : -50, p.z);
      _c.set(p.c); ca.setXYZ(i, _c.r * tint, _c.g * tint, _c.b * tintB);
    }
    pa.needsUpdate = true; ca.needsUpdate = true;
  }

  /* Клубы дыма, пыли и краски — гранёные, как облака, и непрозрачные: тают не прозрачностью, а размером. Плоские круги 2D сквозь себя
     показывали машинку. Берём те же частицы (parts), z — вперёд к зрителю, чтобы клуб накрывал кузов, а не прятался в нём. */
  function updPuffs() {
    var n = 0;
    for (var i = 0; i < parts.length && n < 72; i++) {
      var p = parts[i]; if (p.kind !== 'puff' || p.land) continue;
      var a = clamp(p.life / p.max, 0, 1), z = p.z || 0.9, r = p.r * u * (a > 0.5 ? 1 : Math.sqrt(a * 2)) * (p.z ? 1 : Math.min(1, 0.3 + (p.max - p.life) * 9));
      _c.set(p.c); p.r0 = p.r0 || rnd(0, 6);
      for (var m = 0, mm = p.z ? 5 : 1; m < mm && n < 72; m++) {          // краска — россыпью мелких клубов вокруг кузова, глаза героя видны
        var an = p.r0 + m * 1.26, q = p.z ? r * 0.75 : 0, px = X(p.x) + Math.cos(an) * q, py = p.y * u + Math.sin(an) * q, rr = p.z ? r * (0.34 + 0.16 * hash(m + p.r0)) : r;
        if (p.z && Math.abs(px - 0.5) < 0.62 && Math.abs(py - carY * u - (car3.hero ? car3.hero.eyeY : 1.2)) < 0.45) continue;
        M.puff.setColorAt(n, _c); put(M.puff, n++, px, Math.max(py, rr * 0.5) + z * 0.2, z, rr * 1.1, rr * 0.95, rr, an, an);
      }
    }
    done(M.puff, n);
  }

  /* ── декор: полотно, бордюры, разметка, трава, ряды реквизита, дальний план, облака ── */
  /* грунт в срезе — свой у места: под снегом мёрзлый, в городе бетон, на Луне лиловый, на пляже песок; при смене места перетекает */
  var EARTH = { 'зима': '#8fa3bd', 'город': '#7d828d', 'космос': '#5a5186', 'пляж': '#c9a468', 'пустыня': '#bd8449' };
  function updGround(xw) {
    roadCut(); _c.set(EARTH[thRef.name] || '#a8703f'); mats.earth.color.lerp(_c, mats.earth.on ? 0.05 : 1); mats.earth.on = 1;
    var i, n = 0, sp = 0.5, i0 = Math.floor((xw - 30) / sp), i1 = Math.floor((xw + 50) / sp);
    var red = '#e63946';
    barN = 0;
    for (i = i0; i <= i1; i++) {
      var c1 = i * sp - xw, x, wc;
      if (!cut(c1, c1 + sp * 0.98)) continue;
      x = (cutA + cutB) / 2; wc = cutB - cutA;
      if (seen(x, ZF, 1) && offRail(x, -0.45, 0.72)) bar(i % 2 ? '#ffffff' : red, x, 0.02, (ZF + ZC) / 2, wc, 0.16, ZC - ZF);
      if (seen(x, ZB, 1) && offRail(x, 0.49, 0.72)) bar(i % 2 ? '#ffffff' : red, x, 0.02, ZB - 0.11, wc, 0.16, 0.22);      // дальний край виден шире ближнего
    }
    var dsp = 1.5;
    for (i = Math.floor((xw - 30) / dsp); i <= Math.floor((xw + 50) / dsp); i++) {
      var dx = i * dsp - xw; if (!cut(dx - 0.38, dx + 0.38)) continue;
      bar('#f4f4ee', (cutA + cutB) / 2, 0.004, 1.35, cutB - cutA, 0.01, 0.1);
    }
    n = 0;                                          // пучки травы на ближней и дальней обочине (на тротуаре города — нет)
    var paved = !!(thRef && thRef.props && thRef.props.indexOf('loc_tower') >= 0), space = inSpace();
    for (i = Math.floor((xw - 30) / 0.6); i <= Math.floor((xw + 60) / 0.6) && n < 160 && !space; i++) {      // в космосе трава не растёт
      var hx = hash(i);
      if (hx < 0.4) continue;
      var tx = i * 0.6 - xw + hx * 0.4, front = hash(i * 1.7) > 0.5;
      if (front && paved || !offRail(tx, front ? -0.75 : 0.69, front ? 1 : 2)) continue;
      _c.set(thRef ? thRef.grass : '#6ab04c'); _c.multiplyScalar(0.8 + hx * 0.3);
      M.tuft.setColorAt(n, _c);
      put(M.tuft, n++, tx, 0, front ? ZC + 0.2 + hash(i * 2.3) * (ZE - ZC - 0.5) : ZB - 0.5 - hash(i * 2.3) * 1.2, 1 + hx, 1 + hx, 1, 0, hx * 3);
    }
    done(M.tuft, n);
    var pr0 = thRef && thRef.props || [], green = /^(house|tree|bush|daisies|fence)$/;   // цветы — только в зелёных темах
    var flowers = !inDesert() && pr0.some(function (k) { return green.test(k); });
    var nearK = pr0.indexOf('loc_palm') >= 0 ? 'beach' : pr0.indexOf('loc_tower') >= 0 ? 'city' : pr0.indexOf('loc_fir') >= 0 ? 'winter' : space ? 'space' : inDesert() ? 'desert' : '';
    foreRow(xw);
    if (nearK) nearProps(nearK, xw);
    if (flowers) for (i = Math.floor((xw - 20) / 1.1); i <= Math.floor((xw + 40) / 1.1); i++) {   // ромашки на ближней обочине
      if (hash(i * 8.3) < 0.5 - Math.sin(i * 0.43) * 0.3) continue;                       // полянками, а не ровной строчкой
      var vx = i * 1.1 - xw + hash(i * 1.9) * 0.7;
      if (!seen(vx, ZC, 0.5) || !foreFree(vx, 0.85)) continue;
      p3('daisy', vx, ZC + 1.6 + hash(i * 6.1) * (ZE - ZC - 1.9), 0.4 + hash(i) * 0.1, Math.sin(T * 1.6 + i) * 0.05, (hash(i) - 0.5) * 0.6);
    }
    n = 0;                                          // камешки в срезе земли: без них торт плоский
    for (i = Math.floor((xw - 30) / 1.3); i <= Math.floor((xw + 50) / 1.3) && n < 40; i++) {
      var sx = i * 1.3 - xw + hash(i * 3.3) * 0.8, sy = -0.7 - hash(i * 5.7) * 1.4, ss = 0.2 + hash(i * 1.1) * 0.25; if (!offRail(sx, -1, 2.2)) continue;
      _c.copy(mats.earth.color).multiplyScalar(sy < -1.3 ? 0.45 : 0.78); M.stone.setColorAt(n, _c);
      put(M.stone, n++, sx, sy, ZE + 0.02, ss * 1.4, ss, ss, hash(i) * 2);
    }
    if (!flowers && nearK !== 'city') for (i = Math.floor((xw - 20) / 1.5); i <= Math.floor((xw + 40) / 1.5) && n < 80; i++) {   // без цветов (пляж, город, зима) — камушки и комья на обочине
      if (hash(i * 9.7) < 0.35) continue;
      var gx = i * 1.5 - xw + hash(i * 2.2) * 0.9, gs = 0.16 + hash(i * 4.9) * 0.22; if (!offRail(gx, -0.8, 1.2)) continue;
      _c.set(mix(thRef ? thRef.grass : '#6ab04c', '#2a2018', 0.12 + hash(i) * 0.2)); M.stone.setColorAt(n, _c);
      put(M.stone, n++, gx, 0.03, ZC + 0.8 + hash(i * 3.9) * (ZE - ZC - 1.1), gs * 1.3, gs * 0.8, gs * 3.2, 0, hash(i) * 3);
    }
    done(M.stone, n);
  }
  /* ближний план тем без цветов — та же плотность, что у ромашек; в городе полоса — тротуар со швами плиток */
  /* ПЕРЕДНИЙ ПЛАН: крупные предметы места у самого зрителя — редко и невысоко, дорогу и кнопки не закрывают. Стоят ближе дороги,
     поэтому сами едут быстрее неё. FORE — кто где растёт, рядом — рост в единицах. */
  var FORE = {
    'деревня': ['bush2', 0.56, 'stump', 0.44, 'tulip', 0.52, 'rock', 0.4, 'mushroom', 0.46],
    'луг':     ['tulip', 0.54, 'bush2', 0.56, 'mushroom', 0.48, 'tulip', 0.5, 'rock', 0.4],
    'закат':   ['bushA', 0.56, 'mushroom', 0.5, 'stump', 0.46, 'rock', 0.4],
    'джунгли': ['fern', 0.6, 'mushroom', 0.46, 'fern', 0.5, 'rock', 0.42, 'tulip', 0.5],
    'город':   ['planter', 0.48, 'bench', 0.5, 'planter', 0.48, 'hydrant', 0.46],
    'пляж':    ['shell', 0.2, 'palmlet', 0.62, 'starfish', 0.11, 'umbrella2', 0, 'rock', 0.36],
    'зима':    ['bushS', 0.52, 'drift', 0.34, 'stump', 0.4, 'fir', 0.72],
    'пустыня': ['cactus', 0.62, 'rock', 0.4, 'mesa', 0.4, 'dry', 0.4],
    'космос':  ['crystal', 0.58, 'crater', 0.1, 'moon', 0.42]
  };
  var foreX = [];                                                  // где они стоят: мелочь обочины рядом не ставим, чтобы не слипалась
  function foreFree(x, r) { if (!offRail(x, -0.8, r + 0.3)) return false; for (var k = 0; k < foreX.length; k++) if (Math.abs(foreX[k] - x) < r) return false; return true; }
  function foreRow(xw) {
    foreX.length = 0;
    var F = FORE[thRef && thRef.name], sp = 2.9; if (!F) return;
    for (var i = Math.floor((xw - 14) / sp); i <= Math.floor((xw + 24) / sp); i++) {
      if (hash(i * 3.9 + 0.5) < 0.26 || thin(i, i * sp)) continue;
      var n = F.length / 2, q = (((i % n) + n) % n + Math.floor(hash(Math.floor(i / n) * 7.1) * n)) % n * 2, h = F[q + 1];
      var x = i * sp - xw + hash(i * 2.3) * 1.5, z = ZE - 0.45 - hash(i * 5.9) * 1.1;
      if (!h || !offRail(x, -0.8, 1.7)) continue;
      foreX.push(x); if (!seen(x, z, 0.8)) continue;
      h *= 1.02 + hash(i * 1.7) * 0.28;
      var sc = p3(F[q], x, z, h, F[q] === 'tulip' || F[q] === 'palmlet' || F[q] === 'fern' ? Math.sin(T * 1.5 + i) * 0.04 : 0, (hash(i) - 0.5) * 0.9, 0.06);
      if (F[q] !== 'crater' && F[q] !== 'starfish') blob(x, z, BR[F[q]] * sc * 0.95, 0.2, 0.075);
    }
  }
  function nearProps(k, xw) {
    var i, GT = 0.06;                         // верх травяной полосы: она на 6 см выше полотна
    for (i = Math.floor((xw - 20) / 1.1); i <= Math.floor((xw + 40) / 1.1); i++) {
      if (hash(i * 8.3) < (k === 'beach' ? 0.285 : 0.45) || thin(i, i * 1.1)) continue;
      var vx = i * 1.1 - xw + hash(i * 1.9) * 0.7, vz = ZC + 1.6 + hash(i * 6.1) * (ZE - ZC - 1.9), r = hash(i * 4.4), ry = (hash(i) - 0.5) * 1.2;
      if (!seen(vx, ZC, 0.8) || !foreFree(vx, 0.95)) continue;
      if (k === 'beach') {
        if (r < 0.35) p3('shell', vx, vz, (0.075 + hash(i) * 0.025) * 0.95, 0, ry * 2, GT);
        else if (r < 0.6) p3('starfish', vx, vz, 0.054, 0, ry * 3, GT);
        else p3('palmlet', vx, vz - 0.3, 0.55 + hash(i) * 0.15, Math.sin(T * 1.4 + i) * 0.04, ry, GT);
      } else if (k === 'city') {
        if (r < 0.5) continue;                       // в городе реже: тротуар не свалка
        if (r < 0.7) p3('hydrant', vx, vz, 0.42, 0, ry, GT);
        else if (r < 0.88) p3('bench', vx, vz - 0.2, 0.42, 0, ry * 0.3, GT);
        // фонари — в ряд по дальней кромке, см. ниже: у зрителя столб в рост дома перекрывал бы дорогу
      } else if (k === 'space') {
        if (r < 0.4) p3('crater', vx, vz, 0.05 + hash(i) * 0.03, 0, 0, GT);
        else if (r < 0.75) p3('crystal', vx, vz - 0.2, 0.4 + hash(i) * 0.18, 0, ry, GT);
        else p3('moon', vx, vz, 0.26 + hash(i) * 0.1, 0, ry * 3, GT);
      } else if (k === 'desert') {
        if (r < 0.45) p3('cactus', vx, vz - 0.3, 0.5 + hash(i) * 0.2, 0, ry * 0.6, GT);
        else if (r < 0.8) p3('dry', vx, vz - 0.1, 0.3 + hash(i) * 0.1, Math.sin(T * 1.8 + i) * 0.05, ry, GT);
        else p3('mesa', vx, vz - 0.1, 0.3 + hash(i) * 0.1, 0, ry * 3, GT);
      } else {
        if (r < 0.5) p3('drift', vx, vz, 0.22 + hash(i) * 0.1, 0, ry, GT);
        else if (r < 0.8) p3('fir', vx, vz - 0.3, 0.55 + hash(i) * 0.2, Math.sin(T * 1.2 + i) * 0.03, ry, GT);
        else p3('snowlump', vx, vz - 0.2, 0.55, 0, ry * 0.5, GT);
      }
    }
    if (k === 'city') {
      for (i = Math.floor((xw - 24) / 5.2); i <= Math.floor((xw + 40) / 5.2); i++) if (seen(i * 5.2 - xw, -2.05, 1) && offRail(i * 5.2 - xw, 0.9, 2.6)) p3('lamp', i * 5.2 - xw, -2.05, 1.75 * TRUCK * depthK(-2.05), 0, 0, 0);
      for (i = Math.floor((xw - 30) / 0.9); i <= Math.floor((xw + 40) / 0.9); i++)
        bar('#5f6672', i * 0.9 - xw, 0.065, (ZC + ZE) / 2, 0.035, 0.01, ZE - ZC);
      for (i = 1; i < 3; i++) bar('#5f6672', 15, 0.065, ZC + i * (ZE - ZC) / 3, 90, 0.01, 0.035);
    }
  }
  var pits = [], pitN = 0;
  /* отрезок [a, b] без ям: остаток — в cutA…cutB; false — весь над ямой */
  var cutA = 0, cutB = 0;
  var barN = 0;
  function bar(c, x, y, z, sx, sy, sz, ry, rz) { if (barN >= 560) return; _c.set(c); M.bar.setColorAt(barN, _c); put(M.bar, barN++, x, y, z, sx, sy, sz, rz || 0, ry); }
  function cut(a, b) {
    for (var k = 0; k < pitN; k += 2) {
      var p = pits[k], q = pits[k + 1]; if (b <= p || a >= q) continue;
      if (a >= p) a = q; else b = p;
      if (b - a < 0.03) return false;
    }
    cutA = a; cutB = b; return b > a;
  }
  /* Полотно между ямами: пять-шесть кусков одним вызовом. */
  function roadCut() {
    var a = XL, n = 0, ord = [], k;
    for (k = 0; k < pitN; k += 2) ord.push([pits[k], pits[k + 1]]);
    ord.sort(function (p, q) { return p[0] - q[0]; }); ord.push([XR, XR]);
    for (k = 0; k < ord.length && n < 9; k++) { if (ord[k][0] > a) put(M.road, n++, (a + ord[k][0]) / 2, -0.06, (ZC + ZB - 0.2) / 2, ord[k][0] - a, 1, 1); a = Math.max(a, ord[k][1]); }
    done(M.road, n);
  }
  function collectPits() {
    pitN = 0; rails.length = 0;
    for (var i = 0; i < objs.length && pitN < 12; i++) {
      var o = objs[i]; if (o.t === 'rail') rails.push(X(o.x)); if (o.t !== 'pit' || hidden(o)) continue;
      var x = X(o.x); pits[pitN++] = x - o.w * u / 2; pits[pitN++] = x + o.w * u / 2;
    }
  }

  /* ЕДИНАЯ ТАБЛИЦА РОСТА. Мера — трак (TRUCK = 1,68 ед. в плоскости игры). H3 — рост в дальнем ряду (z ≈ −5): перспектива
     ужимает его до 0,72, поэтому на экране дом = 1,5 трака, корова 0,65, собака 0,35. Для «слов» у дороги (t: 'prop') — VIEW3. */
  var H3 = { house: 2.95, tree: 3.7, bush: 0.95, hay: 1.4, fence: 0.85, daisy: 0.5, fir: 3.7, cow: 1.55, horse: 1.8, chicken: 0.62, cat: 0.66,
             dog: 0.72, bunny: 0.95, monkey: 1.0, mill: 4.7, mushroom: 0.85, tower: 5.2, shop: 3.0, palm: 3.9, umbrella: 2.1, jtree: 4.1, moon: 1.2, mesa: 1.4, rocket: 4.0, snowman: 1.6,
             houseB: 3.75, houseC: 3.1, houseD: 3.2, houseE: 3.75, houseW: 3.7, barn: 3.4, cabin: 2.6, stilt: 3.1, hut: 2.9, adobe: 2.4, adobe2: 2.9, tent: 2.3, dome: 2.0, tower2: 4.8, cafe: 2.7,
             tree2: 3.9, tree3: 3.1, aut: 3.7, aut2: 3.9, aut3: 3.1, fir2: 3.0, cactus: 2.1, umbrella2: 2.0, crystal: 1.1 };
  var TRUCK = 1.68, VIEW3 = { house: 1.5, cow: 0.65, horse: 0.76, chicken: 0.27, cat: 0.29, dog: 0.36, bunny: 0.32, monkey: 0.44, sheep: 0.5, hay: 0.6, mill: 2.1, shop: 1.35, tower: 2.3,
                              tree: 1.65, bush: 0.42, mushroom: 0.42, palm: 1.75, umbrella: 0.95, jtree: 1.8, moon: 0.55, mesa: 0.62, rocket: 1.8, fir: 1.65, snowman: 0.72, master: 0.8, chest: 0.36 };
  /* дальний ряд реквизита темы (дома, деревья, коровы) и низкий ряд у обочины — растения и камни по теме */
  function updProps(xw, dt) {
    if (xw < decorXw - 5) decor = {};                 // новый заезд — номера мест пошли сначала
    decorXw = xw;
    var th = thRef, pr = th.props || ['house', 'tree'], i, sp = 4.6, zf = -4.2;
    var low = inSpace() ? ['crystal', 'crater', 'moon'] : inDesert() ? ['cactus', 'dry', 'cactus'] : pr.indexOf('loc_fir') >= 0 ? ['fir'] : pr.indexOf('loc_palm') >= 0 ? ['palmlet'] : th.name === 'закат' ? ['bushA', 'rock', 'bushA'] : th.name === 'джунгли' ? ['fern', 'bush', 'fern'] : th.name === 'город' ? ['bush2', 'planter'] : ['bush', 'bush2', 'bush', 'rock'];
    var LOWH = { crystal: 0.8, crater: 0.09, moon: 0.45, cactus: 1.05, dry: 0.5, fir: 1.1, palmlet: 0.85, bush: 0.78, bush2: 0.72, bushA: 0.72, rock: 0.5, fern: 0.8, planter: 0.6 };
    for (i = Math.floor((xw - 34) / sp); i <= Math.floor((xw + 54) / sp); i++) {
      var nm = pr[slot(i, pr.length)];
      var x = i * sp - xw + hash(i) * 1.2, z = zf - hash(i * 1.3) * 1.4;
      var k3 = vary(k3of(nm) || 'bush', Math.floor(i / pr.length)), hv = 0.9 + hash(i * 2.1) * 0.25, pl = place3('a' + i, x, z, faced(k3), (BR[k3] || 0.5) * (H3[k3] || 1.2) / BH[k3], dt);
      if (!pl || (keeping && Math.abs(x / depthK(z) - (W * 0.86 - CARX) * u) < 2.5)) continue;
      if (noFace && faced(k3)) pl.swap = true;
      if (pl.swap) { nm = k3 = low[0]; } else if (pl.k <= 0) continue; else hv *= pl.k;      // вместо зверя у канистры — куст или ёлка
      if (!seen(x, z, 2.4)) continue;
      if (nm === 'fence') { p3fence(x, z + 0.6, H3.fence, 3); continue; }
      var s3 = p3(k3, x, z, (H3[k3] || LOWH[k3] || 1.2) * hv, STILL[k3] ? 0 : Math.sin(T * 1.1 + i) * 0.02, yaw3(k3, i), 0, k3 === 'tower' ? TOWER[((i % 5) + 5) % 5] : null);
      if (k3 !== 'daisy') blob(x, z, BR3(k3) * s3, 0.4);
    }
    sp = 2.7;
    for (i = Math.floor((xw - 20) / sp); i <= Math.floor((xw + 34) / sp); i++) {
      if (hash(i * 5.1) < 0.4 || thin(i, i * sp)) continue;
      var bx = i * sp - xw + hash(i * 2.9) * 0.8, bz = -2.25 - hash(i * 4.4) * 0.6;
      var lk = low[Math.floor(hash(i * 7.7) * low.length)], lp = place3('b' + i, bx, bz, false, 0.4, dt);
      if (!lp || lp.k <= 0 || !seen(bx, bz, 0.8)) continue;
      p3(lk, bx, bz, LOWH[lk] * (0.85 + hash(i) * 0.3) * lp.k, STILL[lk] || lk === 'cactus' ? 0 : Math.sin(T * 1.4 + i) * 0.03, lk === 'cactus' ? (hash(i * 3) - 0.5) * 0.9 : hash(i * 3) * 6);
    }
  }
  /* Место в ряду занято? Лицо обочины (зверь, снеговик, техника) не стоит ближе полутора канистр к канистре, попутке
     и «слову» у дороги: на экране два лица слипались в одно. Ряд дальше от камеры и ползёт медленнее дороги, поэтому
     с канистрой сравниваем не точку, а весь путь до машинки. Решение принимается за кадром и до ухода из кадра не меняется;
     если занято уже на глазах (подъехала попутка) — k плавно уходит в ноль, а не мигает. */
  var noFace = false;                       // фон 2D-экранов — без зверей: лицо в кадре одно, у героя
  var FACES = { snowman: 1, master: 1 }, decor = {}, decorXw = 0, CAN_W = 0.36 * 1.68;
  function faced(k) { return !!(ZOO[k] || AUTO[k] || FACES[k]); }
  function fuelSpan(s, half) { var l = 1.5 * CAN_W + half * s; return [-l / s, ((1 - s) * (W - CARX) * u + l) / s]; }
  function place3(key, x, z, face, half, dt) {
    var s = 1 / depthK(z), sx = x * s, off = sx > (W - CARX) * u + half * s, e = decor[key], bad = false, sp = face ? fuelSpan(s, half) : null;
    if (sx < -CARX * u - 2) { delete decor[key]; return null; }
    if (!e || off) e = decor[key] = { k: 1, bad: false, swap: false };
    if (!e.bad) for (var i = 0; i < objs.length && !bad; i++) {
      var o = objs[i], d = x - X(o.x);
      if (o.t === 'rail') bad = Math.abs(d - 0.9) < 2.4 + half;
      else if (o.t === 'prop' || o.t === 'rocket') bad = Math.abs(d) < 1.6;
      else if (face && o.t === 'fuel') bad = off ? d > sp[0] && d < sp[1] : Math.abs(sx - X(o.x)) < 1.5 * CAN_W + half * s;
      else if (face && o.t === 'traffic') bad = Math.abs(sx - X(o.x)) < 1.3 + half * s;
      if (bad && off && o.t === 'fuel') e.swap = true;
    }
    if (bad) { e.bad = true; if (off) e.k = 0; }
    if (e.bad && e.k > 0) e.k = Math.max(0, e.k - dt * 2.5);
    return e;
  }
  /* «Слово» у дороги с лицом отодвигается от канистры в сторону; сдвиг считается за кадром и дальше не меняется. */
  function shift3(o, x, z, half) {
    var s = 1 / depthK(z);
    if (o.__dx !== undefined && x * s < (W - CARX) * u + 1) return o.__dx;
    var sp = fuelSpan(s, half), dx = 0;
    for (var i = 0; i < objs.length; i++) if (objs[i].t === 'fuel') {
      var d = x - X(objs[i].x); if (d > sp[0] && d < sp[1]) dx = d - sp[0] < sp[1] - d ? sp[0] - d : sp[1] - d;
    }
    return (o.__dx = clamp(dx, -1.7, 1.7));
  }

  function updFar(xw) {
    var th = thRef, i, n;
    var hs = [[M.hill, 9, -30, 6, th.h1], [M.hill, 14, -55, 9.5, th.h2]];   // ниже, чем было: над ними видно небо и солнце
    for (var r = 0; r < 2; r++) {
      var im = hs[r][0], sp = hs[r][1], z0 = hs[r][2], sz = hs[r][3]; n = r ? n : 0;
      for (i = Math.floor((xw - 70) / sp); i <= Math.floor((xw + 120) / sp) && n < 14 * (r + 1); i++) {
        var hx = hash(i * 3.7 + r * 11), s = sz * (0.7 + hx * 0.6);
        _c.set(hs[r][4]); _c.multiplyScalar(0.92 + hx * 0.16); im.setColorAt(n, _c);
        put(im, n++, i * sp - xw + hx * sp * 0.5, -s * 0.4, z0 - hx * 6, s * 1.4, s * 0.95, s);
      }
      done(im, n);
    }
    /* Дальний план по теме. Смена темы — старый слой уходит за холмы, новый поднимается. */
    var A = thForce !== null ? THEMES[thForce % THEMES.length] : THEMES[themeFrom % THEMES.length];
    var B = thForce !== null ? A : THEMES[themeIx % THEMES.length], kk = thForce !== null ? 1 : themeK;
    var nr = 0;
    M.sea.visible = (A.far === 'sea' && kk < 1) || B.far === 'sea';
    for (var key in FAR) {
      var rise = (key === B.far ? kk : 0) + (key === A.far && A.far !== B.far ? 1 - kk : 0);
      if (key === B.far && A.far === B.far) rise = 1;
      var fm = FAR[key];
      if (rise <= 0.001) { fm.count = 0; continue; }
      var drop = (1 - rise) * 9; n = 0;
      var cfg = key === 'peaks' ? [8, -47, 7] : key === 'dunes' ? [6, -20, 4] : key === 'sea' ? [16, -30, 2.5] : key === 'city' ? [2.3, -15, 1] : [3.2, -16, 1];
      for (i = Math.floor((xw - 40) / cfg[0]); i <= Math.floor((xw + 70) / cfg[0]) && n < fm.instanceMatrix.count; i++) {
        var h1 = hash(i * 1.9 + 3), h2 = hash(i * 2.7 + 5), fx = i * cfg[0] - xw + h1 * cfg[0] * 0.6, fz = cfg[1] - h2 * (key === 'peaks' ? 3 : 7);      // горы — за ближними холмами: раньше холм протыкал склон дырой
        if (key === 'city') {
          _c.set(['#f4a6a6', '#a6d1f4', '#f4e0a6', '#bfe8c2', '#d9c2f0'][Math.floor(h1 * 5)]);
          put(fm, n, fx, -drop * 1.6, fz, 1.7 + h2 * 1.2, 2.6 + h1 * 2, 1.6);                  // крыши ниже солнца: башня в 11 единиц закрывала его и всё небо
        } else if (key === 'peaks') {
          _c.setRGB(1, 1, 1); put(fm, n, fx, -drop * 2, fz, 6.4 + h1 * 5, 4.9 + h2 * 1.5, 6 + h1 * 2);   // не выше подбородка солнца
        } else if (key === 'dunes') {
          _c.set(th.h1); _c.multiplyScalar(0.95 + h2 * 0.1); put(fm, n, fx, -1.4 - drop, fz, 4 + h1 * 3, 1.8 + h2, 3);
        } else if (key === 'sea') {
          _c.setRGB(1, 1, 1); put(fm, n, fx, -0.6 - drop, fz - 20, 3 + h1 * 3, 1.4 + h2, 3);
        } else {
          /* Опушка — рощами: группы то гуще и выше, то с просветом; в каждой роще свой лес, еловый или круглый. */
          var gr = Math.sin(i * 0.37) + Math.sin(i * 0.83 + 1.7) * 0.6, aut = th.name === 'закат';
          if (h1 < 0.3 - gr * 0.22 || !seen(fx, fz, 2.5)) continue;
          _c.set(th.h1); _c.lerp(_c2.setRGB(1, 1, 1), 0.65);
          var ts = 1.05 + h2 * 0.75 + gr * 0.28, rnd3 = key === 'forest' && hash(Math.floor(i / 5) * 3.1) < (th.name === 'луг' ? 0.72 : 0.42);
          if (rnd3 && nr < 30) {
            if (aut) _c.set(h2 < 0.5 ? '#ffd0a0' : '#fff0c0');
            M.forR.setColorAt(nr, _c); put(M.forR, nr++, fx, -drop, fz, ts * 1.05, ts * (0.85 + h1 * 0.3), ts, 0, h1 * 6); continue;
          }
          put(fm, n, fx, -drop, fz, ts, ts * (0.9 + h1 * 0.4), ts, 0, h1 * 6);
        }
        fm.setColorAt(n++, _c);
      }
      done(fm, n);
    }
    done(M.forR, nr);
    /* Облака: свой ветер, как в 2D. Высота — от кадра, а не от мира: середина облака на 10–19 % высоты экрана при любых
       пропорциях окна, поэтому верхний край кадра их не режет. Дальше холмов и солнца — лицо солнца не закрывают.
       В снимке фона меню облаков нет: стояли бы неподвижно. */
    n = 0;
    var CF = 3.4, tn = 2 * Math.tan(P3.fov * Math.PI / 360) / H, D0 = u / tn;
    var cw = xw * 0.35 + T * 0.4, cn = [0, 0, 0];
    if (cloudK < 0) cloudK = inSpace() ? 0 : 1;
    cloudK = clamp(cloudK + (inSpace() ? -0.03 : 0.03), 0, 1);                       // в космосе облаков нет: тают и собираются снова
    for (i = Math.floor((cw - 40) / 10); i <= Math.floor((cw + 60) / 10) && !noFace && cloudK > 0; i++) {
      var c1 = hash(i * 4.1), c2 = hash(i * 6.3), c3 = hash(i * 9.7 + 2), f3 = (((i + Math.floor(i / 3)) % 3) + 3) % 3, cm = M.cloud[f3];
      if (c3 < 0.16 || cn[f3] >= 6) continue;                                        // шаг неровный: местами просвет
      _c.setRGB(tint, tint, tintB); cm.setColorAt(cn[f3], _c);
      var cz = (45 + c1 * 20) * CF, cy = D0 * Math.sin(P3.pitch) + (D0 * Math.cos(P3.pitch) + cz) * Math.tan(Math.atan((GY - H * (0.075 + c2 * 0.165)) * tn) - P3.pitch);
      var cs = (0.5 + c3 * 0.75) * CF * cloudK * (f3 === 2 ? 0.85 : 1);
      put(cm, cn[f3]++, (i * 10 - cw + c1 * 7.5) * CF, cy, -cz, cs, cs * (0.8 + c1 * 0.25), cs);
    }
    for (i = 0; i < 3; i++) done(M.cloud[i], cn[i]);
    var sunIm = prop('sun') || imgOf('sun');
    /* На телефоне справа кнопки — солнце встаёт между ними и надписью; в окне на поломке отъезжает вправо из-под «ОЙ! …». */
    var sk0 = noFace || keeping ? 1 : state === 'crash' ? clamp(crash.t / 0.8, 0, 1) : 0; sunX = H < 500 ? (noFace ? 0.72 : 0.785) : lerp(SUN_X[0], SUN_X[1], sk0 * sk0 * (3 - 2 * sk0));
    M.sun.visible = !!th.sun && ok(sunIm) && night < 0.6;
    if (M.sun.visible) {
      if (mats.sun.map !== texOf(sunIm)) { mats.sun.map = texOf(sunIm); mats.sun.needsUpdate = true; }
      /* Солнце целиком в кадре, в правой верхней трети: точка экрана → луч камеры на глубине d
         (ось камеры приходит в (CARX, GY) — см. updCam). */
      cam.updateMatrixWorld();
      var d = 150, kk2 = 2 * d * Math.tan(cam.fov * Math.PI / 360) / H, sh2 = H * 0.17 * kk2;
      _v.set((W * sunX - CARX) * kk2, (GY - H * 0.125) * kk2, -d); cam.localToWorld(_v);
      M.sun.position.copy(_v); M.sun.quaternion.copy(cam.quaternion);
      M.sun.scale.set(sh2 * iw(sunIm) / ih(sunIm), sh2, 1); mats.sun.opacity = 1 - night;
      M.halo.position.copy(_v).addScaledVector(_v.sub(cam.position).normalize(), 2); M.halo.quaternion.copy(cam.quaternion);
      M.halo.scale.set(sh2 * 3, sh2 * 3, 1); mats.halo.opacity = 0.9 * (1 - night);
    }
    M.halo.visible = M.sun.visible;
    /* Луна — там же, где днём солнце; звёзды — ночью и в космосе. Координаты группы — доли высоты кадра от точки (CARX, GY). */
    var spc = inSpace(), mo = th.sun ? clamp(night * 2 - 1, 0, 1) : 0, so = spc ? 1 : clamp(night * 1.6 - 0.6, 0, 1);
    M.sky.visible = so > 0;
    if (so > 0) {
      cam.updateMatrixWorld();
      var ds = 200, ks = 2 * ds * Math.tan(cam.fov * Math.PI / 360);
      _v.set(0, 0, -ds); cam.localToWorld(_v);
      M.sky.position.copy(_v); M.sky.quaternion.copy(cam.quaternion); M.sky.scale.setScalar(ks);
      M.moon.visible = mo > 0; M.moon.position.set((W * sunX - CARX) / H, (GY - H * 0.15) / H, 0.05); M.moon.scale.setScalar(0.062);
      mats.moon.opacity = mo; mats.stars.opacity = so * 0.9;
    }
  }

  /* ── палитра: небо, туман, свет, трава, асфальт — от TH(); он уже плавно смешивает темы ── */
  function updTheme() {
    var th = TH(), nq = Math.round(night * 40) / 40;
    if (th === thRef && nq === nightRef) return;
    thRef = th; nightRef = nq;
    var nk = nq * 0.84, NB = '#0b1030';
    var sc = ctex.sky.getContext('2d'), gr = sc.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, mix(th.sky[0], NB, nk)); gr.addColorStop(0.55, mix(th.sky[1], NB, nk)); gr.addColorStop(1, mix(th.sky[2], NB, nk));
    sc.fillStyle = gr; sc.fillRect(0, 0, 2, 256); ctex.skyT.needsUpdate = true;
    fog.color.set(mix(th.sky[2], NB, nk));
    mats.road.color.set(th.road[0]);
    mats.grass.color.set(mix(th.grass, th.sky[2], 0.12)); mats.grassF.color.set(th.grass); mats.lip.color.set(mix(th.grass, '#000000', 0.22));
    hemi.color.set(mix(th.sky[1], '#ffffff', 0.3)); hemi.groundColor.set(mix(th.grass, '#e2cdb4', 0.65));      // снизу — тёплый полутон: чистая трава красила жёлтое в болотный
    tint = 1 - nk * 0.72; tintB = 1 - nk * 0.55; mats.cloud.emissiveIntensity = 0.45 * tint * tint;
  }

  /* ПРЫЖОК ГЕРОЯ — только картинка: зона столкновения и carY не меняются. Перед отрывом кузов приседает на колёса (первые 0,1 с
     взлёта показанная высота отстаёт от настоящей), в полёте вытягивается по скорости, при посадке пружинит за 0,15 с.
     Объём сохраняется: ширина и длина = 1/√высоты. Колёса в воздухе чуть поджаты. */
  var hop = { air: false, t: 9, land: 9, amp: 0, y0: 0, vy: 0, ramp: false, first: false, tuck: 0 };
  function ez(k) { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }
  function hopStep() {
    var h = hop, dt = clamp(T - (h.T || T), 0, 0.1); h.T = T;                              // по игровым часам: на паузе прыжок замирает
    var up = vy > 0 && !grounded && (!h.air || vy > h.vy + 150 * S);
    h.t += dt; h.land += dt;
    if (up) { h.first = !h.ramp && (!h.air || h.vy < 0 && vy > JUMP1 * 0.9 && jumps < 2); if (h.air) h.y0 = carY; h.t = h.ramp ? 0.1 : 0; }
    if (grounded) { if (h.air) { h.land = 0; h.amp = clamp(-h.vy / JUMP1, 0.3, 1.25); } h.y0 = carY; h.ramp = ghRamp; }
    h.air = !grounded; h.vy = vy;
    h.tuck += ((h.air && h.t > 0.1 ? 1 : 0) - h.tuck) * Math.min(1, dt * 16);
    var s = 1, v = vy / JUMP1;
    if (h.t < 0.1) s -= (h.first ? 0.2 : 0.1) * Math.sin(Math.PI * Math.sqrt(h.t / 0.1));
    if (h.air) s += (v > 0 ? 0.15 * Math.min(1, v) : 0.06 * Math.min(1, -v)) * ez((h.t - 0.06) / 0.09);
    else if (h.land < 0.15) s -= 0.2 * h.amp * Math.sin(Math.PI * h.land / 0.15);
    else if (h.land < 0.33) s += 0.06 * h.amp * Math.sin(Math.PI * (h.land - 0.15) / 0.18);
    h.drop = h.first && h.t < 0.1 && h.air ? Math.max(0, carY - h.y0) * u * (1 - ez(h.t / 0.1)) : 0;
    return s;
  }
  /* ЧУВСТВА: удар (стало больше вмятин или сбит конус) — «ой!»: корпус откатывается и вскидывает нос на 0,3 с; прибавились звёзды
     (взял или перепрыгнул препятствие) — радость. Читаем готовые счётчики, физика про это не знает. */
  var was = { dmg: 0, stars: 0 };
  function feel(H3) {
    var ow = damage > was.dmg;
    for (var i = 0; i < objs.length; i++) { var o = objs[i]; if (o.t === 'cone' && o.hit && !o.__ow) { o.__ow = 1; H3.jyT = T; } }
    if (ow) H3.scT = T;
    if (stars > was.stars) H3.jyT = T;
    was.dmg = damage; was.stars = stars;
    var q = H3.sad ? 9 : T - (H3.scT === undefined ? -9 : H3.scT), k = q >= 0 && q < 0.3 ? Math.sin(Math.PI * Math.sqrt(q / 0.3)) : 0;
    H3.holder.position.x = -0.2 * k; H3.holder.rotation.z = bodyPitch + 0.13 * k;
  }
  /* КУДА СМОТРИТ ГЕРОЙ: на ближайшее препятствие за 1,5 с до него, если дорога чистая — на звезду или канистру впереди.
     Поезд провожает глазами, пока тот идёт. Ничего нет — null: глаза живут сами (Hero3D.blink). */
  var WARY = { cone: 0.3, ball: 0.4, puddle: 0, pit: -0.1, mon: 0.5, ramp: 0.4, plat: 0.8, rail: 0.1 },
      NICE = { star: 1, fuel: 1, balloon: 1, bucket: 1, apple: 1, coin: 1, sheep: 1, chest: 1 }, gz = { y: 0, p: 0 };
  function gazeAt(H3) {
    var best = 9, tx = 0, ty = 0, tz = 0, hit = false, v = Math.max(spd, CRUISE * 0.5) * u, i;
    for (i = 0; i < objs.length; i++) {
      var o = objs[i]; if (hidden(o)) continue;
      if (o.t === 'rail' && o.train) {
        var sg = trainAt(o), p = -1, j;
        for (j = 0; j < sg.length; j++) if (sg[j] > p && sg[j] < 1.35) p = sg[j];
        if (p > -0.15) { var pt = railPt(X(o.x), p); if (Math.abs(pt[0]) < 11) { tx = pt[0]; ty = 0.7; tz = pt[1]; hit = true; break; } }
      }
      var w0 = WARY[o.t], good = NICE[o.t]; if (w0 === undefined && !good || o.hit || o.over || o.fell || o.used) continue;
      var x = X(o.x) + (o.t === 'ramp' || o.t === 'plat' ? o.w * u * 0.4 : 0), t = (x - 0.7) / v;
      if (t < -0.12 || t > 1.5) continue;
      if (good) t += 1.7;                                             // препятствие важнее звезды, даже если оно дальше
      if (t < best) { best = t; hit = true; tx = x; tz = 0; ty = good ? (o.y || 0) * u : w0; }
    }
    if (!hit) return null;
    var ex = tx - 0.35, ez0 = tz - 0.35, ey = H3.eyeY + carY * u;
    gz.y = clamp(Math.atan2(ex, ez0) - (Math.PI / 2 - P3.heroYaw), -0.3, 0.46);
    gz.p = clamp(Math.atan2(ey - ty, Math.max(0.6, Math.sqrt(ex * ex + ez0 * ez0))) * 0.8, -0.36, 0.4);
    return gz;
  }
  /* ── машинка: те же преобразования, что drawCar()/drawRig() в 2D ── */
  function updCar() {
    var h = car.h * S, g0 = car3.g, rigged = car.rig && !carPaint && damage === 0 && !!rigSize(car, h);
    var sy = hopStep(), sq = !car3.hero ? squash : hop.air || hop.land < 0.4 ? 0 : Math.max(0, squash);      // у модели прыжок и посадку играет hopStep
    g0.position.set(0, (carY - sq * 12 * S) * u - (car3.hero ? hop.drop : 0), 0);
    g0.rotation.set(0, 0, -(tilt - flipT * TAU * (car.id === 'race' ? 1 : 0.6)));
    g0.scale.set(1 + sq * 0.5, 1 - sq * 0.5, 1);
    /* Угодил в яму: передние, потом задние колёса проседают в неё и выезжают. Только картинка — carY не трогаем. */
    var ouch = null; for (var pi0 = 0; pi0 < objs.length; pi0++) if (objs[pi0].bite > 0) ouch = objs[pi0];
    if (ouch) {
      var px0 = X(ouch.x), hw0 = ouch.w * u * 0.5, k0 = 0.32 * clamp(ouch.bite * 5, 0, 1) * clamp((1.1 - ouch.bite) * 8, 0, 1),
          df = k0 * clamp((hw0 - Math.abs(0.5 - px0)) * 4, 0, 1), dr = k0 * clamp((hw0 - Math.abs(-0.7 - px0)) * 4, 0, 1);
      g0.position.y -= (df + dr) / 2; g0.rotation.z -= Math.atan((df - dr) / 1.2);
    }
    if (state === 'crash') { var nose = Math.min(1, crash.t * 5) * 0.1; g0.rotation.z -= crash.tilt + nose; g0.position.y += nose * 0.6; }
    var b = car3.body;
    /* Модель героя (32c-hero3d.js) вместо плоской картинки: та же машинка, что в «руле». Догружается сама;
       пока её нет, и для машинок без модели, рисуется картинка, как раньше. */
    Hero3D.load();
    /* Прямой вход (?s=play) и медленная сеть: модель встаёт, как только загрузилась, подмену закрывает хлопок искр.
       Раньше опоздавшая модель ждала конца заезда, и весь заезд ехала старая картинка (вето арт-директора 28.12). */
    var hkey = Hero3D.has(car.id) ? car.id + '/' + (carPaint || '') + '/' + Math.round(h) + '/' + P3.heroK + '/' + P3.heroYaw : '';
    if (hkey !== (car3.hkey || '')) {
      /* Непокрашенную модель не выбрасываем: краска из ведра держится 15 с, и вернуть готовую — мгновенно. Заодно живы
         её шейдеры: раньше каждая смена цвета собирала их заново прямо в кадре (JS 70–116 мс вместо 3). */
      if (car3.hero) { g0.remove(car3.hero.holder); if (car3.hero !== car3.own) car3.hero.dispose(); car3.hero = null; }
      if (hkey) {
        var back = !carPaint && car3.ownKey === hkey;
        car3.hero = back ? car3.own : Hero3D.make(car.id, h * u * P3.heroK, carPaint);
        if (!carPaint && !back) { if (car3.own) car3.own.dispose(); car3.own = car3.hero; car3.ownKey = hkey; }
        car3.hero.g.rotation.y = Math.PI / 2 - P3.heroYaw;      // нос вправо, лицо чуть к зрителю
        g0.add(car3.hero.holder);
      }
      if (hkey && car3.pic) burst(0, h * u * 0.5, 0.6, 16, '#ffffff', 2.4, 0.5);
      car3.hkey = hkey; car3.pic = 0;
    }
    if (car3.hero) {
      var H3 = car3.hero;
      b.visible = car3.t1.visible = car3.t2.visible = false;
      H3.holder.rotation.z = bodyPitch;
      H3.body.position.y = H3.y0 + bodyDy * u / H3.k;          // кузов качается на подвеске, колёса стоят на дороге
      H3.sad = outOfFuel || state === 'crash' || !!ouch;
      feel(H3);
      H3.look = H3.sad ? null : gazeAt(H3);
      Hero3D.blink(H3, T);
      H3.body.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy));
      var wa = carX * u / H3.r;                                 // угол = путь / радиус: не буксует и не скользит
      for (var wi = 0; wi < 4; wi++) {
        H3.wheels[wi].rotation.x = wa;
        H3.wheels[wi].position.y = (H3.r / H3.k) * (1 + 0.13 * hop.tuck); H3.wheels[wi].position.z = H3.zw[wi] * (1 - 0.05 * hop.tuck);
        H3.wheels[wi].visible = !(noWheels && wi < missWheels);
      }
    } else if (rigged) {
      var z = rigSize(car, h), RG = car.rig, d = z.d * u, bh = z.bh * u, bw = z.bw * u;
      var tI = lazyImg(RG.tire);
      setMap(b, z.im); b.scale.set(bw, bh, 1);
      var py = d * RG.lift + bodyDy * u + 0.35 * bh;
      b.rotation.z = bodyPitch;
      b.position.set(-Math.sin(bodyPitch) * 0.15 * bh, py + Math.cos(bodyPitch) * 0.15 * bh, 0.03);   // центр кузова от оси подвески
      var tw = ok(tI) ? d * iw(tI) / ih(tI) : d, tt = [car3.t1, car3.t2];
      for (var i = 0; i < 2; i++) {
        var m = tt[i]; m.visible = ok(tI) && !(noWheels && i < Math.min(2, missWheels));
        if (!m.visible) continue;
        setMap(m, tI); m.scale.set(tw, d, 1);
        m.position.set((RG.at[i] - 0.5) * bw, d * RG.lift, 0); m.rotation.z = -wheelA;
      }
    } else {
      var im = imgOf(car.id);
      car3.t1.visible = car3.t2.visible = false;
      if (!ok(im)) { b.visible = false; return; }
      b.visible = true; setMap(b, im);
      var w = iw(im) * (h / ih(im)) * u, hh = h * u;
      b.scale.set(w, hh, 1); b.rotation.z = bodyPitch;
      var cy = bodyDy * u + hh * 0.5;                 // 2D: поворот на −bodyPitch, потом спрайт низом на −bodyDy
      b.position.set(-Math.sin(bodyPitch) * cy, Math.cos(bodyPitch) * cy, 0.03);
    }
    if (!car3.hero) { b.visible = !Hero3D.wait(car.id); if (b.visible) car3.pic = 1; }
    var cs = tint; b.material.color.setRGB(cs, cs, tintB); car3.t1.material.color.setRGB(cs, cs, tintB); car3.t2.material.color.setRGB(cs, cs, tintB);
    /* мигалка: 2,5 смены в секунду — правило проекта «не чаще трёх» */
    if (sirenT > 0 && car.siren) {
      var on = Math.floor(sirenT * 5) % 2, sw = vehW(car.id, h) * u;
      _v.set(-sw * 0.1, h * u * (car3.hero ? 1.02 + (sy - 1) * 1.15 : 1.02), 0.1); g0.localToWorld(_v);      // огонёк сидит на крыше и вместе с ней приседает
      lamp(_v.x, _v.y, _v.z, 0.12, on ? '#ff2d55' : '#2d7dff');
      glow(_v.x, _v.y, _v.z + 0.05, 0.6, 0.45);
    }
    /* фары ночью: мягкое пятно на асфальте (сам луч не видно — стеклянный колпак убран) и свет на том, что впереди */
    var lit = lights && night > 0.01, fx = vehW(car.id, h) * u * 0.42, fyy = h * u * 0.42;
    _v.set(fx, fyy, 0.05); g0.localToWorld(_v);
    spot.intensity = lit ? 34 * night : 0;
    spot.position.copy(_v); spot.target.position.set(_v.x + 8, 0, 0.4);
    M.beam.visible = lit;
    if (lit) { M.beam.position.set(_v.x - 0.9, 0.03, 0.55); M.beam.scale.set(7.5, 1, 4); mats.beam.opacity = 0.42 * night * clamp(1.3 - carY * u * 0.4, 0.2, 1); }
    if (lit) glow(_v.x + 0.05, _v.y, _v.z + 0.02, 0.45, 0.9 * night);
    /* настоящая тень от машинки: свет сбоку-сверху-спереди, теневая камера едет за ней */
    sun.position.set(3.4, 9, 5.2); sun.target.position.set(0, carY * u * 0.3, 0);
    mats.toy.emissive.setScalar(0.42 * (1 - night * 0.85)); sun.intensity = P3.sun * (1 - night * 0.85); hemi.intensity = P3.hemi * (1 - night * 0.7);
  }

  var robRy = -0.75;
  function updRobot(dt) {
    if (!robot.on) { robRy = -0.75; return; }
    var x = X(robot.x);
    robRy += ((robot.flee ? -2.45 : -0.75) - robRy) * Math.min(1, dt * 7);                 // лицом по ходу: отстал — развернулся через зрителя
    if (x < -14 || x > 30) return;
    blob(x, -0.3, 0.5, 0.24);
    p3turn('robot', x, Math.abs(Math.sin(T * 8)) * 0.03, -0.3, 0.75 * TRUCK, Math.sin(T * 6) * 0.05, robRy, Math.sin(T * 8) * 0.04);
  }

  /* ── камера: штанга, машинка на CARX (упреждение 20 %), по вертикали ждёт посадки ── */
  function updCam(dt) {
    var fov = P3.fov, th = P3.pitch;
    var D = H / (200 * S * Math.tan(fov * Math.PI / 360));        // в плоскости игры 100·S px на единицу
    var want = grounded ? (ghRamp ? 0 : carY * u * P3.camY) : camYs;   // на трамплине и в воздухе — стоит
    camYs += (want - camYs) * (1 - Math.exp(-P3.camK * dt));
    cam.fov = fov; cam.aspect = W / H;
    cam.position.set(0, camYs + D * Math.sin(th), D * Math.cos(th));
    cam.rotation.set(-th, 0, 0);
    /* Опорная точка (машинка, уровень камеры) встаёт ровно в (CARX, GY), как в 2D. Поверх —
       то же преобразование, что у 2D-холста (зум урока, тряска): частицы и рамки совпадают. */
    var ox = W / 2 - CARX, oy = H / 2 - GY;
    var mt = g.getTransform(), a = mt.a / DPR, e = mt.e / DPR, f = mt.f / DPR;
    if (!(a > 0.01)) { a = 1; e = 0; f = 0; }
    cam.setViewOffset(W, H, ox - e / a, oy - f / a, W / a, H / a);
    cam.updateProjectionMatrix();
    dyPx = camYs / u;
  }

  /* Ступень 2 (R3D.lite): каждого второго куста и цветка нет. Редеет только то, что ещё за краем кадра, — на глазах ничего не пропадает. */
  var lite = false, thinAt = -1e9, rode = false;
  function thin(i, x) { return lite && x > thinAt && (i & 1) === 1; }

  function render() {
    if (!ensure()) return;
    var t0 = performance.now(), dt = lastNow ? Math.min(0.1, (t0 - lastNow) / 1000) : 0.016;
    lastNow = t0;
    R3D.frame(P3.dpr, P3.on);
    try {
      frameId++;
      u = 1 / (100 * S);
      if (!lite && R3D.lite(scene)) { lite = true; if (rode) thinAt = carX * u + 40; }
      if (carX * u + 40 < thinAt) thinAt = -1e9;             // новый заезд — всё сначала
      rode = true;
      bbN = 0; glN = 0; miN = 0; nB = 0; for (var k3 in P3N) n3[k3] = 0;
      updTheme();
      R.setClearColor(fog.color);
      var xw = carX * u;
      collectPits();
      updCam(dt);
      updGround(xw);
      updFar(xw);
      updProps(xw, dt);
      updObjs();
      if (!keeping) { checkStars(dt); drawPops(dt, M.star.count); }
      updRobot(dt);
      updCar();
      for (var sh = 0; lite && !keeping && sh < 2 && nB < 64; sh++) {                    // вместо настоящей тени — пятно под машинкой; в прыжке меньше
        var gh = groundProbe(carX, carY) * u, sk = 1 - 0.35 * clamp((carY * u - gh) / 2.5, 0, 1);
        put(M.blob, nB++, 0, gh + 0.02, 0.15, vehW(car.id, car.h * S) * u * (0.6 - sh * 0.1) * sk, 1, (0.8 - sh * 0.2) * sk, grounded ? -tilt : 0);
      }
      if (keeping) { car3.g.visible = M.beam.visible = false; spot.intensity = 0; }
      if (grounded && !wasGround) burst(0, 0.05, 0.3, 12, '#e8e0cd', 1.9, 0.5);   // пыль при посадке (2D-клубы в 3D не рисуются)
      wasGround = grounded;
      updPts(dt); if (keeping) M.puff.count = 0; else updPuffs();
      for (var i = bbN; i < pool.length; i++) pool[i].visible = false;
      for (i = glN; i < glows.length; i++) glows[i].visible = false;
      for (i = miN; i < misc.length; i++) misc[i].visible = false;
      done(M.blob, nB); p3done();
      R.render(scene, cam);
    } catch (e) { if (window.__p3err === undefined) window.__p3err = String(e && e.stack || e); fail(); return; }
    ms = performance.now() - t0;
  }

  function ensure() {
    if (st === 2) return true;
    if (st === -1 || !R3D.want(P3.on)) return false;
    if (R3D.dead()) { st = -1; return false; }
    if (!R3D.ready()) { R3D.load(); return false; }
    TT = R3D.T(); R = R3D.renderer();
    if (!R) { st = -1; return false; }
    try { build(); st = 2; } catch (e) { window.__p3err = String(e && e.stack || e); fail(); }
    return st === 2;
  }
  function fail() { st = -1; }
  function release() {
    if (st !== 2) return;
    try {
      scene.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
      tex.forEach(function (t) { t.dispose(); }); for (var k in ctex) if (ctex[k].dispose) ctex[k].dispose();
    } catch (e) {}
    tex = new Map(); ctex = {}; pool = []; glows = []; misc = []; M = {}; mats = {}; FAR = {}; car3 = {};
    R = null; scene = null; thRef = null; nightRef = -1; st = 0; lite = rode = false; thinAt = -1e9;
  }
  var HERE = { play: 1, lesson: 1, result: 1, over: 1, ask: 1, crash: 1 };   // экраны, которые зовут drawPlayScene()
  R3D.use({ lost: fail, release: release });
  return {
    /* on() зовут и экраны, где платформера нет (частицы гаража, «руль»). Сцену строим только там,
       где её рисуют: иначе в гараже она собиралась и отдавалась каждый кадр. Там лишь грузим three.js. */
    on: function () {
      if (st === -1 || !R3D.want(P3.on)) return false;
      if (st !== 2 && (!HERE[state] || (state === 'lesson' && les.from === 'lane') || (state === 'ask' && ask.bg !== 'play'))) { R3D.load(); Hero3D.load(); warm(); return false; }   // модель героя — заранее, ещё в гараже
      return ensure();
    },
    render: render,
    backdrop: backdrop,                                         // фон 2D-экранов: { c: холст, t0 } или null
    keep: keep,                                                 // снимок места поломки — фон мастерской
    prop: prop,                                                 // снимок модели реквизита: 'star', 'can', 'canSad', 'chest'
    kit: function () {                                          // те же модели и таблицы роста — «рулю» (33b-lane3d.js): один мир на два режима
      if (st !== 2) { TT = R3D.T(); temps(); }
      return { P: psP || propParts(), star: starParts(), part: part, merge: merge, toy: toyMat, K: P3K, H: H3, ZOO: ZOO, AUTO: AUTO, FRONT: FRONT, STILL: STILL, TOWER: TOWER };
    },
    dy: function () { return dyPx; },
    stats: function () {
      return R && st === 2 ? { st: st, calls: R.info.render.calls, tris: R.info.render.triangles, ms: +ms.toFixed(2), dpr: R3D.dpr(), bb: bbN, faces: { robot: Math.cos(robRy), mon: Math.cos(MON_RY) } }
                           : { st: st, err: window.__p3err || null, bdMs: bdMs, bdDead: bdDead };
    }
  };
})();
imgStart();                                  // картинки (03-images.js): в 2D — все сразу, в 3D — только нужные
