# /// script
# requires-python = ">=3.10"
# dependencies = ["fonttools[woff]==4.69.1", "brotli==1.2.1"]
# ///
"""Rebuild with uv run scripts/build-station-headings.py [--check] from front/."""
import argparse
from io import BytesIO
from pathlib import Path
import re

from fontTools import subset
from fontTools.ttLib import TTFont


SRC = Path(__file__).resolve().parents[1] / "src"
FONTS = SRC / "assets/fonts"
SOURCE = FONTS / "noto-serif-sc-zh-500.woff2"
OUTPUT = FONTS / "station-tools.woff2"
VIEWS = ("MindMap", "Recall", "Rehearsal", "PostGame", "Puzzle", "Observatory", "Chess", "Island", "Passport")


def labels(path, pattern):
    values = re.findall(pattern, (SRC / "views" / path).read_text(encoding="utf-8"))
    if not values:
        raise ValueError(f"No heading text found in {path}")
    return "".join(values)


def headings():
    # Only fixed labels use this subset. User text keeps the full font fallback.
    text = "拿这张导图练一练 用自己的讲稿 沿海五站 0123456789 今日加急"
    for view in VIEWS:
        pattern = r'<StudyBanner\b[^>]*?\btitle="([^"]+)"' if view in ("Recall", "Rehearsal") else r'<h1\b[^>]*>([^<]+)</h1>'
        text += labels(view + "/index.vue", pattern)
    # A saved puzzle, the next delivery or the default star can vary on entry.
    text += labels("PostGame/route.js", r"stop\('([^']+)'")
    text += labels("Puzzle/progress.js", r"title:\s*'([^']+)'")
    text += "「」我的照片我的海岛拼好啦！刷新了最快纪录！"
    text += labels("Observatory/patterns.js", r"(?:\d+|title):\s*'([^']+)'")
    text += " HIP东南西北太阳系亮星月亮水星金星火星木星土星"
    return "".join(sorted(set(text)))


def build(text):
    font = TTFont(SOURCE, recalcTimestamp=False)
    options = subset.Options()
    options.ignore_missing_unicodes = False
    options.name_IDs = ["*"]
    options.name_languages = ["*"]
    sub = subset.Subsetter(options)
    sub.populate(text=text)
    sub.subset(font)

    # Give the derivative its own family and retain the original credits
    # and OFL metadata. The site distributes NotoSerifSC-LICENSE.txt.
    family = "Shimmer Station Tools"
    names = {1: family, 3: "ShimmerStationTools-Medium-1", 4: family + " Medium",
             6: "ShimmerStationTools-Medium", 16: family, 17: "Medium"}
    for record in font["name"].names:
        if record.nameID in names:
            record.string = names[record.nameID].encode(record.getEncoding())
    output = BytesIO()
    font.save(output)
    return output.getvalue()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Check the committed subset without rewriting it")
    args = parser.parse_args()
    text = headings()
    data = build(text)
    if args.check:
        if data != OUTPUT.read_bytes():
            raise SystemExit(f"Rebuild {OUTPUT.name} with {Path(__file__).name}")
    else:
        OUTPUT.write_bytes(data)
    print(f"{OUTPUT.name} covers {len(text)} characters in {len(data):,} bytes")


if __name__ == "__main__":
    main()
