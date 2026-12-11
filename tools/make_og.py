import math
from qcw_og import EN, K, SOFT, render

OUT = "docs/og.png"
NAME = ["公差積み上げ計算"]
SUBTITLE = ["寸法チェーンをブロックで組み、", "すき間のばらつきを評価"]
CHIPS = [["ワーストケース", "RSS", "モンテカルロ"], ["幾何公差", "2次元ベクトルループ"]]
FIG_W = 360
if EN:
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


render(OUT, NAME, SUBTITLE, CHIPS, figure)
