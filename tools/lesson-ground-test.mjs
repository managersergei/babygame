// Урок ждёт дорогу: мир не замирает, пока машинка в воздухе, и 2 с после поезда; слово, до которого не дождались, не пропадает.
// node tools/lesson-ground-test.mjs   Кадры крутим сами, по одному: время игровое.
import { createRequire } from "node:module"; import { pathToFileURL } from "node:url"; import { existsSync, readdirSync } from "node:fs";
async function loadChromium() { for (const b of [import.meta.url, pathToFileURL(process.cwd() + "/").href, pathToFileURL(process.env.HOME + "/Documents/pf/").href]) for (const n of ["playwright", "@playwright/test"]) { try { const r = createRequire(b); const m = await import(pathToFileURL(r.resolve(n)).href); const c = m.chromium ?? m.default?.chromium; if (c) return c; } catch {} } throw new Error("playwright не найден"); }
function cachedChrome() { const cache = `${process.env.HOME}/Library/Caches/ms-playwright`; if (!existsSync(cache)) return null; for (const d of readdirSync(cache).filter(d => /^chromium(_headless_shell)?-\d+$/.test(d)).sort((a, b) => +b.match(/\d+$/)[0] - +a.match(/\d+$/)[0])) for (const l of ["chrome-headless-shell-mac-arm64/chrome-headless-shell", "chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"]) { const p = `${cache}/${d}/${l}`; if (existsSync(p)) return p; } return null; }
const chromium = await loadChromium();
let browser; try { browser = await chromium.launch(); } catch { browser = await chromium.launch({ executablePath: cachedChrome() }); }
const B = process.env.BASE || "http://127.0.0.1:8765/";
let fail = 0;
const ck = (n, ok, v) => { console.log(`${ok ? "ok  " : "FAIL"} ${n}${v === undefined ? "" : " — " + v}`); if (!ok) fail++; };

async function open(q, view = { width: 1211, height: 908 }) {
  const ctx = await browser.newContext({ viewport: view });
  await ctx.addInitScript(() => {
    try { localStorage.setItem("babygame.parent", "1"); localStorage.setItem("babygame.met", "1"); } catch (e) {}
    for (const f of ["drawImage", "fill", "stroke", "fillText", "strokeText", "fillRect"]) CanvasRenderingContext2D.prototype[f] = function () {};
    let next = null; const log = console.log;
    window.requestAnimationFrame = (cb) => { next = cb; return 1; };
    window.__says = []; console.log = (s) => { s = String(s); if (s.includes(" say ")) window.__says.push(s.split(" say ")[1]); log(s); };
    window.__states = {};
    window.__key = () => { for (const e of ["keydown", "keyup"]) window.dispatchEvent(new KeyboardEvent(e, { code: "Space", key: " ", bubbles: true })); };
    /* step(сек, условие, каждый кадр) — крутит игру, пока не вышло время или не сработало условие. Возвращает секунды. */
    window.__step = (sec, until, each) => {
      for (let i = 0; i < sec * 60; i++) {
        if (until && until(__bg())) return i / 60;
        if (each) each(i);
        const f = next; next = null; if (f) f(performance.now());
        window.__states[__bg().state] = 1;
      }
      return until ? -1 : sec;
    };
  });
  const p = await ctx.newPage(); p.errs = []; p.on("pageerror", e => p.errs.push(e.message));
  await p.goto(`${B}index.html?${q}&rec=1&test=1&3d=0&fixed=1`);
  await p.waitForFunction(() => window.__bg && window.__bg().state !== "load", null, { timeout: 30000, polling: 200 });
  p.done = async (n) => { ck(n + ": ошибок нет", !p.errs.length, p.errs[0]); await ctx.close(); };
  return p;
}

/* Предмет слова въезжает в кадр. press(i, dx) — нажать ли в этом кадре. */
const RUN = `window.__meet = (o, press, sec) => { const h = () => { const b = __bg(), P = __phys(); return { st: b.state, key: P.lesson, gr: P.grounded, ground: b.ride.ground, y: P.carY / P.S, dx: (o.x - __car().x) / P.S }; };
  let shot = null; __step(sec, () => { const z = h(); if (z.st === "lesson" && !shot) shot = z; return !!shot; }, i => { if (press && press(i, h())) __phys().act(); }); return shot || { none: 1, ...h(), lesson: !!o.lesson }; };`;
const SEE = { width: 844, height: 390 };
for (const view of [SEE, { width: 1211, height: 908 }]) {
  const v = view.width + ": ";
  const go = async (n, f) => { const p = await open("s=play&seed=3", view); await p.evaluate(RUN); const r = await p.evaluate(f); await p.done(v + n); return r; };
  const item = (dx) => `const me = __car(), o = { t: "balloon", x: me.x + ${dx} * me.S, y: 900 * me.S, ph: 0, lesson: true, lessonKey: "el_balloon" }; __put(o);`;
  const start = `__step(3); __phys().quiet(); __act("clear");`;
  let r = await go("едет", `(() => { ${start} ${item(1300)} return __meet(o, null, 9); })()`);
  ck(v + "без нажатий урок начался на дороге", r.key === "el_balloon" && r.gr, JSON.stringify(r));
  r = await go("прыгнул", `(() => { ${start} ${item(1300)} let d = 0; return __meet(o, (i, z) => !d && z.dx < ${view.width * 0.38 + 40} / __phys().S && (d = 1), 9); })()`);
  ck(v + "прыгнул у предмета — урок после посадки", r.key === "el_balloon" && r.gr && r.y < 1, JSON.stringify(r));
  r = await go("долбит", `(() => { ${start} let r, n = 0; do { ${item(1300)} n++; r = __meet(o, i => i % 21 === 0, 6); } while (r.none && n < 4); return { ...r, n }; })()`);
  ck(v + "долбит кнопку — урок на дороге, не позже четвёртого предмета", r.key === "el_balloon" && r.gr && r.y < 1, JSON.stringify(r));
  r = await go("поезд", `(() => { ${start} const m0 = __car(), rail = { t: "rail", x: m0.x + 1300 * m0.S, met: 1 }; __put(rail); ${item(2100)}
    let t = -1; const s = __meet(o, () => { if (t < 0 && __car().x > rail.x + 60 * m0.S) t = 0; else if (t >= 0) t += 1 / 60; return false; }, 30); return { ...s, after: t }; })()`);
  ck(v + "после поезда урок ждёт 2 с", r.gr && r.after >= 1.9, JSON.stringify(r));
}
/* Предмет собрали раньше урока — слово возвращается в очередь, а не пропадает */
{
  const p = await open("s=play&seed=3", SEE);
  const r = await p.evaluate(() => {
    __step(3); __act("clear"); const seen = [];
    __step(200, () => { const b = __bg(); return b.word.armed; }); const met = __bg().word.met, w = __bg().word.want;
    __act("clear"); __step(0.1); return { armed: __bg().word.armed, back: __bg().word.met === met - 1, w };
  });
  ck("предмет исчез — слово снова в очереди", !r.armed && r.back, JSON.stringify(r));
  await p.done("исчез");
}
await browser.close();
console.log(fail ? `\nПРОВАЛОВ: ${fail}` : "\nВСЁ ОК");
process.exit(fail ? 1 : 0);
