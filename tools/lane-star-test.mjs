// Звёзды в «руле» (решение 28.12.2026): кто не рулит — собирает не реже раза в 8 с, кто рулит к звёздам — заметно больше.
// node tools/lane-star-test.mjs   Пять зёрен по 180 с езды без уроков; водители: без рук, рулит к звёздам, рулит с задержкой 1 с.
import { createRequire } from "node:module"; import { pathToFileURL } from "node:url"; import { existsSync, readdirSync, readFileSync } from "node:fs";
async function loadChromium() { for (const b of [import.meta.url, pathToFileURL(process.cwd() + "/").href, pathToFileURL(process.env.HOME + "/Documents/pf/").href]) for (const n of ["playwright", "@playwright/test"]) { try { const r = createRequire(b); const m = await import(pathToFileURL(r.resolve(n)).href); const c = m.chromium ?? m.default?.chromium; if (c) return c; } catch {} } throw new Error("playwright не найден"); }
function cachedChrome() { const cache = `${process.env.HOME}/Library/Caches/ms-playwright`; if (!existsSync(cache)) return null; for (const d of readdirSync(cache).filter(d => /^chromium(_headless_shell)?-\d+$/.test(d)).sort((a, b) => +b.match(/\d+$/)[0] - +a.match(/\d+$/)[0])) for (const l of ["chrome-headless-shell-mac-arm64/chrome-headless-shell", "chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"]) { const p = `${cache}/${d}/${l}`; if (existsSync(p)) return p; } return null; }
const chromium = await loadChromium();
let browser; try { browser = await chromium.launch(); } catch { browser = await chromium.launch({ executablePath: cachedChrome() }); }
const B = process.env.BASE || "http://127.0.0.1:8765/", DRIVE = 180, SEEDS = [3, 5, 8, 13, 21];
let fail = 0;
const ck = (n, ok, v) => { console.log(`${ok ? "ok  " : "FAIL"} ${n}${v === undefined ? "" : " — " + v}`); if (!ok) fail++; };
const WORDS = [...new Set([...readFileSync(new URL("../src/js/07-cars.js", import.meta.url), "utf8").matchAll(/\['\w+',\s*'([А-ЯЁ]{2,})'/g)].map(m => m[1])), "ПРЫЖОК", "ГАЗ"];

/* delay: null — без рук, иначе через столько секунд водитель реагирует на увиденное. */
async function ride(seed, delay, view) {
  const ctx = await browser.newContext({ viewport: view || { width: 1211, height: 908 } });
  await ctx.addInitScript(([known, delay, DRIVE]) => {
    try { localStorage.setItem("babygame.parent", "1"); localStorage.setItem("babygame.met", "1"); localStorage.setItem("babygame.session", "99");
          localStorage.setItem("babygame.stats", JSON.stringify(Object.fromEntries(known.map(w => [w, { n: 9, s: 98 }])))); } catch (e) {}
    /* Картинка проверке не нужна: без рисования три минуты идут несколько секунд. */
    for (const f of ["drawImage", "fill", "stroke", "fillText", "strokeText", "fillRect"]) CanvasRenderingContext2D.prototype[f] = function () {};
    const M = window.__m = { t: 0, first: 0, last: 0, gap: 0, at: 0, takes: 0, hits: 0, stars: 0, praise: [], inside: 0, trails: { "-1": 0, 0: 0, 1: 0 }, midCar: 0, repeat: 0, stray: 0, side: 0, done: false };
    const ch = new MessageChannel(), q = []; ch.port1.onmessage = () => { const f = q.shift(); if (f) f(performance.now()); };
    window.requestAnimationFrame = (cb) => { if (M.done) return 1; q.push((t) => { cb(t); if (window.__lane) look(); }); ch.port2.postMessage(0); return 1; };
    const log = console.log; console.log = function (a, b) { if (a === "track" && b === "lane_praise") M.praise.push(M.t); return log.apply(console, arguments); };
    const KEY = { "-1": "ArrowLeft", 1: "ArrowRight" }, seen = new WeakSet(); let held = 0, plan = [];           // нажатие — один ряд, ряд держится; held — ряд, выбранный водителем
    const key = (type, l) => window.dispatchEvent(new KeyboardEvent(type, { code: KEY[l], key: KEY[l], bubbles: true }));
    function look() {
      const L = window.__lane(), ln = L.ln, os = ln.objs.filter(o => !o.decor && !o.sky); if (!ln.t || M.done) return;
      const dt = 1 / 60; M.t += dt;
      if (ln.takes > M.takes) { M.takes = ln.takes; M.last = M.t; if (!M.first) M.first = M.t; }
      if (M.first && M.t - M.last > M.gap) { M.gap = M.t - M.last; M.at = M.t; }
      for (const o of os) {
        if (!seen.has(o)) { seen.add(o); if (o.t === "star" && o.z > 1.3 && M.t > 1) {
          M.trails[o.lane]++;                                  // та же сторона дважды — только если другая занята машиной или помехой
          if (!ln.lane) {
            if (o.lane && o.lane === M.side && !os.some(w => !w.good && w.lane === -o.lane && w.z > 0.35)) M.repeat++;
            if (o.lane) M.side = o.lane;
          } else if (o.lane && !os.some(w => !w.good && !w.lane && w.z > 0.35)) M.stray++;   // едет в боковой — третья звезда зовёт в среднюю
        } if (o.slow && (!o.lane || o.lane === ln.lane)) M.midCar++; }
        if (o.t === "star" && !o.done && o.z > 0) for (const w of os) if (!w.good && !w.done && w.lane === o.lane && Math.abs(w.z - o.z) < 0.06 && !o.bad) { o.bad = 1; M.inside++; }
      }
      if (delay !== null) {                                  // едем в ряд ближайшей звезды: по короткому нажатию на каждый ряд
        const s = os.filter(o => o.t === "star" && !o.done && o.z > 0.02 && o.z < 1).sort((a, b) => a.z - b.z)[0];
        plan.push([M.t + delay, s ? s.lane : held]);
        while (plan.length && plan[0][0] <= M.t) { const l = plan.shift()[1]; for (; l !== held; held += Math.sign(l - held)) { key("keydown", Math.sign(l - held)); key("keyup", Math.sign(l - held)); } }
      }
      if (M.t >= DRIVE) { M.hits = ln.hits; M.stars = window.__bg().stars; M.done = true; }
    }
  }, [WORDS, delay, DRIVE]);
  const p = await ctx.newPage(), errs = []; p.on("pageerror", e => errs.push(e.message));
  await p.goto(`${B}index.html?s=lane&rec=1&test=1&dbg=1&3d=0&fixed=1&seed=${seed}`);
  const ok = await p.waitForFunction(() => window.__m && window.__m.done, null, { timeout: 120000, polling: 200 }).then(() => true, () => false);
  const m = await p.evaluate(() => window.__m); await ctx.close();
  return { seed, ok, errs, ...m };
}
const jobs = SEEDS.flatMap(s => [null, 0, 1].map(d => [s, d])), out = new Map();
jobs.push([3, null, { width: 844, height: 390 }]);           // телефон: третья звезда не берётся из средней полосы сама
await Promise.all(Array.from({ length: 4 }, async () => { while (jobs.length) { const j = jobs.shift(); out.set(j[2] ? "phone" : j[0] + "/" + j[1], await ride(...j)); } }));
const min = (r) => r.praise.slice(1).reduce((m, t, i) => Math.min(m, t - r.praise[i]), 999), sum = { a: 0, b: 0, c: 0 };
for (const s of SEEDS) {
  const [a, b, c] = [null, 0, 1].map(d => out.get(s + "/" + d)); sum.a += a.takes; sum.b += b.takes; sum.c += c.takes;
  console.log(`зерно ${s}: без рук ${a.takes} звёзд (ударов ${a.hits}), рулит ${b.takes} (×${(b.takes / a.takes).toFixed(2)}, ударов ${b.hits}), с задержкой 1 с ${c.takes} (×${(c.takes / a.takes).toFixed(2)}); дорожек влево ${a.trails[-1]}, вправо ${a.trails[1]}, прямо ${a.trails[0]}`);
  ck("проехали без ошибок", [a, b, c].every(r => r.ok && !r.errs.length), a.errs[0] || b.errs[0] || c.errs[0]);
  ck("без рук: первая звезда не позже 4 с", a.first > 0 && a.first <= 4, a.first.toFixed(1) + " с");
  ck("без рук: перерыв между звёздами не больше 8 с", a.gap <= 8, `${a.gap.toFixed(1)} с на ${a.at.toFixed(0)}-й секунде`);
  ck("рулит к звёздам — на каждом зерне берёт в 1,4 раза больше", b.takes >= a.takes * 1.4, `×${(b.takes / a.takes).toFixed(2)}`);
  ck("фанфара не чаще раза в 20 с", Math.min(min(a), min(b), min(c)) >= 20, [a, b, c].map(r => r.praise.length > 1 ? min(r).toFixed(0) : "—").join(" / ") + " с");
  ck("звёзд внутри препятствий и машин нет", a.inside + b.inside + c.inside === 0, String(a.inside + b.inside + c.inside));
  ck("попутная — только в боковых полосах и не по курсу", a.midCar + b.midCar + c.midCar === 0);
  ck("из боковой полосы третья звезда зовёт в среднюю", a.stray + b.stray + c.stray === 0, String(a.stray + b.stray + c.stray));
  ck("стороны дорожек чередуются", a.trails[-1] > 0 && a.trails[1] > 0 && a.repeat + b.repeat + c.repeat === 0);
}
console.log(`всего: рулит ×${(sum.b / sum.a).toFixed(2)}, с задержкой 1 с ×${(sum.c / sum.a).toFixed(2)}`);
/* 1,5 — по сумме зёрен: на двадцати зёрнах среднее ×1,56, а отдельная поездка бывает и ×1,43 — и до правила «нажатие — ряд» было так же. */
ck("рулит к звёздам — в сумме берёт в 1,5 раза больше", sum.b >= sum.a * 1.5, `×${(sum.b / sum.a).toFixed(2)}`);
const ph = out.get("phone"), w3 = out.get("3/null");
ck("телефон 844×390: боковая звезда не берётся из средней полосы", ph.ok && ph.takes === w3.takes, `${ph.takes} и ${w3.takes}`);
await browser.close();
console.log(fail ? `\nПРОВАЛОВ: ${fail}` : "\nВСЁ ОК");
process.exit(fail ? 1 : 0);
