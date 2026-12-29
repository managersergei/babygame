/* ═══════════════ 12. ФОН ═══════════════ */
/* Каждый уровень — своя палитра, чтобы дорога не приедалась. */
var THEMES = [
  { name:'деревня', far:'forest', sky:['#4fb6e8','#9fe0f6','#dff6ff'], h1:'#8fd07a', h2:'#79c163',
    road:['#5d6472','#3c414c'], grass:'#6ab04c', sun:1,
    props:['house','tree','fence','cow','haystack','chicken','windmill','cat'], extra:['tractor','sheep','master'] },
  { name:'город', far:'city',   sky:['#6fb3d8','#bcd8ea','#e8f2f8'], h1:'#8f9bb0', h2:'#78849a',
    road:['#4e5560','#33383f'], grass:'#7d8896', sun:1, props:['loc_tower','loc_shop','dog'], extra:['bus','ambulance','garbage'] },
  { name:'пляж', far:'sea',    sky:['#38c6e8','#9fe8f6','#eafcff'], h1:'#8fd8e8', h2:'#f2dfa8',
    road:['#7a6f5c','#514738'], grass:'#f0dda4', sun:1, props:['loc_palm','loc_umbrella'], extra:['chest'] },
  { name:'джунгли', far:'jungle', sky:['#4fd0a8','#a8ecc9','#e6ffe9'], h1:'#3f9c62', h2:'#2f7a4c',
    road:['#4f5a4a','#333c30'], grass:'#3f9457', sun:1, props:['loc_jungle','loc_monkey'], extra:['chest'] },
  { name:'закат', far:'forest',   sky:['#ff7e5f','#feb47b','#ffe3c0'], h1:'#c98f5e', h2:'#a86f45',
    road:['#5a4a55','#38303a'], grass:'#b9834a', sun:1, props:['house','tree','mushroom'] },
  { name:'космос', far:'peaks',  sky:['#0b1030','#1b2450','#3a4680'], h1:'#4a4470', h2:'#37325a',
    road:['#3a3550','#232038'], grass:'#4a4470', sun:0, props:['loc_rock','loc_rocket'] },
  { name:'зима', far:'peaks', snow:1,    sky:['#8fc7e8','#cfe9f7','#ffffff'], h1:'#eaf3f9', h2:'#d5e5f0',
    road:['#6a7280','#454c58'], grass:'#e8f2f8', sun:1, props:['loc_fir','loc_snowman','bunny'] },
  { name:'луг', far:'forest',     sky:['#57c7e8','#a8ecc9','#e6ffe9'], h1:'#7fd18c', h2:'#5eb96f',
    road:['#5f6a63','#3d443f'], grass:'#67bd63', sun:1,
    props:['daisies','horse','tree','cow','fence','bush','mushroom'], extra:['sheep','tractor'] },
  { name:'пустыня', far:'dunes', sky:['#5fbfe0','#ffe0a3','#ffefcf'], h1:'#e8c98a', h2:'#d4ac63',
    road:['#6b6357','#443f38'], grass:'#dfc07f', sun:1, props:['loc_rock','house'], extra:['excavator','tow'] }
];
var themeIx = 0, themeFrom = 0, themeK = 1;   // K: 0 — ещё прежняя палитра, 1 — новая
var thCache = null, thKey = '';               // готовый смешанный набор: mix() разбирал hex 58 раз за кадр

/* Смена локации происходила за один кадр: с оранжевого заката экран мгновенно
   проваливался в почти чёрный космос. Ведём палитру к новой за ~0,8 с. */
function setTheme(ix) {
  if ((ix % THEMES.length) === (themeIx % THEMES.length)) return;
  themeFrom = themeIx; themeIx = ((ix % THEMES.length) + THEMES.length) % THEMES.length; themeK = 0;
}
function themeStep(dt) { if (themeK < 1) themeK = Math.min(1, themeK + dt * 1.25); }
var thForce = null;                       // dev: ?th=N — посмотреть конкретную локацию
function TH() {
  if (thForce !== null) return THEMES[thForce % THEMES.length];
  var b = THEMES[themeIx % THEMES.length];
  if (themeK >= 1) return b;
  var a = THEMES[themeFrom % THEMES.length];
  /* Ключ округляем до 1/24: за всю смену набор пересобирается двадцать четыре раза,
     а не каждый кадр. mix() дорогой — он парсит hex-строки. */
  var key = themeFrom + '>' + themeIx + '@' + Math.round(themeK * 24);
  if (thKey === key) return thCache;
  var late = themeK > 0.5 ? b : a;                 // некрашеное (реквизит, дальний план) переключаем разом
  thCache = {
    name: late.name, far: late.far, props: late.props, extra: late.extra,
    sun: late.sun, snow: late.snow,
    sky: [mix(a.sky[0], b.sky[0], themeK), mix(a.sky[1], b.sky[1], themeK), mix(a.sky[2], b.sky[2], themeK)],
    h1: mix(a.h1, b.h1, themeK), h2: mix(a.h2, b.h2, themeK),
    road: [mix(a.road[0], b.road[0], themeK), mix(a.road[1], b.road[1], themeK)],
    grass: mix(a.grass, b.grass, themeK)
  };
  thKey = key;
  return thCache;
}

/* Кеш градиентов. Небо, трава и асфальт зависят только от палитры и размера окна,
   а пересоздавались каждый кадр — по три объекта CanvasGradient на кадр в мусор.
   Ключ включает фазу смены локации: она квантуется до 1/24, так что за всю смену
   градиент пересобирается двадцать четыре раза, а не сто. */
var GRD = {}, grdKey = '';
function grd(name, make) {
  var t = TH();
  var key = W + 'x' + H + '|' + themeIx + '>' + themeFrom + '@' + Math.round(themeK * 24);
  if (key !== grdKey) { GRD = {}; grdKey = key; }
  return GRD[name] || (GRD[name] = make(t));
}

