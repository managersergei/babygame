// Дорога поездки сбоку не пустеет: 3 зерна по 5 минут, ребёнок прыгает; слова выучены и новый ребёнок (LEVELS.md, «Что и когда открывается»).
// node tools/road-mix-test.mjs   Каждый открытый вид препятствия — в первые 90 с после порога, препятствие — раз в 8–14 с,
// низкая звезда — не реже 8 с, трамплин — в первые 60 с езды, погоня — не раньше порога, урок не обрывает похвалу. Время игровое: 5 минут идут несколько секунд.
import { createRequire } from "node:module"; import { pathToFileURL } from "node:url"; import { existsSync, readdirSync } from "node:fs";
async function loadChromium() { for (const b of [import.meta.url, pathToFileURL(process.cwd() + "/").href, pathToFileURL(process.env.HOME + "/Documents/pf/").href]) for (const n of ["playwright", "@playwright/test"]) { try { const r = createRequire(b); const m = await import(pathToFileURL(r.resolve(n)).href); const c = m.chromium ?? m.default?.chromium; if (c) return c; } catch {} } throw new Error("playwright не найден"); }
function cachedChrome() { const cache = `${process.env.HOME}/Library/Caches/ms-playwright`; if (!existsSync(cache)) return null; for (const d of readdirSync(cache).filter(d => /^chromium(_headless_shell)?-\d+$/.test(d)).sort((a, b) => +b.match(/\d+$/)[0] - +a.match(/\d+$/)[0])) for (const l of ["chrome-headless-shell-mac-arm64/chrome-headless-shell", "chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"]) { const p = `${cache}/${d}/${l}`; if (existsSync(p)) return p; } return null; }
const chromium = await loadChromium();
let browser; try { browser = await chromium.launch(); } catch { browser = await chromium.launch({ executablePath: cachedChrome() }); }
const B = process.env.BASE || "http://127.0.0.1:8765/", DRIVE = 300;
const STEPS = { cone: 15, puddle: 15, ramp: 15, plat: 44, pit: 75, mon: 120, robot: 160 };   // ENDLESS_STEPS из 07-cars.js
let fail = 0;
const ck = (n, ok, v) => { console.log(`${ok ? "ok  " : "FAIL"} ${n}${v === undefined ? "" : " — " + v}`); if (!ok) fail++; };

