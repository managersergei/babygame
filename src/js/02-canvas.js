/* ═══════════════ 1. ХОЛСТ ═══════════════ */
var cv = document.getElementById('cv');
/* Альфа-канал нужен 3D-«рулю»: WebGL-холст лежит ПОД этим, и здесь в «руле» рисуется только HUD.
   В остальных экранах кадр по-прежнему закрашивается целиком, так что картинка та же. */
var g  = cv.getContext('2d', { alpha: true });
var W = 0, H = 0, S = 1, GY = 0, DPR = 1;

/* Запас по производительности. Если кадры стабильно тяжелее 26 мс, опускаем
   плотность пикселей на ступень: на слабом телефоне лучше чуть мягче, чем рывками.
   Обратно не поднимаем — качели между режимами заметнее, чем сама мягкость.

   Ровные 33,4 мс — не слабость: Safari сам режет частоту вдвое в режиме экономии энергии и при нагреве
   (WebKit, AnimationFrameRate). Поэтому ровный темп плотность не трогает. Исключение — сегодня уже видели 60 кадров,
   а в поездке стало ровно 30: это может быть и видеокарта, ступень плотности дешёвая, пробуем.
   Пока рисуется 3D, этот холст (надписи, счётчики, кнопки) остаётся резким: там свои ступени — 32b-r3d.js. */
var dprCap = 2, slowN = 0;
var paceBuf = [], paceN = 0, paceFull = false;     // последние 60 кадров; paceFull — полный темп экрана уже видели
/* Только для тестов (?test=1): window.__r3dTest = { gpu: 1, ms: 41, q: 2 } — считать видеокарту настоящей, подставлять
   длительность кадра (число или ряд чисел по кругу), начать с этой ступени качества 3D. */
function testHook(k) {
  var v = /[?&]test=1/.test(location.search) && window.__r3dTest && window.__r3dTest[k] || 0;
  return v.length ? v[FRAMES % v.length] : v;
}
function mid(a) { return a.slice().sort(function (x, y) { return x - y; })[a.length >> 1]; }
/* Ограниченный темп: 4 кадра из 5 длятся 33,4 ± 5 мс. Рваный кадр у 60-герцового экрана — это смесь 16,7, 33 и 50. */
function pace30(a) {
  var n = 0;
  for (var i = 0; i < a.length; i++) if (Math.abs(a[i] - 33.4) <= 5) n++;
  return n >= a.length * 0.8;
}
function perfStep(dt) {
  if (state === 'load') return;
  dt = testHook('ms') / 1000 || dt;
  paceBuf[paceN++ % 60] = dt * 1000;
  if (!paceFull && paceN % 60 === 0) paceFull = mid(paceBuf) < 20;
  if (dprCap <= 1 || R3D.busy()) { slowN = 0; return; }
  if (dt > 0.026) {
    if (++slowN < 90) return;
    slowN = 0;
    if (pace30(paceBuf) && !(paceFull && (state === 'play' || state === 'lane'))) return;
    dprCap = 1; fit();
  } else if (slowN > 0) slowN--;
}

function fit() {
  DPR = Math.min(dprCap, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  S = clamp(Math.min(W / 1350, H / 800), 0.45, 1.7);
  // Горизонт держим на ~58% высоты. Раньше он стоял на 79% — над ним оставалось
  // полкадра пустого неба, а вся игра ютилась узкой полоской внизу.
  GY = Math.round(clamp(H * 0.58, H * 0.42, H - 210 * S) + 52 * S);
  CARX = W * 0.30;
  if (typeof LN !== 'undefined' && LN) LN.carY = clamp((H - 112) / H, 0.62, 0.90);   // низкий экран: кузов не должен уходить под кнопки
}
window.addEventListener('resize', fit);
function checkTurn() {                            // портрет на телефоне: просим повернуть
  var el = document.getElementById('turn');
  if (!el) return;
  var busy = ['parent', 'bot', 'pult'].some(function (id) {          // окно взрослого важнее подсказки о повороте
    var o = document.getElementById(id); return o && o.style.display !== 'none';
  });
  el.style.display = (!REC && !busy && window.innerWidth < window.innerHeight && window.innerWidth < 700) ? 'flex' : 'none';
}
window.addEventListener('resize', checkTurn);