/* В 3D-игре под гаражом, выбором режима, знакомством, покраской, ремонтом и мойкой лежит снимок самой 3D-местности
   (Plat3D.backdrop). Он заменяет сразу все слои: небо рисует его целиком, остальные слои молчат. Первый показ проявляется
   за 0,4 с поверх 2D-фона, а не щёлкает. */
var BG3 = { garage: 1, gamemode: 1, mode: 1, name: 1, intro: 1, paint: 1, repair: 1, wash: 1, lesson: 1, ask: 1 }, bg3Raw = false, bg3On = false;
/* Вопрос и урок посреди поездки рисует сама поездка — снимок нужен только поверх мастерской, покраски и мойки. */
function bg3Here() { return !!BG3[state] && !(state === 'lesson' && les.from === 'lane') && !(state === 'ask' && ask.bg === 'play'); }
function bg3() {
  if (bg3Raw || !bg3Here() || typeof Plat3D === 'undefined' || !R3D.want(P3.on)) return null;
  return Plat3D.backdrop();
}
/* Решает только небо, раз в кадр: иначе снимок, готовый посреди кадра, гасил дорогу под уже нарисованным 2D-небом. */
function bg3Ready() { return bg3On && !bg3Raw; }
/* Снимок фона ещё делается или как раз проявляется: 2D-слои видны доли секунды. */
function bg3Soon() { return bg3Here() && (bg3Raw || (!bg3On && Plat3D.stats().st !== -1 && !Plat3D.stats().bdDead)); }
function drawBg3(b) {
  var a = b.t0 ? clamp((performance.now() - b.t0) / 400, 0, 1) : 1;
  if (a < 1) { bg3Raw = true; drawSky(); drawClouds(); drawFar(); drawRoad(); drawProps(); bg3Raw = false; }
  g.save(); g.globalAlpha = a; g.drawImage(b.c, 0, 0, W, H); g.restore();
}

function drawSky() {
  if (!bg3Raw) { var b3 = bg3(); bg3On = !!b3; if (b3) { drawBg3(b3); return; } }
  var t = TH();
  var sky = grd('sky', function (th) {
    var q = g.createLinearGradient(0, 0, 0, roadTop());
    q.addColorStop(0, th.sky[0]); q.addColorStop(0.55, th.sky[1]); q.addColorStop(1, th.sky[2]);
    return q;
  });
  g.fillStyle = sky; g.fillRect(0, 0, W, roadTop() + 2 * S);
  if (t.sun) spr('sun', W * (H < 500 ? 0.765 : 0.87), (H < 500 ? 84 : 160) * S + Math.sin(T * 0.7) * 6 * S, 118 * S, { mid: true });
  else {
    /* Звёзды были приклеены к экрану: дорога ехала, небо стояло. Даём им
       собственный медленный параллакс — как самому дальнему слою. */
    var scr0 = (bgX == null ? carX : bgX) * 0.04;
    g.save(); g.fillStyle = '#fff9d6';
    for (var i = 0; i < 26; i++) {
      var sx2 = ((((i * 137) % 100) / 100 * W - scr0) % W + W) % W;
      var sy2 = ((i * 71) % 40) / 100 * H;
      g.globalAlpha = 0.35 + Math.abs(Math.sin(T * 0.8 + i)) * 0.5;
      g.beginPath(); g.arc(sx2, sy2, 2.2 * S, 0, TAU); g.fill();
    }
    g.restore();
  }
  airLayer(t);
}

/* Воздух локации. Раньше девять мест отличались только палитрой: в «зиме» не было
   ни снежинки, на «закате» не летело ни листа. Всё процедурное — ни одного ассета,
   ни одной частицы в общем пуле, на кадр это 18–26 мелких заливок. */
