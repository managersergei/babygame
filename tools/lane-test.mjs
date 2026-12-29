// Проверка режима «руль» (пункты 10, 11, 12, 12.1, 12.2, 12.3): геометрия, хитбоксы,
// прыжок, плавный разгон, удаление объектов за экраном и уроки слов внутри режима.
// Запуск: python3 -m http.server 8765 &  →  node tools/lane-test.mjs
import { createRequire } from "node:module"; import { pathToFileURL } from "node:url"; import { existsSync, readdirSync } from "node:fs";
async function loadChromium() { for (const b of [import.meta.url, pathToFileURL(process.cwd() + "/").href, pathToFileURL(process.env.HOME + "/Documents/pf/").href]) for (const n of ["playwright", "@playwright/test"]) { try { const r = createRequire(b); const m = await import(pathToFileURL(r.resolve(n)).href); const c = m.chromium ?? m.default?.chromium; if (c) return c; } catch {} } throw new Error("playwright не найден"); }
function cachedChrome() { const cache = `${process.env.HOME}/Library/Caches/ms-playwright`; if (!existsSync(cache)) return null; for (const d of readdirSync(cache).filter(d => /^chromium(_headless_shell)?-\d+$/.test(d)).sort((a, b) => +b.match(/\d+$/)[0] - +a.match(/\d+$/)[0])) for (const l of ["chrome-headless-shell-mac-arm64/chrome-headless-shell", "chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"]) { const p = `${cache}/${d}/${l}`; if (existsSync(p)) return p; } return null; }

const B = process.env.BASE || "http://127.0.0.1:8765/";
let fail = 0;
const ck = (n, ok, d) => { console.log(`  ${ok ? "ok " : "FAIL"} ${n}${d !== undefined ? ": " + d : ""}`); if (!ok) fail++; };

// для точечных замеров все слова считаем выученными: иначе посреди измерения
// ритм уроков сам ставит предмет на дорогу и он попадает в счётчики
const ALL_KNOWN = (() => {
  const w = ["ПРЫЖОК","ГАЗ","ЗВЕЗДА","ШАРИК","КОНУС","ЛУЖА","ТРАМПЛИН","ПЛАТФОРМА","ЯМА","БЕНЗИН","МОНСТР","РОБОТ",
             "КРАСКА","ПТИЦА","САМОЛЁТ","ДЕРЕВО","ДОМ","КУСТ","ОБЛАКО","ЦВЕТОК","ЯБЛОКО","МЯЧ","БАБОЧКА","ЁЖИК",
             "РАКЕТА","ПОЕЗД","КОРОВА","ЛОШАДЬ","КУРИЦА","ЗАБОР","СЕНО","МЕЛЬНИЦА","РОМАШКИ","КОЛЕСО"];
  const d = {}; w.forEach(x => d[x] = { n: 9, s: 1 });
  return { "babygame.stats": JSON.stringify(d), "babygame.session": "99" };
})();

const chromium = await loadChromium();
let browser; try { browser = await chromium.launch(); } catch { browser = await chromium.launch({ executablePath: cachedChrome() }); }
const errs = [];
async function open(q, storage) {
  const p = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  p.on("pageerror", e => errs.push(e.message));
  await p.goto(B);
  await p.evaluate(s => { localStorage.setItem("babygame.parent", "1"); for (const k in s) localStorage.setItem(k, s[k]); }, storage || {});
  await p.goto(B + q);
  await p.waitForFunction(() => window.__bg && window.__bg().state === "lane", null, { timeout: 20000 });
  // окно телефона-руля показывается один раз за сессию и перехватывает пробел — закрываем
  await p.evaluate(() => { const b = document.getElementById("pult"); if (b && b.style.display !== "none") document.getElementById("pultClose").click(); });
  await p.waitForTimeout(300);
  return p;
}
const lane = p => p.evaluate(() => window.__bg().lane);
// на время точечных замеров дорогу замораживаем, иначе в счётчики попадают случайные объекты
// quiet() обязателен: урок слова, начавшийся посреди проверки, замораживает объекты — исход не наступает никогда
const freeze = p => p.evaluate(() => { const L = window.__lane(); L.quiet(); L.ln.spawnZ = 999; L.ln.decorZ = 999; L.ln.skyZ = 999; L.ln.objs.length = 0; L.ln.hits = 0; L.ln.overs = 0; L.ln.x = 0; });
// исход конкретного объекта надёжнее ждать, чем угадывать паузу: скорость гуляет от рельефа
async function outcome(p, kind, jumpAfter) {
  await freeze(p);
  await p.evaluate(k => window.__lane().push(k, 0, 0.30), kind);
  if (jumpAfter != null) { await p.waitForTimeout(jumpAfter); await p.keyboard.press("Space"); }
  for (let i = 0; i < 60; i++) {
    const d = await p.evaluate(() => { const o = window.__lane().ln.objs[0]; return o ? String(o.done) : "нет объекта"; });
    if (d !== "false") return d;
    await p.waitForTimeout(100);
  }
  return "не дождались";
}

