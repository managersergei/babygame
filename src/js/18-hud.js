/* ═══════════════ 15. HUD ═══════════════ */
/* Свои значки вместо системных эмодзи: на каждом устройстве те были другими. Один набор на кнопки (SVG) и на холст (Path2D).
   Поле 24×24, контур толстый. Кусок: [путь, заливка, цвет контура, толщина]; '' — без заливки, 0 — цвет надписи. */
var ICO = (function () {
  var sp = ['M2.5 9v6H7l6.5 5V4L7 9z', '#ffb703'], red = '#e5372b',
      mic = [['M5 11a7 7 0 0 0 14 0M12 18v4M8 22h8', ''], ['M12 1.8A4.2 4.2 0 0 1 16.2 6v5a4.2 4.2 0 0 1-8.4 0V6A4.2 4.2 0 0 1 12 1.8z', '#ff6b5e'], ['M8 8h3M8 11.5h3', '', 0, 1.5]];
  return {
    '🏠': [['M4.5 10h15v11.5h-15z', '#fff3d6'], ['M9.6 21.5v-6.2h4.8v6.2z', '#2f7fd6'], ['M12 1.8 23 11.6l-2.4 2.6L12 6.6l-8.6 7.6L1 11.6z', '#ff5a4a']],
    '🔊': [sp, ['M16.5 9q2.2 3 0 6M19.3 5.8q4.6 6.2 0 12.4', '']],
    '🔇': [sp, ['M16.5 9l6 6m0-6l-6 6', '', red, 3]],
    '📱': [['M7.5 1.5h9l2 2v17l-2 2h-9l-2-2v-17z', '#2f7fd6'], ['M8.5 5h7v11h-7z', '#c9f0ff', 0, 1.5], ['M12 19.3h.01', '', '#fff', 2.4]],
    '💨': [['M12.5 1.5c1 4.5 7.5 7 7.5 13a8 8 0 0 1-16 0c0-3.5 2-5 2.5-8 1.5.8 2.5 2 2.8 3.5 1.7-2 3.2-4.5 3.2-8.5z', '#ff7a1f'], ['M12 12.5c.5 2.2 3.5 3 3.5 5.7a3.5 3.5 0 0 1-7 0c0-2.2 2.5-3 3.5-5.7z', '#ffe04d', '#ffe04d', 1]],
    '🎤': mic, '🚫': mic.concat([['M3 3l18 18', '', red, 3]]),
    '📊': [['M2.5 13h5v8.5h-5z', '#ff6b5e'], ['M9.5 8h5v13.5h-5z', '#ffd93d'], ['M16.5 2.5h5v19h-5z', '#5fc95a']],
    '⚙': [['M12 1.5v21M1.5 12h21M4.6 4.6l14.8 14.8M19.4 4.6L4.6 19.4', '', 0, 5], ['M12 5.2a6.8 6.8 0 1 0 .01 0zM12 9.3a2.7 2.7 0 1 1-.01 0z', '#9fb4cc']],
    '⛶': [['M3 8.5V3h5.5M15.5 3H21v5.5M21 15.5V21h-5.5M8.5 21H3v-5.5', '', 0, 3.2]],
    'ⓘ': [['M12 2a10 10 0 1 0 .01 0z', '#2f7fd6'], ['M12 11v6M12 7h.01', '', '#fff', 3]],
    '☰': [['M3.5 5.5h17M3.5 12h17M3.5 18.5h17', '', 0, 3.4]],
    '🔧': [['M15.5 2a6 6 0 0 0-6.3 8L2.3 17 7 21.7l7-6.9A6 6 0 0 0 22 8.5l-3.7 3.2-4-1-1-4z', '#7cc0ff']],
    '⛽': [['M8 7V2.5h6V7', '#ffd93d'], ['M4 7h12l4 4v10.5H4z', '#ff5a4a'], ['M12 10.5q3 3.5 3 5a3 3 0 0 1-6 0q0-1.5 3-5z', '#ffe04d', 0, 1.3]],
    '🚗': [['M1.5 17.5v-5L5 11l3-5.5h8l3.5 5.5 3 1.5v5z', '#ff5a4a'], ['M8 11l1.8-3h5l1.7 3z', '#c9f0ff', 0, 1.5], ['M7 15.2a2.6 2.6 0 1 0 .01 0zM17 15.2a2.6 2.6 0 1 0 .01 0z', '#c3ccd8']],
    '⭐': [['M12 1.8l3.2 6.5 7.2 1-5.2 5 1.2 7.2L12 18l-6.4 3.5 1.2-7.2-5.2-5 7.2-1z', '#ffd93d', 0]],
    '◀': [['M19.5 3v18L3.5 12z', 0]], '▶': [['M4.5 3v18l16-9z', 0]], '⬆': [['M12 2.5 22 12.5h-5.7v9H7.7v-9H2z', 0]]
  };
})(), ICO_RE = new RegExp('(' + Object.keys(ICO).join('|') + ')');
/* Кнопки: знак в тексте узла заменяется рисунком. Надпись меняют другие модули (textContent) — следим и подставляем снова до отрисовки. */
function icoDom(el) {
  [].slice.call(el.childNodes).forEach(function (n) {
    if (n.nodeType !== 3 || !ICO_RE.test(n.data)) return;
    var h = document.createElement('span');
    h.innerHTML = n.data.split(ICO_RE).map(function (t) {
      return !ICO[t] ? t : '<svg class="ic" viewBox="0 0 24 24">' + ICO[t].map(function (q) {
        return '<path d="' + q[0] + '" fill="' + (q[1] === 0 ? 'currentColor' : q[1] || 'none') + '" stroke="' + (q[1] === 0 ? 'none' : q[2] || '#2b2140') + '" stroke-width="' + (q[3] || 2) + '"/>';
      }).join('') + '</svg>';
    }).join('');
    while (h.firstChild) el.insertBefore(h.firstChild, n);
    el.removeChild(n);
  });
}
[].forEach.call(document.querySelectorAll('.tool,.key .big,#micAsk'), function (el) {
  icoDom(el); new MutationObserver(function () { icoDom(el); }).observe(el, { childList: true });
});
/* Тот же значок на холсте: середина в (x, y), поле — чуть больше кегля. Стрелки — цветом надписи с её обводкой. */
function drawIco(k, x, y, size, fill, stroke) {
  size *= 1.2; g.save(); g.translate(x - size / 2, y - size / 2); g.scale(size / 24, size / 24); g.lineCap = g.lineJoin = 'round';
  ICO[k].forEach(function (q) {
    var p = q.p || (q.p = new Path2D(q[0])), txt = q[1] === 0;
    g.lineWidth = txt ? 5.3 : q[3] || 2; g.strokeStyle = txt ? stroke || '#2b2140' : q[2] || '#2b2140'; g.fillStyle = txt ? fill : q[1];
    if (txt) { g.stroke(p); g.fill(p); } else { if (q[1]) g.fill(p); g.stroke(p); }
  });
  g.restore();
}
function icoText(txt, x, y, size, fill, stroke, align) {
  var a = txt.split(ICO_RE).filter(Boolean), w = a.map(function (t) { return ICO[t] ? size * 1.25 : g.measureText(t).width; }),
      all = w.reduce(function (s, v) { return s + v; }, 0);
  x -= align === 'left' ? 0 : align === 'right' ? all : all / 2;
  a.forEach(function (t, i) {
    if (ICO[t]) drawIco(t, x + w[i] / 2, y, size, fill, stroke); else outText(t, x, y, size, fill, stroke, 'left');
    x += w[i];
  });
}
function outText(txt, x, y, size, fill, stroke, align) {
  g.font = '900 ' + size + 'px "Arial Rounded MT Bold","Trebuchet MS",system-ui,sans-serif';
  g.textAlign = align || 'center'; g.textBaseline = 'middle';
  if (ICO_RE.test(txt)) return icoText(txt, x, y, size, fill, stroke, align);
  g.lineJoin = 'round'; g.miterLimit = 2;
  g.lineWidth = size * 0.22; g.strokeStyle = stroke || '#2b2140';
  g.strokeText(txt, x, y);
  g.fillStyle = fill; g.fillText(txt, x, y);
}

