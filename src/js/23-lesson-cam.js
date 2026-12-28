/* ═══════════════ 17bb2. КАМЕРА УРОКА ═══════════════
   Кадр не замирает: камера наезжает на предмет разговора и медленно плывёт. */
var cam = { z: 1, tz: 1, fx: 0, fy: 0, t: 0, box: null };   // box — что обязано остаться в кадре целиком: герой и предмет урока

function camTo(fx, fy, z, box) { cam.fx = fx; cam.fy = fy; cam.tz = z || 1.75; cam.z = 1.04; cam.t = 0; cam.box = box || null; }
function camStep(dt) { cam.t += dt; cam.z += (camFit() - cam.z) * Math.min(1, dt * 1.1); }   // ~1,5 с: рывок камеры для 2–4 лет резок

/* Свободная полоса урока: сверху — слово, кружки и значок «слушай», снизу — большая кнопка. */
function lessonBand() {
  var pad = document.getElementById('pad').getBoundingClientRect();
  var s = lessonSign(), top = Math.max(lessonDotsY() + 20 * S, s.y + s.r) + 28 * S;
  return { l: W * 0.03, r: W * 0.97, t: les.low ? 10 : top, b: (pad.height > 20 ? pad.top : H) - 8 };
}
function camFit() {                                // наезжаем не сильнее, чем позволяют герой и предмет вместе
  var b = cam.box;
  if (!b) return cam.tz;
  var v = lessonBand();
  return clamp(Math.min((v.r - v.l) / (b.r - b.l), (v.b - v.t) / (b.b - b.t)), 1.04, cam.tz);
}
/* Точка взгляда, при которой отрезок lo..hi ложится внутрь полосы from..to (a — где точка взгляда на экране). */
function camKeep(f, a, z, lo, hi, from, to) {
  return Math.min(Math.max(f, hi - (to - a) / z), lo + (a - from) / z);
}

/* Мир нарисован ровно на [0..W]×[0..H]: за его краем пусто. Поэтому точка взгляда зажата так, чтобы
   кадр целиком лежал на нарисованном, с учётом покачивания (dx, dy): пока увеличение маленькое,
   сдвигаться почти некуда, и камера уходит к предмету вместе с наездом. Наплыв нового экрана
   (0,97 → 1) показывает чуть больше кадра — видимые края берём из текущего преобразования холста. */
function withCam(fn) {
  var ax = W / 2 + Math.sin(cam.t * 0.55) * 16 * S, ay = H * 0.44 + Math.cos(cam.t * 0.42) * 9 * S;
  var m = g.getTransform(), k = m.a > 0 ? m.a : DPR;
  var L = Math.min(0, -m.e / k), R = Math.max(W, (W * DPR - m.e) / k),
      U = Math.min(0, -m.f / k), D = Math.max(H, (H * DPR - m.f) / k);
  var z = Math.max((R - L) / W, (D - U) / H, cam.z);
  var fx = cam.fx, fy = cam.fy;
  if (cam.box) {
    var v = lessonBand();
    fx = camKeep(fx, ax, z, cam.box.l, cam.box.r, v.l, v.r);
    fy = camKeep(fy, ay, z, cam.box.t, cam.box.b, v.t, v.b);
  }
  fx = clamp(fx, (ax - L) / z, W - (R - ax) / z);
  fy = clamp(fy, (ay - U) / z, H - (D - ay) / z);
  g.save();
  g.translate(ax, ay);
  g.scale(z, z);
  g.translate(-fx, -fy);
  fn();
  g.restore();
}

/* Тёмная виньетка со светлым пятном ровно там, куда смотрит камера. */
function spotlight(alpha) {
  var r = Math.max(W, H) * 0.62;
  var grd = g.createRadialGradient(W / 2, H * 0.47, r * 0.18, W / 2, H * 0.47, r);
  grd.addColorStop(0, 'rgba(10,18,40,0)');
  grd.addColorStop(0.55, 'rgba(10,18,40,' + (alpha * 0.55).toFixed(2) + ')');
  grd.addColorStop(1, 'rgba(8,14,32,' + (alpha * 0.92).toFixed(2) + ')');
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
}

function findObj(t) {
  for (var i = 0; i < objs.length; i++) if (objs[i].t === t) return objs[i];
  return null;
}
function scr(o) { return (o.x - carX) + CARX; }

/* «Руль» в 3D рисует своя камера, наезда у неё нет: рамку внимания рисуем без преобразования. */
function lane3d() { return les.from === 'lane' && typeof Lane3D !== 'undefined' && Lane3D.on(); }
function lessonBg() {                              // «play» — вся езда: у предметных уроков своё поле bg не заполнено
  var b = LESSONS[les.key].bg;
  return les.from === 'lane' ? 'lane' : b === 'repair' || b === 'paint' || b === 'wash' ? b : 'play';
}