console.log("1) геометрия и хитбоксы (пункт 12.1)");
let p = await open("?s=lane&test=1", ALL_KNOWN);
// объект в соседней полосе не должен задевать машинку, стоящую по центру
const geo = await p.evaluate(() => {
  const L = window.__lane(), ln = L.ln;
  const near = L.proj(0), out = [];
  for (const kind of L.kinds) {
    const hpx = kind.h * (window.innerHeight / 800) * near.k * 1.6;
    for (const lane of [0, 1]) {
      const dx = Math.abs(lane - 0) * near.half * 0.6;
      out.push({ t: kind.t, lane, dx: Math.round(dx) });
    }
  }
  return { out, half: Math.round(near.half), k: +near.k.toFixed(2) };
});
ck("соседняя полоса дальше корпуса машины", geo.out.filter(o => o.lane === 1).every(o => o.dx > 380), JSON.stringify(geo.out.filter(o => o.lane === 1).map(o => o.dx)));

// прямая проверка: ставим конус в соседнюю полосу и проезжаем — удара быть не должно
await freeze(p);
await p.evaluate(() => window.__lane().push({ t: "cone", h: 44, jump: true }, 1, 0.35));
await p.waitForTimeout(2500);
ck("конус в соседней полосе не задевает", (await lane(p)).hits === 0, `ударов ${(await lane(p)).hits}`);

// мяч в своей полосе — удар должен быть
await freeze(p);
await p.evaluate(() => { const L = window.__lane(); L.push(L.kinds.find(k => k.t === "ball"), 0, 0.35); });
await p.waitForTimeout(2500);
ck("мяч в своей полосе бьёт", (await lane(p)).hits === 1, `ударов ${(await lane(p)).hits}`);

// конус в своей полосе — «Их можно сбивать!»: отлетел, но ни «ой», ни торможения, ни звезды
await freeze(p);
const kn = await p.evaluate(async () => {
  const L = window.__lane(), ln = L.ln, o = L.push(L.kinds.find(k => k.t === "cone"), 0, 0.35), s0 = window.__bg().stars; let hitT = 0, brake = 0, kick = 0;
  ln.hitT = ln.brake = ln.kick = 0;
  for (let i = 0; i < 125; i++) { await new Promise(r => setTimeout(r, 20)); hitT = Math.max(hitT, ln.hitT); brake = Math.max(brake, ln.brake); kick = Math.max(kick, ln.kick); }
  return { done: o.done, fly: !!o.fly, far: Math.round(Math.abs(o.fx || 0)), hits: ln.hits, hitT, brake, kick, ds: window.__bg().stars - s0 };
});
ck("конус в руле не бьёт: отлетел, без «ой» и торможения", kn.done === "knock" && kn.fly && kn.far > 50 && !kn.hits && !kn.hitT && !kn.brake && !kn.kick, JSON.stringify(kn));
ck("за сбитый конус звезды нет", kn.ds === 0, String(kn.ds));

