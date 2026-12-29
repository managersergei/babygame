/* ═══════════════ 7. МИР ═══════════════ */
function resetWorld() {
  objs.length = 0; parts.length = 0; texts.length = 0;
  rowEpoch++;                                      // деревья у обочины расставляем заново
  carX = 0; carY = 0; vy = 0; spd = easy ? EASYSPD : CRUISE;
  grounded = true; jumps = 0; lastGroundH = 0; bodyDy = bodyDyV = bodyPitch = bodyPitchV = accF = vgPrev = 0; coyoteT = jumpBufT = 0; lastObsX = dangX = -1e9; breakN = 0; railT = 0;
  stars = 0; row = 0; combo = 0; nextX = W * 0.9; lastFuelX = 0; fuelPicks = 0; tankMul = 1; bestShown = 0; tune();
  lowX = 0; kindX = {}; roadT = 0; placeN = 0; repairT = 0;
  archPending = false; celebrate = 0; flash = 0; shake = 0; idleT = 0; hopN = idleN = 0; hopK = {}; hintT = 99; hintO = null;
  fuel = 1; outOfFuel = false; emptyShown = false; beepT = 0; lowT = 0; refuels = 0;
  dryT = 0; dryRun = 0; emptyT = 0; helpCan = null; totSeen = 0;
}

/* ═════ ПОЕЗД ПРОПУСКАЕМ ═════
   Поезд машинку не ломает. Прыгнули после просьбы — хоть на ходу, хоть на стоянке, пока состав не прошёл, — летим над ним;
   не прыгнули — плавно тормозим за TUNE.trainStop до рельсов, ждём последний вагон и едем дальше. o.said — попросили, o.q — сколько
   секунд прошло после просьбы, o.ok — прыгнул, o.brk — начали тормозить, o.wait — сколько уже стоим, o.gone — путь свободен.
   railWait — стоим: робот, монстрики и бензин тоже ждут. */
var railWait = false;
function trainGone(o) { var s = trainSegs(o); return s[s.length - 1] >= 0.84; }   // хвост съехал с полосы (0.62 в trainOnLane) и отошёл от носа машинки
/* Во сколько раз прибавить ход, чтобы хвост съехал с дороги за TUNE.trainStay. */
function trainRush(o) {
  var e = { p: o.p, cars: o.cars };
  for (var n = 0; n < 500 && !trainGone(e); n++) e.p += 0.02;
  return Math.max(1, (e.p - o.p) * TUNE.trainPass / TUNE.trainStay);
}
/* Переезд; перед ним, до места стоянки, — низкая звезда: на торможение и разгон уходит 380 px пути (LOW.slow.rail). */
function trainTime() { return 0.30 * TUNE.trainPass + TUNE.trainLead; }          // за столько секунд до приезда машинки выходит поезд
/* Рядом с радугой переезд не ставим: её «Молодец! Поехали!» звучало поверх просьбы прыгнуть. И сразу за ямой или монстриком тоже. */
function railFree(x) {
  return !archPending && !robot.on && x > dangX + CRUISE * (trainTime() + 1) && !objs.some(function (o) {
    return o.t === 'arch' && !o.used && Math.abs(x - o.x) < CRUISE * (trainTime() + TUNE.trainCalm); });
}
function putRail(x) {
  objs.push({ t:'rail', x: x });
  for (var i = 0, a = x - 380 * S; i < 6; i++, a -= 60 * S) if (lowFree(a)) { pushStar(a, 86 * S); break; }
  lowX -= LOW.slow.rail * S;
}
/* true — скоростью сейчас ведает переезд. */
function railBrake(dt) {
  railWait = false;
  if (story || outOfFuel) return false;
  for (var i = 0; i < objs.length; i++) {
    var o = objs[i], v = easy ? EASYSPD : CRUISE, left;
    if (o.t !== 'rail' || !o.train || !o.said || o.gone || o.x - carX < 60 * S) continue;
    if (o.ok) {                                     // прыгнул, когда уже тормозили, — разбегаемся снова, с места — рывком
      if (o.wait != null) v = Math.max(v, 380 * S);
      if (!o.brk || spd >= v) return false;
      spd = Math.min(v, spd + (o.wait != null ? 2400 : 700) * S * dt); return true;
    }
    left = o.x - TUNE.trainStop * S - carX;
    if (o.wait == null) {
      if (!o.brk && left > spd * spd / (300 * S)) return false;
      if (!o.brk) { o.brk = 1; o.rush = trainRush(o); }
      spd = Math.max(0, spd - Math.min(900 * S, left > S ? spd * spd / (2 * left) : 900 * S) * dt);
      if (spd > 9 * S) return true;
      o.wait = 0; idleT = 0;
    }
    spd = 0; railWait = true; o.wait += dt;
    if (!o.told && o.q > 1.5) { o.told = 1; A.say('Его надо пропустить!'); }
    if (trainGone(o)) { o.gone = 1; railWait = false; }
    return true;
  }
  return false;
}

/* ═════ СМЕНА МЕСТА ═════
   Самый первый заезд — деревня, каждый следующий начинается с соседнего места по кругу; babygame.place — откуда
   стартует следующий, чистит его общий сброс прогресса. Первая радуга заезда — по часам: машинка доезжает до неё на
   30–35-й секунде езды. Дальше — каждые TUNE.themeEvery звёзд, по переходу порога: прибавка +2 или +3 его не перескочит.
   roadT — секунды езды с начала заезда (уроки, стоянка с пустым баком и мастерская не в счёт), placeN — сколько порогов учтено. */
var roadT = 0, placeN = 0, repairT = 0;          // repairT — сколько секунд езды машинка ещё не сломается (TUNE.repairRest)
function startPlace() {
  var n = 0;
  try {
    n = (localStorage.getItem('babygame.place') | 0) % THEMES.length;
    localStorage.setItem('babygame.place', String((n + 1) % THEMES.length));
  } catch (e) {}
  return n;
}
function stepPlace() {
  var n = Math.floor(stars / TUNE.themeEvery);
  if (!placeN || n <= placeN) return;
  placeN = n; archPending = true; A.cheer();       // впереди встанет радуга — место сменится под ней, без вспышки
}
function firstPlaceDue(x) {                        // радуга, поставленная от x, встретится не раньше срока
  return !placeN && !robot.on && !trainNear() && roadT + (x + 260 * S - carX) / Math.max(spd, easy ? EASYSPD : CRUISE) > TUNE.firstPlace;
}

