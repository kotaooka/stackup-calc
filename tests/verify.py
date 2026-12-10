import json, math, itertools, random
from pathlib import Path

d = json.loads((Path(__file__).parent / 'out.json').read_text(encoding='utf-8'))
fails = []
def check(name, got, exp, tol):
    ok = abs(got - exp) <= tol
    print(f"{'OK ' if ok else 'NG '} {name}: エンジン {got:.6f} / 検算 {exp:.6f}")
    if not ok: fails.append(name)

def model(it):
    a, t = it['coef'], it['type']
    if t == 'dim':
        c = it['nom'] + (it['up'] + it['lo']) / 2; h = (it['up'] - it['lo']) / 2
        dist = it['dist']
        sd = {'normal': h/3, 'uniform': h/math.sqrt(3), 'tri': h/math.sqrt(6)}.get(dist)
        mu = c
        if dist == 'cpk':
            sh = it.get('shift', 0) or 0
            mu, sd = c + sh, (h - abs(sh)) / (3 * it['cpk'])
        if dist == 'meas': mu, sd = it['mean'], it['sd']
        return a, it['nom'], c, h, mu, sd
    if t == 'prof':
        h = it['t'] / 2
        if it['dist'] == 'cpk':
            sh = it.get('shift', 0) or 0
            return a, 0, 0, h, sh, (h - abs(sh)) / (3 * it['cpk'])
        return a, 0, 0, h, 0, {'normal': h/3, 'uniform': h/math.sqrt(3), 'tri': h/math.sqrt(6)}[it['dist']]
    if t == 'pos':
        w = (it['sup'] - it['slo']) if it['mmc'] else 0
        h = (it['t'] + w) / 2
        ED2 = (it['t'] + w/2)**2 + (w/6)**2
        sd = math.sqrt(ED2/4/4) if it['dist'] == 'disc' else math.sqrt(ED2/4/9)
        return a, 0, 0, h, 0, sd
    if t == 'float':
        hmax = it['hnom'] + it['hup']; fmin = it['fnom'] + it['flo']
        h = (hmax - fmin) / 2
        cm = (it['hnom'] + (it['hup']+it['hlo'])/2) - (it['fnom'] + (it['fup']+it['flo'])/2)
        cv = ((it['hup']-it['hlo'])/6)**2 + ((it['fup']-it['flo'])/6)**2
        return a, 0, 0, h, 0, math.sqrt((cm*cm + cv) / 12)

for k, case in enumerate(d['d1'], 1):
    items, r = case['items'], case['res']
    ms = [model(it) for it in items]
    check(f'1次元 例{k} 基準値', r['nom'], sum(a*n for a, n, *_ in ms), 1e-9)
    lims = [(c - h, c + h) for a, n, c, h, mu, sd in ms]
    vals = [sum(a * v for (a, *_), v in zip(ms, combo)) for combo in itertools.product(*lims)]
    check(f'1次元 例{k} WC最小（総当たり）', r['wcMin'], min(vals), 1e-9)
    check(f'1次元 例{k} WC最大（総当たり）', r['wcMax'], max(vals), 1e-9)
    mu = sum(a*m for a, n, c, h, m, sd in ms); sd = math.sqrt(sum((a*s)**2 for a, n, c, h, m, s in ms))
    check(f'1次元 例{k} 統計の平均', r['mean'], mu, 1e-9)
    check(f'1次元 例{k} 統計のσ', r['sd'], sd, 1e-9)
    check(f'1次元 例{k} MCのσ（±1.5%）', r['mc']['sd'], sd, sd * 0.015)
    check(f'1次元 例{k} MCの平均（±σ/100）', r['mc']['mean'], mu, sd * 0.01)

v, opt = d['d2']['vecs'], d['d2']['opt']
def loop(p):
    th = x = y = 0.0
    for i, q in enumerate(v):
        A = math.radians(p[2*i+1]); th = th + A if q['rel'] else A
        x += p[2*i] * math.cos(th); y += p[2*i] * math.sin(th)
    f = math.radians(opt['phi']); dx, dy = x - opt['tx'], y - opt['ty']
    return [dx*math.cos(f) + dy*math.sin(f), -dx*math.sin(f) + dy*math.cos(f)]