console.log("2) прыжок (пункт 11)");
await freeze(p);
await p.evaluate(() => { window.__lane().ln.jumps = 0; });
await p.keyboard.press("Space");
await p.waitForTimeout(120);
ck("пробел поднимает машинку", (await lane(p)).y > 20, `высота ${(await lane(p)).y}`);
await p.waitForTimeout(1200);
ck("машинка приземляется", (await lane(p)).y === 0, `высота ${(await lane(p)).y}`);
const CONE = { t: "cone", h: 44, jump: true, soft: true };
const r1 = await outcome(p, CONE, 500);
ck("конус можно перепрыгнуть", r1 === "over", r1);
const r2 = await outcome(p, CONE, null);
ck("без прыжка конус отлетает", r2 === "knock", r2);
const b1 = await outcome(p, { t: "ball", h: 46, jump: true }, 500), b2 = await outcome(p, { t: "ball", h: 46, jump: true }, null);
ck("мяч можно перепрыгнуть, а без прыжка он бьёт", b1 === "over" && b2 === "hit", b1 + " / " + b2);
const r3 = await outcome(p, { t: "balloon", h: 60, jump: true, pop: true, air: 190 }, 500);
ck("шарик лопается прыжком", r3 === "over", r3);
const r4 = await outcome(p, { t: "balloon", h: 60, jump: true, pop: true, air: 190 }, null);
ck("шарик без прыжка пролетает мимо, а не бьёт", r4 === "passed", r4);
await p.close();

console.log("2а) одно нажатие — один ряд, ряд держится до следующего");
p = await open("?s=lane&test=1", ALL_KNOWN); await freeze(p);
{
  const X = async (ms) => { await p.waitForTimeout(ms); return (await lane(p)).x; }, near = (x, l) => Math.abs(x - l) < 0.12;
  const tap = (k) => p.keyboard.press(k, { delay: 100 });
  await tap("ArrowRight"); const a = await X(900), b = await X(2500);
  ck("касание 0,1 с — машинка в правом ряду и через 3 с всё ещё там", near(a, 1) && near(b, 1), a + " / " + b);
  await tap("ArrowRight"); const c = await X(900); ck("дальше края не уходит", near(c, 1), String(c));
  await tap("ArrowLeft"); const d = await X(900); ck("одно нажатие обратно — средний ряд", near(d, 0), String(d));
  await p.keyboard.down("ArrowLeft"); const e = await X(1800); await p.keyboard.up("ArrowLeft"); const f = await X(1200);
  await tap("ArrowRight"); await tap("ArrowRight"); const g = await X(900);
  ck("удержание — тоже один ряд, отпустил — ряд держится", near(e, -1) && near(f, -1), e + " / " + f);
  ck("два коротких нажатия — от края до края", near(g, 1), String(g));
  /* удержание из бокового ряда не проскакивает средний */
  await p.keyboard.down("ArrowLeft"); const h = await X(1800); await p.keyboard.up("ArrowLeft"); ck("удержание из правого ряда ведёт только в средний", near(h, 0), String(h));
}
await p.close();

console.log("3) скорость и плотность (пункт 12)");
p = await open("?s=lane&test=1", ALL_KNOWN);
const s0 = (await lane(p)).spd;
ck("старт медленный", s0 <= 0.32, `спд ${s0}`);
// скорость гуляет от рельефа, поэтому сравниваем средние за пару секунд, а не мгновенные значения
// канистра даёт турбо на 2,2 с — такие кадры в замер скорости брать нельзя
const avgSpd = async (ms) => { let s = 0, n = 0; const t0 = Date.now();
  while (Date.now() - t0 < ms) { const L = await lane(p); if (!L.boost) { s += L.spd; n++; } await p.waitForTimeout(120); }
  return n ? s / n : 0; };
await p.keyboard.down("ArrowUp");                  // газ: скорость должна вырасти за пару секунд, а не за две минуты
await p.waitForTimeout(1500);
const sg = await avgSpd(2000);
await p.keyboard.up("ArrowUp");
ck("газ заметно ускоряет", sg > s0 * 1.18, `с газом ${sg.toFixed(3)} против ${s0}`);
await p.waitForTimeout(1500);
const sr = await avgSpd(2000);
ck("без газа возвращается", sr < sg * 0.92, `после отпускания ${sr.toFixed(3)}`);
await p.waitForTimeout(15000);
const s1 = await lane(p);
ck("скорость держится в разумных пределах", s1.spd > 0.2 && s1.spd <= 0.7, `через 20 с ${s1.spd}${s1.boost ? " (турбо)" : ""}`);
ck("на дороге не толпа", s1.objs <= 10, `объектов ${s1.objs}`);
await p.close();

