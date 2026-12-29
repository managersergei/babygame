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
  /* Пробелы, без которых код читается так же, тоже не идут (сжатый index.html — минус 8 КБ). Переводы строк остаются все:
     от них зависят номера строк и автоточки с запятой. Внутрь строк, шаблонов и регулярок не заходим — идём по лексемам,
     а промежуток с лицензией не трогаем. 0.5 пишется как .5. Проверка — дерево разбора до и после обязано совпасть. */
  const word = /[\w$\u0080-\uffff]/;
  let res = "", pos = 0, prev = null;
  for (const t of acorn.tokenizer(out, opt)) {
    let gap = out.slice(pos, t.start);
    const tplEdge = prev && [prev, t].some((x) => x.type.label === "template" || x.type.label === "`");
    if (!tplEdge && !/\S/.test(gap)) {
      const nl = gap.replace(/[^\n]/g, ""), a = res.slice(-1), b = out[t.start] || "";
      const need = word.test(a) && word.test(b) || a === b && /[-+\/]/.test(a) || /\d/.test(a) && (b === "." || out.startsWith("0.", t.start)) ||
        a === "/" && (b === "*" || word.test(b)) || a === "<" && (b === "!" || b === "/") || a === "-" && b === ">";
      gap = nl || (gap && need ? " " : "");
    }
    let text = out.slice(t.start, t.end);
    if (t.type.label === "num" && /^0\.\d/.test(text)) text = text.slice(1);      // 0.5 → .5
    res += gap + text; pos = t.end; prev = t;
  }
  res += out.slice(pos);
  const tree = (c) => JSON.stringify(acorn.parse(c, opt), (k, v) => k === "start" || k === "end" || k === "raw" ? undefined : typeof v === "bigint" ? v + "n" : v instanceof RegExp ? String(v) : v);
  if (tree(res) !== tree(out)) { console.error("снятие пробелов изменило код — сборка остановлена"); process.exit(1); }
  out = res;
  acorn.parse(out, opt);                                   // результат обязан разбираться
  if (out.split("\n").length !== code.split("\n").length) { console.error("вырезка комментариев сдвинула строки"); process.exit(1); }
  return out;
}
/* Шаблон: комментарии, отступы и пробелы вокруг знаков в стилях (содержимое кавычек не трогаем); в вёрстке — только
   комментарии и отступы: между тегами остаётся перевод строки, поэтому раскладка та же. */
function squeezeTpl(t) {
  const css = (c) => c.split(/("[^"]*")/).map((s, i) => i % 2 ? s :
    s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ").replace(/ ?([{};,]) ?/g, "$1").replace(/;}/g, "}")).join("");
  return t.split(/(<style>[\s\S]*?<\/style>)/).map((s, i) => i % 2 ? "<style>" + css(s.slice(7, -8)) + "</style>" :
    s.replace(/<!--(?!BUILD)[\s\S]*?-->/g, "").replace(/\n\s+/g, "\n")).join("");
}
const page = cfg.stripComments ? squeezeTpl(tpl) : tpl;
const body = cfg.stripComments ? await strip(src) : src;
const lazy = Object.entries(cfg.lazy || {}).map(([out, f]) => [out, f, readFileSync(ROOT + "src/js/" + f, "utf8").replace(/\n$/, "")]);

/* Версия сборки — хеш исходников (шаблон + модули), а не время и не SHA коммита: так одна и та же
   src/ всегда даёт байт-в-байт тот же index.html, и --check в CI сходится. SHA коммита в файл,
   который сам в этот коммит входит, не вписать. Админка показывает BUILD_ID в шапке. */
const BUILD_ID = "src-" + createHash("sha256").update(tpl).update("\0").update(src + lazy.map((l) => "\0" + l[2]).join("")).digest("hex").slice(0, 10);
const out = page.replace(MARK, () => `var BUILD_ID = '${BUILD_ID}';\n` + body);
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