cen, hs, sds = [], [], []
for q in v:
    for nom, up, lo in ((q['ln'], q['lup'], q['llo']), (q['an'], q['aup'], q['alo'])):
        c, h = nom + (up+lo)/2, (up-lo)/2
        cen.append(c); hs.append(h); sds.append({'normal': h/3, 'uniform': h/math.sqrt(3), 'tri': h/math.sqrt(6)}[q['dist']])
f0 = loop(cen)
sens = []
for i in range(len(cen)):
    e = 1e-5; p = cen[:]; p[i] += e; f1 = loop(p)
    sens.append([(f1[k] - f0[k]) / e for k in range(2)])
for i in range(len(cen)):
    for k in range(2):
        check(f'2次元 感度 変数{i+1} 出力{k+1}', d['d2']['sens'][i][k], sens[i][k], 1e-3 * max(1, abs(sens[i][k])))
random.seed(11)
def samp(c, h, dist):
    if dist == 'uniform': return c + random.uniform(-h, h)
    if dist == 'tri': return c + random.triangular(-h, h, 0)
    return random.gauss(c, h/3)
dists = [q['dist'] for q in v for _ in (0, 1)]
N = 200000; acc = [[0.0, 0.0], [0.0, 0.0]]
for _ in range(N):
    o = loop([samp(c, h, ds) for c, h, ds in zip(cen, hs, dists)])
    for k in range(2): acc[k][0] += o[k]; acc[k][1] += o[k]**2
for k in range(2):
    r = d['d2']['outs'][k]
    check(f'2次元 出力{k+1} 中心値', r['center'], f0[k], 1e-9)
    check(f'2次元 出力{k+1} WC半幅（線形）', r['wcHalf'], sum(abs(s[k])*h for s, h in zip(sens, hs)), 1e-4)
    sd = math.sqrt(sum((s[k]*q)**2 for s, q in zip(sens, sds)))
    check(f'2次元 出力{k+1} 統計のσ（線形）', r['sd'], sd, sd * 1e-3)
    m = acc[k][0]/N; s2 = math.sqrt(acc[k][1]/N - m*m)
    check(f'2次元 出力{k+1} MCのσ（Python のMCと ±2%）', r['mc']['sd'], s2, s2 * 0.02)

for k, j in enumerate(d['judge'], 1):
    ok = j['got'] == j['exp']
    print(f"{'OK ' if ok else 'NG '} 判定の例{k}: エンジン {j['got']} / 期待 {j['exp']}")
    if not ok: fails.append(f'判定の例{k}')

def stats1d(items):
    ms = [model(it) for it in items]
    center = sum(a*c for a, n, c, h, mu, sd in ms); wc = sum(abs(a)*h for a, n, c, h, mu, sd in ms)
    mean = sum(a*mu for a, n, c, h, mu, sd in ms); sd = math.sqrt(sum((a*s)**2 for a, n, c, h, mu, s in ms))
    return [(center, wc, mean, sd)]
def stats2d(dd):
    vv = dd['vecs']
    def lp(p):
        th = x = y = 0.0
        for i, q in enumerate(vv):
            A = math.radians(p[2*i+1]); th = th + A if q['rel'] else A
            x += p[2*i]*math.cos(th); y += p[2*i]*math.sin(th)
        f = math.radians(dd['phi']); dx, dy = x - dd['tx'], y - dd['ty']
        return [dx*math.cos(f) + dy*math.sin(f), -dx*math.sin(f) + dy*math.cos(f)]
    cen, hs, sds = [], [], []
    for q in vv:
        for nom, up, lo in ((q['ln'], q['lup'], q['llo']), (q['an'], q['aup'], q['alo'])):
            c, h = nom + (up+lo)/2, (up-lo)/2
            cen.append(c); hs.append(h); sds.append({'normal': h/3, 'uniform': h/math.sqrt(3), 'tri': h/math.sqrt(6)}[q['dist']])
    f0 = lp(cen); res = []
    sens = []
    for i in range(len(cen)):
        p = cen[:]; p[i] += 1e-6; f1 = lp(p); p[i] -= 2e-6; f2 = lp(p)
        sens.append([(f1[k]-f2[k])/2e-6 for k in range(2)])
    for k in range(2):
        res.append((f0[k], sum(abs(s[k])*h for s, h in zip(sens, hs)), f0[k], math.sqrt(sum((s[k]*q)**2 for s, q in zip(sens, sds)))))
    return res
