/* ═══════════════ 19b. АДМИНКА НАСТРОЕК ═══════════════ */
/* Панель поверх игры: ползунки правят CFG на лету, игра при этом продолжает идти —
   так баланс подбирается глазами, а не пересборками.
   Открыть: ?admin=1 в адресе или Ctrl+Shift+A. Закрыть: × или Esc.
   Комбинацию ребёнок не наберёт: на планшете её просто нечем нажать.

   Два слоя правок (см. CFG): ползунки меняют только ЭТО устройство, а кнопка
   «выгрузить tune.js» отдаёт файл, который кладут в репозиторий рядом с index.html —
   вот тогда правки уезжают всем.

   Отдельный файл admin.js: играющему он не нужен, грузит его 37a-admin-load.js. */
window.BG_ADMIN = function (env) {
  'use strict';
  var bg = env(), CFG = bg.CFG, WEIGHT = bg.WEIGHT, L3 = bg.L3, P3 = bg.P3, R3D = bg.R3D, Plat3D = bg.Plat3D;

  /* Полупрозрачная — чтобы видеть игру под ней. */
  var css = document.createElement('style');
  css.textContent = `
#admin{position:fixed;top:0;right:0;width:min(400px,100vw);height:100%;z-index:60;display:none;
  flex-direction:column;background:rgba(18,22,30,.94);color:#e8eef7;font:13px/1.35 system-ui,sans-serif;
  box-shadow:-8px 0 30px rgba(0,0,0,.45);backdrop-filter:blur(6px)}
#admin .ahead{display:flex;align-items:center;justify-content:space-between;padding:12px 14px;
  border-bottom:1px solid rgba(255,255,255,.12);font-size:15px}
#admin .ax{background:none;border:0;color:#9fb0c6;font-size:26px;line-height:1;cursor:pointer;padding:0 4px}
#admin .ax:hover{color:#fff}
#admin .abody{flex:1;overflow:auto;padding:6px 12px 14px}
#admin .agrp{margin:10px 0;border:1px solid rgba(255,255,255,.09);border-radius:8px;padding:6px 8px}
#admin .agrp>summary{cursor:pointer;font-weight:600;color:#8fd3ff;padding:2px 0}
#admin .arow{display:grid;grid-template-columns:1fr 96px 62px;gap:8px;align-items:center;padding:3px 0}
#admin .arow .alab{color:#b9c6d6;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#admin .arow.chg .alab{color:#ffd479}
#admin .arow.chg .alab::after{content:" •";color:#ffd479}
#admin .asld{width:100%}
#admin .anum{width:100%;background:#0e1219;border:1px solid rgba(255,255,255,.18);color:#e8eef7;
  border-radius:5px;padding:3px 5px;font:12px system-ui,sans-serif}
#admin .arow:not(:has(.asld)) .anum{grid-column:2/4}
#admin .afoot{display:flex;gap:8px;padding:10px 12px;border-top:1px solid rgba(255,255,255,.12)}
#admin .afoot button{flex:1;padding:9px;border-radius:7px;border:1px solid rgba(255,255,255,.2);
  background:#222a36;color:#e8eef7;cursor:pointer;font:13px system-ui,sans-serif}
#admin .afoot button:hover{background:#2c3644}
#admin .afoot .aprim{background:#2b6cb0;border-color:#3a82cf}
#admin .afoot .aprim:hover{background:#3479c2}
`;
  document.head.appendChild(css);

  /* [мин, макс, шаг, подпись] — из этого рисуется ползунок. Новый ключ настроек — строка сюда. */
  CFG.schema('TUNE', {
    fuelEvery:     [ 400, 3000, 50,   'px между канистрами'],
    praiseEvery:   [   3,   30,  1,   'звёзд до похвалы с конфетти'],
    themeEvery:    [   5,  100,  1,   'звёзд до смены локации'],
    firstPlace:    [  10,  180,  1,   'с езды до первой смены локации'],
    hits:          [   1,   10,  1,   'ударов до поломки машинки'],
    repairRest:    [   0,  900, 10,   'с езды от мастерской до следующей поломки'],
    fourEvery:     [   1,   10,  1,   'каждая N-я поломка — все четыре колеса'],
    robotMin:      [   5,  180,  1,   'с до погони: мин'],
    robotMax:      [  10,  300,  1,   'с до погони: макс'],
    robotLife:     [   3,   40,  1,   'с длится погоня'],
    robotRest:     [   0,   60,  1,   'с передышки после погони до слова РОБОТ'],
    robotStart:    [ 200, 2000, 10,   'px позади появляется робот'],
    robotSpeed:    [   1,  1.6, 0.01, 'во сколько раз робот быстрее крейсерской'],
    monSpeed:      [  20,  400,  5,   'px/с монстрик навстречу'],
    minGap:        [ 150, 1200, 10,   'px минимум между элементами'],
    dangGap:       [ 430, 4000, 50,   'px между ямой, монстриком и мячом'],
    obsMin:        [ 430, 4000, 50,   'px от препятствия до следующего: мин'],
    obsMax:        [ 430, 8000, 50,   'px от препятствия до следующего: макс'],
    trainPass:     [   2,   12, 0.1,  'с поезд идёт от горизонта до низа'],
    trainCars:     [   1,    8,  1,   'вагонов за локомотивом'],
    trainSeg:      [ 0.2,    1, 0.01, 'шаг между вагонами'],
    trainLead:     [   0,    3, 0.05, 'с голова выходит на полотно заранее'],
    trainCalm:     [   0,   10, 0.5,  'с тишины перед поездом'],
    trainStop:     [ 180,  500, 10,   'px до переезда, где ждём поезд'],
    trainStay:     [   2,   10, 0.1,  'с от торможения до свободного пути'],
    wordMin:       [   5,   90,  1,   'с между новыми словами: мин'],
    wordMax:       [  10,  180,  1,   'с между новыми словами: макс'],
    firstCone:     [   2,   60,  1,   'с от старта до учебного конуса'],
    firstLesson:   [   2,   60,  1,   'с от старта: первый урок не раньше'],
    firstWait:     [   5,   90,  1,   'с от старта: дольше конуса не ждём'],
    hintRest:      [   5,  120,  1,   'с между подсказками про кнопку'],
    firstLead:     [   1,    6, 0.1,  'с пути до конуса в начале урока ПРЫЖОК'],
    secondLesson:  [  10,  180,  1,   'с от старта: второй урок не раньше'],
    wordLead:      [   1,   20, 0.5,  'с предмет заказываем заранее'],
    robotIdle:     [   1,    5, 0.1,  'во сколько раз реже робот, пока есть чему учить'],
    monQuiet:      [   0,   20, 0.5,  'с тишины перед погоней'],
    monFreeChases: [   0,   10,  1,   'первых погонь без монстриков'],
    bucketFirst:   [   0,  300,  5,   'с езды до первого случайного ведра краски'],
    bucketRest:    [   0,  600,  5,   'с езды между ведром и следующим случайным'],
    paintHold:     [   3,  120,  1,   'с езды держится краска из ведра']
  });
  CFG.schema('PHYS', {
    cruise:  [ 80,  600, 5, 'крейсерская скорость'],
    easySpd: [ 80,  800, 5, 'крейсерская в лёгком режиме'],
    vmax:    [200, 1600, 10,'потолок скорости'],
    acc:     [100, 1500, 10,'разгон'],
    brk:     [200, 2500, 10,'торможение'],
    grav:    [800, 5000, 50,'притяжение'],
    jump1:   [300, 1800, 10,'сила первого прыжка'],
    jump2:   [200, 1600, 10,'сила второго прыжка'],
    fuelDist:[800, 12000,100,'на сколько хватает бака'],
    coyote:  [0,    0.3, 0.01,'запас на прыжок после края, с'],
    jumpBuf: [0,    0.3, 0.01,'раннее нажатие прыжка помнится, с'],
    suspW:   [4,     30, 0.5, 'жёсткость подвески'],
    suspZ:   [0.1,  1.5, 0.01,'гашение подвески'],
    landK:   [0,      1, 0.01,'приседание кузова при посадке'],
    edgeK:   [0,      2, 0.01,'толчок кузова на краю'],
    edgeMax: [0,    400, 5,   'предел толчка на краю'],
    pitchW:  [3,     30, 0.5, 'жёсткость клевка кузова'],
    pitchK:  [0,    0.4, 0.01,'клевок на разгоне и торможении']
  });
  CFG.schema('R3D', {
    stepMs:   [18, 60,  1,   '3D авто: кадр дольше, мс — проще картинка'],
    guardMs:  [20, 100, 1,   '3D авто: и на простой дольше, мс — 2D на паузе'],
    guardSec: [1,  15,  0.5, '3D авто: сколько секунд мерить']
  });
  CFG.schema('P3', {
    on:    [-1,   1,    1,    '3D-платформер: 0 авто, 1 всегда, −1 никогда'],
    fov:   [20,   50,   1,    'камера: угол обзора'],
    pitch: [0,    0.4,  0.01, 'камера: наклон вниз'],
    camK:  [1,    15,   0.5,  'камера: скорость догоняния'],
    camY:  [0,    1,    0.05, 'камера: подъём за платформой'],
    hemi:  [0.5,  3,    0.05, 'свет неба'],
    sun:   [0.5,  4,    0.05, 'свет солнца'],
    dpr:   [0.75, 2,    0.05, 'потолок плотности пикселей 3D'],
    zooYaw:  [0,   6.3, 0.1,  'звери: разворот'],
    heroK:   [0.6, 1.6, 0.05, 'рост модели героя'],
    heroYaw: [0,   1.2, 0.05, 'модель героя: разворот к зрителю']
  });
  CFG.schema('LN', {
    laneK:    [ 0.3,    1.2, 0.01, 'насколько ряды расходятся к краям'],
    spd0:     [ 0.1,    0.6, 0.01, 'глубина в секунду на старте'],
    spdMax:   [ 0.3,    1.5, 0.01, 'потолок скорости'],
    spdK:     [ 0.2,      4, 0.05, 'как быстро выходим на цель'],
    gasK:     [   0,      2, 0.01, 'прибавка от газа'],
    wzGain:   [   0, 0.0100, 0.0001, 'рост базовой скорости от пути'],
    wzCap:    [   0,    0.5, 0.01, 'потолок этого роста'],
    gapMin:   [ 0.2,      2, 0.01, 'зазор между объектами по глубине: мин'],
    gapMax:   [ 0.3,      3, 0.01, '…макс'],
    pStar:    [   0,      1, 0.01, 'доля выпадения звезды'],
    pFuel:    [   0,      1, 0.01, 'доля выпадения бензина'],
    trailT:   [   1,     20, 0.5,  'с без звезды в средней полосе — ставим дорожку'],
    trailGap: [   0,      2, 0.05, 'прибавка к зазору после дорожки'],
    praiseEvery: [ 3,   100, 1,    'звёзд до фанфары'],
    placeFirst:  [ 5,   300, 1,    'с езды до первого нового места'],
    placeEvery:  [ 10,  300, 1,    'с езды между новыми местами'],
    hazFrom:  [   0,     60, 1,    'с какой секунды препятствия стоят по курсу'],
    hazMin:   [   2,     40, 0.5,  'с между препятствиями по курсу: мин'],
    hazMax:   [   2,     60, 0.5,  '…макс'],
    hazStar:  [   2,     20, 0.1,  'с без звезды — вместо препятствия дорожка'],
    hardOn:   [   3,    120, 1,    'с между теми, что бьют: ребёнок играет'],
    hardHurt: [   3,    120, 1,    '…только что ударился'],
    hardIdle: [   3,    300, 1,    '…не нажимает'],
    handsT:   [   2,     60, 1,    'с без нажатий — «не нажимает»'],
    schoolT:  [   2,      8, 0.1,  'с от урока ПРЫЖОК до учебного конуса'],
    talkT:    [   3,     60, 0.5,  'с тишины до слов диктора'],
    pairFrom:    [ 0,   300, 5,    'звёзд до второго препятствия в ряд'],
    forgive:  [ 0.3,    1.5, 0.01, 'зона препятствия (меньше — легче)'],
    greedy:   [ 0.8,      2, 0.01, 'зона бонуса (больше — щедрее)'],
    jumpV:    [ 400,   2000, 10,   'сила прыжка'],
    grav:     [1000,   5000, 50,   'притяжение'],
    overK:    [ 0.2,      1, 0.01, 'с какой доли высоты объект считается перепрыгнутым'],
    carW:     [  80,    320,  2,   'ширина машинки'],
    carH:     [  40,    200,  2,   'высота машинки'],
    carY:     [ 0.6,   0.99, 0.01, 'как низко стоит машинка'],
    camUp:    [   0,    240,  2,   'подъём камеры'],
    hillAmp:  [   0,    400,  5,   'высота холмов'],
    curvAmp:  [   0,   1500, 10,   'сила изгибов дороги'],
    steerW:   [   3,     20, 0.5,  'резкость руля'],
    steerZ:   [ 0.3,    1.5, 0.01, 'сцепление: меньше — машинку заносит дальше ряда'],
    steerHi:  [   0,    0.6, 0.01, 'на скорости руль мягче'],
    rollK:    [   0,    0.4, 0.01, 'крен кузова в повороте'],
    rollW:    [   4,     30, 0.5,  'жёсткость крена'],
    pitchK:   [   0,    0.6, 0.01, 'клевок на разгоне и торможении'],
    pitchW:   [   3,     30, 0.5,  'жёсткость клевка'],
    landPitch:[   0,      3, 0.05, 'кивок кузова при посадке'],
    suspW:    [   4,     30, 0.5,  'жёсткость подвески'],
    suspZ:    [ 0.1,    1.5, 0.01, 'гашение подвески'],
    landK:    [   0,    0.5, 0.01, 'приседание при посадке'],
    hillK:    [   0,     20, 0.5,  'подвеска на перегибах холмов'],
    curbK:    [   0,    200, 5,    'удар о бордюр']
  });
  CFG.schema('L3', {
    on:       [-1,   1,    1,     '3D-руль: 0 авто, 1 всегда, −1 никогда'],
    depth:    [20,   140,  1,     'метров на единицу глубины'],
    road:     [3,    10,   0.1,   'полуширина дороги, м'],
    hillK:    [0,    0.2,  0.005, 'высота подъёмов в 3D'],
    curveK:   [0,    0.2,  0.005, 'сила поворотов в 3D'],
    jumpK:    [0.002, 0.02, 0.0005, 'высота прыжка в 3D'],
    camBack:  [4,    20,   0.1,   'камера: отступ назад'],
    camUp:    [1,    10,   0.1,   'камера: высота'],
    fov:      [40,   75,   1,     'камера: угол обзора'],
    horizon:  [0.2,  0.6,  0.01,  'высота горизонта на экране'],
    camFollow:[0,    1,    0.01,  'камера идёт за рядом'],
    camHill:  [0,    1,    0.01,  'камера наклоняется за склоном'],
    fogNear:  [0.1,  1,    0.01,  'туман: начало'],
    fogFar:   [0.5,  1.5,  0.01,  'туман: конец'],
    sideHill: [0,    25,   0.5,   'холмы вдоль дороги, м'],
    farK:     [0,    2,    0.05,  'предметы вдали крупнее'],
    streak:   [0,    1,    0.05,  'скоростные штрихи'],
    dpr:      [0.75, 2,    0.05,  'потолок плотности пикселей 3D'],
    camYaw:   [1,    15,   0.1,   'камера: догоняет поворот (меньше — запаздывает)'],
    camPos:   [2,    30,   0.5,   'камера: жёсткость пружины'],
    camLift:  [1,    20,   0.5,   'камера: высота на земле догоняет'],
    camJump:  [0,    1,    0.01,  'камера: доля высоты прыжка'],
    camLook:  [0.05, 0.6,  0.01,  'камера: смотрит вперёд по дороге'],
    camStretch:[0,   3,    0.1,   'камера: отъезд на скорости, м'],
    fovSpd:   [0,    12,   0.5,   'угол обзора: от скорости'],
    fovGas:   [0,    6,    0.5,   'угол обзора: от газа'],
    fovBoost: [0,    12,   0.5,   'угол обзора: от турбо'],
    fovMax:   [50,   80,   1,     'угол обзора: потолок'],
    camRoll:  [0,    0.05, 0.001, 'камера: крен при смене ряда'],
    shake:    [0,    1.5,  0.05,  'камера: тряска при ударе'],
    airPitch: [0,    2,    0.05,  'кузов: клевок в прыжке'],
    squash:   [0,    0.3,  0.01,  'кузов: приседание при посадке'],
    vib:      [0,    0.04, 0.001, 'кузов: дрожь на скорости'],
    curbH:    [0,    0.4,  0.01,  'бордюр: высота, м'],
    heroK:    [0.6,  1.6,  0.05,  'рост модели героя']
  });
  CFG.schema('SIM', {
    hz: [30, 240, 10, 'шагов физики в секунду']
  });
  var ws = {}; for (var wk in WEIGHT) ws[wk] = [0, 100, 1, 'как часто выпадает: ' + wk];
  CFG.schema('WEIGHT', ws);

  var box = null, built = false;

  function el(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  }

  function row(name, key, val, schema) {
    var r = el('div', 'arow');
    var lab = el('label', 'alab', (schema && schema[3]) || key);
    lab.title = name + '.' + key;
    r.appendChild(lab);

    var num = el('input', 'anum');
    num.type = 'number';
    var slider = null;

    if (typeof val === 'number' && schema) {
      slider = el('input', 'asld');
      slider.type = 'range';
      slider.min = schema[0]; slider.max = schema[1]; slider.step = schema[2]; slider.value = val;
      r.appendChild(slider);
      num.min = schema[0]; num.max = schema[1];
      num.step = schema[2];
    }
    num.value = val;
    r.appendChild(num);

    function mark() { r.classList.toggle('chg', CFG.changed(name, key)); }
    function apply(v) {
      if (!CFG.set(name, key, v)) return;
      var now = CFG.groups()[name].obj[key];
      num.value = now; if (slider) slider.value = now;
      mark();
    }
    if (slider) slider.addEventListener('input', function () { apply(slider.value); });
    num.addEventListener('change', function () { apply(num.value); });
    mark();
    r.refresh = function () {
      var now = CFG.groups()[name].obj[key];
      num.value = now; if (slider) slider.value = now;
      mark();
    };
    return r;
  }

  var rows = [];

  function build() {
    box = el('div', null); box.id = 'admin';
    var head = el('div', 'ahead');
    head.appendChild(el('b', null, 'Настройки игры'));
    var x = el('button', 'ax', '×'); x.title = 'Закрыть (Esc)';
    x.addEventListener('click', hide);
    head.appendChild(x);
    box.appendChild(head);
    /* Версия сборки (tools/build.mjs: хеш исходников) — чтобы по скриншоту админки было видно,
       какая сборка открыта и не отдал ли service worker старую. */
    var ver = el('div', 'aver', 'сборка ' + (typeof BUILD_ID === 'string' ? BUILD_ID : 'без сборщика'));
    ver.id = 'adminVer'; ver.style.cssText = 'font:12px monospace;opacity:.7;padding:0 12px 4px';
    box.appendChild(ver);
    /* Чем сейчас рисуем и почему (R3D.info). */
    var rm = el('div', 'a3d', ''); rm.id = 'adminR3d'; rm.style.cssText = ver.style.cssText;
    box.appendChild(rm);
    /* Только чтение: сколько стоит кадр 3D-дороги, когда она включена (Lane3D.stats → renderer.info). */
    var r3 = el('div', 'a3d', ''); r3.id = 'admin3d'; r3.style.cssText = ver.style.cssText;
    box.appendChild(r3);
    setInterval(function () {
      if (!open()) return;
      var Lane3D = env().Lane3D;                 // заглушку сменяет настоящий модуль — берём каждый раз заново
      var s = typeof Lane3D !== 'undefined' && Lane3D.on() ? Lane3D.stats() : null;
      var a = R3D.info(L3.on), b = R3D.info(P3.on);
      if (Lane3D.stats().st === -1 && a[0] === '3') a = '2D: ошибка сцены';
      if (Plat3D.stats().st === -1 && b[0] === '3') b = '2D: ошибка сцены';
      rm.textContent = a === b ? a : 'руль — ' + a + '; прыжки — ' + b;
      r3.textContent = s && s.calls !== undefined ? '3D: вызовов отрисовки ' + s.calls + ', треугольников ' + s.tris + ', ' + s.ms + ' мс' : '';
    }, 500);

    var body = el('div', 'abody');
    var G = CFG.groups();
    Object.keys(G).forEach(function (name) {
      var sec = el('details', 'agrp');
      sec.open = true;
      sec.appendChild(el('summary', null, name));
      var obj = G[name].obj, sch = G[name].schema;
      Object.keys(obj).forEach(function (k) {
        var v = obj[k];
        if (typeof v !== 'number' && typeof v !== 'string') return;   // массивы и вложенное панелью не правим
        var r = row(name, k, v, sch[k]);
        rows.push(r); sec.appendChild(r);
      });
      body.appendChild(sec);
    });
    box.appendChild(body);

    var foot = el('div', 'afoot');
    var bReset = el('button', null, 'Сбросить всё');
    bReset.addEventListener('click', function () {
      if (!window.confirm('Вернуть все настройки к заводским?')) return;
      CFG.reset(); rows.forEach(function (r) { r.refresh(); });
    });
    var bSave = el('button', 'aprim', 'Выгрузить tune.js');
    bSave.title = 'Скачать файл настроек — положить его рядом с index.html и закоммитить';
    bSave.addEventListener('click', function () {
      var blob = new Blob([CFG.exportJs()], { type: 'text/javascript' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'tune.js';
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
    });
    foot.appendChild(bReset); foot.appendChild(bSave);
    box.appendChild(foot);

    document.body.appendChild(box);
    built = true;
  }

  function show() { if (!built) build(); rows.forEach(function (r) { r.refresh(); }); box.style.display = 'flex'; }
  function hide() { if (box) box.style.display = 'none'; }
  function open() { return !!box && box.style.display !== 'none'; }

  return {
    show: show, hide: hide, open: open,
    toggle: function () { open() ? hide() : show(); }
  };
};
