/* ═══════════════ 10. ФИЗИКА ═══════════════ */
/* Первая минута: один урок с остановкой мира. ПРЫЖОК — у учебного конуса (12–20-я секунда), ГАЗ —
   с 60-й; если ПРЫЖОК уже знаком, единственный урок минуты — ГАЗ. Начинаем только на земле. */
var firstLate = false;                             // первый урок заждался: ребёнок прыгает без остановки, берём первое же касание дороги
function firstLessons() {
  firstLate = false;
  var k = !metEl.jump0 ? 'jump0' : !metEl.gas0 && nextLessonKey() === 'gas0' ? 'gas0' : null;
  if (!k || outOfFuel || trainNear()) return false;
  if (!Stats.canTeach(LESSONS['el_' + k].word)) { metEl[k] = 1; return false; }   // уже знает — очередь идёт дальше
  if (k === 'jump0' && !schoolCone && rideT >= TUNE.firstCone) spawnSchoolCone();
  if (rideT < (rideLes ? TUNE.secondLesson : TUNE.firstLesson)) return false;
  if (k === 'jump0' && rideT < TUNE.firstWait && (!schoolCone || schoolCone.x - carX > schoolLead())) return false;
  firstLate = rideT >= TUNE.firstWait + 5;
  if (!grounded || (groundT < 0.3 && !firstLate) || ghRamp || railOffT < LES.rail) return false;   // в воздухе, на трамплине и сразу за поездом мир не замораживаем; прыгает без остановки — хватит касания дороги
  metEl[k] = 1; idleT = 0; firstLate = false;
  toLesson('el_' + k);
  return true;
}
/* Поезд идёт к переезду или выйдет через TUNE.trainCalm: до проезда ни урока слова, ни погони, ни подсказки, ни похвалы. */
function trainNear() {
  return !story && objs.some(function (o) {
    return o.t === 'rail' && !o.done && carX < o.x + 60 * S && (o.train || o.x - carX < Math.max(spd, CRUISE) * (trainTime() + TUNE.trainCalm)); });
}
/* ═════ УРОК ЖДЁТ ДОРОГУ ═════
   Предмет слова въехал в окно урока (LES.lo..LES.hi ширины экрана), но мир останавливаем, только когда машинка стоит на колёсах
   LES.land секунд и диктор договорил. Осталась последняя LES.last ширины или прыгает уже LES.hop секунд
   подряд — хватает касания дороги: дальше предмет уедет. Нижний край окна — перед носом машинки (она стоит на 0,3 ширины).
   После поезда — LES.rail секунд просто езды, после мастерской — LES.shop: там мир уже стоял полминуты. Не дождались — слово возвращается в очередь и придёт с другим предметом.
   Нижний край окна у того, что бьёт, дальше: после урока остаётся LES.react секунд пути, чтобы успеть прыгнуть. */
var LES = { lo: 0.36, hi: 0.68, land: 0.3, last: 0.16, rail: 2, shop: 5, react: 1, train: 0.6, hop: 0.9 };
var railOffT = 99;                                // секунды езды с тех пор, как проехали рельсы (уроки — с LES.rail); мастерская ставит меньше нуля; сброс — resetRhythm()
function lessonLo(o) {
  return Math.max(W * LES.lo, DANG[o.t] ? CARX + (Math.max(spd, CRUISE * 0.8) + (o.t === 'mon' ? TUNE.monSpeed * S : 0)) * LES.react : 0);
}
function lessonWaits() {                          // предмет слова уже в окне: запомненное нажатие не подбрасывает машинку сразу после посадки
  var o = armedObj();
  return firstLate || !!o && o.t !== 'rail' && scr(o) < W * LES.hi && scr(o) > lessonLo(o);
}
function dropWord(o) {                            // проскочили: бесконечный — слово снова в очереди, сюжет — этап поставит предмет ещё раз
  o.lesson = false;
  if (story) stageFired = false;
  else if (o.lessonKey && o.lessonKey.indexOf('el_') === 0) { delete metEl[o.lessonKey.slice(3)]; wordArmed = false; }
}
/* Диктор ещё говорит — сначала дослушаем; начался урок или мастерская — фраза уже не нужна. */
function sayNext(text) { if (A.talking()) sayAfter(text, 'play'); else A.say(text); }
/* true — урок начался. У поезда ждать некогда: просьба прыгнуть важнее слова. */
function stepLesson(o, dt) {
  var x = scr(o), lo = lessonLo(o);
  if (x <= lo) { dropWord(o); return false; }
  if (x >= W * LES.hi) return false;
  if (o.t === 'rail' && railOffT < LES.rail) { dropWord(o); return false; }   // поезд ждать не может: сразу после мастерской — без слова, с одной просьбой
  if (!grounded || ghRamp) {
    o.air = (o.air || 0) + dt;
    if (o.t === 'rail' && o.air > LES.train) dropWord(o);
    return false;
  }
  if (o.t === 'rail') o.said = 1;
  else if (railOffT < LES.rail || (x > lo + W * LES.last && !(o.air > LES.hop) && (groundT < LES.land || A.talking()))) return false;
  o.lesson = false; toLesson(o.lessonKey || 'jump', o);
  return true;
}
/* ═════ ПОДСКАЗКА ПРО КНОПКУ ═════
   Звучит перед препятствием, а не по часам: договорили — до него около секунды. Не чаще раза в TUNE.hintRest, не у поезда, не в погоне
   и не перед уроком. Два удачных прыжка подряд — ребёнок умеет, молчим, пока снова не ударится
   (поезд не в счёт: там просят особо) и пока не встретит новый вид из тех, что бьют (hopK). hopN — удачные прыжки подряд, hintT — секунды
   с подсказки, hintO — препятствие, про которое сказали: нажал после слов хоть немного рано — у него машинка подскочит ещё раз. */
