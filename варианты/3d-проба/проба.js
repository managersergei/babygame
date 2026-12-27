/* ПРОБА СТИЛЯ, к игре не подключена. Все модели — Kenney, CC0 (assets/CREDITS.md).
   Кодом сделаны только земля, дорога, холмы, облака, небо, помост и глаза машинок.
   Клавиши: 1 — дорога, 2 — гараж. Для снимков: ?cam=2&t=секунда&ui=0; отладка камеры: &eye=x,y,z&look=x,y,z&fov=28 */
import * as THREE from '../../vendor/three/three.module.min.js';
import { GLTFLoader } from '../../vendor/three/loaders/GLTFLoader.js';

const Q = new URLSearchParams(location.search);
const KIT = new URL('../../assets/3d/kenney/', import.meta.url).href;

/* ───── ЕДИНАЯ ТАБЛИЦА МАСШТАБОВ: высота модели, 1 = высота машинки-героя ───── */
const SCALE = {
  truck: 1, firetruck: 1.15, police: 0.8,
  house: 2.2, house2: 2.5, mill: 3.6,
  oak: 2.6, fat: 2.5, pine: 3.0, bush: 0.6, flower: 0.32, flower2: 0.28, grass: 0.22, rock: 0.3,
  fence: 0.5, cone: 0.35, coin: 0.42,
  cow: 0.8, dog: 0.58, cat: 0.55, bunny: 0.55,
};
const SINK = { rock: 0.3 };            // доля высоты под землёй: у камня снизу скос, без этого он «висит»
const FILES = {
  truck: 'toy-car-kit/vehicle-monster-truck', coin: 'toy-car-kit/item-coin-gold',
  firetruck: 'car-kit/firetruck', police: 'car-kit/police', cone: 'car-kit/cone',
  cow: 'cube-pets/animal-cow', cat: 'cube-pets/animal-cat', dog: 'cube-pets/animal-dog', bunny: 'cube-pets/animal-bunny',
  house: 'city-kit-suburban/building-type-a', house2: 'city-kit-suburban/building-type-d',
  rotor: 'fantasy-town-kit/windmill', wall: 'fantasy-town-kit/wall-block', door: 'fantasy-town-kit/wall-door',
  roof: 'fantasy-town-kit/roof-high-point', fence: 'fantasy-town-kit/fence',
  oak: 'nature-kit/tree_oak', fat: 'nature-kit/tree_fat', pine: 'nature-kit/tree_pineRoundC',
  flower: 'nature-kit/flower_redA', flower2: 'nature-kit/flower_yellowA',
  grass: 'nature-kit/grass_large', rock: 'nature-kit/stone_largeA',
};
/* Nature Kit — без текстуры, бирюзовые листья. Перекраска под палитру остальных наборов. */
const TINT = {
  leafsGreen: '#5dbb63', leafsDark: '#45a07a', grass: '#4aa85a', woodBark: '#a8653f', woodBarkDark: '#8d5438',
  stone: '#b3b2cc', colorRed: '#f2545b', colorYellow: '#ffc83d',
};
const COL = {
  skyTop: '#4fb4f2', skyLow: '#d9f3ff', fog: '#cfeefb', meadow: '#a5d97a', verge: '#93cf70',
  road: '#6d6f8c', kerb: '#f4efe6', dash: '#fff3d0', hillA: '#8fd08a', hillB: '#9fd6b4', cloud: '#ffffff',
  pad: '#ffc83d', padTop: '#f7f1e6', sun: '#fff0d2', hemiSky: '#cfe6ff', hemiGround: '#c9c6b0',
};
const SPEED = 2.4;                 // высот машинки в секунду

/* ───── рендер ───── */
const cv = document.getElementById('c');
const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
R.outputColorSpace = THREE.SRGBColorSpace;
R.toneMapping = THREE.NeutralToneMapping; R.toneMappingExposure = 1.1;
R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(COL.fog, 15, 46);
const cam = new THREE.PerspectiveCamera(28, 16 / 9, 0.5, 120);