def margin(st, spec, target):
    m = []
    for (center, wc, mean, sd), sp in zip(st, spec):
        lo, hi = sp.get('min'), sp.get('max')
        if lo is None and hi is None: continue
        if target['type'] == 'wc':
            if lo is not None: m.append((center - wc) - lo)
            if hi is not None: m.append(hi - (center + wc))
        else:
            cs = []
            if hi is not None: cs.append((hi - mean)/(3*sd))
            if lo is not None: cs.append((mean - lo)/(3*sd))
            m.append(min(cs) - target['cpk'])
    return min(m)
for a in d['alloc']:
    st = (lambda dd: stats1d(dd['items']) if a['mode'] == '1d' else stats2d(dd))
    name = f"逆算 {a['mode']} {a['target']['type']}"
    if a['scaled'] is None: print(f"-- {name}: 成立しない（検算対象外）"); continue
    mg = margin(st(a['scaled']), a['data']['spec'], a['target'])
    check(f"{name} 全項目同率 k={a['k']:.4f} の余裕（0 が境界）", mg, 0, 1e-6)
    for n, s1 in enumerate(a['single']):
        if s1['scaled'] is None: continue
        if s1['k'] == 0:
            continue
        check(f"{name} 1項目（変数{n+1}）k={s1['k']:.4f} の余裕", margin(st(s1['scaled']), a['data']['spec'], a['target']), 0, 1e-6)

def lim(h):
    return h['nom'] + h['lo'], h['nom'] + h['up']

def best_g(ca, ra, cb, rb):
    bx, by = (ca[0] + cb[0]) / 2, (ca[1] + cb[1]) / 2
    w = max(ra, rb, abs(ca[0] - cb[0]), abs(ca[1] - cb[1])) * 2 + 1
    g = lambda x, y: max(math.hypot(x - ca[0], y - ca[1]) - ra, math.hypot(x - cb[0], y - cb[1]) - rb)
    best = g(bx, by)
    for _ in range(18):
        step = w / 4
        best, bx, by = min((g(bx + i * step, by + j * step), bx + i * step, by + j * step) for i in range(-4, 5) for j in range(-4, 5))
        w = step * 2
    return best

def all_fit(dd, ta, tb=None):
    fixed = dd['kind'] == 'fixed'
    a, b, f = dd['a'], dd['b'], dd['f']
    sa = lim(a); sb = (None, None) if fixed else lim(b); sf = lim(f)
    angs = [2 * math.pi * k / 8 for k in range(8)]
    for da in sa:
        za = ta + (da - sa[0] if a['mmc'] else 0)
        for db in ([None] if fixed else sb):
            zb = (b['t'] if tb is None else tb) + (db - sb[0] if (not fixed and b['mmc']) else 0)
            for fd in sf:
                for p1 in angs:
                    for p2 in angs:
                        ca = (za / 2 * math.cos(p1), za / 2 * math.sin(p1))
                        cb = (zb / 2 * math.cos(p2), zb / 2 * math.sin(p2))
                        if fixed:
                            g = math.hypot(ca[0] - cb[0], ca[1] - cb[1]) - (da - fd) / 2
                        else:
                            g = best_g(ca, (da - fd) / 2, cb, (db - fd) / 2)
                        if g > 1e-9:
                            return False
    return True

def flag(name, ok):
    print(f"{'OK ' if ok else 'NG '} {name}")
    if not ok: fails.append(name)

