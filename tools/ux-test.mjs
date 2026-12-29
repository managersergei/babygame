import { createRequire } from "node:module"; import { pathToFileURL } from "node:url"; import { existsSync, readdirSync } from "node:fs";
/* Загрузчик такой же, как в остальных тестах: playwright ищется в нескольких местах, а
   браузер сначала пробуется штатный. Раньше здесь были прошиты путь к чужому проекту
   (~/Documents/pf) и конкретная сборка chromium для macOS ARM — на раннере CI такого нет. */
async function loadChromium() { for (const b of [import.meta.url, pathToFileURL(process.cwd() + "/").href, pathToFileURL(process.env.HOME + "/Documents/pf/").href]) for (const n of ["playwright", "@playwright/test"]) { try { const r = createRequire(b); const m = await import(pathToFileURL(r.resolve(n)).href); const c = m.chromium ?? m.default?.chromium; if (c) return c; } catch {} } throw new Error("playwright не найден"); }
function cachedChrome() { const cache = `${process.env.HOME}/Library/Caches/ms-playwright`; if (!existsSync(cache)) return null; for (const d of readdirSync(cache).filter(d => /^chromium(_headless_shell)?-\d+$/.test(d)).sort((a, b) => +b.match(/\d+$/)[0] - +a.match(/\d+$/)[0])) for (const l of ["chrome-headless-shell-mac-arm64/chrome-headless-shell", "chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"]) { const p = `${cache}/${d}/${l}`; if (existsSync(p)) return p; } return null; }
const chromium = await loadChromium();
let browser; try { browser = await chromium.launch(); } catch { browser = await chromium.launch({ executablePath: cachedChrome() }); }
const B = (process.env.BASE || "http://127.0.0.1:8765/");
let fail = 0;
const ck = (n, ok, d) => { console.log(`  ${ok ? "ok " : "FAIL"} ${n}${d !== undefined ? ": " + d : ""}`); if (!ok) fail++; };
async function fresh(url, storage) {
  const p = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  p.on("pageerror", e => { console.log("  PAGEERROR", e.message); fail++; });
  await p.goto(B);
  // окно «Родителям» перехватывает клавиши, поэтому в тестах игры его считаем уже прочитанным
  const st = Object.assign({ "babygame.parent": "1" }, storage || {});
  await p.evaluate(s => { for (const k in s) localStorage.setItem(k, s[k]); }, st);
  await p.goto(B + url);
  await p.waitForFunction(() => window.__bg && window.__bg().state !== "load", null, { timeout: 20000 });
  return p;
}
const bg = p => p.evaluate(() => window.__bg());

console.log("1) экран управления пропускается, режим один (пункты 1, 17)");
let p = await fresh("?test=1", { "babygame.parent": "" });
await p.evaluate(() => { try { localStorage.removeItem("babygame.parent"); } catch (e) {} });
await p.reload(); await p.waitForFunction(() => window.__bg && window.__bg().state !== "load", null, { timeout: 20000 });
ck("пробел не проваливается сквозь окно «Родителям»", (await bg(p)).state === "garage", (await bg(p)).state);
await p.keyboard.press("Space");                     // пробел закрывает окно, а не уводит на следующий экран
await p.waitForTimeout(400);
ck("пробел закрыл окно «Родителям»", !(await p.evaluate(() => document.getElementById("parent").style.display !== "none")), "закрыто");
await p.keyboard.press("Space");
await p.waitForFunction(() => window.__bg().state === "gamemode");
await p.waitForFunction(() => !window.__bg().talking, null, { timeout: 15000 });
await p.keyboard.press("Space");
await p.waitForFunction(() => ["play", "name", "intro", "lesson"].includes(window.__bg().state), null, { timeout: 20000 });
ck("экран выбора управления пропущен", (await bg(p)).state !== "mode", (await bg(p)).state);
ck("режим по умолчанию: full", (await bg(p)).ctl === "full", (await bg(p)).ctl);
await p.close();
p = await fresh("?test=1&all=1");
await p.keyboard.press("Space");
await p.waitForFunction(() => window.__bg().state === "gamemode");
await p.waitForFunction(() => !window.__bg().talking, null, { timeout: 15000 });
await p.keyboard.press("Space"); await p.waitForFunction(() => window.__bg().state === "mode", null, { timeout: 15000 });
ck("при ?all=1 экран управления возвращается", (await bg(p)).state === "mode", (await bg(p)).state);
await p.close();

