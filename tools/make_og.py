import math, pathlib, sys
from PIL import Image, ImageDraw, ImageFont

# ---- ツールごとに変えるところ ----
OUT = "docs/og.png"
NAME = ["公差積み上げ計算"]
SUBTITLE = ["寸法チェーンをブロックで組み、", "すき間のばらつきを評価"]
CHIPS = [["ワーストケース", "RSS", "モンテカルロ"], ["幾何公差", "2次元ベクトルループ"]]
FIG_W = 360
EN = "--en" in sys.argv
if EN:
    sys.argv.remove("--en")
    OUT = "docs/og-en.png"
    NAME = ["Tolerance", "Stack-up", "Calculator"]
    SUBTITLE = ["Build dimension chains with blocks", "and evaluate gap variation"]
    CHIPS = [["Worst case", "RSS", "Monte Carlo"], ["GD&T", "2D vector loop"]]


def figure(d, font):
    lf = font("Regular", 20)
    base, amp, m, s = 250, 190, FIG_W / 2, FIG_W * 0.12
    d.text((m * K, 0), "Gap distribution" if EN else "すき間の分布", font=lf, fill=SOFT, anchor="mt")
    curve = [(x * K, (base - amp * math.exp(-((x - m) / s) ** 2 / 2)) * K) for x in range(16, FIG_W - 15, 2)]
    d.polygon(curve + [((FIG_W - 16) * K, base * K), (16 * K, base * K)], fill=(255, 255, 255, 40))
    d.line(curve, fill=(225, 235, 246), width=4 * K, joint="curve")
    d.line([(0, base * K), (FIG_W * K, base * K)], fill=(255, 255, 255, 110), width=2 * K)
    for x in (34, FIG_W - 24):
        for y in range(32, base, 12):
            d.line([(x * K, y * K), (x * K, min(y + 6, base) * K)], fill=(255, 255, 255, 150), width=2 * K)
    bf = font("Regular", 21)
    y0, h = base + 36, 54
    x = 0
    for lab, w in (("−A", 98), ("−B", 74), ("−C", 92)):
        d.rounded_rectangle([x * K, y0 * K, (x + w) * K, (y0 + h) * K], radius=6 * K, fill=(255, 255, 255, 30), outline=(255, 255, 255, 150), width=2 * K)
        d.text(((x + w / 2) * K, (y0 + h / 2) * K), lab, font=bf, fill=(255, 255, 255), anchor="mm")
        x += w + 6
    for i in range(int(x), FIG_W, 12):
        for yy in (y0, y0 + h):
            d.line([(i * K, yy * K), (min(i + 6, FIG_W) * K, yy * K)], fill=(255, 255, 255, 150), width=2 * K)
    for yy in range(y0, y0 + h, 12):
        d.line([(FIG_W * K, yy * K), (FIG_W * K, min(yy + 6, y0 + h) * K)], fill=(255, 255, 255, 150), width=2 * K)
    y1 = y0 + h + 16
    d.rounded_rectangle([0, y1 * K, FIG_W * K, (y1 + h) * K], radius=6 * K, fill=(255, 255, 255, 50), outline=(255, 255, 255, 150), width=2 * K)
    d.text(((FIG_W / 2) * K, (y1 + h / 2) * K), "+D", font=bf, fill=(255, 255, 255), anchor="mm")


# ---- ここから下は QC Workbench の og 画像で共通（qc-workbench-new-tool の references/images.md） ----
REPO = pathlib.Path(__file__).resolve().parent.parent
FONT_DIRS = [pathlib.Path(sys.argv[1])] if len(sys.argv) > 1 else [pathlib.Path("C:/Windows/Fonts"), pathlib.Path.home() / ".fonts"]
FONT_FILES = {"Regular": ["BIZUDPGothic-Regular.ttf", "BIZ-UDGothicR.ttc"], "Bold": ["BIZUDPGothic-Bold.ttf", "BIZ-UDGothicB.ttc"]}
TOP, BOTTOM = (29, 92, 150), (26, 83, 136)
SOFT = (222, 232, 244)
K = 2
MARGIN, GAP = 72, 48


def font(weight, size):
    for d in FONT_DIRS:
        for name in FONT_FILES[weight]:
            path = d / name
            if not path.exists():
                continue
            for index in range(4):
                try:
                    f = ImageFont.truetype(str(path), size * K, index=index)
                except OSError:
                    break
                if f.getname()[0] == "BIZ UDPGothic":
                    return f
    sys.exit(f"BIZ UDPGothic（{weight}）が見つからない。フォントのフォルダを引数で指定する")


def main():
    W, H = 1200 * K, 630 * K
    im = Image.new("RGB", (W, H))
    g = ImageDraw.Draw(im)
    for y in range(H):
        t = y / H
        g.line([(0, y), (W, y)], fill=tuple(round(TOP[i] + (BOTTOM[i] - TOP[i]) * t) for i in range(3)))

    left = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(left)
    d.text((0, 0), "QC Workbench", font=font("Regular", 28), fill=SOFT)
    y = 44
    for line in NAME:
        d.text((-2 * K, y * K), line, font=font("Bold", 66), fill=(255, 255, 255))
        y += 80
    y += 16
    for line in SUBTITLE:
        d.text((0, y * K), line, font=font("Regular", 27), fill=SOFT)
        y += 42
    y += 26
    pf = font("Regular", 22)
    for row in CHIPS:
        x = 0
        for name in row:
            w = d.textlength(name, font=pf) + 40 * K
            d.rounded_rectangle([x, y * K, x + w, (y + 46) * K], radius=23 * K, fill=(255, 255, 255, 28), outline=(255, 255, 255, 110), width=2 * K)
            d.text((x + 20 * K, (y + 9) * K), name, font=pf, fill=(255, 255, 255))
            x += w + 12 * K
        y += 56

    right = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    figure(ImageDraw.Draw(right), font)

    lb, rb = left.getbbox(), right.getbbox()
    M = MARGIN * K
    lx, ly = M - lb[0], (H - (lb[3] - lb[1])) // 2 - lb[1]
    rx, ry = W - M - rb[2], (H - (rb[3] - rb[1])) // 2 - rb[1]
    assert lb[2] + lx + GAP * K <= rb[0] + rx, "左の文字と右の図が近すぎる"
    assert ly + lb[1] >= M // 2, "上下の余白が狭すぎる"
    im.paste(left, (lx, ly), left)
    im.paste(right, (rx, ry), right)
    im.resize((1200, 630), Image.LANCZOS).save(REPO / OUT, optimize=True)
    print(f"{OUT} を書き出した")


if __name__ == "__main__":
    main()