pub = {'公表例 浮動': (0.03, 0.0), '公表例 固定': (0.0125, 0.0)}
EPS = 0.002
for h in d['holes']:
    dd, r = h['d'], h['r']
    if h['name'] in pub:
        eq, mg = pub[h['name']]
        check(f"穴とボルト {h['name']} 等分した位置度（公表例）", r['equal'], eq, 1e-9)
        check(f"穴とボルト {h['name']} 余裕（公表例）", r['margin'], mg, 1e-9)
    ta = dd['a']['t']
    flag(f"穴とボルト {h['name']}（{dd['kind']}）余裕 {r['margin']:.3f}：総当たりで全部通る＝エンジンの判定が「通る」", all_fit(dd, ta) == r['ok'])
    if not all_fit(dd, 0, 0):
        flag(f"穴とボルト {h['name']} 2 つの位置度を 0 にしても通らないときは、許される位置度が成立しない", r['ok'] is False and all(r[k] is None or r[k] < 0 for k in ('equal', 'aMax', 'bMax')))
        continue
    hi = ta + r['margin'] + EPS
    if hi >= 0:
        flag(f"穴とボルト {h['name']} 穴Aの位置度を（今の値＋余裕＋{EPS}）にすると通らない配置がある", not all_fit(dd, hi))
    lo = ta + r['margin'] - EPS
    if lo >= 0:
        flag(f"穴とボルト {h['name']} 穴Aの位置度を（今の値＋余裕−{EPS}）にすると全部通る", all_fit(dd, lo))
    else:
        flag(f"穴とボルト {h['name']} 穴Aの位置度を 0 にしても通らない配置がある（余裕＋今の値＜0）", not all_fit(dd, 0))
    tb = dd['b']['t']
    check(f"穴とボルト {h['name']} 片方を今の値にしたときの穴Aの上限", r['aMax'], ta + r['margin'], 1e-9)
    check(f"穴とボルト {h['name']} 片方を今の値にしたときの穴Bの上限", r['bMax'], tb + r['margin'], 1e-9)
    check(f"穴とボルト {h['name']} 等分", r['equal'] * 2, ta + tb + r['margin'], 1e-9)

nf = 0
for k, x in enumerate(d['fits'], 1):
    dd, st, r = x['d'], x['s'], x['r']
    fixed = dd['kind'] == 'fixed'
    a, b = dd['a'], dd['b']
    sa = lim(a)
    za = a['t'] + (st['da'] - sa[0] if a['mmc'] else 0)
    zb = b['t'] + (st['db'] - lim(b)[0] if (not fixed and b['mmc']) else 0)
    check(f"表示する状態 {k} 穴Aの公差域の直径", r['za'], za, 1e-9)
    check(f"表示する状態 {k} 穴Bの公差域の直径", r['zb'], zb, 1e-9)
    ca, cb, ra = (st['ax'], st['ay']), (st['bx'], st['by']), (st['da'] - st['f']) / 2
    if fixed:
        g = math.hypot(ca[0] - cb[0], ca[1] - cb[1]) - ra if ra >= 0 else 1
        bolt_ok = math.hypot(r['bolt'][0] - cb[0], r['bolt'][1] - cb[1]) < 1e-9
    else:
        rb = (st['db'] - st['f']) / 2
        g = best_g(ca, ra, cb, rb) if ra >= 0 and rb >= 0 else 1
        bolt_ok = (not r['ok']) or (math.hypot(r['bolt'][0] - ca[0], r['bolt'][1] - ca[1]) <= ra + 1e-9 and math.hypot(r['bolt'][0] - cb[0], r['bolt'][1] - cb[1]) <= rb + 1e-9)
    if x.get('worst'):
        flag(f"表示する状態 {k}（最悪の状態）穴の中心が公差域の端", abs(math.hypot(*ca) - za / 2) < 1e-9 and abs(math.hypot(*cb) - zb / 2) < 1e-9)
        flag(f"表示する状態 {k}（最悪の状態）の判定がΣ余裕の符号と一致", r['ok'] == next(h['r']['ok'] for h in d['holes'] if h['d'] == dd))
    if abs(g) > 1e-4:
        flag(f"表示する状態 {k}（{dd['kind']}）通る／通らない が総当たりと一致", r['ok'] == (g <= 0)); nf += 1
    flag(f"表示する状態 {k} 示すボルトの位置が両方の穴のすき間の中", bolt_ok)
print(f'表示する状態：{len(d["fits"])} 件（うち判定の照合 {nf} 件）')

print('\n不一致：' + ('なし' if not fails else '、'.join(fails)))
raise SystemExit(1 if fails else 0)