/* Касание нарисованного. Экран каждый кадр начинает список заново (tapReset) и заявляет то, что
   рисует (tapZone); обработчик на холсте — в 37-input. Метка screen не даёт нажать элемент
   экрана, который уже сменился. Зона не меньше 48×48 и целиком внутри кадра. */
var TAPS = { screen: '', list: [] };
function tapReset() { TAPS.screen = state; TAPS.list.length = 0; }
function tapZone(cx, cy, w, h, fn) {
  w = Math.max(w, 48); h = Math.max(h, 48);
  cx = clamp(cx, w / 2, W - w / 2); cy = clamp(cy, h / 2, H - h / 2);
  TAPS.list.push({ x: cx, y: cy, w: w, h: h, fn: fn });
}
function tapAt(x, y) {                             // зоны соседей могут перекрыться — берём ту, чей центр ближе
  if (TAPS.screen !== state) return null;
  var hit = null, bd = 1e9;
  TAPS.list.forEach(function (z) {
    if (Math.abs(x - z.x) > z.w / 2 || Math.abs(y - z.y) > z.h / 2) return;
    var d = Math.abs(x - z.x) / z.w + Math.abs(y - z.y) / z.h;
    if (d < bd) { bd = d; hit = z; }
  });
  return hit;
}
function tapArrows(ax, y, size) {                  // нарисованные ◀ ▶ — то же, что клавиши
  tapZone(ax, y, size, size * 1.3, function () { moveSel(-1); });
  tapZone(W - ax, y, size, size * 1.3, function () { moveSel(1); });
}

