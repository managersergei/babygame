/* ═══════════════ 9. БЕНЗИН ═══════════════ */
/* Бак опустел — поездка не кончается. Машинка докатывается, канистра приезжает к ней, касание или
   EMPTY.auto секунд ожидания — и едем дальше с теми же звёздами, в том же месте. */
var EMPTY = {
  coast: 1.2,    // c накатом до остановки
  tap:   0.6,    // c после остановки, когда нажатие уже заправляет
  auto:  6,      // c после остановки — заправляемся сами
  pour:  0.75,   // c заливка: канистра поднимается к машинке и наклоняется
  can:   1.6,    // c канистра въезжает из-за края кадра
  look:  3       // c ищем свободное место; яму, трамплин, платформу и переезд проезжаем всегда
};

/* Можно ли встать здесь: на земле, и там, где остановимся, ничего не стоит. */
function dryPlace(dt) {
  dryT += dt;
  if (!grounded || ghRamp) return false;
  var a = Math.max(190 * S, spd / EMPTY.coast), stop = carX + spd * spd / (2 * a);
  for (var i = 0; i < objs.length; i++) {
    var o = objs[i], end = o.x + (o.w || 0);
    if (/^(rail|pit|ramp|plat)$/.test(o.t)) {
      if (end > carX - 130 * S && o.x - (o.w || 0) * 0.5 < stop + 260 * S) return false;
    } else if (dryT < EMPTY.look && !o.hit && !o.done && /^(cone|puddle|ball|mon|fuel|arch|tlight|sheep)$/.test(o.t)) {
      if (o.x > carX - 60 * S && o.x < stop + (o.t === 'mon' ? 460 : 330) * S) return false;
    }
  }
  return true;
}
function runDry() {
  outOfFuel = true; jumps = 0; dryT = 0; dryRun = 0; emptyT = 0;
  coastA = Math.max(190 * S, spd / EMPTY.coast);
  A.sputter(); A.engine(0, 1, false);
  if (story && stageFired && curStage().lesson === 'fuel' && !learned.fuel) return;   // дальше ведёт урок БЕНЗИН
  helpCan = { t:'fuel', x: carX + W, y: 58 * S, ph: 0, help: 1, pour: 0 };
  objs.push(helpCan); placeCan();
}
/* Канистра едет относительно машинки: пока та докатывается, место встречи не уплывает. */
function placeCan() {
  var k = clamp(dryRun / EMPTY.can, 0, 1), e = 1 - Math.pow(1 - k, 3),
      near = vehW(car.id, car.h * S) * 0.5 + 130 * S;
  helpCan.x = carX + lerp(W - CARX + 80 * S, near, e);
  helpCan.y = 58 * S + Math.abs(Math.sin(dryRun * 4)) * (12 + 14 * clamp(emptyT * 2, 0, 1)) * S;   // подпрыгивает: «я здесь»
}
/* Шаг сцены, пока бак пуст. true — заправились сами. */
function stepEmpty(dt) {
  dryRun += dt; idleT = 0;
  if (helpCan) placeCan();
  if (!emptyShown) return false;
  emptyT += dt;
  if (emptyT < EMPTY.auto) return false;
  refuel(); return true;
}
/* После заправки канистра ныряет в машинку — и только потом исчезает. */
function stepPour(dt) {
  if (!helpCan || !helpCan.pour) return;
  helpCan.pour -= dt;
  /* Треть времени — к борту (место считаем от машинки: она уже едет), дальше льёт. Наклон рисует сцена — по pour. */
  var k = clamp(1 - helpCan.pour / EMPTY.pour, 0, 1), e = clamp(k * 2.6, 0, 1); e = e * e * (3 - 2 * e);
  helpCan.x = carX + lerp(helpCan.dx0, vehW(car.id, car.h * S) * 0.4, e); helpCan.y = lerp(helpCan.y0, carY + car.h * S * 1.42 + 46 * S, e);
  if (k > 0.45 && k < 0.9 && RNG() < dt * 40)
    P({ x: helpCan.x - 60 * S, y: helpCan.y - 78 * S, vx: rnd(-50, 10) * S, vy: 0, r: rnd(4, 7) * S, c: '#ffc21a', kind: 'drop', life: 0.35 });
  if (helpCan.pour > 0) return;
  var i = objs.indexOf(helpCan); if (i >= 0) objs.splice(i, 1);
  helpCan = null;
}

