// Мастерская: после TUNE.hits ударов, не чаще раза в TUNE.repairRest секунд езды; молчание ребёнка она не хвалит.
// node tools/repair-test.mjs   Кадры крутим сами, по одному: время игровое, ответ повторяемый.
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

/* Яма прямо перед машинкой: удар без промаха. Возвращает урон после него и состояние игры. */
const BUMP = () => { window.__bump = () => { const me = __car(), o = { t: "pit", x: me.x + 170 * me.S, w: 150 * me.S }; __put(o); __step(3, b => o.fell || b.state !== "play"); __step(0.05); const b = __bg(); return { dmg: b.damage, st: b.state }; };
  window.__ride = (sec) => { let t = 0; __step(sec * 3, () => t >= sec, () => { const b = __bg(); if (b.state === "play" && !b.empty.on) t += 1 / 60; }); return __bg(); }; };
const HITS = 2, REST = 300;                                    // TUNE.hits, TUNE.repairRest

/* 1. Ремонт — не чаще раза в пять минут езды */
{
  const p = await open("s=play&seed=3"); await p.evaluate(BUMP);
  const r = await p.evaluate(({ HITS, REST }) => {
    __step(3); __phys().quiet(); __act("clear");
    const first = []; for (let i = 0; i < HITS && __bg().state === "play"; i++) first.push(__bump());
    __states = {}; const shop = __step(6, b => b.state === "repair"), back = __step(90, b => b.state === "play");
    const z = __bg(); __states = {};
    const soon = []; for (let i = 0; i < HITS + 3; i++) soon.push(__bump());
    __ride(REST - 60); const mid = Object.keys(__states).filter(s => /crash|repair/.test(s));
    __ride(75); let last = null; for (let i = 0; i < HITS && !/crash|repair/.test(__bg().state) && !__states.crash; i++) last = __bump();
    return { first, shop, back, z, soon, mid, last, crash: !!__states.crash };
  }, { HITS, REST });
  ck(`первая поломка заезда — сразу после ${HITS} ударов`, r.first.length === HITS && r.first[HITS - 1].st === "crash" && r.first[HITS - 2].st === "play", r.first.map(x => x.dmg + x.st).join(", "));
  ck("мастерская без нажатий закончилась, машинка целая", r.shop > 0 && r.back > 0 && r.z.damage === 0, r.back.toFixed(0) + " с");
  ck("следующие удары видны, но до поломки не доводят", r.soon.every(x => x.st === "play") && r.soon[0].dmg === 1 && r.soon.slice(-1)[0].dmg === HITS - 1, r.soon.map(x => x.dmg).join(", "));
  ck("четыре минуты езды — мастерской нет", !r.mid.length, r.mid.join());
  ck("пять минут прошли — удары снова ведут в мастерскую", r.crash);
  await p.done("поездка");
}
/* 2. Новый заезд — первая поломка снова разрешена; repairRest = 0 — без ограничения */
{
  const p = await open("s=play&seed=5"); await p.evaluate(BUMP);
  const r = await p.evaluate((HITS) => {
    const smash = () => { __phys().quiet(); __act("clear"); for (let i = 0; i < HITS && __bg().state === "play"; i++) __bump(); return __bg().state; };
    const fix = () => { __step(6, b => b.state === "repair"); return __step(90, b => b.state === "play"); };
    __step(3); const a = smash(); fix(); const b = smash();
    __act("again"); __step(2, b => b.state === "play"); const c = smash(); fix();
    __cfg.set("TUNE", "repairRest", 0); __act("again"); __step(2); const d = smash(); fix(); const e = smash(); __cfg.reset();
    return { a, b, c, d, e };
  }, HITS);
  ck("второй раз подряд не ломается, в новом заезде — ломается", r.a === "crash" && r.b === "play" && r.c === "crash", JSON.stringify(r));
  ck("repairRest = 0 — без ограничения", r.d === "crash" && r.e === "crash", JSON.stringify(r));
  await p.done("новый заезд");
}
/* 2б. Конус — «Их можно сбивать!»: отлетает, но не ранит. Ни урона, ни «ОЙ!», ни потери скорости и звёзд, ни мастерской */
{
  const p = await open("s=play&seed=7");
  const r = await p.evaluate(() => {
    let shown = []; CanvasRenderingContext2D.prototype.fillText = function (s) { shown.push(String(s)); };
    __step(3); __phys().quiet(); __act("clear"); const s0 = __bg(), out = []; shown = [];
    for (let i = 0; i < 8; i++) { const me = __car(), o = { t: "cone", x: me.x + 170 * me.S, y: 0, hit: false }; __put(o); const x0 = o.x; __step(3, () => o.hit); const v = __bg().spd; __step(0.5); out.push({ hit: !!o.hit, fly: o.x - x0 > 100 * me.S, v }); }
    const z = __bg(); return { out, dmg: z.damage, st: z.state, stars: z.stars - s0.stars, ouch: shown.filter(s => /ОЙ|АЙ|БАМ/.test(s)), says: __says.filter(s => /Ой|сломал/.test(s)) };
  });
  ck("восемь сбитых конусов: все отлетели", r.out.every(x => x.hit && x.fly), JSON.stringify(r.out.map(x => x.v)));
  ck("ни урона, ни мастерской, ни «ОЙ!»", r.dmg === 0 && r.st === "play" && !r.ouch.length && !r.says.length, `урон ${r.dmg}, ${r.st}, ${r.ouch.concat(r.says).join()}`);
  ck("скорость и звёзды не потеряны", r.stars >= 0 && r.out.every(x => x.v > 200), `звёзды ${r.stars}`);
  await p.done("конус");
}
/* 3. Молчание не хвалим: счёт назвали, «Правильно!» нет ни голосом, ни на экране. Нажатие — хвалим, как раньше */
const SAID = ["", "Один — это одно колесо!", "Два — это два колеса!", "Три — это три колеса!", "Четыре! Скажи четыре!"];
const RIGHT = ["", "одно колесо", "два колеса", "три колеса", "четыре колеса"];
for (const n of [1, 2, 3, 4]) for (const press of [false, true]) {
  const p = await open(`s=repair&seed=3&wn=${n}`);
  const r = await p.evaluate((press) => {
    let shown = []; CanvasRenderingContext2D.prototype.fillText = function (s) { shown.push(String(s)); };
    __step(20, b => b.rep.phase === "ask"); __step(5, () => !__bg().talking);
    __says = []; if (press) { __step(0.5); __key(); } else __step(20, b => b.rep.phase === "answer");
    const say = __says.slice(-1)[0]; shown = []; __step(0.5); const text = shown.slice();
    const talk = 0.5 + __step(9, b => !b.talking), quiet = __step(9, b => b.rep.phase !== "answer");
    return { say, text, talk, quiet, next: __bg().rep.phase };
  }, press);
  const w = `${n} ${press ? "— нажали" : "— молчит"}: `;
  ck(w + "реплика", r.say === JSON.stringify(press ? `Правильно! ${RIGHT[n]}!` : SAID[n]), r.say);
  ck(w + (press ? "«ПРАВИЛЬНО!» и цифра" : "цифра есть, «ПРАВИЛЬНО!» нет"), r.text.includes(String(n)) && r.text.includes("ПРАВИЛЬНО!") === press);
  ck(w + "дальше ставим колёса", r.next === "fix" && (press || n < 4 ? r.quiet <= 2.7 : r.quiet >= 2.9 && r.quiet <= 3.2), `тишина ${r.quiet.toFixed(1)} с`);
  await p.done(w.slice(0, -2));
}
/* 4. Молчун не застревает: от поломки до езды — 22 с при одном колесе, 35 с при четырёх; первое колесо — через ~3 с после просьбы */
for (const [n, max] of [[1, 22], [4, 35]]) {
  const p = await open(`s=play&seed=3&wn=${n}`);
  const r = await p.evaluate(() => {
    __step(3); __phys().quiet(); __act("clear"); __act("crash");
    const fix = __step(40, b => b.rep.phase === "fix"), talk = __step(9, b => !b.talking), wait = __step(9, b => b.rep.fixed > 0), rest = __step(60, b => b.state === "play");
    return { wait, all: fix + talk + wait + rest, ok: fix > 0 && wait > 0 && rest > 0 };
  });
  ck(`${n} кол., молчит: первое колесо само`, r.ok && r.wait <= 3.2, r.wait.toFixed(1) + " с после просьбы");
  ck(`${n} кол., молчит: мир стоит не дольше ${max} с`, r.ok && r.all <= max, r.all.toFixed(1) + " с");
  await p.done(`${n} кол., молчун`);
}
await browser.close();
console.log(fail ? `\nПРОВАЛОВ: ${fail}` : "\nВСЁ ОК");
process.exit(fail ? 1 : 0);