console.log("4) объекты уезжают за экран, а не пропадают (пункт 12.2)");
p = await open("?s=lane&test=1", ALL_KNOWN);
const zmin = await p.evaluate(async () => {
  const L = window.__lane(); let m = 9;
  for (let i = 0; i < 120; i++) {
    await new Promise(r => setTimeout(r, 50));
    for (const o of L.ln.objs) if (o.z < m) m = o.z;
  }
  return +m.toFixed(2);
});
ck("объект доживает ниже плоскости машинки", zmin < -0.2, `минимальный z ${zmin}`);
await p.close();

console.log("5) уроки слов внутри режима (пункт 12.3)");
p = await open("?s=lane&test=1&fast=3");
let sawLesson = false, backToLane = false;
for (let i = 0; i < 120; i++) {
  const st = await p.evaluate(() => window.__bg().state);
  if (st === "lesson") { sawLesson = true; break; }
  await p.waitForTimeout(500);
}
ck("урок начался прямо в режиме «руль»", sawLesson, sawLesson ? "да" : "за 60 с не дождались");
if (sawLesson) {
  const key = await p.evaluate(() => window.__bg().les || null);
  for (let i = 0; i < 60; i++) {                       // проходим урок пробелом
    const st = await p.evaluate(() => window.__bg().state);
    if (st === "lane") { backToLane = true; break; }
    await p.keyboard.press("Space");
    await p.waitForTimeout(700);
  }
  ck("после урока вернулись в «руль», а не в бесконечный", backToLane, backToLane ? "lane" : await p.evaluate(() => window.__bg().state));
}
await p.close();

console.log("6) газ с тачскрина");
{
  const pg = await open("?s=lane&test=1", ALL_KNOWN);
  const vis = await pg.evaluate(() => { const e = document.getElementById("kG"); return !!e && !e.classList.contains("hidden"); });
  ck("кнопка ГАЗ есть в «руле»", vis, String(vis));
  const s0 = (await lane(pg)).spd;
  await pg.evaluate(() => document.getElementById("kG").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })));
  await pg.waitForTimeout(2600);
  const s1 = (await lane(pg)).spd;
  await pg.evaluate(() => document.getElementById("kG").dispatchEvent(new PointerEvent("pointerup", { bubbles: true })));
  ck("кнопка ГАЗ разгоняет", s1 > s0 * 1.12, `${s0} → ${s1}`);
  await pg.close();
}

console.log("N) предметы темы на обочине не дают звезду за «объехал»");
{
  const pp = await open("?s=lane&test=1", ALL_KNOWN);
  await freeze(pp);
  const r = await pp.evaluate(async () => {
    const L = window.__lane(), ln = L.ln;
    const t = Object.keys(window.PROP_H || {})[0];
    if (!t) return { t: null };
    const kind = window.laneKindProp(t);
    const o = L.push(kind, 2.2, 0.30);
    const s0 = window.__bg().stars;
    for (let i = 0; i < 40 && o.z > -0.3; i++) await new Promise(r => setTimeout(r, 100));
    return { t, decor: o.decor, overs: ln.overs, ds: window.__bg().stars - s0 };
  });
  ck("предмет темы помечен decor", r.t === null || r.decor === true, JSON.stringify(r));
  ck("за проезд мимо предмета темы нет «объехал»", r.t === null || (r.overs === 0 && r.ds === 0), JSON.stringify(r));
  await pp.close();
}