const hemi = new THREE.HemisphereLight(COL.hemiSky, COL.hemiGround, 2.2);
const sun = new THREE.DirectionalLight(COL.sun, 2.6);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.022; sun.shadow.radius = 4;
scene.add(hemi, sun, sun.target);

const mat = (c, o) => new THREE.MeshLambertMaterial({ color: c, ...o });
const mesh = (g, m, cast, recv) => { const a = new THREE.Mesh(g, m); a.castShadow = !!cast; a.receiveShadow = !!recv; return a; };

/* небо: купол с градиентом, без тумана и тонмаппинга */
{
  const g = new THREE.SphereGeometry(100, 24, 24), p = g.attributes.position, c = new Float32Array(p.count * 3);
  const a = new THREE.Color(COL.skyLow), b = new THREE.Color(COL.skyTop), k = new THREE.Color();
  for (let i = 0; i < p.count; i++) { k.lerpColors(a, b, THREE.MathUtils.smoothstep(p.getY(i) / 100, 0.0, 0.32)); k.toArray(c, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, toneMapped: false, depthWrite: false }));
  m.renderOrder = -1; m.onBeforeRender = () => m.position.copy(cam.position); m.frustumCulled = false; scene.add(m);
}

/* ───── загрузка: высота по таблице, низ на земле, центр в нуле ───── */
const loader = new GLTFLoader();
const M = {};
let glbBytes = 0;
async function load(name) {
  const g = await loader.loadAsync(KIT + FILES[name] + '.glb');
  const root = g.scene;
  root.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    const s = o.material, t = TINT[s.name];
    o.material = new THREE.MeshLambertMaterial({ name: s.name, color: t ? new THREE.Color(t) : s.color.clone(), map: s.map || null });
    if (s.map) s.map.anisotropy = 4;
  });
  M[name] = { root, clips: g.animations };
}
function fit(name, key = name) {
  const { root } = M[name];
  root.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(root), k = SCALE[key] / (b.max.y - b.min.y);
  root.position.set(-(b.min.x + b.max.x) / 2 * k, -b.min.y * k - (SINK[key] || 0) * SCALE[key], -(b.min.z + b.max.z) / 2 * k);
  root.scale.setScalar(k);
  const h = new THREE.Group(); h.add(root); h.updateMatrixWorld(true);
  M[name].obj = h; M[name].k = k; return h;
}

/* ───── прокрутка мира ───── */
const roadScene = new THREE.Group(), garage = new THREE.Group();
scene.add(roadScene, garage);
const SPAN = 48, mid = z => 0.55 + 0.35 * z;   // камера смотрит чуть влево: середина кадра уходит с глубиной
// мир повторяется каждые 48; стык далеко за краем кадра
const wrap = (x, span, z) => ((x - mid(z) + span / 2) % span + span) % span - span / 2 + mid(z);
const batches = [], movers = [];
const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
/* list: [x, z, поворот°, множитель]. Одинаковые предметы рисуются одним вызовом. */
function scatter(name, list, parent = roadScene, moving = true) {
  const h = M[name].obj; h.updateMatrixWorld(true);
  h.traverse(o => {
    if (!o.isMesh) return;
    const im = new THREE.InstancedMesh(o.geometry, o.material, list.length);
    im.castShadow = im.receiveShadow = true; im.frustumCulled = false;
    parent.add(im);
    const b = { im, list, base: o.matrixWorld.clone(), name };
    place(b, 0); if (moving) batches.push(b);
  });
}
function place(b, d) {
  for (let i = 0; i < b.list.length; i++) {
    const [x, z, r = 0, s = 1] = b.list[i];
    m4.compose(v3.set(d === null ? x : wrap(x - d, SPAN, z), 0, z), q4.setFromAxisAngle(UP, r * Math.PI / 180), s3.setScalar(s));
    b.im.setMatrixAt(i, m4.multiply(b.base));
  }
  b.im.instanceMatrix.needsUpdate = true;
}

