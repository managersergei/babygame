# Мельница 1. Белая с парусами
| файл | размер | что это |
|---|---|---|
| `body.png` | 616×930 | корпус без лопастей |
| `blades.png` | 876×876 | лопасти, центр вращения — ровно центр картинки (438, 438) |
| `preview.png` | — | собранный вид |

**Ось в `body.png`:** (308, 226) px, в долях — (0.5000, 0.2430). Масштаб у корпуса и лопастей общий.

**Проверено:** рамка лопастей при повороте на 0° и 90° совпадает; просмотрено на тёмном и голубом фоне.

**Как подключить:** нарисовать корпус, перенести начало координат в ось, `rotate(t)`, нарисовать лопасти от (−438, −438).

**Генерация:** корпус и лопасти отдельно; из картинки лопастей взята одна, код повторил её четыре раза через 90°.
* `m1_body` — cf_worker / @cf/black-forest-labs/flux-1-schnell, seed 1

  > one tall tapering round cream plaster tower house with a red tiled dome cap roof, arched wooden door, two small round windows, stones at the base, polished 3D-style cartoon game asset, soft volumetric shading, glossy highlights, rich saturated colors, rounded friendly shapes, crisp clean edges, straight eye-level side view, centered, whole object visible with wide margin, isolated on pure plain white background, no ground, no shadow, no text
* `m1_bl` — cf_worker / @cf/black-forest-labs/flux-1-schnell, seed 1

  > a windmill rotor only, four long wooden lattice sails with cream cloth forming a plus sign cross, round red hub in the exact middle, flat exact front view, symmetrical, polished 3D-style cartoon game asset, soft volumetric shading, glossy highlights, rich saturated colors, rounded friendly shapes, crisp clean edges, straight eye-level side view, centered, whole object visible with wide margin, isolated on pure plain white background, no ground, no shadow, no text

**Лицензия:** FLUX.1-schnell — лицензия Apache 2.0, коммерческое использование разрешено (по памяти о лицензии модели, перед релизом перепроверить). Сид для Cloudflare записан, но relay его модели flux не передаёт: повторить картинку один в один нельзя, хранить исходник.

**Слабые места:** Паруса несимметричны (так устроены и настоящие), внутренний край у втулки подрезан. Лучше всех читается как мельница.
