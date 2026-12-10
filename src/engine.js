
function makeRng(seed){
  let a = seed >>> 0;
  return function(){
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function gauss(r){
  let u = 0; while (u === 0) u = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
}

function normCdf(z){
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const y = 1 - (((((1.061405429*t - 1.453152027)*t) + 1.421413741)*t - 0.284496736)*t + 0.254829592)*t * Math.exp(-z*z/2);
  return z >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}

function scalarStats(c, h, d){
  switch (d.dist) {
    case 'uniform': return {mu: c, sd: h / Math.sqrt(3)};
    case 'tri':     return {mu: c, sd: h / Math.sqrt(6)};
    case 'cpk':     { const s = d.shift || 0; return {mu: c + s, sd: (h - Math.abs(s)) / (3 * d.cpk)}; }
    case 'meas':    return {mu: d.mean, sd: d.sd};
    default:        return {mu: c, sd: h / 3};
  }
}
function scalarSample(c, h, d, r){
  switch (d.dist) {
    case 'uniform': return c + (2 * r() - 1) * h;
    case 'tri':     return c + (r() - r()) * h;
    case 'cpk':     { const s = d.shift || 0; return c + s + gauss(r) * (h - Math.abs(s)) / (3 * d.cpk); }
    case 'meas':    return d.mean + gauss(r) * d.sd;
    default:        return c + gauss(r) * h / 3;
  }
}

function itemModel(it){
  const a = it.coef;
  if (it.type === 'dim') {
    const c = it.nom + (it.up + it.lo) / 2, h = (it.up - it.lo) / 2;
    const s = scalarStats(c, h, it);
    return {a, nom: it.nom, c, h, mu: s.mu, sd: s.sd, sample: r => scalarSample(c, h, it, r)};
  }
  if (it.type === 'prof') {
    const h = it.t / 2;
    const s = scalarStats(0, h, it);
    return {a, nom: 0, c: 0, h, mu: s.mu, sd: s.sd, sample: r => scalarSample(0, h, it, r)};
  }
  if (it.type === 'pos') {
    const w = it.mmc ? it.sup - it.slo : 0;
    const h = (it.t + w) / 2;
    const sm = w / 2, ss = w / 6;
    const E2 = (it.t + sm) ** 2 + ss ** 2;
    const sd = it.dist === 'normal' ? Math.sqrt(E2 / 36) : Math.sqrt(E2 / 16);
    return {a, nom: 0, c: 0, h, mu: 0, sd, sample: r => {
      const R = Math.abs(it.t + (it.mmc ? sm + gauss(r) * ss : 0)) / 2;
      if (it.dist === 'normal') return gauss(r) * R / 3;
      return R * Math.sqrt(r()) * Math.cos(2 * Math.PI * r());
    }};
  }
  if (it.type === 'float') {
    const hc = it.hnom + (it.hup + it.hlo) / 2, hh = (it.hup - it.hlo) / 2;
    const fc = it.fnom + (it.fup + it.flo) / 2, fh = (it.fup - it.flo) / 2;
    const h = Math.max(0, (it.hnom + it.hup) - (it.fnom + it.flo)) / 2;
    const cm = hc - fc, cv = (hh / 3) ** 2 + (fh / 3) ** 2;
    return {a, nom: 0, c: 0, h, mu: 0, sd: Math.sqrt((cm * cm + cv) / 12), sample: r => {
      const cl = Math.max(0, (hc + gauss(r) * hh / 3) - (fc + gauss(r) * fh / 3));
      return (r() - 0.5) * cl;
    }};
  }
  throw new Error('unknown type ' + it.type);
}

function partWarn(d, c, h){
  if (d.dist === 'meas' && Math.abs(d.mean - c) + 3 * d.sd > h + 1e-12) return 'meas';
  if (d.dist === 'cpk' && d.cpk < 1 - 1e-12) return 'cpk';
  return null;
}
function outCpk(mean, sd, smin, smax){
  if (smin === null && smax === null) return null;
  const inside = (smin === null || mean >= smin) && (smax === null || mean <= smax);
  if (!(sd > 0)) return inside ? Infinity : -Infinity;
  const a = [];
  if (smax !== null) a.push((smax - mean) / (3 * sd));
  if (smin !== null) a.push((mean - smin) / (3 * sd));
  return Math.min(...a);
}

function summarize(lin, samples, smin, smax, warns = []){
  const res = {
    nom: lin.nom, center: lin.center,
    wcMin: lin.center - lin.wcHalf, wcMax: lin.center + lin.wcHalf, wcHalf: lin.wcHalf,
    mean: lin.mean, sd: lin.sd,
    stMin: lin.mean - 3 * lin.sd, stMax: lin.mean + 3 * lin.sd,
    bdMin: lin.center - 1.5 * lin.rssHalf, bdMax: lin.center + 1.5 * lin.rssHalf, rssHalf: lin.rssHalf,
    contrib: lin.contrib,
    warns
  };
  if (samples && samples.length) {
    const s = Float64Array.from(samples).sort();
    const q = p => {
      const x = p * (s.length - 1), i = Math.floor(x), f = x - i;
      return i + 1 < s.length ? s[i] * (1 - f) + s[i + 1] * f : s[i];
    };
    let m = 0; for (const v of s) m += v; m /= s.length;
    let v2 = 0; for (const v of s) v2 += (v - m) ** 2;
    let out = 0;
    if (smin !== null || smax !== null) for (const v of s) if ((smin !== null && v < smin) || (smax !== null && v > smax)) out++;
    res.mc = {n: s.length, sorted: s, mean: m, sd: Math.sqrt(v2 / (s.length - 1)),
              lo: q(0.00135), hi: q(0.99865), min: s[0], max: s[s.length - 1],
              ppm: (smin === null && smax === null) ? null : out / s.length * 1e6};
  }
  res.ppmNormal = normalPpm(res.mean, res.sd, smin, smax);
  res.cpk = outCpk(res.mean, res.sd, smin, smax);
  res.verdict = judge(res, smin, smax);
  return res;
}
function normalPpm(mu, sd, smin, smax){
  if (smin === null && smax === null) return null;
  if (!(sd > 0)) return ((smin !== null && mu < smin) || (smax !== null && mu > smax)) ? 1e6 : 0;
  let p = 0;
  if (smin !== null) p += normCdf((smin - mu) / sd);
  if (smax !== null) p += 1 - normCdf((smax - mu) / sd);
  return p * 1e6;
}
function judge(r, smin, smax){
  if (smin === null && smax === null) return null;
  const inside = (lo, hi) => (smin === null || lo >= smin - 1e-12) && (smax === null || hi <= smax + 1e-12);
  const statIn = r.mc ? inside(r.mc.lo, r.mc.hi) : inside(r.stMin, r.stMax);
  const wcValid = !(r.warns && r.warns.some(w => w));
  if (wcValid && inside(r.wcMin, r.wcMax)) return 'ok';
  if (statIn) return 'warn';
  return 'ng';
}

function analyze1D(items, opt){
  const ms = items.map(itemModel);
  const sumWc = ms.reduce((s, m) => s + Math.abs(m.a) * m.h, 0);
  const vars = ms.map(m => (m.a * m.sd) ** 2);
  const sumVar = vars.reduce((s, v) => s + v, 0);
  const lin = {
    nom: ms.reduce((s, m) => s + m.a * m.nom, 0),
    center: ms.reduce((s, m) => s + m.a * m.c, 0),
    wcHalf: sumWc,
    mean: ms.reduce((s, m) => s + m.a * m.mu, 0),
    sd: Math.sqrt(sumVar),
    rssHalf: Math.sqrt(ms.reduce((s, m) => s + (m.a * m.h) ** 2, 0)),
    contrib: ms.map((m, i) => ({wc: sumWc > 0 ? Math.abs(m.a) * m.h / sumWc : 0,
                                var: sumVar > 0 ? vars[i] / sumVar : 0, sd: m.sd, h: m.h, a: m.a}))
  };
  let samples = null;
  if (opt.n > 0) {
    const r = makeRng(opt.seed ?? 1);
    samples = new Float64Array(opt.n);
    for (let k = 0; k < opt.n; k++) {
      let v = 0;
      for (const m of ms) v += m.a * m.sample(r);
      samples[k] = v;
    }
  }
  const warns = items.map((it, i) => it.type === 'dim' || it.type === 'prof' ? partWarn(it, ms[i].c, ms[i].h) : null);
  return summarize(lin, samples, opt.smin ?? null, opt.smax ?? null, warns);
}

function loop2D(vecs, p, phi, tx = 0, ty = 0){
  let th = 0, x = 0, y = 0;
  vecs.forEach((v, i) => {
    const L = p[2 * i], A = p[2 * i + 1] * Math.PI / 180;
    th = v.rel ? th + A : A;
    x += L * Math.cos(th); y += L * Math.sin(th);
  });
  const f = phi * Math.PI / 180;
  const dx = x - tx, dy = y - ty;
  return [dx * Math.cos(f) + dy * Math.sin(f), -dx * Math.sin(f) + dy * Math.cos(f), x, y];
}
function loopPoints(vecs, p){
  let th = 0, x = 0, y = 0;
  const pts = [{x, y, th}];
  vecs.forEach((v, i) => {
    th = v.rel ? th + p[2 * i + 1] * Math.PI / 180 : p[2 * i + 1] * Math.PI / 180;
    x += p[2 * i] * Math.cos(th); y += p[2 * i] * Math.sin(th);
    pts.push({x, y, th});
  });
  return pts;
}
function vecParams(vecs){
  const ps = [];
  vecs.forEach(v => {
    ps.push({nom: v.ln, c: v.ln + (v.lup + v.llo) / 2, h: (v.lup - v.llo) / 2, d: v});
    ps.push({nom: v.an, c: v.an + (v.aup + v.alo) / 2, h: (v.aup - v.alo) / 2, d: v});
  });
  ps.forEach(q => Object.assign(q, scalarStats(q.c, q.h, q.d)));
  return ps;
}
function analyze2D(vecs, opt){
  const ps = vecParams(vecs);
  const F = p => loop2D(vecs, p, opt.phi, opt.tx || 0, opt.ty || 0);
  const cen = ps.map(q => q.c), mus = ps.map(q => q.mu), noms = ps.map(q => q.nom);
  const f0 = F(cen);
  const sens = ps.map((q, i) => {
    const dlt = Math.max(Math.abs(q.h), Math.abs(cen[i]), 1) * 1e-6;
    const pp = cen.slice(), pm = cen.slice(); pp[i] += dlt; pm[i] -= dlt;
    const a = F(pp), b = F(pm);
    return [0, 1].map(k => (a[k] - b[k]) / (2 * dlt));
  });
  let samples = null;
  if (opt.n > 0) {
    const r = makeRng(opt.seed ?? 1);
    samples = [new Float64Array(opt.n), new Float64Array(opt.n)];
    const p = new Array(ps.length);
    for (let k = 0; k < opt.n; k++) {
      for (let i = 0; i < ps.length; i++) p[i] = scalarSample(ps[i].c, ps[i].h, ps[i].d, r);
      const o = F(p);
      samples[0][k] = o[0]; samples[1][k] = o[1];
    }
  }
  const outs = [0, 1].map(k => {
    const wcs = ps.map((q, i) => Math.abs(sens[i][k]) * q.h);
    const vars = ps.map((q, i) => (sens[i][k] * q.sd) ** 2);
    const sw = wcs.reduce((s, v) => s + v, 0), sv = vars.reduce((s, v) => s + v, 0);
    const lin = {
      nom: F(noms)[k],
      center: f0[k],
      wcHalf: sw,
      mean: F(mus)[k],
      sd: Math.sqrt(sv),
      rssHalf: Math.sqrt(ps.reduce((s, q, i) => s + (sens[i][k] * q.h) ** 2, 0)),
      contrib: ps.map((q, i) => ({wc: sw > 0 ? wcs[i] / sw : 0, var: sv > 0 ? vars[i] / sv : 0, a: sens[i][k], h: q.h, sd: q.sd}))
    };
    const sp = (opt.spec && opt.spec[k]) || {};
    const warns = vecs.map(v => partWarn(v, 0, 0));
    return summarize(lin, samples && samples[k], sp.min ?? null, sp.max ?? null, warns);
  });
  return {outs, sens, end: {x: f0[2], y: f0[3]}};
}

function evalOuts(mode, data){
  if (mode === '1d') { const sp = data.spec[0] || {}; return [analyze1D(data.items, {n: 0, smin: sp.min ?? null, smax: sp.max ?? null})]; }
  return analyze2D(data.vecs, {n: 0, phi: data.phi || 0, tx: data.tx || 0, ty: data.ty || 0, spec: data.spec}).outs;
}
function meetsTarget(outs, spec, target){
  let any = false;
  for (let k = 0; k < outs.length; k++) {
    const sp = spec[k] || {}, lo = sp.min ?? null, hi = sp.max ?? null;
    if (lo === null && hi === null) continue;
    any = true;
    const r = outs[k];
    if (!isFinite(r.sd) || r.sd < 0) return false;
    if (target.type === 'wc') {
      if (r.warns.some(w => w)) return false;
      if ((lo !== null && r.wcMin < lo - 1e-12) || (hi !== null && r.wcMax > hi + 1e-12)) return false;
    } else if (!(r.cpk >= target.cpk - 1e-9)) return false;
  }
  return any;
}
function allocVars(mode, data){
  const v = [];
  if (mode === '1d') data.items.forEach((it, i) => { if (it.dist !== 'meas' && it.type !== 'float') v.push({i, part: null}); });
  else data.vecs.forEach((q, i) => { v.push({i, part: 'l'}, {i, part: 'a'}); });
  return v;
}
function scaleData(mode, data, vars, k){
  const d = JSON.parse(JSON.stringify(data));
  let ok = true;
  for (const {i, part} of vars) {
    if (mode === '1d') {
      const it = d.items[i];
      if (it.type === 'dim') {
        const c = (it.up + it.lo) / 2, h = (it.up - it.lo) / 2;
        it.up = c + k * h; it.lo = c - k * h;
        if (it.dist === 'cpk' && Math.abs(it.shift || 0) >= k * h && k * h > 0) ok = false;
      } else {
        it.t *= k;
        if (it.type === 'prof' && it.dist === 'cpk' && Math.abs(it.shift || 0) >= it.t / 2 && it.t > 0) ok = false;
      }
      if (it.dist === 'cpk' && (it.shift || 0) !== 0 && k === 0) ok = false;
    } else {
      const q = d.vecs[i], [u, l] = part === 'l' ? ['lup', 'llo'] : ['aup', 'alo'];
      const c = (q[u] + q[l]) / 2, h = (q[u] - q[l]) / 2;
      q[u] = c + k * h; q[l] = c - k * h;
    }
  }
  return {ok, data: d};
}
function findK(mode, data, target, vars){
  const test = k => { const s = scaleData(mode, data, vars, k); return s.ok && meetsTarget(evalOuts(mode, s.data), data.spec, target); };
  const KMAX = 10;
  if (test(1)) {
    if (test(KMAX)) return {k: KMAX, cap: true};
    let a = 1, b = KMAX;
    for (let it = 0; it < 50; it++) { const m = (a + b) / 2; if (test(m)) a = m; else b = m; }
    return {k: a, cap: false};
  }
  if (!test(0)) return {k: null, cap: false};
  let a = 0, b = 1;
  for (let it = 0; it < 50; it++) { const m = (a + b) / 2; if (test(m)) a = m; else b = m; }
  return {k: a, cap: false};
}
function allocate(mode, data, target){
  const hasSpec = data.spec.some(sp => sp && ((sp.min ?? null) !== null || (sp.max ?? null) !== null));
  if (!hasSpec) return {hasSpec: false};
  const vars = allocVars(mode, data);
  const base = evalOuts(mode, data);
  return {
    hasSpec: true, vars, base,
    met: meetsTarget(base, data.spec, target),
    uniform: vars.length ? findK(mode, data, target, vars) : null,
    single: vars.map(v => ({...v, ...findK(mode, data, target, [v])})),
    center: base.map((r, k) => { const sp = data.spec[k] || {}; return (sp.min ?? null) !== null && (sp.max ?? null) !== null ? (sp.min + sp.max) / 2 - r.mean : null; })
  };
}

function holeLimits(d){
  const fixed = d.kind === 'fixed';
  const L = h => ({min: h.nom + h.lo, max: h.nom + h.up});
  return {fixed, a: L(d.a), b: fixed ? null : L(d.b), f: L(d.f)};
}
function holeZones(d, s){
  const L = holeLimits(d);
  return {za: d.a.t + (d.a.mmc ? s.da - L.a.min : 0), zb: d.b.t + (!L.fixed && d.b.mmc ? s.db - L.b.min : 0)};
}
function holeWorstView(d){
  const L = holeLimits(d);
  const s = {da: L.a.min, db: L.fixed ? null : L.b.min, f: L.f.max, ay: 0, by: 0};
  const z = holeZones(d, s);
  return {...s, ax: z.za / 2, bx: -z.zb / 2};
}
function holeFit(d, s){
  const L = holeLimits(d), z = holeZones(d, s);
  const dx = s.bx - s.ax, dy = s.by - s.ay, D = Math.hypot(dx, dy);
  const ra = (s.da - s.f) / 2, rb = L.fixed ? 0 : (s.db - s.f) / 2;
  const ux = D > 0 ? dx / D : 1, uy = D > 0 ? dy / D : 0;
  let gap, t;
  if (L.fixed) { gap = ra - D; t = D; }
  else {
    gap = ra + rb - D;
    t = gap >= 0 ? (Math.max(0, D - rb) + Math.min(D, ra)) / 2 : Math.min(D, Math.max(0, (D + ra - rb) / 2));
  }
  const ok = ra >= 0 && rb >= 0 && gap >= -1e-12;
  return {...z, ra, rb, D, gap, ok, bolt: [s.ax + ux * t, s.ay + uy * t],
          inA: Math.hypot(s.ax, s.ay) <= z.za / 2 + 1e-9, inB: Math.hypot(s.bx, s.by) <= z.zb / 2 + 1e-9};
}
function holeCalc(d){
  const L = holeLimits(d), tb = d.b.t;
  const allow = L.fixed ? L.a.min - L.f.max : L.a.min + L.b.min - 2 * L.f.max;
  const sum = d.a.t + tb, margin = allow - sum;
  const tight = (L.fixed ? ['a'] : ['a', 'b']).filter(g => L[g].min - L.f.max < -1e-12);
  const no = tight.length > 0;
  return {kind: L.fixed ? 'fixed' : 'float', lim: L, allow, sum, margin, tight, ok: !no && margin >= -1e-12,
          equal: no ? null : allow / 2, aMax: no ? null : allow - tb, bMax: no ? null : allow - d.a.t};
}

if (typeof module !== 'undefined') module.exports = {makeRng, gauss, normCdf, scalarStats, itemModel, analyze1D, loop2D, loopPoints, analyze2D, normalPpm, judge, outCpk, partWarn, allocate, scaleData, evalOuts, meetsTarget, holeLimits, holeCalc, holeZones, holeWorstView, holeFit};