function spawnFuel(x) {
  objs.push({ t:'fuel', x:x, y: 58 * S, ph: rnd(0, TAU) });
  lastFuelX = x;
}

function spawnAhead() {
  var guard = 0;
  while (nextX < carX + W * 1.5 && guard++ < 40) {
    var x = obsFrom(nextX), r = RNG();
    var rhythm = !story && metEl.jump0;              // после ПРЫЖКА дорогу ведёт правило низких звёзд

    /* Переезд или предмет слова отодвинул дорогу слишком далеко — звёзды встают до него. */
    if (rhythm && x > nextX && x + LOW.lead * S > lowX + LOW.max * S) { nextX = lowTrail(nextX, 3); continue; }
    if (rhythm && firstPlaceDue(x)) { placeN = Math.max(1, Math.floor(stars / TUNE.themeEvery)); archPending = true; }
    if (archPending) {
      if (rhythm && lowLate(x + 900 * S)) lowStars(x, 3);          // дорожка подводит к радуге
      objs.push({ t:'arch', x: x + 260 * S, h: 340 * S, used: false, gate: true });   // радуга-ворота: за ней новая локация
      dangX = Math.max(dangX, x + (1560 - TUNE.dangGap) * S);      // пока звучит «Молодец! Поехали!», про яму не предупредить — она на 1300 px дальше
      nextX = x + 900 * S; archPending = false; continue;
    }
    if (!story && !metEl.jump0 && !objs.length && carX < 40 * S) {
      /* До первого урока дорога была пустой: ребёнок 5 секунд смотрел, как ничего не происходит.
         Теперь его встречают низкие звёзды — собираются сами, прыгать не надо. Самые первые стоят
         уже в кадре, рядом с машинкой: первая награда приходит через секунду после старта. */
      welcomeStars(carX + 300 * S);
      nextX = carX + 300 * S + 520 * S; continue;
    }
    // канистра обязательно появляется раз в ~1100 px пути
    if (x - lastFuelX > TUNE.fuelEvery * S || (!story && wantEl === 'fuel')) {
      if (rhythm && lowLate(x + 560 * S)) { lowStars(x, 3); x += 290 * S; }   // …и к канистре
      spawnFuel(x);
      if (!story) markFirst(objs[objs.length - 1], 'fuel');
      nextX = x + (story ? rnd(560, 720) : rnd(430, 560)) * S;
      continue;
    }

    if (!story) { nextX = spawnEndless(x); continue; }
    if (r < 0.12) {                                    // трамплин + дуга звёзд
      var rw = 132 * S, rh = 76 * S;
      objs.push({ t:'ramp', x:x, w:rw, h:rh });
      for (var i = 0; i < 5; i++) {
        var tt = i / 4;
        objs.push({ t:'star', x: x + rw * 1.05 + tt * 330 * S,
                    y: rh + 60 * S + Math.sin(tt * Math.PI) * 190 * S, ph: rnd(0, TAU) });
      }
      nextX = x + rnd(620, 780) * S;
    } else if (r < 0.26) {                             // шарики
      var n = ri(2, 4);
      for (var j = 0; j < n; j++)
        objs.push({ t:'balloon', x: x + j * 105 * S, y: rnd(150, 330) * S, ph: rnd(0, TAU) });
      nextX = x + rnd(420, 620) * S;
    } else if (r < 0.38) {                             // конусы
      var m = ri(1, 3);
      for (var k = 0; k < m; k++) objs.push({ t:'cone', x: obsMark(x + k * 440 * S), y:0, hit:false });
      nextX = lastObsX + rnd(430, 600) * S;
    } else if (r < 0.48) {                             // лужа
      objs.push({ t:'puddle', x: obsMark(x), w: rnd(80, 120) * S, done:false });
      nextX = lastObsX + rnd(430, 600) * S;
    } else if (r < 0.58) {                             // дополнительная канистра
      spawnFuel(x);
      nextX = x + rnd(360, 520) * S;
    } else {                                           // звёздочки
      var c = ri(2, 4), lowRow = easy || RNG() < 0.6;
      for (var q = 0; q < c; q++)
        objs.push({ t:'star', x: x + q * 92 * S, y: (lowRow ? 105 : rnd(180, 280)) * S, ph: rnd(0, TAU) });
      nextX = x + rnd(380, 560) * S;
    }
  }
}

var ghRamp = false;
/* Что уже «открыто» по числу собранных звёздочек. */
function unlockedNow() {
  var set = {};
  for (var i = 0; i < ENDLESS_STEPS.length; i++)
    if (stars >= ENDLESS_STEPS[i].stars)
      for (var j = 0; j < ENDLESS_STEPS[i].add.length; j++) set[ENDLESS_STEPS[i].add[j]] = 1;
  return set;
}

var metEl = {}, platN = 0;

/* ═════ ОЧЕРЕДЬ ИНТЕРАКТИВ-СТОПОВ ═════
   Строгий порядок: следующий урок включится только когда пройден предыдущий.
   Небо (птица, самолёт, солнце, радуга) — в конце, чтобы не мешало основам.
   Полный разбор — в ИНТЕРАКТИВЫ.md                                          */
var LESSON_ORDER = [
  'jump0',   // прыжок — у учебного конуса, 12–20-я секунда (firstLessons)
  'gas0',    // газ — с 60-й секунды; если ПРЫЖОК уже знаком — первым
  'star', 'balloon',            // что собирать
  'cone', 'puddle',             // безобидные помехи
  'ramp', 'plat',               // как взлетать и запрыгивать
  'pit', 'fuel',                // опасность и бензин
  'mon', 'robot',               // кто гоняется
  'bucket',                        // ведро с краской
  'bird', 'plane', 'sun', 'arch',  // небо
  'tree', 'house', 'bush', 'cloud', // что растёт у дороги
  'flower', 'apple', 'ball', 'butterfly', 'hedgehog', 'rocket', 'train',   // на долгую игру
  'cow', 'horse', 'chicken', 'fence', 'haystack', 'windmill', 'daisies',   // ферма и луг
  'coin', 'chest', 'sheep', 'tractor', 'bus', 'ambulance', 'excavator', 'garbage', 'tow',
  'loc_tower', 'loc_shop', 'loc_palm', 'loc_umbrella', 'loc_monkey', 'loc_rock', 'loc_fir', 'loc_snowman', 'master',
  'cat', 'dog', 'mushroom', 'bunny'   // слова 03.11.2026: деревня, город, луг и закат, зима
  // ↑ окружение и транспорт: слово входит в очередь, только когда его реплики озвучены (voicedLesson)
  // 'wheel' в очереди нет: слово учим на второй починке, когда бы она ни случилась
];