function airLayer(t) {
  var n, i, k, x, y;
  var scroll = (bgX == null ? carX : bgX);
  if (t.snow) {                                            // зима: снег
    g.save(); g.fillStyle = '#ffffff';
    for (i = 0; i < 26; i++) {
      k = (i * 0.618) % 1;
      x = (((k * W * 1.3 - T * (14 + k * 26) * S - scroll * 0.08) % (W + 60 * S)) + W + 60 * S) % (W + 60 * S) - 30 * S;
      y = ((T * (26 + k * 34) * S + k * H) % (roadTop() + 40 * S));
      g.globalAlpha = 0.45 + k * 0.4;
      g.beginPath(); g.arc(x + Math.sin(T * 1.4 + i) * 9 * S, y, (1.6 + k * 2.2) * S, 0, TAU); g.fill();
    }
    g.restore();
  } else if (t.name === 'закат') {                         // листья по ветру
    g.save();
    for (i = 0; i < 12; i++) {
      k = (i * 0.618) % 1;
      x = (((k * W * 1.3 - T * (48 + k * 40) * S - scroll * 0.12) % (W + 60 * S)) + W + 60 * S) % (W + 60 * S) - 30 * S;
      y = -30 * S + ((T * (18 + k * 22) * S + k * H * 0.5) % (roadTop() + 50 * S));   // влетают из-за верхней кромки, а не возникают в небе
      g.globalAlpha = 0.55;
      g.fillStyle = k > 0.6 ? '#e07a3f' : k > 0.3 ? '#c9552e' : '#e6a94f';
      g.save(); g.translate(x, y + Math.sin(T * 2 + i) * 12 * S); g.rotate(T * 2 + i);
      g.beginPath(); g.ellipse(0, 0, 7 * S, 3.4 * S, 0, 0, TAU); g.fill(); g.restore();
    }
    g.restore();
  } else if (t.name === 'пустыня') {                       // позёмка песка у горизонта
    g.save(); g.fillStyle = '#e8d3a0';
    for (i = 0; i < 14; i++) {
      k = (i * 0.618) % 1;
      x = (((k * W * 1.3 - T * (90 + k * 80) * S - scroll * 0.2) % (W + 80 * S)) + W + 80 * S) % (W + 80 * S) - 40 * S;
      y = roadTop() - 30 * S - k * 60 * S;
      g.globalAlpha = 0.16 + k * 0.14;
      g.beginPath(); g.ellipse(x, y, (26 + k * 40) * S, 2.4 * S, 0, 0, TAU); g.fill();
    }
    g.restore();
  } else if (t.name === 'джунгли') {                       // светлячки
    g.save(); g.fillStyle = '#eaff9c';
    for (i = 0; i < 14; i++) {
      k = (i * 0.618) % 1;
      x = (((k * W * 1.3 - scroll * 0.25) % (W + 40 * S)) + W + 40 * S) % (W + 40 * S) - 20 * S;
      y = 120 * S + k * (roadTop() - 160 * S) + Math.sin(T * 1.1 + i) * 18 * S;
      g.globalAlpha = 0.25 + Math.abs(Math.sin(T * 2.2 + i * 1.7)) * 0.6;
      g.beginPath(); g.arc(x + Math.cos(T * 0.9 + i) * 14 * S, y, 2.6 * S, 0, TAU); g.fill();
    }
    g.restore();
  } else if (t.name === 'пляж') {                          // блики над водой
    g.save(); g.fillStyle = '#ffffff';
    for (i = 0; i < 10; i++) {
      k = (i * 0.618) % 1;
      x = (((k * W * 1.3 - scroll * 0.18) % (W + 40 * S)) + W + 40 * S) % (W + 40 * S) - 20 * S;
      y = roadTop() - 70 * S - k * 40 * S;
      g.globalAlpha = 0.1 + Math.abs(Math.sin(T * 3 + i)) * 0.35;
      g.beginPath(); g.ellipse(x, y, (10 + k * 14) * S, 1.8 * S, 0, 0, TAU); g.fill();
    }
    g.restore();
  }
}
var bgX = null;                       // если задан — параллакс считается от него, а не от carX
/* pad — сколько лишних плиток держать за правым краем: нужно слоям, чей рисунок шире отступа. */
function layer(rate, period, fn, pad) {
  var scroll = (bgX == null ? carX : bgX) * rate, base = Math.floor(scroll / period);
  var off = scroll - base * period, n = Math.ceil(W / period) + 2 + (pad || 0);
  for (var i = -1; i < n; i++) fn(i * period - off, base + i);   // индекс мировой, не экранный
}
/* Дальний план. Без него над горизонтом висит пустое небо, а «город» выглядит
   как три домика в поле. Всё процедурное и привязано к МИРОВОМУ индексу,
   иначе слой телепортируется при прокрутке. */
function h1r(i) { var x = Math.sin(i * 127.1) * 43758.5453; return x - Math.floor(x); }

/* Дальний план — снимки тех же гранёных холмов, гор, елей и домов, что в 3D (tools/shoot-toys.mjs, far_*). Снимок белый или
   светлый, место красит его умножением, как instanceColor в 3D. Крашеные копии помним: на место их три-шесть, смена места
   пересобирает набор двадцать четыре раза. */
var TINT = {}, tintN = 0;
function tinted(nm, col) {
  var im = imgOf(nm), c = TINT[nm + col], x;
  if (c || !ok(im)) return c;
  if (++tintN > 24) { TINT = {}; tintN = 1; }
  c = TINT[nm + col] = document.createElement('canvas'); c.width = iw(im); c.height = ih(im); x = c.getContext('2d');
  x.drawImage(im, 0, 0); x.globalCompositeOperation = 'multiply'; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height);
  x.globalCompositeOperation = 'destination-in'; x.drawImage(im, 0, 0);                  // умножение залило и пустое место: возвращаем контур
  return c;
}
/* Ряд снимков на горизонте: lo…lo+hi — рост, cols — краски по кругу. Холм шире шага, поэтому стоит правым краем и ряд длиннее кадра. */
function farRow(nm, rate, period, lo, hi, cols) {
  var hb = grassTop() + 6 * S;
  layer(rate, period * S, function (x, i) {
    var r = h1r(i * 3.7), r2 = h1r(i * 8.1), h = (lo + r2 * hi) * S, im = tinted(nm, cols[Math.floor(h1r(i * 2.3) * cols.length)]);
    if (!im) return;
    var w = h * im.width / im.height, x1 = x + (1 + r * 0.6) * period * S;
    if (nm === 'far_hill' && i % 2) { g.save(); g.translate(x1 - w, 0); g.scale(-1, 1); g.drawImage(im, -w, hb - h, w, h); g.restore(); }      // через один — зеркально: гряда не повторяется
    else g.drawImage(im, x1 - w, hb - h, w, h);
  }, 3);
}
var CITY_COL = ['#f4a6a6', '#a6d1f4', '#f4e0a6', '#bfe8c2', '#d9c2f0'];
function drawFar() {
  if (bg3Ready()) return;
  var t = TH(), k = t.far, hb = grassTop() + 6 * S;
  function pale(c) { return haze(mix(c, t.h2, 0.2), 0.4); }
  if (k === 'peaks') farRow('far_peak', 0.08, 330, 190, 90, ['#ffffff']);
  farRow('far_hill', 0.11, 560, 165, 60, [haze(t.h2, 0.45)]);
  if (k === 'city') { farRow('far_city', 0.15, 125, 130, 130, CITY_COL.map(pale)); farRow('far_city', 0.24, 190, 80, 120, CITY_COL.map(function (c) { return mix(c, '#ffffff', 0.12); })); return; }
  farRow('far_hill', 0.2, 430, 85, 60, [haze(t.h1, 0.12)]);
  if (k === 'sea') {                                       // море — перед дальними холмами, сразу за песком
    g.fillStyle = grd('sea', function () {
      var q = g.createLinearGradient(0, hb - 62 * S, 0, hb); q.addColorStop(0, '#2fb4d6'); q.addColorStop(1, '#8fe0ec'); return q;
    });
    g.fillRect(0, hb - 62 * S, W, 62 * S);
    g.fillStyle = 'rgba(255,255,255,.5)';
    layer(0.26, 150 * S, function (x, i) { var r = h1r(i * 2.9); g.fillRect(x, hb - (8 + r * 44) * S, (26 + r * 34) * S, 3 * S); });
  }
}
/* Опушка на верхней кромке травы: рощами, то гуще и выше, то с просветом; в каждой свой лес — еловый или круглый (как updFar в 3D). */
function forest(t, gt) {
  if (t.far !== 'forest' && t.far !== 'jungle') return;
  var col = mix(t.h1, '#ffffff', 0.62);
  layer(0.5, 135 * S, function (x, i) {
    var a = h1r(i * 1.9 + 3), b = h1r(i * 2.7 + 5), gr = Math.sin(i * 0.37) + Math.sin(i * 0.83 + 1.7) * 0.6;
    if (a < 0.3 - gr * 0.22) return;
    var im = tinted(t.far === 'jungle' ? 'far_jungle' : h1r(Math.floor(i / 5) * 3.1) < (t.name === 'луг' ? 0.72 : 0.42) ? 'far_round' : 'far_fir', col), h = (125 + b * 60 + gr * 20) * S;
    if (im) g.drawImage(im, x, gt + (10 + a * 16) * S - h, h * im.width / im.height, h);
  }, 1);
}
/* Кто может ехать по дороге навстречу обгону, а кто только стоит на обочине. */
var TRAFFIC_KIND = { car_red:1, bus:1, ambulance:1, tractor:1, garbage:1, tow:1, excavator:1 };
/* Рост рамки файла. На экране предмет к герою относится как в 3D: VIEW3 (17b-plat3d.js) × 146 (рост трака), делённое на долю рамки
   под моделью, — её печатает tools/shoot-toys.mjs. Забор и технику читает и 3D: их числа не трогать, 2D множит сам. */
