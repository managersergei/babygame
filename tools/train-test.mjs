// Переезд: диктор просит «Его надо перепрыгнуть!» — любой прыжок после просьбы засчитан, с наградой, и на ходу, и на стоянке.
// Просьба звучит всегда, даже если диктор был занят похвалой. Без прыжка машинка
// останавливается перед составом («Его надо пропустить!»), стоит не дольше 5 с и едет дальше: ни аварии, ни удара, ни потери звёзд.
// node tools/train-test.mjs   Время игровое. Пока поезд идёт к переезду, нет ни урока, ни подсказки простоя.
import { createRequire } from "node:module"; import { pathToFileURL } from "node:url"; import { existsSync, readdirSync } from "node:fs";
async function loadChromium() { for (const b of [import.meta.url, pathToFileURL(process.cwd() + "/").href, pathToFileURL(process.env.HOME + "/Documents/pf/").href]) for (const n of ["playwright", "@playwright/test"]) { try { const r = createRequire(b); const m = await import(pathToFileURL(r.resolve(n)).href); const c = m.chromium ?? m.default?.chromium; if (c) return c; } catch {} } throw new Error("playwright не найден"); }
function cachedChrome() { const cache = `${process.env.HOME}/Library/Caches/ms-playwright`; if (!existsSync(cache)) return null; for (const d of readdirSync(cache).filter(d => /^chromium(_headless_shell)?-\d+$/.test(d)).sort((a, b) => +b.match(/\d+$/)[0] - +a.match(/\d+$/)[0])) for (const l of ["chrome-headless-shell-mac-arm64/chrome-headless-shell", "chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"]) { const p = `${cache}/${d}/${l}`; if (existsSync(p)) return p; } return null; }
const chromium = await loadChromium();
let browser; try { browser = await chromium.launch(); } catch { browser = await chromium.launch({ executablePath: cachedChrome() }); }
const B = process.env.BASE || "http://127.0.0.1:8765/";
let fail = 0;
const ck = (n, ok, v) => { console.log(`${ok ? "ok  " : "FAIL"} ${n}${v === undefined ? "" : " — " + v}`); if (!ok) fail++; };

/* wait — через сколько секунд после просьбы жмём; null — не жмём. gas — машинка едет на полном газу. after — жмём через столько секунд после КОНЦА просьбы;
   hop — прыжок на стоянке, через столько секунд; arch — перед самым поездом проезжаем радугу («Молодец! Поехали!»). */
async function ride({ wait = null, d3 = 0, gas = false, seed = 3, chase = false, hop = 0, after = null, arch = false }) {
  const ctx = await browser.newContext({ viewport: d3 ? { width: 640, height: 400 } : { width: 1211, height: 908 } });
  await ctx.addInitScript(({ wait, d3, gas, chase, hop, after, arch }) => {
    try { localStorage.setItem("babygame.parent", "1"); localStorage.setItem("babygame.met", "1"); } catch (e) {}
    if (!d3) for (const f of ["drawImage", "fill", "stroke", "fillText", "strokeText", "fillRect"]) CanvasRenderingContext2D.prototype[f] = function () {};
    const M = window.__m = { drive: 0, said: null, at: null, crash: false, low: 1e9, over: false, lesson: "", talk: [], stand: 0, stops: 0, near: 1e9, touch: 0, up: 0, drift: 0, stars: null, dmg: 0, d3: false, done: false };
    const log = console.log; console.log = (t, ...a) => { const m = /^EV \S+ say (.*)$/.exec(t); if (m && chase && window.__bg().chase.on) M.talk.push(JSON.parse(m[1])); else if (m && M.rail && !M.rail.over && !M.done) M.talk.push(JSON.parse(m[1])); else log(t, ...a); };
    const later = window.setTimeout; window.setTimeout = (f, ms, ...a) => later(f, ms === 300 ? 0 : ms, ...a);   // «Поехали!» на старте — до переезда, а не по настенным часам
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
      if (M.drive > 2 && !o) { window.__act("clear"); M.rail = { t: "rail", x: me.x + (gas ? 2600 : 1300) * me.S, met: 1 }; window.__put(M.rail); if (arch) window.__put({ t: "arch", x: M.rail.x - 1050 * me.S, h: 340 * me.S, used: false, gate: true }); return; }
      if (!o) return;
      M.d3 = b.p3d.st === 2; M.dmg = Math.max(M.dmg, b.damage);
      if (o.train && M.stars == null) M.stars = b.stars;
      if (o.train && !o.gone && !o.ok && wait == null) M.near = Math.min(M.near, (o.x - me.x) / me.S);
      if (b.spd === 0) {
        if (!M.stand) { M.stops++; M.x0 = me.x; } M.stand += dt; M.up = Math.max(M.up, me.y / me.S); M.drift = Math.max(M.drift, Math.abs(me.x - M.x0));
        if (hop && !M.hopped && M.stand > hop) { M.hopped = 1; P.act(); }
      }
      if (M.asked == null && M.talk.some(t => /перепрыгнуть/.test(t))) M.asked = M.drive;
      if (M.asked != null && M.end == null && !b.talking) M.end = M.drive;
      if (after != null && M.end != null && M.at == null && M.drive - M.end >= after) { M.at = M.drive; P.act(); }
      if (b.spd === 0 && M.stopAt == null) M.stopAt = M.drive;
      if (M.skip == null && M.talk.some(t => /пропустить/.test(t))) M.skip = M.drive;
      if (o.said && M.said == null) M.said = M.drive;
      if (M.said != null && wait != null && M.at == null && M.drive - M.said >= wait) { M.at = M.drive; P.act(); }
      if (o.train && o.p > 0.3 && Math.abs(o.x - me.x) < 50 * me.S) M.low = Math.min(M.low, me.y / me.S);   // как низко машинка над составом
      if (me.x > o.x + 200 * me.S) { M.over = !!o.over; M.plus = b.stars - M.stars; if (wait != null || after != null || hop || (M.after = (M.after || 0) + dt) > 2) { M.spd = b.spd; M.done = true; } }
    }
  }, { wait, d3, gas, chase, hop, after, arch });
  const p = await ctx.newPage(), errs = []; p.on("pageerror", e => errs.push(e.message));
  await p.goto(`${B}index.html?s=play&rec=1&test=1&3d=${d3}&fixed=1&seed=${seed}`);
  const ok = await p.waitForFunction(() => window.__m && window.__m.done, null, { timeout: 180000, polling: 300 }).then(() => true, () => false);
  const m = await p.evaluate(() => { const { rail, ...m } = window.__m; return m; }); await ctx.close();
  return { ok: ok && !errs.length, errs, ...m };
}
const plan = [];
for (const wait of [0, 0.3, 0.6, 0.9, 1.2]) for (const seed of [3, 5]) plan.push({ wait, seed });
plan.push({ wait: 0, gas: true }, { wait: 0.4, gas: true }, { wait: null }, { wait: null, seed: 5 }, { wait: null, gas: true }, { wait: 0.3, d3: 1 }, { wait: null, d3: 1 },
  { after: 0.2 }, { after: 0.2, seed: 5 }, { after: 0.2, gas: true }, { after: 0.2, d3: 1 }, { after: 1.2 }, { hop: 0.1 }, { hop: 1 }, { hop: 3 }, { hop: 1, d3: 1 }, { arch: true, after: 0.2 }, { arch: true }, { chase: true });