const PRAISE = ["Молодец!", "Здорово!", "Ты супер!", "Вот это да!", "Отлично!", "Хорошо!", "Здорово едешь!"];
async function ride(known, seed, view) {
  const ctx = await browser.newContext({ viewport: view });
  await ctx.addInitScript(({ DRIVE, STEPS, PRAISE, known }) => {
    try { localStorage.setItem("babygame.parent", "1"); localStorage.setItem("babygame.met", "1"); } catch (e) {}
    /* Все слова выучены — подменяем ответы прогресса в тот миг, когда игра его отдаёт, до старта поездки. */
    let st; if (known) Object.defineProperty(window, "__stats", { get: () => st, set: (s) => { st = s; s.canTeach = () => false; s.known = () => true; } });
    for (const f of ["drawImage", "fill", "stroke", "fillText", "strokeText", "fillRect"]) CanvasRenderingContext2D.prototype[f] = function () {};
    const M = window.__m = { t: 0, drive: 0, gap: 0, gapAt: 0, open: {}, ev: [], low: 0, bad: 0, chase: null, les: 0, cut: [], done: false };
    let said = "", before = "", was = "", talk = false; const log = console.log;
    console.log = (t, ...a) => { const m = /^EV \S+ say (.*)$/.exec(t); if (m) said = JSON.parse(m[1]); else log(t, ...a); };
    const ch = new MessageChannel(), q = []; ch.port1.onmessage = () => { const f = q.shift(); if (f) f(performance.now()); };
    window.requestAnimationFrame = (cb) => { q.push((t) => { cb(t); if (window.__bg && !M.done) look(); }); ch.port2.postMessage(0); return 1; };
    const seen = new WeakMap(), dt = 1 / 60, key = () => { for (const e of ["keydown", "keyup"]) window.dispatchEvent(new KeyboardEvent(e, { code: "Space", key: " ", bubbles: true })); };
    let gap = 0, idle = 0, hop = 0, plat = -99;
    function look() {
      const b = window.__bg(); if (b.state === "load") return;
      M.t += dt;
      if (b.state === "lesson" && was === "play" && talk && PRAISE.includes(before)) M.cut.push(before);   // урок начался поверх похвалы
      was = b.state; talk = b.talking; before = said;
      if (b.state !== "play") {
        if (b.state === "lesson") M.les++;
        if (b.state === "repair" && !b.talking && (idle += dt) > 1.2) { idle = 0; key(); }
        return;
      }
      if (b.empty.on) return;
      const me = window.__car(), S = me.S, objs = window.__rows().objs;
      if (b.spd > 0) { M.drive += dt; if (!b.chase.on || b.chase.flee) gap += dt; }
      for (const k in STEPS) if (M.open[k] == null && b.stars >= STEPS[k]) M.open[k] = M.drive;
      if (b.chase.on && !M.chase) M.chase = { t: M.drive, stars: b.stars };
      let near = !!b.rail && b.rail.train && b.rail.dx > 0 && b.rail.dx < 500;
      for (const w of objs) {
        const d = (w.o.x - me.x) / S; let s = seen.get(w.o);
        if (!s) seen.set(w.o, s = { low: w.t === "star" && w.o.y <= 100 * S });
        if (/^(cone|pit|mon|ball)$/.test(w.t) && d > 0 && d < (w.t === "mon" ? 220 : 170)) near = true;
        if (s.hit || d > 135) continue;
        s.hit = 1;
        if (s.low) {
          M.low++; gap = 0;
          if (objs.some(z => /^(cone|pit|mon)$/.test(z.t) && !z.o.hit && Math.abs(z.o.x - w.o.x) < 90 * S)) M.bad++;
        }
        if (w.t === "plat") { const chain = M.drive - plat < 3; plat = M.drive; if (chain) continue; }   // эстакада — одно препятствие
        if (/^(cone|puddle|ramp|plat|pit|mon|ball|rail)$/.test(w.t)) M.ev.push({ k: w.t, t: M.drive });
      }
      if (gap > M.gap) { M.gap = gap; M.gapAt = M.drive; }
      hop += dt; if (window.__phys().grounded && (near || hop > 8)) { hop = 0; window.__phys().act(); }
      if (M.drive >= DRIVE) M.done = true;
    }
  }, { DRIVE, STEPS, PRAISE, known });
  const p = await ctx.newPage(), errs = []; p.on("pageerror", e => errs.push(e.message));
  await p.goto(`${B}index.html?s=play&rec=1&test=1&3d=0&fixed=1&seed=${seed}`);
  const ok = await p.waitForFunction(() => window.__m && window.__m.done, null, { timeout: 180000, polling: 500 }).then(() => true, () => false);
  const m = await p.evaluate(() => window.__m); await ctx.close();
  return { ok, errs, ...m };
}
const VIEWS = [[3, { width: 1211, height: 908 }], [5, { width: 844, height: 390 }], [21, { width: 1211, height: 908 }]];
const plan = [true, false].flatMap(k => VIEWS.map(v => [k, ...v]));
const res = await Promise.all(plan.map(p => ride(...p)));
res.forEach((r, i) => {
  const n = k => r.ev.filter(e => e.k === k).length, kinds = Object.keys(STEPS).filter(k => k !== "robot");
  console.log(`seed ${plan[i][1]}, ${plan[i][2].width}×${plan[i][2].height}, ${plan[i][0] ? "слова выучены" : "новый ребёнок"}: ${kinds.concat("ball", "rail").map(k => `${k} ${n(k)}`).join(", ")}; низких звёзд ${r.low}`);
  ck(`проехали ${DRIVE} с без ошибок${plan[i][0] ? " и без уроков" : ""}`, r.ok && !r.errs.length && !(plan[i][0] && r.les), r.errs.slice(0, 2).join(" | ") || r.drive.toFixed(0) + " с");
  for (const k of kinds) {
    const o = r.open[k], e = o != null && r.ev.find(e => e.k === k && e.t >= o);
    ck(`${k}: первый раз не позже 90 с после порога`, !!e && e.t - o <= 90, e ? (e.t - o).toFixed(0) + " с" : "не встретился");
  }
  const ramp = r.ev.find(e => e.k === "ramp");
  ck("первый трамплин — в первые 60 с езды", !!ramp && ramp.t <= 60, ramp && ramp.t.toFixed(0) + " с");
  ck("урок не обрывает похвалу", !r.cut.length, r.cut.join(" | ") || 0);
  const from = r.open.cone, all = r.ev.filter(e => e.t >= from), step = (r.drive - from) / all.length;
  ck("препятствие в среднем раз в 8–14 с", step >= 8 && step <= 14, step.toFixed(1) + " с");
  const d = r.ev.filter(e => e.k === "pit" || e.k === "mon").map(e => e.t);
  ck("не больше двух ям и монстриков подряд без передышки 4 с", !d.some((t, j) => j > 1 && t - d[j - 1] < 4 && d[j - 1] - d[j - 2] < 4));
  ck("между низкими звёздами не больше 8 с", r.low > 30 && r.gap <= 8, `${r.gap.toFixed(1)} с на ${r.gapAt.toFixed(0)}-й секунде`);
  ck("низкая звезда не стоит в яме, у конуса и у монстрика", !r.bad, r.bad);
  ck("погоня не раньше порога робота", !!r.chase && r.chase.stars >= STEPS.robot, r.chase ? `${r.chase.stars} звёзд, ${r.chase.t.toFixed(0)} с` : "погони не было");
});
await browser.close();
console.log(fail ? `\nПРОВАЛОВ: ${fail}` : "\nВСЁ ОК");
process.exit(fail ? 1 : 0);
