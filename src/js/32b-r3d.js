/* ═══════════════ 3D-ОСНОВА: ОДИН WebGL-КОНТЕКСТ НА ВСЮ ИГРУ ═══════════════
   Общая часть для «руля» (33b-lane3d.js) и платформера (17b-plat3d.js): ленивая загрузка
   three.js, единственный WebGL-холст под игровым #cv, ограничитель плотности пикселей и
   потеря контекста. Сцены у режимов свои, рендерер и холст — один.

   Жизненный цикл: load() — импорт three.js (один раз). renderer() — создаёт холст и
   WebGLRenderer при первом запросе. frame(cap) — раз в кадр перед render(): размер, DPR,
   показать холст. post() — из главного цикла: холст скрыт в кадре, где никто не рисовал
   3D; на экранах без 3D контекст отдаётся системе (iOS теряет его сам — bugs.webkit.org/289601).
   Потеря контекста = 2D до перезагрузки: каждый пользователь получает lost() и рисует по-старому.

   3D включено по умолчанию. want(on) решает для режима: on = 1 — всегда, −1 — никогда, 0 — авто.
   Авто остаётся на 2D, если WebGL нет, рендерер программный или устройство уже не справилось.
   Не справилось = медиана кадра за guardSec хуже guardMs, хотя плотность уже снижена до 1.
   Решение помнит localStorage babygame.r3d — до новой сборки или 14 дней, потом ещё одна попытка. */
