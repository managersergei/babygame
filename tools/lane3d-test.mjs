// 3D-дорога режима РУЛЬ (33b-lane3d.js, флаг ?3d=1): с программным WebGL (SwiftShader) 3D включается
// и 15 секунд езды проходят без ошибок страницы; без WebGL (--disable-3d-apis) игра остаётся 2D
// и тоже без ошибок. Плюс выбор рендерера без флага: авто, ?3d=0, сторож кадров, память решения.
// В CI видеокарты нет, поэтому авто-режим проверяется крючком __r3dTest (gpu: 1 — считать SwiftShader
// видеокартой, ms — длительность кадра, число или ряд по кругу; живёт только под ?test=1).
// Ступени качества и уход в 2D на паузе — журнал window.__r3d(). Запуск: python3 -m http.server 8765 &  →  node tools/lane3d-test.mjs
import { createRequire } from "node:module"; import { pathToFileURL } from "node:url"; import { existsSync, readdirSync } from "node:fs";
async function loadChromium() { for (const b of [import.meta.url, pathToFileURL(process.cwd() + "/").href, pathToFileURL(process.env.HOME + "/Documents/pf/").href]) for (const n of ["playwright", "@playwright/test"]) { try { const r = createRequire(b); const m = await import(pathToFileURL(r.resolve(n)).href); const c = m.chromium ?? m.default?.chromium; if (c) return c; } catch {} } throw new Error("playwright не найден"); }
function cachedChrome() { const cache = `${process.env.HOME}/Library/Caches/ms-playwright`; if (!existsSync(cache)) return null; for (const d of readdirSync(cache).filter(d => /^chromium(_headless_shell)?-\d+$/.test(d)).sort((a, b) => +b.match(/\d+$/)[0] - +a.match(/\d+$/)[0])) for (const l of ["chrome-headless-shell-mac-arm64/chrome-headless-shell", "chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"]) { const p = `${cache}/${d}/${l}`; if (existsSync(p)) return p; } return null; }

const B = process.env.BASE || "http://127.0.0.1:8765/";
let fail = 0;
const ck = (n, ok, d) => { console.log(`  ${ok ? "ok " : "FAIL"} ${n}${d !== undefined ? ": " + d : ""}`); if (!ok) fail++; };
const chromium = await loadChromium(); const ex = cachedChrome();

async function drive(args, title) {
  console.log(title);
  let browser; try { browser = await chromium.launch({ args }); } catch { browser = await chromium.launch({ args, executablePath: ex }); }
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } }); p.setDefaultNavigationTimeout(90000);
  const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(B);
  await p.evaluate(() => { localStorage.setItem("babygame.parent", "1"); });
  await p.goto(B + "?s=lane&test=1&3d=1&admin=1");
  await p.waitForFunction(() => window.__bg && window.__bg().state === "lane", null, { timeout: 20000 });
  // окно телефона-руля перехватывает пробел — закрываем, как в lane-test
  await p.evaluate(() => { const b = document.getElementById("pult"); if (b && b.style.display !== "none") document.getElementById("pultClose").click(); });
  const gl = await p.evaluate(() => { try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; } });
  // ждём, пока 3D догрузит three.js и построит сцену (или честно откажется)
  await p.waitForFunction(() => { const s = window.__lane().l3d.stats().st; return s === 2 || s === -1 || (s === 0 && window.__bg().T > 2); }, null, { timeout: 30000 }).catch(() => {});
  // 15 секунд езды: руль влево-вправо, газ и прыжки
  const t0 = Date.now(); let i = 0;
  while (Date.now() - t0 < 15000) {
    const k = i % 3 === 0 ? "ArrowLeft" : i % 3 === 1 ? "ArrowRight" : "ArrowUp";
    await p.keyboard.down(k); await p.waitForTimeout(700); await p.keyboard.up(k);
    if (i % 2) await p.keyboard.press("Space");
    i++;
  }
  const r = await p.evaluate(() => ({
    on: window.__lane().l3d.on(), stats: window.__lane().l3d.stats(), state: window.__bg().state,
    z: window.__bg().lane, admin3d: (document.getElementById("admin3d") || {}).textContent || "",
    ver: (document.getElementById("adminVer") || {}).textContent || "" }));
  await browser.close();
  return { gl, errs, ...r };
}

