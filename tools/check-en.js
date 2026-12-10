// 日本語版と英語版に同じ入力を入れて、結果の数値が一致することと、英語版に日本語が残らないことを確かめる。
// NODE_PATH に playwright を入れたフォルダを渡して動かす：node tools/check-en.js
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..', 'docs');
const JA = /[℃　-ヿ一-鿿＀-￯]/;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const KEY = 'stackup-calc-v2', KEY_CASES = 'stackup-calc-cases';

function serve() {
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
    res.end(fs.readFileSync(f));
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv)));
}

const dim = (o = {}) => ({ type: 'dim', name: 'D', nom: 10, up: 0.1, lo: -0.1, coef: 1, dist: 'normal', ...o });
const V = (o = {}) => ({ name: 'V', ln: 50, lup: 0.05, llo: -0.05, an: 90, aup: 0.1, alo: -0.1, rel: true, dist: 'normal', ...o });
const D2 = { vecs: [V({ ln: 100, an: 0, rel: false }), V(), V({ ln: 99.5 }), V({ ln: 49.8, dist: 'uniform' })], phi: 0, tx: 0, ty: 0, names: ['G', 'S'], spec: [{ min: 0.2, max: 0.8 }, { min: -0.3, max: 0.7 }] };
const D1 = {
  items: [
    dim({ nom: 50, coef: 1 }), dim({ nom: 20, up: 0.05, lo: -0.05, coef: -1, dist: 'uniform' }),
    dim({ nom: 20, up: 0.05, lo: -0.05, coef: -1, dist: 'tri' }), dim({ nom: 9.5, up: 0, lo: -0.08, coef: -1, dist: 'cpk', cpk: 1.33, shift: 0.01 }),
    dim({ nom: 0, coef: 0.5, dist: 'meas', mean: 0.02, sd: 0.01 }),
    { type: 'prof', name: 'P', t: 0.1, coef: 1, dist: 'normal' }, { type: 'prof', name: 'P2', t: 0.1, coef: -1, dist: 'cpk', cpk: 0.9, shift: 0 },
    { type: 'pos', name: 'H', t: 0.1, mmc: true, sup: 0.1, slo: 0, coef: 1, dist: 'disc' }, { type: 'pos', name: 'H2', t: 0.1, mmc: false, coef: -1, dist: 'normal' },
    { type: 'float', name: 'F', hnom: 6.2, hup: 0.05, hlo: 0, fnom: 6, fup: 0, flo: -0.05, coef: 1, dist: 'uniform' },
  ],
  spec: [{ min: 0.15, max: 0.95 }],
};
const H3 = { kind: 'float', a: { nom: 6.6, up: 0.2, lo: 0, t: 0.5, mmc: true, th: 5 }, b: { nom: 6.4, up: 0.15, lo: 0, t: 0.4, mmc: false, th: 8 }, f: { nom: 6, up: 0, lo: -0.1 }, view: { worst: true, mag: 10, sep: true } };
const ST = (o) => ({ mode: '1d', n: 10000, d1: D1, d2: D2, alloc: { type: 'cpk', cpk: 1.33 }, ...o });
const CASES = [
  ST({}),
  ST({ alloc: { type: 'wc', cpk: 1.33 } }),
  ST({ n: 0, d1: { items: D1.items.slice(0, 4), spec: [{ min: 0.2, max: null }] } }),
  ST({ d1: { items: [dim({ up: -0.2 }), dim({ nom: null }), dim({ dist: 'cpk', cpk: 1, shift: 0.2 }), { type: 'pos', name: 'X', t: 0.1, mmc: true, sup: 0, slo: 0.1, coef: 1, dist: 'disc' }, dim()], spec: [{ min: 9.8, max: 10.2 }] } }),
  ST({ d1: { items: [dim({ dist: 'meas', mean: 10.3, sd: 0.01 })], spec: [{ min: 9.9, max: 10.1 }] } }),
  ST({ d1: { items: [], spec: [{ min: null, max: null }] } }),
  ST({ mode: '2d' }),
  ST({ mode: '2d', n: 0, d2: { ...D2, phi: 30, tx: 1, ty: -2, vecs: D2.vecs.map(v => ({ ...v, dist: 'cpk', cpk: 1.5 })) } }),
  ST({ mode: '2d', d2: { ...D2, names: ['', ''], vecs: [V({ lup: -1 }), V({ an: null }), V()] } }),
  ST({ mode: 'hole' }),
  ST({ mode: 'hole', d3: { ...H3, kind: 'fixed', view: { worst: false, mag: 1, sep: false, da: 6.7, f: 5.95, ax: 0.1, ay: -0.05, bx: -0.2, by: 0.1 } } }),
  ST({ mode: 'hole', d3: { ...H3, a: { ...H3.a, t: 1.2, mmc: false }, view: { worst: true, mag: 5, sep: true } } }),
  ST({ mode: 'hole', d3: { ...H3, f: { nom: 7, up: 0, lo: -0.1 } } }),
  ST({ mode: 'hole', d3: { ...H3, a: { ...H3.a, up: -1 } } }),
];