/* Где на экране (до наезда) стоит герой: размеры — те же, что в сценах мастерской, покраски, мойки и езды. */
function lessonHero() {
  var bg = lessonBg(), x = CARX, k = 1, y = GY;
  if (bg === 'lane') {
    var n = laneProj(0), w = LN.carW * S * 0.62;
    x = n.cx + ln.x * n.half * LN.laneK; y = H * LN.carY;
    return { l: x - w, r: x + w, t: y - LN.carW * S * 1.05, b: y + 14 * S };
  }
  if (bg === 'repair') { x = W * 0.30; k = 1.25; }
  else if (bg === 'paint') { x = W * 0.33; k = 1.15; }
  else if (bg === 'wash') { x = W * 0.38; k = 1.2; }
  else y = GY - carY + (typeof Plat3D !== 'undefined' && Plat3D.on() ? Plat3D.dy() : 0);
  var d3 = bg === 'play' && typeof Plat3D !== 'undefined' && Plat3D.on();      // 3D-модель крупнее спрайта
  var h = car.h * S * k, hw = vehW(car.id, h) * (d3 ? 0.64 : 0.54);
  return { l: x - hw, r: x + hw, t: y - h * (d3 ? 1.4 : 1.1), b: y + 14 * S };
}
function lessonBox(f) {
  var b = lessonHero(), q = 60 * S, fly = les.obj && (les.obj.t === 'bird' || les.obj.t === 'plane');   // в 3D летящие рисуются выше точки
  if (LESSONS[les.key].key) return b;                             // урок клавиши — только герой
  if (lessonBg() === 'repair')                                    // считаем колёса — в кадре нужны все
    b.r = Math.max(b.r, W * 0.56 + (rep.wheels.length - 1) / 2 * 175 * S + 66 * S);
  return { l: Math.min(b.l, f[0] - q), r: Math.max(b.r, f[0] + q), t: Math.min(b.t, f[1] - q * (fly ? 2.2 : 1.4)), b: Math.max(b.b, f[1] + q) };
}

/* Птица, самолёт, солнце на телефоне летят там, где стоит слово. Не помещаются под ним вместе с героем —
   слово уходит вниз вправо, на пустую дорогу. Решаем один раз, в начале урока. */
function lessonLow(f, b) {
  if (LESSONS[les.key].key || !les.obj || (lessonBg() !== 'play' && lessonBg() !== 'lane')) return false;
  if (lane3d()) return f[1] - 24 * S < lessonDotsY() + lessonDotR();
  var v = lessonBand(), low = lessonDotsY() + lessonDotR();
  return (b.b - b.t) * 1.04 > v.b - v.t || (f[1] - 60 * S) * camFit() < low;     // ниже, чем y·z, камера предмет не опустит: сверху край мира
}

/* Куда смотреть на каждом уроке. */
function lessonFocus(key) {
  var o;
  if (les.from === 'lane') {                                     // в «руле» координаты свои
    if (typeof Lane3D !== 'undefined' && Lane3D.on()) {          // 3D: точка — по 3D-камере, иначе кружок «уплывал»
      var q3 = les.obj ? Lane3D.projObj(les.obj, les.obj.sky ? 0 : 1.1) : Lane3D.project(0, ln.x, 1.4);
      if (q3) return [q3.x, q3.y];
    }
    if (les.obj) {
      var lo = les.obj, lp = laneProj(lo.z);
      return [lp.cx + lo.lane * lp.half * LN.laneK + (lo.fx || 0) * lp.k,          // там же, где предмет рисует сцена: с изгибом и высотой
              lp.y - (lo.sky ? (180 + (lo.ph % 1) * 90) * S : lo.air ? lo.air * S : 0) * lp.k - laneH(lo, lp.k) * 0.5];
    }
    var nr = laneProj(0);
    return [W / 2 + ln.x * nr.half * LN.laneK, H * LN.carY - 90 * S];   // урок про клавишу — смотрим на машинку
  }
  if (les.obj) {
    var ob = les.obj, oy;
    if (ob.t === 'rail' && ob.train) {                           // на уроке «поезд» смотрим на состав
      var GG = railGeom(scr(ob)), P = railAt(GG, ob.p);
      return [P[0], P[1] - 46 * S];
    }
    if (ob.t === 'bird' || ob.t === 'plane') oy = ob.y;          // летят по небу
    else if (ob.t === 'plat' || ob.t === 'ramp') oy = GY - ob.h;
    else if (ob.t === 'balloon') oy = GY - ob.y;
    else if (ob.t === 'star') oy = GY - ob.y;
    else if (ob.t === 'fuel') oy = GY - ob.y - 20 * S;
    else oy = GY - 50 * S;
    return [scr(ob), oy];
  }
  if (key === 'jump')  { o = findObj('pit');    return [o ? scr(o) : CARX + 300 * S, GY - 20 * S]; }
  if (key === 'stop')  { o = findObj('tlight'); return [o ? scr(o) : CARX + 300 * S, GY - 150 * S]; }
  if (key === 'beep')  { o = findObj('sheep');  return [o ? scr(o) : CARX + 300 * S, GY - 60 * S]; }
  if (key === 'el_jump0' || key === 'el_gas0') return [CARX, GY - 90 * S];
  if (key === 'gas')   return [CARX - 220 * S, GY - 100 * S];
  if (key === 'fuel')  return [CARX + 40 * S, GY - 110 * S];
  if (key === 'light') return [CARX + 60 * S, GY - 110 * S];
  if (key === 'one' || key === 'two' || key === 'three') return [W * 0.56, GY - 55 * S];   // середина ряда колёс
  if (key === 'black' || key === 'red' || key === 'blue') return [W * 0.5, GY - 110 * S];
  if (key === 'water') return [W * 0.42, GY - 100 * S];
  return [CARX, GY - 90 * S];
}

