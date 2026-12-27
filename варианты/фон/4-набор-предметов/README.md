# Фон 4. Набор предметов, сцену собирает код
**Подход:** каждый предмет сгенерирован отдельно в стиле машинок, код расставляет их по точным пропорциям: дом 2,2 высоты машинки, деревья 2,5–2,75, кусты 0,5–0,62, забор 0,5. Небо — градиент из игры.

**Файлы:** `дерево`, `дом`, `куст`, `холмы`, `забор` (9 шагов) и `забор-звено` (шаг 88 px, повторяется без щелей).

**Генерация:**
* `k_tree` — cf_worker / @cf/black-forest-labs/flux-1-schnell, seed 1

  > one big leafy oak tree with a lush round crown made of soft green leaf clumps and a sturdy brown trunk, tall, polished 3D-style cartoon game asset, soft volumetric shading, glossy highlights, rich saturated colors, rounded friendly shapes, crisp clean edges, straight eye-level side view, centered, whole object visible with wide margin, isolated on pure plain white background, no ground, no shadow, no text
* `k_house` — cf_worker / @cf/black-forest-labs/flux-1-schnell, seed 1

  > one cozy two-storey yellow cottage with red tiled roof, chimney, wooden door and blue windows, front three-quarter view, polished 3D-style cartoon game asset, soft volumetric shading, glossy highlights, rich saturated colors, rounded friendly shapes, crisp clean edges, straight eye-level side view, centered, whole object visible with wide margin, isolated on pure plain white background, no ground, no shadow, no text
* `k_fence` — cf_worker / @cf/black-forest-labs/flux-1-schnell, seed 1

  > one long straight cream-painted wooden picket fence section with nine identical pickets and two horizontal rails, light warm wood color with visible soft brown shading, exact front view, polished 3D-style cartoon game asset, soft volumetric shading, glossy highlights, rich saturated colors, rounded friendly shapes, crisp clean edges, straight eye-level side view, centered, whole object visible with wide margin, isolated on pure plain white background, no ground, no shadow, no text
* `k_bush` — cf_worker / @cf/black-forest-labs/flux-1-schnell, seed 3

  > one low wide green hydrangea shrub with a rounded dome shape, wider than tall, dense small leaves, a few pink flowers,  polished 3D-style cartoon game asset, soft volumetric shading, rich saturated colors, crisp clean edges, side view, centered, isolated on pure plain white background, no shadow, no text
* `k_hills2` — cf_worker / @cf/black-forest-labs/flux-1-schnell, seed 4

  > bare smooth empty grassy hills, wide low rolling silhouette spanning full width, only plain soft green grass, polished 3D-style cartoon game background layer, soft volumetric shading, isolated on pure plain white background above, no text

**Лицензия:** FLUX.1-schnell — лицензия Apache 2.0, коммерческое использование разрешено (по памяти о лицензии модели, перед релизом перепроверить). Сид для Cloudflare записан, но relay его модели flux не передаёт: повторить картинку один в один нельзя, хранить исходник.

**Как подключить:** ближе всего к нынешнему коду — заменить спрайты `tree/house/bush/fence`, поправить `PROP_H` и убрать деревья из `treeBand()`.

**Слабые места:** все деревья — одно и то же дерево (меняются размер и зеркало). Куст детальнее остального и очень розовый. Дом пухлый, «игрушечный». Забор кремовый и плоский рядом с домом.
