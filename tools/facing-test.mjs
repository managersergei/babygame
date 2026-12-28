import { createRequire } from "node:module"; import { pathToFileURL } from "node:url"; import { existsSync, readdirSync } from "node:fs";
/* Загрузчик такой же, как в остальных тестах: playwright ищется в нескольких местах, а
   браузер сначала пробуется штатный. Раньше здесь были прошиты путь к чужому проекту
   (~/Documents/pf) и конкретная сборка chromium для macOS ARM — на раннере CI такого нет. */
async function loadChromium() { for (const b of [import.meta.url, pathToFileURL(process.cwd() + "/").href, pathToFileURL(process.env.HOME + "/Documents/pf/").href]) for (const n of ["playwright", "@playwright/test"]) { try { const r = createRequire(b); const m = await import(pathToFileURL(r.resolve(n)).href); const c = m.chromium ?? m.default?.chromium; if (c) return c; } catch {} } throw new Error("playwright не найден"); }
function cachedChrome() { const cache = `${process.env.HOME}/Library/Caches/ms-playwright`; if (!existsSync(cache)) return null; for (const d of readdirSync(cache).filter(d => /^chromium(_headless_shell)?-\d+$/.test(d)).sort((a, b) => +b.match(/\d+$/)[0] - +a.match(/\d+$/)[0])) for (const l of ["chrome-headless-shell-mac-arm64/chrome-headless-shell", "chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"]) { const p = `${cache}/${d}/${l}`; if (existsSync(p)) return p; } return null; }
const chromium = await loadChromium();
let browser; try { browser = await chromium.launch(); } catch { browser = await chromium.launch({ executablePath: cachedChrome() }); }
const B = (process.env.BASE || "http://127.0.0.1:8765/");
import { readFileSync } from "node:fs";
let fail = 0;
const ck = (n, ok, d) => { console.log(`  ${ok ? "ok " : "FAIL"} ${n}${d !== undefined ? ": " + d : ""}`); if (!ok) fail++; };
async function open(url, vp, st) {
  const p = await browser.newPage({ viewport: vp || { width: 1280, height: 800 } });
  p.on("pageerror", e => { console.log("  PAGEERROR", e.message); fail++; });
  await p.addInitScript(s => { for (const k in s) localStorage.setItem(k, s[k]); }, { "babygame.parent": "1", "babygame.mic": "0", ...st });
  await p.goto(B + url);
  await p.waitForFunction(() => window.__bg && window.__bg().state !== "load" && window.__bg().imgs > 60, null, { timeout: 30000 });
  await p.evaluate(() => {                              // покадровый сборщик: что spr() нарисовал в каждом кадре
    window.__fr = []; const f = t => { window.__fr.push({ t, d: window.__probe() }); if (window.__fr.length > 900) window.__fr.shift(); requestAnimationFrame(f); };
    window.__probe(); requestAnimationFrame(f);
  });
  return p;
}
const take = async (p, ms) => { await p.evaluate(() => { window.__fr = []; }); await p.waitForTimeout(ms); return p.evaluate(() => window.__fr); };

/* Движение одного спрайта между соседними кадрами. world — скорость относительно ДОРОГИ (кто едет или
   бежит по земле: обгоняемая машина на экране уходит назад, но едет вперёд), иначе — по экрану. */
function motion(frames, re, world) {
  let good = 0, bad = 0, sum = 0;
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1].d.filter(s => re.test(s.n)), b = frames[i].d.filter(s => re.test(s.n));
    for (const s of b) {
      const pos = q => q.x + (world ? q.carX : 0);
      const prev = a.filter(q => q.n === s.n && Math.abs(q.x - s.x) < 60).sort((q, r) => Math.abs(q.x - s.x) - Math.abs(r.x - s.x))[0];
      if (!prev) continue;
      const v = pos(s) - pos(prev);
      if (Math.abs(v) < 0.15) continue;
      const base = s.n.replace(/_[bc]$/, m => (s.n in FACE ? m : ""));
      const look = (FACE[base] || 1) * Math.sign(s.sx);
      sum += v; if (Math.sign(v) === look) good++; else bad++;
    }
  }
  return { good, bad, sum };
}
function face(name, m, dir) {
  const okd = !dir || Math.sign(m.sum) === dir;
  ck(name, m.good >= 8 && m.bad <= m.good * 0.03 && okd, `по ходу ${m.good}, спиной ${m.bad}, едет ${m.sum > 0 ? "вправо" : "влево"}`);
}

let p = await open("?test=1");
const FACE = await p.evaluate(() => window.__face());

console.log("1) таблица FACE в игре совпадает с WORLD_FACE в check_dirs.py");
const py = readFileSync("tools/check_dirs.py", "utf8"), blk = py.slice(py.indexOf("WORLD_FACE = {"), py.indexOf("def check_world"));
const wf = Object.fromEntries([...blk.matchAll(/"(\w+)": "(left|right)"/g)].map(m => [m[1], m[2] === "right" ? 1 : -1]));
const diff = Object.keys(wf).filter(k => FACE[k] !== wf[k]);
ck("расхождений нет", Object.keys(wf).length > 15 && !diff.length, diff.join(",") || Object.keys(wf).length + " имён");

