/* ═══════════════ 17f-3D-а. НАСТРОЙКИ 3D-«РУЛЯ» И ЗАГРУЗКА ЕГО КОДА ═══════════════
   Сам 3D-код (33b-lane3d.js) — отдельный файл lane3d.js: первому экрану он не нужен. Настройки остаются здесь:
   их показывает админка и правит tune.js ещё до загрузки. */
var L3 = {
  on: 0,                                    // 0 — авто (3D, если устройство тянет), 1 — всегда 3D, −1 — никогда
  depth: 60,                                // метров на единицу игровой глубины
  road: 5.6,                                // полуширина асфальта, м (ряды — LN.laneK от неё)
  hillK: 0.07, curveK: 0.11,                // перевод пикселей рельефа и изгиба в метры
  pxK: 0.0125,                              // перевод игровых пикселей высоты (шарик, разлёт) в метры
  jumpK: 0.008,                             // то же для прыжка: полная высота закрывала машинкой полдороги
  camBack: 11, camUp: 4.3, fov: 56,         // камера: позади, выше, вертикальный угол обзора
  horizon: 0.40,                            // где на экране горизонт (доля высоты сверху)
  camFollow: 0.55, camHill: 0.6,            // насколько камера идёт за рядом машинки и за склоном
  fogNear: 0.55, fogFar: 1.2,               // туман в долях глубины: объекты появляются из дымки
  sideHill: 9,                              // высота холмов по сторонам дороги, м
  farK: 0.9,                                // насколько подрастают предметы игры к горизонту (0 — как есть)
  streak: 0.35,                             // яркость скоростных штрихов на большой скорости и турбо
  dpr: 1.5,                                 // потолок плотности пикселей для WebGL
  /* Камера-преследователь (порт ChaseCamera из turbo-kart-rally, см. vendor/НАСЛЕДИЕ.md) */
  camYaw: 4.5,                              // как быстро камера догоняет поворот дороги (меньше — сильнее запаздывает)
  camPos: 10, camLift: 9, camJump: 0.27,    // пружина смещения; сглаживание высоты; какую долю прыжка камера поднимается вместе с машинкой
  camLook: 0.22,                            // точка взгляда вперёд по дороге, доли глубины
  camStretch: 0.7,                          // на скорости и турбо камера чуть отъезжает, м
  fovSpd: 4, fovGas: 1.5, fovBoost: 4, fovMax: 64,   // угол обзора растёт от скорости, газа и турбо
  camRoll: 0.012,                           // крен камеры от скорости смены ряда
  shake: 0,                                 // тряска при ударе (гаснет за 0,2 с)
  /* Кузов (порт kart._animate): клевок в воздухе, приседание при посадке, дрожь на скорости */
  airPitch: 0.6, squash: 0.22, vib: 0.01,
  curbH: 0.2,                               // высота бордюра, м (сечение — порт track.extrude)
  heroK: 1.0                                // рост модели героя: 1 — трак 2,67 м
};
CFG.reg('L3', L3);
L3.on = R3D.flag(L3.on);                     // ?3d=1 — всегда 3D, ?3d=0 — никогда, без флага — как в настройках

/* Пока файла нет — заглушка с теми же именами: «руль» рисуется в 2D, как при откате. */
var Lane3D = {
  init: function () { Lane3DFile.load(); if (R3D.want(L3.on)) R3D.load(); },
  on: function () { if (state === 'lane') Lane3DFile.load(); return false; },      // 3D включили в админке прямо в заезде
  render: function () {}, project: function () { return null; }, projObj: function () { return null; },
  lost: function () {}, release: function () {},
  stats: function () { return { st: Lane3DFile.failed() ? -1 : 0 }; }
};
R3D.use({ lost: function () { Lane3D.lost(); }, release: function () { Lane3D.release(); } });

/* Прямой eval на верхнем уровне общего замыкания: загруженный код видит те же имена, что и вклеенный. Режим строгий —
   своих имён наружу он не добавляет, и движок связывает переменные заранее, без потери скорости.
   Не переносить внутрь Lane3DFile: её st и load закрыли бы одноимённые имена игры. */
function lane3dEval(lane3dSrc) { return eval(lane3dSrc); }

var Lane3DFile = (function () {
  var st = 0;                     // 0 — не грузили, 1 — в пути, 2 — готов, −1 — не вышло (следующий вход попробует снова)
  var WAIT = 8000, waiting = false;
  function want() { return R3D.want(L3.on) && !R3D.dead(); }
  /* В первой строке файла — версия сборки: код из чужой сборки с этой страницей не запускаем. */
  function get(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    }).then(function (src) {
      if (src.lastIndexOf('/*' + BUILD_ID + '*/', 0) !== 0) throw new Error('другая сборка');
      return src;
    });
  }
  /* Игра без сети: service worker кладёт в кеш то, что прошло через него. При первом визите и после обновления он берётся
     за страницу позже, чем пришёл файл, — отдаём ему файл ещё раз, из кеша браузера. В обязательный список CORE не кладём:
     он качается при установке всем, в том числе тем, у кого 3D не будет. */
  var kept = false;
  function keep() {
    if (kept) return;
    kept = true;
    if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('controllerchange', function () { fetch('lane3d.js').catch(function () {}); });
  }
  function load(again) {
    if (st === 1 || st === 2 || (st === -1 && !again) || !want()) return;
    st = 1; keep();
    get('lane3d.js').catch(function () { return get('lane3d.js?v=' + BUILD_ID); }).then(function (src) {
      Lane3D = lane3dEval(src); st = 2;
      if (state === 'lane') Lane3D.init();
    }).catch(function (e) { st = -1; if (window.console) console.warn('3D-«руль» не загрузился, едем в 2D: ' + e.message); });
  }
  /* Вход в «руль»: файл обычно уже здесь. Нет — ждём под заставкой, не дольше WAIT; не пришёл — едем в 2D. */
  function enter(go) {
    if (waiting) return;
    load(true);
    if (st !== 1) { go(); return; }
    R3D.load();
    waiting = true;
    var l = document.getElementById('loader'), t0 = performance.now(), shown = false;
    (function step() {
      var dt = performance.now() - t0, left = state !== 'gamemode';                // ушли домой — никуда не едем
      if (st === 1 && dt < WAIT && !left) {
        if (dt > 200 && !shown) { shown = true; document.getElementById('loadTxt').textContent = 'Загрузка…'; l.style.display = 'flex'; l.classList.remove('hide'); }
        if (shown) barTo(Math.min(0.9, dt / 2500));
        setTimeout(step, 30); return;
      }
      waiting = false;
      if (!left) go();
      if (shown) { barTo(1); l.classList.add('hide'); setTimeout(function () { if (!waiting) l.style.display = 'none'; }, 600); }
    })();
  }
  return { load: function () { load(false); }, enter: enter, failed: function () { return st === -1; } };
})();