/* ═════ РИТМ СОБЫТИЙ БЕСКОНЕЧНОГО РЕЖИМА ═════
   • wordT/wordDue — таймер «до следующего слова» (TUNE.wordMin..wordMax c ЕЗДЫ: уроки,
     поломки и мастерская не считаются). Вышел — дороге заказывается предмет слова (wantEl);
     первый такой предмет получает урок.
   • robotT/robotDue — таймер погони (TUNE.robotMin..robotMax c). Идёт ТОЛЬКО когда учить
     нечего и робота нет. Слово РОБОТ приходит через заказ, то есть слово всегда важнее.
   • chaseN — номер погони; первые TUNE.monFreeChases идут без монстриков навстречу,
     и за TUNE.monQuiet c до них монстриков уже не ставим.
   Сброс всего — resetRhythm() (startGame и beginStage).                            */
var wordT = 0, wordDue = 0, wantEl = null, wantT = 0, wordArmed = false, armedKey = '';   // armedKey — чьё слово ждёт урока
var robotT = 0, robotDue = 0, chaseN = 0, robotSoon = false;
function rollWord()  { wordT = 0; wordDue = rnd(TUNE.wordMin, TUNE.wordMax); }
function rollRobot() { robotT = 0; robotDue = rnd(TUNE.robotMin, TUNE.robotMax); }
/* Начало поездки. rideT — секунды от старта ВМЕСТЕ с уроками, rideLes — сколько уроков в ней уже было,
   groundT — сколько машинка стоит на земле после посадки, schoolCone — учебный конус для ПРЫЖКА. */
var rideT = 0, rideLes = 0, groundT = 0, schoolCone = null;
function resetRhythm() { rideT = 0; rideLes = 0; groundT = 0; railOffT = 99; schoolCone = null; rollWord(); rollRobot(); wantEl = null; wantT = 0; wordArmed = false; chaseN = 0; robotSoon = false; }

/* Чем дорога может показать слово. Нет записи — показать нечем (солнце, радуга): очередь их пропускает. */
var PROP_KIND = { tree:1, house:1, bush:1, fence:1, cow:1, haystack:1, chicken:1, windmill:1, daisies:1, horse:1,
                  chest:1, sheep:1, tractor:1, bus:1, ambulance:1, excavator:1, garbage:1, tow:1, master:1,
                  loc_tower:1, loc_shop:1, loc_palm:1, loc_umbrella:1, loc_monkey:1, loc_rock:1, loc_fir:1, loc_snowman:1,
                  cat:1, dog:1, bunny:1, mushroom:1 };
var ROAD_EL   = { star:1, balloon:1, cone:1, puddle:1, ramp:1, plat:1, pit:1, mon:1, flower:1, apple:1, ball:1, hedgehog:1, coin:1 };
var SKY_EL    = { bird:1, plane:1, butterfly:1, cloud:1 };
function hasItem(p, t) { for (var i = 0; i < p.items.length; i++) if (p.items[i].t === t) return true; return false; }
function patternOk(p, un) {                        // связка открыта по звёздам и не запрещена погоней
  for (var j = 0; j < p.need.length; j++) if (!un[p.need[j]]) return false;
  if (monBlocked() && hasItem(p, 'mon')) return false;
  return true;
}
function patternFor(t) {                           // есть ли сейчас открытая связка с таким предметом
  var un = unlockedNow();
  for (var i = 0; i < PATTERNS.length; i++) if (patternOk(PATTERNS[i], un) && hasItem(PATTERNS[i], t)) return true;
  return false;
}
function canSummon(k) {                            // можно ли прямо сейчас показать предмет слова k
  if (state === 'lane') return !!LANE_SHOW[k] && k !== 'gas0';   // в «руле» газа нет, а прыжок есть
  if (k === 'jump0' || k === 'gas0') return true;  // сценарий старта — по rideT
  if (PROP_KIND[k]) return (TH().props || []).indexOf(k) >= 0 && patternFor('prop');
  if (ROAD_EL[k])   return patternFor(k);
  if (k === 'robot') return !!unlockedNow().robot && !robot.on && (!chaseN || robotT >= TUNE.robotRest);
  if (k === 'train') return stars > 20;
  return !!(SKY_EL[k] || k === 'fuel' || k === 'bucket' || k === 'rocket');
}
/* Слово учим, только если все его реплики озвучены: иначе включится робо-голос браузера (ГРАБЛИ §1). */
var voicedCache = {};
function voicedLesson(k) {
  if (voicedCache[k] != null) return voicedCache[k];
  var L = LESSONS['el_' + k], ok2 = !!L && A.have(L.ask) && A.have('Молодец! Ты выучил слово ' + L.say + '!') && (!L.tip || A.have(L.tip));
  return (voicedCache[k] = ok2);
}
/* Следующее слово: первое в очереди, которое ребёнок ещё не знает и которое есть чем показать. */
function nextLessonKey() {
  for (var i = 0; i < LESSON_ORDER.length; i++) {
    var k = LESSON_ORDER[i];
    if (metEl[k] || !LESSONS['el_' + k] || !voicedLesson(k)) continue;
    if (!Stats.canTeach(LESSONS['el_' + k].word)) { metEl[k] = 1; continue; }   // уже знает — пропускаем
    if (canSummon(k)) return k;
  }
  return null;
}
/* Таймер вышел — заказываем дороге предмет слова k. */
function orderWord(k) {
  wantEl = k; wantT = 0;
  if (state === 'lane') return;                                // предмет поставит сам режим «руль»
  if (k === 'robot')      { startChase(true); return; }        // робот приходит сам, сразу с уроком
  if (k === 'rocket')     rocketT = 41;                        // ракета — на следующем кадре
  else if (SKY_EL[k])     skyT = 99;                           // небо — на следующем кадре
  else if (k === 'train') railT = 96;                          // переезд — на следующем кадре
  /* бензин, ведро с краской и дорожные предметы заберут spawnAhead / spawnEndless по wantEl */
}
function armedObj() {
  var arr = state === 'lane' ? ln.objs : objs;
  for (var i = 0; i < arr.length; i++) if (arr[i].lesson) return arr[i];
  return null;
}
/* Ближайшее место не раньше x, где нет ни звезды, ни канистры, ни радуги. */
function freeX(x) {
  for (var n = 0, busy = true; busy && n < 20; n++) {
    busy = false;
    for (var i = 0; i < objs.length; i++)
      if (/^(star|fuel|arch)$/.test(objs[i].t) && Math.abs(objs[i].x - x) < 110 * S) { busy = true; x += 30 * S; break; }
  }
  return x;
}
function newMon(x) {                               // бежит навстречу — ставим дальше, чтобы встретиться как раз в x
  return { t:'mon', x: x + (x - carX) * TUNE.monSpeed * S / (easy ? EASYSPD : CRUISE), ph:0, hit:false,
           skin: pick(['monster_a','monster_b','monster_c','monster_d']) };
}
/* Заказ завис (связка с нужным предметом не выпала) — ставим предмет сами, впереди по дороге.
   Без этого промежуток между словами растягивался до минуты. */
