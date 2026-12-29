// Бюджеты веса и скорости: меряет игру и сверяет с потолками из таблицы docs/БЮДЖЕТЫ.md.
//   node tools/perf-budget.mjs            таблица «замер / потолок» и BUDGET_EXIT=0|1 (1 — что-то превышено)
//   … --static                            только размеры файлов, без браузера (секунда)
//   … --write                             записать замеры в столбец «Замер» (новая базовая линия)
//   … --unused                            кандидаты в неиспользуемые картинки (только список: удаляет владелец)
// Скорость снимает tools/shots.mjs --perf: дешёвый телефон — процессор ×4, сеть 12 Мбит/с.
import { spawnSync } from "node:child_process"; import { gzipSync } from "node:zlib";
import { readFileSync, readdirSync, writeFileSync, statSync, existsSync, mkdtempSync } from "node:fs";
import { join, dirname, relative } from "node:path"; import { fileURLToPath } from "node:url"; import { tmpdir } from "node:os";
const ROOT = dirname(dirname(fileURLToPath(import.meta.url))), DOC = join(ROOT, "docs/БЮДЖЕТЫ.md");
const has = (n) => process.argv.includes("--" + n), kb = (b) => Math.round(b / 1024);
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
const size = (f) => statSync(f).size;
// GitHub Pages отдаёт текст сжатым — считаем как в сети; картинки и звук уже сжаты
const wire = (f) => /\.(html|js|json|css|svg)$/.test(f) ? gzipSync(readFileSync(f)).length : size(f);
const files = walk(join(ROOT, "assets")), game = files.filter(f => /\.(webp|mp3|m4a|glb|js)$/.test(f));   // png и wav — исходники, игра их не грузит
const M = {};

const core = [...readFileSync(join(ROOT, "sw.js"), "utf8").match(/var CORE = \[(.*?)\]/s)[1].matchAll(/'([^']+)'/g)].map(m => join(ROOT, m[1] === "./" ? "index.html" : m[1]));
const uniq = (a) => [...new Set(a)];
M.index_kb = kb(wire(join(ROOT, "index.html")));
M.lane3d_kb = kb(wire(join(ROOT, "lane3d.js")));
M.admin_kb = kb(wire(join(ROOT, "admin.js")));
M.sw_core_kb = kb(uniq(core).reduce((n, f) => n + wire(f), 0));
M.offline_mb = +(uniq([...core, join(ROOT, "lane3d.js"), join(ROOT, "admin.js"), ...game]).reduce((n, f) => n + wire(f), 0) / 1048576).toFixed(1);
M.deploy_mb = +(spawnSync("git", ["-c", "core.quotepath=off", "ls-files", "-z"], { cwd: ROOT, encoding: "utf8", maxBuffer: 1e8 }).stdout.split("\0").filter(f => f && existsSync(join(ROOT, f))).reduce((n, f) => n + size(join(ROOT, f)), 0) / 1048576).toFixed(1);
M.three_kb = kb(walk(join(ROOT, "vendor")).filter(f => /\.js$/.test(f)).reduce((n, f) => n + wire(f), 0) + files.filter(f => /\.(glb|gltf)$/.test(f)).reduce((n, f) => n + size(f), 0));
M.sprite_max_kb = kb(Math.max(...game.filter(f => f.endsWith(".webp")).map(size)));
for (const f of game) { const d = relative(join(ROOT, "assets"), dirname(f)).split("/"); if (d[0]) { const k = "dir_" + d.join("_") + "_kb"; M[k] = (M[k] || 0) + size(f); } }
for (const k in M) if (k.startsWith("dir_")) M[k] = kb(M[k]);

if (has("unused")) {
  const src = walk(join(ROOT, "src")).filter(f => /\.(js|html)$/.test(f)).map(f => readFileSync(f, "utf8")).join("\n");
  const word = (n) => new RegExp(`(^|[^\\w])${n}([^\\w]|$)`, "m").test(src);
  const un = game.filter(f => f.endsWith(".webp")).map(f => [f, f.split("/").pop().slice(0, -5)]).filter(([, n]) => !word(n));
  un.forEach(([f]) => console.log("  " + relative(ROOT, f) + "  " + kb(size(f)) + " КБ"));
  console.log(`имён, которых нет в коде буквально: ${un.length}, ${kb(un.reduce((n, [f]) => n + size(f), 0))} КБ. Часть собирается по частям (<машинка>_d1, кадры _b/_c из ANIM) — перед тем как назвать лишним, проверить в src/js.`);
  process.exit(0);
}
if (!has("static")) {
  const out = mkdtempSync(join(tmpdir(), "budget-"));
  const r = spawnSync("node", [join(ROOT, "tools/shots.mjs"), "--perf", "--out", out], { cwd: ROOT, encoding: "utf8", timeout: 400000 });
  if (r.status !== 0) { console.log(r.stdout + r.stderr); console.log("BUDGET_EXIT=1 (замер в браузере не прошёл)"); process.exit(1); }
  for (const x of JSON.parse(readFileSync(join(out, "perf.json"), "utf8"))) {
    const k = { garage: "garage", "play-start": "play", "lane-straight": "lane" }[x.id] + "_" + x.mode;
    M[k + "_cpu_ms"] = x.frameMs.cpu; M[k + "_p90_ms"] = x.frameMs.p90;
    if (x.mode === "3d" && x.id !== "garage") M[k + "_calls"] = x.frameMs.calls;
    if (x.id === "garage") {
      const u = uniq(x.load.paths).map(p => join(ROOT, p === "/" ? "index.html" : decodeURIComponent(p))).filter(existsSync);
      M[`first_${x.mode}_kb`] = kb(u.reduce((n, f) => n + wire(f), 0)); M[`first_${x.mode}_files`] = u.length;
      M[`ready_${x.mode}_ms`] = x.load.readyMs;
    }
    M.tex_mb = Math.max(M.tex_mb || 0, x.texMb);
  }
}

/* Таблица бюджетов: | `ключ` | что | замер | потолок | цель | */
let doc = existsSync(DOC) ? readFileSync(DOC, "utf8") : "", over = 0; const seen = new Set();
doc = doc.split("\n").map(l => {
  const c = l.split("|"), k = (c[1] || "").match(/`([\w-]+)`/); if (!k || c.length < 7) return l;
  const key = k[1]; seen.add(key); if (!(key in M)) return l;
  const cap = parseFloat(c[4]), bad = !(M[key] <= cap); if (bad) over++;
  console.log(`${bad ? "ПРЕВЫШЕН" : "ок      "} ${key.padEnd(26)} ${String(M[key]).padStart(8)} / ${cap}   ${c[2].trim()}`);
  c[3] = ` ${M[key]} `; return c.join("|");
}).join("\n");
const extra = Object.keys(M).filter(k => !seen.has(k));
extra.forEach(k => console.log(`НЕТ ПОТОЛКА ${k} ${M[k]} — добавьте строку в docs/БЮДЖЕТЫ.md`));
if (has("write")) { writeFileSync(DOC, doc.replace(/Базовая линия: .*/, "Базовая линия: " + new Date().toLocaleDateString("ru-RU"))); console.log("замеры записаны в " + DOC); }
const bad = over || extra.length; console.log(`BUDGET_EXIT=${bad ? 1 : 0}`); process.exit(bad ? 1 : 0);