var PROP_H = { car_red:76, cow:101, horse:111, chicken:39, fence:46, haystack:88, windmill:307, daisies:70,
               house:219, tree:261, bush:146, loc_tower:336, loc_shop:197, loc_palm:263,
               loc_umbrella:151, loc_jungle:263, loc_monkey:64, loc_rock:98, loc_rocket:263,
               loc_fir:260, loc_snowman:105, cat:49, dog:53, bunny:47, mushroom:85,
               chest:57, sheep:79, bus:118, ambulance:112, excavator:122, tractor:118,
               garbage:116, tow:114, master:117, aut:244, adobe:207, mesa:130, houseB:275, houseD:230,
               barn:245, stilt:224, hut:209, dome:160, cabin:192, tent:175, lamp:213, tree3:230, crater:26 };
/* Место переодевает ряд, как ALT и низкий ряд в 3D: в пустыне глинобитный дом и столовая гора, осенью рыжее дерево, у дороги — своё растение. */
var LOOK = { 'деревня': { house:'houseB' }, 'закат': { house:'houseD', tree:'aut', bush:'bushA' }, 'пустыня': { house:'adobe', loc_rock:'mesa', bush:'cactus' },
             'космос': { house:'dome', bush:'crystal' }, 'пляж': { house:'stilt', tree:'loc_palm', bush:'palmlet' }, 'зима': { house:'cabin', tree:'loc_fir', bush:'loc_fir' },
             'город': { house:'loc_tower' }, 'джунгли': { house:'hut', tree:'loc_jungle' } };
/* Чем живёт место, как ROW и LOW в 3D (33b-lane3d.js): дома, деревья и жители вдоль «руля»; мелочь у обочины и на лужайке поездки. */
var PLACE = {
  'деревня': ['house tree houseB barn cow tree3 haystack windmill tree horse', 'bush tulip daisies stump rock mushroom'],
  'город':   ['loc_tower lamp loc_shop tree lamp loc_tower tree3 bus lamp loc_shop dog', 'planter bench hydrant planter bush'],
  'пляж':    ['loc_palm stilt loc_umbrella loc_palm chest stilt loc_umbrella loc_palm', 'palmlet shell rock starfish palmlet'],
  'джунгли': ['loc_jungle hut loc_palm loc_monkey loc_jungle hut fern', 'fern mushroom rock tulip fern'],
  'закат':   ['houseD aut mushroom house aut haystack', 'bushA mushroom stump rock daisies'],
  'космос':  ['loc_rocket crystal dome loc_rock crystal dome crater', 'crystal crater loc_rock'],
  'зима':    ['cabin loc_fir loc_snowman loc_fir bunny cabin loc_fir', 'loc_fir drift stump drift rock'],
  'луг':     ['tree horse tree3 cow tree haystack bush tree3 mushroom', 'tulip bush mushroom daisies rock'],
  'пустыня': ['adobe cactus tent mesa adobe cactus mesa', 'cactus rock dry mesa']
};
/* Полуширина пятна на земле: у дерева и зонтика — по стволу, а не по кроне. */
function footW(nm, h) { return sprW(nm, h) * (/tree|aut|palm|jungle|umbr|fir/.test(nm) ? 0.2 : /mill|tower|rocket/.test(nm) ? 0.3 : 0.42); }
function look(nm) { var a = LOOK[TH().name]; return a && a[nm] || nm; }
var LOW_H = { bush:134, bushA:74, cactus:78, crystal:60, palmlet:70, loc_fir:88, stump:40, tulip:46, rock:38, fern:56, planter:46, bench:46, hydrant:46, shell:20, starfish:16, drift:32, dry:42, crater:24,
              mushroom:62, daisies:54, loc_rock:52, mesa:44 };
function lowH(nm) { return LOW_H[nm] || PROP_H[nm] || 60; }
/* Переезд. Рельсы уходят от горизонта на зрителя и пересекают дорогу целиком,
   поезд идёт по ним наискось — сверху вниз, а не вдоль дороги. */
