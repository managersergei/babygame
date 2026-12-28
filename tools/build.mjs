/* Сборка игры: src/index.template.html + src/js/*.js (в порядке из src/build.json) → index.html.
   Раздел lazy — файлы, которые игра догружает сама: модуль → отдельный файл в корне (lane3d.js — 3D-код «руля»).
   Всё собранное КОММИТИТСЯ: GitHub Pages раздаёт репозиторий как есть, и порядок
   публикации от этого не меняется.
   --check — ничего не пишет, только сверяет, что собранные файлы совпадают со сборкой (для CI). */
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const ROOT = new URL("..", import.meta.url).pathname;
const cfg = JSON.parse(readFileSync(ROOT + "src/build.json", "utf8"));
const MARK = "<!--BUILD:JS-->";

const tpl = readFileSync(ROOT + cfg.template, "utf8");
if (!tpl.includes(MARK)) { console.error("в шаблоне нет метки " + MARK); process.exit(1); }

const src = cfg.js
  .map((f) => readFileSync(ROOT + "src/js/" + f, "utf8").replace(/\n$/, ""))
  .join("\n");

/* Комментарии в собранный файл не идут: их 190 КБ из 750, а играющему они не нужны (решение 28.12.2026, потолок index_kb).
   Число строк сохраняется — блок заменяется своими же переводами строк, — поэтому номер строки в ошибке с телефона
   по-прежнему указывает на то же место. Комментарии с текстом лицензии остаются: этого требует MIT.
   Режем по разбору acorn, а не регулярками: в коде есть строки и регулярные выражения с // и /*. */
async function strip(code) {
  let acorn;
  try { acorn = await import("acorn"); }
  catch (e) { console.error("нет пакета acorn — запусти npm install (сборка без него дала бы другой index.html)"); process.exit(1); }
  const opt = { ecmaVersion: "latest", allowReturnOutsideFunction: true };
  const cuts = [];
  acorn.parse(code, { ...opt, onComment: (block, text, start, end) => { if (!/MIT License|Copyright/.test(text)) cuts.push([start, end]); } });
  let out = "", at = 0;
  for (const [a, b] of cuts) { out += code.slice(at, a) + code.slice(a, b).replace(/[^\n]/g, ""); at = b; }
  out = (out + code.slice(at)).replace(/[ \t]+$/gm, "");
  /* Отступы в начале строк тоже не идут в собранный файл (ещё ~5 КБ сжатого). Строку не трогаем, если её начало
     попадает внутрь многострочной строки-шаблона: там пробелы — часть текста. Проверка — тот же поток лексем до и после. */
  const toks = (code) => { const r = []; for (const t of acorn.tokenizer(code, opt)) r.push([t.type.label, t.value === undefined ? "" : String(t.value), t.start, t.end]); return r; };
  const before = toks(out);
  const inside = before.filter((t) => t[0] === "template" || t[0] === "string" || t[0] === "regexp").map((t) => [t[2], t[3]]);
  let res = "", pos = 0, ii = 0;
  for (const line of out.split("\n")) {
    while (ii < inside.length && inside[ii][1] <= pos) ii++;
    const locked = ii < inside.length && inside[ii][0] < pos && pos < inside[ii][1];
    res += (locked ? line : line.replace(/^[ \t]+/, "")) + "\n";
    pos += line.length + 1;
  }
  res = res.slice(0, -1);
  const after = toks(res);
  if (after.length !== before.length || after.some((t, i) => t[0] !== before[i][0] || t[1] !== before[i][1])) {
    console.error("снятие отступов изменило код — сборка остановлена"); process.exit(1);
  }
  out = res;
  acorn.parse(out, opt);                                   // результат обязан разбираться
  if (out.split("\n").length !== code.split("\n").length) { console.error("вырезка комментариев сдвинула строки"); process.exit(1); }
  return out;
}
const body = cfg.stripComments ? await strip(src) : src;
const lazy = Object.entries(cfg.lazy || {}).map(([out, f]) => [out, f, readFileSync(ROOT + "src/js/" + f, "utf8").replace(/\n$/, "")]);

/* Версия сборки — хеш исходников (шаблон + модули), а не время и не SHA коммита: так одна и та же
   src/ всегда даёт байт-в-байт тот же index.html, и --check в CI сходится. SHA коммита в файл,
   который сам в этот коммит входит, не вписать. Админка показывает BUILD_ID в шапке. */
const BUILD_ID = "src-" + createHash("sha256").update(tpl).update("\0").update(src + lazy.map((l) => "\0" + l[2]).join("")).digest("hex").slice(0, 10);
const out = tpl.replace(MARK, () => `var BUILD_ID = '${BUILD_ID}';\n` + body);
const outs = [[cfg.out, out]];
/* Отдельный файл: в первой строке версия сборки (33a-lane3d-load.js сверяет её со своей), строки — как в исходном
   модуле, sourceURL — чтобы ошибка с телефона указывала «lane3d.js:строка». */
for (const [name, , code] of lazy)
  outs.push([name, `/*${BUILD_ID}*/` + (cfg.stripComments ? await strip(code) : code) + `\n//# sourceURL=${name}\n`]);

if (process.argv.includes("--check")) {
  let bad = 0;
  for (const [name, text] of outs) {
    let cur = null; try { cur = readFileSync(ROOT + name, "utf8"); } catch {}
    if (cur === text) console.log(name + " совпадает со сборкой");
    else { bad++; console.error(name + " РАСХОДИТСЯ со сборкой из src/ — запусти npm run build и закоммить результат"); }
  }
  process.exit(bad ? 1 : 0);
}

for (const [name, text] of outs) writeFileSync(ROOT + name, text);
console.log(`собрано: ${cfg.js.length} модулей → ${outs.map(([n, t]) => `${n} (${(t.length / 1024).toFixed(0)} КБ)`).join(", ")}, ${BUILD_ID}`);
