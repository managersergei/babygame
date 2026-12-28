// Переезд: диктор просит «Его надо перепрыгнуть!» — любой прыжок после просьбы засчитан, без прыжка — авария, как раньше.
// node tools/train-test.mjs   Время игровое. Пока поезд идёт к переезду, нет ни урока, ни подсказки простоя.
import { createRequire } from "node:module"; import { pathToFileURL } from "node:url"; import { existsSync, readdirSync } from "node:fs";
async function loadChromium() { for (const b of [import.meta.url, pathToFileURL(process.cwd() + "/").href, pathToFileURL(process.env.HOME + "/Documents/pf/").href]) for (const n of ["playwright", "@playwright/test"]) { try { const r = createRequire(b); const m = await import(pathToFileURL(r.resolve(n)).href); const c = m.chromium ?? m.default?.chromium; if (c) return c; } catch {} } throw new Error("playwright не найден"); }
function cachedChrome() { const cache = `${process.env.HOME}/Library/Caches/ms-playwright`; if (!existsSync(cache)) return null; for (const d of readdirSync(cache).filter(d => /^chromium(_headless_shell)?-\d+$/.test(d)).sort((a, b) => +b.match(/\d+$/)[0] - +a.match(/\d+$/)[0])) for (const l of ["chrome-headless-shell-mac-arm64/chrome-headless-shell", "chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"]) { const p = `${cache}/${d}/${l}`; if (existsSync(p)) return p; } return null; }
const chromium = await loadChromium();
let browser; try { browser = await chromium.launch(); } catch { browser = await chromium.launch({ executablePath: cachedChrome() }); }
const B = process.env.BASE || "http://127.0.0.1:8765/";
let fail = 0;
const ck = (n, ok, v) => { console.log(`${ok ? "ok  " : "FAIL"} ${n}${v === undefined ? "" : " — " + v}`); if (!ok) fail++; };

/* wait — через сколько секунд после просьбы жмём; null — не жмём. gas — машинка едет на полном газу. */
async function ride({ wait = null, d3 = 0, gas = false, seed = 3, chase = false }) {
  const ctx = await browser.newContext({ viewport: d3 ? { width: 640, height: 400 } : { width: 1211, height: 908 } });
  await ctx.addInitScript(({ wait, d3, gas, chase }) => {
    try { localStorage.setItem("babygame.parent", "1"); localStorage.setItem("babygame.met", "1"); } catch (e) {}
    if (!d3) for (const f of ["drawImage", "fill", "stroke", "fillText", "strokeText", "fillRect"]) CanvasRenderingContext2D.prototype[f] = function () {};
    const M = window.__m = { drive: 0, said: null, at: null, crash: false, low: 1e9, over: false, lesson: "", talk: [], d3: false, done: false };
    const log = console.log; console.log = (t, ...a) => { const m = /^EV \S+ say (.*)$/.exec(t); if (m && chase && window.__bg().chase.on) M.talk.push(JSON.parse(m[1])); else if (m && M.rail && !M.rail.over && !M.done) M.talk.push(JSON.parse(m[1])); else log(t, ...a); };
    const ch = new MessageChannel(), q = []; ch.port1.onmessage = () => { const f = q.shift(); if (f) f(performance.now()); };
    window.requestAnimationFrame = (cb) => { q.push((t) => { cb(t); if (window.__bg && !M.done) look(); }); ch.port2.postMessage(0); return 1; };
    const dt = 1 / 60;
    function look() {
      const b = window.__bg(); if (b.state === "load") return;
      const P = window.__phys(), me = window.__car(), o = M.rail;
      if (o && !o.done && b.state === "lesson") M.lesson = b.les.key;
      if (b.state === "crash") { M.crash = true; M.done = true; }
      if (b.state !== "play") return;
      M.drive += dt; if (!M.rail) P.quiet();
      if (gas && !M.key) { M.key = 1; window.dispatchEvent(new KeyboardEvent("keydown", { code: "ArrowRight", key: "ArrowRight", bubbles: true })); }
      if (chase) {                                            // ребёнок не жмёт, погоня идёт с 10-й по 25-ю секунду
        if (M.drive > 10 && M.drive < 25 && !(Math.round(M.drive * 60) % 60)) window.__act("chase");
        if (M.drive > 25) M.done = true;
        return;
      }
      if (M.drive > 2 && !o) { window.__act("clear"); M.rail = { t: "rail", x: me.x + (gas ? 2600 : 1300) * me.S, met: 1 }; window.__put(M.rail); return; }
      if (!o) return;
      M.d3 = b.p3d.st === 2;
      if (o.said && M.said == null) M.said = M.drive;
      if (M.said != null && wait != null && M.at == null && M.drive - M.said >= wait) { M.at = M.drive; P.act(); }
      if (b.rail && b.rail.lane && Math.abs(o.x - me.x) < 50 * me.S) M.low = Math.min(M.low, me.y / me.S);   // как низко машинка над составом
      if (me.x > o.x + 200 * me.S) { M.over = !!o.over; M.done = true; }
    }
  }, { wait, d3, gas, chase });
  const p = await ctx.newPage(), errs = []; p.on("pageerror", e => errs.push(e.message));
  await p.goto(`${B}index.html?s=play&rec=1&test=1&3d=${d3}&fixed=1&seed=${seed}`);
  const ok = await p.waitForFunction(() => window.__m && window.__m.done, null, { timeout: 180000, polling: 300 }).then(() => true, () => false);
  const m = await p.evaluate(() => { const { rail, ...m } = window.__m; return m; }); await ctx.close();
  return { ok: ok && !errs.length, errs, ...m };
}
const plan = [];
for (const wait of [0, 0.3, 0.6, 0.9, 1.2]) for (const seed of [3, 5]) plan.push({ wait, seed });
plan.push({ wait: 0, gas: true }, { wait: 0.4, gas: true }, { wait: null }, { wait: null, seed: 5 }, { wait: 0.3, d3: 1 }, { wait: null, d3: 1 }, { chase: true });
const res = []; let at = 0;
await Promise.all([1, 2, 3].map(async () => { while (at < plan.length) { const i = at++; res[i] = await ride(plan[i]); } }));
plan.forEach((c, i) => {
  const r = res[i], n = `${c.d3 ? "3D" : "2D"}, зерно ${c.seed || 3}${c.gas ? ", полный газ" : ""}: `;
  if (c.chase) { ck("погоня — подсказка простоя молчит", r.ok && !r.talk.some(t => /Нажимай|Скажи прыжок/.test(t)), r.talk.join(" | ")); return; }
  if (c.d3) ck(n + "сцена и правда трёхмерная", r.d3);
  if (c.wait == null) ck(n + "без прыжка — авария", r.ok && r.crash, r.errs[0]);
  else ck(n + `прыжок через ${c.wait} с после просьбы — проехали`, r.ok && !r.crash && r.over && r.low >= 25, r.errs[0] || `ниже ${Math.round(r.low)} не опускались`);
  ck(n + "поезд на подходе — ни урока, ни подсказки", !r.lesson && !r.talk.some(t => /Нажимай|Скажи прыжок/.test(t)), r.lesson || r.talk.join(" | "));
});
await browser.close();
console.log(fail ? `\nПРОВАЛОВ: ${fail}` : "\nВСЁ ОК");
process.exit(fail ? 1 : 0);