function railGeom(sx) {
  var x0 = sx + 78 * S, y0 = roadTop() - 34 * S,   // дальний конец — за дорогой
      x1 = sx - 104 * S, y1 = GY + 104 * S;        // ближний конец — перед дорогой
  return { x0: x0, y0: y0, x1: x1, y1: y1, ang: Math.atan2(y1 - y0, x1 - x0) };
}
/* За дорогой путь плавно доворачивает к зрителю: иначе состав шёл бы прямо в стоящую машинку. */
function railAt(G, t) {
  var q = Math.max(0, t - 0.6);
  return [G.x0 + (G.x1 - G.x0) * (t - q + 0.4 * (1 - Math.exp(-q / 0.4))), G.y0 + (G.y1 - G.y0) * t];
}
function drawRail(o, sx) {
  var G = railGeom(sx), P = [], t, i, m, a, b;
  for (t = 0; t < 9 && (!P.length || a[1] < H + 60 * S); t += 0.03 + 0.07 * Math.min(t, 1)) {   // до нижнего края кадра
    a = railAt(G, t); b = railAt(G, t + 0.01); m = Math.atan2(b[1] - a[1], b[0] - a[0]);
    P.push([a[0], a[1], -Math.sin(m) * S, Math.cos(m) * S, Math.min(t, 1.1), m]);
  }
  function strip(off, grow, w, wg, col) {                  // лента вдоль пути: сдвиг от оси и полуширина растут к зрителю
    g.fillStyle = col; g.beginPath();
    for (i = 0; i < P.length * 2; i++) {
      var q = P[i < P.length ? i : P.length * 2 - 1 - i], d = off + grow * q[4] + (i < P.length ? 1 : -1) * (w + wg * q[4]);
      g.lineTo(q[0] + q[2] * d, q[1] + q[3] * d);
    }
    g.fill();
  }
  g.save();
  var hl = tinted('far_hill', mix(TH().grass, '#1c3a2a', 0.06));                   // холм с тоннелем: поезд выходит из него, а не из воздуха
  if (hl) g.drawImage(hl, G.x0 - 136 * S, roadTop() - 142 * S, 300 * S, 144 * S);
  lazyImg('wagon'); lazyImg('tunnel'); trainSpr('tunnel', G, 0, 0);
  g.save(); g.beginPath(); g.rect(0, GY + 236 * S, W, H); g.clip(); strip(0, 0, 40, 96, mix(TH().grass, '#1a1230', 0.1)); g.restore();      // лужайка стекает к зрителю вместе с путём
  g.globalAlpha = 0.55; strip(0, 0, 24, 40, '#93856c'); g.globalAlpha = 1;
  g.fillStyle = '#6b5a45';
  P.forEach(function (q) {
    g.save(); g.translate(q[0], q[1]); g.rotate(q[5]);
    g.fillRect(-(2.5 + 4 * q[4]) * S, -(20 + 40 * q[4]) * S, (5 + 8 * q[4]) * S, (40 + 80 * q[4]) * S);
    g.restore();
  });
  strip(-11, -20, 2, 3, '#aab3c2'); strip(11, 20, 2, 3, '#aab3c2');
  g.restore();
  spr('crossing', sx + 176 * S, roadTop() + 8 * S, 159 * S);   // знак у обочины, за дорогой
  if (o.train) {
    /* Настоящий переезд: две лампы, попеременно и плавно. Была одна и рубленым
       квадратом на 12 рад/с — почти четыре вспышки в секунду. */
    var ph = Math.sin(T * 4.4), lx = sx + 176 * S, ly = roadTop() - 88 * S;   // линзы нарисованы на знаке, огонь ложится точно в них
    g.save();
    for (var lb = 0; lb < 2; lb++) {
      var k = clamp((lb ? -ph : ph) * 0.5 + 0.5, 0, 1);
      g.globalAlpha = 0.35 + 0.65 * k;
      g.fillStyle = '#ff4b4b';
      g.beginPath(); g.arc(lx + (lb ? 14.6 : -14.6) * S, ly, 10 * S, 0, TAU); g.fill();
      g.globalAlpha = 0.18 * k;
      g.beginPath(); g.arc(lx + (lb ? 14.6 : -14.6) * S, ly, 24 * S, 0, TAU); g.fill();
    }
    g.restore();
  }
}
/* Состав: голова на o.p, вагоны — дальше к горизонту. Шаг пропорционален масштабу,
   поэтому на экране вагоны идут вплотную и уменьшаются вдаль. Геометрия рельсов не меняется. */