console.log("2) гараж");
face("птица", motion(await take(p, 3000), /^bird/), 1);
for (let i = 0; i < 4; i++) {                              // какую машинку выбрали — та и едет
  const near = (fr, f) => { const n = {}; for (const q of fr) for (const s of q.d) if (/^(monster|fire|race|police)(_body)?$/.test(s.n) && f(s)) n[s.n] = 1; return Object.keys(n).join(); };
  await p.waitForTimeout(900);
  const g0 = near(await take(p, 200), s => Math.abs(s.x - 640) < 40);
  const q = await open("?s=play&test=1", null, { "babygame.pick": JSON.stringify({ c: i, g: "endless", m: "full" }) });
  const g1 = near(await take(q, 400), () => true);
  await q.close();
  ck("машинка в поездке — та же, что в гараже", g0 && g0 === g1, `${g0} → ${g1}`);
  await p.keyboard.press("ArrowRight");
}
await p.close();

console.log("3) бесконечный режим: небо, дорога, робот, поломка, мастерская");
p = await open("?s=endless&test=1&st=0");
const S = await p.evaluate(() => window.__rows().S);
const put = (o, ahead) => p.evaluate(([o, a]) => { const c = window.__car(); window.__phys().quiet(); window.__act('clear'); for (const k in o) if (k[0] === "$") { o[k.slice(1)] = o[k] * c.S; delete o[k]; } o.x = c.x + a * c.S; o.ph = 0; window.__put(o); }, [o, ahead]);
for (const [nm, o, re, world, dir] of [
  ["птица", { t: "bird", y: 150, $sp: 60, met: 1 }, /^bird/, false, -1],
  ["самолёт", { t: "plane", y: 150, $sp: 60, met: 1 }, /^plane$/, false, -1],
  ["бабочка", { t: "butterfly", y: 250, met: 1 }, /^butterfly/, false, -1],
  ["ёжик", { t: "hedgehog", met: 1 }, /^hedgehog/, true, -1],
  ["овечка убегает", { t: "sheep", run: 0.01 }, /^sheep/, true, 1],
  ["монстрик a", { t: "mon", skin: "monster_a", said: 1 }, /^monster_a/, true, -1],
  ["монстрик d", { t: "mon", skin: "monster_d", said: 1 }, /^monster_d/, true, -1],
  ["попутная машина", { t: "traffic", kind: "car_red", sp: 0.5, passed: 1 }, /^car_red$/, true, 1],
  ["попутный экскаватор", { t: "traffic", kind: "excavator", sp: 0.5, passed: 1 }, /^excavator$/, true, 1],
]) { await put(o, o.t === "mon" ? 850 : 420);   // монстрика — дальше: доедет до машинки, и поездка кончится
  face(nm, motion(await take(p, 700), re, world), dir); }
await put({ t: "rail", train: 1, p: 0.05, cars: 2, said: 1, met: 1, done: 0 }, 900);
face("поезд", motion(await take(p, 900), /^train$/, true), -1);
await p.evaluate(() => window.__act("chase")); face("робот догоняет", motion(await take(p, 600), /^robot$/, true), 1);
await p.evaluate(() => window.__act("flee")); face("робот убегает", motion(await take(p, 500), /^robot$/, true), -1);

/* Колесо: крутится по ходу качения и не крутится на месте. */
function wheel(frames, re) {
  let good = 0, bad = 0, idle = 0;
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1].d.find(s => re.test(s.n)), b = frames[i].d.find(s => re.test(s.n));
    if (!a || !b) continue;
    const dx = b.x - a.x, dr = b.rot - a.rot;
    if (Math.abs(dx) < 0.05) { if (Math.abs(dr) > 0.03) idle++; } else if (Math.abs(dx) > 0.3 && dr) { if (Math.sign(dx) === Math.sign(dr)) good++; else bad++; }
  }
  return { good, bad, idle };
}
await p.evaluate(() => window.__act("crash"));
let w = wheel(await take(p, 2000), /^wheel$/);
ck("отлетевшее колесо катится по ходу", w.good > 8 && !w.bad && w.idle < 3, JSON.stringify(w));
await p.close();
p = await open("?s=repair&ph=ask&test=1");
await p.waitForTimeout(300);
await p.evaluate(() => { window.__roll(); window.__act("fly"); });
w = wheel(await take(p, 600), /^wheel$/);
ck("колесо летит к машинке и крутится туда же", w.good > 5 && w.bad <= 1, JSON.stringify(w));
await p.close();

console.log("4) заставка и «руль» (2D)");
p = await open("?s=intro&test=1");
face("машинка на заставке", motion(await take(p, 1200), /^(monster|fire|race|police)(_body)?$/), 1);
await p.close();
p = await open("?s=lane&test=1");
for (const [t, lane, dir] of [["bird", 1, 1], ["bird", -1, -1], ["hedgehog", 1, 1], ["hedgehog", -1, -1]]) {
  await p.evaluate(([t, lane]) => { const L = window.__lane(); L.quiet(); L.ln.objs.length = 0; L.ln.spawnZ = L.ln.decorZ = L.ln.skyZ = 9; const o = L.push(L.kinds.find(k => k.t === t) || { t, h: 56 }, lane, 0.6); if (t === "bird") o.sky = o.decor = true; else o.done = "x"; }, [t, lane]);
  face(`«руль»: ${t} ${lane > 0 ? "справа" : "слева"}`, motion(await take(p, 900), new RegExp("^" + t)), dir);
}
await p.close();

