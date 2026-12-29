// Подсказка «Нажимай на кнопку — прыгай!»: перед препятствием, нажатие по ней кончается удачей, умеющему не мешает.
// node tools/hint-test.mjs   Кадры крутим сами, по одному: время игровое, ответ повторяемый.
import { createRequire } from "node:module"; import { pathToFileURL } from "node:url"; import { existsSync, readdirSync } from "node:fs";
async function loadChromium() { for (const b of [import.meta.url, pathToFileURL(process.cwd() + "/").href, pathToFileURL(process.env.HOME + "/Documents/pf/").href]) for (const n of ["playwright", "@playwright/test"]) { try { const r = createRequire(b); const m = await import(pathToFileURL(r.resolve(n)).href); const c = m.chromium ?? m.default?.chromium; if (c) return c; } catch {} } throw new Error("playwright не найден"); }
function cachedChrome() { const cache = `${process.env.HOME}/Library/Caches/ms-playwright`; if (!existsSync(cache)) return null; for (const d of readdirSync(cache).filter(d => /^chromium(_headless_shell)?-\d+$/.test(d)).sort((a, b) => +b.match(/\d+$/)[0] - +a.match(/\d+$/)[0])) for (const l of ["chrome-headless-shell-mac-arm64/chrome-headless-shell", "chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"]) { const p = `${cache}/${d}/${l}`; if (existsSync(p)) return p; } return null; }
const chromium = await loadChromium();
let browser; try { browser = await chromium.launch(); } catch { browser = await chromium.launch({ executablePath: cachedChrome() }); }
const B = process.env.BASE || "http://127.0.0.1:8765/";
let fail = 0;
const ck = (n, ok, v) => { console.log(`${ok ? "ok  " : "FAIL"} ${n}${v === undefined ? "" : " — " + v}`); if (!ok) fail++; };

async function open(q, view = { width: 844, height: 390 }) {
  const ctx = await browser.newContext({ viewport: view, hasTouch: true, isMobile: true });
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
/* Препятствие впереди; возвращает: за сколько секунд до него попросили, перепрыгнули ли, урон. late — жмём через столько секунд после конца фразы. */
const LIB = () => {
  window.__meet = (t, late, sec = 5) => {
    const me = __car(), S = me.S, v = 235 + (t === "mon" ? 110 : 0);
    const o = { t, x: me.x + v * sec * S, y: 0, hit: false, ph: 0, skin: "monster_a", w: 150 * S }; if (t === "cone" || t === "ball") delete o.w;
    const d0 = __bg().damage, s0 = __bg().stars; __says = []; __put(o); let ask = null, end = null, at = null;
    const passed = () => o.x < __car().x - 120 * S;
    __step(sec + 6, passed, () => {
      const b = __bg(); __phys().quiet();
      if (ask === null && __says.some(s => s.includes("Нажимай на кнопку"))) ask = (o.x - __car().x) / (v * S);
      if (ask !== null && end === null && !b.talking) end = b.T;
      if (late !== null && end !== null && at === null && b.T - end >= late) { at = 1; __key(); }
    });
    return { ask, dmg: __bg().damage - d0, over: t === "mon" ? !!o.hit && !o.bump : !!o.over, stars: __bg().stars - s0 };
  };
  window.__calm = (sec) => { __act("clear"); __step(sec, null, () => { __phys().quiet(); const S = __car().S; if (__bg().objs) __act("clear"); }); };
};
/* 1. Молчим — предупредили заранее; нажали после фразы — перелетели, и урона нет. */
for (const t of ["pit", "cone", "ball", "mon"]) for (const late of [0.05, 0.3, 0.45]) {
  const p = await open("s=play&seed=3"); await p.evaluate(LIB);
  const r = await p.evaluate(({ t, late }) => { __calm(38); return __meet(t, late); }, { t, late });
  ck(`${t}: подсказка за 3–4 с до него`, r.ask !== null && r.ask > 3 && r.ask < 4, r.ask && r.ask.toFixed(1));
  ck(`${t}: нажал через ${late} с после фразы — перепрыгнул, без удара, звезда`, r.over && r.dmg === 0 && r.stars > 0, JSON.stringify(r));
  await p.done(t + " " + late);
}
/* 2. Не чаще раза в 20 с; два удачных прыжка — молчим; ударился — подсказываем снова. */
{
  const p = await open("s=play&seed=5"); await p.evaluate(LIB);
  const r = await p.evaluate(() => {
    __calm(38); const a = __meet("pit", 0.3); __calm(4); const soon = __meet("pit", null); __calm(22); const b = __meet("pit", 0.3); __calm(22); const c = __meet("pit", 0.3); __calm(22); const know = __meet("pit", null); __calm(22); const again = __meet("pit", null);
    return { a, soon, b, c, know, again };
  });
  ck("второй раз подряд — не раньше, чем через 20 с", r.a.ask !== null && r.soon.ask === null, JSON.stringify(r.soon));
  ck("после двух удачных прыжков подряд — молчим", r.b.over && r.c.over && r.know.ask === null, JSON.stringify([r.b, r.c, r.know]));
  ck("ударился — подсказываем снова", r.know.dmg === 1 && r.again.ask !== null, JSON.stringify(r.again));
  await p.done("умеет");
}
/* 3. «Руль»: после урока ПРЫЖОК та же фраза и пульсирующая кнопка. sayAfter ждёт 0,25 с по настенным часам — крутим кадры с паузой. */
{
  const p = await open("s=lane&seed=3");
  const l = await p.evaluate(() => { const t = __step(60, b => b.state === "lesson"); const key = __bg().les.key, back = __step(20, b => b.state === "lane"); __says = []; return { t, key, back }; });
  let r; for (let i = 0; i < 60; i++) { r = await p.evaluate(() => { __step(0.1); return { says: __says, hint: document.getElementById("kS").classList.contains("here") }; }); if (r.says.some(s => s.includes("Нажимай"))) break; await p.waitForTimeout(100); }
  ck("«руль»: первый урок — ПРЫЖОК", l.key === "el_jump0" && l.back > 0, JSON.stringify(l));
  ck("«руль»: после урока сказали, что нажать, и показали кнопку", r.says.some(s => s.includes("Нажимай на кнопку")) && r.hint, JSON.stringify(r));
  await p.done("руль");
}
await browser.close();
console.log(fail ? `\nПРОВАЛОВ: ${fail}` : "\nВСЁ ОК");
process.exit(fail ? 1 : 0);