function trainScale(p) { return 0.45 + 0.85 * Math.min(p, 1.1); }
function trainSegs(o) {
  var res = [], p = o.p, n = 1 + (o.cars || TUNE.trainCars), i;
  for (i = 0; i < n; i++) { res.push(p); p -= TUNE.trainSeg * trainScale(p); }
  return res;
}
function trainOnLane(o) {                          // хоть один вагон стоит на полосе машинки
  var s = trainSegs(o), i;
  for (i = 0; i < s.length; i++) if (s[i] > 0.30 && s[i] < 0.62) return true;
  return false;
}
/* Паровоз, вагон и тоннель сняты в одной рамке: начало координат модели — в четверти высоты файла от низа. */
function trainSpr(nm, G, p, rot) {
  var pt = railAt(G, p), h = 205 * S * trainScale(Math.max(0, p));
  if (pt[1] - h < H) spr(nm, pt[0], pt[1] + h * 0.25, h, { rot: rot });
  return pt;
}
function drawTrain(near) {          // near=false — дальняя половина состава, true — ближняя (поверх машинки)
  if (state !== 'play' && state !== 'lesson') return;
  for (var i = 0; i < objs.length; i++) {
    var o = objs[i];
    if (o.t !== 'rail' || !o.train && !o.done) continue;
    if (o.train) o.pT = T;
    /* Игра закончила переезд (o.done), а состав доезжает сам, пока не уйдёт за нижний край. На старте он ещё целиком в тоннеле. */
    var G = railGeom(scr(o)), segs = trainSegs(o), dp = (T - (o.pT || 0)) * (o.hz || 1) * 2 / TUNE.trainPass - 0.8 * Math.max(0, 0.3 - o.p);
    for (var j = segs.length - 1; j >= 0; j--) {       // дальние вагоны рисуем первыми
      var p = segs[j] + dp, k = trainScale(Math.max(0, p));
      if (p < -0.25 || (p >= 0.5) !== !!near) continue;
      g.save();
      if (p < 0.3) {                                   // из ворот: виден только проём и то, что перед ним
        var x = G.x0, y = G.y0;
        g.beginPath(); g.moveTo(x + 21 * S, y + 14 * S); g.lineTo(x + 21 * S, y - 36 * S); g.arc(x - 3 * S, y - 36 * S, 24 * S, 0, -Math.PI * 0.75, true);
        g.lineTo(x - 300 * S, y); g.lineTo(x - 300 * S, y + 300 * S); g.lineTo(x + 60 * S, y + 300 * S); g.clip();
      }
      var pt = trainSpr(j ? 'wagon' : 'train', G, p, Math.sin(T * 22 + j) * 0.012);
      g.restore();
      if (j === 0 && p > 0.05 && p < 0.9) {
        /* Дым: три клуба, каждый поднимается, расплывается и тает. Состав едет вниз-влево,
           поэтому дым отстаёт вправо-вверх; раньше он обгонял паровоз. Выходит из трубы. */
        g.save();
        for (var pf = 0; pf < 3; pf++) {
          var t2 = ((T * 0.55 + pf / 3) % 1);
          g.globalAlpha = 0.5 * (1 - t2);
          g.fillStyle = '#e8ecf2';
          g.beginPath();
          g.arc(pt[0] - 20 * S * k + t2 * 44 * S * k, pt[1] - 98 * S * k - t2 * 60 * S * k,
                (9 + t2 * 16) * S * k, 0, TAU);
          g.fill();
        }
        g.restore();
      }
    }
  }
}

/* Занято ли место у обочины предметом, который прилетел со спавном. Фоновый ряд
   про них не знает, и корова вставала прямо на куст — на скриншоте это первое, что
   бросается в глаза. */
function propBusy(cx) {
  for (var i = 0; i < objs.length; i++) {
    var o = objs[i];
    if (o.t !== 'prop' && o.t !== 'traffic') continue;
    if (Math.abs(((o.x - carX) + CARX) - cx) < 150 * S) return true;
  }
  return false;
}

/* ── Ряды у обочины ──
   Что стоит в плитке ряда, решается ОДИН раз — пока она за правым краем, — и держится, пока
   плитка не уедет за левый. Раньше решение принималось заново каждый кадр: слои идут с разной
   скоростью, и дерево возникало посреди кадра, как только от него отъезжал предмет со спавна,
   дальний сосед или машинка, а при смене локации подменялся сразу весь ряд. */
var ROW = { far: {}, near: {} }, rowKey = '', rowEpoch = 0;
var STILL = { garage:1, gamemode:1, mode:1, name:1, intro:1 };   // машинка стоит: предмет не должен её заслонять
function rowDecide(row, i, cx, still) {
  if (still && (Math.abs(cx - CARX) < 150 * S || Math.abs(cx - W / 2) < 210 * S)) return { nm: '' };
  if (propBusy(cx)) return { nm: '' };                    // здесь уже стоит предмет со спавна
  if (row === 'near') {
    for (var q in ROW.far) if (ROW.far[q].nm && Math.abs(cx - ROW.far[q].cx) < 120 * S) return { nm: '' };
    return { nm: look('bush') };
  }
  var pr = TH().props || ['house', 'tree'], nm = pr[(i % pr.length + pr.length) % pr.length];
  return { nm: look(nm) };
}
/* Плитка ряда или null, если рисовать нечего. */
function rowSlot(row, i, cx, still) {
  var s = ROW[row][i];
  if (!s) { s = ROW[row][i] = rowDecide(row, i, cx, still); s.a = 1; }
  s.cx = cx; s.seen = T;
  if (!s.nm) return null;
  if (!ok(imgOf(s.nm))) {                                 // картинка ещё грузится: в пути место останется пустым
    s.a = 0;
    if (!still && cx < W + 200 * S) s.nm = '';
    return null;
  }
  if (s.a < 1) s.a = cx > W + 200 * S ? 1 : Math.min(1, s.a + 0.04);   // догрузилась на стоячем экране — проявляем
  return s;
}
function rowPrune(row) { for (var k in ROW[row]) if (ROW[row][k].seen !== T) delete ROW[row][k]; }

