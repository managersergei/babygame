# Мельница 2. Деревянная
| файл | размер | что это |
|---|---|---|
| `body.png` | 534×830 | корпус без лопастей |
| `blades.png` | 786×786 | лопасти, центр вращения — ровно центр картинки (393, 393) |
| `preview.png` | — | собранный вид |

**Ось в `body.png`:** (146, 152) px, в долях — (0.2734, 0.1831). Масштаб у корпуса и лопастей общий.

**Проверено:** рамка лопастей при повороте на 0° и 90° совпадает; просмотрено на тёмном и голубом фоне.

**Как подключить:** нарисовать корпус, перенести начало координат в ось, `rotate(t)`, нарисовать лопасти от (−393, −393).

**Генерация:** корпус и лопасти отдельно; из картинки лопастей взята одна, код повторил её четыре раза через 90°.
* `m2_body` — cf_worker / @cf/black-forest-labs/flux-1-schnell, seed 1

  > one tall tapering octagonal wooden plank tower house, warm honey brown boards, teal blue shingled pointed cap roof, small balcony around the middle, green door, square windows, polished 3D-style cartoon game asset, soft volumetric shading, glossy highlights, rich saturated colors, rounded friendly shapes, crisp clean edges, straight eye-level side view, centered, whole object visible with wide margin, isolated on pure plain white background, no ground, no shadow, no text
* `m2_bl` — cf_worker / @cf/black-forest-labs/flux-1-schnell, seed 1

  > a windmill rotor only, four long brown wooden ladder lattice blades forming a plus sign cross, round golden hub in the exact middle, flat exact front view, symmetrical, polished 3D-style cartoon game asset, soft volumetric shading, glossy highlights, rich saturated colors, rounded friendly shapes, crisp clean edges, straight eye-level side view, centered, whole object visible with wide margin, isolated on pure plain white background, no ground, no shadow, no text

**Лицензия:** FLUX.1-schnell — лицензия Apache 2.0, коммерческое использование разрешено (по памяти о лицензии модели, перед релизом перепроверить). Сид для Cloudflare записан, но relay его модели flux не передаёт: повторить картинку один в один нельзя, хранить исходник.

**Слабые места:** Корпус скорее высокий дом, чем башня; лопасти строго анфас, а фасад повёрнут на три четверти; коричневые лопасти сливаются с деревом.
