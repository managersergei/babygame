/* ГЕРОИ ПРОБЫ: кузова Car Kit (Kenney, CC0) в пропорциях «чиби» — короче, выше, на больших колёсах;
   цвета и лица — по нынешним спрайтам игры (assets/cars/players). Нос модели смотрит в +z. */
import * as THREE from '../../vendor/three/three.module.min.js';
import { mergeGeometries } from '../../vendor/three/utils/BufferGeometryUtils.js';

const mat = (c, o) => new THREE.MeshLambertMaterial({ color: c, ...o });
const add = (p, g, m, x = 0, y = 0, z = 0, cast = true) => { const a = new THREE.Mesh(g, m); a.position.set(x, y, z); a.castShadow = cast; a.receiveShadow = cast; p.add(a); return a; };

/* ───── перекраска палитры набора: правило (оттенок°, насыщенность, яркость) → новое или null ───── */
export function recolor(tex, rule) {
  const im = tex.image, c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const r = p[i] / 255, g = p[i + 1] / 255, b = p[i + 2] / 255, v = Math.max(r, g, b), k = v - Math.min(r, g, b);
    let h = k ? (v === r ? ((g - b) / k) % 6 : v === g ? (b - r) / k + 2 : (r - g) / k + 4) * 60 : 0; if (h < 0) h += 360;
    const n = rule(h, v ? k / v : 0, v); if (!n) continue;
    const [H, Sx, V0] = n, V = Math.min(1, V0), f = q => { const t = (q + H / 60) % 6; return V - V * Sx * Math.max(0, Math.min(t, 4 - t, 1)); };
    p[i] = f(5) * 255; p[i + 1] = f(3) * 255; p[i + 2] = f(1) * 255;
  }
  x.putImageData(d, 0, 0);
  const t = tex.clone(); t.source = new THREE.Source(c); t.needsUpdate = true; return t;
}
const isGrey = (s, v) => s < .27 && v > .36 && v < .68;
const isGlass = (h, s, v) => h > 195 && h < 218 && s > .03 && s < .2 && v > .97;
const PAINT = {
  truck: (h, s, v) => isGlass(h, s, v) ? [225, .5, .3] : h > 125 && h < 175 && s > .3 ? [32, .9, .97 + (v - .7) * .6] : isGrey(s, v) ? [228, .22, v * .62] : null,
  police: (h, s, v) => isGlass(h, s, v) ? [225, .5, .3] : isGrey(s, v) ? [208, .78, .78 + (v - .45) * .9] : null,
  firetruck: (h, s, v) => isGlass(h, s, v) ? [225, .5, .3] : (h < 22 || h > 350) && s > .5 ? [357, .8, v * .95] : null,
};

/* body: растяжение кузова; lift: подъём; wheel: радиус, вынос вбок, места осей; eye и mouth — в координатах готовой машинки */
const SPEC = {
  truck: { body: [1.12, 1.22, .84], lift: .52, wheel: { r: .54, w: .5, x: .74, zf: .74, zb: -.74 },
    eye: { x: .255, y: 1.77, z: .56, r: .27, tilt: -.42 }, lid: '#ff9a22', mouth: { y: 1.13, z: 1.27, w: .74, h: .27 }, chin: '#ff9a22' },
  firetruck: { body: [1.06, 1.06, .74], lift: .06, wheel: { r: .4, w: .34, x: .6, zf: .72, zb: -.62 },
    eye: { x: .28, y: 1.4, z: 1.03, r: .29, tilt: -.05 }, lid: '#e8333c', mouth: { y: .7, z: 1.32, w: .78, h: .29 }, chin: '#e8333c' },
  police: { body: [1.06, 1.2, .8], lift: .06, wheel: { r: .38, w: .32, x: .57, zf: .66, zb: -.66 },
    eye: { x: .25, y: 1.22, z: .47, r: .26, tilt: -.5 }, lid: '#3f8fe0', mouth: { y: .56, z: 1.29, w: .68, h: .25 }, chin: '#3f8fe0' },
};

