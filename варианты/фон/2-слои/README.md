# Фон 2. Слои для параллакса
**Подход:** каждый план сгенерирован отдельно и вырезан: `1-небо` → `2-дальние-холмы` → `4-газон` → `3-деревья-и-дома` → `5-трава-у-дороги`.

**Генерация:**
* `l_sky` — cf_worker / @cf/black-forest-labs/flux-1-schnell, seed 1

  > clear bright blue sky gradient with several soft puffy white 3D clouds, lighter near the bottom, only sky, no ground, polished 3D-style cartoon kids game background, soft volumetric shading, rich saturated colors, crisp clean edges, no text
* `l_far` — cf_worker / @cf/black-forest-labs/flux-1-schnell, seed 1

  > a wide band of distant soft blue-green hazy rolling hills with tiny forests, pastel, spanning the full width, pure plain white empty background above the hills, no sky, no clouds, polished 3D-style cartoon kids game background, soft volumetric shading, rich saturated colors, crisp clean edges, no text
* `l_mid` — hf_space / black-forest-labs/FLUX.1-schnell, seed 2201

  > a long row standing on one straight horizontal line: lush round green trees of different heights in groups, a cozy yellow cottage with red tiled roof, a red wooden barn, green hedges between them, straight eye-level side view, isolated on pure plain white background, white empty sky, no clouds, no hills, polished 3D-style cartoon kids game background, soft volumetric shading, rich saturated colors, crisp clean edges, no text
* `l_near` — cf_worker / @cf/black-forest-labs/flux-1-schnell, seed 1

  > a long horizontal strip of lush green grass tufts with small daisies, flat straight bottom, side view, spanning the full width, isolated on pure plain white background, polished 3D-style cartoon kids game background, soft volumetric shading, rich saturated colors, crisp clean edges, no text

Газон взят из исходника варианта 3 (отдельно не генерировался).

**Лицензия:** FLUX.1-schnell — лицензия Apache 2.0, коммерческое использование разрешено (по памяти о лицензии модели, перед релизом перепроверить). Сид для Cloudflare записан, но relay его модели flux не передаёт: повторить картинку один в один нельзя, хранить исходник.

**Как подключить:** пять `drawImage` с разной скоростью (например 0; 0,1; 0,35; 0,6; 1,0), линия земли слоя 3 — на 96 px выше асфальта при S = 1,375.

**Слабые места:** слои шириной 2400–2688 px пока не бесшовные (для езды концы надо сводить). Облака — зеркальная пара, это заметно. Дом ≈ 1,4 высоты машинки, он стоит дальше, за газоном. Дальние холмы мятные, холоднее остального. Слой деревьев увеличен в 1,42 раза, на больших экранах чуть мягче.