function drawProps() {
  if (bg3Ready()) return;
  var pb = grassTop() + 46 * S;              // дальний ряд — по верхней трети травы
  var still = !!STILL[state], key = W + 'x' + H + '|' + S + '|' + still + '|' + rowEpoch + '|' + thForce;
  if (key !== rowKey) { rowKey = key; ROW.far = {}; ROW.near = {}; }   // новая сцена — ряды с чистого листа
  /* Скорость ряда — по тому, где он стоит на траве: у горизонта 0,44 (опушка), у асфальта 1.
     При 0,55 дерево на середине травы ехало почти вместе с машинкой, скользя по земле. */
  layer(0.74, 430 * S, function (x, i) {
    var cx = x + 90 * S, s = rowSlot('far', i, cx, still);
    if (!s) return;
    var nm = s.nm, fen = nm === 'fence', hh = (fen ? 83 : PROP_H[nm] || 150) * S, ww = sprW(nm, hh) * (fen ? 1.5 : 0.5);
    s.ww = ww;
    g.save(); g.globalAlpha *= s.a;
    if (!fen) ground(cx, pb - 1 * S, footW(nm, hh));
    if (fen) fenceRun(cx, pb, hh, 3); else spr(frameOf(nm, i), cx, pb, hh, withMove(nm, i, hh, s.a < 1 ? { alpha: s.a } : null));
    tufts(cx, pb, ww * 0.8, i);
    g.restore();
  }, 1);
  // ближний ряд кустов: на траве, а не на асфальте (раньше стоял на roadTop + 14*S, то есть внутри дороги)
  var bb = roadTop() - 14 * S;
  layer(0.92, 260 * S, function (x, i) {
    if (i % 2) return;
    var cx = x + 40 * S, s = rowSlot('near', i, cx, still);
    if (!s) return;
    var nm = s.nm, hh = LOW_H[nm] * S; s.ww = sprW(nm, hh) * 0.5;
    g.save(); g.globalAlpha *= s.a;
    ground(cx, bb - 1 * S, s.ww * 0.7);
    spr(nm, cx, bb, hh, withMove(nm, i, hh, {}));
    tufts(cx, bb, 20 * S, i * 1.7);
    g.restore();
  }, 1);
  rowPrune('far'); rowPrune('near');
}
function drawClouds() {
  if (bg3Ready() || !TH().sun) return;                      // в космосе облаков нет
  /* Собственный ветер: слой облаков раньше двигался только вместе с машинкой,
     и на всех стартовых экранах мир стоял стоп-кадром. ~11*S px/с — это дрейф,
     облако пересекает кадр примерно за две минуты. */
  var save = bgX;
  bgX = (bgX == null ? carX : bgX) + T * 90 * S;
  layer(0.12, 560 * S, function (x, i) {
    spr('cloud', x + 100 * S, 64 * S + ((i * 137) % 5) * 38 * S, 104 * S, { mid: true, alpha: 0.95 });
  });
  bgX = save;
}
/* Горизонт: верх асфальта. Машинка едет по GY, а полотно начинается заметно выше —
   так дорога выглядит широкой, а дома и деревья честно стоят за ней. */
function roadTop() { return GY - 52 * S; }

/* Высота полосы земли между холмами и асфальтом. Была 28*S — дом высотой 113*S стоял
   на 24*S травы и читался как наклейка на стыке двух заливок. */
var GRASS_H = 104;
function grassTop() { return roadTop() - (GRASS_H - 2) * S; }

function drawRoad() {
  if (bg3Ready()) return;
  var top = roadTop(), t = TH(), gt = grassTop();
  g.fillStyle = grd('grass', function (th) {                               // трава светлее у горизонта
    var q = g.createLinearGradient(0, gt, 0, top + 2 * S);
    q.addColorStop(0, mix(th.grass, th.sky[2], 0.30)); q.addColorStop(1, th.grass);
    return q;
  });
  g.fillRect(0, gt, W, top - gt + 2 * S);                                 // обочина
  /* Мягкие пятна на траве вместо ровной плиты. Прямоугольные полосы пробовал —
     читаются как блоки, стало хуже; овалы с низким контрастом дают только глубину. */
  g.save();
  g.globalAlpha = 0.25; g.fillStyle = mix(t.grass, '#ffffff', 0.16);
  layer(0.70, 300 * S, function (x, i) {
    var r = h1r(i * 4.3);
    g.beginPath();
    g.ellipse(x + 90 * S, gt + (top - gt) * (0.35 + r * 0.4), (70 + r * 90) * S, (10 + r * 12) * S, 0, 0, TAU);
    g.fill();
  });
  g.restore();
  g.fillStyle = grd('haze', function () {                                 // мягкая дымка вместо белой линейки
    var q = g.createLinearGradient(0, gt - 10 * S, 0, gt + 26 * S);
    q.addColorStop(0, 'rgba(255,255,255,.30)'); q.addColorStop(1, 'rgba(255,255,255,0)');
    return q;
  });
  g.fillRect(0, gt - 10 * S, W, 36 * S);
  forest(t, gt);
  var y0 = GY + 62 * S, x, i, per = 130;                                    // ближний край асфальта
  g.fillStyle = grd('road', function (th) {
    var q = g.createLinearGradient(0, top, 0, y0);
    q.addColorStop(0, mix(th.road[0], th.road[1], 0.35)); q.addColorStop(1, th.road[0]);
    return q;
  });
  g.fillRect(0, top, W, y0 - top + S);
  g.fillStyle = grd('edge', function () {                                   // тень бордюра на асфальте
    var q = g.createLinearGradient(0, top + 10 * S, 0, top + 24 * S);
    q.addColorStop(0, 'rgba(0,0,0,.22)'); q.addColorStop(1, 'rgba(0,0,0,0)'); return q;
  });
  g.fillRect(0, top + 10 * S, W, 14 * S);
  curb(top - 4 * S, 8, 6); curb(y0, 9, 7);
  g.fillStyle = '#f4f4ee'; g.beginPath();
  for (i = gFrom(per); (x = gx(i * per * S, GY + 34 * S)) < W; i++) {
    var x2 = gx(i * per * S, GY + 39 * S), k = gk(GY + 34 * S) * 66 * S, k2 = gk(GY + 39 * S) * 66 * S;
    g.moveTo(x, GY + 34 * S); g.lineTo(x + k, GY + 34 * S); g.lineTo(x2 + k2, GY + 39 * S); g.lineTo(x2, GY + 39 * S);
  }
  g.fill();
  nearLawn(t, y0 + 16 * S);
}

/* Земля от дороги к зрителю — в перспективе, как в 3D: чем ниже строка, тем крупнее и быстрее. На линии колёс (GY) масштаб ровно 1,
   поэтому предметы, бордюр и лужайка едут вместе. gk — масштаб строки, gx — где на экране точка мира X. */