const res = []; let at = 0;
await Promise.all([1, 2, 3].map(async () => { while (at < plan.length) { const i = at++; res[i] = await ride(plan[i]); } }));
plan.forEach((c, i) => {
  const r = res[i], n = `${c.d3 ? "3D" : "2D"}, зерно ${c.seed || 3}${c.gas ? ", полный газ" : ""}: `;
  if (c.chase) { ck("погоня — подсказка простоя молчит", r.ok && !r.talk.some(t => /Нажимай|Скажи прыжок/.test(t)), r.talk.join(" | ")); return; }
  if (c.d3) ck(n + "сцена и правда трёхмерная", r.d3);
  ck(n + (c.arch ? "после похвалы у радуги " : "") + "просьба прозвучала", r.talk.includes("Его надо перепрыгнуть!") && r.asked != null, r.talk.join(" | "));
  if (c.hop || c.after != null) {
    ck(n + (c.hop ? `прыжок на ${c.hop}-й секунде стоянки` : `прыжок через ${c.after} с после конца просьбы`) + " — перелетели, с наградой", r.ok && !r.crash && r.over && r.plus >= 3 && r.dmg === 0 && r.low >= 25, r.errs[0] || `ниже ${Math.round(r.low)} не опускались, звёзды +${r.plus}`);
    if (c.after === 0.2) ck(n + "успел до остановки — «пропустить» не звучало", r.stops === 0 && r.skip == null, r.talk.join(" | "));
  } else if (c.wait == null) {
    ck(n + "после просьбы до остановки ≥ 1,5 с тишины", c.gas || r.stopAt - r.end >= 1.5, (r.stopAt - r.end).toFixed(2) + " с");
    ck(n + "«пропустить» — не раньше 1,5 с после просьбы", r.skip - r.end >= 1.45, (r.skip - r.end).toFixed(2) + " с");
    ck(n + "без прыжка — встали один раз, не дольше 5 с", r.ok && r.stops === 1 && r.stand > 0.5 && r.stand <= 5, r.errs[0] || r.stand.toFixed(1) + " с");
    ck(n + "ждём, не касаясь состава", r.near >= 240, Math.round(r.near) + " px до рельсов");
    ck(n + "ни аварии, ни удара, ни потери звёзд, ни награды", !r.crash && r.dmg === 0 && (c.gas || c.arch ? r.plus >= 0 : r.plus === 0) && !r.over, `урон ${r.dmg}, звёзды ${r.plus}`);
    ck(n + "просьба → «пропустить» → «Поехали!», и едем", r.talk.filter(t => !/Молодец/.test(t)).join("|").startsWith("Его надо перепрыгнуть!|Его надо пропустить!|Поехали!") && r.spd > 150, r.talk.join(" | ") + `, ${r.spd} px/с`);
  } else ck(n + `прыжок через ${c.wait} с после просьбы — проехали`, r.ok && !r.crash && r.over && r.plus >= 3 && r.dmg === 0 && r.stops === 0 && r.low >= 25, r.errs[0] || `ниже ${Math.round(r.low)} не опускались, звёзды +${r.plus}`);
  ck(n + "поезд на подходе — ни урока, ни подсказки", !r.lesson && !r.talk.some(t => /Нажимай|Скажи прыжок/.test(t)), r.lesson || r.talk.join(" | "));
});
await browser.close();
console.log(fail ? `\nПРОВАЛОВ: ${fail}` : "\nВСЁ ОК");
process.exit(fail ? 1 : 0);