function forceSpawn(k) {
  var x = obsFrom(carX + W * 1.15), o = null;
  x = freeX(Math.max(x, dangFrom(k)));
  if (k === 'star')          o = { t:'star', x:x, y: 95 * S, ph: rnd(0, TAU) };
  else if (k === 'balloon')  o = { t:'balloon', x:x, y: 200 * S, ph: rnd(0, TAU) };
  else if (k === 'cone')     o = { t:'cone', x:x, y:0, hit:false };
  else if (k === 'puddle')   o = { t:'puddle', x:x, w: rnd(80, 120) * S, done:false };
  else if (k === 'ramp')     o = { t:'ramp', x:x, w: 132 * S, h: 76 * S };
  else if (k === 'plat')     o = { t:'plat', x:x, w: rnd(250, 330) * S, h: rnd(115, 165) * S };
  else if (k === 'pit')      o = { t:'pit', x:x, w: 150 * S };
  else if (k === 'mon')      o = monBlocked() ? null : newMon(x);
  else if (k === 'flower')   o = { t:'flower', x:x };
  else if (k === 'apple')    o = { t:'apple', x:x, y: 95 * S, ph: rnd(0, TAU) };
  else if (k === 'ball')     o = { t:'ball', x:x, ph: rnd(0, TAU), hit:false };
  else if (k === 'hedgehog') o = { t:'hedgehog', x:x, ph: rnd(0, TAU) };
  else if (PROP_KIND[k])     o = { t:'prop', x:x, kind: k, ph: rnd(0, TAU) };
  else if (k === 'fuel')     o = { t:'fuel', x:x, y: 58 * S, ph: rnd(0, TAU) };   // без y канистра ложилась на асфальт
  else if (k === 'bucket')   o = newBucket(x);   // без col падала и отрисовка, и сбор
  if (!o) { wantEl = null; return; }
  if (o.t === 'star') lowX = Math.max(lowX, x);
  dangMark(k, x);
  if (OBS.indexOf(k) >= 0 || k === 'ball') kindX[k] = obsMark(x + (k === 'plat' ? o.w : 0));
  objs.push(o);
  EV('force', k);
  markFirst(o, o.t === 'prop' ? o.kind : o.t);
}
/* За сколько пикселей до конуса начинается ПРЫЖОК: ~3,8 с пути, но конус обязан быть в кадре. */
function schoolLead() { return clamp(spd * TUNE.firstLead, 500 * S, 900 * S); }
/* Учебный конус: рождается за правым краем и не раньше, чем через firstLesson доедет до места урока
   (на полном газу — дальше). Не ставим его в звёзды, канистру и радугу. Слова КОНУС он не приносит. */
function spawnSchoolCone() {
  var x = freeX(obsFrom(carX + Math.max(W - CARX + 80 * S, spd * (TUNE.firstLesson - TUNE.firstCone) + schoolLead())));
  schoolCone = { t:'cone', x: obsMark(x), y:0, hit:false };
  objs.push(schoolCone); EV('school', 'cone');
}
/* Монстрикам навстречу нельзя: идёт одна из первых погонь или она вот-вот начнётся. */
function monBlocked() {
  if (story) return false;
  if (robot.on && !robot.flee) return chaseN <= TUNE.monFreeChases;
  return chaseN < TUNE.monFreeChases && robotSoon;
}
/* Робот появляется позади машинки. lesson=true — первая встреча, слово РОБОТ. */
function startChase(lesson) {
  EV('chase', (chaseN + 1) + ' robotT=' + robotT.toFixed(1));
  chaseN++; rollRobot();
  robot.on = true; robot.flee = false; robot.x = carX - TUNE.robotStart * S; robot.life = 0; robot.told = 0;
  if (chaseN <= TUNE.monFreeChases)                // первые погони — без монстриков: убираем тех, кто ещё не в кадре
    for (var i = objs.length - 1; i >= 0; i--)
      if (objs[i].t === 'mon' && scr(objs[i]) > W + 80 * S) { objs.splice(i, 1); kindX.mon = 0; }
  A.siren();
  if (lesson) {
    /* Робот стартует в 760*S ПОЗАДИ машинки — на уроке «робот» камера смотрела в пустую
       дорогу за левым краем экрана. Подтягиваем его в кадр и возвращаем на место после урока. */
    wantEl = null; metEl.robot = 1;
    robot.x = carX - 300 * S;
    LESSONS.el_robot.after = function () { robot.x = carX - TUNE.robotStart * S; state = 'play'; armCommands(); };
    toLesson('el_robot', { x: robot.x });
    return;
  }
  sayNext('Я тебя догоню!');
}
/* Что ребёнок уже знает — помечаем сразу на старте, иначе известное слово держит очередь,
   пока его предмет не выпадет на дороге (у робота это могло не случиться вовсе). */