/* ───── глаза: белок, зрачок, блик, веко; моргают вместе ───── */
const eyeSets = [];
function eyes(body, k, { x, y, z, r, front, gaze = 0 }) {            // x,y,z — в высотах машинки, front — куда смотрит нос модели
  const g = new THREE.Group(), white = mat('#ffffff', { emissive: '#8d93a8', emissiveIntensity: 0.35 }), dark = mat('#2b2540');
  const sph = new THREE.SphereGeometry(1, 24, 16), glint = new THREE.MeshBasicMaterial({ color: '#fff' });
  for (const s of [-1, 1]) {
    const e = new THREE.Group(); e.position.set(s * x, y, z * front); e.scale.set(r, r * 1.12, r * 0.62);
    const w = mesh(sph, white, true, false);
    const p = mesh(sph, dark); p.scale.set(0.5, 0.54, 0.4); p.position.set(gaze * .72 - s * 0.12 * (1 - gaze), -0.02, 0.72 * front * Math.sqrt(1 - gaze * gaze)); p.rotation.y = Math.asin(gaze) * front;
    const l = mesh(sph, glint); l.scale.set(0.16, 0.16, 0.1); l.position.set(gaze * 1.09 - s * 0.12 * (1 - gaze) + 0.15, 0.22, 1.08 * front * Math.sqrt(1 - gaze * gaze));
    e.add(w, p, l); g.add(e);
  }
  const inv = 1 / k; g.scale.setScalar(inv); body.add(g); eyeSets.push(g);
  return g;
}

/* машинка: колёса и кузов отдельными узлами */
function car(name, front, gaze = 0) {
  const src = M[name].obj, o = src.clone(true), wheels = []; let body = null;
  o.traverse(n => { if (/^wheel/.test(n.name)) wheels.push(n); if (n.name === 'body') body = n; });
  body.userData.y0 = body.position.y;
  const e = eyes(body, M[name].k, { ...EYE[name], gaze }); e.position.y = -body.position.y;
  const holder = new THREE.Group(); holder.add(o); o.rotation.y = front > 0 ? Math.PI / 2 : -Math.PI / 2;   // нос вправо, по ходу
  const r = wheels[0].position.y * M[name].k;
  return { holder, body, wheels, front, r, k: M[name].k };
}
const EYE = {
  truck: { x: 0.135, y: 0.92, z: 0.25, r: 0.15, front: -1 },
  firetruck: { x: 0.21, y: 0.69, z: 1.06, r: 0.15, front: 1 },
  police: { x: 0.165, y: 0.57, z: 0.39, r: 0.13, front: 1 },
};

/* мельница: лопасти в наборе отдельной моделью — крутятся; башня сложена из стен и крыши того же набора */
const mills = [];
function mill() {
  const g = new THREE.Group(), u = 1.0;
  const add = (n, y, sx, sy, dz = 0) => { const c = M[n].root.clone(true); c.position.set(0, y, 0); c.scale.set(sx, sy, sx); c.rotation.set(0, dz, 0); g.add(c); };
  add('wall', 0, 1.15 * u, 1.05); add('wall', 1.05, 1.0 * u, 1.0); add('roof', 2.05, 1.05, 0.95);
  add('door', 0, 1.17 * u, 0.98, -Math.PI / 2);            // дверь смотрит на камеру (+z)
  const hub = new THREE.Group(); hub.position.set(0, 1.95, 0.78);
  const r = M.rotor.root.clone(true); r.rotation.y = -Math.PI / 2; r.scale.setScalar(0.82); hub.add(r); g.add(hub);
  const axle = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.7, 12), mat('#a8653f'), true); axle.rotation.x = Math.PI / 2; axle.position.set(0, 1.95, 0.55); g.add(axle);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  const b = SCALE.mill / 3.0; g.scale.setScalar(b); mills.push(hub); return g;
}