/* Стрелки листания. Открыто меню ☰ — прячем: на телефоне правая вылезала из-под его кнопок. */
function drawArrows(ax, y, size, zone) {
  if (document.getElementById('tools').classList.contains('open')) return;
  outText('◀', ax, y, size, '#fff', '#2b6cb0');
  outText('▶', W - ax, y, size, '#fff', '#2b6cb0');
  tapArrows(ax, y, zone);
}
/* Середина карточки итога: правее героя, чтобы он был виден целиком. */
function cardX(pw) { return Math.max(W / 2, Math.min(CARX + vehW(car.id, car.h * S) * 0.66 + 50 * S + pw / 2, W * 0.98 - pw / 2)); }

/* Кегль, при котором надпись влезает в maxW (не крупнее size). Шрифт в g остаётся выставлен на size. */
function fitSize(txt, size, maxW) {
  g.font = '900 ' + size + 'px "Arial Rounded MT Bold","Trebuchet MS",system-ui,sans-serif';
  var w = g.measureText(txt).width;
  return w > maxW ? size * maxW / w : size;
}

function textW(txt, size) { fitSize(txt, size, 1e9); return g.measureText(txt).width; }

/* Гаснущая надпись: обводка и заливка рисуются непрозрачно в отдельный слой, а прозрачность
   ложится на слой целиком. Иначе при globalAlpha < 1 тёмная обводка просвечивает сквозь
   белую заливку и надпись сереет. */