function seedKnown() {
  for (var i = 0; i < LESSON_ORDER.length; i++) {
    var k = LESSON_ORDER[i], L = LESSONS['el_' + k];
    if (L && !Stats.canTeach(L.word)) metEl[k] = 1;
  }
}
function markFirst(o, t) {                         // предмет заказанного слова получает урок
  if (!o || metEl[t] || !LESSONS['el_' + t] || wantEl !== t) return;
  wantEl = null;
  if (!Stats.canTeach(LESSONS['el_' + t].word)) { metEl[t] = 1; return; }   // уже знает — не повторяем
  metEl[t] = 1; wordArmed = true; armedKey = t; o.lesson = true; o.lessonKey = 'el_' + t;
}
var lastObsX = -1e9;   // мировой x последнего препятствия: конус, лужа, мяч, яма, монстрик, переезд
/* Правило дистанции: следующее препятствие не ближе TUNE.minGap к предыдущему — иначе между
   ними не приземлиться и не взлететь снова (полкузова + радиусы + ~180 px на реакцию и разгон). */
function obsFrom(x) { return Math.max(x, lastObsX + TUNE.minGap * S); }
function obsMark(x) { if (x > lastObsX) lastObsX = x; return x; }
/* Что бьёт машинку. dangX — где стоит (а монстрик — встретится) последнее такое: следующее не ближе TUNE.dangGap. */
var DANG = { pit:1, mon:1, ball:1 }, dangX = -1e9;
/* Монстрик бежит навстречу: в кадр он въезжает дальше места встречи на monRun() — на столько же дальше встаёт следующая опасность,
   чтобы и на экране, и на полном ходу между ними было не меньше TUNE.dangGap. */
function monRun() { var m = TUNE.monSpeed * S; return (W - CARX) * m / (m + (easy ? EASYSPD : CRUISE)); }
function dangMark(t, x) { if (DANG[t]) dangX = x + (t === 'mon' ? monRun() : 0); }
/* Откуда можно ставить t. Монстрику — с запасом: ударились о прошлое препятствие, замедлились — и он добежит раньше. */
function dangFrom(t) { return DANG[t] ? dangX + (TUNE.dangGap + (t === 'mon' ? LOW.slow.pit : 0)) * S : -1e9; }
function dangSoon(t, x) { return x < dangFrom(t); }

/* Похвала одна на поездку, «руль» и урок: семь озвученных фраз, две последние не повторяются. Вне урока между
   похвалами не меньше 20 с и речь не перебивается — раньше прыжок, веха и «руль» хвалили каждый сам по себе,
   и «Ты супер!» звучало в трёх случаях из четырёх (решение 28.12.2026). */
var PRAISE = ['Молодец!', 'Здорово!', 'Ты супер!', 'Вот это да!', 'Отлично!', 'Хорошо!', 'Здорово едешь!'];
var praiseT = -99, praiseLast = [], told = {};        // told — до какого времени фразу не повторяем
function tell(text, rest) {
  if (told[text] > T || !A.have(text)) return false;
  told[text] = T + rest; A.say(text); return true;
}
function praiseLine(lesson) {
  var pool = [], calm = PRAISE.filter(function (p) { return !(told[p] > T); });
  if (calm.length < 4) calm = PRAISE;
  for (var i = 0; i < calm.length; i++)
    if (praiseLast.indexOf(calm[i]) < 0 && !(lesson && calm[i] === 'Здорово едешь!')) pool.push(calm[i]);
  var p = pick(pool); told[p] = T + TUNE.sameRest;
  praiseLast.push(p); if (praiseLast.length > 2) praiseLast.shift();
  return p;
}
/* Урок или погоня вот-вот начнётся и оборвёт похвалу на полуслове — тогда не хвалим. */
function lessonSoon() {
  return wordArmed || !!wantEl || (state === 'play' && !story && (robotSoon || (!(metEl.jump0 && metEl.gas0)
    && rideT > (rideLes ? TUNE.secondLesson : TUNE.firstLesson) - 2)));
}
function cheerNow() { praiseT = T; laneSpeak(function () { A.say(praiseLine(false)); }); return true; }
/* «Собирай звёздочки!» — ещё и совет урока ЗВЕЗДА: рядом с ним — до урока или сразу после — отдельно не говорим. */
function starTime() { return nextLessonKey() !== 'star' && !(wordArmed && armedKey === 'star') && !(les.key === 'el_star' && wordT < TUNE.sameRest); }
function praiseSay() {
  if (T - praiseT < 20 || A.talking() || lessonSoon() || trainNear()) return false;
  praiseT = T; A.say(praiseLine(false)); return true;
}
function praiseJump() {
  if (RNG() < 0.45) return;
  praiseSay();
}

var MONSTER_LINES = ['Бу-у-у!', 'Хи-хи-хи!', 'Ага, попался!', 'Куда поехал?', 'Стой, машинка!',
                     'Ням-ням-ням!', 'Гр-р-р!', 'Хо-хо-хо!', 'Я тебя вижу!'];
var monTalk = 0;

/* ═════ ВЕДРО КРАСКИ ═════
   Короткое превращение: TUNE.paintHold секунд езды — и родной цвет возвращается (решение 28.12.2026).
   Цвет — по герою: заметно другой, чем свой; чёрного нет. bucketT — сколько секунд ЕЗДЫ ещё нельзя ставить
   случайное ведро, paintT — сколько держится краска (после нуля ждём землю; 0 — таймера нет).
   Оба идут только в stepPaint(): уроки, заправка и мастерская не считаются. */