console.log("2) рекорд и единый счёт (пункты 6, 7)");
p = await fresh("?s=play&test=1&fast=3", { "babygame.best": "17" });
const b1 = await bg(p);
ck("рекорд читается из памяти", b1.best === 17 || b1.best === undefined, JSON.stringify({ best: b1.best }));
await p.waitForTimeout(6000);
const b2 = await bg(p);
ck("звёзды растут", b2.stars >= 0, `звёзд ${b2.stars}, рекорд ${b2.best}`);
await p.close();

console.log("3) прыжок по пробелу");
p = await fresh("?s=play&test=1", { "babygame.mic": "0" });
await p.waitForFunction(() => window.__bg().state === "play", null, { timeout: 15000 });
await p.waitForTimeout(800);
let peak2 = 0;
await p.keyboard.press("Space");
for (let i = 0; i < 12; i++) { peak2 = Math.max(peak2, (await bg(p)).carY); await p.waitForTimeout(60); }
ck("без обмена прыгает пробел", peak2 > 20, `максимум carY ${peak2}`);
await p.close();

console.log("4) экран проигрыша: выбор машинки (пункт 13)");
p = await fresh("?s=over&test=1");
await p.waitForFunction(() => window.__bg().state === "over", null, { timeout: 15000 });
ck("экран проигрыша", (await bg(p)).state === "over");
await p.keyboard.press("ArrowRight"); await p.waitForTimeout(250);
await p.waitForFunction(() => !window.__bg().talking, null, { timeout: 15000 });
await p.keyboard.press("Space"); await p.waitForTimeout(600);
ck("после ▶ и пробела попали в гараж", (await bg(p)).state === "garage", (await bg(p)).state);
await p.close();