/* ───── СЦЕНА 1: ДОРОГА ───── */
let hero, dog, mixers = [], coins = [];
/* круглый куст: в Nature Kit кусты колючие, поэтому берём крону дуба из него же, три штуки вместе */
function makeBush() {
  let crown; M.oak.root.traverse(o => { if (o.isMesh && o.material.name === 'leafsGreen') crown = o; });
  const g = crown.geometry.clone().applyMatrix4(crown.matrixWorld); g.computeBoundingBox(); const b = g.boundingBox, c = b.getCenter(new THREE.Vector3()), h = b.max.y - b.min.y;
  g.translate(-c.x, -b.min.y - h * .36, -c.z); g.scale(1 / h, 1 / h, 1 / h);
  const root = new THREE.Group(), m = crown.material.clone(); m.color.set('#4fae6a');
  [[0, 0, 1], [-.5, .12, .7], [.48, .1, .76]].forEach(([x, z, k], i) => { const a = mesh(g, m, true, true); a.position.set(x, 0, z); a.scale.setScalar(k); a.rotation.y = i * 1.1; root.add(a); });
  root.scale.setScalar(SCALE.bush / .64); const w = new THREE.Group(); w.add(root); w.updateMatrixWorld(true); M.bush = { root, obj: w, clips: [] };
}
function buildRoad() {
  const strip = (z0, z1, y, c, recv = true) => {           // полосы не перекрываются — мерцать нечему
    const m = mesh(new THREE.PlaneGeometry(140, z1 - z0), mat(c), false, recv); m.rotation.x = -Math.PI / 2; m.position.set(0, y, (z0 + z1) / 2); roadScene.add(m); };
  strip(-70, -2.0, 0, COL.meadow); strip(-2.0, -1.16, 0, COL.verge);
  strip(-1.0, 1.0, 0, COL.road); strip(1.16, 9, 0, COL.verge);
  for (const z of [-1.08, 1.08]) { const k = mesh(new THREE.BoxGeometry(140, 0.14, 0.16), mat(COL.kerb), true, true); k.position.set(0, 0.0, z); roadScene.add(k); }
  const dash = new THREE.InstancedMesh(new THREE.BoxGeometry(0.8, 0.02, 0.09), mat(COL.dash), 24); dash.frustumCulled = false; dash.receiveShadow = true;
  const dl = []; for (let i = 0; i < 24; i++) dl.push([i * 2 - 23, 0.42]);
  roadScene.add(dash); batches.push({ im: dash, list: dl, base: new THREE.Matrix4(), name: 'dash' });

  const run = (x, z, n) => Array.from({ length: n }, (_, i) => [x + i * fenceLen, z, 90]);
  const fb = new THREE.Box3().setFromObject(M.fence.obj), fenceLen = fb.max.z - fb.min.z;
  scatter('fence', [...run(-8, -2.35, 5), ...run(3.2, -2.35, 4), ...run(14, -2.35, 6)]);
  scatter('house', [[-6.0, -6.6, 10], [17.5, -7.4, -4]]);
  scatter('house2', [[7.4, -7.6, 4], [-18.5, -7.6, 8]]);
  scatter('oak', [[-2.9, -6.0, 0], [4.6, -5.8, 40, 1.05], [-9.4, -6.2, 80, .95], [-13.5, -5.2, 10], [14.2, -5.6, 30], [23, -6, 60]]);
  scatter('fat', [[-1.0, -10.5, 0, 1.1], [7.6, -11, 30, 1.1], [12.4, -9.6, 60], [-10.6, -11.5, 10, 1.1], [-16, -11, 0], [18, -12, 0, 1.15], [-21.5, -10.4, 0]]);
  scatter('pine', [[2.2, -14, 0, 1.05], [3.7, -15.2, 30, 1.15], [9.8, -14.4, 60], [11.2, -15.6, 0, 1.2], [-4.6, -14.6, 0, 1.1], [-6.4, -15.8, 30], [-13.4, -15, 0, 1.15], [17, -16, 0, 1.1], [22, -14.6, 0], [-19, -15.4, 0, 1.1]]);
  scatter('bush', [[3.0, -6.2, 0], [5.6, -5.6, 40, .8], [-4.9, -4.6, 10], [-8.4, -5.0, 60, .9], [10.8, -4.8, 0, .8], [-1.0, -5.6, 90, .8], [-14.6, -4.7, 0], [18.3, -5.9, 0], [22.8, -6, 0], [3.3, 2.3, 20, .75], [-3.6, 2.4, 50, .65], [-12, 2.6, 0, .8], [15, 2.6, 50, .8], [9.4, 2.5, 30, .75], [20.4, 2.5, 70, .8], [-6.9, 2.6, 0, .7], [-18.6, 2.5, 20, .75]]);
  scatter('flower', [[-1.9, 1.75], [-1.5, 2.05, 60], [2.3, 1.7, 30], [6.4, 1.8], [6.8, 2.1, 50], [-6, 1.8], [11, 1.8], [-9.2, 2, 40], [19, 1.8], [-17, 1.9], [1.0, -2.08], [8, -2.08, 40], [-6.4, -2.08, 70]]);
  scatter('flower2', [[-1.55, 1.62, 20], [1.95, 2.0], [2.6, 1.95, 40], [6.0, 2.1], [-6.4, 2.1], [11.4, 2.1, 30], [-9.6, 1.7], [19.4, 2.0], [-17.4, 1.7], [1.35, -2.1], [-3.4, -2.08, 10], [13, -2.1]]);
  scatter('grass', [[-2.2, 2.3], [2.9, 1.8, 80], [4.6, 2.0], [-4.4, 2.1, 20], [8.8, 1.9], [13, 2, 60], [-8, 1.8], [-14, 2], [17, 2.1], [3, -2.1, 10], [-2.2, -2.1, 50], [6, -2.1], [0.3, -3.6, 20], [5.2, -3.9], [-5.6, -3.8], [11, -4.4]]);
  scatter('rock', [[2.6, 2.6, 30, .7], [-3.4, 1.7, 80, .7], [9.8, -4.5, 0], [-11, -4.5, 40], [21.6, 1.9, 0, .7], [8.2, 2.2, 0, .6], [-15.4, 2.2, 60, .7]]);
  scatter('cone', [[3.35, 0.82], [4.0, 0.82], [-14, .82], [15.4, -0.8], [16, -.8]]);

  const w = mill(); w.rotation.y = 0.12; roadScene.add(w); movers.push({ o: w, x: 1.3, z: -7.4, v: 0 });

  /* холмы и облака — дальний план, едут медленнее */
  const hs = new THREE.SphereGeometry(1, 40, 20), hill = (x, z, a, h, c) => { const m = mesh(hs, mat(c)); m.scale.set(a, h, a * .5); roadScene.add(m); movers.push({ o: m, x, z, v: 0, k: .55, span: 84 }); };
  [[-34, 11, 3.4], [-18, 9, 2.6], [-4, 11, 3.2], [11, 9, 2.7], [25, 11, 3.5], [38, 9, 2.6]].forEach(([x, a, h]) => hill(x, -23, a, h, COL.hillA));
  [[-28, 14, 6], [-10, 13, 5.2], [6, 14, 6.2], [22, 13, 5.2], [36, 13, 5.8]].forEach(([x, a, h]) => hill(x, -32, a, h, COL.hillB));
  const cs = new THREE.SphereGeometry(1, 20, 14), cm = new THREE.MeshLambertMaterial({ color: COL.cloud, emissive: '#cfe4f5', emissiveIntensity: .55, fog: false });
  [[-24, 8.2, 1], [-9, 10.2, .8], [3, 8.6, 1.1], [15, 10.6, .85], [28, 8.8, 1]].forEach(([x, y, s]) => {
    const g = new THREE.Group();
    [[0, 0, 1.25], [-1.25, -.2, .85], [1.3, -.15, .95], [2.2, -.35, .55], [-2.05, -.38, .5]].forEach(([a, b, r]) => { const m = mesh(cs, cm); m.position.set(a, b, 0); m.scale.set(r, r * .72, r * .6); g.add(m); });
    g.scale.setScalar(s); g.position.y = y; roadScene.add(g); movers.push({ o: g, x, z: -36, v: 0, k: .16, span: 78 });
  });

  hero = car('truck', -1, .5); roadScene.add(hero.holder);
  const pet = (n, clip, x, z, rot, v, rate = 1) => {
    const o = M[n].obj.clone(true); o.rotation.y = rot * Math.PI / 180; roadScene.add(o);
    const mx = new THREE.AnimationMixer(o), c = THREE.AnimationClip.findByName(M[n].clips, clip);
    mx.clipAction(c).play(); mx.timeScale = rate; mixers.push(mx);
    const m = { o, x, z, v }; movers.push(m); return m;
  };
  pet('cow', 'walk', 0.75, -2.95, 62, 0.3);                 // идёт вправо и смотрит вправо
  pet('cow', 'static', 5.4, -3.9, 25, 0);
  pet('cat', 'static', 0.1, 2.25, 25, 0); pet('bunny', 'static', -3.3, 1.85, 35, 0); pet('bunny', 'walk', 17, -2.95, 70, .3);
  dog = pet('dog', 'run', -2.0, -1.62, 66, SPEED);         // бежит рядом с машинкой

  for (const x of [2.1, 2.8, 3.5, 12, 12.7, 13.4, -16, -15.3, -14.6]) {
    const o = M.coin.obj.clone(true); roadScene.add(o); coins.push({ o, x });
  }
}