async function settle(page) {
  await page.waitForFunction(() => !document.querySelector('.pending'), null, { timeout: 60000 });
  await page.waitForTimeout(150);
}

async function numbers(page) {
  return page.evaluate(() => {
    const nums = id => ((document.getElementById(id).textContent.match(/[-−]?\d[\d,]*(?:\.\d+)?/g)) || []).map(s => s.replace(/,/g, '').replace('−', '-'));
    return { res: nums('resBox'), contrib: nums('contrib'), alloc: nums('allocBox'), cases: nums('casesBox'), err: nums('rowErr'), hres: [...document.querySelectorAll('#hRes td:last-child')].map(td => (td.textContent.match(/[-−]?\d[\d,]*(?:\.\d+)?/g) || []).join(' ')), hstat: nums('hStat'), hctl: nums('hCtl') };
  });
}

async function leftovers(page) {
  return page.evaluate(re => {
    const ja = new RegExp(re);
    const out = [];
    document.body.innerText.replace('日本語', '').split('\n').forEach(l => { if (ja.test(l)) out.push(l); });
    document.querySelectorAll('svg text, #report, #noticeText').forEach(el => { if (ja.test(el.textContent)) out.push(el.textContent.slice(0, 120)); });
    document.querySelectorAll('[aria-label],[title],[placeholder],[alt]').forEach(el => {
      for (const a of ['aria-label', 'title', 'placeholder', 'alt']) { const v = el.getAttribute(a); if (v && ja.test(v)) out.push(`${a}=${v}`); }
    });
    document.querySelectorAll('option').forEach(o => { if (ja.test(o.textContent)) out.push(o.textContent); });
    document.querySelectorAll('input[type=text]').forEach(i => { if (ja.test(i.value)) out.push('value=' + i.value); });
    if (ja.test(document.title)) out.push(document.title);
    return out;
  }, JA.source);
}

