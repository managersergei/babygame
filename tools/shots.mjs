// Стандартный набор снимков всех экранов игры — глаза верификаторов (.claude/agents/*).
//   node tools/shots.mjs --out ПАПКА                  весь набор: 2D и 3D, ноутбук; ключевые экраны — ещё окно 4:3, телефон и планшет
//   … --only garage,play-ramp   --modes 2d|3d         только эти экраны / режимы (list — показать имена)
//   … --views desktop,window,phone,tablet               эти размеры для ВСЕХ выбранных экранов
//   … --only garage --burst 8 --every 150             серия кадров подряд: направление и анимация
//   … --only journey --burst 24 --every 4000          первый запуск глазами ребёнка, который ничего не нажимает после меню
//   … --perf                                          вместо снимков замеры: кадр, вызовы, вес загрузки (perf.json)
// Сервер поднимается сам на BG_PORT (8824); чужой адрес — BASE=http://…/. GPU=0 — без видеокарты.
// Рядом со снимками пишется index.json: состояние игры, вызовы отрисовки, ошибки страницы.
// Снимки 2D/3D: игра идёт с ?seed=5; анимации и реплики не заморожены, пиксель в пиксель пары не совпадут.
import { spawn } from "node:child_process";
import { createRequire } from "node:module"; import { pathToFileURL, fileURLToPath } from "node:url";
import { existsSync, readdirSync, readFileSync, mkdirSync, writeFileSync } from "node:fs"; import { join, dirname } from "node:path";
async function loadChromium() { for (const b of [import.meta.url, pathToFileURL(process.cwd() + "/").href, pathToFileURL(process.env.HOME + "/Documents/pf/").href]) for (const n of ["playwright", "@playwright/test"]) { try { const r = createRequire(b); const m = await import(pathToFileURL(r.resolve(n)).href); const c = m.chromium ?? m.default?.chromium; if (c) return c; } catch {} } throw new Error("playwright не найден"); }
function cachedChrome() { const cache = `${process.env.HOME}/Library/Caches/ms-playwright`; if (!existsSync(cache)) return null; for (const d of readdirSync(cache).filter(d => /^chromium(_headless_shell)?-\d+$/.test(d)).sort((a, b) => +b.match(/\d+$/)[0] - +a.match(/\d+$/)[0])) for (const l of ["chrome-headless-shell-mac-arm64/chrome-headless-shell", "chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"]) { const p = `${cache}/${d}/${l}`; if (existsSync(p)) return p; } return null; }

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const opt = (n, d) => { const i = process.argv.indexOf("--" + n); return i < 0 ? d : process.argv[i + 1]; };
const has = (n) => process.argv.includes("--" + n);
const list = (n) => { const v = opt(n); return v ? v.split(",") : null; };
const OUT = opt("out", "/tmp/shots"), BURST = +opt("burst", 1), EVERY = +opt("every", 150), JOBS = +opt("jobs", 3);
const PORT = +process.env.BG_PORT || 8824, B = process.env.BASE || `http://127.0.0.1:${PORT}/`;

const VIEWS = {
  desktop: { viewport: { width: 1280, height: 720 } },
  window: { viewport: { width: 1211, height: 908 } },            // окно браузера владельца, 4:3
  phone: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
  tablet: { viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true },
};