console.log("4б) 3D-поездка: робот и монстрик — лицом по ходу");
{
  let b3; const args = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
  try { b3 = await chromium.launch({ args }); } catch { b3 = await chromium.launch({ args, executablePath: cachedChrome() }); }
  p = await b3.newPage({ viewport: { width: 844, height: 390 } });
  await p.addInitScript(() => { localStorage.setItem("babygame.parent", "1"); localStorage.setItem("babygame.mic", "0"); });
  await p.goto(B + "?s=endless&test=1&st=0&3d=1");
  const on = await p.waitForFunction(() => window.__bg && window.__bg().p3d.st === 2, null, { timeout: 40000 }).then(() => true, () => false);
  ck("3D-сцена включилась", on);
  /* v — ход по земле между кадрами, look — куда повёрнуто лицо модели (косинус разворота). Первые кадры после смены хода — сам разворот. */
  const go = (act, key) => p.evaluate(([act, key]) => new Promise(done => {
    const c = window.__car(); window.__phys().quiet(); window.__act("clear");
    if (act === "mon") window.__put({ t: "mon", skin: "monster_a", said: 1, ph: 0, hit: true, x: c.x + 700 * c.S }); else window.__act(act);
    let n = 0, last = null, good = 0, bad = 0; const t0 = performance.now();
    const f = () => {
      window.__phys().quiet();
      const b = window.__bg(), car = window.__car(), o = act === "mon" ? window.__rows().objs.find(q => q.t === "mon") : null;
      const x = act === "mon" ? (o ? o.o.x : null) : car.x - b.robotDx * car.S, look = b.p3d.faces[key], t = performance.now() - t0;
      if (last !== null && x !== null && t > 900 && Math.abs(x - last) > 1) { if (Math.sign(x - last) === Math.sign(look)) good++; else bad++; }
      last = x; if (++n < 400 && t < 2600 && (act === "mon" ? o : b.chase.on)) requestAnimationFrame(f); else done({ good, bad });
    };
    requestAnimationFrame(f);
  }), [act, key]);
  for (const [nm, act, key] of [["робот догоняет", "chase", "robot"], ["робот отстаёт", "flee", "robot"], ["монстрик бежит", "mon", "mon"]]) { const r = await go(act, key); ck("3D: " + nm, r.good >= 3 && !r.bad, JSON.stringify(r)); }
  await b3.close();
}

console.log("5) у обочины ничего не возникает и не пропадает посреди кадра");
for (const vp of [{ width: 1280, height: 800 }, { width: 1211, height: 908 }, { width: 844, height: 390 }, { width: 700, height: 900 }]) {
  p = await open("?s=endless&test=1&st=0&fast=3", vp);
  const r = await p.evaluate(() => new Promise(done => {
    const old = new Map(), oldO = new Map(), bad = [], t0 = performance.now(); let n = 0, first = true, rows = 0, th = 0;
    const f = () => {
      const q = window.__rows(), cur = new Map(q.rows.map(s => [s.id, s])), M = 2 * q.S;
      window.__phys().quiet();
      if (q.state === "play") {
        if (!first) {
          for (const s of q.rows) { const o = old.get(s.id);
            if (!o) { rows++; if (s.cx - s.ww < q.W + M && s.cx + s.ww > -M) bad.push(`+${s.nm} ${Math.round(s.cx - s.ww)}/${q.W}`); }
            else if (o.nm !== s.nm) bad.push(`${o.nm}→${s.nm}`); }
          for (const [id, s] of old) if (!cur.has(id) && s.cx + s.ww > M && s.cx - s.ww < q.W) bad.push(`-${s.nm} ${Math.round(s.cx)}`);
          for (const o of q.objs) if (!oldO.has(o.o) && o.sx < q.W + 60 * q.S) bad.push(`объект ${o.t} ${Math.round(o.sx)}`);
        }
        first = false; old.clear(); for (const [k, v] of cur) old.set(k, v);
        oldO.clear(); for (const o of q.objs) oldO.set(o.o, 1);
        if (++n % 200 === 0) window.__th().set(++th);          // смена локации на ходу
      }
      if (performance.now() - t0 > 15000) done({ bad, rows, n, state: q.state }); else requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  }));
  ck(`${vp.width}×${vp.height}`, !r.bad.length && r.rows > 6, `новых у обочины ${r.rows}, кадров ${r.n}, ${r.bad.length ? r.bad.slice(0, 6).join("; ") : "всё въехало из-за края"}`);
  await p.close();
}
await browser.close();
console.log(fail ? "ПРОВАЛОВ: " + fail : "ВСЁ ОК");
process.exit(fail ? 1 : 0);
