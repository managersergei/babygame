// Смена места: первый заезд — деревня, следующий — соседнее место; первая радуга на 30–40-й секунде езды, за 5 минут мест сменилось не меньше шести.
// node tools/theme-test.mjs   Три пары заездов подряд на одном устройстве (новый ребёнок и выученные слова). Время игровое: 5 минут идут несколько секунд.
import { createRequire } from "node:module"; import { pathToFileURL } from "node:url"; import { existsSync, readdirSync } from "node:fs";
async function loadChromium() { for (const b of [import.meta.url, pathToFileURL(process.cwd() + "/").href, pathToFileURL(process.env.HOME + "/Documents/pf/").href]) for (const n of ["playwright", "@playwright/test"]) { try { const r = createRequire(b); const m = await import(pathToFileURL(r.resolve(n)).href); const c = m.chromium ?? m.default?.chromium; if (c) return c; } catch {} } throw new Error("playwright не найден"); }
function cachedChrome() { const cache = `${process.env.HOME}/Library/Caches/ms-playwright`; if (!existsSync(cache)) return null; for (const d of readdirSync(cache).filter(d => /^chromium(_headless_shell)?-\d+$/.test(d)).sort((a, b) => +b.match(/\d+$/)[0] - +a.match(/\d+$/)[0])) for (const l of ["chrome-headless-shell-mac-arm64/chrome-headless-shell", "chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"]) { const p = `${cache}/${d}/${l}`; if (existsSync(p)) return p; } return null; }
const chromium = await loadChromium();
let browser; try { browser = await chromium.launch(); } catch { browser = await chromium.launch({ executablePath: cachedChrome() }); }
const B = process.env.BASE || "http://127.0.0.1:8765/", DRIVE = 300, EVERY = 25;   // TUNE.themeEvery
let fail = 0;
const ck = (n, ok, v) => { console.log(`${ok ? "ok  " : "FAIL"} ${n}${v === undefined ? "" : " — " + v}`); if (!ok) fail++; };

async function device(known, view) {
  const ctx = await browser.newContext({ viewport: view });
  await ctx.addInitScript(({ DRIVE, known }) => {
    try { localStorage.setItem("babygame.parent", "1"); localStorage.setItem("babygame.met", "1"); } catch (e) {}
    let st; if (known) Object.defineProperty(window, "__stats", { get: () => st, set: (s) => { st = s; s.canTeach = () => false; s.known = () => true; } });
    for (const f of ["drawImage", "fill", "stroke", "fillText", "strokeText", "fillRect"]) CanvasRenderingContext2D.prototype[f] = function () {};
    const M = window.__m = { drive: 0, start: null, at: [], bad: [], stars: 0, done: false };
    const ch = new MessageChannel(), q = []; ch.port1.onmessage = () => { const f = q.shift(); if (f) f(performance.now()); };
    window.requestAnimationFrame = (cb) => { q.push((t) => { cb(t); if (window.__bg && !M.done) look(); }); ch.port2.postMessage(0); return 1; };
    const dt = 1 / 60; let last = null, hop = 0, idle = 0;
    function look() {
      const b = window.__bg(); if (b.state === "load" || b.state === "garage") return;
      if (M.start == null) M.start = last = b.theme;
      if (b.state === "repair" && !b.talking && (idle += dt) > 1.2) { idle = 0; for (const e of ["keydown", "keyup"]) window.dispatchEvent(new KeyboardEvent(e, { code: "Space", key: " ", bubbles: true })); }
      if (b.state !== "play" || b.empty.on) return;
      if (b.spd > 0) M.drive += dt;
      if (b.theme !== last) { M.at.push(+M.drive.toFixed(1)); if (b.chase.on && !b.chase.flee && M.at.length === 1) M.bad.push("погоня"); if (b.rail && b.rail.train && M.at.length === 1) M.bad.push("поезд"); last = b.theme; }
      M.stars = b.stars;
      if ((hop += dt) > 6 && window.__phys().grounded) { hop = 0; window.__phys().act(); }
      if (M.drive >= DRIVE) M.done = true;
    }
  }, { DRIVE, known });
  const out = [];
  for (const seed of [3, 5]) {
    const p = await ctx.newPage(), errs = []; p.on("pageerror", e => errs.push(e.message));
    await p.goto(`${B}index.html?s=play&rec=1&test=1&3d=0&fixed=1&seed=${seed}`);
    const ok = await p.waitForFunction(() => window.__m && window.__m.done, null, { timeout: 180000, polling: 500 }).then(() => true, () => false);
    out.push({ ok: ok && !errs.length, errs, ...(await p.evaluate(() => window.__m)) }); await p.close();
  }
  /* «Удалить всё с этого устройства» стирает ключи babygame.* — после этого снова деревня. */
  const p = await ctx.newPage(); await p.goto(`${B}index.html?test=1`); await p.waitForFunction(() => window.__bg && window.__bg().state === "garage");
  p.on("dialog", d => d.accept());
  await Promise.all([p.waitForNavigation({ timeout: 20000 }).catch(() => {}), p.evaluate(() => document.getElementById("statsWipe").click())]);
  const key = await p.evaluate(() => localStorage.getItem("babygame.place"));
  await ctx.close(); return { rides: out, key };
}
const plan = [[false, { width: 1211, height: 908 }], [true, { width: 844, height: 390 }], [true, { width: 1211, height: 908 }]];
const res = await Promise.all(plan.map(p => device(...p)));
res.forEach((d, i) => {
  const who = `${plan[i][0] ? "слова выучены" : "новый ребёнок"}, ${plan[i][1].width}×${plan[i][1].height}: `;
  d.rides.forEach((r, j) => {
    const n = who + `заезд ${j + 1} — `;
    ck(n + `проехали ${DRIVE} с`, r.ok, r.errs[0]);
    ck(n + "место старта", r.start === j, r.start);
    ck(n + "первая радуга на 30–40-й секунде, без погони и поезда", r.at[0] >= 29.5 && r.at[0] <= 40 && !r.bad.length, r.at[0] + " с" + r.bad);
    ck(n + "мест сменилось не меньше шести", r.at.length >= 6, r.at.join(", "));
    ck(n + "ни один порог звёзд не потерян", r.at.length >= Math.floor(r.stars / EVERY) - 1, `${r.at.length} смен, ${r.stars} звёзд`);   // последняя радуга может быть ещё в пути
  });
  ck(who + "сброс прогресса возвращает деревню", d.key === null, d.key);
});
await browser.close();
console.log(fail ? `\nПРОВАЛОВ: ${fail}` : "\nВСЁ ОК");
process.exit(fail ? 1 : 0);