const a = await drive(["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"], "WebGL через SwiftShader, ?3d=1");
ck("WebGL доступен", a.gl);
ck("3D-путь включился (Lane3D.on, st=2)", a.on && a.stats.st === 2, JSON.stringify(a.stats));
ck("сцена рисуется (вызовы отрисовки > 0)", a.stats.calls > 0, `${a.stats.calls} вызовов, ${a.stats.tris} треугольников`);
ck("админка показывает 3D-строку", /3D: вызовов отрисовки \d+/.test(a.admin3d), a.admin3d);
ck("админка показывает версию сборки", /^сборка (src-[0-9a-f]{10}|без сборщика)$/.test(a.ver), a.ver);
ck("15 с езды — без ошибок страницы", a.errs.length === 0, a.errs.slice(0, 3).join(" | "));

const b = await drive(["--disable-3d-apis"], "без WebGL (--disable-3d-apis), ?3d=1");
ck("WebGL недоступен", !b.gl);
ck("остались в 2D (Lane3D.on = false)", !b.on && b.stats.st !== 2, JSON.stringify(b.stats));
ck("игра идёт в режиме РУЛЬ", b.state === "lane" || b.state === "lesson", b.state);
ck("15 с езды — без ошибок страницы", b.errs.length === 0, b.errs.slice(0, 3).join(" | "));

console.log("Выбор рендерера без флага");
const SOFT = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"];
let br; try { br = await chromium.launch({ args: SOFT }); } catch { br = await chromium.launch({ args: SOFT, executablePath: ex }); }
/* Одна загрузка: hook — крючок, rec — что лежит в localStorage до старта, wait — чего ждать. */
async function load({ q = "", hook = null, rec = null, s = "lane", wait, ctx }) {
  const c = ctx || await br.newContext({ viewport: { width: 640, height: 360 } });
  const p = await c.newPage(); p.setDefaultNavigationTimeout(90000); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.addInitScript(({ hook, rec }) => {
    window.__r3dTest = hook; localStorage.setItem("babygame.parent", "1");
    if (rec) localStorage.setItem("babygame.r3d", JSON.stringify(rec));
  }, { hook, rec });
  await p.goto(B + `?s=${s}&test=1&admin=1${q}`);
  await p.waitForFunction((s) => window.__bg && window.__bg().state === s, s, { timeout: 30000 });
  const hit = await p.waitForFunction(wait, null, { timeout: 120000 }).then(() => true, () => false);
  await p.waitForTimeout(1200);                          // строка админки обновляется раз в полсекунды
  const r = await p.evaluate(() => ({ on: window.__lane().l3d.on(), why: document.getElementById("adminR3d").textContent,
    rec: JSON.parse(localStorage.getItem("babygame.r3d") || "null"), build: BUILD_ID, st: window.__lane().l3d.stats().st,
    gl: [...document.querySelectorAll("canvas")].filter((c) => c.id !== "cv" && c.style.position === "fixed").length }));
  return { ...r, hit, errs, p, c };
}
const up = () => window.__lane().l3d.stats().calls > 0;
const down = () => !!localStorage.getItem("babygame.r3d") && !window.__lane().l3d.on();
const ran = () => window.__bg().T > 4;
const show = (r) => `${r.why}; ${JSON.stringify(r.rec)}${r.errs.length ? "; " + r.errs[0] : ""}`;
const FAST = { gpu: 1, ms: 10 }, SLOW = { gpu: 1, ms: 55 };
let r = await load({ wait: ran });
ck("программный рендер → 2D", !r.on && r.gl === 0 && r.why === "2D: программный рендер" && !r.rec && !r.errs.length, show(r)); await r.c.close();
r = await load({ hook: FAST, wait: up });
ck("видеокарта, без флага → 3D", r.hit && r.on && r.why === "3D авто" && !r.rec && !r.errs.length, show(r)); await r.c.close();
r = await load({ hook: FAST, q: "&3d=0", wait: ran });
ck("?3d=0 → 2D", !r.on && r.gl === 0 && r.why === "2D: выключено вручную", show(r)); await r.c.close();
r = await load({ hook: SLOW, wait: down });
ck("медленные кадры → 2D, решение записано", r.hit && !r.on && r.gl === 0 && r.why === "2D: кадр 55 мс" && r.rec?.mode === "2d" && r.rec.why === "кадр 55 мс" && r.rec.build === r.build && Date.now() - r.rec.when < 120000 && !r.errs.length, show(r));
await r.p.close();
const bad = r.rec;
r = await load({ hook: FAST, ctx: r.c, wait: ran });
ck("следующая загрузка с записью → сразу 2D", !r.on && r.gl === 0 && r.why === "2D: кадр 55 мс", show(r)); await r.c.close();
r = await load({ hook: FAST, rec: { ...bad, build: "src-old" }, wait: up });
ck("новая сборка → 3D пробует снова", r.hit && r.on, show(r)); await r.c.close();
r = await load({ hook: FAST, rec: { ...bad, when: Date.now() - 15 * 864e5 }, wait: up });
ck("через 14 дней → 3D пробует снова", r.hit && r.on, show(r)); await r.c.close();
r = await load({ hook: SLOW, q: "&3d=1", wait: () => window.__bg().T > 6 && window.__lane().l3d.stats().calls > 0 });
await r.p.waitForFunction(() => window.__r3d().age > 15000, null, { timeout: 90000 }).catch(() => {});
ck("?3d=1 — сторож не вмешивается", await r.p.evaluate(() => window.__lane().l3d.on() && !localStorage.getItem("babygame.r3d") && window.__r3d().q < 2 && !window.__r3d().log.some((x) => /ждём|2D/.test(x.what))), show(r)); await r.c.close();

