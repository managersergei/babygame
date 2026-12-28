// Низкие звёзды не реже 8 с езды: пассивная поездка 120 с на трёх зёрнах (бэклог П-21).
// node tools/star-gap-test.mjs   Уроки, поломки, стоянка и погоня во время не входят. Только поездка сбоку.
import { createRequire } from "node:module"; import { pathToFileURL } from "node:url"; import { existsSync, readdirSync } from "node:fs";
async function loadChromium() { for (const b of [import.meta.url, pathToFileURL(process.cwd() + "/").href, pathToFileURL(process.env.HOME + "/Documents/pf/").href]) for (const n of ["playwright", "@playwright/test"]) { try { const r = createRequire(b); const m = await import(pathToFileURL(r.resolve(n)).href); const c = m.chromium ?? m.default?.chromium; if (c) return c; } catch {} } throw new Error("playwright не найден"); }
function cachedChrome() { const cache = `${process.env.HOME}/Library/Caches/ms-playwright`; if (!existsSync(cache)) return null; for (const d of readdirSync(cache).filter(d => /^chromium(_headless_shell)?-\d+$/.test(d)).sort((a, b) => +b.match(/\d+$/)[0] - +a.match(/\d+$/)[0])) for (const l of ["chrome-headless-shell-mac-arm64/chrome-headless-shell", "chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"]) { const p = `${cache}/${d}/${l}`; if (existsSync(p)) return p; } return null; }
const chromium = await loadChromium();
let browser; try { browser = await chromium.launch(); } catch { browser = await chromium.launch({ executablePath: cachedChrome() }); }
const B = process.env.BASE || "http://127.0.0.1:8765/", DRIVE = 120, MAX = 8;
let fail = 0;
const ck = (n, ok, v) => { console.log(`${ok ? "ok  " : "FAIL"} ${n}${v === undefined ? "" : " — " + v}`); if (!ok) fail++; };

async function ride(seed, view) {
  const ctx = await browser.newContext({ viewport: view });
  await ctx.addInitScript((DRIVE) => {
    try { localStorage.setItem("babygame.parent", "1"); localStorage.setItem("babygame.met", "1"); } catch (e) {}
    /* Картинка проверке не нужна: без рисования две минуты идут несколько секунд. */
    for (const f of ["drawImage", "fill", "stroke", "fillText", "strokeText", "fillRect"]) CanvasRenderingContext2D.prototype[f] = function () {};
    const M = window.__m = { t: 0, drive: 0, max: 0, at: 0, passed: 0, mon: 0, robot: 0, done: false };
    const ch = new MessageChannel(), q = []; ch.port1.onmessage = () => { const f = q.shift(); if (f) f(performance.now()); };
    window.requestAnimationFrame = (cb) => { q.push((t) => { cb(t); if (window.__bg && !M.done) look(); }); ch.port2.postMessage(0); return 1; };
    const seen = new WeakMap(), dt = 1 / 60; let gap = 0, idle = 0;
    function look() {
      const b = window.__bg(); if (b.state === "load") return;
      M.t += dt;
      if (b.state !== "play") {                               // мастерская и «ещё раз» ждут нажатия
        if (b.state === "over") gap = 0;
        if ((b.state === "repair" || b.state === "over") && !b.talking && (idle += dt) > 1.2) {
          idle = 0; for (const e of ["keydown", "keyup"]) window.dispatchEvent(new KeyboardEvent(e, { code: "Space", key: " ", bubbles: true }));
        }
        return;
      }
      if (b.spd > 0) { M.drive += dt; if (!b.chase.on || b.chase.flee) gap += dt; }
      const me = window.__car();
      for (const w of window.__rows().objs) {
        if (w.t !== "star") continue;
        let s = seen.get(w.o); if (!s) seen.set(w.o, s = { low: w.o.y <= 100 * me.S });
        if (s.low && !s.hit && w.o.x - me.x < 135 * me.S) { s.hit = 1; M.passed++; gap = 0; }
      }
      if (gap > M.max) { M.max = gap; M.at = M.t; }
      if (!M.mon && b.stars >= 120) M.mon = M.t;
      if (!M.robot && b.stars >= 160) M.robot = M.t;
      if (M.drive >= DRIVE) M.done = true;
    }
  }, DRIVE);
  const p = await ctx.newPage(), errs = []; p.on("pageerror", e => errs.push(e.message));
  await p.goto(`${B}index.html?s=play&rec=1&test=1&3d=0&fixed=1&seed=${seed}`);
  /* polling обязателен: по умолчанию playwright опрашивает через requestAnimationFrame, а он здесь подменён — кадры считались бы дважды. */
  const ok = await p.waitForFunction(() => window.__m && window.__m.done, null, { timeout: 180000, polling: 500 }).then(() => true, () => false);
  const m = await p.evaluate(() => window.__m); await ctx.close();
  return { ok, errs, ...m };
}
const plan = [[3, { width: 1211, height: 908 }], [5, { width: 844, height: 390 }], [21, { width: 1211, height: 908 }]];
const res = await Promise.all(plan.map(p => ride(...p)));
res.forEach((r, i) => {
  const sec = v => v ? v.toFixed(0) + " с" : "не открылся";
  console.log(`seed ${plan[i][0]}, ${plan[i][1].width}×${plan[i][1].height}: низких звёзд ${r.passed}, монстры ${sec(r.mon)}, робот ${sec(r.robot)}`);
  ck(`проехали ${DRIVE} с без ошибок`, r.ok && !r.errs.length, r.errs.slice(0, 2).join(" | ") || r.drive.toFixed(0) + " с");
  ck(`между низкими звёздами не больше ${MAX} с`, r.passed > 10 && r.max <= MAX, `${r.max.toFixed(1)} с на ${r.at.toFixed(0)}-й секунде`);
});
await browser.close();
console.log(fail ? `\nПРОВАЛОВ: ${fail}` : "\nВСЁ ОК");
process.exit(fail ? 1 : 0);
