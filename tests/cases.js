const E = require('../src/engine.js');
const fs = require('fs');
const C1 = [
  [{type:'dim',nom:50,up:.1,lo:-.1,coef:1,dist:'normal'},{type:'dim',nom:20,up:.05,lo:-.05,coef:-1,dist:'normal'},
   {type:'dim',nom:20,up:.05,lo:-.05,coef:-1,dist:'normal'},{type:'dim',nom:9.5,up:0,lo:-.08,coef:-1,dist:'normal'}],
  [{type:'dim',nom:30,up:.2,lo:-.1,coef:0.5,dist:'uniform'},{type:'dim',nom:12,up:.03,lo:-.03,coef:-1.2,dist:'tri'},
   {type:'dim',nom:8,up:.05,lo:-.05,coef:1,dist:'cpk',cpk:1.67,shift:0.012},{type:'dim',nom:5,up:.1,lo:-.1,coef:-1,dist:'meas',mean:5.02,sd:.015},
   {type:'prof',t:.2,coef:0.8,dist:'cpk',cpk:1.33,shift:-0.02}],
  [{type:'dim',nom:10,up:.1,lo:-.1,coef:1,dist:'normal'},{type:'prof',t:.3,coef:-1,dist:'normal'},
   {type:'pos',t:.2,mmc:true,sup:.15,slo:0,coef:1,dist:'disc'},{type:'pos',t:.1,mmc:false,coef:-1,dist:'normal'},
   {type:'float',hnom:6.6,hup:.12,hlo:0,fnom:6,fup:0,flo:-.1,coef:1}]
];
const V2 = [
  {ln:100,lup:.1,llo:-.1,an:0,aup:.1,alo:-.1,rel:false,dist:'normal'},
  {ln:50,lup:.05,llo:-.05,an:90,aup:.2,alo:-.2,rel:true,dist:'uniform'},
  {ln:99.5,lup:.1,llo:-.1,an:90,aup:.1,alo:-.1,rel:true,dist:'normal'},
  {ln:49.8,lup:.05,llo:-.05,an:90,aup:.1,alo:-.1,rel:true,dist:'tri'}
];
const J = [
  [{type:'dim',nom:10,up:.1,lo:-.1,coef:1,dist:'meas',mean:10.3,sd:.01}, 9.9, 10.1, 'ng'],
  [{type:'dim',nom:10,up:.1,lo:-.1,coef:1,dist:'cpk',cpk:0.8}, 9.9, 10.1, 'ng'],
  [{type:'dim',nom:10,up:.1,lo:-.1,coef:1,dist:'cpk',cpk:0.9}, 9.85, 10.15, 'warn'],
  [{type:'dim',nom:10,up:.1,lo:-.1,coef:1,dist:'uniform'}, 9.9, 10.1, 'ok'],
  [{type:'dim',nom:10,up:.1,lo:-.1,coef:1,dist:'normal'}, 9.95, 10.15, 'ng']
];
const strip = r => ({...r, contrib: r.contrib.map(c => ({wc:c.wc, var:c.var})), mc: r.mc ? {...r.mc, sorted: undefined} : null});
const AD = {items: [C1[0][0], C1[0][1], {type:'dim',nom:29.5,up:.05,lo:-.05,coef:-1,dist:'cpk',cpk:1.33,shift:0.01},
  {type:'pos',t:.06,mmc:false,coef:1,dist:'disc'}, {type:'float',hnom:6.2,hup:.02,hlo:0,fnom:6.15,fup:0,flo:-.02,coef:1}], spec:[{min:0.2, max:0.8}]};