/* Экран телефона с плотностью 3; окно маленькое — без видеокарты большой кадр рисуется по 0,1 с. Время — мс езды по подставленным кадрам, на скорость машины не смотрит. */
console.log("Ступени качества: три профиля кадров");
const phone = () => br.newContext({ viewport: { width: 480, height: 224 }, deviceScaleFactor: 3 });
const RAGGED = [45, 70, 52, 60, 47, 66, 50, 58];
const trail = (r) => r.p.evaluate(() => window.__r3d());
const line = (t) => `${Math.round(t.age / 1000)} с езды, ступень ${t.q}, 3D ×${t.dpr}, надписи ×${t.hud}` + t.log.map((x) => `; ${(x.t / 1000).toFixed(1)} с ${x.what}${x.ms ? ` (${x.ms} мс)` : ""}`).join("");
/* Урок сам наступает раз в десяток секунд — откладываем его, пока не проверим, что посреди езды ничего не меняется. */
const waited = () => (window.__lane().quiet(), window.__phys().quiet(), window.__r3d()).log.some((x) => x.what === "ждём паузы");
for (const s of ["lane", "play"]) {
  for (const ms of [16.7, 33.4]) {
    r = await load({ s, hook: { gpu: 1, ms }, ctx: await phone(), wait: () => window.__r3d().age > 8500 });
    const t = await trail(r);
    ck(`${s}, ровные ${ms} мс → 3D без упрощений, записи нет`, r.hit && r.why === "3D авто" && t.q === 0 && t.dpr === 1.5 && t.hud === 2 && !t.log.length && !r.rec && !r.errs.length, `${line(t)}; ${show(r)}`);
    await r.c.close();
  }
  /* До езды — экраны на 2D-холсте, у них своя защита (perfStep): рваные кадры включаем, когда 3D уже на экране. */
  r = await load({ s, hook: { gpu: 1, ms: 16.7 }, ctx: await phone(), wait: () => window.__lane().l3d.stats().calls > 0 || window.__bg().p3d.calls > 0 });
  await r.p.evaluate((ms) => { window.__r3dTest.ms = ms; }, RAGGED);
  r.hit = await r.p.waitForFunction(waited, null, { timeout: 120000 }).then(() => true, () => false);
  await r.p.waitForTimeout(800); r.why = await r.p.evaluate(() => document.getElementById("adminR3d").textContent);
  r.rec = await r.p.evaluate(() => JSON.parse(localStorage.getItem("babygame.r3d") || "null"));
  let t = await trail(r), order = t.log.map((x) => x.what).filter((x) => x !== "2D").join(" → ");
  ck(`${s}, рваные 45–70 мс → ступени по порядку`, r.hit && order === "ступень 1 → ступень 2 → ступень 3 → ждём паузы" && t.dpr === 0.75 && t.hud === 2 && !r.errs.length, line(t));
  const steps = t.log.slice(0, 4).map((x) => x.t);
  ck("  каждая — после 3 с плохих кадров", steps.every((x, i) => i === 0 ? x >= 3000 : x - steps[i - 1] >= 3000), steps.join(", "));
  ck("  до паузы — 3D и записи нет", r.rec === null && !t.log.some((x) => x.what === "2D") && /ступень 3 из 3, 2D на паузе/.test(r.why), r.why);
  await r.p.evaluate((s) => s === "play" ? window.__act("crash") : window.__th().set(window.__th().ix + 1), s);      // поездка — авария и мастерская, «руль» — смена места
  const gone = await r.p.waitForFunction(() => window.__r3d().log.some((x) => x.what === "2D"), null, { timeout: 120000 }).then(() => true, () => false);
  await r.p.waitForTimeout(1200); t = await trail(r);
  const w = t.log.find((x) => x.what === "ждём паузы"), e = t.log.find((x) => x.what === "2D"), rec = await r.p.evaluate(() => JSON.parse(localStorage.getItem("babygame.r3d") || "null"));
  ck("  2D — на паузе, решение записано", gone && (s === "play" ? e.state === "repair" : e.state === "lane" && e.th !== w.th) && rec?.mode === "2d" && !r.errs.length, `${e?.state}; ${JSON.stringify(rec)} ${r.errs[0] || ""}`);
  await r.c.close();
}
r = await load({ hook: { gpu: 1, ms: [33.4, 33.4, 33.4, 33.4, 33.4, 33.4, 33.4, 50.1] }, ctx: await phone(), wait: () => window.__r3d().age > 8500 });
{ const t = await trail(r); ck("30 в секунду с редкими пропусками → тоже ничего", r.hit && !t.log.length && !r.rec, line(t)); } await r.c.close();
/* Экран умеет 60, а в поездке стало ровно 30: одна дешёвая ступень (плотность), дальше — ничего. */
r = await load({ hook: { gpu: 1, ms: 16.7 }, ctx: await phone(), wait: () => window.__r3d().age > 2500 });
await r.p.evaluate(() => { window.__r3dTest.ms = 33.4; window.__from = window.__r3d().age; });
await r.p.waitForFunction(() => window.__r3d().age > window.__from + 13000, null, { timeout: 120000 }).catch(() => {});
{ const t = await trail(r); ck("60, потом ровные 33,4 мс → только плотность 1, записи нет", t.age > 13000 && t.q === 1 && t.log.length === 1 && await r.p.evaluate(() => !localStorage.getItem("babygame.r3d")), line(t)); } await r.c.close();
for (const [ms, hud] of [[33.4, 2], [RAGGED, 1]]) {
  r = await load({ hook: { gpu: 1, ms }, q: "&3d=0", ctx: await phone(), wait: () => window.__sim().frames > 250 });
  const t = await trail(r); ck(`2D-«руль», ${ms === 33.4 ? "ровные 33,4" : "рваные 45–70"} мс → плотность ×${hud}`, t.hud === hud, line(t)); await r.c.close();
}
r = await load({ hook: { gpu: 1, ms: [28, 45, 30, 39, 26, 44] }, ctx: await phone(), wait: () => window.__r3d().age > 17500 });
{ const t = await trail(r); ck("рваные 26–45 мс → все ступени, но остаёмся в 3D", r.hit && t.q === 3 && t.log.length === 3 && !r.rec, line(t)); } await r.c.close();
// потеря контекста: первая — 2D до перезагрузки, вторая — запоминается
const lose = () => { const c = [...document.querySelectorAll("canvas")].find((c) => c.id !== "cv" && c.style.position === "fixed"); (c.getContext("webgl2") || c.getContext("webgl")).getExtension("WEBGL_lose_context").loseContext(); };
r = await load({ hook: FAST, wait: up });
for (const n of [1, 2]) {
  const rode = await r.p.evaluate(() => { window.__lostAt = null; const c = [...document.querySelectorAll("canvas")].find((c) => c.id !== "cv" && c.style.position === "fixed");
    c.addEventListener("webglcontextlost", () => { window.__lostAt = { on: window.__lane().l3d.on(), state: window.__bg().state }; }); return window.__bg().state; });
  await r.p.evaluate(lose); await r.p.waitForTimeout(1200);
  if (n === 1) { const l = await r.p.evaluate(() => window.__lostAt); ck("потеря контекста → 2D сразу, паузы не ждём", l && !l.on && l.state === rode, JSON.stringify(l)); }
  const s = await r.p.evaluate(() => ({ on: window.__lane().l3d.on(), rec: JSON.parse(localStorage.getItem("babygame.r3d")), why: document.getElementById("adminR3d").textContent }));
  ck(`потеря контекста №${n} → 2D, запись ${n > 1 ? "2d" : "3d"}`, !s.on && s.rec?.lost === n && s.rec.mode === (n > 1 ? "2d" : "3d") && s.why === "2D: потеря WebGL", JSON.stringify(s));
  await r.p.close();
  r = await load({ hook: FAST, ctx: r.c, wait: n > 1 ? ran : up });
  ck(`  после неё новая загрузка — ${n > 1 ? "2D" : "3D"}`, r.on === (n < 2), show(r));
}
await r.c.close();

