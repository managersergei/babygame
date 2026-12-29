/* ═══════════════ 19b-а. ЗАГРУЗКА АДМИНКИ ═══════════════
   Сама панель (37b-admin.js) — файл admin.js, приходит при первом открытии. Обычный <script>, а не fetch: так она
   открывается и у копии игры с диска. Без сети — если на этом устройстве её уже открывали в этой сборке. */
var Admin = (function () {
  var real = null, busy = false;
  function env() { return { CFG: CFG, WEIGHT: WEIGHT, L3: L3, P3: P3, R3D: R3D, Plat3D: Plat3D, Lane3D: Lane3D }; }
  function show() {
    if (real) { real.show(); return; }
    if (busy) return;
    busy = true;
    loadScript(['admin.js?v=' + BUILD_ID], function (okk) {
      busy = false;
      if (okk && window.BG_ADMIN) { real = window.BG_ADMIN(env); real.show(); }
      else if (window.console) console.warn('админка не загрузилась');
    });
  }
  function open() { return !!real && real.open(); }
  function hide() { if (real) real.hide(); }
  return { show: show, hide: hide, open: open, toggle: function () { open() ? hide() : show(); } };
})();

if (/[?&]admin=1/.test(location.search)) try { Admin.show(); } catch (e) {}
