from playwright.sync_api import sync_playwright
from qcw_shot import OUT, ROOT, open_page, serve

URL = serve(ROOT / 'docs')


def settle(p):
    p.wait_for_function("!document.querySelector('.pending')", timeout=60000)
    p.wait_for_timeout(400)
    p.evaluate("document.fonts.ready")


def shot(p, selector, name):
    el = p.locator(selector).first
    el.scroll_into_view_if_needed()
    settle(p)
    el.screenshot(path=str(OUT / name))


def shoot(b, page='index.html', prefix='', check='寄与項目', cases=('対策前', '対策後（遊びを詰める）')):
    p = open_page(b, URL + page, check, "0.05", viewport={"width": 1440, "height": 900},
                  device_scale_factor=1.5, color_scheme="dark")
    settle(p)
    p.screenshot(path=str(OUT / f"{prefix}overview.png"))
    p.add_style_tag(content="header.top{position:static!important}")

    shot(p, "#sec-bfig", f"{prefix}block.png")
    shot(p, "#sec-dfig0", f"{prefix}dist.png")
    shot(p, "#sec-contrib", f"{prefix}contrib.png")
    shot(p, "#sec-alloc", f"{prefix}alloc.png")

    p.fill("#caseName", cases[0])
    p.click("#caseSave")
    for k, v in (("hup", "0.02"), ("flo", "-0.02")):
        inp = p.locator("#items .it").nth(5).locator(f"input[data-k='{k}']")
        inp.fill(v)
        inp.dispatch_event("input")
        inp.dispatch_event("change")
    settle(p)
    p.fill("#caseName", cases[1])
    p.click("#caseSave")
    shot(p, "#sec-cases", f"{prefix}cases.png")

    p.click("#tab2d")
    shot(p, "#sec-vfig", f"{prefix}vecfig.png")

    p.click("#tabh")
    shot(p, "#sec-hres", f"{prefix}holes.png")
    shot(p, "#sec-h3d", f"{prefix}holes3d.png")
    shot(p, "#sec-htop", f"{prefix}holestop.png")
    p.context.close()


with sync_playwright() as pw:
    b = pw.chromium.launch()
    OUT.mkdir(parents=True, exist_ok=True)
    shoot(b)
    shoot(b, 'en/index.html', 'en-', 'Contributors', ('Before', 'After (less float)'))
    b.close()
print("docs/screenshots/*.png を書き出した")