(async () => {
  const srv = await serve();
  const base = `http://127.0.0.1:${srv.address().port}/`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' }));
  const errors = [], problems = [], dialogs = [];
  const open = async (url, st, cases = []) => {
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(`${url}: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error') errors.push(`${url}: ${m.text()}`); });
    page.on('dialog', d => { dialogs.push(d.message()); d.accept(); });
    await page.goto(base + 'sw.js');
    await page.evaluate(([k, v, kc, c]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(v)); localStorage.setItem(kc, JSON.stringify(c)); }, [KEY, st, KEY_CASES, cases]);
    await page.goto(base + url);
    await settle(page);
    return page;
  };
  const undefVars = new Set();
  const check = async (page, what) => {
    const left = await leftovers(page);
    if (left.length) problems.push(`英語版に日本語が残る（${what}）: ${left.join(' | ')}`);
    const bad = await page.evaluate(() => {
      const out = [];
      document.querySelectorAll('[style],[fill],[stroke]').forEach(el => {
        for (const a of ['style', 'fill', 'stroke']) for (const m of (el.getAttribute(a) || '').matchAll(/var\((--[\w-]+)\)/g)) if (!getComputedStyle(el).getPropertyValue(m[1]).trim()) out.push(m[1]);
      });
      document.querySelectorAll('[marker-end]').forEach(el => { const id = (el.getAttribute('marker-end').match(/url\(#([^)]+)\)/) || [])[1]; if (id && !document.getElementById(id)) out.push('#' + id); });
      return out;
    });
    bad.forEach(v => undefVars.add(v));
  };
  const saved = [{ name: 'A', saved: '', mode: '1d', data: CASES[2].d1 }, { name: 'B', saved: '', mode: '2d', data: D2 }];
  let compared = 0;
  for (const [i, st] of CASES.entries()) {
    const ja = await open('', st, saved), en = await open('en/', st, saved);
    const a = await numbers(ja), b = await numbers(en);
    if (JSON.stringify(a) !== JSON.stringify(b)) problems.push(`数値が違う（入力 ${i}）\n  ja ${JSON.stringify(a)}\n  en ${JSON.stringify(b)}`);
    compared++;
    await en.evaluate(() => dispatchEvent(new Event('beforeprint')));
    await check(en, `入力 ${i}`);
    await ja.close(); await en.close();
  }

  // 種類・分布・モードを全部切り替える
  const en = await open('en/', CASES[0]);
  const types = ['dim', 'prof', 'pos', 'float'];
  let combos = 0;
  for (const ty of types) {
    await en.selectOption('#items .it[data-i="0"] select[data-k="type"]', ty);
    const dists = await en.$$eval('#items .it[data-i="0"] select[data-k="dist"] option', os => os.map(o => o.value));
    for (const d of dists) {
      await en.selectOption('#items .it[data-i="0"] select[data-k="dist"]', d);
      if (ty === 'pos') await en.click('#items .it[data-i="0"] input[data-k="mmc"]');
      await settle(en);
      await check(en, `種類 ${ty}・分布 ${d}`);
      combos++;
    }
  }
  await en.click('#tab2d'); await settle(en);
  for (const d of ['normal', 'uniform', 'tri', 'cpk']) {
    await en.selectOption('#vecs .it[data-i="0"] select[data-k="dist"]', d);
    await en.selectOption('#vecs .it[data-i="0"] select[data-k="rel"]', d === 'tri' ? '1' : '0');
    await settle(en); await check(en, `2D 分布 ${d}`); combos++;
  }
  await en.fill('#on0', ''); await en.fill('#on1', ''); await settle(en); await check(en, '2D 出力名なし');
  for (const n of ['0', '100000']) { await en.selectOption('#mcn', n); await settle(en); await check(en, `回数 ${n}`); }
  await en.click('#tab1d'); await settle(en);
  await en.selectOption('#atype', 'wc'); await settle(en); await check(en, '逆算 WC');
  await en.selectOption('#atype', 'cpk'); await en.fill('#acpk', '3'); await settle(en); await check(en, '逆算 Cpk 3');
  await en.fill('#acpk', '1.5'); await settle(en);
  const buttons = ['#sample1', '[data-apply]', '#undo', '#redo', '#clear1', '#undo', '#sample2', '#clear2', '#undo', '#addVec',
    '[data-add="dim"]', '[data-add="prof"]', '[data-add="pos"]', '[data-add="float"]', '#share', '#shareCopy', '#shareClose',
    '#caseSave', '#caseSave', '[data-cload]', '[data-cdel]', '#noticeClose', '#themeBtn', '#themeBtn', '#themeBtn'];
  for (const b of buttons) {
    const el = await en.$(b);
    if (!el || !(await el.isVisible())) { if (!['#addVec', '#sample2', '#clear2'].includes(b)) problems.push(`押せない: ${b}`); continue; }
    await el.click();
    await settle(en).catch(() => {});
    await en.evaluate(() => dispatchEvent(new Event('beforeprint')));
    await check(en, `${b} の後`);
  }
  await en.click('#tab2d'); await settle(en);
  for (const b of ['#sample2', '#addVec', '#clear2', '#undo']) { await en.click(b); await settle(en); await check(en, `2D ${b} の後`); }
  await en.evaluate(() => { location.hash = 'z=broken'; }); await en.waitForTimeout(300); await check(en, '壊れた共有URL');
  await en.setInputFiles('#file', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"bad":1}') });
  await en.waitForTimeout(300); await check(en, '読めないファイル');
  await en.setInputFiles('#file', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...CASES[0], d1: { items: [...D1.items, { type: 'zzz' }], spec: [{}] }, cases: saved })) });
  await en.waitForTimeout(300); await check(en, 'ファイルの読み込み');
  await en.click('#tabh'); await settle(en); await check(en, '穴とボルト');
  for (const b of ['#sampleH', '#hWorst', '#hView', '#hTop', '#hSep', '#hSep']) { await en.click(b); await check(en, `穴とボルト ${b} の後`); }
  for (const k of ['fixed', 'float']) { await en.selectOption('#hKind', k); await check(en, `穴とボルト ${k}`); }
  for (const m of ['1', '5', '10']) { await en.selectOption('#hMag', m); await check(en, `穴とボルト 倍率 ${m}`); }
  await en.click('[data-h="a.mmc"]'); await check(en, '穴とボルト Ⓜ なし');
  await en.$eval('#hr-da', e => { e.value = e.max; e.dispatchEvent(new Event('input', { bubbles: true })); }); await check(en, '穴とボルト 仕上がり径');
  await en.fill('[data-h="a.t"]', '3'); await check(en, '穴とボルト 通らない');
  await en.fill('[data-h="f.nom"]', '9'); await check(en, '穴とボルト ボルトが太い');
  await en.fill('[data-h="f.nom"]', ''); await check(en, '穴とボルト 空欄');
  await en.fill('[data-h="b.th"]', '0'); await en.fill('[data-h="f.nom"]', '6'); await check(en, '穴とボルト 板厚 0');
  await en.evaluate(() => dispatchEvent(new Event('beforeprint'))); await check(en, '穴とボルト 印刷');
  if (undefVars.size) problems.push(`定義されていない色の変数・矢じりを使っている: ${[...undefVars].join(' ')}`);
  const link = await en.evaluate(() => { const a = document.querySelector('a.lang'); return [a.getAttribute('href'), a.textContent, document.querySelector('a.home').getAttribute('href')]; });
  if (link[0] !== '../' || link[1] !== '日本語' || !link[2].endsWith('/qc-workbench/en/')) problems.push('言語のリンクが違う: ' + link);
  dialogs.forEach(m => { if (JA.test(m)) problems.push('確認の文に日本語: ' + m); });
  await browser.close();
  srv.close();
  errors.forEach(e => problems.push('コンソールのエラー ' + e));
  console.log(`日英の数値の比較 ${compared} 組、種類・分布の組み合わせ ${combos} 通り、ボタン ${buttons.length} 個の後の表示を確認（確認の文 ${dialogs.length} 件）`);
  if (problems.length) { problems.forEach(p => console.log('✕ ' + p)); process.exit(1); }
  console.log('問題なし');
})();
