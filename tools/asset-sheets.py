# -*- coding: utf-8 -*-
"""Контактные листы для верификаторов: рядом, с подписями, на тёмном и светлом фоне.

    python3 tools/asset-sheets.py --out ПАПКА            по листу на каждую папку ассетов + sizes.tsv
    python3 tools/asset-sheets.py --only animals,nature --out ПАПКА
    python3 tools/asset-sheets.py --shots ПАПКА_СНИМКОВ --out ПАПКА [--match garage]
                                                         снимки из tools/shots.mjs сеткой 3×3
    python3 tools/asset-sheets.py --pairs ДО ПОСЛЕ --out ПАПКА
                                                         пары «до | после» одноимённых снимков + доля изменившихся пикселей

Игра грузит webp, поэтому смотрим именно их. Каждый спрайт показан дважды: слева тёмный фон
(виден белый ореол), справа светлый (виден тёмный кант и дыры). Подпись — имя, размер, вес;
«полупрозр.» — доля пикселей с неполной прозрачностью среди видимых, «край» — сколько видимых
пикселей касается рамки файла (много = спрайт обрезан); «дыры» — доля непрозрачности < 250 внутри
силуэта, дальше 6 px от контура (у коровы так просвечивала голова; у забора и мельницы просветы законны).
"""
import argparse, os, sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DARK, LIGHT, CELL, PER = (28, 34, 52), (238, 246, 250), 230, 12      # PER — спрайтов на листе


def font(size):
    for p in ("/System/Library/Fonts/Supplemental/Arial Unicode.ttf", "/Library/Fonts/Arial.ttf",
              "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"):
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def measure(im):
    a = im.getchannel("A")
    h = a.histogram()
    vis = sum(h[9:]) or 1
    w, hh = im.size
    edge = sum(sum(a.crop(b).histogram()[128:]) for b in ((0, 0, w, 1), (0, hh - 1, w, hh), (0, 0, 1, hh), (w - 1, 0, w, hh)))
    # всё, до чего прозрачность не дотекает снаружи, — внутренность силуэта
    pad = Image.new("L", (w + 2, hh + 2), 0)
    pad.paste(a.point(lambda v: 255 if v > 8 else 0), (1, 1))
    ImageDraw.floodfill(pad, (0, 0), 128)
    inner = pad.point(lambda v: 0 if v == 128 else 255).filter(ImageFilter.MinFilter(13)).crop((1, 1, w + 1, hh + 1))
    holes = ImageChops.multiply(inner, a.point(lambda v: 255 if v < 250 else 0)).histogram()[255]
    return 100.0 * sum(h[9:246]) / vis, edge, 100.0 * holes / vis