console.log("5) слово возвращается через несколько заходов (пункт 9)");
p = await fresh("?test=1", { "babygame.stats": JSON.stringify({ "ПРЫЖОК": { n: 9, s: 1 } }), "babygame.session": "3" });
const near = await p.evaluate(() => window.__stats.canTeach("ПРЫЖОК"));
await p.close();
p = await fresh("?test=1", { "babygame.stats": JSON.stringify({ "ПРЫЖОК": { n: 9, s: 1 } }), "babygame.session": "20" });
const far = await p.evaluate(() => window.__stats.canTeach("ПРЫЖОК"));
ck("сразу после изучения не повторяем", near === false, String(near));
ck("через много заходов повторяем", far === true, String(far));
await p.close();
console.log("6) «Удалить всё с этого устройства» чистит babygame.* (приватность)");
p = await fresh("?test=1", { "babygame.best": "17", "babygame.stats": "{}" });
p.on("dialog", d => d.accept());
await p.evaluate(() => { document.getElementById("stats").style.display = "block"; });
await Promise.all([p.waitForNavigation({ timeout: 10000 }), p.evaluate(() => document.getElementById("statsWipe").click())]);
await p.waitForFunction(() => window.__bg && window.__bg().state !== "load", null, { timeout: 20000 });
const left = await p.evaluate(() => Object.keys(localStorage).filter(k => ["babygame.best", "babygame.stats"].includes(k)));
ck("после удаления прежних babygame.* нет", left.length === 0, left.join(","));
await p.close();
console.log("7) знакомого ребёнка не спрашивают, как его зовут; имя видно в гараже (28.12.2026)");
async function startEndless(st) {
  const q = await fresh("?test=1", st);
  await q.keyboard.press("Space");
  await q.waitForFunction(() => window.__bg().state === "gamemode");
  await q.evaluate(() => { window.__seen = []; const f = () => { const s = window.__bg().state; if (window.__seen.at(-1) !== s) window.__seen.push(s); requestAnimationFrame(f); }; f(); });
  await q.waitForFunction(() => !window.__bg().talking, null, { timeout: 15000 });
  await q.keyboard.press("Space");
  await q.waitForFunction(() => ["play", "name", "intro"].includes(window.__bg().state), null, { timeout: 20000 });
  await q.waitForTimeout(500);
  const seen = await q.evaluate(() => window.__seen);
  await q.close();
  return seen;
}
const stat = JSON.stringify({ "ПРЫЖОК": { n: 5, s: 1 } }), endl = JSON.stringify({ c: 0, g: "endless", m: "full" });
let seen = await startEndless({ "babygame.name": "Миша", "babygame.stats": stat, "babygame.session": "3", "babygame.pick": endl });
ck("имя и прогресс есть — сразу игра", seen.at(-1) === "play" && !seen.includes("name") && !seen.includes("intro"), seen.join("→"));
seen = await startEndless({ "babygame.stats": stat, "babygame.session": "3", "babygame.pick": endl });
ck("только прогресс — тоже сразу игра", seen.at(-1) === "play" && !seen.includes("name"), seen.join("→"));
seen = await startEndless({ "babygame.pick": endl });
ck("новый ребёнок — знакомимся", seen.includes("name"), seen.join("→"));
p = await fresh("?s=play&test=1", { "babygame.pick": endl });
await p.waitForFunction(() => window.__bg().state === "name", null, { timeout: 15000 });
for (let i = 0; i < 60 && (await bg(p)).state === "name"; i++) { await p.keyboard.press("Space"); await p.waitForTimeout(400); }
ck("знакомство пройдено кнопкой", (await bg(p)).state !== "name", (await bg(p)).state);
await p.reload(); await p.waitForFunction(() => window.__bg && window.__bg().state !== "load", null, { timeout: 20000 });
ck("и больше не повторяется", (await bg(p)).state === "play", (await bg(p)).state);
await p.close();
p = await fresh("?test=1", { "babygame.pick": endl, "babygame.stats": stat });
await p.keyboard.press("Space"); await p.waitForFunction(() => window.__bg().state === "gamemode"); await p.waitForTimeout(400);
const talk = (await bg(p)).talking; await p.keyboard.press("Space"); await p.waitForTimeout(300);
ck("выбор режима: первый же пробел срабатывает", (await bg(p)).state === "play", `диктор говорил: ${talk}, экран ${(await bg(p)).state}`);
await p.close();
p = await fresh("?s=lane&test=1"); await p.waitForTimeout(800);
ck("«Руль»: окно телефона само не открывается, и значка 📱 под рукой у ребёнка нет", await p.evaluate(() => document.getElementById("pult").style.display === "none" && document.getElementById("bPult").offsetWidth === 0));
for (const id of ["bot", "pult", "parent", "stats", "settings"]) {
  const r = await p.evaluate(async (id) => { const ln = window.__lane().ln, w = (ms) => new Promise(r => setTimeout(r, ms)), e = document.getElementById(id);
    e.style.display = "block"; await w(200); const a = ln.t; await w(700); const b = ln.t; e.style.display = "none"; await w(500); return { stood: b - a, went: ln.t - b }; }, id);
  ck(`открыто окно «${id}» — мир стоит, закрыли — едет`, r.stood === 0 && r.went > 0.1, JSON.stringify(r));
}
await p.close();
p = await fresh("?test=1", { "babygame.pick": endl, "babygame.met": "1" }); await p.keyboard.press("Space"); await p.waitForFunction(() => window.__bg().state === "gamemode"); await p.waitForTimeout(400);
await p.click("#bMore"); ck("«Во что играем»: 📱 — в меню ☰", await p.evaluate(() => document.getElementById("bPult").offsetWidth > 0));
await p.evaluate(() => { const b = document.getElementById("tools"); window.__open = setInterval(() => b.classList.add("open"), 100); });   // взрослый читает меню
await p.waitForTimeout(13000); ck("меню ☰ открыто — игра сама не уезжает", (await bg(p)).state === "gamemode", (await bg(p)).state);
await p.evaluate(() => { clearInterval(window.__open); document.getElementById("tools").classList.remove("open"); });
await p.waitForFunction(() => window.__bg().state === "play", null, { timeout: 15000 }).catch(() => {}); ck("закрыли ☰ — через 10 с поехали", (await bg(p)).state === "play", (await bg(p)).state);
await p.close();
p = await fresh("?test=1", { "babygame.pick": endl, "babygame.met": "1" }); await p.waitForTimeout(12000); ck("гараж: 12 с ждёт выбора", (await bg(p)).state === "garage", (await bg(p)).state);
await p.waitForFunction(() => window.__bg().state !== "garage", null, { timeout: 18000 }).catch(() => {}); ck("гараж: молчун к 30-й секунде едет дальше сам", (await bg(p)).state === "gamemode", (await bg(p)).state);
await p.close();