/* ───── лицо: белок, голубая радужка, зрачок, блик, веко-полушарие цвета кузова ───── */
const ball = new THREE.SphereGeometry(1, 28, 18), cap = new THREE.SphereGeometry(1.05, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2);
const flatDisc = new THREE.CircleGeometry(1, 28);
export const faces = [];
function face(parent, S, gaze) {
  const white = mat('#ffffff', { emissive: '#a9b2c8', emissiveIntensity: .3 }), basic = c => new THREE.MeshBasicMaterial({ color: c });
  const iris = basic('#38b2d8'), pupil = basic('#15161f'), glint = basic('#ffffff'), lidM = mat(S.lid, { side: THREE.DoubleSide }), E = S.eye;
  const lids = [], looks = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Group(); e.position.set(s * E.x, E.y, E.z); e.rotation.x = E.tilt; e.scale.set(E.r, E.r * 1.14, E.r * .42); parent.add(e);
    add(e, ball, white, 0, 0, 0);
    const look = new THREE.Group(); e.add(look); looks.push([look, s]);
    /* кружки лежат на белке: чуть выше поверхности, каждый следующий выше предыдущего */
    for (const [m, r, dx, dy, up] of [[iris, .52, 0, 0, 1.02], [pupil, .33, 0, 0, 1.05], [glint, .13, .15, .2, 1.08]]) {
      const g = new THREE.SphereGeometry(up, 20, 10, 0, Math.PI * 2, 0, Math.asin(r / up)); g.rotateX(Math.PI / 2);
      const q = add(look, g, m, 0, 0, 0, false); q.rotation.set(-dy, dx, 0);
    }
    const lid = add(e, cap, lidM, 0, 0, 0, false); lids.push(lid);
  }
  const f = { lids, set(open, gx = gaze, gy = 0) {
    for (const l of lids) l.rotation.x = THREE.MathUtils.lerp(1.45, -.72, open);     // −0.72: прикрыта верхняя четверть глаза
    for (const [l, s] of looks) l.rotation.set(-gy, gx - s * .12, 0);
  } };
  faces.push(f); f.set(1);

  /* рот: открытая улыбка с верхними зубами и языком на бампере цвета кузова */
  const M = S.mouth, w = M.w / 2, h = M.h, chin = new THREE.Shape(), cw = w * 1.42, ch = h * .86, r = h * .6;
  chin.moveTo(-cw + r, -ch); chin.lineTo(cw - r, -ch); chin.quadraticCurveTo(cw, -ch, cw, -ch + r); chin.lineTo(cw, ch - r); chin.quadraticCurveTo(cw, ch, cw - r, ch);
  chin.lineTo(-cw + r, ch); chin.quadraticCurveTo(-cw, ch, -cw, ch - r); chin.lineTo(-cw, -ch + r); chin.quadraticCurveTo(-cw, -ch, -cw + r, -ch);
  const cg = new THREE.ExtrudeGeometry(chin, { depth: .08, bevelEnabled: true, bevelSize: .035, bevelThickness: .035, bevelSegments: 4, curveSegments: 10 });
  add(parent, cg, mat(S.chin), 0, M.y, M.z - .1);
  const z = M.z + .02, top = x => h * (.42 + .3 * (x / w) ** 2), bot = x => h * (-.72 + 1.44 * (x / w) ** 2);
  const band = (a, b, lim, n = 24) => { const sh = new THREE.Shape(); for (let i = 0; i <= n; i++) { const x = -lim + 2 * lim * i / n; sh[i ? 'lineTo' : 'moveTo'](x, a(x)); } for (let i = n; i >= 0; i--) { const x = -lim + 2 * lim * i / n; sh.lineTo(x, Math.min(a(x), b(x))); } return new THREE.ShapeGeometry(sh); };
  add(parent, band(top, bot, w), basic('#6b1626'), 0, M.y, z, false);
  add(parent, band(top, x => Math.max(bot(x), top(x) - h * .3), w * .86), basic('#ffffff'), 0, M.y, z + .008, false);
  add(parent, band(x => Math.max(bot(x), h * (-.3 - .9 * (x / w) ** 2)), bot, w * .5), basic('#ff7f8e'), 0, M.y, z + .008, false);
}