var BUCKETS = {
  red:    { skin:'red',    c:'#d62828', name:'КРАСНЫЙ' },
  yellow: { skin:'yellow', c:'#f2c200', name:'ЖЁЛТЫЙ'  }
};
var BUCKET_FOR = { monster: ['red'], police: ['red', 'yellow'] };      // остальным — жёлтый
var bucketT = TUNE.bucketFirst, paintT = 0;
function newBucket(x) {                            // единственное место, где рождается ведро
  bucketT = TUNE.bucketRest;
  return { t:'bucket', x:x, ph: rnd(0, TAU), col: BUCKETS[pick(BUCKET_FOR[car.id] || ['yellow'])] };
}
function clearPaint() { carPaint = null; paintT = paintRevT = dmgT = 0; dmgHide = false; bucketT = TUNE.bucketFirst; }
/* В 3D — семь крупных гранёных клубов впереди кузова и ближе к кабине: четыре снизу, три сверху. Плотные, пока цвет меняется, потом тают. */
function paintPuffs(c1, c2) {
  if (typeof Plat3D === 'undefined' || !Plat3D.on()) return false;
  var h = car.h * S, w = vehW(car.id, h);
  for (var i = 0; i < 7; i++)
    P({ x: carX + (i < 4 ? i * 0.3 - 0.44 : (i - 4) * 0.33 - 0.32) * w, y: carY + h * (i < 4 ? 0.3 : 0.86) + rnd(-5, 5) * S, z: i < 4 ? 1.25 : 0.95,
        vx: spd + rnd(-60, 60) * S, vy: rnd(20, 80) * S, r: Math.max(h * 0.4, w * 0.23) * rnd(1, 1.12), c: i % 2 ? c1 : c2, kind: 'puff', life: rnd(0.55, 0.8), ay: -60 * S });
  return true;
}
function stepPaint(dt, gh) {
  if (bucketT > 0) bucketT -= dt;
  if (!paintT) return;
  paintT = paintT - dt || -dt;
  if (paintT > 0 || !grounded || gh > 0.01) return;             // в воздухе, на трамплине и на платформе — ждём дорогу
  /* Цвет меняется под клубами, в этом же кадре: они накрывают кузов целиком и едут вместе с ним. */
  carPaint = null; paintT = paintRevT = dmgT = 0; dmgHide = damage > 0;
  var h = car.h * S, w = vehW(car.id, h);
  if (paintPuffs('#ffffff', '#e9f0f8')) return;
  for (var i = 0; i < 8; i++)                       // пять снизу, три сверху между ними — облако, а не решётка
    P({ x: carX + (i < 5 ? i - 2 : (i - 6) * 1.35) * w * 0.25 - w * 0.04 + rnd(-6, 6) * S, y: h * (i < 5 ? 0.32 : 0.82) + rnd(-8, 8) * S,
        vx: spd + rnd(-70, 40) * S, vy: rnd(10, 60) * S, r: h * rnd(0.36, 0.46), c: i % 2 ? '#fff' : '#f1f5fb',
        kind: 'puff', life: rnd(0.5, 0.8), ay: -60 * S });
}

/* ═════ РИТМ ДОРОГИ ═════
   Связка препятствий → пустой участок на отдых. Правь таблицу смело:
   need — что должно быть уже открыто (первым — вид препятствия из OBS), len — длина связки, rest — отдых после неё.
   В каждой связке с препятствием есть низкая звезда вне опасного места: перед трамплином, после ямы, монстрика и платформы. */
var PATTERNS = [
  { need:['star'],        len: 380, rest:[420, 620], items:[
      {t:'star',dx:0}, {t:'star',dx:92}, {t:'star',dx:184} ] },
  { need:['star'],        len: 420, rest:[460, 660], items:[
      {t:'star',dx:0,y:95}, {t:'star',dx:96,y:170}, {t:'star',dx:192,y:245}, {t:'star',dx:288,y:170} ] },
  { need:['balloon'],     len: 340, rest:[460, 640], items:[
      {t:'balloon',dx:0,y:180}, {t:'balloon',dx:110,y:255}, {t:'balloon',dx:220,y:180} ] },
  { need:['cone'],        len: 480, rest:[520, 700], items:[
      {t:'cone',dx:0}, {t:'star',dx:220}, {t:'cone',dx:440} ] },
  { need:['cone'],        len: 920, rest:[560, 760], w: 3, items:[      // редко — ряд из трёх, между ними по низкой звезде
      {t:'cone',dx:0}, {t:'star',dx:220}, {t:'cone',dx:440}, {t:'star',dx:660}, {t:'cone',dx:880} ] },
  { need:['puddle'],      len: 240, rest:[480, 660], items:[ {t:'puddle',dx:0}, {t:'star',dx:220} ] },
  { need:['cone','puddle'], len: 560, rest:[560, 760], items:[
      {t:'cone',dx:0}, {t:'star',dx:220}, {t:'puddle',dx:460} ] },
  { need:['ramp'],        len: 700, rest:[460, 640], items:[
      {t:'star',dx:0}, {t:'star',dx:92}, {t:'ramp',dx:220}, {t:'star',dx:420,y:150}, {t:'star',dx:520,y:230},
      {t:'star',dx:620,y:250}, {t:'star',dx:720,y:180} ] },
  { need:['plat'], chain:true, len: 600, rest:[460, 640], items:[
      {t:'plat',dx:0}, {t:'star',dx:70,onPlat:1}, {t:'star',dx:170,onPlat:1}, {t:'star',dx:270,onPlat:1}, {t:'star',dx:470} ] },
  { need:['pit'],         len: 360, rest:[600, 800], items:[ {t:'pit',dx:0}, {t:'star',dx:260}, {t:'star',dx:352} ] },
  { need:['pit','star'],  len: 420, rest:[660, 880], items:[
      {t:'pit',dx:0}, {t:'star',dx:0,y:200}, {t:'star',dx:120,y:170}, {t:'star',dx:300} ] },
  { need:['mon'],         len: 360, rest:[600, 800], items:[ {t:'mon',dx:0}, {t:'star',dx:260}, {t:'star',dx:352} ] },
  { need:['prop'],        len: 120, rest:[420, 620], items:[ {t:'prop',dx:0} ] },
  { need:['prop'],        len: 240, rest:[560, 760], items:[ {t:'traffic',dx:0} ] },
  { need:['prop'],        len: 200, rest:[420, 600], items:[ {t:'flower',dx:0}, {t:'flower',dx:120} ] },
  { need:['star'],        len: 260, rest:[440, 640], items:[ {t:'apple',dx:0}, {t:'apple',dx:130} ] },
  { need:['star','cone'], len: 240, rest:[520, 700], items:[ {t:'ball',dx:0}, {t:'star',dx:220} ] },
  { need:['prop'],        len: 160, rest:[460, 660], items:[ {t:'hedgehog',dx:0} ] },
  { need:['star'],        len: 300, rest:[440, 640], items:[ {t:'coin',dx:0}, {t:'coin',dx:110}, {t:'coin',dx:220} ] },
  { need:['mon','star'],  len: 460, rest:[700, 920], items:[
      {t:'mon',dx:0}, {t:'star',dx:60,y:210}, {t:'star',dx:180,y:130}, {t:'star',dx:320} ] }
];

/* ═════ НИЗКИЕ ЗВЁЗДЫ: НЕ РЕЖЕ 8 С ═════
   Низкая — не выше LOW.top: берётся с дороги, прыгать не надо. lowX — мировой x последней из них,
   сброс — resetWorld(). Связка не помещается в предел — её не бракуем, а ставим перед ней дорожку из
   четырёх звёзд (браковка 28.12.2026 вычеркнула все трамплины, платформы, ямы и монстриков). max: дальше этого звезду не
   отодвигает ничто, ни связка, ни канистра, ни радуга (1880 px — 8 с на крейсерских 235 px/с, 140 — запас на разгон после остановки).
   slow: помеха тормозит машинку, и за те же 8 с она проедет на столько меньше. */
