import functools, http.server, re, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

# ---- ここから QC Workbench の撮影で共通（qc-workbench-new-tool の references/images.md） ----
ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / 'docs'
OUT = ROOT / 'docs' / 'screenshots'
FONT_DIR = Path(sys.argv[1] if len(sys.argv) > 1 else 'fonts')


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(SITE)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return f'http://127.0.0.1:{srv.server_port}/index.html'


URL = serve()


def font_css():
    css = ''
    for pkg, files in [('biz-udpgothic', ['400.css', '700.css']), ('ibm-plex-mono', ['500.css'])]:
        base = next(FONT_DIR.glob(f'fontsource-{pkg}-*/package'))
        for f in files:
            css += re.sub(r'url\(\./files/([^)]+)\)', lambda m: f'url(https://fonts.local/{pkg}/{m.group(1)})', (base / f).read_text(encoding='utf-8'))
    return css


def route_fonts(page):
    css = font_css()
    page.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=css))
    def serve_font(r):
        pkg, name = r.request.url.split('https://fonts.local/')[1].split('/', 1)
        path = next(FONT_DIR.glob(f'fontsource-{pkg}-*/package/files')) / name
        r.fulfill(status=200, content_type='font/woff2' if name.endswith('woff2') else 'font/woff', body=path.read_bytes())
    page.route('https://fonts.local/**', serve_font)
# ---- ここまで共通 ----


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
    c = b.new_context(service_workers="block", viewport={"width": 1440, "height": 900},
                      device_scale_factor=1.5, color_scheme="dark")
    p = c.new_page()
    route_fonts(p)
    p.goto(URL.replace('index.html', page))
    p.wait_for_load_state("networkidle")
    ok = p.evaluate("""async (s) => { await document.fonts.ready;
        await document.fonts.load("15px 'BIZ UDPGothic'", s);
        await document.fonts.load("500 15px 'IBM Plex Mono'", "0.05");
        return [document.fonts.check("15px 'BIZ UDPGothic'", s),
                document.fonts.check("500 15px 'IBM Plex Mono'", "0.05")]; }""", check)
    assert all(ok), f"フォント未読込: {ok}"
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
    c.close()


with sync_playwright() as pw:
    b = pw.chromium.launch()
    OUT.mkdir(parents=True, exist_ok=True)
    shoot(b)
    shoot(b, 'en/index.html', 'en-', 'Contributors', ('Before', 'After (less float)'))
    b.close()
print("docs/screenshots/*.png を書き出した")