def sheet(files, out, title, rows):
    cols, fnt = 3, font(14)
    cw, ch = CELL * 2 + 12, CELL + 46
    im = Image.new("RGB", (cols * cw, 30 + ch * ((len(files) + cols - 1) // cols)), (120, 128, 140))
    d = ImageDraw.Draw(im)
    d.text((8, 5), title, fill="white", font=font(17))
    for i, f in enumerate(files):
        x, y = (i % cols) * cw + 6, 30 + (i // cols) * ch
        sp = Image.open(f).convert("RGBA")
        soft, edge, holes = measure(sp)
        kb = os.path.getsize(f) / 1024.0
        th = sp.copy()
        th.thumbnail((CELL - 14, CELL - 14), Image.LANCZOS)
        for k, bg in enumerate((DARK, LIGHT)):
            cell = Image.new("RGBA", (CELL, CELL), bg + (255,))
            cell.alpha_composite(th, ((CELL - th.width) // 2, (CELL - th.height) // 2))
            im.paste(cell.convert("RGB"), (x + k * CELL, y))
        name = os.path.splitext(os.path.basename(f))[0]
        d.text((x, y + CELL + 3), name, fill="white", font=font(16))
        d.text((x, y + CELL + 23), "%d×%d  %.0f КБ  полупрозр. %.0f%%  край %d  дыры %.1f%%" % (sp.width, sp.height, kb, soft, edge, holes), fill=(170, 0, 0) if holes > 0.5 else (20, 24, 34), font=fnt)
        rows.append((os.path.relpath(f, BASE), sp.width, sp.height, "%.0f" % kb, "%.1f" % soft, edge, "%.2f" % holes))
    im.save(out)
    print("  %s — %d шт." % (out, len(files)))


def assets(a):
    n, rows = 0, []
    want = a.only.split(",") if a.only else None
    for root, dirs, fs in os.walk(os.path.join(BASE, "assets")):
        dirs.sort()
        files = [os.path.join(root, f) for f in sorted(fs) if f.endswith(".webp")]
        rel = os.path.relpath(root, os.path.join(BASE, "assets"))
        if not files or (want and not any(w in rel for w in want)):
            continue
        for p in range(0, len(files), PER):
            part = "%d из %d" % (p // PER + 1, (len(files) + PER - 1) // PER)
            sheet(files[p:p + PER], os.path.join(a.out, "%s-%d.png" % (rel.replace(os.sep, "_"), p // PER + 1)),
                  "assets/%s   лист %s" % (rel, part), rows)
            n += 1
    with open(os.path.join(a.out, "sizes.tsv"), "w", encoding="utf-8") as f:
        f.write("файл\tширина\tвысота\tКБ\tполупрозрачных_%\tкасается_края\tдыры_%\n")
        f.writelines("\t".join(map(str, r)) + "\n" for r in rows)
    print("SHEETS: %d листов, %d спрайтов → %s" % (n, len(rows), a.out))
    return n


def grid(items, cols, out, tw):
    """items: [(подпись, картинка)]"""
    fnt, cells = font(15), []
    for cap, im in items:
        im = im.convert("RGB")
        cells.append((cap, im.resize((tw, max(1, im.height * tw // im.width)), Image.LANCZOS)))
    ch = max(c.height for _, c in cells) + 24
    s = Image.new("RGB", (cols * (tw + 6), ch * ((len(cells) + cols - 1) // cols)), (30, 34, 44))
    d = ImageDraw.Draw(s)
    for i, (cap, c) in enumerate(cells):
        x, y = (i % cols) * (tw + 6), (i // cols) * ch
        d.text((x + 4, y + 3), cap, fill="white", font=fnt)
        s.paste(c, (x, y + 22))
    s.save(out)
    print("  " + out)


def pngs(d, match):
    return [f for f in sorted(os.listdir(d)) if f.endswith(".png") and match in f]


def shots(a):
    fs = pngs(a.shots, a.match)
    for p in range(0, len(fs), 9):
        grid([(f[:-4], Image.open(os.path.join(a.shots, f))) for f in fs[p:p + 9]], 3,
             os.path.join(a.out, "shots-%02d.png" % (p // 9 + 1)), 520)
    print("SHEETS: %d снимков" % len(fs))
    return len(fs)


def pairs(a):
    before, after = a.pairs
    both = [f for f in pngs(before, a.match) if os.path.exists(os.path.join(after, f))]
    for f in both:
        x, y = (Image.open(os.path.join(d, f)).convert("RGB") for d in (before, after))
        if x.size != y.size:
            y = y.resize(x.size)
        h = ImageChops.difference(x, y).convert("L").histogram()
        ch = 100.0 * sum(h[24:]) / (x.width * x.height)
        grid([("ДО  " + f[:-4], x), ("ПОСЛЕ  изменилось %.1f%%" % ch, y)], 2, os.path.join(a.out, "pair-" + f), 760)
    print("SHEETS: %d пар; без пары: %d" % (len(both), len(set(pngs(before, a.match)) ^ set(pngs(after, a.match)))))
    return len(both)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="/tmp/sheets")
    ap.add_argument("--only")
    ap.add_argument("--match", default="")
    ap.add_argument("--shots")
    ap.add_argument("--pairs", nargs=2, metavar=("ДО", "ПОСЛЕ"))
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    done = shots(a) if a.shots else pairs(a) if a.pairs else assets(a)
    sys.exit(0 if done else 1)
