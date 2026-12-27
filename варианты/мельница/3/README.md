# Мельница 3. Кирпичная с вертушкой
| файл | размер | что это |
|---|---|---|
| `body.png` | 507×958 | корпус без лопастей |
| `blades.png` | 816×816 | лопасти, центр вращения — ровно центр картинки (408, 408) |
| `preview.png` | — | собранный вид |

**Ось в `body.png`:** (252, 238) px, в долях — (0.4970, 0.2484). Масштаб у корпуса и лопастей общий.

**Проверено:** рамка лопастей при повороте на 0° и 90° совпадает; просмотрено на тёмном и голубом фоне.

**Как подключить:** нарисовать корпус, перенести начало координат в ось, `rotate(t)`, нарисовать лопасти от (−408, −408).

**Генерация:** корпус и лопасти отдельно; из картинки лопастей взята одна, код повторил её четыре раза через 90°, вторая пара перекрашена в жёлтый.
* `m3_body` — cf_worker / @cf/black-forest-labs/flux-1-schnell, seed 1

  > one tall chubby rounded tower house made of light orange bricks, bright blue rounded cap roof, big round window, arched red door with small steps, flower boxes, polished 3D-style cartoon game asset, soft volumetric shading, glossy highlights, rich saturated colors, rounded friendly shapes, crisp clean edges, straight eye-level side view, centered, whole object visible with wide margin, isolated on pure plain white background, no ground, no shadow, no text
* `m3_bl` — cf_worker / @cf/black-forest-labs/flux-1-schnell, seed 1

  > a toy pinwheel rotor only, four wide rounded paddles forming a plus sign cross, yellow and red paddles, round blue hub in the exact middle, flat exact front view, symmetrical, polished 3D-style cartoon game asset, soft volumetric shading, glossy highlights, rich saturated colors, rounded friendly shapes, crisp clean edges, straight eye-level side view, centered, whole object visible with wide margin, isolated on pure plain white background, no ground, no shadow, no text

**Лицензия:** FLUX.1-schnell — лицензия Apache 2.0, коммерческое использование разрешено (по памяти о лицензии модели, перед релизом перепроверить). Сид для Cloudflare записан, но relay его модели flux не передаёт: повторить картинку один в один нельзя, хранить исходник.

**Слабые места:** Похоже на пропеллер или детскую вертушку, а не на мельницу; втулка крупная и закрывает круглое окно.
