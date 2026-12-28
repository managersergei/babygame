// Поездка не обрывается: пустой бак, монстрик и робот не приводят к экрану «Конец» (бэклог П-23).
// node tools/no-end-test.mjs   Кадры крутим сами, по одному: время игровое, ответ повторяемый.
import { createRequire } from "node:module"; import { pathToFileURL } from "node:url"; import { existsSync, readdirSync } from "node:fs";
async function loadChromium() { for (const b of [import.meta.url, pathToFileURL(process.cwd() + "/").href, pathToFileURL(process.env.HOME + "/Documents/pf/").href]) for (const n of ["playwright", "@playwright/test"]) { try { const r = createRequire(b); const m = await import(pathToFileURL(r.resolve(n)).href); const c = m.chromium ?? m.default?.chromium; if (c) return c; } catch {} } throw new Error("playwright не найден"); }
function cachedChrome() { const cache = `${process.env.HOME}/Library/Caches/ms-playwright`; if (!existsSync(cache)) return null; for (const d of readdirSync(cache).filter(d => /^chromium(_headless_shell)?-\d+$/.test(d)).sort((a, b) => +b.match(/\d+$/)[0] - +a.match(/\d+$/)[0])) for (const l of ["chrome-headless-shell-mac-arm64/chrome-headless-shell", "chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"]) { const p = `${cache}/${d}/${l}`; if (existsSync(p)) return p; } return null; }
const chromium = await loadChromium();
let browser; try { browser = await chromium.launch(); } catch { browser = await chromium.launch({ executablePath: cachedChrome() }); }
const B = process.env.BASE || "http://127.0.0.1:8765/";
let fail = 0;
const ck = (n, ok, v) => { console.log(`${ok ? "ok  " : "FAIL"} ${n}${v === undefined ? "" : " — " + v}`); if (!ok) fail++; };
const near = (a, b, d) => Math.abs(a - b) <= d;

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
  p.done = async (n) => { ck(n + ": экрана «Конец» не было, ошибок нет", !p.errs.length && !(await p.evaluate(() => window.__states.over)), p.errs[0]); await ctx.close(); };
  return p;
}
const DRY = () => { __step(3); __act("clear"); __act("dry"); return __step(5, b => b.empty.on); };   // доехали до сухого бака

