"""英語版の検査：訳の漏れ・生成したファイルの食い違い・英語版に残る日本語・JS の文の訳・使っていない訳・差し込みの一致・t() の動き。

python tests/i18n.py
"""
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))
import build as B  # noqa: E402
from i18n_scan import scan  # noqa: E402

DICT = json.loads((ROOT / 'src' / 'i18n-en.json').read_text(encoding='utf-8'))
built = B.build()
lits = scan()
fails = []
passed = 0


def test(name, fn):
    global passed
    try:
        fn()
        passed += 1
    except AssertionError as e:
        fails.append(name)
        print(f'✕ {name}\n  {e}')


def on_disk(rel):
    p = ROOT / rel
    return p.read_text(encoding='utf-8').replace('\r\n', '\n') if p.exists() else None


def visible(html):
    return re.sub(r'<!--[\s\S]*?-->|<style[\s\S]*?</style>|<script(?! type="application/ld\+json")[\s\S]*?</script>', '', html)


def eq(a, b, msg=''):
    assert a == b, f'{msg}{json.dumps(a, ensure_ascii=False)[:600]}'


test('英語版：画面（template.html）の文に全部訳がある', lambda: eq(built['missing'], []))
test('日本語版：docs/index.html が作り直されている', lambda: eq(on_disk('docs/index.html') == built['ja'], True, 'python tools/build.py を実行する：'))
test('英語版：docs/en/index.html が作り直されている', lambda: eq(on_disk('docs/en/index.html') == built['en'], True, 'python tools/build.py を実行する：'))
test('英語版：docs/en/index.html に日本語が残っていない（言語のリンクを除く）',
     lambda: eq([l for l in visible(built['en']).replace('>日本語</a>', '></a>').split('\n') if B.JA.search(l)], []))
test('英語版：JS のテンプレート文字列に日本語を直接書かない', lambda: eq([t['text'] for t in lits['templates']], []))
test('英語版：JS の日本語の文に全部訳がある',
     lambda: eq(list(dict.fromkeys(s['text'] for s in lits['strings'] if B.JA.search(s['text']) and s['text'] not in DICT)), []))


def unused():
    used = built['used'] | {s['text'] for s in lits['strings']}
    eq([k for k in DICT if k not in used], [])


test('英語版：使っていない訳が無い', unused)


def clean():
    ph = lambda s: sorted(re.findall(r'\{\d+\}', s))
    for k, v in DICT.items():
        assert not B.JA.search(v), f'日本語が残る：{v}'
        assert ph(k) == ph(v), f'差し込みが違う：{k}'


test('英語版：訳に日本語が混ざらず、{0} などの差し込みが原文と同じ', clean)


def head():
    en, ja = built['en'], built['ja']
    title = re.search(r'<title>(.*?)</title>', en).group(1)
    eq(re.search(r'<meta property="og:title" content="([^"]*)"', en).group(1), title, 'og:title と title が違う：')
    assert len(title) <= 60, f'title が 60 字を超える：{title}'
    for html, lang, me in ((ja, 'ja', B.SITE), (en, 'en', B.SITE + 'en/')):
        assert f'<html lang="{lang}">' in html
        assert f'<link rel="canonical" href="{me}">' in html
        for hl, url in (('ja', B.SITE), ('en', B.SITE + 'en/'), ('x-default', B.SITE)):
            assert f'<link rel="alternate" hreflang="{hl}" href="{url}">' in html, hl
        ld = json.loads(re.search(r'<script type="application/ld\+json">([\s\S]*?)</script>', html).group(1))
        eq((ld['@type'], ld['inLanguage'], ld['url']), ('WebApplication', lang, me))
    assert '<a class="lang" href="en/" hreflang="en" lang="en">English</a>' in ja
    assert '<a class="lang" href="../" hreflang="ja" lang="ja">日本語</a>' in en
    assert '<meta property="og:locale" content="en_US">' in en and 'og-en.png' in en
    assert "register('../sw.js')" in en and '<link rel="manifest" href="manifest.webmanifest">' in en


test('英語版：head（title・hreflang・JSON-LD・og）と言語のリンク', head)


def manifest():
    eq(on_disk('docs/en/manifest.webmanifest') == built['manifest'], True, 'python tools/build.py を実行する：')
    m = json.loads(built['manifest'])
    eq(m['lang'], 'en')
    eq([m[k] for k in ('name', 'short_name', 'description') if B.JA.search(m[k])], [])
    eq((m['id'], m['start_url'], m['scope']), ('./', './', './'))
    eq([i['src'] for i in m['icons'] if not i['src'].startswith('../icons/')], [])


test('英語版：docs/en/manifest.webmanifest が作り直されていて、英語で英語版を開く', manifest)


def t_func():
    js = (ROOT / 'src' / 'i18n.js').read_text(encoding='utf-8')
    prog = ('globalThis.I18N_EN = ' + json.dumps(DICT, ensure_ascii=False) + ';\n'
            "globalThis.document = {documentElement: {lang: 'en'}};\n" + js +
            "\nconst a = [I18N.t('ケース{0}', 3), I18N.t('Cpk'), I18N.t('{0} 〜 {1}', '0.1', '0.2')];\n"
            "globalThis.document.documentElement.lang = 'ja';\n" + js +
            "\na.push(I18N.t('ケース{0}', 3));\nprocess.stdout.write(JSON.stringify(a));\n")
    out = subprocess.run(['node', '-'], input=prog.encode('utf-8'), capture_output=True, check=True).stdout.decode('utf-8')
    eq(json.loads(out), ['Case 3', 'Cpk', '0.1 to 0.2', 'ケース3'])


test('英語版：t() が訳と差し込みを返す', t_func)

total = passed + len(fails)
print(f'英語版の検査 {passed}/{total} 合格（訳 {len(DICT)} 件）')
sys.exit(1 if fails else 0)