const A2 = {vecs: V2, phi: 30, tx: 1, ty: -2, spec: [{min: 0.3, max: 1.1}, {min: 1.5, max: 2.8}]};
const alloc = [];
for (const [mode, data] of [['1d', AD], ['2d', A2]]) for (const target of [{type:'wc'}, {type:'cpk', cpk:1.33}]) {
  const a = E.allocate(mode, data, target);
  const scaled = a.uniform && a.uniform.k !== null ? E.scaleData(mode, data, a.vars, a.uniform.k).data : null;
  alloc.push({mode, target, k: a.uniform ? a.uniform.k : null, data, scaled,
              single: a.single.map(s => ({k: s.k, scaled: s.k !== null && !s.cap ? E.scaleData(mode, data, [{i: s.i, part: s.part}], s.k).data : null}))});
}
const HOLES = [
  {name:'公表例 浮動', d:{kind:'float', a:{nom:.28, up:0, lo:0, t:.03, mmc:false}, b:{nom:.28, up:0, lo:0, t:.03, mmc:false}, f:{nom:.25, up:0, lo:0}}},
  {name:'公表例 固定', d:{kind:'fixed', a:{nom:.28, up:.01, lo:0, t:.0125, mmc:true}, b:{t:.0125}, f:{nom:.25, up:.005, lo:-.005}}},
  {name:'浮動 穴Aがボルトより細い', d:{kind:'float', a:{nom:10, up:0, lo:0, t:0, mmc:false}, b:{nom:11, up:0, lo:0, t:0, mmc:false}, f:{nom:10.1, up:0, lo:0}}},
  {name:'浮動 穴Bの最小径がボルトの最大径より細い', d:{kind:'float', a:{nom:11, up:.1, lo:0, t:.2, mmc:true}, b:{nom:10, up:.3, lo:0, t:.1, mmc:true}, f:{nom:10.05, up:0, lo:-.1}}},
  {name:'固定 穴Aがボルトより細い', d:{kind:'fixed', a:{nom:10, up:0, lo:0, t:0, mmc:false}, b:{t:0}, f:{nom:10.1, up:0, lo:0}}}
];
{
  const r = E.makeRng(11), u = (a, b) => a + (b - a) * r(), q = v => Math.round(v * 1000) / 1000;
  for (let k = 0; k < 16; k++) {
    const hole = () => ({nom: q(u(5, 12)), up: q(u(0, .3)), lo: q(u(-.1, 0)), t: q(u(0, .8)), mmc: r() < .5});
    const a = hole(), b = k % 2 ? {t: q(u(0, .5))} : hole();
    const f = {nom: q(Math.min(a.nom, b.nom || a.nom) - u(.1, 1.2)), up: q(u(-.05, .05)), lo: q(u(-.3, -.05))};
    HOLES.push({name: `乱数 ${k + 1}`, d: {kind: k % 2 ? 'fixed' : 'float', a, b, f}});
  }
}
const FITS = [];
{
  const r = E.makeRng(21), u = (a, b) => a + (b - a) * r();
  HOLES.slice(2).forEach(h => {
    const L = E.holeLimits(h.d);
    FITS.push({d: h.d, s: E.holeWorstView(h.d), worst: true});
    for (let k = 0; k < 6; k++) {
      const s = {da: u(L.a.min, L.a.max), db: L.b ? u(L.b.min, L.b.max) : null, f: u(L.f.min, L.f.max),
                 ax: u(-.5, .5), ay: u(-.5, .5), bx: u(-.5, .5), by: u(-.5, .5)};
      FITS.push({d: h.d, s});
    }
  });
  FITS.forEach(x => x.r = E.holeFit(x.d, x.s));
}
const out = {
  d1: C1.map(items => ({items, res: strip(E.analyze1D(items, {n: 400000, seed: 3, smin: null, smax: null}))})),
  d2: (() => { const opt = {n: 400000, seed: 3, phi: 30, tx: 1, ty: -2, spec: [{}, {}]}; const r = E.analyze2D(V2, opt);
               return {vecs: V2, opt, outs: r.outs.map(strip), sens: r.sens}; })(),
  judge: J.map(([it, lo, hi, exp]) => ({exp, got: E.analyze1D([it], {n: 200000, seed: 5, smin: lo, smax: hi}).verdict})),
  alloc,
  fits: FITS,
  holes: HOLES.map(h => ({...h, r: E.holeCalc(h.d)}))
};
fs.writeFileSync(__dirname + '/out.json', JSON.stringify(out));
console.log('tests/out.json を書き出し');
