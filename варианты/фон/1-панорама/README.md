# Фон 1. Одна широкая панорама
**Подход:** одна сцена целиком, без слоёв. Файл `фон-2400x800.png`; `макет.jpg` (2000×1100), `макет-4x3.jpg` (1211×908).

**Генерация** (Hugging Face Space, бесплатно), исходник 1920×640, увеличен до 2400×800:
* `pano` — hf_space / black-forest-labs/FLUX.1-schnell, seed 1201

  > wide panoramic background for a polished 3D-style cartoon kids game, sunny green countryside, soft volumetric shading, rich saturated colors, bright blue sky with a few puffy clouds, soft rolling green hills far away, one cozy yellow cottage with red tiled roof at left, round leafy trees in natural clusters of different sizes, low bushes, white picket fence near the house, flat empty mown lawn across the whole bottom, eye-level straight side view, no road, no characters, no animals, no text

**Доработка кодом:** закрашена тёмная полоса поперёк газона, которую нарисовала модель.

**Лицензия:** FLUX.1-schnell — лицензия Apache 2.0, коммерческое использование разрешено (по памяти о лицензии модели, перед релизом перепроверить).

**Как подключить:** рисовать вместо неба, холмов и `drawProps` в гараже; низ картинки = верх асфальта (`roadTop()`), масштаб `S/1.375`.

**Слабые места:** ехать вдоль неё нельзя (не зациклена, параллакса нет) — годится для гаража и меню. Дом ≈ 1,8 высоты машинки (просили 2,2). Дерево справа обрезано краем макета. Забор короткий, у левого края.