/* ───── СЦЕНА 2: ГАРАЖ ───── */
let pad, garageCars = [];
function buildGarage() {
  const gnd = mesh(new THREE.CircleGeometry(80, 48), mat(COL.meadow), false, true); gnd.rotation.x = -Math.PI / 2; garage.add(gnd);
  pad = new THREE.Group(); garage.add(pad);
  const base = mesh(new THREE.CylinderGeometry(3.25, 3.35, 0.22, 72), mat(COL.pad), true, true); base.position.y = 0.11; pad.add(base);
  const top = mesh(new THREE.CylinderGeometry(3.0, 3.0, 0.06, 72), mat(COL.padTop), false, true); top.position.y = 0.25; pad.add(top);
  const add = (n, f, x, z) => { const c = car(n, f); c.holder.rotation.y = -Math.PI / 2; c.holder.position.set(x, 0.255, z); pad.add(c.holder); garageCars.push(c); };
  add('firetruck', 1, -1.45, -0.3); add('truck', -1, 0.05, 1.35); add('police', 1, 1.45, 0.0);
  scatter('house', [[-5.4, -6.4, 20]], garage, false); scatter('house2', [[6.0, -7.2, -18]], garage, false);
  scatter('oak', [[-2.6, -6.2], [3.2, -6.6, 40, 1.05], [-8.6, -6.2, 60], [9.2, -5.8, 20]], garage, false);
  scatter('fat', [[-0.8, -9.2, 0, 1.1], [1.4, -10.4, 30], [-10.4, -9.6], [11, -9.4]], garage, false);
  scatter('pine', [[-4.2, -13, 0, 1.1], [0.2, -14.4, 0, 1.2], [4.6, -13.4], [8, -14, 0, 1.15], [-8.4, -14, 0, 1.1]], garage, false);
  scatter('bush', [[-4.1, -2.6], [4.2, -2.4, 40], [-3.6, 2.6, 10, .8], [4.4, 2.2, 70, .8]], garage, false);
  scatter('flower', [[-4.4, 1.3], [-4.0, 1.7, 50], [4.6, 1.0], [4.3, 1.5, 20], [-2.9, 3.4]], garage, false);
  scatter('flower2', [[-4.1, 1.2], [-3.3, 3.2, 30], [4.9, 1.4], [3.4, 3.0]], garage, false);
  scatter('grass', [[-4.7, .4], [5, .2], [-1.8, 3.8, 30], [2.4, 3.7]], garage, false);
  const fb = new THREE.Box3().setFromObject(M.fence.obj), L = fb.max.z - fb.min.z;
  scatter('fence', [...Array(4)].flatMap((_, i) => [[-3.2 - i * L, -4.4, 90], [3.2 + i * L, -4.4, 90]]), garage, false);
  scatter('cone', [[-3.7, -.4], [3.75, -.5]], garage, false);
  const hs = new THREE.SphereGeometry(1, 40, 20);
  [[-14, -25, 12, 4, COL.hillA], [4, -25, 11, 3.2, COL.hillA], [20, -25, 11, 4.2, COL.hillA], [-6, -34, 14, 6.4, COL.hillB], [14, -34, 14, 6.6, COL.hillB]]
    .forEach(([x, z, a, h, c]) => { const m = mesh(hs, mat(c)); m.scale.set(a, h, a * .5); m.position.set(x, 0, z); garage.add(m); });
}

