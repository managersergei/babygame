# Происхождение ассетов

В самой игре сторонних ассетов с лицензией (CC0, CC-BY) пока нет; в пробе стиля
`варианты/3d-проба/` — модели Kenney (раздел в конце файла). Если появятся ещё — записывать сюда:
файл · источник (ссылка) · автор · лицензия.

Готовые открытые наборы (Kenney, OpenGameArt, OpenMoji, Twemoji) для слов КОТ, СОБАКА, ЗАЙКА,
ГРИБ 03.11.2026 не брались (поиск по ним не делался): они плоские/векторные, а правило проекта — объёмный
мультяшный стиль `RICH` (ПРАВИЛА-КОНТЕНТА.md §5). Поэтому эти спрайты сгенерированы.

## Сгенерировано бесплатным роутером freegen (03.11.2026)

Провайдер AI Horde, модель AlbedoBase XL 3.1, стиль `babygame-3d`, промпт = описание + `RICH`.
Фон вырезан заливкой от краёв (фон у Horde не белый), `cwebp -q 88`.

| Файл | Слово | seed |
|---|---|---|
| world/animals/cat | КОТ | 258186055 |
| world/animals/dog | СОБАКА (отзеркалена: смотрит к дороге, влево) | 1914648677 |
| world/animals/bunny | ЗАЙКА | 2168177859 |
| world/nature/mushroom | ГРИБ | 4522846 |

Озвучка новых реплик — edge-tts (голос ru-RU-SvetlanaNeural), нормализация к −16 LUFS.

## 3D-модели Kenney — проба стиля, к игре не подключены (28.12.2026)

Автор Kenney (www.kenney.nl), лицензия CC0 1.0 (проверена в `License.txt` каждого архива, копия лежит
рядом с моделями). Архивы — с opengameart.org. Файлы не изменены: масштаб и цвет меняются в коде.
Каталог: `assets/3d/kenney/<набор>/`, текстура набора — `Textures/colormap.png`.

| Набор, версия | Источник | Файлы |
|---|---|---|
| Toy Car Kit 1.0 | opengameart.org/content/toy-car-kit | item-coin-gold |
| Car Kit 3.1 | opengameart.org/content/car-kit | truck (кузов героя), wheel-tractor-back (его колёса), firetruck, police, cone |
| Cube Pets 1.0 | opengameart.org/content/cube-pets | animal-cow, animal-cat, animal-dog, animal-bunny |
| City Kit Suburban 2.0 | opengameart.org/content/city-kit-suburban | building-type-a, building-type-d, Textures/variation-a.png |
| Fantasy Town Kit 2.0 | opengameart.org/content/fantasy-town-kit | windmill (лопасти), wall-block, wall-door, roof-high-point, fence |
| Nature Kit 2.1 | opengameart.org/content/nature-kit | tree_oak, tree_fat, tree_pineRoundC, flower_redA, flower_yellowA, grass_large, stone_largeA (без текстур) |

## 3D-звери Quaternius — та же проба, к игре не подключены (28.12.2026)

Автор Quaternius (quaternius.com), лицензия CC0 1.0 — указана на странице каждой модели Poly Pizza
(проверено 28.12.2026). Файлы в `assets/3d/quaternius/` не изменены; размер головы и глаза добавляет код.

| Файл | Страница |
|---|---|
| cow.glb | poly.pizza/m/5XSc2Fka3F |
| horse.glb | poly.pizza/m/F8HAAcLeBL |
| sheep.glb | poly.pizza/m/C39AUXUUes |
| dog.glb (Shiba Inu) | poly.pizza/m/y4wdQpg767 |
| cat.glb | poly.pizza/m/qKICY6xla2 |