/* «Прогресс есть»: окно родителям прочитано, все слова выучены — уроки не прерывают езду. */
const WORDS = [...new Set([...readFileSync(join(ROOT, "src/js/07-cars.js"), "utf8").matchAll(/\['\w+',\s*'([А-ЯЁ]{2,})'/g)].map(m => m[1])), "ПРЫЖОК", "ГАЗ"];
const KNOWN = { "babygame.parent": "1", "babygame.session": "99", "babygame.stats": JSON.stringify(Object.fromEntries(WORDS.map(w => [w, { n: 9, s: 98 }]))) };

/* ── действия внутри страницы ── */
const calm = (p) => p.evaluate(() => { window.__phys().quiet(); window.__look({ play: 1 }); });
const put = (p, ...os) => p.evaluate((os) => { const c = window.__car(); for (const o of os) { o.x = c.x + o.dx * c.S; delete o.dx; for (const k of ["w", "h", "y"]) if (o[k]) o[k] *= c.S; window.__put(o); } }, os);
const state = (p, s, ms = 20000) => p.waitForFunction((s) => window.__bg().state === s, s, { timeout: ms });
const click = (id) => async (p) => { await p.evaluate((id) => document.getElementById(id).click(), id); await p.waitForTimeout(500); };
/* Езда — настоящим входом startGame(): отладочный s=endless не обновляет кнопки, и на снимке остаётся панель меню.
   Микрофон выключен, чтобы не попасть на знакомство. */
const PLAY = "s=play", NOMIC = { ...KNOWN, "babygame.mic": "0" };
const theme = (ix) => async (p) => { await calm(p); await p.evaluate((ix) => window.__th().set(ix), ix); await p.waitForTimeout(5000); await calm(p); };
/* Поворот ищем по той же формуле, что curveAt() в 33-lane.js: где дорога гнётся сильнее всего и где почти прямая. */
const lane = (curve, objs) => async (p) => {
  await p.evaluate(() => { document.getElementById("pult").style.display = "none"; window.__lane().quiet(); });
  await p.waitForTimeout(1200);
  await p.evaluate(([curve, objs]) => {
    const { ln, LN, push, kinds } = window.__lane(), c = (z) => Math.sin(z * LN.curvA) + 0.5 * Math.sin(z * LN.curvB + 1.3);
    const ks = window.__lane().l3d.stats().st === 2 ? [2, 4, 6, 8, 10] : [0.4, 0.8, 1.2, 1.6];      // в 3D дорога видна дальше
    let best = ln.wz, bv = curve ? -1 : 9;
    for (let z = ln.wz; z < ln.wz + 60; z += 0.1) { const v = Math.max(...ks.map(k => Math.abs(c(z + k) - c(z)))); if (curve ? v > bv : v < bv) { bv = v; best = z; } }
    ln.wz = best;
    for (const [t, l, z] of objs) push(kinds.find(k => k.t === t), l, z);
    window.__lane().quiet();
  }, [curve, objs]);
  await p.waitForTimeout(500);
};

/* core — снимается ещё в остальных размерах; quick — экран сам уходит дальше, ловим сразу; solo — только по --only; want — какое состояние обязано быть на снимке. */
const THEMES = ["village", "city", "beach", "jungle", "sunset", "space", "winter", "meadow", "desert"];
const SCENES = [
  { id: "first-run", q: "", store: {}, want: "garage", core: 1 },
  { id: "garage", q: "", want: "garage", core: 1 },
  { id: "garage-next", q: "", want: "garage", run: async (p) => { await p.keyboard.press("ArrowRight"); await p.waitForTimeout(900); } },
  { id: "parent", q: "", want: "garage", core: 1, run: click("bInfo") },
  { id: "stats", q: "", want: "garage", run: click("bStats") },
  { id: "settings", q: "", want: "garage", run: click("bSet") },
  { id: "gamemode", q: "", want: "gamemode", core: 1, run: async (p) => { await p.keyboard.press("Space"); await state(p, "gamemode"); await p.waitForTimeout(700); } },
  { id: "name", q: "s=name", want: "name", core: 1 },
  { id: "intro", q: "s=intro&st=0", want: "intro", quick: 1, core: 1, at: 900 },
  { id: "play-start", q: PLAY, want: "play", core: 1, at: 1500 },
  { id: "play-ramp", q: PLAY, want: "play", core: 1, run: async (p) => { await calm(p);
      await put(p, { t: "ramp", dx: 520, w: 260, h: 110 }, { t: "star", dx: 420, y: 150, ph: 0 }, { t: "star", dx: 560, y: 210, ph: 1 }, { t: "star", dx: 700, y: 250, ph: 2 }); await p.waitForTimeout(250); } },
  { id: "play-platform", q: PLAY, want: "play", run: async (p) => { await calm(p); await put(p, { t: "plat", dx: 560, w: 380, h: 150 }); await p.waitForTimeout(250); } },
  { id: "play-pit", q: PLAY, want: "play", run: async (p) => { await calm(p); await put(p, { t: "pit", dx: 560, w: 150 }); await p.waitForTimeout(250); } },
  { id: "play-things", q: PLAY, want: "play", run: async (p) => { await calm(p); await put(p, { t: "puddle", dx: 380, w: 200 }, { t: "cone", dx: 580 }, { t: "fuel", dx: 740, y: 90, ph: 0 }); await p.waitForTimeout(250); } },
  { id: "play-night", q: PLAY, want: "play", core: 1, run: async (p) => { await calm(p); await p.evaluate(() => window.__look({ night: 1, lights: 1 })); await p.waitForTimeout(1500); await calm(p); } },
  ...THEMES.map((n, i) => ({ id: "theme-" + n, q: PLAY, want: "play", run: theme(i) })),
  { id: "lane-straight", q: "s=lane", want: "lane", core: 1, run: lane(false, [["star", 0, 0.75], ["cone", -1, 0.55], ["auto", 1, 0.65]]) },
  { id: "lane-curve", q: "s=lane", want: "lane", core: 1, run: lane(true, [["fuel", 0, 0.7], ["haystack", 1, 0.55], ["balloon", -1, 0.6]]) },
  { id: "lesson", q: "s=lesson&w=jump", want: "lesson", quick: 1, core: 1, at: 900 },
  { id: "repair", q: "s=repair&ph=fix&wn=2", want: "repair", core: 1, at: 1200 },
  { id: "paint-ask", q: "s=paint", want: "ask", quick: 1, at: 700 },
  { id: "paint", q: "s=paint&yes=1", want: "paint", run: async (p) => {          // «да» → урок цвета → покраска
      for (let i = 0; i < 80 && await p.evaluate(() => window.__bg().state !== "paint"); i++) { await p.keyboard.press("Space"); await p.waitForTimeout(300); }
      await p.waitForTimeout(300); } },
  { id: "wash", q: "s=camp&st=8", want: "wash", quick: 1, at: 900 },
  { id: "result", q: "s=camp&st=0&arch=1", want: "result", run: async (p) => {
      for (let i = 0; i < 100 && await p.evaluate(() => window.__bg().state !== "result"); i++) { await calm(p); await p.waitForTimeout(200); }
      await p.waitForTimeout(900); } },
  { id: "journey", q: "", store: {}, solo: 1, run: async (p) => {          // окно родителям → машинка → режим → дальше игра идёт сама
      await p.evaluate(() => document.getElementById("parentGo").click()); await p.waitForTimeout(800);
      await p.keyboard.press("Space"); await state(p, "gamemode"); await p.waitForTimeout(800);
      // пока диктор говорит, пробел не принимается — жмём, как взрослый, до результата
      for (let i = 0; i < 40 && await p.evaluate(() => window.__bg().state === "gamemode"); i++) { await p.keyboard.press("Space"); await p.waitForTimeout(400); } } },
  { id: "over", q: "s=over", want: "over", core: 1, at: 1500 },
];
const IS3D = /^(play|theme|lane)-/;                      // здесь под ?3d=1 обязана работать настоящая 3D-сцена

if (has("list") || opt("only") === "list") { console.log(SCENES.map(s => s.id + (s.core ? " *" : "")).join("\n")); process.exit(0); }
const only = list("only"), modes = list("modes") || ["2d", "3d"], views = list("views");
for (const o of only || []) if (!SCENES.some(s => s.id === o)) { console.error("нет экрана «" + o + "»; список: --only list"); process.exit(2); }
for (const v of views || []) if (!VIEWS[v]) { console.error("нет размера «" + v + "»: " + Object.keys(VIEWS)); process.exit(2); }

/* ── сервер: свой; на занятом порту проверяем, что там ЭТА копия игры, а не соседняя ── */
const served = async () => { try { const r = await fetch(B + "index.html"); return r.ok ? await r.text() : null; } catch { return null; } };
let server = null;
if (!(await served()) && !process.env.BASE) {
  server = spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1"], { cwd: ROOT, stdio: "ignore" });
  for (let i = 0; i < 40 && !(await served()); i++) await new Promise(r => setTimeout(r, 250));
}
process.on("exit", () => { if (server) server.kill(); });
const page0 = await served();
if (!page0) { console.error("сервер не отвечает: " + B); process.exit(1); }
if (!process.env.BASE && page0 !== readFileSync(join(ROOT, "index.html"), "utf8")) { console.error("на порту " + PORT + " чужая копия игры — задайте другой BG_PORT"); process.exit(1); }

const chromium = await loadChromium();
const args = process.env.GPU === "0" || process.platform !== "darwin"
  ? ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
  : ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"];
let browser; try { browser = await chromium.launch({ args }); } catch { browser = await chromium.launch({ args, executablePath: cachedChrome() }); }
mkdirSync(OUT, { recursive: true });

async function open(sc, mode, view, slow) {
  const ctx = await browser.newContext(VIEWS[view]);
  await ctx.route((u) => u.origin !== new URL(B).origin, r => r.abort());        // метрика и реле пульта проверкам не нужны
  await ctx.addInitScript((s) => { for (const k in s) if (localStorage.getItem(k) === null) localStorage.setItem(k, s[k]); }, sc.store || (sc.q === PLAY ? NOMIC : KNOWN));
  const p = await ctx.newPage(), net = { n: 0, bytes: 0, reqs: [] }, errs = [];
  p.on("pageerror", e => errs.push(e.message));
  p.on("requestfinished", async (r) => { try { const s = await r.sizes(); net.n++; net.bytes += s.responseBodySize; net.reqs.push([new URL(r.url()).pathname, s.responseBodySize]); } catch {} });
  if (slow) {                                              // дешёвый телефон на 4G: процессор ×4, 12 Мбит/с, задержка 70 мс
    const cdp = await ctx.newCDPSession(p);
    await cdp.send("Network.enable"); await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 70, downloadThroughput: 1.5e6, uploadThroughput: 5e5 });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  }
  const t0 = Date.now();
  await p.goto(`${B}?${sc.q}${sc.q ? "&" : ""}test=1&seed=5&3d=${mode === "3d" ? 1 : 0}`);
  await p.waitForFunction(() => window.__bg && window.__bg().state !== "load", null, { timeout: 30000 });
  const readyMs = Date.now() - t0;
  if (sc.quick) { await p.evaluate(() => { document.getElementById("loader").style.display = "none"; }); await state(p, sc.want, 5000).catch(() => {}); }
  else await p.waitForFunction(() => document.getElementById("loader").style.display === "none", null, { timeout: 10000 });
  const load = { files: net.n, kb: Math.round(net.bytes / 1024), readyMs, paths: net.reqs.map(r => r[0]) };
  let on3d = null;
  if (mode === "3d" && IS3D.test(sc.id)) on3d = await p.waitForFunction((l) => (l ? window.__lane().l3d.stats().st : window.__bg().p3d.st) === 2, sc.id.startsWith("lane"), { timeout: 20000 }).then(() => true, () => false);
  return { ctx, p, net, errs, load, on3d };
}
const info = (p) => p.evaluate(() => { const b = window.__bg(); return { state: b.state, T: b.T, stars: b.stars, objs: b.objs, spd: b.spd, p3d: b.p3d, l3d: window.__lane().l3d.stats() }; });

