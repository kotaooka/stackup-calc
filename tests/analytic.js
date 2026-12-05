'use strict';
const E = require('../src/engine.js');

let n = 0; const fails = [];
function close(name, got, exp, tol) {
  n++;
  if (!(Math.abs(got - exp) <= tol)) fails.push(`${name}: 計算 ${got} / 正解 ${exp}（許容 ±${tol}）`);
}
function mcPpm(name, gotPpm, p, N) {
  const se = Math.sqrt(p * (1 - p) / N) * 1e6;
  close(name, gotPpm, p * 1e6, Math.max(5 * se, 1e-9));
}
const N = 400000;
const dim = (h, coef, dist) => ({ type: 'dim', nom: 0, up: h, lo: -h, coef, dist });

{
  const hs = [0.10, 0.05, 0.05, 0.04], coefs = [1, -1, -1, -1];
  const items = hs.map((h, i) => dim(h, coefs[i], 'normal'));
  const sd = Math.sqrt(hs.reduce((s, h) => s + (h / 3) ** 2, 0));
  const tails = [[3, 2699.796, 1.0], [4, 63.342, 4 / 3], [5, 0.573, 5 / 3]];
  for (const [k, ppm, cpk] of tails) {
    const r = E.analyze1D(items, { n: N, seed: 11, smin: -k * sd, smax: k * sd });
    close(`正規の和 σ`, r.sd, sd, 1e-15);
    close(`正規の和 ワーストケース半幅`, r.wcHalf, 0.24, 1e-15);
    close(`正規の和 RSS 半幅`, r.rssHalf, Math.sqrt(hs.reduce((s, h) => s + h * h, 0)), 1e-15);
    close(`正規の和 補正 RSS（×1.5）上限`, r.bdMax, 1.5 * r.rssHalf, 1e-15);
    close(`正規の和 ±${k}σ 出力の Cpk`, r.cpk, cpk, 1e-12);
    close(`正規の和 ±${k}σ 正規近似の規格外れ率`, r.ppmNormal, ppm, 0.3);
    mcPpm(`正規の和 ±${k}σ モンテカルロの規格外れ率`, r.mc.ppm, ppm / 1e6, N);
    close(`正規の和 モンテカルロの σ`, r.mc.sd, sd, 5 * sd / Math.sqrt(2 * (N - 1)));
  }
}

function irwinHallCdf(t, m) {
  if (t <= 0) return 0;
  if (t >= m) return 1;
  let s = 0, c = 1, f = 1;
  for (let j = 1; j <= m; j++) f *= j;
  for (let j = 0; j <= Math.floor(t); j++) { s += (j % 2 ? -1 : 1) * c * (t - j) ** m; c = c * (m - j) / (j + 1); }
  return s / f;
}
for (const m of [2, 3, 4, 6]) {
  const items = Array.from({ length: m }, () => dim(1, 1, 'uniform'));
  for (const frac of [0.5, 0.8]) {
    const lim = frac * m;
    const p = 2 * (1 - irwinHallCdf((lim + m) / 2, m));
    const r = E.analyze1D(items, { n: N, seed: 7, smin: -lim, smax: lim });
    close(`一様 ${m} 個の和 ワーストケース半幅`, r.wcHalf, m, 1e-15);
    close(`一様 ${m} 個の和 σ（= √(m/3)）`, r.sd, Math.sqrt(m / 3), 1e-15);
    mcPpm(`一様 ${m} 個の和 規格 ±${lim} のモンテカルロの規格外れ率`, r.mc.ppm, p, N);
  }
}
{
  const r = E.analyze1D([dim(1, 1, 'uniform'), dim(1, -1, 'uniform')], { n: N, seed: 5, smin: -1, smax: 1 });
  mcPpm('一様 2 個の差 P(|S| > 1) = 0.25', r.mc.ppm, 0.25, N);
}

for (const a of [0.5, 0.8, 0.95]) {
  const h = 0.2, p = (h - a * h) ** 2 / h ** 2;
  const r = E.analyze1D([dim(h, 1, 'tri')], { n: N, seed: 9, smin: -a * h, smax: a * h });
  close(`三角分布 σ（= h/√6）`, r.sd, h / Math.sqrt(6), 1e-15);
  mcPpm(`三角分布 規格 ±${a}h のモンテカルロの規格外れ率`, r.mc.ppm, p, N);
}

for (const [cpk, s] of [[1.33, 0], [1.67, 0.01], [1.0, -0.02]]) {
  const it = { type: 'dim', nom: 10, up: 0.05, lo: -0.05, coef: 1, dist: 'cpk', cpk, shift: s };
  const r = E.analyze1D([it], { n: 0, smin: 9.95, smax: 10.05 });
  close(`Cpk ${cpk}・ずれ ${s} 出力の Cpk`, r.cpk, cpk, 1e-12);
  close(`Cpk ${cpk}・ずれ ${s} σ`, r.sd, (0.05 - Math.abs(s)) / (3 * cpk), 1e-15);
}

if (fails.length) {
  console.log(`${n} 項目中 ${fails.length} 項目不一致`);
  for (const f of fails) console.log('  ✗ ' + f);
  process.exit(1);
}
console.log(`${n} 項目すべて解析解と一致`);