var G3 = CFG.reg('R3D', { guardMs: 30, guardSec: 3 }, {
  guardMs:  [20, 100, 1,   '3D авто: кадр дольше, мс — уходим в 2D'],
  guardSec: [1,  15,  0.5, '3D авто: сколько секунд мерить']
});
var R3D = (function () {
  var st = 0;                     // 0 — не грузили, 1 — грузим, 2 — three.js в памяти, −1 — отказ (навсегда 2D)
  var T3 = null, R = null, glc = null, users = [], drew = false, shown = false;
  var vw = 0, vh = 0, vdpr = 0, dprNow = 1.5, slowN = 0, lastT = 0;
  var KEEP = { lane: 1, lesson: 1, play: 1, result: 1, over: 1, ask: 1, crash: 1 };   // здесь 3D может понадобиться в следующем кадре

  /* ── Авто: можно ли на этом устройстве 3D ── */
  var KEY = 'babygame.r3d', RETRY = 14 * 864e5, WARM = 2000, PAUSE = 1000;
  var BUILD = typeof BUILD_ID === 'string' ? BUILD_ID : '';
  /* Только для тестов (?test=1): window.__r3dTest = { gpu: 1, ms: 41 } — считать видеокарту настоящей
     и подставлять длительность кадра. */
  var TEST = /[?&]test=1/.test(location.search);
  function hook(k) { return TEST && window.__r3dTest && window.__r3dTest[k] || 0; }

  var gl = null;                  // { ok, soft } — проверка WebGL, один раз и без three.js
  function probe() {
    if (gl) return gl;
    gl = { ok: false, soft: false };
    try {
      var c = document.createElement('canvas'), x = c.getContext('webgl2') || c.getContext('webgl');
      if (!x) return gl;
      gl.ok = true;
      var e = x.getExtension('WEBGL_debug_renderer_info');
      var name = String(x.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : x.RENDERER));
      gl.soft = !hook('gpu') && /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
      e = x.getExtension('WEBGL_lose_context'); if (e) e.loseContext();   // пробный контекст не держим
    } catch (e2) {}
    return gl;
  }
  function recall() {             // запись действует для своей сборки и не дольше 14 дней
    try {
      var r = JSON.parse(localStorage.getItem(KEY) || 'null');
      return r && r.build === BUILD && Math.abs(Date.now() - r.when) < RETRY ? r : null;
    } catch (e) { return null; }
  }
  function remember(mode, why, lostN) {
    var r = { mode: mode, why: why, when: Date.now(), build: BUILD };
    if (lostN) r.lost = lostN;
    try { localStorage.setItem(KEY, JSON.stringify(r)); } catch (e) {}
  }
  var off = null, deadWhy = '';   // off: null — не решали, '' — авто даёт 3D, иначе причина 2D
  function autoOff() {
    if (off === null) {
      var p = probe(), r = recall();
      off = !p.ok ? 'нет WebGL' : p.soft ? 'программный рендер' : r && r.mode === '2d' ? r.why : '';
    }
    return off;
  }
  function want(on) { return on > 0 || (on === 0 && !autoOff()); }
  function flag(on) {
    var m = /[?&]3d=([01])(?:&|$)/.exec(location.search);
    return m ? (m[1] === '1' ? 1 : -1) : on;
  }
  function info(on) {             // строка для админки
    if (on < 0) return '2D: выключено вручную';
    if (st === -1) return '2D: ' + deadWhy;
    return on > 0 ? '3D всегда' : autoOff() ? '2D: ' + autoOff() : '3D авто';
  }

  /* ── Сторож: кадры настоящей езды в 3D. Урок, скрытая вкладка и паузы не в счёт ── */
  var autoNow = false, warm = 0, lastG = 0, sum = 0, buf = [], drop = false;
  function guardReset() { warm = 0; lastG = 0; sum = 0; buf.length = 0; }
  document.addEventListener('visibilitychange', guardReset);
  function guard() {
    if (!autoNow || off || document.hidden || (state !== 'play' && state !== 'lane')) { lastG = 0; return; }
    var t = performance.now(), d = lastG ? hook('ms') || t - lastG : 0;
    lastG = t;
    if (!d || d > PAUSE) return;
    if (warm < WARM) { warm += d; return; }
    if (vdpr > 1) return;                                    // сначала пусть поможет плотность пикселей
    buf.push(d); sum += d;
    if (sum < G3.guardSec * 1000) return;
    buf.sort(function (a, b) { return a - b; });
    var med = buf[buf.length >> 1];
    sum = 0; buf.length = 0;
    if (med <= G3.guardMs) return;
    off = 'кадр ' + Math.round(med) + ' мс';                 // со следующего кадра рисуется 2D
    drop = true;
    remember('2d', off);
  }

  function load() {
    if (st !== 0) return;
    if (!probe().ok) { st = -1; deadWhy = 'нет WebGL'; return; }
    st = 1;
    import('./vendor/three/three.module.min.js').then(function (m) { T3 = m; st = 2; }, function () { st = -1; deadWhy = 'three.js не загрузился'; });
  }
  function lost() {
    st = -1; deadWhy = 'потеря WebGL';
    if (autoNow) {                                           // один раз бывает у всех, второй — уже устройство
      var r = recall(), n = (r && r.lost || 0) + 1;
      remember(n > 1 ? '2d' : '3d', deadWhy, n);
    }
    try { if (glc) glc.style.display = 'none'; } catch (e) {}
    shown = false;
    for (var i = 0; i < users.length; i++) try { users[i].lost(); } catch (e) {}
  }
  function renderer() {
    if (st !== 2) return null;
    if (R) return R;
    try {
      glc = document.createElement('canvas');
      glc.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:none;pointer-events:none';
      cv.parentNode.insertBefore(glc, cv);                   // под игровым холстом: HUD рисуется поверх
      /* powerPreference по умолчанию: high-performance вместе со сглаживанием на iPhone
         давал 20 кадров вместо 120 (bugs.webkit.org/276959). */
      R = new T3.WebGLRenderer({ canvas: glc, antialias: true, alpha: false, powerPreference: 'default' });
      R.shadowMap.enabled = true; R.shadowMap.type = T3.PCFSoftShadowMap;
      /* dispose() сам отдаёт контекст, и событие приходит уже после — это не потеря. */
      glc.addEventListener('webglcontextlost', function (e) { e.preventDefault(); if (e.target === glc) lost(); }, false);
    } catch (e) {
      try { if (glc && glc.parentNode) glc.parentNode.removeChild(glc); } catch (e2) {}
      R = null; glc = null; st = -1; deadWhy = 'WebGL не завёлся'; return null;
    }
    return R;
  }
  /* Раз в кадр перед отрисовкой. Кадры тяжелее 16 мс 60 раз подряд — плотность до 1, обратно не поднимаем. */
  function frame(cap, on) {
    if (!R) return 0;
    autoNow = on === 0;
    var t0 = performance.now();
    if (lastT && (hook('ms') || t0 - lastT) > 17.5) { if (++slowN > 60) { dprNow = 1; slowN = 0; } } else if (slowN > 0) slowN--;
    lastT = t0;
    var dpr = Math.min(cap || 1.5, dprNow, dprCap, window.devicePixelRatio || 1);
    if (W !== vw || H !== vh || dpr !== vdpr) { R.setPixelRatio(dpr); R.setSize(W, H, false); vw = W; vh = H; vdpr = dpr; }
    if (!shown) { glc.style.display = 'block'; shown = true; }
    drew = true;
    return dpr;
  }
  function post() {
    if (!R) return;
    if (!drew && shown) { glc.style.display = 'none'; shown = false; }
    if (drew) guard(); else { guardReset(); if (drop || !KEEP[state] || (state === 'ask' && ask.bg !== 'play')) { drop = false; dispose(); } }
    drew = false;
  }
  function dispose() {
    for (var i = 0; i < users.length; i++) try { users[i].release(); } catch (e) {}
    try { R.dispose(); R.forceContextLoss(); glc.parentNode.removeChild(glc); } catch (e) {}
    R = null; glc = null; shown = false; vw = vh = 0;
  }
  return {
    want: want, flag: flag, info: info,
    load: load, renderer: renderer, frame: frame, post: post,
    T: function () { return T3; },
    ready: function () { return st === 2; },
    dead: function () { return st === -1; },
    use: function (u) { users.push(u); },
    dpr: function () { return vdpr; }
  };
})();