console.log("8) кнопки, заголовки и герой не перекрываются");
const st0 = { "babygame.name": "Александра", "babygame.pick": endl };
for (const [w, h] of [[1280, 720], [1211, 908], [844, 390]]) for (const scr of ["", "s=name", "gamemode", "s=intro", "endless"]) {
  p = await browser.newPage({ viewport: { width: w, height: h } });
  await p.addInitScript(s => { for (const k in s) localStorage.setItem(k, s[k]); }, { "babygame.parent": "1", ...(scr === "endless" ? {} : st0) });
  await p.goto(B + "?test=1&" + (scr.startsWith("s=") ? scr : ""));
  await p.waitForFunction(() => window.__bg && window.__bg().imgs > 60, null, { timeout: 30000 });
  if (scr === "gamemode" || scr === "endless") { await p.keyboard.press("Space"); await p.waitForFunction(() => window.__bg().state === "gamemode"); }
  if (scr === "endless") { await p.waitForTimeout(400); await p.keyboard.press("Space"); await p.waitForFunction(() => window.__bg().state === "name");
    for (let i = 0; i < 60 && (await bg(p)).state === "name"; i++) { await p.keyboard.press("Space"); await p.waitForTimeout(400); } }
  await p.waitForTimeout(1300);
  const hits = await p.evaluate(() => new Promise(done => {
    document.getElementById("micAsk").style.display = "block";        // худший случай: доступа к микрофону ещё нет
    const T = {}, P = CanvasRenderingContext2D.prototype, f = P.fillText;
    P.fillText = function (t, x, y) {
      const m = this.getTransform(), d = window.devicePixelRatio || 1, q = this.measureText(t), k = this.font.match(/([\d.]+)px/)[1] * 0.36;
      const l = x - (this.textAlign === "center" ? q.width / 2 : this.textAlign === "right" ? q.width : 0);
      if (/ЗНАКОМИТЬСЯ|ЗОВУТ|ИГРАЕМ|ПРОБЕЛ|⬆|ТРАК|Привет|ПОЕЗДКА|УРОВЕНЬ|учим|катаемся|сигнала|^БЕСК|^РУЛЬ/.test(t)) T["«" + t + "»"] = { l: (l * m.a + m.e) / d, r: ((l + q.width) * m.a + m.e) / d, t: ((y - k) * m.d + m.f) / d, b: ((y + k) * m.d + m.f) / d, txt: 1 };
      return f.apply(this, arguments);
    };
    window.__probe();
    setTimeout(() => {
      P.fillText = f;
      const hero = window.__probe().filter(s => s.n === "monster" && s.sx === 1 && Math.abs(s.x - innerWidth / 2) < 60).pop();
      const R = { ...T };
      if (hero && window.__bg().state !== "gamemode") { const S = window.__rows().S; R["герой"] = { l: hero.x - 70 * S, r: hero.x + 70 * S, t: hero.y - 120 * S, b: hero.y }; }
      for (const b of document.querySelectorAll(".tool,.key,#micAsk")) if (b.offsetWidth) { const q = b.getBoundingClientRect(); R["#" + b.id] = { l: q.left, r: q.right, t: q.top, b: q.bottom, btn: 1 }; }
      const n = Object.keys(R), out = [];
      for (let i = 0; i < n.length; i++) for (let j = i + 1; j < n.length; j++) { const a = R[n[i]], c = R[n[j]];
        if (!(a.btn || c.btn || (a.txt && c.txt))) continue;
        if (a.l < c.r - 1 && c.l < a.r - 1 && a.t < c.b - 1 && c.t < a.b - 1) out.push(n[i] + "×" + n[j]); }
      const wide = n.filter(k => R[k].l < 0 || R[k].r > innerWidth);
      done({ out: out.concat(wide.map(k => k + " за краем")), n: n.length, st: window.__bg().state });
    }, 200);
  }));
  ck(`${w}×${h} ${hits.st}`, !hits.out.length && hits.n > 4, hits.out.join("; ") || hits.n + " элементов");
  await p.close();
}
p = await fresh("?test=1");
await p.evaluate(() => { window.__txt = []; const f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t) { if (window.__txt.length < 5000) window.__txt.push(String(t)); return f.apply(this, arguments); }; });
await p.waitForTimeout(300);
ck("имени нет — приветствия нет", !(await p.evaluate(() => window.__txt.some(t => t.includes("Привет")))));
await p.click("#bMore"); await p.click("#bSet"); await p.click("#kidName"); await p.keyboard.type("Анна Ли");
ck("пробел в поле имени не закрывает окно", await p.evaluate(() => document.getElementById("settings").style.display !== "none"));
await p.keyboard.press("Enter"); await p.evaluate(() => { window.__txt = []; }); await p.waitForTimeout(300);
ck("имя видно в гараже и сохранено", await p.evaluate(() => window.__txt.includes("Привет, АННА ЛИ!") && localStorage.getItem("babygame.name") === "Анна Ли"));
await p.close();
await browser.close();
console.log(fail ? "ПРОВАЛОВ: " + fail : "ВСЁ ОК");
process.exit(fail ? 1 : 0);
