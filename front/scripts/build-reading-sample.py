# /// script
# requires-python = ">=3.10"
# dependencies = ["reportlab==4.4.9", "fonttools[woff]==4.69.1"]
# ///
"""Optional. Rebuild the original, selectable PDF sample with uv run scripts/build-reading-sample.py."""
from io import BytesIO
from pathlib import Path
from random import Random

from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas

FRONT = Path(__file__).resolve().parents[1]
TARGET = FRONT / "src/assets/documents/coast-notes.pdf"
PAGES = [
    (
        "海岸观察手册", "从车窗看海",
        "从车窗望出去，海面上有两艘小小的白帆。近处的电线杆刚刚掠过，远处那两点白还停在原地。",
        "找一个靠窗的位置。选中两个物体，一个在近处，一个在远处。等列车驶过一道弯，再看看它们的位置。",
        "Two sails stay in view long after the fence has slipped away.",
    ),
    (
        "第一站", "把光画下来",
        "晨光绕过山脊时，海上亮起一条窄窄的路。小船驶过，银白色的路碎了，没多久又合在一起。",
        "试着只画亮的地方。先落一笔长线，再用几笔短线记下碎光。把两幅画放在一起，哪幅更像你看到的海？",
        "A boat crosses the silver path and scatters it into pieces.",
    ),
    (
        "第二站", "听见一阵风",
        "列车在小站停下。车门一开，纸袋先响了一声，随后是檐下的风铃。远处的海浪这才清楚起来。",
        "闭上眼睛数十秒，依次记下听到的三种声音。再听一次，把它们从近到远排好，看看顺序有没有变化。",
        "First a rustle, then a chime, and finally the waves.",
    ),
    (
        "终点站", "带走一句黄昏",
        "返程时，灯塔亮了。车窗上叠着两幅画，一幅是暮色里的小岛，一幅是对面座位上合起的书。",
        "从今天记下的光、声音和颜色里各挑一样，写成一句话。下次读到这里，看看你会先想起哪个画面。",
        "The lighthouse and a closed book share the window.",
    ),
]
# Sky, water, far slope, headland, sun, paper and dark ink.
COLORS = [
    ("#f8d9a6", "#64acb0", "#91b5ac", "#356766", "#e37448", "#fffbf2", "#173e42"),
    ("#f6e8c5", "#428996", "#8ab8bb", "#28616d", "#ef9861", "#fffdf6", "#1c434c"),
    ("#cee7db", "#5d9f9b", "#8bb5a6", "#355d4b", "#ffd678", "#f9fcf2", "#21483e"),
    ("#38456e", "#305575", "#485580", "#142f49", "#ffdc99", "#faf6ef", "#252f48"),
]
W, H = 420, 560


def load_font(path=None):
    if not path:
        from fontTools.ttLib import TTFont as WebFont
        # Keep the source font's timestamp so identical rebuilds produce the same PDF bytes.
        original = WebFont(FRONT / "src/assets/fonts/noto-serif-sc-zh-500.woff2", recalcTimestamp=False)
        original.flavor = None
        path = BytesIO()
        original.save(path)
        path.seek(0)
    pdfmetrics.registerFont(TTFont("Station", path))
    chars = "".join("".join(p[:4]) for p in PAGES) + "闪闪小站"
    missing = set(ch for ch in chars if ord(ch) not in pdfmetrics.getFont("Station").face.charWidths)
    if missing:
        raise ValueError("Missing glyphs: " + "".join(missing))