var hopN = 0, hopK = {}, idleN = 0, hintT = 99, hintO = null;
function goodHop(t) { if (idleT < 6) { hopN++; hopK[t] = 1; } }
function hintFor() {                               // ближайшее препятствие, если до него 3,2–3,7 с пути: дослушал — и осталась секунда
  var best = 1e9, r = null;
  for (var i = 0; i < objs.length; i++) {
    var o = objs[i], d = (o.x - carX) / (Math.max(spd, CRUISE * 0.8) + (o.t === 'mon' ? TUNE.monSpeed * S : 0));
    if (d > 0 && d < best && !o.hit && /^(cone|pit|mon|ramp|arch|plat|ball)$/.test(o.t)) { best = d; r = o; }
  }
  /* Конус и трамплин не бьют: про них — реже и только пока нет ям, чтобы подсказка досталась тому, что бьёт. */
  return best > 3.2 && best < 3.7 && (DANG[r.t] ? hopN < 2 || !hopK[r.t] : hopN < 2 && /cone|ramp/.test(r.t) && hintT > TUNE.hintRest * 1.8 && !unlockedNow().pit) ? r : null;
}
function stepHint(dt, cw) {
  var o = hintO, d;
  idleT += dt; hintT += dt;
  if (o) {
    d = o.x - carX;
    var z = o.t === 'pit' ? 67 * S : cw * 0.36 + (o.t === 'mon' ? 36 : 11) * S;   // полуширина места, где машинка задевает препятствие
    if (o.hit || o.fell || d < -z) hintO = null;
    else if (idleT < hintT && vy <= 0 && carY < 70 * S && !outOfFuel
      && d < z + (spd + (o.t === 'mon' ? TUNE.monSpeed * S : 0)) * 0.1) hopOver(cw);
  }
  if (idleT < 4 || hintT < TUNE.hintRest + idleN * 6 || outOfFuel || robot.on || A.talking() || lessonSoon() || trainNear() || !(o = hintFor())) return;
  hintT = 0; idleN++; hintO = o.t === 'ramp' ? null : o;
  padHint(true);                                   // стрелка над кнопкой — только на касании
  A.say(voiceCtl && learned.jump ? 'Скажи прыжок — и машинка подпрыгнет!'
      : TOUCH ? 'Нажимай на кнопку — прыгай!' : 'Нажимай пробел — машинка подпрыгнет!');
}
/* ═════ ТИШИНА ═════
   Диктор молчит TUNE.hush секунд — он называет знакомый предмет впереди, зовёт к звёздам или хвалит, по очереди; одну и ту же фразу —
   не чаще раза в TUNE.sameRest. Впереди время, когда говорить нельзя (урок, просьба у поезда, подсказка), — говорит заранее, после 3 с.
   talkRoom() — сколько секунд до него осталось: фраза обязана уместиться. */
