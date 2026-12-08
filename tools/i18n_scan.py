"""JS の文字列を取り出す（英語版の訳の漏れを調べるため）。

src/ui.js と src/template.html の中のスクリプトにある文字列リテラルを集める。
テンプレート文字列（`...`）の ${} の外に日本語を直接書いたものは templates に入れる（I18N.t() で囲むべきもの）。
単独で実行すると、日本語を含む文字列を一覧で出す。
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build import JA, ROOT, SPLIT  # noqa: E402

LIT = re.compile(r"""/(?![*/])(?:\\.|\[(?:\\.|[^\]\n])*\]|[^/\\\n\[])+/[gimsuy]*(?=\s*[.,;)\]}])|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`""")
INNER = re.compile(r"'(?:\\.|[^'\\\n])*'")
SUBST = re.compile(r'\$\{(?:[^{}]|\{[^{}]*\})*\}')


def unquote(lit):
    body = lit[1:-1]
    return re.sub(r'\\(u[0-9a-fA-F]{4}|.)', lambda m: chr(int(m.group(1)[1:], 16)) if m.group(1)[0] == 'u' and len(m.group(1)) == 5
                  else {'n': '\n', 't': '\t'}.get(m.group(1), m.group(1)), body)


def sources():
    yield 'src/ui.js', (ROOT / 'src' / 'ui.js').read_text(encoding='utf-8')
    tpl = (ROOT / 'src' / 'template.html').read_text(encoding='utf-8')
    for part in SPLIT.split(tpl)[1::2]:
        if part.startswith('<script') and not part.startswith('<script type="application/ld+json">'):
            yield 'src/template.html', part


def scan():
    strings, templates = [], []
    for f, src in sources():
        for m in LIT.finditer(src):
            lit = m.group(0)
            if lit[0] == '/':
                continue
            if lit[0] == '`':
                if JA.search(SUBST.sub('', lit)):
                    templates.append({'file': f, 'text': lit})
                for inner in INNER.finditer(lit):
                    strings.append({'file': f, 'text': unquote(inner.group(0))})
                continue
            strings.append({'file': f, 'text': unquote(lit)})
    return {'strings': strings, 'templates': templates}


if __name__ == '__main__':
    r = scan()
    ja = list(dict.fromkeys(s['text'] for s in r['strings'] if JA.search(s['text'])))
    print(json.dumps(ja, ensure_ascii=False, indent=1))
    if r['templates']:
        print('TEMPLATES WITH JA:', [t['file'] + ': ' + t['text'][:80] for t in r['templates']])
