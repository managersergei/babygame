// Ведро краски (решение 28.12.2026): когда приходит, сколько держится краска, где она сбрасывается, каким цветом красит.
// node tools/bucket-test.mjs   Время — секунды ЕЗДЫ: уроки, заправка и мастерская не входят. Только поездка сбоку.
import { createRequire } from "node:module"; import { pathToFileURL } from "node:url"; import { existsSync, readdirSync, readFileSync } from "node:fs";
async function loadChromium() { for (const b of [import.meta.url, pathToFileURL(process.cwd() + "/").href, pathToFileURL(process.env.HOME + "/Documents/pf/").href]) for (const n of ["playwright", "@playwright/test"]) { try { const r = createRequire(b); const m = await import(pathToFileURL(r.resolve(n)).href); const c = m.chromium ?? m.default?.chromium; if (c) return c; } catch {} } throw new Error("playwright не найден"); }
function cachedChrome() { const cache = `${process.env.HOME}/Library/Caches/ms-playwright`; if (!existsSync(cache)) return null; for (const d of readdirSync(cache).filter(d => /^chromium(_headless_shell)?-\d+$/.test(d)).sort((a, b) => +b.match(/\d+$/)[0] - +a.match(/\d+$/)[0])) for (const l of ["chrome-headless-shell-mac-arm64/chrome-headless-shell", "chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"]) { const p = `${cache}/${d}/${l}`; if (existsSync(p)) return p; } return null; }
const chromium = await loadChromium();
let browser; try { browser = await chromium.launch(); } catch { browser = await chromium.launch({ executablePath: cachedChrome() }); }
const B = process.env.BASE || "http://127.0.0.1:8765/";
let fail = 0;
const ck = (n, ok, v) => { console.log(`${ok ? "ok  " : "FAIL"} ${n}${v === undefined ? "" : " — " + v}`); if (!ok) fail++; };
const WORDS = [...new Set([...readFileSync(new URL("../src/js/07-cars.js", import.meta.url), "utf8").matchAll(/\['\w+',\s*'([А-ЯЁ]{2,})'/g)].map(m => m[1])), "ПРЫЖОК", "ГАЗ"];
const COLORS = { monster: ["red"], police: ["red", "yellow"], fire: ["yellow"], race: ["yellow"] };

/* Страница без рисования: кадры идут подряд, минута игры — пара секунд. look() зовётся после каждого кадра. */
async function open(q, teach, size) {
  const ctx = await browser.newContext({ viewport: size || { width: 1211, height: 908 } });
  await ctx.addInitScript((known) => {
    try { localStorage.setItem("babygame.parent", "1"); localStorage.setItem("babygame.met", "1"); localStorage.setItem("babygame.session", "99");
          localStorage.setItem("babygame.stats", JSON.stringify(Object.fromEntries(known.map(w => [w, { n: 9, s: 98 }])))); } catch (e) {}
    for (const f of ["drawImage", "fill", "stroke", "fillText", "strokeText", "fillRect"]) CanvasRenderingContext2D.prototype[f] = function () {};
    const M = window.__m = { drive: 0, born: [], paints: [], seenLesson: 0, done: false, want: 0, idle: 0 };
    const ch = new MessageChannel(), q = []; ch.port1.onmessage = () => { const f = q.shift(); if (f) f(performance.now()); };
    window.requestAnimationFrame = (cb) => { const run = (t) => { if (window.__hold) { setTimeout(() => { q.push(run); ch.port2.postMessage(0); }, 5); return; } cb(t); if (window.__bg) look(); }; q.push(run); ch.port2.postMessage(0); return 1; };
    window.press = () => { for (const e of ["keydown", "keyup"]) window.dispatchEvent(new KeyboardEvent(e, { code: "Space", key: " ", bubbles: true })); };
    const seen = new WeakSet(); let skin = null;
    function look() {
      const b = window.__bg(); if (b.state === "load") return;
      const dt = 1 / 60, ride = b.state === "play" && !b.empty.on;
      if (b.state === "lesson") M.seenLesson = b.les.key || M.seenLesson;
      if ((b.state === "repair" || b.state === "lesson") && !b.talking && !M.stay && (M.idle += dt) > 1.2) { M.idle = 0; window.press(); }
      if (ride) M.drive += dt;
      for (const w of window.__rows().objs) if (w.t === "bucket" && !seen.has(w.o)) { seen.add(w.o); M.born.push({ at: M.drive, skin: w.o.col.skin, painted: skin }); }
      const cur = M.paints[M.paints.length - 1];
      if (b.paint.skin !== skin) {
        if (b.paint.skin) M.paints.push({ skin: b.paint.skin, at: M.drive, up: 0 });
        else if (cur) { cur.len = M.drive - cur.at; cur.y = b.carY; cur.gh = b.gh; cur.ground = b.grounded; cur.dmgLook = b.paint.look; }
        skin = b.paint.skin;
      } else if (skin && cur && ride) { if (M.drive - cur.at > 15 && (!b.grounded || b.gh > 0)) cur.up += dt; }
      if (window.__f && window.__f()) { window.__f = null; window.__hold = true; }
      if (M.want && M.drive >= M.want) { M.done = true; window.__hold = true; }
    }
  }, WORDS.filter(w => w !== teach));
  const p = await ctx.newPage(); p.errs = []; p.on("pageerror", e => p.errs.push(e.message));
  await p.goto(`${B}index.html?rec=1&test=1&3d=0&fixed=1&${q}`);
  await p.waitForFunction(() => window.__bg && window.__bg().state !== "load", null, { timeout: 30000, polling: 100 });
  return p;
}
const wait = (p, f, a, ms = 60000) => p.waitForFunction(f, a, { timeout: ms, polling: 30 }).then(() => true, () => false);
/* Едем до первого кадра, где f верно, и замираем на нём: игра идёт в десятки раз быстрее часов, опрос снаружи проскакивает. */
const until = async (p, f, a) => { await p.evaluate(([f, a]) => { const g = eval("(" + f + ")"); window.__f = () => g(a); window.__hold = false; }, [String(f), a]); return wait(p, () => window.__hold, null, 20000); };
const bg = (p) => p.evaluate(() => window.__bg());
/* Ведро прямо перед машинкой — тем же объектом, что ставит дорога. */
const paint = async (p, skin = "yellow") => { await p.evaluate((skin) => window.__put({ t: "bucket", x: window.__car().x + 200 * window.__car().S, ph: 0, col: { skin, c: "#f2c200", name: "ЖЁЛТЫЙ" } }), skin);
  return until(p, () => window.__bg().paint.skin && window.__bg().state === "play"); };

/* 1. Долгая поездка каждой машинкой: пауза, срок краски, цвет. */
async function ride(car, seed, size) {
  const p = await open(`s=play&seed=${seed}&car=${car}`, null, size);
  await p.evaluate(() => { window.__m.want = 420; });
  const ok = await wait(p, () => window.__m.done, null, 120000);
  const m = await p.evaluate(() => window.__m); await p.context().close();
  return { car, seed, ok, errs: p.errs, ...m };
}
const rides = await Promise.all([["monster", 3], ["fire", 5, { width: 844, height: 390 }], ["race", 21], ["police", 8]].map(a => ride(...a)));
for (const r of rides) {
  const gaps = r.born.slice(1).map((b, i) => b.at - r.born[i].at), done = r.paints.filter(q => q.len);
  console.log(`${r.car}: вёдра на ${r.born.map(b => b.at.toFixed(0) + " с " + b.skin).join(", ") || "—"}; краска держалась ${done.map(q => q.len.toFixed(1)).join(", ") || "—"} с`);
  ck("проехали 420 с без ошибок", r.ok && !r.errs.length, r.errs[0]);
  ck("первое случайное ведро не раньше 60 с", r.born.length > 0 && r.born[0].at >= 59.9, r.born[0] ? r.born[0].at.toFixed(1) + " с" : "ведра не было");
  ck("между вёдрами не меньше 90 с", gaps.every(g => g >= 89.9), gaps.map(g => g.toFixed(0)).join(", ") || "одно");
  ck("цвет заметно другой, чем у машинки; чёрного нет", r.born.every(b => COLORS[r.car].includes(b.skin)));
  ck("краска 15 с, дольше — только до посадки на дорогу", done.every(q => q.len >= 14.9 && q.len - q.up <= 15.2 && q.ground && q.gh === 0 && q.y === 0));
}
ck("краску видели и дождались", rides.some(r => r.paints.some(q => q.len)));

/* 2. Урок КРАСКА: приходит сам, паузу 60 с не ждёт, ведро после него красит. */
{
  const p = await open("s=play&seed=4&car=monster", "КРАСКА");
  const got = await until(p, () => window.__m.seenLesson === "el_bucket"), m = await p.evaluate(() => ({ at: window.__m.drive, wait: window.__bg().paint.wait }));
  ck("урок КРАСКА приходит и паузу не ждёт", got && m.at < 60, m.at.toFixed(0) + "-я секунда езды");
  ck("ведро урока запускает паузу", m.wait > 80 && m.wait <= 90, m.wait.toFixed(0) + " с");
  ck("ведро после урока красит", await until(p, () => window.__bg().paint.skin) && (await bg(p)).paint.skin === "red");
  await p.context().close();
}
/* 3. Урок посреди краски — таймер стоит; второе ведро начинает 15 с заново; вмятины не выскакивают. */
{
  const p = await open("s=play&seed=4&car=race", "КОНУС");
  await p.evaluate(() => { window.__phys().quiet(); });
  await paint(p); await until(p, () => window.__bg().paint.t < 12);
  await p.evaluate(() => { window.__m.stay = 1; window.__put({ t: "cone", x: window.__car().x + 300 * window.__car().S, y: 0, hit: false, lesson: true, lessonKey: "el_cone" }); });
  const les = await until(p, () => window.__bg().state === "lesson"), a = await bg(p);
  await until(p, (t) => window.__bg().T > t + 3, a.T); const b = await bg(p);
  ck("урок посреди краски — таймер стоит", les && b.state === "lesson" && a.paint.t === b.paint.t && b.paint.skin === "yellow", `${a.paint.t.toFixed(1)} → ${b.paint.t.toFixed(1)} с за ${(b.T - a.T).toFixed(1)} с урока`);
  await p.evaluate(() => { window.__m.stay = 0; window.__look({ play: 1 }); });
  await paint(p); await until(p, () => window.__bg().paint.t > 14);
  ck("второе ведро начинает 15 с заново", (await bg(p)).paint.t > 14);
  await p.evaluate(() => { window.__act("clear"); window.__put({ t: "pit", x: window.__car().x + 120 * window.__car().S, w: 150 * window.__car().S }); });
  await until(p, () => window.__bg().paint.dmg > 0); const hit = await bg(p);
  ck("удар в краске показал вмятины", /_d1$/.test(hit.paint.look), hit.paint.look);
  /* Платформа под машинкой, когда срок вышел: цвет ждёт дороги. */
  await until(p, () => window.__bg().paint.t < 0.3);
  await p.evaluate(() => { const c = window.__car(); window.__act("clear"); window.__put({ t: "plat", x: c.x - 40 * c.S, w: 700 * c.S, h: 150 * c.S }); window.__phys().set({ carY: 150 * c.S, vy: 0, grounded: true, jumps: 0, lastGroundH: 150 * c.S }); });
  await until(p, () => window.__bg().paint.t < -0.5); const up = await bg(p);
  ck("на платформе цвет не меняется", up.paint.skin === "yellow" && up.gh > 100, `земля ${up.gh}`);
  await until(p, () => !window.__bg().paint.skin); const down = await bg(p);
  ck("на первом касании дороги — родной цвет", down.gh === 0 && down.grounded && down.paint.look === "race", down.paint.look);
  await p.context().close();
}
/* 4. Вмятины под краской: сошла краска — счёт ударов цел, но сами вмятины ждут следующего удара. */
{
  const p = await open("s=play&seed=4&car=race");
  await p.evaluate(() => { window.__phys().quiet(); });
  await paint(p);
  const pit = () => p.evaluate(() => { const c = window.__car(); window.__put({ t: "pit", x: c.x + 120 * c.S, w: 150 * c.S }); });
  await pit(); await until(p, () => window.__bg().paint.dmg === 1); await until(p, () => !window.__bg().paint.skin);
  const n = await bg(p); await pit(); await until(p, (d) => window.__bg().paint.dmg > d, n.paint.dmg); const h = await bg(p);
  ck("возврат цвета не показывает вмятины скачком", n.paint.dmg >= 1 && n.paint.look === "race", `ударов ${n.paint.dmg}, вид ${n.paint.look}`);
  ck("следующий удар показывает их снова", h.paint.look === "race_d" + Math.min(3, h.paint.dmg), h.paint.look);
  await p.context().close();
}
/* 5. Вышли крашеными — везде родной цвет и нулевые таймеры. */
{
  const clean = (b) => b.paint.skin === null && b.paint.t === 0 && b.paint.wait > 59;
  let p = await open("s=play&seed=4&car=fire");
  await paint(p); await p.evaluate(() => window.__act("home")); let b = await bg(p);
  ck("гараж: родной цвет", b.state === "garage" && clean(b));
  await p.context().close();
  p = await open("s=play&seed=4&car=fire");
  await paint(p); await p.evaluate(() => window.__act("again")); b = await bg(p);
  ck("«Ещё раз!»: родной цвет", b.state === "play" && clean(b));
  await p.context().close();
  for (const [s, n] of [["lane", "«руль»"], ["play", "новая поездка"]]) {       // ?skin= красит до старта режима
    p = await open(`s=${s}&seed=4&car=fire&skin=yellow`); b = await bg(p);
    ck(n + ": родной цвет", b.state === s && clean(b), String(b.paint.skin)); await p.context().close();
  }
}
await browser.close();
console.log(fail ? `\nПРОВАЛОВ: ${fail}` : "\nВСЁ ОК");
process.exit(fail ? 1 : 0);