var hushT = 0, talkN = 0;
function talkRoom() {
  var v = Math.max(spd, CRUISE * 0.8), r = 9, nk = nextLessonKey();
  if (wantEl) r = W * 0.6 / v;                      // предмет слова ещё не родился: ему ехать от края кадра
  if (!metEl.jump0 || nk === 'gas0') r = Math.min(r, (rideLes ? TUNE.secondLesson : TUNE.firstLesson) - rideT);
  if (nk === 'robot') r = Math.min(r, wordDue - wordT);
  objs.forEach(function (o) {
    var t = (o.x - carX) / v;
    if (o.lesson) r = Math.min(r, (scr(o) - W * LES.hi) / v);
    if (o.t === 'rail' && !o.past) r = Math.min(r, t - trainTime());
    if (DANG[o.t] && !o.hit && t > 3.2 && (hopN < 2 || !hopK[o.t]) && hintT + t - 3.7 > TUNE.hintRest + idleN * 6) r = Math.min(r, t - 3.7);
  });
  return r;
}
function stepTalk(dt) {
  hushT = A.talking() ? 0 : hushT + dt;
  if (story || outOfFuel || railWait || hushT < 3) return;
  var room = talkRoom();
  if (room < 2 || (hushT < TUNE.hush && room > 4)) return;
  function ahead(fn) { return objs.some(function (o) { var x = scr(o); return x > W * 0.45 && x < W * 0.95 && !o.got && !o.hit && fn(o); }); }
  var ways = [
    function () { return room > 5.5 && ahead(function (o) { var k = o.t === 'prop' ? o.kind : o.t, L = LESSONS['el_' + k]; return L && metEl[k] && !o.lesson && tell(L.ask, 50); }); },
    function () { return ahead(function (o) { return o.t === 'star'; }) && starTime() && tell('Собирай звёздочки!', TUNE.sameRest); },
    function () { return row > 0 && T - praiseT > 10 && cheerNow(); }
  ];
  for (var i = 0; i < 3; i++) if (ways[(talkN + i) % 3]()) { talkN += i + 1; hushT = 0; return; }
}
function updatePlay(dt) {
  var cw = vehW(car.id, car.h * S), ch = car.h * S;
  var spdWas = spd;                               // для клевка кузова на разгоне и торможении

  /* --- скорость --- */
  if (stopHold > 0) {
    stopHold -= dt; spd = 0;
    if (stopHold <= 0) {
      var tl = findObj('tlight'); if (tl) tl.green = true;
      A.say('Зелёный свет! Поехали!'); finishLine(); armCommands();
    }
  } else if (finishing) {
    spd = Math.max(0, spd - 520 * S * dt);
    if (spd < 14 * S && celebrate < 1.2) { finishing = false; toResult(); return; }
  } else if (outOfFuel) {
    spd = Math.max(0, spd - coastA * dt);             // катимся по инерции
    if (stepEmpty(dt)) return;
    if (spd < 6 * S && !emptyShown) {
      spd = 0;
      if (story && stageFired && !learned.fuel && curStage().lesson === 'fuel') { toLesson('fuel'); return; }
      emptyShown = true; emptyT = 0; A.say('Бензин закончился!'); setPad();
    }
    if (spd > 20 * S && RNG() < dt * 8)
      P({ x: carX - cw * 0.4, y: carY + ch * 0.5, vx: rnd(-160,-40)*S, vy: rnd(60,180)*S,
          r: rnd(10,22)*S, c: pick(['#9aa3b2','#c8cfda']), kind:'puff', life: rnd(0.5,0.9), ay: -120*S });
  } else if (railBrake(dt)) {                     // 10-world: пропускаем поезд
  } else if (easy) {
    spd += (EASYSPD - spd) * Math.min(1, dt * 1.6);
  } else {
    if (K.right)      spd += ACC * dt;
    else if (K.left)  spd -= BRK * dt;
    else              spd += (CRUISE - spd) * Math.min(1, dt * 1.2);
    spd = clamp(spd, 26 * S, VMAX * 1.3);
    if (K.left && spd < CRUISE * 0.55 && RNG() < dt * 3) A.skid();   // clunk означает поломку — торможение так звучать не должно
  }
  carX += spd * dt;
  if (car.rig) {                                  // угол колеса = путь / радиус, без подгонки
    var rr = vehW(car.id, car.h * S) * car.rig.tire2 * 0.5;
    if (rr > 1) wheelA += (spd * dt) / rr;
  }

  /* --- расход бензина --- */
  var scripted = story && curStage().t === 'fuelrun' && stageSub >= 1 && stageSub <= 3;
  if (!outOfFuel && !scripted && !railWait) {
    fuel -= (spd * dt) / FUELDIST + dt * 0.005;
    if (fuel < 0.25) {
      beepT -= dt;
      /* Писк не лезет поверх речи: диктор говорит — тревога ждёт. К нулю интервал
         сжимается до 0,35 с, это ускорение, а не мигание. */
      if (beepT <= 0 && !A.talking()) { var kb = 1 - clamp(fuel / 0.25, 0, 1); A.beep(kb); beepT = 0.9 - kb * 0.55; }
      /* Один раз на бак сказать словами — писк сам по себе ребёнку ничего не объясняет.
         Не перебиваем ни урок, ни другую реплику. */
      if (!lowT && state === 'play' && !A.talking() && !trainNear() && !wordArmed) { lowT = 1; A.say('Мало бензина!'); }
    }
    if (fuel <= 0) { fuel = 0; if (dryPlace(dt)) runDry(); }   // 12-fuel: встаём на ровном свободном месте
    else dryT = 0;
  }

  /* --- прыжок/земля --- */
  var gh = groundHeightAt(carX, carY);
  var ghWasRamp = ghRamp;
  if (!grounded) {
    vy -= GRAV * dt;
    carY += vy * dt;
    if (carY <= gh) {
      var hard = vy < -1150 * S;   // одиночный прыжок даёт ~-830*S: при пороге 640 тряслось после каждого
      bodyDyV += Math.max(vy, -1800 * S) * PHYS.landK;   // кузов приседает тем глубже, чем быстрее падали
      carY = gh; vy = 0; grounded = true; jumps = 0; squash = 0.16;   // приседание теперь несёт пружина, мультяшный сплющ — меньше
      A.land();
      if (hard) A.thud();                    // тяжёлая посадка должна и звучать тяжело
      for (var i = 0; i < (hard ? 20 : 9); i++)
        P({ x: carX + rnd(-cw*0.4, cw*0.4), y: gh + 4*S, vx: rnd(-300,300)*S, vy: rnd(60,260)*S,
            r: rnd(7,19)*S, c: pick(['#e6ddc9','#cfc4ab','#fff']), kind:'puff', land: 1,   // land — в 3D не рисуется: там своя пыль
            life: rnd(0.35,0.75), ay: -40*S });
      coyoteT = 0;
      if (jumpBufT > 0 && !lessonWaits()) jumpGo(cw);   // нажали чуть раньше посадки — прыгаем сразу, как коснулись
    }
  } else {
    if (gh > lastGroundH + 0.01) carY = gh;
    else if (lastGroundH > 6 * S && gh <= 0.01) {
      grounded = false; jumps = 1;
      if (lastWasRamp) { vy = clamp(spd * 0.72, 380 * S, 1050 * S); A.whee();
                         burst(carX, 10 * S, 14, ['#fff','#ffe9a8'], 260 * S, 'puff'); }
      else { vy = 0; coyoteT = PHYS.coyote; }        // просто съехали с платформы: ещё миг можно прыгнуть как с земли
    } else carY = gh;
  }
  var vg = grounded ? (gh - lastGroundH) / dt : 0;   // как быстро земля под колёсами идёт вверх
  lastGroundH = gh; lastWasRamp = ghWasRamp;
  if (!story && !outOfFuel) stepPaint(dt, gh);

  /* --- анимация --- */
  var rel = clamp(spd / VMAX, 0, 1.3);
  wobble += dt * (7 + rel * 26);
  squash += (0 - squash) * Math.min(1, dt * 8);

  /* --- подвеска: кузов на пружине относительно колёс --- */
  if (coyoteT > 0) coyoteT -= dt;
  if (jumpBufT > 0) jumpBufT -= dt;
  /* Край трамплина или платформы: земля резко пошла вверх — кузов отстаёт и приседает,
     резко ушла вниз — выпрямляется. Толчок ограничен, чтобы ступенька не подкидывала кузов. */
  var dvg = vg - vgPrev; vgPrev = vg;
  bodyDyV -= clamp(dvg * PHYS.edgeK, -PHYS.edgeMax * S, PHYS.edgeMax * S);
  var sw = PHYS.suspW, sz = PHYS.suspZ;
  bodyDyV += (-sw * sw * bodyDy - 2 * sz * sw * bodyDyV) * dt;
  bodyDy = clamp(bodyDy + bodyDyV * dt, -22 * S, 14 * S);   // упоры хода подвески
  /* Разгон задирает нос, торможение его опускает. Ускорение сглажено: рывок скорости
     от робота или Молнии не должен дёргать кузов за один шаг. В воздухе клевок уходит в ноль. */
  accF += ((spd - spdWas) / dt - accF) * Math.min(1, dt * 10);
  var wantPitch = grounded ? clamp(accF / (1000 * S) * PHYS.pitchK, -0.08, 0.08) : 0;
  var pw = PHYS.pitchW;
  bodyPitchV += (pw * pw * (wantPitch - bodyPitch) - 2 * sz * pw * bodyPitchV) * dt;
  bodyPitch += bodyPitchV * dt;
  /* Наклон на земле теперь берётся из уклона ПОД КОЛЁСАМИ, а не из синусоиды:
     на трамплине нос честно задирается, на съезде опускается. Синусоида осталась
     мелкой дрожью поверх — это «работа мотора», а не рельеф. */
  var halfBase = cw * 0.34;
  var hFront = groundProbe(carX + halfBase, carY), hRear = groundProbe(carX - halfBase, carY);
  var slope = Math.atan2(hRear - hFront, halfBase * 2);
  var wantTilt = grounded ? clamp(slope, -0.32, 0.32) + Math.sin(wobble) * 0.010 * rel   // 18°: замер давал 25° и это читалось как опрокидывание
                          : clamp(-vy / (3000 * S), -0.3, 0.3);
  tilt = lerp(tilt, wantTilt, Math.min(1, dt * 10));

  if (grounded && rel > 0.45 && RNG() < dt * 26)
    P({ x: carX - cw * 0.35, y: 6 * S, vx: rnd(-260,-60)*S, vy: rnd(20,110)*S, r: rnd(6,16)*S,
        c: pick(['#e8e0cd','#d4c9ae']), kind:'puff', life: rnd(0.3,0.6), ay: -50*S });

  A.engine(spd, VMAX, !outOfFuel);

  groundT = grounded ? groundT + dt : 0;
  if (!story && firstLessons()) return;

  railOffT += dt;
  if (!outOfFuel) railT += dt;                   // очень редко — железнодорожный переезд
  if (!story && railT > 95 && stars > 20) {
    var rx = obsFrom(carX + W * 1.6);
    if (railFree(rx)) { railT = 0; putRail(obsMark(rx)); }
  }

  rocketT += dt;                                 // на фоне периодически стартует ракета
  if (rocketT > 40) { rocketT = 0; objs.push({ t:'rocket', x: carX + W * 1.3, h: 0, wait: rnd(2.5, 5) }); }
  for (var ri2 = 0; ri2 < objs.length; ri2++) {
    var ro = objs[ri2];
    if (ro.t !== 'rocket') continue;
    if (!ro.met && (ro.x - carX) < W * 0.6) { ro.met = 1; markFirst(ro, 'rocket'); }
    if (ro.wait > 0) { ro.wait -= dt; if (ro.wait <= 0) { A.rev(); ro.up = 1; } }
    else if (ro.up) {
      ro.h = (ro.h || 0) + (60 + ro.h * 1.6) * S * dt;
      if (ro.h > H * 1.3) { objs.splice(ri2, 1); ri2--; }   // улетела — убираем вместе с площадкой
    }
  }

  skyT += dt;                                    // в небе кто-то пролетает
  if (skyT > rnd(11, 20)) {
    skyT = 0;
    if (wantEl === 'butterfly') {
      objs.push({ t:'butterfly', x: carX + W * 1.05, y: rnd(H * 0.28, H * 0.46), ph: 0 });
    } else if (wantEl === 'cloud') {
      var oc = { t:'cloudy', x: carX + W * 1.05, y: rnd(H * 0.10, H * 0.26), ph: 0, sp: rnd(15, 35) * S };
      objs.push(oc); markFirst(oc, 'cloud');
    } else {
      var isPlane = wantEl === 'plane' ? true : wantEl === 'bird' ? false : RNG() < 0.45;
      objs.push({ t: isPlane ? 'plane' : 'bird', x: carX + W * 1.1,
                  y: rnd(H * 0.12, H * 0.34), ph: rnd(0, TAU), sp: rnd(30, 90) * S });
    }
  }

  noteStars();                                   // рекорд обновляется на лету, «РЕКОРД!» — один раз за заезд
  stepHint(dt, cw); stepTalk(dt);
  var tn = trainNear();

  /* --- сценарий голосового режима --- */
  if (!outOfFuel) updateStage(dt);
  /* Ночь ведём к цели в обе стороны: наплыв был плавным, а рассвет — рубленым
     кадром (night = 0 в один присест). Теперь светает за те же ~1,3 секунды. */
  if (Math.abs(night - nightTo) > 0.002) {
    night += (nightTo - night) * Math.min(1, dt * 1.6);
  } else night = nightTo;

  if (nightTo > 0 && night >= 0.9 && story && !outOfFuel && grounded && !learned.light && curStage().lesson === 'light') { toLesson('light'); return; }

  if (!story && !outOfFuel) {                          // ритм бесконечного режима: слово важнее робота; у пустого бака стоит
    if (wordDue <= 0 || robotDue <= 0) resetRhythm();  // старт мимо beginStage (?s=play)
    wordT += dt;
    if (wantEl) {                                    // заказ висит — дорога должна показать предмет
      wantT += dt;
      if (wantT > 5 && !wordArmed) forceSpawn(wantEl);   // не выпало само — ставим сами
      if (wantT > 12) wantEl = null;                     // и совсем не вышло — забываем
    }
    if (wordArmed && !armedObj()) { wordArmed = false; delete metEl[armedKey]; }   // предмет исчез раньше урока (звезду собрали) — слово снова в очереди
    var nk = nextLessonKey();
    robotSoon = (nk === 'robot' && wordT >= wordDue - TUNE.monQuiet)
             || (!nk && !robot.on && robotT >= robotDue - TUNE.monQuiet && !!unlockedNow().robot);
    var hold = rideLes > 0 && rideT < TUNE.secondLesson;   // урок в этой минуте уже был — новых слов не заказываем
    if (nk && nk !== 'jump0' && nk !== 'gas0' && !hold && !wantEl && !wordArmed && !robot.on && !tn
        && (nk !== 'robot' || (grounded && !ghRamp && groundT >= LES.land && railOffT >= LES.rail))   // РОБОТ останавливает мир сразу
        && wordT >= wordDue - (nk === 'robot' ? 0 : TUNE.wordLead)) {
      orderWord(nk);
      if (state !== 'play') return;                    // слово РОБОТ начало урок прямо сейчас
    }
    if (!robot.on && !wantEl && !wordArmed) {          // робот идёт по своему таймеру всегда,
      robotT += dt * (nk ? 1 / TUNE.robotIdle : 1);     // но пока есть чему учиться — вдвое медленнее
      if (robotT >= robotDue && unlockedNow().robot && state === 'play' && !tn) startChase(false);
    }
    if (robot.on && !robot.flee && !railWait) {
      robot.life += dt;
      /* Пассивный ребёнок раньше проигрывал ВСЕГДА: робот идёт 350*S/с, крейсерская
         машинка — 235*S/с, разрыв в 760*S закрывался за 6,6 с при погоне в 14 с.
         И за эти шесть секунд ему ни разу не говорили, что делать. */
      if (robot.life > 1.4 && !robot.told && !A.talking()) { robot.told = 1; A.say('Скорее, жми газ!'); }
      /* Подъехал вплотную, но машинки не касается: отстаёт сам, поездка идёт дальше, звёзды целы. */
      var close = carX - robot.x < cw * 0.5 + 150 * S;
      if (close || robot.life > TUNE.robotLife || carX - robot.x > 1500 * S) {
        robot.flee = true; A.cheer();
        sayNext('Я тебя ещё потом догоню!');
      }
    }
  }
  A.tense(robot.on && !robot.flee && !outOfFuel);            // погоня слышна, а не только видна
  if (robot.on) {
    // робот едет со своей скоростью: на полном газу от него можно уехать
    /* Вплотную робот сбавляет: угроза остаётся, но проигрыш перестаёт быть неизбежным. */
    var rs = robot.flee ? -420 * S : outOfFuel || railWait ? 0   // у пустого бака и у переезда погоня ждёт
           : (story ? spd + 62 * S
                    : (carX - robot.x < 300 * S ? spd + 30 * S : EASYSPD * TUNE.robotSpeed));
    robot.x += rs * dt;
    if (robot.flee && carX - robot.x > W * 1.3) robot.on = false;
    if (!robot.flee && RNG() < dt * 8)
      P({ x: robot.x, y: rnd(40, 150) * S, vx: rnd(-140, -30) * S, vy: rnd(30, 120) * S, r: rnd(4, 10) * S,
          c: pick(['#ff6b6b', '#ffd93d']), kind: 'spark', life: rnd(0.3, 0.6), ay: 200 * S });
  }

  /* --- обещанный прыжок через яму --- */
  if (autoJump) {
    for (var ai = 0; ai < objs.length; ai++) {
      var ao = objs[ai];
      if (ao.t === 'pit' && carX > ao.x - 300 * S) { autoJump = false; action(); break; }
    }
  }

  /* --- объекты --- */
  if (!story) { if (!outOfFuel) { roadT += dt; if (repairT > 0) repairT -= dt; } stepPlace(); }
  spawnAhead(); stepPour(dt);
  var bx0 = carX - cw * 0.36, bx1 = carX + cw * 0.36;
  var by0 = carY + 6 * S,     by1 = carY + ch * 0.92;

  for (var q = objs.length - 1; q >= 0; q--) {
    var o = objs[q];
    if (o.x < carX - Math.max(W * 0.7, CARX + 420 * S)) {   // на узком экране платформа исчезала ещё в кадре
      objs.splice(q, 1); continue; }
    o.ph = (o.ph || 0) + dt;
    if (o.lesson && !outOfFuel && (!tn || o.t === 'rail') && stepLesson(o, dt)) return;
    if (o.t === 'sheep' && o.run) { o.x += 430 * S * dt; o.run += dt; }
    if (o.t === 'pit' && o.bite > 0) o.bite = Math.max(0, o.bite - dt);
    if (o.t === 'cloudy') o.x -= o.sp * dt;
    if (o.t === 'butterfly') { o.x -= 40 * S * dt; if (!o.met) { o.met = 1; markFirst(o, 'butterfly'); } }
    if (o.t === 'hedgehog') { o.x -= 25 * S * dt; if (!o.met) { o.met = 1; markFirst(o, 'hedgehog'); } }
    if (o.t === 'flower' && !o.met) { o.met = 1; markFirst(o, 'flower'); }
    if (o.t === 'coin' && !o.got) {
      if (!o.met) { o.met = 1; markFirst(o, 'coin'); }
      if (bx1 > o.x - 34 * S && bx0 < o.x + 34 * S && by1 > o.y - 36 * S && by0 < o.y + 36 * S) {
        o.got = 1; stars += 1; bumpRow(); A.coin(3);
        popText('+1', o.x, o.y + 30 * S, '#ffd93d');
        burst(o.x, o.y, 10, ['#ffd93d', '#fff3b0', '#fff'], 260 * S, 'spark');
      }
    }
    if (o.t === 'apple' && !o.got) {
      if (!o.met) { o.met = 1; markFirst(o, 'apple'); }
      if (bx1 > o.x - 36*S && bx0 < o.x + 36*S && by1 > o.y - 40*S && by0 < o.y + 40*S) {
        o.got = 1; stars += 2; bumpRow(); A.coin(4);
        popText('+2', o.x, o.y + 40 * S, '#ff6b6b');
        burst(o.x, o.y, 12, ['#ff4d4d', '#7bd66b', '#fff'], 280 * S, 'spark');
        objs.splice(q, 1); continue;
      }
    }
    if (o.t === 'ball') {
      if (!o.met) { o.met = 1; markFirst(o, 'ball'); }
      /* Мяч нарисован прыгающим, а бился как неподвижный столб: машина проезжала
         ПОД мячом в верхней точке и всё равно получала удар. Считаем по той же
         высоте, по которой он рисуется (ballH). Зона — как у конуса: при полной ширине мяча
         его не перепрыгивала даже машинка с самым высоким прыжком. */
      if (!o.hit && bx1 > o.x - 11*S && bx0 < o.x + 11*S && by0 < 34*S + ballH(o) * 0.4) { o.hit = 1; A.clunk(); hurt('ball'); }
      else if (!o.hit && !o.over && carX > o.x + 30 * S) {
        o.over = 1; stars += 1; bumpRow(); A.coin(5); goodHop('ball'); praiseJump();
      }
    }
    if (o.t === 'rail') {                          // переезд: поезд идёт ПОПЕРЁК дороги
      var rd = o.x - carX;                         // голова доезжает до полосы за trainLead c до машинки, при её текущей скорости
      if (!o.past && rd < -60 * S) { o.past = 1; railOffT = 0; }   // проехали рельсы — урок подождёт LES.rail
      if (!o.train && !o.done && rd < Math.max(spd, CRUISE) * trainTime()) {
        o.train = 1; o.p = 0; o.cars = TUNE.trainCars; A.bell();
      }
      if (o.gone && !o.bye && !A.talking()) { o.bye = 1; A.say('Поехали!'); }
      if (o.train) {
        /* Пока ждём — прибавляет ход. Прыгнули — состав не должен ни уйти, ни опоздать: машинке лететь над ним. */
        o.hz = lerp(o.hz || 1, o.ok ? clamp((0.6 - o.p) * TUNE.trainPass * spd / Math.max(rd, 60 * S), 0.5, 8) : o.brk ? o.rush : 1, Math.min(1, dt * (o.ok ? 8 : 2)));
        o.p += o.hz * dt / TUNE.trainPass;         // 0 — далеко на горизонте, 1 — уехал за нижний край
        if (!o.met && o.p > 0.04) { o.met = 1; markFirst(o, 'train'); }   // слово ПОЕЗД — до просьбы прыгнуть: урок её обрывал
        /* Просьба обязана прозвучать: чужую фразу ждём четверть секунды, потом перебиваем. */
        if (o.said) o.q = A.talking() ? 0 : (o.q || 0) + dt;
        else if (o.p > 0.04 && !o.lesson && (!A.talking() || o.p > 0.07)) { o.said = 1; A.say('Его надо перепрыгнуть!'); }
        /* Послушался и прыгнул, пока состав не прошёл, — поезд пройден, как бы рано или поздно ни прыгнул: у состава машинка подскочит ещё раз. */
        if (o.said && vy > 0 && !o.gone) o.ok = 1;
        if (o.ok && !outOfFuel && o.p > 0.3 && rd > -150 * S) {
          if (vy <= 0 && carY < 70 * S && rd > -150 * S && rd < 60 * S + spd * 0.42) hopOver(cw);   // заранее: иначе паровоз закрывает морду героя
          if (rd < 60 * S) o.flying = 1;             // машинка сейчас над составом
        }
        if (o.flying && !o.over && carX > o.x + 60 * S) {   // перепрыгнули состав — награда
          o.over = 1; stars += 3; bumpRow(); A.coin(6);
          if (!A.talking() && !lessonSoon()) cheerNow();
          popText('ПЕРЕПРЫГНУЛ!', carX, carY + car.h * S, '#7bd66b');   // над крышей героя, а не у переезда
          burst(o.x, 60 * S, 14, ['#7bd66b', '#ffd93d', '#fff'], 280 * S, 'spark');
        }
        var tsg = trainSegs(o);
        if (tsg[tsg.length - 1] >= 1) { o.train = 0; o.done = 1; }   // хвост ушёл за нижний край
      }
    }
    if (o.t === 'bird' || o.t === 'plane') {
      o.x -= o.sp * dt;
      var bsx = (o.x - carX) + CARX;
      if (!o.met && bsx < W * 0.8) { o.met = 1; markFirst(o, o.t); }
    }
    if (o.t === 'traffic') {
      o.x += spd * o.sp * dt;                                  // едет в ту же сторону, но медленнее
      if (!o.passed && carX > o.x + 40 * S) {
        o.passed = 1; stars += 1; bumpRow(); A.coin(4); A.honk();
        popText('ОБГОН!', o.x, 170 * S, '#7bd66b');
      }
    }
    if (o.t === 'bucket' && bx1 > o.x - 46 * S && bx0 < o.x + 46 * S && by0 < 120 * S) {
      carPaint = o.col.skin; damage = 0; paintRevT = 0.8; paintT = TUNE.paintHold;
      A.fanfare(stars); A.splash(); flash = 0.12;   // мягкий отблеск вместо вспышки на весь экран
      if (!lessonSoon() && !trainNear()) sayNext('Ух ты! Какая красивая машинка!');   // урок или поезд оборвал бы на полуслове
      popText(o.col.name + '!', o.x, 150 * S, o.col.c);
      burst(o.x, 90 * S, 30, [o.col.c, '#fff', '#ffd93d'], 320 * S, 'conf');
      paintPuffs(o.col.c, mix(o.col.c, '#ffffff', 0.45));
      objs.splice(q, 1); continue;
    }
    if (o.t === 'mon') {
      if (!outOfFuel && !railWait) o.x -= TUNE.monSpeed * (o.bump ? 3 : 1) * S * dt;   // задел машинку — убегает быстрее
      if (!o.said && hintO !== o && !outOfFuel && o.x - carX < (W - CARX) * 0.9 && T - monTalk > 6 && !A.talking() && !tn) {
        o.said = 1; monTalk = T; A.say(pick(MONSTER_LINES));
      }                                    // монстрик бежит навстречу
      if (!o.hit && !outOfFuel && bx1 > o.x - 36 * S && bx0 < o.x + 36 * S) {
        if (by0 < 66 * S) {                      // как яма: удар и замедление, поездка продолжается
          o.hit = o.bump = true; spd *= 0.45; A.clunk(); hurt('mon');
          if (state !== 'play') return;          // четвёртый удар — в мастерскую
          continue;
        }
        o.hit = true; stars += 2; bumpRow(); A.coin(6); goodHop('mon');
        if (!A.talking() && !tn) { monTalk = T; A.say('Ой, перепрыгнул!'); }
        popText('ПЕРЕПРЫГНУЛ!', carX, carY + car.h * S, '#7bd66b');
        burst(o.x, 60 * S, 14, ['#7bd66b', '#ffd93d', '#fff'], 280 * S, 'spark');
      }
    }

    if (o.t === 'star') {
      /* Магнит. Трёхлетка не целится: без притяжения дуга звёзд над трамплином
         пролетала мимо почти всегда. Радиус небольшой — это помощь, а не автосбор. */
      var mdx = carX - o.x, mdy = (carY + car.h * S * 0.5) - o.y, mr = 120 * S;
      if (mdx * mdx + mdy * mdy < mr * mr) {
        o.x += mdx * Math.min(1, dt * 7); o.y += mdy * Math.min(1, dt * 7);
      }
      if (bx1 > o.x - 34*S && bx0 < o.x + 34*S && by1 > o.y - 36*S && by0 < o.y + 36*S) {
        stars++; combo++; comboT = 1.2;
        A.coin(combo);
        popText('+1', o.x, o.y + 30 * S, '#ffd93d');
        burst(o.x, o.y, 7, ['#ffd93d','#fff3b0','#ffb703'], 300 * S, 'spark', [0.3, 0.6]);   // мало коротких искр: звёзд много
        bumpRow();
        objs.splice(q, 1); continue;
      }
    } else if (o.t === 'fuel' && !o.help) {
      var fy = o.y + Math.sin(o.ph * 2.2) * 8 * S;
      if (bx1 > o.x - 44*S && bx0 < o.x + 44*S && by1 > fy - 52*S && by0 < fy + 52*S) {
        fuel = Math.min(1, fuel + 0.6);
        A.fuelUp();
        fuelPicks++;
        if (fuelPicks % 10 === 0 && tankMul < 2.0) {          // десятая канистра — бак побольше
          tankMul = Math.min(2.0, tankMul + 0.12); tune();
          A.fanfare(stars); flash = 0.35;
          popText('БАК БОЛЬШЕ!', o.x, fy + 110 * S, '#ffd93d');
          burst(o.x, fy + 40 * S, 16, ['#7bd66b', '#ffd93d', '#fff'], 300 * S, 'spark');
        } else popText('+БЕНЗИН', o.x, fy + 60 * S, '#7bd66b');
        if (story && curStage().t === 'fuelrun' && stageSub === 3) {
          stageSub = 4; fuel = 1; finishLine();
          A.say('Ура! Полный бак! Едем к финишу!');
        }
        burst(o.x, fy + 30 * S, 14, ['#ff4d4d','#ffd93d','#fff'], 280 * S, 'spark');
        objs.splice(q, 1); continue;
      }
    } else if (o.t === 'balloon') {
      var by = o.y + Math.sin(o.ph * 1.6) * 16 * S;
      if (bx1 > o.x - 32*S && bx0 < o.x + 32*S && by1 > by - 38*S && by0 < by + 38*S) {
        stars++;
        A.pop(); A.coin(row + 1);   // звёздочку дали — значит и чим награды тоже
        burst(o.x, by, 16, ['#ff4d6d','#ffd93d','#4fc3f7','#7bd66b'], 340 * S, 'conf');
        popText('ХЛОП!', o.x, by, '#ff4d6d');
        bumpRow();
        objs.splice(q, 1); continue;
      }
    } else if (o.t === 'cone' && !o.hit) {
      if (bx1 > o.x - 11*S && bx0 < o.x + 11*S && by0 < 34*S) {   // был неперепрыгиваем: зона шире прыжка
        o.jumped = false;
        o.hit = true; o.vx = rnd(380, 560) * S + spd * 0.4; o.vy = rnd(400, 560) * S; o.rot = 0; o.vr = rnd(5, 14);   // летит вправо — и крутится по ходу
        /* Диктор обещает «Их можно сбивать!» — как у лужи, обещание держим: весело отлетел, ни «ой», ни вмятины.
           Звезды за это нет: она — за прыжок. */
        A.clatter(); A.coin(2);
        burst(o.x + 70 * S, 70 * S, 16, ['#fff', '#ffd93d', '#fff', '#ffb703'], 340 * S, 'spark');
      } else if (!o.over && carX > o.x + 24 * S && carY > 26 * S) {
        /* Перепрыгнул — звезда: удачный прыжок заметнее сбитого конуса. */
        o.over = 1; stars += 1; bumpRow(); A.coin(5); goodHop('cone'); praiseJump();
        popText('+1', o.x, 150 * S, '#7bd66b');
      }
    } else if (o.t === 'cone' && o.hit) {
      o.vy -= GRAV * 0.55 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.rot += o.vr * dt;
      if (o.y < 0) { o.y = 0; o.vy *= -0.35; o.vx *= 0.6; o.vr *= 0.5; }
    } else if (o.t === 'puddle' && !o.done) {
      if (Math.abs(carX - o.x) < o.w * 0.5 && carY < 30 * S) {
        /* Диктор обещает «проедем — будут брызги», а код снимал здоровье: первое,
           чему игра учила, — что диктору верить нельзя. Лужа теперь пачкает и
           притормаживает (и тем оправдывает мойку), но не наказывает. */
        o.done = true; A.splash(); A.hiss();
        carDirty = true; spd *= 0.82;
        popText('БРЫЗГИ!', o.x, 150 * S, '#4fc3f7');
        for (var w2 = 0; w2 < 26; w2++)
          P({ x: carX + rnd(-o.w*0.4, o.w*0.4), y: 6*S, vx: rnd(-320,420)*S, vy: rnd(220,560)*S,
              r: rnd(5,14)*S, c: pick(['#4fc3f7','#81d4fa','#e1f5fe']), kind:'drop', life: rnd(0.4,0.8) });
      }
    } else if (o.t === 'pit' && !o.fell) {
      if (Math.abs(carX - o.x) < o.w * 0.45 && carY < 26 * S) {
        o.fell = true; o.bite = 1.1; A.fall(); A.clatter(); spd *= 0.45;
        hurt('pit');
      } else if (!o.fell && !o.over && carX > o.x + o.w * 0.5 && carY > 26 * S) {
        o.over = true; stars += 1; bumpRow(); A.coin(5); goodHop('pit'); praiseJump();
        popText('+1', o.x, 150 * S, '#7bd66b');
      }
    } else if (o.t === 'arch' && !o.used) {
      if (carX > o.x) {
        o.used = true; celebrate = 2.4; fuel = Math.min(1, fuel + 0.3);
        /* Радуга-ворота посреди заезда — это смена места, а не конец уровня:
           ни очков за уровень, ни мастерской, ни реплики «Уровень пройден». */
        if (o.gate) {
          setTheme(themeIx + 1); stars += 2; A.fanfare(stars); A.cheer();
          sayNext('Молодец! Поехали!');
          popText('НОВОЕ МЕСТО!', carX, carY + ch, '#ffd93d');
          for (var cg = 0; cg < 40; cg++)
            P({ x: o.x + rnd(-120, 120) * S, y: rnd(40, 300) * S, vx: rnd(-160, 160) * S, vy: rnd(60, 260) * S,
                r: rnd(6, 14) * S, c: pick(['#ff4d6d', '#ffd93d', '#4fc3f7', '#7bd66b']), kind: 'conf',
                life: rnd(0.7, 1.4), vr: rnd(-8, 8) });
          continue;
        }
        stars += 5;
        level++;
        if (story) { finishing = true; A.say('Финиш!'); }
        else { pendingRepair = true; setTheme(themeIx + 1); }
        A.fanfare(level); A.cheer(); A.say('Уровень пройден! Ты молодец!');
        popText('УРА!', carX, carY + ch, '#fff');
        for (var c2 = 0; c2 < 90; c2++)
          P({ x: o.x + rnd(-160,160)*S, y: rnd(180, 380)*S, vx: rnd(-260,260)*S, vy: rnd(-40,320)*S,
              r: rnd(7,16)*S, c: pick(['#ff4d6d','#ffd93d','#4fc3f7','#7bd66b','#c77dff','#ff9f1c']),
              kind:'conf', life: rnd(1.2,2.2), vr: rnd(-10,10) });
      }
    }
  }

  if (pendingRepair && celebrate > 0 && celebrate < 0.7) { pendingRepair = false; toRepair(); return; }

  if (comboT > 0) { comboT -= dt; if (comboT <= 0) combo = 0; }
  if (sirenT > 0) sirenT -= dt;
  if (dmgT > 0) dmgT = Math.max(0, dmgT - dt);
  if (paintRevT > 0) paintRevT = Math.max(0, paintRevT - dt);
  if (fxT > 0) fxT -= dt;
  if (celebrate > 0) celebrate -= dt;
  if (flash > 0) flash -= dt;
  if (shake > 0) shake = Math.max(0, shake - dt * 26 * S);
  if (flipT > 0) flipT = Math.max(0, flipT - dt * 2.2);

  if (car.fx === 'water' && fxT > 0.1 && RNG() < dt * 40)
    P({ x: carX + cw*0.42, y: carY + ch*0.65, vx: rnd(280,700)*S, vy: rnd(140,400)*S,
        r: rnd(5,12)*S, c: pick(['#4fc3f7','#81d4fa','#fff']), kind:'drop', life: rnd(0.5,0.9) });
}