def landscape(c, index, palette):
    sky, water, ridge, near, sun, paper, ink = palette
    rng = Random(73 + index)
    c.saveState()
    c.translate(0, 279)
    frame = c.beginPath()
    frame.rect(0, 0, W, 170)
    c.clipPath(frame, stroke=0)
    c.setLineCap(1)

    def rect(x, y, w, h, col):
        c.setFillColor(col)
        c.rect(x, y, w, h, stroke=0, fill=1)

    def circle(x, y, r, col):
        c.setFillColor(col)
        c.circle(x, y, r, stroke=0, fill=1)

    def polygon(coords, color):
        shape = c.beginPath()
        shape.moveTo(*coords[0])
        for pt in coords[1:]:
            shape.lineTo(*pt)
        shape.close()
        c.setFillColor(color)
        c.drawPath(shape, stroke=0, fill=1)

    def line(x, y, ex, ey, col, weight=1):
        c.setStrokeColor(col)
        c.setLineWidth(weight)
        c.line(x, y, ex, ey)

    rect(0, 61, W, 109, sky)
    sx, sy = [(124, 117), (267, 94), (305, 128), (165, 124)][index]
    if index == 3:
        for _ in range(60):
            circle(rng.randrange(420), rng.randrange(80, 170), rng.uniform(.22, .97), paper)
    circle(sx, sy, [22, 26, 19, 20][index], sun)
    if index == 3:
        circle(sx + 8, sy + 7, 18, sky)
    else:
        for cx, cy, r in [(5, 110, 12), (208, 146, 6), (347, 113, 10)]:
            for shift, scale in [(-1, .65), (0, 1.2), (1, .8), (1.8, .47)]:
                circle(cx + r * shift, cy, r * scale, paper)
            rect(cx - r * 2, cy - r * 2, r * 4.3, r * 2, sky)
            line(cx - r * 2.1, cy, cx + r * 3, cy, paper, 1.5)
    polygon([(0, 98), (46, 84), (73, 91), (176, 62), (243, 70), (302, 96),
             (336, 92), (420, 127), (420, 58), (0, 58)], ridge)
    rect(0, 0, W, 62, water)
    polygon([(239, 58), (290, 68), (314, 79), (323, 77), (362, 88), (420, 97), (420, 55)], near)
    polygon([(-1, 87), (26, 79), (52, 78), (82, 65), (114, 57), (-1, 54)], near)
    for _ in range(55):
        y = rng.uniform(3, 53)
        x = rng.uniform(1, 414)
        line(x, y, x + rng.uniform(2, 24), y, ridge if index < 3 else sky, rng.uniform(.35, 1.25))
    for _ in range(37):
        y = rng.uniform(0, 59)
        x = sx + rng.gauss(0, 7 + .38 * (59 - y))
        length = rng.uniform(2, 13)
        line(x - length, y, x + length, y, paper if index < 3 else sun, rng.uniform(.35, 1.5))
    if index in (0, 1):
        for x, y, k in [(160, 41, .69), (193, 31, .95)]:
            polygon([(x - 12*k, y), (x + 10*k, y), (x + 7*k, y - 4*k), (x - 10*k, y-4*k)], ink)
            polygon([(x, y+2*k), (x, y+26*k), (x-12*k, y+2*k)], paper)
            polygon([(x+2*k, y+2*k), (x+2*k, y+19*k), (x+9*k, y+2*k)], sky)
    if index == 0:
        for x in range(270, 422, 40):
            rect(x, -2, 7, 35, ink)
            line(x, 31, x+11, 21, ink, 4)
            line(x, 31, x-11, 21, ink, 4)
        rect(248, 28, 172, 6, ink)
        red = HexColor("#be5936")
        c.setFillColor(red)
        c.roundRect(286, 35, 149, 26, 7, stroke=0, fill=1)
        rect(289, 46, 138, 12, paper)
        for x in range(293, 419, 13):
            rect(x, 47, 10, 10, ink)
        for x in (316, 362, 407):
            rect(x, 35, 4, 26, red)
        circle(292, 40, 2, sun)
    if index == 2:
        for x in (28, 53, 78, 103):
            line(x, 0, x, 25, near, 2)
        line(0, 21, 132, 21, near, 4)
        for x, h, r in [(80, 111, 16), (124, 90, 12), (160, 126, 11)]:
            line(x, 173, x, h, ink)
            c.setFillColor(ink)
            c.wedge(x-r, h-r, x+r, h+r, 0, 180, stroke=0, fill=1)
            line(x, h, x - 5, h-22, ink, .8)
            polygon([(x-2,h-18),(x-8,h-17),(x-17,h-44),(x-10,h-47)], HexColor("#c95942"))
    if index == 3:
        polygon([(342, 80), (347, 119), (356, 119), (362, 80)], paper)
        rect(344, 94, 15, 9, HexColor("#d96b4b"))
        rect(343, 116, 17, 4, near)
        rect(346, 120, 11, 9, sun)
        polygon([(342, 129), (351, 136), (361, 129)], near)
        circle(351, 124, 2, paper)
        line(343, 124, 293, 122, sun, .55)
    if index < 3:
        for x, y in [(227, 106), (246, 119), (265, 110)]:
            c.setStrokeColor(ink)
            c.setLineWidth(1.1)
            c.bezier(x-6, y+2, x-2, y+3, x-2, y+1, x, y)
            c.bezier(x, y, x+1, y+2, x+4, y+3, x+6, y+3)
    c.restoreState()


def build(path=TARGET, font=None):
    load_font(font)
    path.parent.mkdir(parents=True, exist_ok=True)
    c = Canvas(str(path), pagesize=(W, H), invariant=True, pageCompression=1)
    c.setCreator("Shimmer Desk")
    c.setTitle("海岸观察手册")
    c.setAuthor("闪闪小站")
    for i, (label, title, one, two, caption) in enumerate(PAGES):
        palette = [HexColor(v) for v in COLORS[i]]
        *_, paper, ink = palette
        c.setFillColor(paper)
        c.rect(0, 0, W, H, stroke=0, fill=1)
        c.setFillColor(ink)
        c.setFont("Station", 12)
        c.drawString(30, 521, label)
        c.setFont("Helvetica-Bold", 9)
        c.drawRightString(390, 522, "C O A S T   /   0" + str(i + 1))
        c.setFont("Station", 33)
        c.drawString(28, 473, title)
        landscape(c, i, palette)
        c.setFont("Station", 14.5)
        y = 239
        for part in (one, two):
            while part:
                take = min(24, len(part))
                if part[take:take+1] in list("。，！？、"):
                    take -= 1
                c.drawString(30, y, part[:take])
                part = part[take:]
                y -= 23
            y -= 12
        assert y >= 57
        c.setLineWidth(.5)
        c.setStrokeColor(palette[2])
        c.line(30, 64, 390, 64)
        c.setFont("Times-Italic", 12)
        c.drawString(30, 37, caption)
        c.showPage()
    c.save()


if __name__ == "__main__":
    build()