/* протектор: косые бруски по ободу, одной сеткой */
function tread(r, w) {
  const a = [], n = 14, m = new THREE.Matrix4(), q = new THREE.Quaternion();
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
    const g = new THREE.BoxGeometry(w * .56, r * .13, r * .2); g.applyQuaternion(q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), s * .45));
    g.translate(s * w * .24, r * .97, 0); g.applyMatrix4(m.makeRotationX((i + (s > 0 ? .5 : 0)) / n * Math.PI * 2)); a.push(g);
  }
  return mergeGeometries(a);
}
function flame() {                                          // наклейка-пламя на борту, как у спрайта
  const s = new THREE.Shape(); s.moveTo(.42, 0); s.quadraticCurveTo(.4, .2, .2, .2); s.quadraticCurveTo(.0, .18, -.42, .3); s.quadraticCurveTo(-.2, .14, -.08, .1);
  s.quadraticCurveTo(-.3, .1, -.52, .08); s.quadraticCurveTo(-.25, 0, -.08, -.02); s.quadraticCurveTo(-.25, -.08, -.38, -.14); s.quadraticCurveTo(0, -.2, .25, -.16); s.quadraticCurveTo(.4, -.12, .42, 0);
  return new THREE.ShapeGeometry(s, 10);
}

/* M — загруженные модели; возвращает машинку высотой height, нос в +x */
export function hero(M, name, height, gaze = 0) {
  const S = SPEC[name], src = M[name].root, g = new THREE.Group(), body = new THREE.Group(), wheels = []; g.add(body);
  let b = null; src.traverse(o => { if (o.name === 'body') b = o; });
  const inner = b.clone(true), map = M[name].paint ??= recolor(b.material.map, PAINT[name]), paint = b.material.clone(); paint.map = map;
  inner.traverse(o => { if (o.isMesh) o.material = paint; });
  inner.scale.set(...S.body); inner.position.set(b.position.x * S.body[0], b.position.y * S.body[1], b.position.z * S.body[2]); body.add(inner);
  body.position.y = S.lift;
  const f = new THREE.Group(); f.position.y = -S.lift; body.add(f);           // лицо качается вместе с кузовом
  face(f, S, gaze);
  const W = S.wheel, wsrc = (name === 'truck' ? M.bigwheel.root : src.getObjectByName('wheel-front-left'));
  let wm = null; wsrc.traverse(o => { if (o.isMesh) wm ??= o; });
  wm.geometry.computeBoundingBox(); const wb = wm.geometry.boundingBox, wr = (wb.max.y - wb.min.y) / 2, ww = wb.max.x - wb.min.x;
  const tr = name === 'truck' ? tread(W.r, W.w) : null, trM = mat('#33333d');
  for (const s of [-1, 1]) for (const z of [W.zf, W.zb]) {
    const w = new THREE.Group(); w.position.set(s * W.x, W.r, z); g.add(w); wheels.push(w);
    const t = new THREE.Group(); t.rotation.y = s < 0 ? Math.PI : 0; w.add(t);
    const m = add(t, wm.geometry, wm.material); m.scale.set(W.w / ww, W.r / wr, W.r / wr);
    if (tr) add(w, tr, trM);
  }
  if (name === 'truck') {
    const dark = mat('#4a4b5e');
    for (const z of [W.zf, W.zb]) { const a = add(g, new THREE.CylinderGeometry(.09, .09, W.x * 2, 12), dark, 0, W.r, z); a.rotation.z = Math.PI / 2; const st = add(g, new THREE.CylinderGeometry(.13, .16, .42, 12), dark, 0, W.r + .16, z); st.userData.k = 1; }
    add(g, new THREE.BoxGeometry(.5, .14, 1.7), dark, 0, W.r + .2, 0);
    for (const x of [-.3, 0, .3]) add(f, new THREE.SphereGeometry(.085, 14, 10), mat('#ffc83d', { emissive: '#ff9a22', emissiveIntensity: .35 }), x, S.lift + 1.3 * S.body[1], .2);
    for (const s of [-1, 1]) for (const [k, c, o] of [[1.12, '#e8412e', .012], [.78, '#ffd83d', .02]]) {
      const fl = add(f, flame(), new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide }), s * (.55 * S.body[0] + o), S.lift + .8 * S.body[1], .06, false);
      fl.rotation.y = -Math.PI / 2; fl.scale.setScalar(k * .9);
    }
  }
  g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g), k = height / (box.max.y - box.min.y);
  g.scale.setScalar(k); g.rotation.y = Math.PI / 2;
  const holder = new THREE.Group(); holder.add(g); body.userData.y0 = body.position.y;
  return { holder, body, wheels, front: 1, r: W.r * k, k };
}