var LOW = { top: 100, max: 1740, lead: 300, slow: { pit: 110, mon: 110, puddle: 40, rail: 380 } };
var lowX = 0;
function lowLate(end) { return end > lowX + LOW.max * S; }
function pushStar(x, y) {
  var o = { t:'star', x:x, y:y, ph: rnd(0, TAU) };
  objs.push(o);
  if (y <= LOW.top * S) lowX = Math.max(lowX, x);
  return o;
}
/* n низких звёзд с шагом 92·S. Возвращает x последней. */
function lowStars(x, n) {
  for (var i = 0; i < n; i++) markFirst(pushStar(x + i * 92 * S, 86 * S), 'star');
  return x + (n - 1) * 92 * S;
}
/* Свободно ли место для низкой звезды: рядом нет ни помехи, ни канистры. Монстрик бежит — смотрим, где он встретится с машинкой. */
function lowFree(x) {
  for (var i = 0, v = easy ? EASYSPD : CRUISE; i < objs.length; i++)
    if (/^(cone|puddle|ball|pit|mon|rail|fuel)$/.test(objs[i].t)
        && Math.abs(carX + (objs[i].x - carX) * (objs[i].t === 'mon' ? v / (v + TUNE.monSpeed * S) : 1) - x) < 100 * S) return false;
  return true;
}
/* Дорожка с отдыхом после неё. Занятое место звезда пропускает и встаёт за ним. Если так первая
   звезда уходит за предел (на пути переезд), одну ставим перед помехой. */
function lowTrail(x, n) {
  var a = x, b = x, k;
  for (k = 0; k < 20 && !lowFree(a); k++) a += 92 * S;
  if (lowLate(a)) {
    for (k = 0; k < 8 && !lowFree(b); k++) b -= 46 * S;
    if (b < a && scr({ x: b }) > W + 40 * S) lowStars(b, 1);
  }
  for (k = 0; n > 0 && k < 40; k++, a += 92 * S)
    if (lowFree(a)) { lowStars(a, 1); n--; }
  return a + rnd(330, 470) * S;
}
/* Связка не должна увести следующую низкую звезду дальше LOW.max: ни до первой своей звезды, ни после последней. */
function patternLate(pt, x) {
  var from = lowX, it, i;
  if (pt.chain && platN % 2) return lowLate(x + 500 * S);   // следующая — эстакада: там низкие звёзды стоят в разрывах
  for (i = 0; i < pt.items.length; i++) {
    it = pt.items[i];
    from -= (LOW.slow[it.t] || 0) * S;
    if (it.t !== 'star' || it.onPlat || (it.y || 95) > LOW.top) continue;
    if (x + it.dx * S > from + LOW.max * S) return true;
    from = x + it.dx * S;
  }
  return x + (pt.len + pt.rest[1]) * S > from + LOW.max * S;
}

/* После мастерской машинка трогается с места — первые звёзды ждут рядом. */
function starsAfterStop() {
  if (story || !metEl.jump0) return;
  for (var i = 0; i < objs.length; i++)
    if (objs[i].t === 'star' && objs[i].y <= LOW.top * S && objs[i].x > carX && objs[i].x < carX + 360 * S) return;
  lowTrail(carX + 330 * S, 3);
}

function welcomeStars(x) {
  for (var i = 0; i < 3; i++) pushStar(x + i * 96 * S, 86 * S);
}
/* ═════ ЧЕРЕДОВАНИЕ ВИДОВ ═════
   Проехали obsMin..obsMax px (TUNE) от прошлого препятствия — следующая связка с препятствием, и вид берём тот,
   что давно не выпадал: только что открытый идёт первым (новых несколько — по порядку OBS: трамплин безопасен и радует), и ни один не пропадает надолго. kindX — где вид стоял. */