var fadeLay = null;
function fadeText(txt, x, y, size, fill, stroke, a) {
  if (a >= 1) { outText(txt, x, y, size, fill, stroke); return; }
  if (a <= 0) return;
  if (!fadeLay) fadeLay = document.createElement('canvas');
  var k = g.getTransform().a || 1, g0 = g, lc = fadeLay.getContext('2d');
  g.font = '900 ' + size + 'px "Arial Rounded MT Bold","Trebuchet MS",system-ui,sans-serif';
  var w = g.measureText(txt).width + size * 0.6, h = size * 1.7;
  var pw = Math.ceil(w * k), ph = Math.ceil(h * k);
  if (fadeLay.width < pw || fadeLay.height < ph) { fadeLay.width = Math.max(fadeLay.width, pw); fadeLay.height = Math.max(fadeLay.height, ph); }
  lc.setTransform(1, 0, 0, 1, 0, 0); lc.clearRect(0, 0, pw, ph); lc.setTransform(k, 0, 0, k, 0, 0);
  g = lc; outText(txt, w / 2, h / 2, size, fill, stroke); g = g0;
  g.save(); g.globalAlpha = a;
  g.drawImage(fadeLay, 0, 0, pw, ph, x - w / 2, y - h / 2, w, h);
  g.restore();
}

function outWrap(txt, x, y, size, maxW, fill, stroke, lh) {
  g.font = '900 ' + size + 'px "Arial Rounded MT Bold","Trebuchet MS",system-ui,sans-serif';
  var words = txt.split(' '), lines = [], cur = '';
  for (var i = 0; i < words.length; i++) {
    var t = cur ? cur + ' ' + words[i] : words[i];
    if (g.measureText(t).width > maxW && cur) { lines.push(cur); cur = words[i]; }
    else cur = t;
  }
  if (cur) lines.push(cur);
  for (var j = 0; j < lines.length; j++)
    outText(lines[j], x, y + j * (lh || size * 1.15), size, fill, stroke);
  return lines.length;
}

/* Счётчик звёзд рисуется одинаково в обоих режимах: спрайт игры, а не эмодзи,
   на полупрозрачной капсуле — та же подложка, что у шкалы бензина. Иконка ставится
   по ИЗМЕРЕННОЙ ширине числа, иначе на трёхзначном счёте она заезжает под цифры. */
function HUDTOP() { return W <= 1000 ? 54 : 0; }   // на узких экранах ряд #tools стоит сверху справа

/* Рекорд показан сундуком — тем же, что на экране проигрыша. Слово «рекорд» ребёнок
   не читает, а две разные формы одного и того же в одной игре сбивают и взрослого. */
function drawBest(v, hudTop) {
  g.save(); g.globalAlpha = 0.8;
  spr('chest', W - 116 * S, 118 * S + hudTop, 40 * S);
  outText(String(v), W - 30 * S, 100 * S + hudTop, 30 * S, '#fff', '#2b6cb0', 'right');
  g.restore();
}

function drawStarCount() {
  var bx = W - 30 * S, by = 46 * S + HUDTOP(), t = String(stars);
  if (stars !== starWas) { if (starWas >= 0) starPopT = T; starWas = stars; }
  var pop = 1 + 0.34 * Math.max(0, 1 - (T - starPopT) * 4.5);   // счётчик отзывается на награду
  g.save();
  g.font = '900 ' + (60 * S) + 'px "Arial Rounded MT Bold","Trebuchet MS",system-ui,sans-serif';
  var tw = g.measureText(t).width;
  g.globalAlpha = 0.26; g.fillStyle = '#2b2140';
  roundRect(bx - tw - 96 * S, by - 22 * S, tw + 108 * S, 70 * S, 35 * S); g.fill();
  g.restore();
  spr('star', bx - tw - 44 * S, by + 34 * S, 68 * S * pop);
  outText(t, bx, by + 6 * S, 60 * S * pop, '#ffd93d', '#7a4b00', 'right');
}

/* Надпись над крышей у верхнего края не влезает (телефон, пик прыжка) и ложилась герою на глаза. Если на этой высоте крыша упрётся
   в край, надпись встаёт сбоку от героя, впереди, и едет с ним. Верх прыжка считаем сразу — тогда она не перескакивает на ходу. */
function textX(t, size) {
  if (!t.car) return (t.x - carX) + CARX;
  var top = carY + (vy > 0 ? vy * vy / 2 / GRAV : 0) + car.h * S * 1.2 + 24 * S;
  if (!t.sd && top + t.y > GY - TEXT_TOP * S) { t.sd = 1; if (t.max - t.life > 0.1) t.sx = 0; }
  if (!t.sd) return CARX;
  t.sx = t.sx == null ? 1 : Math.min(1, t.sx + 0.14);
  return CARX + (vehW(car.id, car.h * S) * 0.66 + textW(t.t, size) / 2 + 36 * S) * t.sx;
}

