// Картинки для 2D-запаса: снимки ТЕХ ЖЕ гранёных моделей, что едут в 3D: герои (32c-hero3d.js, make) со всеми скинами и без колёс,
// колесо, мастер, поезд с вагоном и тоннелем, робот, монстрики (17b-plat3d.js, propParts).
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
/* Внутри Hero3D: колесо, как лежит в 3D-ремонте (wheelShot), по центру рамки — картинка крутится вокруг середины. */
function shootWheel(HI, SIDE, Q) {
  var h = make('monster', 1, null), w = h.wheels[0], o = new T3.Group(), sc = new T3.Scene(), d = new T3.DirectionalLight('#ffffff', 2.3), hw = 0.34, cam = new T3.OrthographicCamera(-hw, hw, hw, -hw, 0.1, 50);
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

const ANCHOR = "function prop(kind, col) {", src = readFileSync(join(ROOT, "index.html"), "utf8");
if (src.split(ANCHOR).length !== 2) { console.error("якорь съёмки в index.html не один: " + ANCHOR); process.exit(1); }
const ANCH2 = "return { wheelShot: wheelShot,";
if (src.split(ANCH2).length !== 2) { console.error("якорь съёмки героя в index.html не один: " + ANCH2); process.exit(1); }
const YAWS = {};                                    // разворот к зрителю, рад; нет в списке — 0,8, как в 3D-поездке (P3.heroYaw)
const html = src.replace(ANCHOR, () => "window.__shoot = " + shoot + ";\nwindow.__shootTrain = " + shootTrain + ";\n" + ANCHOR)
  .replace(ANCH2, () => `var YAWS = ${JSON.stringify(YAWS)};\nwindow.__shootCar = ${shootCar};\nwindow.__shootWheel = ${shootWheel};\n${ANCH2}`);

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
function save(name, im, note = "") {
  const kb = {}, to = OUT ? join(OUT, name) : join(ROOT, "assets", paths[name] || "world/vehicles/" + name);
  mkdirSync(dirname(to), { recursive: true });
  for (const e of ["png", "webp"]) { const b = Buffer.from(im[e].split(",")[1], "base64"); writeFileSync(to + "." + e, b); kb[e] = Math.round(b.length / 1024); }
  console.log(`  ${name}: ${im.w}×${im.h}${note}, png ${kb.png} КБ, webp ${kb.webp} КБ`);
}
const want = n => ONLY.some(o => n.startsWith(o));
for (const [kind, ry, names] of JOBS) if (want(names[0])) {
  const r = await p.evaluate(([k, ry, n, S, H, Q]) => window.__shoot(k, ry, n, S, H, Q), [kind, ry, names.length, SIDE, HI, Q]);
  r.forEach((im, i) => save(names[i], im, `, смотрит ${Math.cos(ry) > 0 ? "вправо" : "влево"}`));
}
for (const id in CARS) if (want(id)) for (const im of await p.evaluate(a => window.__shootCar(...a), [id, ...CARS[id], 2000, Q])) save(im.name, im, `, модель ${im.fill}`);
for (const n in TRAIN) if (want(n)) save(n, await p.evaluate(a => window.__shootTrain(...a), [TRAIN[n][0], TRAIN[n][1], TILT, 170, 420, 440, 0.25, Q]));
if (want("wheel")) save("wheel", await p.evaluate(([H, S, Q]) => {
  const c = window.__shootWheel(H, S, Q), a = c.getContext("2d").getImageData(0, 0, S, S).data; let m = 0;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (a[(y * S + x) * 4 + 3] > 8) m = Math.max(m, Math.abs(x - S / 2), Math.abs(y - S / 2));
  const r = document.createElement("canvas"), g = r.getContext("2d"); r.width = r.height = H; g.imageSmoothingQuality = "high"; g.drawImage(c, S / 2 - m, S / 2 - m, 2 * m, 2 * m, 0, 0, H, H);
  return { w: H, h: H, png: r.toDataURL("image/png"), webp: r.toDataURL("image/webp", Q) };
}, [320, SIDE, Q]));
await browser.close(); process.exit();