console.log("7) после урока ПРЫЖОК есть через что прыгать; препятствия по курсу; новое место");
/* Время игровое и ускоренное: картинку не рисуем. press: на какой секунде после урока жмём пробел (null — молчим). */
async function run(seed, press, sec) {
  const c = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  await c.addInitScript(([press, sec, stats]) => {
    localStorage.setItem("babygame.parent", "1"); localStorage.setItem("babygame.met", "1"); localStorage.setItem("babygame.session", "99"); localStorage.setItem("babygame.mic", "0");
    if (press === "known") localStorage.setItem("babygame.stats", stats);
    for (const f of ["drawImage", "fill", "stroke", "fillText", "strokeText", "fillRect"]) CanvasRenderingContext2D.prototype[f] = function () {};
    const M = window.__m = { done: false, at: null, course: [], places: [], wall: 0, hits: 0 }, q = [], ch = new MessageChannel(), seen = new WeakSet();
    ch.port1.onmessage = () => { const f = q.shift(); if (f && !M.done) f(performance.now()); };
    window.requestAnimationFrame = cb => { q.push(t => { cb(t); if (window.__lane) look(); }); ch.port2.postMessage(0); return 1; };
    let les = false, end = null, th = null, hit = false;
    function look() {
      const b = window.__bg(), ln = window.__lane().ln; if (!ln.t || M.done) return;
      if (b.state === "lesson" && b.les.key === "el_jump0") les = true;
      if (les && b.state === "lane" && end === null) end = ln.t;
      if (ln.school && !hit && end !== null) { const t = ln.t - end;
        if (typeof press === "number" && t >= press && !M.tap) { M.tap = 1; window.dispatchEvent(new KeyboardEvent("keydown", { code: "Space", key: " ", bubbles: true })); window.dispatchEvent(new KeyboardEvent("keyup", { code: "Space", key: " ", bubbles: true })); }
        if (ln.school.done) { hit = true; M.at = +t.toFixed(1); M.how = ln.school.done; if (sec === 0) M.done = true; } }
      const os = ln.objs.filter(o => !o.good && !o.decor && !o.sky && !o.pop && !o.done);
      for (const o of os) if (!seen.has(o) && o.z < 0.6) { seen.add(o); if (Math.abs(o.lane - ln.x) < 0.6) M.course.push(+ln.t.toFixed(1)); }
      const near = os.filter(o => o.z > -0.05 && o.z < 0.15); if (new Set(near.map(o => o.lane)).size > 2) M.wall++;
      if (th === null) th = b.theme; if (b.theme !== th) { th = b.theme; M.places.push(+ln.t.toFixed(1)); }
      M.hits = ln.hits; if (sec && ln.t > sec) M.done = true;
    }
  }, [press, sec, ALL_KNOWN["babygame.stats"]]);
  const p = await c.newPage(); p.on("pageerror", e => errs.push(e.message));
  await p.goto(B + `index.html?s=lane&rec=1&test=1&fixed=1&3d=0&seed=${seed}`);
  await p.waitForFunction(() => window.__m && window.__m.done, null, { timeout: 120000, polling: 200 }).catch(() => {});
  const m = await p.evaluate(() => window.__m); await c.close(); return m;
}
for (const seed of [5, 11, 13]) {
  const no = await run(seed, null, 0); ck(`зерно ${seed}: после урока прыжка есть через что прыгать, через 3–4,3 с`, no.at >= 3 && no.at <= 4.3 && no.how === "knock", `${no.at} с, ${no.how}`);
  for (const t of [2.2, 3.2]) { const m = await run(seed, t, 0); ck(`зерно ${seed}: нажал через ${t} с — перепрыгнул`, m.how === "over", `${m.at} с, ${m.how}`); }
}
for (const seed of [5, 11, 13]) {
  const m = await run(seed, "known", 180), iv = m.course.slice(1).map((x, i) => x - m.course[i]).sort((a, b) => a - b), med = iv[iv.length >> 1];
  ck(`зерно ${seed}: препятствие по курсу — в среднем раз в 7–12 с после 20-й`, m.course[0] <= 30 && med >= 7 && med <= 12 && m.course.length >= 13, `${m.course.length} за 3 мин, медиана ${med && med.toFixed(1)} с`);
  ck(`зерно ${seed}: молчун ударяется не чаще раза в минуту`, m.hits <= 3, String(m.hits));
  ck(`зерно ${seed}: свободная полоса есть всегда`, m.wall === 0, String(m.wall));
  ck(`зерно ${seed}: первое новое место на 40–52-й секунде езды, дальше примерно раз в минуту`, m.places.length >= 2 && m.places[0] >= 40 && m.places[0] <= 52 && m.places[1] - m.places[0] >= 50 && m.places[1] - m.places[0] <= 75, m.places.join(", "));
}

if (errs.length) { console.log("ошибки страницы:", errs.slice(0, 3).join(" | ")); fail += errs.length; }
await browser.close();
console.log(fail ? `\nПРОВАЛОВ: ${fail}` : "\nВСЁ ОК");
process.exit(fail ? 1 : 0);