/* 1. Никто не нажимает */
for (const [name, view] of [["окно", { width: 1211, height: 908 }], ["телефон", { width: 844, height: 390 }]]) {
  const p = await open("s=play&seed=3", view);
  await p.evaluate(DRY);
  const r = await p.evaluate(() => {
    const a = __bg(), coast = __step(4, b => b.empty.stopped), s = __bg();
    const said = __says.slice(-1)[0]; __step(1.7); const c = __bg();
    const wait = 1.7 + __step(8, b => !b.empty.on), z = __bg(); __step(2);
    return { a, coast, s, said, c, wait, z, y: __bg(), says: __says.slice(-3) };
  });
  ck(`${name}: накат около 1,2 с`, near(r.coast, 1.2, 0.35), r.coast.toFixed(2) + " с");
  ck(`${name}: диктор «Бензин закончился!»`, r.said === '"Бензин закончился!"', r.said);
  ck(`${name}: канистра подъехала к машинке`, r.c.empty.can > 100 && r.c.empty.can < 300, r.c.empty.can);
  ck(`${name}: через 6 с заправилась сама`, near(r.wait, 6, 0.1), r.wait.toFixed(2) + " с");
  ck(`${name}: «Поехали!» и едет`, r.says.includes('"Поехали!"') && r.y.spd > 150, r.y.spd);
  ck(`${name}: звёзды, место и бак те же`, r.z.stars === r.a.stars && r.a.stars > 0 && r.z.theme === r.a.theme && r.z.tank === r.a.tank, `${r.a.stars} → ${r.z.stars}`);
  ck(`${name}: часы слов, погони и поездки стояли`, r.z.word.t === r.a.word.t && r.z.chase.t === r.a.chase.t && near(r.z.ride.t, r.a.ride.t, 0.05), `${r.a.ride.t} → ${r.z.ride.t}`);
  await p.done(name);
}
/* 2. Нажатия */
{
  const p = await open("s=play&seed=3"); await p.evaluate(DRY);
  const r = await p.evaluate(() => {
    const hit = () => { __key(); return __bg().empty.on; };
    __step(0.5); const roll = hit(); __step(4, b => b.empty.stopped); const at0 = hit(); __step(0.5); const at5 = hit(); __step(0.15);
    const before = __bg().stars; const at65 = hit(); __step(0.5); const b = __bg();
    return { roll, at0, at5, at65, spd: b.spd, before, stars: b.stars, y: b.carY, says: __says.slice(-1)[0] };
  });
  ck("нажатие на накате, сразу и через 0,5 с не заправляет", r.roll && r.at0 && r.at5);
  ck("нажатие после 0,6 с заправляет сразу", !r.at65 && r.spd > 100 && r.says === '"Поехали!"', `${r.spd} px/с, ${r.says}`);
  ck("звёзды целы, нажатие не стало прыжком", r.stars >= r.before && r.y === 0);
  await p.done("нажатия");
}
{
  const p = await open("s=play&seed=3"); await p.evaluate(DRY);
  const r = await p.evaluate(() => {
    const cv = document.getElementById("cv"), touch = () => cv.dispatchEvent(new PointerEvent("pointerdown", { clientX: 300, clientY: 200, bubbles: true, cancelable: true }));
    __step(4, b => b.empty.stopped); __step(0.3); touch(); const early = __bg().empty.on; __step(0.4); touch(); const late = __bg().empty.on;
    __step(1); touch(); __step(0.1); return { early, late, y: __bg().carY };
  });
  ck("касание картинки: раньше 0,6 с — нет, позже — заправляет", r.early && !r.late);
  ck("после заправки касание картинки снова ничего не делает", r.y === 0, r.y);
  await p.done("касание");
}
{
  const p = await open("s=play&seed=3"); await p.evaluate(DRY);
  const r = await p.evaluate(() => { __step(4, b => b.empty.stopped, i => i % 12 || __key()); return __step(4, b => !b.empty.on, i => i % 12 || __key()); });
  ck("частые нажатия: сцену видно не меньше 0,6 с", r >= 0.6 && r < 1, r.toFixed(2) + " с");
  await p.done("частые нажатия");
}
/* 3. Погоня ждёт у бака; робот машинки не касается */
{
  const p = await open("s=play&seed=3");
  const r = await p.evaluate(() => {
    __step(3); __phys().quiet(); __act("clear"); __act("chase"); __act("dry"); __step(5, b => b.empty.stopped);
    const a = __bg(); __step(4); const b = __bg(); __step(4, x => !x.empty.on);
    let min = 1e9; const n = __step(20, x => { min = Math.min(min, x.robotDx); return x.chase.flee; }), c = __bg();
    __step(1); const d = __bg(); const me = __car();
    __step(8); return { a, b, c, d, z: __bg(), min, n, half: me.w / me.S / 2, says: __says };
  });
  ck("у пустого бака робот стоит", r.a.robotDx === r.b.robotDx && r.a.chase.on, `${r.a.robotDx} → ${r.b.robotDx}`);
  ck("робот подъехал близко, но не коснулся", r.n > 0 && r.min > r.half + 90 && r.min < r.half + 200, `${r.min} px от середины машинки`);
  ck("робот отстаёт со словами", r.d.robotDx > r.c.robotDx + 200 && r.says.includes('"Я тебя ещё потом догоню!"') && !r.z.chase.on, `${r.c.robotDx} → ${r.d.robotDx}`);
  ck("звёзды после робота целы", r.z.stars >= r.a.stars, `${r.a.stars} → ${r.z.stars}`);
  await p.done("робот");
}
/* 4. Монстрик */
{
  const p = await open("s=play&seed=3");
  const r = await p.evaluate(() => {
    __step(3); __phys().quiet(); __act("clear"); const c = __car();
    __put({ t: "mon", x: c.x + 500 * c.S, ph: 0, hit: false, skin: "monster_a" }); const a = __bg();
    const n = __step(5, b => b.damage > a.damage), b = __bg(); __step(2); return { a, b, n, z: __bg() };
  });
  ck("монстрик: удар и замедление", r.n > 0 && r.b.damage === r.a.damage + 1 && r.b.spd < 150, `${r.a.spd} → ${r.b.spd} px/с`);
  ck("монстрик: едем дальше, звёзды целы", r.z.state === "play" && r.z.spd > 180 && r.z.stars >= r.a.stars, `${r.a.stars} → ${r.z.stars}`);
  await p.done("монстрик");
}
/* 5. «Сколько всего» — по мере сбора, один раз за звезду, в обоих режимах */
{
  const p = await open("s=play&seed=3");
  const r = await p.evaluate(() => { const a = __bg().total; __step(9); const b = __bg(); __act("dry"); __step(20, x => x.empty.n > 0); __step(1); const c = __bg(); return { a, b, c, saved: +localStorage.getItem("babygame.total") }; });
  ck("бесконечная: total растёт вместе со звёздами", r.b.stars > 2 && r.b.total - r.a === r.b.stars, `звёзд ${r.b.stars}, total +${r.b.total - r.a}`);
  ck("бесконечная: пустой бак ничего не удвоил, total сохранён", r.c.total - r.a === r.c.stars && r.saved === r.c.total, `звёзд ${r.c.stars}, total +${r.c.total - r.a}`);
  await p.done("total");
  const l = await open("s=lane&seed=3&auto=1");
  const m = await l.evaluate(() => { const a = __bg().total; __step(25, b => b.stars >= 4); const b = __bg(); return { d: b.total - a, stars: b.stars, best: +localStorage.getItem("babygame.best"), ln: __lane().ln.best }; });
  ck("«руль»: total растёт вместе со звёздами, рекорд не тронут", m.stars > 0 && m.d === m.stars && m.best === m.ln, JSON.stringify(m));
  await l.done("«руль»");
}
/* 6. Поездка по уровням — тот же мягкий бак */
{
  const p = await open("s=camp&st=0&seed=3");
  const r = await p.evaluate(() => { __step(1); __act("clear"); __act("dry"); const a = __step(6, b => b.empty.stopped); const s = __bg(); const w = __step(8, b => !b.empty.on); return { a, s, w, z: __bg() }; });
  ck("поездка по уровням: через 6 с едет сама", r.a >= 0 && r.s.story && near(r.w, 6, 0.1) && r.z.state === "play", r.w);
  await p.done("поездка по уровням");
}
await browser.close();
console.log(fail ? `\nПРОВАЛОВ: ${fail}` : "\nВСЁ ОК");
process.exit(fail ? 1 : 0);