/* ── замеры ── */
async function perf() {
  const rows = [];
  for (const mode of modes) for (const id of only || ["garage", "play-start", "lane-straight"]) for (const view of views || ["phone"]) {
    const sc = SCENES.find(s => s.id === id), o = await open(sc, mode, view, true), { p } = o;
    try {
      if (sc.run) await sc.run(p);
      const cdp = await o.ctx.newCDPSession(p);
      const busy = async () => (await cdp.send("Performance.getMetrics")).metrics.find(m => m.name === "TaskDuration").value;
      await cdp.send("Performance.enable"); const b0 = await busy();
      const fr = await p.evaluate(() => new Promise(res => {
        const d = []; let l = performance.now(), t0 = l, calls = 0, tris = 0;
        const f = (t) => { d.push(t - l); l = t; const s = window.__bg().state === "lane" ? window.__lane().l3d.stats() : window.__bg().p3d;
          calls = Math.max(calls, s.calls || 0); tris = Math.max(tris, s.tris || 0);
          if (t - t0 < 10000) requestAnimationFrame(f); else { d.sort((a, b) => a - b); res({ n: d.length, p50: +d[d.length >> 1].toFixed(1), p90: +d[Math.floor(d.length * 0.9)].toFixed(1), max: +d[d.length - 1].toFixed(1), calls, tris }); } };
        requestAnimationFrame(f); }));
      fr.cpu = +((await busy() - b0) * 1000 / fr.n).toFixed(1);      // работа главного потока на кадр: p50 упирается в 60 Гц и сам по себе не говорит о запасе
      // память картинок: распакованный RGBA всех загруженных webp/png (сколько займут текстурами)
      const texMb = await p.evaluate(async () => { let s = 0; for (const e of performance.getEntriesByType("resource")) if (/\.(webp|png|jpg)(\?|$)/.test(e.name)) { const i = new Image(); i.src = e.name; try { await i.decode(); s += i.naturalWidth * i.naturalHeight * 4; } catch {} } return Math.round(s / 1048576); });
      const kinds = {}; for (const [u, b] of o.net.reqs) { const k = u.split(".").pop().slice(0, 6); kinds[k] = Math.round((kinds[k] || 0) + b / 1024); }
      rows.push({ id, mode, view, throttle: 4, on3d: o.on3d, load: o.load, totalKb: Math.round(o.net.bytes / 1024), kbByType: kinds, heaviest: o.net.reqs.sort((a, b) => b[1] - a[1]).slice(0, 8).map(([u, b]) => u + " " + Math.round(b / 1024) + " КБ"), frameMs: fr, texMb, errs: o.errs });
      console.log(`  ${id} ${mode} ${view}: кадр p50 ${fr.p50} / p90 ${fr.p90} мс, процессор ${fr.cpu} мс, вызовов ${fr.calls}, загрузка ${o.load.kb} КБ (${o.load.files} файлов), до меню ${o.load.readyMs} мс, картинки в памяти ${texMb} МБ`);
    } finally { await o.ctx.close(); }
  }
  writeFileSync(join(OUT, "perf.json"), JSON.stringify(rows, null, 1)); console.log("PERF: " + rows.length + " замеров → " + join(OUT, "perf.json")); return rows.length ? 0 : 1;
}