function gk(y) { return 1 + (y - GY) / (330 * S); }
function gx(X, y) { return W / 2 + (X - carX) * gk(y); }
function gFrom(per) { return Math.floor((carX - W * 0.7) / (per * S)); }
/* Красно-белый бордюр: верхняя грань и лицевая, темнее. */
function curb(y, h, f) {
  var y1 = y + h * S, y2 = y1 + f * S, i, x;
  g.fillStyle = '#ffffff'; g.fillRect(0, y, W, y2 - y);
  g.fillStyle = '#e63946'; g.beginPath();
  for (i = Math.floor(gFrom(44) / 2) * 2; (x = gx(i * 44 * S, y)) < W + 60 * S; i += 2) {
    var a = gx(i * 44 * S, y1), b = gx((i + 1) * 44 * S, y1);
    g.moveTo(x, y); g.lineTo(gx((i + 1) * 44 * S, y), y); g.lineTo(b, y1); g.lineTo(b, y2); g.lineTo(a, y2); g.lineTo(a, y1);
  }
  g.fill();
  g.fillStyle = 'rgba(30,10,40,.2)'; g.fillRect(0, y1, W, y2 - y1);
}
/* Пучки травы гранями: три клина, правая половина каждого темнее. Все — двумя заливками. */
function blades(list, col) {
  for (var n = 0; n < 2; n++) {
    g.fillStyle = mix(col, n ? '#0c2a18' : '#ffffff', n ? 0.34 : 0.04); g.beginPath();
    list.forEach(function (q) {
      for (var j = -1; j < 2; j++) {
        var x = q[0] + j * q[2] * 0.3, h = q[2] * (j ? 0.72 : 1), tx = x + j * q[2] * 0.34, w = q[2] * 0.17;
        g.moveTo(tx, q[1] - h); g.lineTo(x + (n ? w : -w), q[1]); g.lineTo(x, q[1]);
      }
    });
    g.fill();
  }
}
/* Лужайка перед дорогой: трава, песок, снег или плитка места, на ней — его мелочь (PLACE), ниже — срез земли. Что стоит на месте,
   решается, пока оно за краем кадра: при смене места предметы не подменяются на глазах. */
var EARTH = { 'зима': '#8fa3bd', 'город': '#6d737e', 'космос': '#3d3763', 'пляж': '#c9a468', 'пустыня': '#a8733c' }, LAWN = {};
function nearLawn(t, y) {
  var yE = GY + 236 * S, yF = yE + 46 * S, i, r, x, q, row, city = t.name === 'город', list = [], rails = objs.filter(function (o) { return o.t === 'rail'; });
  g.fillStyle = grd('lawn', function (th) {
    var c = th.grass, l = g.createLinearGradient(0, y, 0, yE);
    l.addColorStop(0, mix(c, '#000000', 0.05)); l.addColorStop(1, c); return l;
  });
  g.fillRect(0, y, W, yE - y + S);
  g.fillStyle = mix(t.grass, '#1a1230', 0.22); g.fillRect(0, yE, W, yF - yE);
  if (H > yF) {
    q = EARTH[t.name] || '#8a5a38';
    g.fillStyle = q; g.fillRect(0, yF, W, H - yF);
    g.fillStyle = mix(q, '#1a0f14', 0.28); g.beginPath();                    // камешки в срезе
    for (i = gFrom(120); (x = gx(i * 120 * S, yE)) < W + 60 * S; i++) {
      var yy = yF + (26 + h1r(i * 5.7) * 80) * S, w = (12 + h1r(i * 2.2) * 16) * S; x += h1r(i * 3.3) * 90 * S;
      g.moveTo(x - w, yy); g.lineTo(x - w * 0.4, yy - w * 0.6); g.lineTo(x + w * 0.7, yy - w * 0.5); g.lineTo(x + w, yy + w * 0.2); g.lineTo(x, yy + w * 0.5);
    }
    g.fill();
  }
  if (city) {                                                               // тротуар: швы плиток сходятся вдаль
    g.strokeStyle = mix(t.grass, '#20242c', 0.35); g.lineWidth = 2 * S; g.beginPath();
    for (i = gFrom(84); (x = gx(i * 84 * S, y)) < W + 84 * S; i++) { g.moveTo(x, y); g.lineTo(gx(i * 84 * S, yE), yE); }
    [y + 42 * S, y + 94 * S].forEach(function (l) { g.moveTo(0, l); g.lineTo(W, l); });
    g.stroke();
  }
  function free(x, yy) { return !rails.some(function (o) { return Math.abs(railAt(railGeom(scr(o)), 0.6 + (yy - GY) / (170 * S))[0] - x) < 170 * S; }); }
  if (!city && t.name !== 'космос') for (i = gFrom(52); i * 52 * S < carX + W * 0.6; i++) {
    r = h1r(i * 1.7); if (r < 0.42) continue;
    q = y + (24 + h1r(i * 2.9) * 126) * S; x = gx((i + r) * 52 * S, q);
    if (free(x, q)) list.push([x, q, (15 + r * 16) * S * gk(q)]);
  }
  blades(list, t.grass);
  for (row = 0; row < 2; row++) for (i = gFrom(420); i * 420 * S < carX + W * 0.7; i++) {      // дальний ряд лужайки, потом ближний
    var id = row + '|' + i + '|' + thForce + '|' + rowEpoch, L = (PLACE[t.name] || PLACE['деревня'])[1].split(' '), s = LAWN[id];
    r = h1r(i * 3.9 + row * 7.7 + 0.5);
    if (!s) s = LAWN[id] = { nm: r < 0.2 ? '' : L[Math.floor(h1r(i * 7.1 + row * 3.3) * L.length)] };
    s.seen = T; q = GY + (row ? 196 + r * 24 : 128 + r * 14) * S; x = gx((i + row * 0.5 + r * 0.3) * 420 * S, q);
    if (!s.nm || x < -160 * S || x > W + 160 * S || !free(x, q)) continue;
    var hh = lowH(s.nm) * S * gk(q) * (0.92 + r * 0.16);
    if (!/crater|starfish|shell/.test(s.nm)) shadow(x, q - 2 * S, sprW(s.nm, hh) * 0.42, 0.2);
    spr(s.nm, x, q, hh, withMove(s.nm, i, hh, {}));
  }
  for (id in LAWN) if (LAWN[id].seen !== T) delete LAWN[id];
}

/* Высота мяча над землёй: одна формула для отрисовки и для удара. */
function ballH(o) { return Math.abs(Math.sin((o.ph || 0) * 3 + T * 3)) * 70 * S; }