function drawHUD() {
  drawFuelBar();

  drawStarCount();

  if (combo >= 2 && comboT > 0) {                  // серия — видно, а не только слышно по высоте чима
    var ck = clamp(comboT / 1.2, 0, 1);
    g.save(); g.globalAlpha = ck;
    outText('×' + combo, W - 30 * S, 168 * S + HUDTOP(), (34 + Math.min(combo, 8) * 3) * S, '#7bd66b', '#1f4d2a', 'right');
    g.restore();
  }

  /* Ряд «сколько звёзд до уровня». Подложка нужна, чтобы ряд не терялся на светлом небе;
     ширина = 10 шагов по 40*S от левого края 34*S плюс поля — при смене шага пересчитать. */
  g.save(); g.globalAlpha = 0.30; g.fillStyle = '#ffffff';
  roundRect(10 * S, 126 * S, 408 * S, 44 * S, 22 * S); g.fill();
  g.globalAlpha = 0.35; g.lineWidth = 2 * S; g.strokeStyle = '#2b2140';
  roundRect(10 * S, 126 * S, 408 * S, 44 * S, 22 * S); g.stroke(); g.restore();
  for (var i = 0; i < 10; i++) {
    var x = 34 * S + i * 40 * S, y = 148 * S;
    g.save(); g.globalAlpha = i < row ? 1 : 0.5;   // 0,28 на подложке давало серое пятно вместо ряда
    var im = shot3('star') || imgOf('star');
    var isNew = (i === row - 1);                   // только что полученная — подпрыгивает
    if (ok(im)) { var h = (i < row ? 40 * S : 32 * S) * (isNew ? 1 + 0.25 * Math.max(0, 1 - (T - starPopT) * 5) : 1),
                  w = iw(im) * (h / ih(im));
                  g.drawImage(im, x - w / 2, y - h / 2, w, h); }
    g.restore();
  }

  outText(car.name, W / 2, 44 * S, 34 * S, '#ffffff', '#2b6cb0');
  var hudTop = HUDTOP();
  if (best > 0) drawBest(best, hudTop);

  /* В 3D надписи идут поверх пёстрого леса: белая заливка, тёмная обводка в цвет надписи и
     мягкая тень, как у HUD; сдвиг на подъём камеры — как у частиц. */
  var p3on = typeof Plat3D !== 'undefined' && Plat3D.on(), tdy = p3on ? Plat3D.dy() : 0;
  texts.forEach(function (t) {
    g.save(); g.globalAlpha = clamp(t.life / t.max, 0, 1);
    if (p3on) {
      g.globalAlpha = 1;   // полная яркость до последних 40 % жизни, дальше гаснет только прозрачность — цвет не сереет
      g.shadowColor = 'rgba(20,12,40,.45)'; g.shadowBlur = 8 * S; g.shadowOffsetY = 3 * S;
      fadeText(t.t, textX(t, 44 * S), GY - textY(t) + tdy, 44 * S * textK(t), '#ffffff', (t.c.length === 7 ? mix(t.c, '#1a1030', 0.68) : '#2b2140'),
               clamp(t.life / t.max * 2.5, 0, 1));
    } else outText(t.t, textX(t, 40 * S), GY - textY(t), 40 * S * textK(t), t.c, '#2b2140');
    g.restore();
  });

  if (celebrate > 0) {
    var k = clamp(celebrate / 2.4, 0, 1);
    g.save(); g.globalAlpha = Math.min(1, k * 1.6);
    outText('МОЛОДЕЦ!', W / 2, H * 0.3, 78 * S * (1 + (1 - k) * 0.1), '#fff', '#ff8f1f');
    g.restore();
  }
}