var OBS = ['ramp', 'cone', 'puddle', 'plat', 'pit', 'mon'], kindX = {};
function nextObs(un, x) {
  var best = null, bv = 1e9, v, i;
  for (i = 0; i < OBS.length; i++) {
    if (!un[OBS[i]] || dangSoon(OBS[i], x) || (OBS[i] === 'mon' && monBlocked())) continue;
    v = (kindX[OBS[i]] || -1e5 * (15 - i)) + rnd(0, 2000) * S;
    if (v < bv) { bv = v; best = OBS[i]; }
  }
  return best;
}
function spawnEndless(x) {
  if (!metEl.jump0) { welcomeStars(x); return x + 520 * S; }   // до урока прыжка — только звёзды, которые берутся сами
  x = obsFrom(x);                                  // правило дистанции (после переезда и прошлой связки)
  if (wantEl === 'bucket' || (bucketT <= 0 && !carPaint && RNG() < 0.12)) {   // ведро с краской: по заказу слова или изредка
    if (lowLate(x + 700 * S)) x = lowTrail(x, 3);
    var ob = newBucket(x);
    objs.push(ob); markFirst(ob, 'bucket');
    return x + rnd(520, 700) * S;
  }
  var un = unlockedNow(), pool = [], i;
  var wantItem = wantEl && PROP_KIND[wantEl] ? 'prop' : (wantEl && ROAD_EL[wantEl] && !dangSoon(wantEl, x) ? wantEl : null);   // заказ слова
  var ob2 = nextObs(un, x);                         // ещё не виденный вид полного промежутка не ждёт
  var kind = wantItem || (x - lastObsX > (kindX[ob2] ? rnd(TUNE.obsMin, TUNE.obsMax) : TUNE.obsMin) * S ? ob2 : null);
  for (i = 0; i < PATTERNS.length; i++)
    if (patternOk(PATTERNS[i], un) && (kind ? hasItem(PATTERNS[i], kind) : OBS.indexOf(PATTERNS[i].need[0]) < 0 && !(dangSoon('ball', x) && hasItem(PATTERNS[i], 'ball')))) pool.push(PATTERNS[i]);
  if (!pool.length) { wantEl = null; pool = [PATTERNS[0]]; }   // заказ сейчас невыполним — снимаем, едем как обычно
  var wsum = 0, wi;                                // w — как часто встречается связка (по умолчанию 10)
  for (wi = 0; wi < pool.length; wi++) wsum += (pool[wi].w || 10);
  var roll = RNG() * wsum, pt = pool[pool.length - 1];
  for (wi = 0; wi < pool.length; wi++) { roll -= (pool[wi].w || 10); if (roll <= 0) { pt = pool[wi]; break; } }
  if (patternLate(pt, x)) x = lowTrail(x, 4);
  var platH = 0;

  if (pt.chain && ++platN % 2 === 0) {             // каждая вторая — целая эстакада
    var tall = RNG() < 0.35;                 // иногда — высокая эстакада
    var cnt = ri(2, 6), px3 = x, hh3 = rnd(120, 165) * S, first = null, step3 = 0;
    for (var c3 = 0; c3 < cnt; c3++) {
      var w3 = rnd(190, 275) * S;
      var o3 = { t:'plat', x:px3, w:w3, h:hh3 };
      objs.push(o3);
      if (!first) { first = o3; markFirst(o3, 'plat'); }
      objs.push({ t:'star', x: px3 + w3 * 0.5, y: hh3 + 55 * S, ph: rnd(0, TAU) });
      if (c3 < cnt - 1) objs.push({ t:'star', x: px3 + w3 + 70 * S, y: hh3 + 110 * S, ph: rnd(0, TAU) });
      /* Кто едет понизу, тоже собирает: в разрыве — низкая звезда. Обязательно в последнем, дальше — по пути. */
      if (c3 < cnt - 1 && (c3 === cnt - 2 || px3 + w3 + 70 * S - lowX > 900 * S)) pushStar(px3 + w3 + 70 * S, 86 * S);
      px3 += w3 + rnd(115, 185) * S;               // разрыв, который перепрыгивается
      if (tall && step3 < 3) { hh3 += rnd(70, 100) * S; step3++; }   // ступеньками вверх
      else hh3 = clamp(hh3 + rnd(-28, 28) * S, 105 * S, 420 * S);
    }
    kindX.plat = obsMark(px3);
    return px3 + rnd(360, 520) * S;
  }

  for (i = 0; i < pt.items.length; i++) {
    var it = pt.items[i], px2 = x + it.dx * S, o = null;
    if (it.t === 'star') {
      var sy = it.onPlat ? platH + 55 * S : (it.y || 95) * S;
      markFirst(pushStar(px2, sy), 'star'); continue;
    } else if (it.t === 'balloon') o = { t:'balloon', x:px2, y:(it.y || 200) * S, ph:rnd(0, TAU) };
    else if (it.t === 'cone')      o = { t:'cone', x:px2, y:0, hit:false };
    else if (it.t === 'puddle')    o = { t:'puddle', x:px2, w:rnd(80, 120) * S, done:false };
    else if (it.t === 'ramp')      o = { t:'ramp', x:px2, w:132 * S, h:76 * S };
    else if (it.t === 'plat')    { platH = rnd(115, 165) * S; o = { t:'plat', x:px2, w:rnd(250, 330) * S, h:platH }; }
    else if (it.t === 'pit')       o = { t:'pit', x:px2, w:150 * S };
    else if (it.t === 'mon')       o = newMon(px2);
    else if (it.t === 'prop')      o = { t:'prop', x:px2, ph: rnd(0, TAU),
                                         kind: wantEl && PROP_KIND[wantEl] ? wantEl : pick((TH().props || ['tree','house','bush']).concat(TH().extra || [])) };
    else if (it.t === 'traffic') {
      /* car_red нарисована строго сбоку и уместна в любой локации; остальные —
         из реквизита темы, если он там есть. */
      var tk = ['car_red'].concat((TH().extra || []).filter(function (n) { return TRAFFIC_KIND[n]; }));
      o = { t:'traffic', x:px2, ph: rnd(0, TAU), kind: pick(tk), sp: rnd(0.42, 0.62), passed: 0 };
    }
    else if (it.t === 'flower')    o = { t:'flower', x:px2 };
    else if (it.t === 'apple')     o = { t:'apple', x:px2, y: 95 * S, ph: rnd(0, TAU) };
    else if (it.t === 'ball')      o = { t:'ball', x:px2, ph: rnd(0, TAU), hit:false };
    else if (it.t === 'hedgehog')  o = { t:'hedgehog', x:px2, ph: rnd(0, TAU) };
    else if (it.t === 'coin')      o = { t:'coin', x:px2, y: 95 * S, ph: rnd(0, TAU) };
    if (!o) continue;
    if (OBS.indexOf(it.t) >= 0 || it.t === 'ball') { kindX[it.t] = obsMark(px2); dangMark(it.t, px2); lowX -= (LOW.slow[it.t] || 0) * S; }
    objs.push(o);
    markFirst(o, it.t === 'prop' ? o.kind : it.t);
  }
  return x + pt.len * S + rnd(pt.rest[0], pt.rest[1]) * S;   // связка, потом отдых
}

/* Высота земли под точкой — БЕЗ побочных эффектов. Нужна отдельно, потому что
   колёса щупают землю по два раза за кадр, а «настоящий» groundHeightAt заодно
   ставит ghRamp и хвалит за посадку на платформу: пробе это делать нельзя. */
function groundProbe(x, y) {
  var h = 0;
  for (var i = 0; i < objs.length; i++) {
    var o = objs[i];
    if (o.t === 'ramp' && x > o.x && x < o.x + o.w) {
      var rh = o.h * clamp((x - o.x) / o.w, 0, 1);
      if (rh > h) h = rh;
    } else if (o.t === 'plat' && x > o.x - 6 * S && x < o.x + o.w + 6 * S && y >= o.h - 14 * S) {
      if (o.h > h) h = o.h;
    }
  }
  return h;
}

function groundHeightAt(x, y) {
  var h = 0; ghRamp = false;
  for (var i = 0; i < objs.length; i++) {
    var o = objs[i];
    if (o.t === 'ramp' && x > o.x && x < o.x + o.w) {
      var rh = o.h * clamp((x - o.x) / o.w, 0, 1);
      if (rh > h) { h = rh; ghRamp = true; }
    } else if (o.t === 'plat' && x > o.x - 6 * S && x < o.x + o.w + 6 * S && y >= o.h - 14 * S) {
      if (o.h > h) { h = o.h; ghRamp = false; if (!o.landed) { o.landed = 1; praiseJump(); } }
    }
  }
  return h;
}

