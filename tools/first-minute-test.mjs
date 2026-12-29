// Первая минута поездки: один урок с остановкой мира, на земле, у учебного конуса; ГАЗ — с 60-й секунды.
// Запуск: python3 -m http.server 8765 &  →  node tools/first-minute-test.mjs [seed,seed,…]
// Время — игровое (?fixed=1, часы поездки ride.t из __bg()), кадры идут так быстро, как успевает машина.
import { createRequire } from "node:module"; import { pathToFileURL } from "node:url"; import { existsSync, readdirSync } from "node:fs";
async function loadChromium() { for (const b of [import.meta.url, pathToFileURL(process.cwd() + "/").href]) for (const n of ["playwright", "@playwright/test"]) { try { const r = createRequire(b); const m = await import(pathToFileURL(r.resolve(n)).href); const c = m.chromium ?? m.default?.chromium; if (c) return c; } catch {} } throw new Error("playwright не найден"); }
function cachedChrome() { const cache = `${process.env.HOME}/Library/Caches/ms-playwright`; if (!existsSync(cache)) return null; for (const d of readdirSync(cache).filter(d => /^chromium(_headless_shell)?-\d+$/.test(d)).sort((a, b) => +b.match(/\d+$/)[0] - +a.match(/\d+$/)[0])) for (const l of ["chrome-headless-shell-mac-arm64/chrome-headless-shell", "chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"]) { const p = `${cache}/${d}/${l}`; if (existsSync(p)) return p; } return null; }
const B = process.env.BASE || "http://127.0.0.1:8765/";
const SEEDS = (process.argv[2] || "3,7,21,31").split(",").map(Number);
let fail = 0;
const ck = (name, ok, info) => { console.log(`  ${ok ? "ok " : "FAIL"} ${name}${info != null ? ": " + info : ""}`); if (!ok) fail++; };

const chromium = await loadChromium();
let browser; try { browser = await chromium.launch(); } catch { browser = await chromium.launch({ executablePath: cachedChrome() }); }

/* Одна поездка до секунды until. known — выученные слова; hop — ребёнок без конца жмёт пробел.
   Игрок перепрыгивает только монстриков, ямы и мячи (иначе поездка кончится раньше минуты),
   на уроках молчит, учебный конус не объезжает; в мастерской жмёт пробел — она ждёт кнопку. */
async function ride({ seed, known = [], hop = false, answer = false, until, view = { width: 1280, height: 800 } }) {
  const ctx = await browser.newContext({ viewport: view });
  await ctx.addInitScript(({ known, hop, answer, until }) => {
    try {
      localStorage.setItem("babygame.parent", "1"); localStorage.setItem("babygame.met", "1");   // знакомство — не поездка
      if (known.length) {
        localStorage.setItem("babygame.session", "99");
        localStorage.setItem("babygame.stats", JSON.stringify(Object.fromEntries(known.map(w => [w, { n: 9, s: 99 }]))));
      }
    } catch (e) {}
    const R = window.__ride = { log: [], done: false };
    const ch = new MessageChannel(), q = [];
    ch.port1.onmessage = () => { const f = q.shift(); if (f) f(performance.now()); };
    let n = 0, idle = 0;
    window.requestAnimationFrame = (cb) => { q.push((t) => { cb(t); if (!R.done && window.__bg) look(); }); ch.port2.postMessage(0); return q.length; };
    function look() {
      if (++n % 3) return;                                   // раз в 0,05 с игрового времени
      const b = window.__bg(), P = window.__phys();
      if (b.state === "load") return;
      if (b.state === "play" && P.grounded) {
        const r = window.__rows(), me = window.__car(), t = b.ride.t;
        const near = r.objs.some(o => /^(mon|pit|ball)$/.test(o.t) && o.o.x > me.x && o.o.x - me.x < 240 * me.S);
        if (near || (hop && b.ride.ground > 0.4 && t < 40)) P.act();
      }
      if (((answer && b.state === "lesson") || b.state === "repair") && !b.talking && ++idle % 24 === 0)
        for (const e of ["keydown", "keyup"]) window.dispatchEvent(new KeyboardEvent(e, { code: "Space", key: " ", bubbles: true }));
      R.log.push({ t: b.ride.t, st: b.state, key: b.les.key, got: b.les.got, need: b.les.need, gr: b.grounded, g: b.ride.ground,
                   ramp: b.ride.ramp, cone: b.ride.cone, dmg: b.damage, next: b.word.next, stars: b.stars });
      if (b.ride.t >= until || b.state === "over") R.done = true;
    }
  }, { known, hop, answer, until });
  const p = await ctx.newPage(), errs = [];
  p.on("pageerror", e => errs.push(e.message));
  /* rec=1: микрофона нет, диктор — по счётчику слов в игровом времени, а не по часам. */
  await p.goto(`${B}index.html?s=play&rec=1&test=1&3d=0&fixed=1&seed=${seed}`);
  const ok = await p.waitForFunction(() => window.__ride && window.__ride.done, null, { timeout: 240000 }).then(() => true, () => false);
  const log = await p.evaluate(() => window.__ride.log);
  await ctx.close();
  const les = [];
  log.forEach((s, i) => {
    const prev = log[i - 1];
    if (s.st !== "lesson") return;
    if (!prev || prev.st !== "lesson") les.push({ ...s, got: 0, end: s.t });
    const L = les[les.length - 1]; L.got = Math.max(L.got, s.got); L.end = s.t;
  });
  const min = log.filter(s => s.t < 60);
  return { ok, errs, log, les, first: les.filter(l => l.t < 60), share: min.filter(s => s.st === "lesson").length / Math.max(1, min.length), last: log[log.length - 1] };
}
const list = r => r.les.map(l => `${l.key} ${l.t.toFixed(1)} с`).join(", ") || "уроков нет";
function common(r, reach) {
  ck(`поездка дошла до ${reach}-й секунды без ошибок`, r.ok && !r.errs.length && r.last.st !== "over", `${r.last.t} с, ${r.last.st}; ${r.errs.slice(0, 2).join(" | ")}`);
  ck("все уроки начались на земле", r.les.every(l => l.gr && !l.ramp && l.g >= 0.3), r.les.map(l => l.g).join(", "));
  ck("стоянка в первую минуту ≤ 25 %", r.share <= 0.25, (r.share * 100).toFixed(1) + " %");
}
function jumpFirst(r) {
  const j = r.first[0];
  ck("до 60-й секунды ровно один урок — ПРЫЖОК", r.first.length === 1 && j.key === "el_jump0", list(r));
  ck("ПРЫЖОК начался на 12–20-й секунде", !!j && j.t >= 12 && j.t <= 20.2, j && j.t);   // 0,2 с — шаг замера
  ck("в ПРЫЖКЕ ровно 2 повтора", !!j && j.got === 2 && j.need === 2, j && `${j.got} из ${j.need}`);
}
function gasAt60(r) {
  const s = r.les.find(l => l.key === "el_gas0");
  ck("ГАЗ — на 60–65-й секунде", !!s && s.t >= 60 && s.t <= 65, s && s.t);
  ck("в ГАЗЕ ровно 2 повтора", !!s && s.got === 2 && s.need === 2, s && `${s.got} из ${s.need}`);
}
function coneSafe(r, mustHit) {
  const i = r.log.findIndex(s => s.cone && s.cone.hit);
  if (i < 0) { ck("учебный конус стоял на дороге", !mustHit && r.log.some(s => s.cone), "машинка его перепрыгнула"); return; }
  ck("сбитый учебный конус не портит машинку", r.log[i - 1].dmg === r.log[i].dmg, `damage ${r.log[i - 1].dmg} → ${r.log[i].dmg} на ${r.log[i].t} с`);
}
/* Молчун: первые два урока полные, дальше короткие. Ответил (хотя бы нажал) — остаются полные. */
function later(r, need) {
  const w = r.les.slice(2).filter(l => l.end < r.last.t - 0.2);
  ck(need === 1 ? "после двух уроков без ответа — короткие: один повтор, не дольше 8 с" : "ребёнок отвечает — уроки остаются полными, 2 повтора",
    w.length > 0 && w.every(l => l.need === need && (need > 1 || l.end - l.t <= 8)), w.map(l => `${l.key} ${l.need} повт., ${(l.end - l.t).toFixed(1)} с`).join(", "));
}
const queueAlive = (r) => { const w = r.les.find(l => l.t >= 60 && l.key !== "el_gas0" && l.key !== "el_jump0"); ck("очередь слов не встала: после минуты пришло новое слово", !!w, list(r)); };

