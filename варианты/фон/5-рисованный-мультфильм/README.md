# Фон 5. Рисованный мультфильм, другое семейство моделей
**Подход:** не FLUX, а Leonardo **Lucid Origin** (Cloudflare Workers AI, через реле freegen) — рисованная 2D-сцена вместо объёмной. Исходник 1920×720, seed 5201, 18 шагов.

> Wide side-scrolling background for a children's cartoon game, hand-drawn 2D animated film style with clean dark outlines around every object, smooth cel shading with glossy highlights, vivid saturated colors. Straight eye-level side view of a sunny green countryside. On the left a big two-storey yellow cottage with a red tiled roof, wooden door and blue windows, standing next to a tall leafy oak tree. On the right two tall leafy trees that are taller than the cottage, a low cream picket fence and small flowering bushes. In the middle an open calm view of soft rolling green hills with tiny distant trees. Bright blue sky with a few puffy white clouds. The whole bottom quarter is an empty flat mown green lawn. No road, no people, no animals, no vehicles, no text.

**Доработка кодом:** модель сама нарисовала узкую дорогу — она вырезана, газон сведён; сверху добавлено небо для окна 4:3. Файл `фон.png`, 2304×820.

**Лицензия:** модель Leonardo.Ai, условия партнёрских моделей Cloudflare **не проверены** — проверить до релиза.

**Как подключить:** как вариант 1.

**Слабые места:** не зациклен, без параллакса. Стиль — рисованный 2D: с машинками сочетается, но нынешние объёмные спрайты (корова, стог) на нём будут чужими. Забор провисает в центре, кусты у газона чуть смазаны снизу.