/* 3D-код «руля» — отдельный файл lane3d.js. Вход с экрана выбора: файл в пути — ждём под заставкой, не пришёл или
   от чужой сборки — едем в 2D без ошибок, следующий вход пробует снова. */
console.log("Файл lane3d.js");
async function pick(handler) {
  const c = await br.newContext({ viewport: { width: 640, height: 360 } }), p = await c.newPage(), errs = [], seen = [];
  p.setDefaultNavigationTimeout(90000); p.on("pageerror", (e) => errs.push(e.message));
  await p.addInitScript((h) => { window.__r3dTest = h; localStorage.setItem("babygame.parent", "1"); localStorage.setItem("babygame.pick", JSON.stringify({ c: 0, g: "lane", m: "full" })); }, FAST);
  await p.route(/\/lane3d\.js/, (r) => { seen.push(r.request().url()); return handler(r, p); });
  await p.goto(B + "?test=1");                          // без админки: открытая, она забирает клавиши
  await p.waitForFunction(() => window.__bg && window.__bg().state === "garage", null, { timeout: 30000 });
  await p.waitForFunction(() => document.getElementById("loader").style.display === "none", null, { timeout: 10000 });
  const go = async () => {
    await p.waitForTimeout(400); await p.keyboard.press("Space");
    await p.waitForFunction(() => window.__bg().state === "gamemode", null, { timeout: 15000 });
    /* первые 0,25 с ИГРОВОГО времени экран выбора нажатий не слушает, а без видеокарты игра идёт медленнее часов */
    const t0 = await p.evaluate(() => window.__bg().T);
    await p.waitForFunction((t) => window.__bg().T > t + 0.4, t0, { timeout: 20000 }); await p.keyboard.press("Space");
  };
  return { p, c, errs, seen, go };
}
const look = (p) => p.evaluate(() => ({ state: window.__bg().state, gm: window.__bg().gmId, on: window.__lane().l3d.on(), st: window.__lane().l3d.stats().st, veil: getComputedStyle(document.getElementById("loader")).display !== "none" && !document.getElementById("loader").classList.contains("hide") }));
let s, release;
{ const gate = new Promise((ok) => { release = ok; });
  const t = await pick(async (r) => { await gate; await r.continue().catch(() => {}); });
  await t.go(); await t.p.waitForTimeout(1500); s = await look(t.p);
  ck("файл в пути → ждём под заставкой, заезд не начат", s.state === "gamemode" && s.gm === "lane" && s.veil, JSON.stringify(s));
  /* первый же кадр заезда обязан быть трёхмерным: 2D-картинка не мелькает */
  await t.p.evaluate(() => { window.__first = null; const f = () => { if (window.__bg().state === "lane") window.__first = window.__lane().l3d.stats().st; else requestAnimationFrame(f); }; f(); });
  release();
  await t.p.waitForFunction(() => window.__first !== null, null, { timeout: 15000 }).catch(() => {});
  await t.p.waitForTimeout(1500);
  const first = await t.p.evaluate(() => window.__first); s = await look(t.p);
  ck("файл пришёл → заезд сразу в 3D, заставка снята", first === 2 && s.on && !s.veil && !t.errs.length, `первый кадр st=${first}, ${JSON.stringify(s)} ${t.errs[0] || ""}`);
  await t.c.close(); }
{ let cut = true; const t = await pick((r) => cut ? r.abort() : r.continue());
  await t.go(); await t.p.waitForFunction(() => window.__bg().state === "lane", null, { timeout: 15000 }).catch(() => {});
  await t.p.waitForTimeout(1500); s = await look(t.p);
  ck("файла нет → «руль» в 2D, без ошибок", s.state === "lane" && !s.on && s.st === -1 && !s.veil && !t.errs.length, JSON.stringify(s) + " " + (t.errs[0] || ""));
  cut = false; await t.p.evaluate(() => window.__act("home")); await t.go();
  const up3 = await t.p.waitForFunction(() => window.__lane().l3d.on(), null, { timeout: 15000 }).then(() => true, () => false);
  ck("сеть вернулась → следующий вход в 3D", up3 && !t.errs.length, JSON.stringify(await look(t.p)));
  await t.c.close(); }
{ const t = await pick(async (r) => { const a = await r.fetch(); await r.fulfill({ response: a, body: (await a.text()).replace(/src-[0-9a-f]{10}/, "src-0000000000") }); });
  await t.go(); await t.p.waitForTimeout(2500); s = await look(t.p);
  ck("файл чужой сборки не выполняется → 2D", s.state === "lane" && !s.on && s.st === -1 && t.seen.some((u) => u.includes("?v=src-")) && !t.errs.length, JSON.stringify(s));
  await t.c.close(); }
await br.close();

console.log(fail ? `\nПРОВАЛОВ: ${fail}` : "\nВСЁ ОК");
process.exit(fail ? 1 : 0);