/* ───── камеры ───── */
const VIEW = {
  1: { eye: [4.1, 2.2, 9.6], look: [0.75, 1.32, 0], fov: 25, sun: [-4.5, 7, 7], box: [-13, 13, 9, -9], at: [1.5, 0, -3] },
  2: { eye: [2.6, 2.5, 9.4], look: [0.1, 0.92, 0], fov: 26, sun: [-4, 7, 7], box: [-10, 10, 8, -8], at: [0, 0, -2] },
};
let view = 1;
const dbg = k => Q.get(k) && Q.get(k).split(',').map(Number);
function setView(n) {
  view = VIEW[n] ? n : 1; const V = VIEW[view];
  roadScene.visible = view === 1; garage.visible = view === 2;
  sun.target.position.set(...V.at); sun.position.set(V.at[0] + V.sun[0], V.sun[1], V.at[2] + V.sun[2]).addScaledVector(v3.set(...V.sun).normalize(), 6);
  const c = sun.shadow.camera; [c.left, c.right, c.top, c.bottom] = V.box; c.near = 1; c.far = 34; c.updateProjectionMatrix();
  document.querySelectorAll('nav button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.cam === view));
  size();
}
function size() {
  const w = innerWidth, h = innerHeight, V = VIEW[view], a = w / h;
  R.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); R.setSize(w, h, false);
  cam.aspect = a; const f = (dbg('fov') || [V.fov])[0];
  cam.fov = a >= 1.6 ? f : 2 * Math.atan(Math.tan(f * Math.PI / 360) * 1.6 / a) * 180 / Math.PI;   // уже экран — держим ширину
  cam.position.set(...(dbg('eye') || V.eye)); cam.lookAt(...(dbg('look') || V.look)); cam.updateProjectionMatrix();
}
addEventListener('resize', size);
addEventListener('keydown', e => { if (e.key === '1' || e.key === '2') setView(+e.key); });
document.querySelectorAll('nav button').forEach(b => b.onclick = () => setView(+b.dataset.cam));
if (Q.get('ui') === '0') document.querySelector('nav').remove();

