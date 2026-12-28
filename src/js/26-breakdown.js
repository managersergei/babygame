/* ═══════════════ 17bv. ПОЛОМКА НА ДОРОГЕ ═══════════════
   Машинка чихает, кренится и теряет колесо — и только потом едем в мастерскую. */
var crash = { t: 0, wx: 0, wy: 0, vx: 0, vy: 0, rot: 0, tilt: 0 }, fromCrash = false;

function toBreakdown(why) {
  if (state !== 'play') return;
  state = 'crash'; crash.t = 0; crash.tilt = 0; crash.all = why === 'train';
  damage = 3; spd = 0; crash.off = 0;
  crash.wx = carX + 30 * S; crash.wy = 50 * S;
  crash.vx = rnd(220, 380) * S; crash.vy = rnd(360, 520) * S; crash.rot = 0;
  shake = 0;                                // тряска кадра для 2–4 лет вредна: событие отыгрывает крен кузова
  Mic.disarm(); A.engine(0, 1, false);
  A.sputter(); A.clatter();
  fromCrash = true;                               // фразу скажем один раз — здесь
  A.say('Ой-ой! Машинка сломалась! Смотри, колёса упали!');
  var d3 = crash.d3 = typeof Plat3D !== 'undefined' && Plat3D.on(), cw = vehW(car.id, car.h * S);
  if (d3) for (var j = 0; j < 7; j++)              // в 3D — семь гранёных клубов у отвалившегося колеса, а не 26 прозрачных кружков
    P({ x: carX + (j * 0.13 - 0.2) * cw, y: carY + rnd(20, 50) * S, z: 1.2, vx: (j - 3) * 14 * S, vy: rnd(0, 30) * S,
        r: rnd(24, 34) * S, c: j % 2 ? '#d8dee8' : '#aab3c2', kind: 'puff', life: rnd(0.6, 0.9), ay: -20 * S });
  else for (var i = 0; i < 26; i++)
    P({ x: carX + rnd(-40, 40) * S, y: carY + rnd(30, 110) * S, vx: rnd(-180, 180) * S,
        vy: rnd(80, 300) * S, r: rnd(8, 20) * S, c: pick(['#9aa3b2', '#d8dee8', '#7a8090']),
        kind: 'puff', life: rnd(0.7, 1.4), ay: -120 * S });
  setPad();
}

function updateCrash(dt) {
  crash.t += dt;
  crash.tilt = Math.sin(crash.t * 22) * 0.05 * Math.max(0, 1 - crash.t * 0.8);
  var gy0 = groundProbe(carX, carY); if (carY > gy0) carY = Math.max(gy0, carY - 700 * S * dt);   // сломалась в прыжке — садится на землю
  crash.vy -= GRAV * 0.55 * dt;
  crash.wx += crash.vx * dt; crash.wy += crash.vy * dt; crash.rot += crash.vx * dt / (33 * S);   // путь / радиус: остановилось — не крутится
  if (crash.wy < 0) { crash.wy = 0; crash.vy *= -0.42; crash.vx *= 0.72; }
  if (crash.d3) {
    if (RNG() < dt * 7)                            // дымок поднимается за кабиной: лицо героя открыто
      P({ x: carX + (0.02 + rnd(-0.05, 0.05)) * vehW(car.id, car.h * S), y: carY + car.h * S * 0.7, z: -0.8, vx: rnd(-50, 10) * S, vy: rnd(90, 150) * S,
          r: rnd(13, 20) * S, c: pick(['#b9c0cc', '#d8dee8']), kind: 'puff', life: rnd(0.9, 1.3), ay: -60 * S });
  } else if (RNG() < dt * 26)
    P({ x: carX + rnd(-30, 20) * S, y: carY + car.h * S * 0.9, vx: rnd(-60, 40) * S, vy: rnd(90, 200) * S,
        r: rnd(10, 22) * S, c: pick(['#b9c0cc', '#d8dee8']), kind: 'puff', life: rnd(0.6, 1.2), ay: -140 * S });
  if (shake > 0) shake = Math.max(0, shake - dt * 22 * S);
  if (crash.t > 2.6) { starsAfterStop(); toRepair(); }
}

/* В 3D поломка идёт в той же сцене, где ехали: камера и мир на месте, у модели нет переднего колеса, кузов клюнул носом
   (updCar в 17b-plat3d.js). Раньше на 2,6 с включался старый 2D-мир — другая дорога и звёзды с лицами. */
function drawCrash() {
  noWheels = true; missWheels = 1;
  var in3 = typeof Plat3D !== 'undefined' && Plat3D.on();
  if (in3) { drawPlayScene(); in3 = Plat3D.on(); }
  noWheels = false;
  if (!in3) drawCrash2();
  var wx = (crash.wx - carX) + CARX, dy = in3 ? Plat3D.dy() : 0;
  shadow(wx, GY + 12 * S + dy, 26 * S * clamp(1 - crash.wy / (400 * S), 0.4, 1));
  spr('wheel', wx, GY - (in3 ? 32 : 21) * S - crash.wy + dy, (in3 ? 82 : 66) * S, { rot: crash.rot, mid: true });
  outText('ОЙ! КОЛЕСО ОТВАЛИЛОСЬ!', W / 2, 80 * S, 44 * S, '#fff', '#c0392b');
}
function drawCrash2() {
  drawSky(); drawClouds(); drawFar(); drawRoad(); drawProps();
  drawObjs();
  drawParts(true);
  var h = car.h * S;
  g.save();
  g.globalAlpha = 0.4; g.fillStyle = shColor();
  g.beginPath(); g.ellipse(CARX, GY + 8 * S, vehW(car.id, h) * 0.42, 13 * S, 0, 0, TAU); g.fill();
  g.restore();
  noWheels = crash.t > 0.5; missWheels = 1;        // колесо отлетело — кузов оседает
  drawVehicle(car.id, CARX, GY + (noWheels ? 10 * S : 0), h, { rot: crash.tilt });
  noWheels = false;
}