function refuel() {
  emptyT = 0; if (helpCan) { helpCan.pour = EMPTY.pour; helpCan.dx0 = helpCan.x - carX; helpCan.y0 = helpCan.y; }
  fuel = 1; outOfFuel = false; emptyShown = false; lowT = 0; refuels++;
  spd = (easy ? EASYSPD : CRUISE) * 0.7;
  flash = 0.3;
  A.fuelUp(); A.say('Поехали!');
  burst(carX, carY + car.h * S * 0.5, 26, ['#ff4d4d','#ffd93d','#fff'], 320 * S, 'spark');
  popText('ПОЛНЫЙ БАК!', carX, carY + car.h * S * 2.1, '#ffd93d');
  /* Следующая канистра — за краем кадра, и только если впереди ещё нет другой. */
  if (!objs.some(function (o) { return o.t === 'fuel' && !o.help && o.x > carX && o.x < carX + 1600 * S; })) {
    var was = lastFuelX;
    spawnFuel(carX + Math.max(760 * S, W - CARX + 100 * S));
    lastFuelX = Math.max(was, lastFuelX);
  }
  setPad();
}

function drawFuelBar() {
  var x = 26 * S, y = 26 * S, h = 40 * S, w0 = 300 * S, ix = x + 34 * S;
  /* Ширину считаем ДО отрисовки: раньше подложка и колба рисовались по старой ширине,
     а заливка и обводка по новой — шкала выглядела сломанной. */
  var w = tankMul > 1 ? Math.min(w0 * tankMul, W * 0.34) : w0;
  /* Мало бензина ребёнок узнаёт не по надписи (он её не читает), а по тому,
     что канистра начинает подпрыгивать. Движение объекта возрасту разрешено, мигание — нет. */
  spr('fuel', ix, y + h + 16 * S, 76 * S,
      (fuel < 0.25 && !outOfFuel) ? { dy: -Math.abs(Math.sin(T * 4)) * 10 * S } : {});
  var bx = x + 76 * S;
  g.save();
  g.fillStyle = 'rgba(20,25,40,.35)'; roundRect(bx - 4*S, y - 4*S, w + 8*S, h + 8*S, (h+8*S)/2); g.fill();
  g.fillStyle = 'rgba(255,255,255,.45)'; roundRect(bx, y, w, h, h/2); g.fill();
  var f = clamp(fuel, 0, 1);
  var col = f > 0.5 ? '#4ade80' : f > 0.25 ? '#ffd93d' : '#ff4d4d';
  if (f < 0.25) g.globalAlpha = 0.7 + Math.abs(Math.sin(T * 3.4)) * 0.3;   // 1,1 Гц: было 2,2 — впритык к возрастному порогу
  if (f > 0.005) {
    var grd = g.createLinearGradient(bx, y, bx, y + h);
    grd.addColorStop(0, '#ffffff'); grd.addColorStop(0.25, col); grd.addColorStop(1, col);
    g.fillStyle = grd;
    roundRect(bx, y, Math.max(h * 0.5, w * f), h, h / 2); g.fill();
  }
  g.globalAlpha = 1;
  g.lineWidth = 4 * S; g.strokeStyle = '#ffffff';
  roundRect(bx, y, w, h, h / 2); g.stroke();
  /* Рост бака — насечками внутри шкалы, а не подписью «×1.1»: цифру ребёнок не читает,
     а крупная надпись за краем шкалы выглядела приклеенной. */
  var lv = Math.round((tankMul - 1) / 0.12);
  for (var q = 1; q <= lv && q <= 6; q++) {
    /* Насечка — прежняя граница бака: первая на краю исходного, каждая следующая — перед
       своим апгрейдом. Участок справа от последней и есть «вот сколько прибавилось». */
    var nx = bx + w0 * (1 + 0.12 * (q - 1));
    if (nx > bx + w - 6 * S) break;
    g.fillStyle = 'rgba(122,75,0,.45)';
    roundRect(nx, y + h * 0.28, 3 * S, h * 0.44, 1.5 * S); g.fill();
  }
  g.restore();

  if (f < 0.25 && !outOfFuel) {          // надпись для взрослого — спокойная, мигает уже сама шкала
    g.save(); g.globalAlpha = 0.85;
    outText('МАЛО БЕНЗИНА!', bx + w0 * 0.5, y + h + 30 * S, 26 * S, '#fff', '#c0392b');
    g.restore();
  }
}

/* Пустой бак: ни плёнки, ни надписей — сцена живая. Касание в любом месте кадра — то же, что пробел. */
function emptyTap() {
  tapReset();
  tapZone(W / 2, H / 2, W, H, function () { if (outOfFuel) action(); });
}