/* ───── кадр ───── */
function blink(t) { const p = t % 3.7; return p < 0.16 ? Math.max(0.08, Math.abs(p - 0.08) / 0.08) : 1; }
function step(t) {
  const d = t * SPEED;
  const b = blink(t + 1.6); for (const g of eyeSets) for (const e of g.children) e.scale.y = (e.userData.h ??= e.scale.y) * b;
  if (view === 1) {
    for (const q of batches) place(q, d);
    for (const m of movers) m.o.position.set(wrap(m.x - (SPEED - m.v) * t * (m.k || 1), m.span || SPAN, m.z), m.o.position.y, m.z);
    for (const m of mills) m.rotation.z = -t * 0.7;
    mixers.forEach(m => m.setTime(t));
    for (const c of coins) {
      const x = wrap(c.x - d, SPAN, 0), near = THREE.MathUtils.clamp((x - 0.55) / 0.35, 0, 1);   // доехал — монетка собрана
      c.o.visible = x > 0.55; c.o.scale.setScalar(near || .001); c.o.position.set(x, 0.42 + (1 - near) * .5 + Math.sin(t * 3 + c.x) * .04, 0); c.o.rotation.y = t * 2.6 + c.x;
    }
    for (const w of hero.wheels) w.rotation.x = hero.front * d / hero.r;
    hero.body.position.y = hero.body.userData.y0 + (Math.sin(t * 7.1) * .022 + Math.sin(t * 11.3) * .010) / hero.k;
    hero.body.rotation.x = Math.sin(t * 5.3 + 1) * .022;
    hero.body.rotation.z = Math.sin(t * 6.1) * .012;
  } else {
    pad.rotation.y = 0.12 + Math.sin(t * 0.5) * 0.3;       // помост покачивается: лица всегда видны
    garageCars.forEach((c, i) => { c.body.position.y = c.body.userData.y0 + Math.max(0, Math.sin(t * 2.2 - i * 1.1)) * .025 / c.k; });
  }
}
const stats = { ms: 0 };
const clock = new THREE.Clock(); let tFix = Q.has('t') ? +Q.get('t') : null, hold = false;
function loop() { if (!hold) { step(tFix ?? clock.getElapsedTime()); R.render(scene, cam); } requestAnimationFrame(loop); }

