/* ═══════════════ 6. ЧАСТИЦЫ И НАДПИСИ ═══════════════ */
var partHead = 0;                    // куда писать следующую частицу, когда пул заполнен
function P(o) {
  o.life = o.life || 0.7; o.max = o.life; o.rot = o.rot || 0; o.vr = o.vr || 0;
  o.ay = o.ay == null ? 900 * S : o.ay;
  /* Раньше на переполнении звался shift() — сдвиг 420-элементного массива на КАЖДУЮ
     новую частицу. Переписываем самую старую по кругу: та же ёмкость, без сдвигов. */
  if (parts.length >= 420) { parts[partHead] = o; partHead = (partHead + 1) % 420; return; }
  parts.push(o);
}
/* Надпись у машинки в поездке (car: 1) живёт НАД крышей и едет вместе с ней: y у неё — высота над крышей. Раньше две-три сразу
   ложились герою на глаза. Новая занимает нижнее свободное место над крышей, а серия «+1» — одна надпись, которая считает и растёт. */
function popText(txt, x, y, col) {
  var n = +(/^\+(\d+)$/.exec(txt) || [0, 0])[1], i, q, at = state === 'play' && Math.abs(x - carX) < vehW(car.id, car.h * S) * 1.2, up = 0;
  if (n) for (i = 0; i < texts.length; i++) {
    q = texts[i];
    if (!q.sum || !q.car !== !at || q.life < 0.2) continue;
    q.sum += n; q.t = '+' + q.sum; q.k = Math.min(1.4, q.k + 0.08); q.life = q.max; q.c = col;
    if (!at) { q.x = x; q.y = y; }
    return;
  }
  while (at && texts.some(function (t) { return t.car && Math.abs(t.y - up) < 30 * S; })) up += 56 * S;
  texts.push({ t: txt, x: x, y: at ? up : y, c: col || '#fff', life: 1.1, max: 1.1, sum: n, k: 1, car: at });
}
/* Выше TEXT_TOP подпись не поднимается: там полоска звёзд (до 170·S, 18-hud). */
var TEXT_TOP = 205;
function textY(t) { return t.car ? Math.min(carY + car.h * S * 1.2 + 34 * S, GY - TEXT_TOP * S) + t.y : t.y; }
function textK(t) { return (t.k || 1) * (1 + 0.3 * clamp((t.life - t.max + 0.15) / 0.15, 0, 1)); }   // появилась или прибавила — короткий «поп»
/* Ряд наград до похвалы. Считать его в одном месте обязательно: проверка вехи
   стояла у двух предметов из восьми, и перепрыгнутый поезд «не считался». */
function bumpRow() { row++; if (!story && row >= TUNE.praiseEvery) { row = 0; milestone(); } }

/* Слово → иконка. Экраны итогов и панель родителя показывают слово картинкой:
   читать ребёнок не умеет, а картинку узнаёт. */
var WORD_ICON = (function () { var m = {}; for (var k in LESSONS) if (LESSONS[k].word) m[LESSONS[k].word] = LESSONS[k].icon || ''; return m; })();
function burst(x, y, n, col, spdv, kind, life) {       // life — [от, до] секунд, по умолчанию 0,5–1,1
  for (var i = 0; i < n; i++) {
    var a = rnd(0, TAU), v = rnd(0.35, 1) * spdv;
    P({ x:x, y:y, vx:Math.cos(a)*v, vy:Math.abs(Math.sin(a))*v + spdv*0.35,
        r: rnd(4,11)*S, c: Array.isArray(col)?pick(col):col, kind: kind||'dot',
        life: life ? rnd(life[0], life[1]) : rnd(0.5,1.1), vr: rnd(-9,9) });
  }
}