/* Поездки идут по три сразу: время игровое, соседи друг другу не мешают. Отчёт — по порядку. */
const JUMP = ["ПРЫЖОК"], GAS = ["ГАЗ"];
const plan = [
  ...SEEDS.map((seed, i) => ({ name: `чистый профиль, seed ${seed}`, o: { seed, until: i ? 72 : 125 }, check(r) {
    common(r, this.o.until); jumpFirst(r); gasAt60(r); coneSafe(r, true);
    const j = r.first[0];
    ck("на уроке ПРЫЖОК конус стоит впереди", !!j && !!j.cone && !j.cone.hit && j.cone.dx > 300 && j.cone.dx <= 910, j && j.cone && j.cone.dx);   // край кадра — 945; ближе 850 не успеть дослушать «Нажимай на кнопку — прыгай!»
    if (!i) { queueAlive(r); later(r, 1); }
  } })),
  { name: "ребёнок отвечает нажатием, seed 3", o: { seed: 3, answer: true, until: 125 }, check(r) { common(r, 125); jumpFirst(r); gasAt60(r); later(r, 2); } },
  { name: "ребёнок без конца прыгает, seed 5", o: { seed: 5, hop: true, until: 72 }, check(r) { common(r, 72); jumpFirst(r); gasAt60(r); coneSafe(r, false); } },
  { name: "телефон лёжа 844×390, seed 9", o: { seed: 9, until: 72, view: { width: 844, height: 390 } }, check(r) { common(r, 72); jumpFirst(r); gasAt60(r); coneSafe(r, true); } },
  { name: "ПРЫЖОК уже выучен, seed 11", o: { seed: 11, known: JUMP, until: 115 }, check(r) {
    const s = r.first[0]; common(r, 115);
    ck("до 60-й секунды ровно один урок — ГАЗ", r.first.length === 1 && s.key === "el_gas0", list(r));
    ck("ГАЗ на 12–15-й секунде, 2 повтора", !!s && s.t >= 12 && s.t <= 15 && s.got === 2 && s.need === 2, s && `${s.t} с, ${s.got} из ${s.need}`);
    queueAlive(r); } },
  { name: "ГАЗ уже выучен, seed 13", o: { seed: 13, known: GAS, until: 115 }, check(r) {
    common(r, 115); jumpFirst(r); coneSafe(r, true);
    ck("ГАЗ второй раз не учим", !r.les.some(l => l.key === "el_gas0"));
    queueAlive(r); } }
];
const res = [];
let at = 0;
await Promise.all([1, 2, 3].map(async () => { while (at < plan.length) { const i = at++; res[i] = await ride(plan[i].o); } }));
plan.forEach((x, i) => { console.log(x.name); x.check(res[i]); });

await browser.close();
console.log(fail ? `\nПРОВАЛОВ: ${fail}` : "\nВСЁ ОК");
process.exit(fail ? 1 : 0);