(async () => {
  await Promise.all(Object.keys(FILES).map(load));
  const roofMap = await new THREE.ImageLoader().loadAsync(KIT + 'city-kit-suburban/Textures/variation-a.png');
  for (const n of ['house', 'house2']) M[n].root.traverse(o => { if (o.isMesh) { const m = o.material.map = o.material.map.clone(); m.source = new THREE.Source(roofMap); m.needsUpdate = true; } });
  for (const n of Object.keys(FILES)) if (SCALE[n]) fit(n);
  makeBush(); buildRoad(); buildGarage(); setView(+(Q.get('cam') || 1)); loop();
  window.__probe = {
    ready: true, view: setView, at(t) { tFix = t; step(t); R.render(scene, cam); },
    info() { R.render(scene, cam); const i = R.info; return { calls: i.render.calls, tris: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures }; },
    /* честный замер: после каждого кадра читаем пиксель — ждём видеокарту */
    bench(n = 200) { hold = true; const gl = R.getContext(), px = new Uint8Array(4), a = []; for (let i = 0; i < n; i++) { const s = performance.now(); step(i / 60); R.render(scene, cam); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); a.push(performance.now() - s); } hold = false; a.sort((x, y) => x - y); return { median: a[n >> 1], p95: a[Math.floor(n * .95)] }; },
    /* стык прокрутки: где предмет исчезает/появляется в координатах кадра (|x| > 1 — за краем) */
    seam() { let L = -9, Rr = 9; const p = new THREE.Vector3(); const chk = (z, span, half) => { p.set(mid(z) - span / 2 + half, 0, z).project(cam); L = Math.max(L, p.x); p.set(mid(z) + span / 2 - half, 0, z).project(cam); Rr = Math.min(Rr, p.x); };
      for (const b of batches) for (const i of b.list) chk(i[1], SPAN, 2); for (const m of movers) chk(m.z, m.span || SPAN, m.span ? (m.k > .3 ? 14 : 4) : 2); return { left: L, right: Rr }; },
    sizes() { const o = {}; for (const n in SCALE) if (M[n] && M[n].obj) { const b = new THREE.Box3().setFromObject(M[n].obj); o[n] = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z, b.min.y].map(v => +v.toFixed(2)); } return o; },
  };
})().catch(e => { console.error('Проба не загрузилась: ' + e.message); });