/* ── снимки ── */
async function shots() {
  const jobs = [], index = [], bad = [];
  for (const view of views || Object.keys(VIEWS)) for (const mode of modes) for (const sc of SCENES)
    /* Без ключей: ноутбук — всё; прочие размеры — ключевое, а экраны без езды только под ?3d=1 (там появятся 3D-меню). */
    if (only ? only.includes(sc.id) && (views || view === "desktop") : !sc.solo && (views || view === "desktop" || (sc.core && (mode === "3d" || modes.length < 2 || IS3D.test(sc.id))))) jobs.push({ sc, mode, view });
  const total = jobs.length;
  if (!total) { console.error("нечего снимать"); return 2; }
  async function one({ sc, mode, view, n = 1 }) {
    const name = `${view}-${mode}-${sc.id}`; let o;
    try {
      o = await open(sc, mode, view);
      if (sc.run) await sc.run(o.p); else await o.p.waitForTimeout(sc.at || 800);
      const files = [], frames = [], st = await info(o.p);
      for (let i = 0; i < BURST; i++) {
        const f = name + (BURST > 1 ? "-" + String(i).padStart(2, "0") : "") + ".png";
        await o.p.screenshot({ path: join(OUT, f) }); files.push(f);
        if (BURST > 1) { const q = await info(o.p); frames.push({ f, T: q.T, state: q.state, stars: q.stars, objs: q.objs, spd: q.spd }); }
        if (i < BURST - 1) await o.p.waitForTimeout(EVERY);
      }
      if (BURST < 2) st.state = (await info(o.p)).state;              // экран мог смениться, пока снимали
      const why = [];
      if (sc.want && st.state !== sc.want && n < 3) { jobs.push({ sc, mode, view, n: n + 1 }); return; }     // мимолётный экран проскочил — ещё попытка
      if (sc.want && st.state !== sc.want) why.push(`состояние ${st.state}, ждали ${sc.want}`);
      if (o.on3d === false) why.push("3D не включился");
      if (o.errs.length) why.push("ошибка страницы: " + o.errs[0]);
      index.push({ files, scene: sc.id, mode, view, on3d: o.on3d, loadKb: o.load.kb, ...st, ...(frames.length ? { frames } : {}), problems: why });
      if (why.length) bad.push(name + ": " + why.join("; "));
    } catch (e) { bad.push(name + ": " + String(e.message).split("\n")[0]); }
    finally { if (o) await o.ctx.close(); }
  }
  await Promise.all(Array.from({ length: JOBS }, async () => { while (jobs.length) await one(jobs.shift()); }));
  index.sort((a, b) => a.files[0] < b.files[0] ? -1 : 1);
  writeFileSync(join(OUT, "index.json"), JSON.stringify(index, null, 1));
  bad.forEach(b => console.log("  FAIL " + b));
  console.log(`SHOTS: ${index.reduce((n, r) => n + r.files.length, 0)} файлов, экранов ${total - bad.length}/${total} без замечаний → ${OUT}`);
  return bad.length ? 1 : 0;
}

let code = 1;
try { code = has("perf") ? await perf() : await shots(); } finally { await browser.close(); }
process.exit(code);
