# Фон 3. Бесшовная полоса
**Подход:** полоса, которая повторяется по горизонтали бесконечно: `полоса-бесшовная.png`, 1578×800.

**Генерация:**
* `s_strip` — hf_space / black-forest-labs/FLUX.1-schnell, seed 3201

  > seamless side-scrolling game background strip, sunny meadow village, straight eye-level side view, light blue clear sky on top, soft green hills in the distance, evenly spaced lush round trees and two small cottages with red roofs all standing on one straight ground line, hedges, plain flat green lawn along the bottom, uniform lighting, polished 3D-style cartoon kids game background, soft volumetric shading, rich saturated colors, crisp clean edges, no text

**Доработка кодом:** вырезан участок, где модель нарисовала крошечный дом рядом с огромным деревом; цвета краёв сведены. Дорисовать стык нейросетью не вышло (модель Cloudflare снята 20.11.2026, очередь AI Horde не дождались), поэтому скачок холмов закрыт деревьями. Дом и деревья на стыке — из набора варианта 4.

**Лицензия:** FLUX.1-schnell — лицензия Apache 2.0, коммерческое использование разрешено (по памяти о лицензии модели, перед релизом перепроверить).

**Как подключить:** один `drawImage` в цикле `layer(rate, 1578*k, …)`.

**Слабые места:** самый пустой и спокойный из пяти; повтор виден каждые ≈ 1,15 экрана. Дом ≈ 1,1 высоты машинки, стоит вдали за изгородью. Деревья двух разных рисовок рядом.
