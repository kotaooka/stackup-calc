const KEY = 'stackup-calc-v2', KEY_OLD = 'stackup-calc-v1', KEY_CASES = 'stackup-calc-cases';
const $ = id => document.getElementById(id);
const T = I18N.t;
const numL = n => I18N.lang === 'en' ? String(n) : n.toLocaleString('ja-JP');
const SVGNS = 'http://www.w3.org/2000/svg';
const fmt = v => (Math.abs(v) < 5e-10 ? 0 : v).toFixed(3);
const fmtT = v => String(+(+v).toFixed(4));
const sgn = v => (v >= 0 ? '+' : '−') + fmtT(Math.abs(v));
const fmtCpk = v => v === null || v === undefined ? '—' : isFinite(v) ? v.toFixed(2) : (v > 0 ? '∞' : '−∞');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const isNum = v => typeof v === 'number' && isFinite(v);
const clone = o => JSON.parse(JSON.stringify(o));
let drag = null;
let pal = null;
let sel = null;
const FIG = {};

const SAMPLE1 = {
  items: [
    {type:'dim',  name:T('ハウジング内幅'), nom:50,  up:0.10, lo:-0.10, coef:1,  dist:'normal'},
    {type:'dim',  name:T('部品A幅'),       nom:20,  up:0.05, lo:-0.05, coef:-1, dist:'normal'},
    {type:'dim',  name:T('部品B幅'),       nom:20,  up:0.05, lo:-0.05, coef:-1, dist:'normal'},
    {type:'dim',  name:T('スペーサ 厚さ'),   nom:9.5, up:0.00, lo:-0.08, coef:-1, dist:'cpk', cpk:1.33, shift:0},
    {type:'pos',  name:T('取付穴の位置度'),  t:0.1, mmc:true, sup:0.1, slo:0, coef:1, dist:'disc'},
    {type:'float',name:T('締結の遊び'),      hnom:6.2, hup:0.05, hlo:0, fnom:6, fup:0, flo:-0.05, coef:1, dist:'uniform'}
  ],
  spec: [{min:0.15, max:0.95}]
};
const SAMPLE2 = {
  vecs: [
    {name:T('ブラケット'),   ln:100,  lup:0.10, llo:-0.10, an:0,  aup:0.10, alo:-0.10, rel:false, dist:'normal'},
    {name:T('アーム'),       ln:50,   lup:0.05, llo:-0.05, an:90, aup:0.20, alo:-0.20, rel:true,  dist:'normal'},
    {name:T('パネル'),       ln:99.5, lup:0.10, llo:-0.10, an:90, aup:0.10, alo:-0.10, rel:true,  dist:'normal'},
    {name:T('パネル端'),     ln:49.8, lup:0.05, llo:-0.05, an:90, aup:0.10, alo:-0.10, rel:true,  dist:'normal'}
  ],
  phi: 0, tx: 0, ty: 0, names: [T('すき間'), T('段差')],
  spec: [{min:0.2, max:0.8}, {min:-0.3, max:0.7}]
};
const SAMPLE3 = {
  kind: 'float',
  a: {nom:6.6, up:0.2, lo:0, t:0.5, mmc:true, th:5},
  b: {nom:6.6, up:0.2, lo:0, t:0.5, mmc:true, th:5},
  f: {nom:6, up:0, lo:-0.1},
  view: {worst:true, mag:10, sep:true}
};
const DEF = {
  dim:   {nom:10, up:0.1, lo:-0.1, dist:'normal'},
  prof:  {t:0.1, dist:'normal'},
  pos:   {t:0.1, mmc:false, sup:0.1, slo:0, dist:'disc'},
  float: {hnom:6.6, hup:0.1, hlo:0, fnom:6, fup:0, flo:-0.1, dist:'uniform'}
};
const NUMKEYS = {dim:['nom','up','lo'], prof:['t'], pos:['t','sup','slo'], float:['hnom','hup','hlo','fnom','fup','flo']};
const TYPE_NAME = {dim:T('寸法'), prof:T('輪郭度など'), pos:T('位置度'), float:T('組付けの遊び')};
const DISTS = {
  dim:   [['normal',T('正規（±3σ）')],['uniform',T('一様')],['tri',T('三角')],['cpk',T('Cpk指定')],['meas',T('実測（平均・σ）')]],
  prof:  [['normal',T('正規（±3σ）')],['uniform',T('一様')],['tri',T('三角')],['cpk',T('Cpk指定')]],
  pos:   [['disc',T('円内一様')],['normal',T('正規（±3σ）')]],
  float: [['uniform',T('一様')]],
  vec:   [['normal',T('正規（±3σ）')],['uniform',T('一様')],['tri',T('三角')],['cpk',T('Cpk指定')]]
};
const DIST_NAME = Object.fromEntries(Object.values(DISTS).flat());
const MC_N = [0, 10000, 100000, 1000000];

const N = v => isNum(v) ? v : (typeof v === 'string' && v.trim() !== '' && isFinite(+v) ? +v : null);
const S = (v, max = 60) => typeof v === 'string' ? v.slice(0, max) : '';
function sanItem(o){
  if (!o || typeof o !== 'object' || !TYPE_NAME[o.type]) return null;
  const it = {type: o.type, name: S(o.name), coef: N(o.coef) ?? 1};
  for (const k of NUMKEYS[o.type]) it[k] = k in o ? N(o[k]) : DEF[o.type][k];
  if (o.type === 'pos') it.mmc = !!o.mmc;
  it.dist = DISTS[o.type].some(([k]) => k === o.dist) ? o.dist : DEF[o.type].dist;
  for (const k of ['cpk', 'shift', 'mean', 'sd']) if (k in o) it[k] = N(o[k]);
  return it;
}
function sanVec(o){
  if (!o || typeof o !== 'object') return null;
  const v = {name: S(o.name), rel: !!o.rel};
  for (const k of ['ln','lup','llo','an','aup','alo']) v[k] = N(o[k]);
  v.dist = DISTS.vec.some(([k]) => k === o.dist) ? o.dist : 'normal';
  if ('cpk' in o) v.cpk = N(o.cpk);
  return v;
}
const sanSpec = (a, n) => Array.from({length: n}, (_, i) => { const s = (Array.isArray(a) && a[i]) || {}; return {min: N(s.min), max: N(s.max)}; });
function sanHole(o){
  const g = (src, keys, def) => Object.fromEntries(keys.map(k => [k, src && typeof src === 'object' && k in src ? N(src[k]) : def[k]]));
  const h = {kind: o.kind === 'fixed' ? 'fixed' : 'float'};
  for (const k of ['a', 'b']) h[k] = {...g(o[k], ['nom','up','lo','t','th'], SAMPLE3[k]), mmc: !!(o[k] && o[k].mmc)};
  h.f = g(o.f, ['nom','up','lo'], SAMPLE3.f);
  const v = o.view && typeof o.view === 'object' ? o.view : {};
  h.view = {worst: v.worst !== false, mag: [1, 5, 10].includes(v.mag) ? v.mag : 10, sep: v.sep !== false};
  if (!h.view.worst) for (const k of ['da','db','f','ax','ay','bx','by']) h.view[k] = N(v[k]);
  return h;
}
function freshState(){
  return {mode:'1d', n:100000, d1: clone(SAMPLE1), d2: clone(SAMPLE2), d3: clone(SAMPLE3), alloc: {type:'cpk', cpk:1.33}};
}
const fromV1 = d => ({mode:'1d', d1: {items: (d.rows || []).map(r => ({type:'dim', name:r.name, nom:r.nom, up:r.up, lo:r.lo, coef:r.dir, dist:'normal'})), spec:[{min:d.smin, max:d.smax}]}});
function sanitize(d){
  const f = freshState();
  if (!d || typeof d !== 'object') return {state: f, dropped: 0};
  if (Array.isArray(d.rows)) d = fromV1(d);
  let dropped = 0;
  const st = {mode: ['2d', 'hole'].includes(d.mode) ? d.mode : '1d', n: MC_N.includes(d.n) ? d.n : 100000, d1: f.d1, d2: f.d2, d3: f.d3, alloc: f.alloc};
  if (d.d3 && typeof d.d3 === 'object') st.d3 = sanHole(d.d3);
  if (d.d1 && typeof d.d1 === 'object') {
    const its = (Array.isArray(d.d1.items) ? d.d1.items : []).map(sanItem);
    dropped += its.filter(x => !x).length;
    st.d1 = {items: its.filter(Boolean), spec: sanSpec(d.d1.spec, 1)};
  }
  if (d.d2 && typeof d.d2 === 'object') {
    const vs = (Array.isArray(d.d2.vecs) ? d.d2.vecs : []).map(sanVec);
    dropped += vs.filter(x => !x).length;
    const nm = Array.isArray(d.d2.names) ? d.d2.names : [];
    st.d2 = {vecs: vs.filter(Boolean), phi: N(d.d2.phi) ?? 0, tx: N(d.d2.tx) ?? 0, ty: N(d.d2.ty) ?? 0,
             names: [S(nm[0], 20) || T('すき間'), S(nm[1], 20) || T('段差')], spec: sanSpec(d.d2.spec, 2)};
  }
  if (d.alloc && typeof d.alloc === 'object') st.alloc = {type: d.alloc.type === 'wc' ? 'wc' : 'cpk', cpk: N(d.alloc.cpk) > 0 ? N(d.alloc.cpk) : 1.33};
  return {state: st, dropped};
}
function load(){
  try {
    const s = localStorage.getItem(KEY);
    if (s) return sanitize(JSON.parse(s));
    const o = localStorage.getItem(KEY_OLD);
    if (o) return sanitize(JSON.parse(o));
  } catch(e) { return {state: freshState(), dropped: 0, broken: true}; }
  return {state: freshState(), dropped: 0};
}
function save(){ try { localStorage.setItem(KEY, JSON.stringify(state)); } catch(e) {} }
const L0 = load();
let state = L0.state;

function sanCase(c){
  if (!c || typeof c !== 'object') return null;
  const mode = c.mode === '2d' ? '2d' : '1d';
  const st = sanitize({mode, [mode === '1d' ? 'd1' : 'd2']: c.data}).state;
  return {name: S(c.name, 40) || T('ケース'), saved: S(c.saved, 40), mode, data: mode === '1d' ? st.d1 : st.d2};
}
function loadCases(){ try { const a = JSON.parse(localStorage.getItem(KEY_CASES) || '[]'); return Array.isArray(a) ? a.map(sanCase).filter(Boolean) : []; } catch(e) { return []; } }
function saveCases(){ try { localStorage.setItem(KEY_CASES, JSON.stringify(cases)); } catch(e) {} }
let cases = loadCases();

const snap = () => JSON.stringify({mode: state.mode, n: state.n, d1: state.d1, d2: state.d2, d3: state.d3, alloc: state.alloc});
let hist = [], hpos = -1, commitTimer = null;
function updUndo(){ $('undo').disabled = hpos <= 0 && !commitTimer; $('redo').disabled = hpos >= hist.length - 1; }
function commit(){
  clearTimeout(commitTimer); commitTimer = null;
  const j = snap();
  if (hist[hpos] !== j) {
    hist = hist.slice(0, hpos + 1); hist.push(j);
    if (hist.length > 200) hist.shift();
    hpos = hist.length - 1;
  }
  updUndo();
}
function commitLater(){ clearTimeout(commitTimer); commitTimer = setTimeout(commit, 600); updUndo(); }
function restore(j){ state = sanitize(JSON.parse(j)).state; sel = null; save(); renderInputs(); calc(); }
function undo(){ if (commitTimer) commit(); if (hpos > 0) { hpos--; restore(hist[hpos]); } updUndo(); }
function redo(){ if (hpos < hist.length - 1) { hpos++; restore(hist[hpos]); } updUndo(); }
$('undo').onclick = undo; $('redo').onclick = redo;
document.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey)) return;
  const t = e.target;
  if (t && ((t.tagName === 'INPUT' && t.type !== 'checkbox') || t.tagName === 'TEXTAREA')) return;
  const k = e.key.toLowerCase();
  if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
  else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redo(); }
});
function notice(msg){ $('noticeText').textContent = msg; $('notice').classList.add('on'); }
$('noticeClose').onclick = () => $('notice').classList.remove('on');

const numF = (k, label, v, extra = '', cls = '') =>
  `<label class="fld ${cls}"><span>${label}</span><input type="number" step="any" data-k="${k}" value="${v ?? ''}" ${extra}></label>`;
const distSel = (kind, v) =>
  `<label class="fld"><span>${T('分布')}</span><select data-k="dist" data-rebuild>${DISTS[kind].map(([k, t]) => `<option value="${k}"${k === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;

function itemHTML(it, i){
  const typeSel = `<label class="fld"><span>${T('種類')}</span><select data-k="type" data-rebuild>${Object.entries(TYPE_NAME).map(([k, t]) => `<option value="${k}"${k === it.type ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
  let b = '';
  if (it.type === 'dim') {
    b += numF('nom', T('基準寸法'), it.nom) + numF('up', T('上の許容差'), it.up) + numF('lo', T('下の許容差'), it.lo);
  } else if (it.type === 'prof') {
    b += numF('t', T('公差値t'), it.t, 'min="0"');
  } else if (it.type === 'pos') {
    b += numF('t', T('位置度φt'), it.t, 'min="0"');
    b += `<label class="chk"><input type="checkbox" data-k="mmc" data-rebuild${it.mmc ? ' checked' : ''}> ${T('Ⓜ（最大実体公差方式）')}</label>`;
    if (it.mmc) b += numF('sup', T('サイズの上の許容差'), it.sup, '', 'nl') + numF('slo', T('サイズの下の許容差'), it.slo);
  } else if (it.type === 'float') {
    b += numF('hnom', T('穴 基準寸法'), it.hnom) + numF('hup', T('穴 上の許容差'), it.hup) + numF('hlo', T('穴 下の許容差'), it.hlo);
    b += numF('fnom', T('軸・ボルト 基準寸法'), it.fnom, '', 'nl') + numF('fup', T('軸 上の許容差'), it.fup) + numF('flo', T('軸 下の許容差'), it.flo);
  }
  if (it.dist === 'cpk') b += numF('cpk', 'Cpk', it.cpk, 'min="0.01"', it.type === 'dim' ? 'nl' : '') + numF('shift', T('平均のずれ'), it.shift ?? 0);
  if (it.dist === 'meas') b += numF('mean', T('実測の平均'), it.mean, '', 'nl') + numF('sd', T('実測のσ'), it.sd, 'min="0"');
  b += `<div class="err1"></div>`;
  return `<div class="it${i === sel ? ' sel' : ''}" data-i="${i}">
    <div class="it-h">
      <label class="fld fld-name"><span>${T('名称')}</span><input type="text" data-k="name" value="${esc(it.name)}" placeholder="${T('項目{0}', i + 1)}"></label>
      ${typeSel}
      ${numF('coef', T('係数'), it.coef)}
      ${distSel(it.type, it.dist)}
      <button class="x" title="${T('この項目を削除')}" aria-label="${T('この項目を削除')}" data-del>✕</button>
    </div>
    <div class="it-b">${b}</div></div>`;
}
function vecHTML(v, i){
  return `<div class="it" data-i="${i}">
    <div class="it-h">
      <label class="fld fld-name"><span>${T('名称')}</span><input type="text" data-k="name" value="${esc(v.name)}" placeholder="${T('ベクトル{0}', i + 1)}"></label>
      <label class="fld"><span>${T('角度の基準')}</span><select data-k="rel"><option value="0"${v.rel ? '' : ' selected'}>${T('x軸から')}</option><option value="1"${v.rel ? ' selected' : ''}>${T('前から')}</option></select></label>
      ${v.dist === 'cpk' ? numF('cpk', 'Cpk', v.cpk, 'min="0.01"') : '<span></span>'}
      ${distSel('vec', v.dist)}
      <button class="x" title="${T('このベクトルを削除')}" aria-label="${T('このベクトルを削除')}" data-del>✕</button>
    </div>
    <div class="it-b">
      ${numF('ln', T('長さmm'), v.ln)}${numF('lup', T('長さ 上の許容差'), v.lup)}${numF('llo', T('長さ 下の許容差'), v.llo)}
      ${numF('an', T('角度 °'), v.an, '', 'nl')}${numF('aup', T('角度 上の許容差'), v.aup)}${numF('alo', T('角度 下の許容差'), v.alo)}
      <div class="err1"></div>
    </div></div>`;
}
function renderInputs(){
  if (sel !== null && !(sel < state.d1.items.length)) sel = null;
  $('items').innerHTML = state.d1.items.map(itemHTML).join('');
  $('vecs').innerHTML = state.d2.vecs.map(vecHTML).join('');
  renderHoleInputs();
  renderSpec();
  syncSettings();
}
function outNames(mode = state.mode, d2 = state.d2){ return mode === '1d' ? [T('出力（すき間）')] : [d2.names[0] || T('出力1'), d2.names[1] || T('出力2')]; }
function specArr(){ return state.mode === '1d' ? state.d1.spec : state.d2.spec; }
function renderSpec(){
  const names = outNames();
  $('specBox').innerHTML = specArr().map((sp, o) =>
    `<div class="spec-o">${names.length > 1 ? `<div>${esc(names[o])}</div>` : ''}
     <div class="grid2"><div><label for="spec${o}min">${T('下限')}</label><input type="number" step="any" id="spec${o}min" data-o="${o}" data-s="min" value="${sp.min ?? ''}"></div>
     <div><label for="spec${o}max">${T('上限')}</label><input type="number" step="any" id="spec${o}max" data-o="${o}" data-s="max" value="${sp.max ?? ''}"></div></div></div>`).join('');
}
function syncSettings(){
  $('mcn').value = String(state.n);
  const set = (id, v) => { if (document.activeElement !== $(id)) $(id).value = v ?? ''; };
  set('phi', state.d2.phi); set('tx', state.d2.tx); set('ty', state.d2.ty);
  set('on0', state.d2.names[0]); set('on1', state.d2.names[1]);
  $('atype').value = state.alloc.type; set('acpk', state.alloc.cpk);
  $('acpkBox').style.visibility = state.alloc.type === 'wc' ? 'hidden' : 'visible';
  document.body.className = {'1d': 'm1d', '2d': 'm2d', hole: 'mhole'}[state.mode];
  $('tab1d').setAttribute('aria-selected', state.mode === '1d');
  $('tab2d').setAttribute('aria-selected', state.mode === '2d');
  $('tabh').setAttribute('aria-selected', state.mode === 'hole');
}
function syncInputs(){
  const fill = (box, arr) => box.querySelectorAll('.it').forEach(el => {
    const o = arr[+el.dataset.i]; if (!o) return;
    el.querySelectorAll('input[data-k]').forEach(inp => {
      if (document.activeElement === inp || inp.type === 'checkbox' || inp.type === 'text') return;
      inp.value = o[inp.dataset.k] ?? '';
    });
    el.querySelectorAll('select[data-k=rel]').forEach(s => s.value = o.rel ? '1' : '0');
    el.querySelectorAll('input[data-k=coef]').forEach(inp => { if (document.activeElement !== inp) inp.value = o.coef ?? ''; });
  });
  fill($('items'), state.d1.items); fill($('vecs'), state.d2.vecs);
  $('specBox').querySelectorAll('input').forEach(inp => {
    if (document.activeElement !== inp) inp.value = specArr()[+inp.dataset.o][inp.dataset.s] ?? '';
  });
}

function onInput(e, arr){
  const el = e.target, row = el.closest('.it'); if (!row || !el.dataset.k) return;
  const o = arr[+row.dataset.i], k = el.dataset.k;
  if (!o) return;
  if (el.type === 'checkbox') o[k] = el.checked;
  else if (el.type === 'number') o[k] = el.value === '' ? null : Number(el.value);
  else if (k === 'rel') o[k] = el.value === '1';
  else o[k] = el.value;
  if (k === 'type') {
    for (const [kk, vv] of Object.entries(DEF[o.type])) if (o[kk] === undefined || o[kk] === null || kk === 'dist') o[kk] = vv;
  }
  if (k === 'dist' && o.dist === 'cpk') { if (!isNum(o.cpk)) o.cpk = 1.33; if (!isNum(o.shift)) o.shift = 0; }
  if (k === 'dist' && o.dist === 'meas') { if (!isNum(o.mean)) o.mean = o.nom + (o.up + o.lo) / 2; if (!isNum(o.sd)) o.sd = (o.up - o.lo) / 6; }
  save();
  if (el.tagName === 'SELECT' || el.type === 'checkbox') commit(); else commitLater();
  if (el.hasAttribute('data-rebuild')) renderInputs();
  calc();
}
$('items').addEventListener('input', e => { if (e.target.type !== 'checkbox') onInput(e, state.d1.items); });
$('items').addEventListener('change', e => { if (e.target.type === 'checkbox') onInput(e, state.d1.items); });
$('vecs').addEventListener('input', e => onInput(e, state.d2.vecs));
$('items').addEventListener('focusin', e => { const row = e.target.closest('.it'); if (row && +row.dataset.i !== sel) setSel(+row.dataset.i, false); });
const onDel = (box, arr) => box.addEventListener('click', e => {
  if (!e.target.hasAttribute('data-del')) return;
  const i = +e.target.closest('.it').dataset.i;
  arr().splice(i, 1);
  if (box === $('items') && sel !== null) sel = sel === i ? null : sel > i ? sel - 1 : sel;
  commit(); save(); renderInputs(); calc();
});
onDel($('items'), () => state.d1.items); onDel($('vecs'), () => state.d2.vecs);
document.querySelectorAll('[data-add]').forEach(b => b.onclick = () => addItem(b.dataset.add, null));
$('addVec').onclick = () => { state.d2.vecs.push({name:'', ln:10, lup:0.05, llo:-0.05, an:0, aup:0.1, alo:-0.1, rel:true, dist:'normal'}); commit(); save(); renderInputs(); calc(); };
$('sample1').onclick = () => { state.d1 = clone(SAMPLE1); sel = null; commit(); save(); renderInputs(); calc(); };
$('sample2').onclick = () => { state.d2 = clone(SAMPLE2); commit(); save(); renderInputs(); calc(); };
$('clear1').onclick = () => { state.d1 = {items:[], spec:[{min:null, max:null}]}; sel = null; commit(); save(); renderInputs(); calc(); notice(T('寄与項目をすべて消しました。「元に戻す」で戻せます。')); };
$('clear2').onclick = () => { state.d2.vecs = []; commit(); save(); renderInputs(); calc(); notice(T('ベクトルをすべて消しました。「元に戻す」で戻せます。')); };
$('specBox').addEventListener('input', e => {
  const el = e.target; specArr()[+el.dataset.o][el.dataset.s] = el.value === '' ? null : Number(el.value); save(); commitLater(); calc();
});
['phi','tx','ty'].forEach(k => $(k).addEventListener('input', () => { state.d2[k] = $(k).value === '' ? 0 : Number($(k).value); save(); commitLater(); calc(); }));
['on0','on1'].forEach((k, o) => $(k).addEventListener('input', () => { state.d2.names[o] = $(k).value; save(); commitLater(); renderSpec(); calc(); }));
$('mcn').onchange = () => { state.n = Number($('mcn').value); save(); commit(); calc(); };
$('tab1d').onclick = () => { state.mode = '1d'; save(); commit(); syncSettings(); renderSpec(); calc(); };
$('tab2d').onclick = () => { state.mode = '2d'; save(); commit(); syncSettings(); renderSpec(); calc(); };
$('tabh').onclick = () => { state.mode = 'hole'; save(); commit(); syncSettings(); calc(); };
{
  const THEMES = ['auto', 'light', 'dark'], LABEL = {auto: T('表示：自動'), light: T('表示：ライト'), dark: T('表示：ダーク')};
  const THEME_KEY = 'qc-workbench-theme', OLD_THEME_KEY = 'stackup-calc-theme';
  const readTheme = () => {
    try {
      let t = localStorage.getItem(THEME_KEY);
      if (t == null) { t = localStorage.getItem(OLD_THEME_KEY); if (THEMES.includes(t)) localStorage.setItem(THEME_KEY, t); }
      return THEMES.includes(t) ? t : 'auto';
    } catch (e) { return 'auto'; }
  };
  let theme = readTheme();
  const applyTheme = t => {
    if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.dataset.theme = t;
    $('themeBtn').textContent = LABEL[t];
  };
  $('themeBtn').onclick = () => {
    theme = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
    try { localStorage.setItem(THEME_KEY, theme); } catch (e) { }
    applyTheme(theme);
  };
  window.addEventListener('storage', e => { if (e.key === THEME_KEY || e.key === null) { theme = readTheme(); applyTheme(theme); } });
  applyTheme(theme);
}
$('atype').onchange = () => { state.alloc.type = $('atype').value; save(); commit(); syncSettings(); renderAlloc(); };
$('acpk').addEventListener('input', () => { const v = Number($('acpk').value); if (v > 0) { state.alloc.cpk = v; save(); commitLater(); renderAlloc(); } });

function addItem(kind, target){
  const t = {pos:'dim', neg:'dim', posit:'pos'}[kind] || kind;
  const it = {type: t, name: '', coef: kind === 'neg' ? -1 : 1, ...clone(DEF[t])};
  let at;
  if (t === 'dim' && target) { it.coef = target.row === 'p' ? 1 : -1; at = insertDim(it, target.row, target.before); }
  else if (t === 'dim' && (kind === 'pos' || kind === 'neg')) at = insertDim(it, kind === 'pos' ? 'p' : 'n', null);
  else { state.d1.items.push(it); at = state.d1.items.length - 1; }
  commit(); save(); renderInputs(); calc(); setSel(at, true);
}
function insertDim(it, row, before){
  const arr = state.d1.items, toPos = row === 'p';
  let at;
  if (before !== null && before !== undefined) at = before;
  else {
    let lastI = -1;
    arr.forEach((o, k) => { if (o.type === 'dim' && ((o.coef ?? 1) >= 0) === toPos) lastI = k; });
    at = lastI >= 0 ? lastI + 1 : arr.length;
  }
  arr.splice(at, 0, it);
  return at;
}
function setSel(i, scroll){
  sel = i;
  document.querySelectorAll('#items .it').forEach(el => el.classList.toggle('sel', +el.dataset.i === i));
  if (scroll) {
    const el = document.querySelector(`#items .it[data-i="${i}"]`);
    if (el) { el.scrollIntoView({block: 'nearest', behavior: 'smooth'}); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
  }
  redrawBlocks();
}

function checkItem(it){
  const bad = ['coef', ...NUMKEYS[it.type]].filter(k => !(it.type === 'pos' && !it.mmc && (k === 'sup' || k === 'slo')) && !isNum(it[k]));
  if (it.dist === 'cpk') { if (!(it.cpk > 0)) bad.push('cpk'); if (it.shift !== undefined && it.shift !== null && !isNum(it.shift)) bad.push('shift'); }
  if (it.dist === 'meas') { if (!isNum(it.mean)) bad.push('mean'); if (!(it.sd >= 0)) bad.push('sd'); }
  if (bad.length) return {bad, msg:T('数値が未入力または不正')};
  if (it.type === 'dim' && it.up < it.lo) return {bad:['up'], msg:T('上の許容差が下の許容差より小さい')};
  if ((it.type === 'prof' || it.type === 'pos') && it.t < 0) return {bad:['t'], msg:T('公差値が負')};
  if (it.type === 'pos' && it.mmc && it.sup < it.slo) return {bad:['sup'], msg:T('サイズの上の許容差が下より小さい')};
  if (it.type === 'float' && (it.hup < it.hlo || it.fup < it.flo)) return {bad:['hup','fup'], msg:T('上の許容差が下の許容差より小さい')};
  if (it.dist === 'cpk' && it.shift) {
    const h = it.type === 'dim' ? (it.up - it.lo) / 2 : it.t / 2;
    if (Math.abs(it.shift) >= h) return {bad:['shift'], msg:T('平均のずれが公差の半幅以上（Cpkが定義できない）')};
  }
  return null;
}
function checkVec(v){
  const bad = ['ln','lup','llo','an','aup','alo'].filter(k => !isNum(v[k]));
  if (v.dist === 'cpk' && !(v.cpk > 0)) bad.push('cpk');
  if (bad.length) return {bad, msg:T('数値が未入力または不正')};
  if (v.lup < v.llo) return {bad:['lup'], msg:T('長さの上の許容差が下より小さい')};
  if (v.aup < v.alo) return {bad:['aup'], msg:T('角度の上の許容差が下より小さい')};
  return null;
}
function markRows(box, arr, check){
  box.querySelectorAll('.it').forEach(el => {
    const o = arr[+el.dataset.i], c = o ? check(o) : null;
    el.querySelectorAll('input[data-k]').forEach(inp => inp.classList.toggle('bad', !!c && c.bad.includes(inp.dataset.k)));
    el.querySelector('.err1').textContent = c ? c.msg : '';
  });
}
function prepare(mode, data){
  if (mode === '1d') {
    const ok = [], errs = [];
    data.items.forEach((it, i) => (checkItem(it) ? errs : ok).push(i));
    const items = ok.map(i => ({...data.items[i], shift: data.items[i].shift || 0, name: data.items[i].name || T('項目{0}', i + 1), idx: i}));
    const sp = data.spec[0];
    return {mode, items, errs, empty: !items.length, spec: data.spec, opt: {smin: sp.min, smax: sp.max}};
  }
  const ok = [], errs = [];
  data.vecs.forEach((v, i) => (checkVec(v) ? errs : ok).push(i));
  const vecs = ok.map(i => ({...data.vecs[i], name: data.vecs[i].name || T('ベクトル{0}', i + 1), idx: i}));
  return {mode, vecs, errs, empty: !vecs.length, spec: data.spec, names: data.names,
          opt: {phi: data.phi || 0, tx: data.tx || 0, ty: data.ty || 0, spec: data.spec}};
}
function compute(p, n){
  if (p.mode === '1d') return {outs: [analyze1D(p.items, {...p.opt, n, seed: 1})]};
  return analyze2D(p.vecs, {...p.opt, n, seed: 1});
}

const WORKER_MAIN = `
self.onmessage = e => {
  const m = e.data;
  try {
    const r = m.mode === '1d' ? {outs: [analyze1D(m.items, Object.assign({}, m.opt, {n: m.n, seed: 1}))]}
                              : analyze2D(m.vecs, Object.assign({}, m.opt, {n: m.n, seed: 1}));
    self.postMessage({id: m.id, r});
  } catch (err) { self.postMessage({id: m.id, error: String(err)}); }
};`;
let worker = null, jobs = {}, jobId = 0;
function initWorker(){
  try {
    const src = $('engine-src').textContent + '\n' + WORKER_MAIN;
    worker = new Worker(URL.createObjectURL(new Blob([src], {type: 'text/javascript'})));
    worker.onmessage = e => { const j = jobs[e.data.id]; delete jobs[e.data.id]; if (j) j.cb(e.data); };
    worker.onerror = e => { if (e.preventDefault) e.preventDefault(); worker = null; const js = jobs; jobs = {}; Object.values(js).forEach(runSync); };
  } catch(e) { worker = null; }
}
function runSync(j){ setTimeout(() => { try { j.cb({r: compute(j.msg, j.msg.n)}); } catch(err) { j.cb({error: String(err)}); } }, 0); }
function runJob(msg, cb){
  const j = {msg, cb};
  if (worker) { const id = ++jobId; jobs[id] = j; worker.postMessage({...msg, id}); } else runSync(j);
}

let last = null, mainId = 0, mcTimer = null;
function calc(){
  if (state.mode === 'hole') { renderHole(); return; }
  try {
    const data = state.mode === '1d' ? state.d1 : state.d2;
    if (state.mode === '1d') markRows($('items'), state.d1.items, checkItem); else markRows($('vecs'), state.d2.vecs, checkVec);
    const p = prepare(state.mode, data);
    $('rowErr').textContent = p.errs.length ? T('{0}行目は入力に不備があるため計算から外しています', p.errs.map(i => i + 1).reduce((x, y) => T('{0}・{1}', x, y))) : '';
    const names = outNames();
    $('dfigT0').textContent = T('{0}の分布と規格', names[0]);
    $('dfigT1').textContent = T('{0}の分布と規格', names[1] || '');
    if (p.empty) { clearOut(); return; }
    last = {p, res: compute(p, 0), pending: state.n > 0};
    renderResults(); renderFigs(); renderContrib();
    if (!drag) { renderAlloc(); renderCases(); }
    scheduleMC();
  } catch(err) {
    $('rowErr').textContent = T('計算できなかった：{0}', err.message);
  }
}
function scheduleMC(){
  clearTimeout(mcTimer);
  if (!(state.n > 0) || !last) return;
  const p = last.p, n = drag ? Math.min(state.n, 20000) : state.n, id = ++mainId;
  mcTimer = setTimeout(() => runJob({mode: p.mode, items: p.items, vecs: p.vecs, opt: p.opt, n}, m => {
    if (id !== mainId || !last || last.p !== p || m.error) return;
    last.res = m.r; last.pending = false;
    renderResults(); renderFigs();
    if (!drag) renderCases();
  }), drag ? 40 : 250);
}
function clearOut(){
  last = null;
  ['resBox','blockFig','vecFig','distFig0','distFig1','contrib','legend','allocBox'].forEach(id => $(id).innerHTML = '');
  renderCases();
}
function figW(id){ return Math.max(320, Math.min(640, $(id).clientWidth || 640)); }
function renderFigs(){
  if (!last) return;
  const outs = last.res.outs, p = last.p;
  const fz = key => drag && drag.kind === 'spec' && drag.fig === key ? drag.frz : null;
  if (p.mode === '1d') {
    redrawBlocks();
    const sp = state.d1.spec[0];
    $('distFig0').innerHTML = drawDist(outs[0], sp.min, sp.max, figW('distFig0'), 'dist0', fz('dist0'));
  } else {
    $('vecFig').innerHTML = drawVec(p.vecs, state.d2, figW('vecFig'), drag && drag.kind === 'tip' ? drag.frz : null);
    [0, 1].forEach(o => $('distFig' + o).innerHTML = drawDist(outs[o], state.d2.spec[o].min, state.d2.spec[o].max, figW('distFig' + o), 'dist' + o, fz('dist' + o)));
  }
}
function redrawBlocks(){
  if (!last || last.p.mode !== '1d') return;
  const w = Math.max(320, Math.min(1000, $('blockFig').clientWidth || 640));
  $('blockFig').innerHTML = drawBlocks(last.p.items, last.res.outs[0], w);
}

const ppmText = (p, n) => p === null || p === undefined ? '—'
  : p === 0 ? (n ? T('0（{0}回中）', numL(n)) : '0')
  : p < 1 ? T('1 ppm未満') : `${numL(Math.round(p))} ppm`;
const VERDICT = {
  ok: T('合格：全部品が公差内なら、ワーストケースでも規格内'),
  warn: T('条件付き：統計では規格内。ワーストケースでは規格外、または公差外れの部品を含む'),
  ng: T('不合格：統計でも規格外')
};
function renderResults(){
  const outs = last.res.outs, names = outNames(), pend = last.pending;
  const PEND = `<span class="pending">${T('計算中…')}</span>`;
  const col = f => outs.map(f).map(v => `<td>${v}</td>`).join('');
  const rng = (a, b) => T('{0} 〜 {1}', fmt(a), fmt(b));
  const rows = [
    [T('基準値 / 中心値'), o => `${fmt(o.nom)} / ${fmt(o.center)}`],
    [T('ワーストケース'), o => `${rng(o.wcMin, o.wcMax)}<span class="sub">${T('（±{0}）', fmt(o.wcHalf))}</span>`, 'big'],
    [T('統計 ±3σ'), o => `${rng(o.stMin, o.stMax)}<span class="sub">${T('（平均{0}、σ {1}）', fmt(o.mean), o.sd.toFixed(4))}</span>`, 'big'],
    [T('出力のCpk（正規近似）'), o => fmtCpk(o.cpk)],
    [T('補正RSS ×1.5'), o => rng(o.bdMin, o.bdMax)],
    [T('モンテカルロ99.73%'), o => pend ? PEND : o.mc ? `${rng(o.mc.lo, o.mc.hi)}<span class="sub">${T('（σ {0}）', o.mc.sd.toFixed(4))}</span>` : '—', 'big'],
    [T('規格外れ率MC / 正規近似'), o => `${pend ? PEND : o.mc ? ppmText(o.mc.ppm, o.mc.ppm === 0 ? o.mc.n : 0) : '—'}<span class="sub"> / ${ppmText(o.ppmNormal)}</span>`]
  ];
  let h = `<table class="res"><thead><tr><th class="k"></th>${names.map(n => `<th>${esc(n)}</th>`).join('')}</tr></thead><tbody>`;
  h += rows.map(([k, f, cls]) => `<tr${cls ? ` class="${cls}"` : ''}><td class="k">${k}</td>${col(f)}</tr>`).join('');
  h += '</tbody></table>';
  outs.forEach((o, i) => {
    if (o.verdict) h += `<div class="verdict ${o.verdict}">${outs.length > 1 ? esc(names[i]) + T('　') : ''}${VERDICT[o.verdict]}${pend ? `<span class="pending">${T('（モンテカルロの結果で変わることがあります）')}</span>` : ''}</div>`;
  });
  const src = last.p.mode === '1d' ? last.p.items : last.p.vecs;
  const ws = (outs[0].warns || []).map((w, k) => w ? T('{0}：{1}', esc(src[k].name), w === 'meas' ? T('実測の平均±3σが公差域からはみ出す') : T('Cpkが1未満')) : null).filter(Boolean);
  if (ws.length) h += `<div class="warnbox">${T('公差外れの部品が見込まれるため、ワーストケースでの合格判定はしていません。')}<br>${ws.join('<br>')}</div>`;
  const nonNormal = !pend && outs.some(o => o.mc && o.ppmNormal !== null && o.mc.ppm !== null && Math.abs(o.mc.ppm - o.ppmNormal) > Math.max(50, 0.3 * o.ppmNormal));
  if (nonNormal) h += `<p class="note">${T('モンテカルロと正規近似の規格外れ率が大きく違います。一様分布や組付けの遊び、2次元の非線形の影響で、出力が正規分布から外れています。モンテカルロの値を優先して判断してください。')}</p>`;
  $('resBox').innerHTML = h;
}

function contribRow(label, sub, b1, b2, pct, drg){
  const w = v => `${Math.max(0, Math.min(1, v)) * 100}%`;
  return `<div class="item"${drg || ''}><span>${esc(label)}<span class="tol">${sub}</span></span>
    <span class="bars"><span class="bar" style="width:${w(b1)}"></span>${b2 === null ? '' : `<span class="bar b2" style="width:${w(b2)}"></span>`}</span>
    <span class="num">${pct}</span></div>`;
}
const pctT = v => T('{0}%', (v * 100).toFixed(1));
function renderContrib(){
  const r = last.res, names = outNames();
  if (last.p.mode === '1d') {
    const items = last.p.items, o = r.outs[0];
    $('legend').innerHTML = `<span><i style="background:var(--accent)"></i>${T('統計（分散の割合）')}</span><span><i style="background:var(--bar2)"></i>${T('ワーストケース（|係数|×半幅 の割合）')}</span>`;
    const mx = Math.max(...o.contrib.map(c => Math.max(c.var, c.wc)), 1e-9);
    $('contrib').innerHTML = items.map((it, k) => {
      const c = o.contrib[k];
      const sub = `${TYPE_NAME[it.type]}${T('　')}±${fmtT(c.h)}${Math.abs(c.a) !== 1 ? T('　係数{0}', fmtT(c.a)) : ''}`;
      const dr = it.type === 'float' ? '' : ` data-drag="tol" data-i="${it.idx}"`;
      return contribRow(it.name, sub, c.var / mx, c.wc / mx, pctT(c.var), dr);
    }).join('');
  } else {
    $('legend').innerHTML = `<span><i style="background:var(--accent)"></i>${T('{0}（分散の割合）', esc(names[0]))}</span><span><i style="background:var(--bar2)"></i>${T('{0}（分散の割合）', esc(names[1]))}</span>`;
    const c0 = r.outs[0].contrib, c1 = r.outs[1].contrib;
    const mx = Math.max(...c0.map(c => c.var), ...c1.map(c => c.var), 1e-9);
    let h = '';
    last.p.vecs.forEach((v, i) => {
      [['l', T('長さ'), 'mm'], ['a', T('角度'), '°']].forEach(([p, t, u], j) => {
        const k = 2 * i + j;
        const sub = (u === 'mm' ? T('±{0}mm', fmtT(c0[k].h)) : `±${fmtT(c0[k].h)}${u}`) + T('　感度{0} / {1}', fmtT(c0[k].a), fmtT(c1[k].a));
        h += contribRow(`${v.name} ${t}`, sub, c0[k].var / mx, c1[k].var / mx, `${pctT(c0[k].var)} / ${pctT(c1[k].var)}`, ` data-drag="tol2" data-i="${v.idx}" data-p="${p}"`);
      });
    });
    $('contrib').innerHTML = h;
  }
}

function niceStep(x){
  if (!(x > 0)) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(x)));
  const m = x / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}
function decOf(step){ return Math.max(0, -Math.floor(Math.log10(step) + 1e-9)); }
const arrowDefs = cs => `<defs>${cs.map(c =>
  `<marker id="ah-${c}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
     <path d="M0,0L10,5L0,10z" style="fill:var(--${c})"/></marker>`).join('')}</defs>`;
const textW = (s, fs = 12) => [...String(s)].reduce((w, ch) => w + (ch.charCodeAt(0) > 255 ? fs : fs * 0.58), 0);
function fitText(s, w, fs = 12){
  s = String(s);
  if (textW(s, fs) <= w) return s;
  let out = '';
  for (const ch of s) { if (textW(out + ch + '…', fs) > w) break; out += ch; }
  return out ? out + '…' : '';
}
const tolText = it => {
  if (it.type === 'dim') return Math.abs(it.up + it.lo) < 1e-12 ? `±${fmtT(it.up)}` : `${sgn(it.up)}/${sgn(it.lo)}`;
  if (it.type === 'prof') return `t${fmtT(it.t)}`;
  if (it.type === 'pos') return `φ${fmtT(it.t)}${it.mmc ? 'Ⓜ' : ''}`;
  return T('遊び');
};
function axisTicks(lo, hi, X, y, n){
  const step = niceStep((hi - lo) / n), d = decOf(step);
  let g = `<line x1="${X(lo)}" y1="${y}" x2="${X(hi)}" y2="${y}" style="stroke:var(--ink2)"/>`;
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-12; v += step) {
    g += `<line x1="${X(v)}" y1="${y}" x2="${X(v)}" y2="${y + 4}" style="stroke:var(--ink2)"/>`;
    g += `<text x="${X(v)}" y="${y + 15}" text-anchor="middle" font-size="10.5" style="fill:var(--ink2)">${(Math.abs(v) < step / 1e6 ? 0 : v).toFixed(d)}</text>`;
  }
  return g;
}
function specLines(smin, smax, X, yTop, yBot, labelY, key, o){
  let g = '', hit = '';
  const hasMin = isNum(smin), hasMax = isNum(smax);
  [[smin, T('下限'), 'min'], [smax, T('上限'), 'max']].forEach(([v, t, side]) => {
    if (!isNum(v)) return;
    g += `<line x1="${X(v)}" y1="${yTop}" x2="${X(v)}" y2="${yBot}" style="stroke:var(--ok)" stroke-dasharray="5 3" stroke-width="1.4"/>`;
    g += `<text x="${X(v)}" y="${labelY}" text-anchor="middle" font-size="11" style="fill:var(--ok)">${t} ${fmt(v)}</text>`;
    g += `<circle class="h-ring" cx="${X(v)}" cy="${yBot}" r="5" style="stroke:var(--ok)"/>`;
    const half = hasMin && hasMax ? Math.min(12, Math.abs(X(smax) - X(smin)) / 2) : 12;
    const hx = side === 'min' ? X(v) - 12 : X(v) - half;
    hit += `<rect x="${hx}" y="${yTop - 18}" width="${12 + half}" height="${yBot - yTop + 30}" fill="transparent" data-drag="spec" data-fig="${key}" data-o="${o}" data-s="${side}"/>`;
  });
  return {g, hit};
}

function drawDist(r, smin, smax, W = 640, key = 'dist0', frz = null){
  const o = +key.slice(-1);
  const narrow = W < 440, L = narrow ? 52 : 100, R = 16, curveTop = 30, curveH = 96;
  const y1 = curveTop + curveH + 24, y2 = y1 + 22, y3 = y2 + 22, yAxis = y3 + 22, H = yAxis + 22;
  let lo = Math.min(r.wcMin, r.stMin), hi = Math.max(r.wcMax, r.stMax);
  if (r.mc) { lo = Math.min(lo, r.mc.lo); hi = Math.max(hi, r.mc.hi); }
  if (isNum(smin)) lo = Math.min(lo, smin);
  if (isNum(smax)) hi = Math.max(hi, smax);
  let span = hi - lo; if (!(span > 0)) span = Math.abs(r.center) * 0.1 || 1;
  lo -= span * 0.08; hi += span * 0.08;
  if (frz) { lo = frz.lo; hi = frz.hi; }
  FIG[key] = {lo, hi, x0: L, x1: W - R};
  const X = v => L + (v - lo) / (hi - lo) * (W - L - R);
  let g = '';
  if (isNum(smin) || isNum(smax)) {
    const a = isNum(smin) ? X(smin) : L, b = isNum(smax) ? X(smax) : W - R;
    g += `<rect x="${Math.max(L, a)}" y="${curveTop - 6}" width="${Math.max(0, Math.min(W - R, b) - Math.max(L, a))}" height="${y3 + 10 - curveTop + 6}" style="fill:var(--ok)" opacity="0.08"/>`;
  }
  const NB = narrow ? 36 : 56, bw = (hi - lo) / NB;
  let hist = null, hmax = 0;
  if (r.mc) {
    hist = new Array(NB).fill(0);
    for (const v of r.mc.sorted) { const k = Math.floor((v - lo) / bw); if (k >= 0 && k < NB) hist[k]++; }
    hist = hist.map(c => c / (r.mc.n * bw)); hmax = Math.max(...hist);
  }
  const pk = r.sd > 0 ? 1 / (r.sd * Math.sqrt(2 * Math.PI)) : 0;
  const ymax = Math.max(hmax, pk) || 1;
  const Y = d => curveTop + curveH - d / ymax * curveH;
  if (hist) hist.forEach((d, k) => {
    if (d <= 0) return;
    g += `<rect x="${X(lo + k * bw) + 0.5}" y="${Y(d)}" width="${Math.max(0.5, X(lo + (k + 1) * bw) - X(lo + k * bw) - 1)}" height="${curveTop + curveH - Y(d)}" style="fill:var(--s4)" opacity="0.35"/>`;
  });
  if (r.sd > 0) {
    let path = '';
    for (let k = 0; k <= 160; k++) {
      const v = lo + (hi - lo) * k / 160;
      path += (k ? 'L' : 'M') + X(v).toFixed(1) + ',' + Y(Math.exp(-0.5 * ((v - r.mean) / r.sd) ** 2) * pk).toFixed(1);
    }
    g += `<path d="${path}" fill="none" style="stroke:var(--accent)" stroke-width="1.8"/>`;
  }
  g += `<line x1="${L}" y1="${curveTop + curveH}" x2="${W - R}" y2="${curveTop + curveH}" style="stroke:var(--line)"/>`;
  g += `<text x="${L - 8}" y="${curveTop + 12}" text-anchor="end" font-size="11" style="fill:var(--s4)">${r.mc ? 'MC' : ''}</text>`;
  g += `<text x="${L - 8}" y="${curveTop + 28}" text-anchor="end" font-size="11" style="fill:var(--accent)">${narrow ? T('正規') : T('正規近似')}</text>`;
  const bar = (y, mn, mx, label, c) =>
    `<text x="${L - 8}" y="${y + 4}" text-anchor="end" font-size="11.5" style="fill:var(--ink2)">${label}</text>
     <line x1="${X(mn)}" y1="${y}" x2="${X(mx)}" y2="${y}" style="stroke:var(--${c})" stroke-width="6" stroke-linecap="round"/>
     <text x="${X(mn)}" y="${y - 6}" text-anchor="middle" font-size="10.5" style="fill:var(--ink2)">${fmt(mn)}</text>
     <text x="${X(mx)}" y="${y - 6}" text-anchor="middle" font-size="10.5" style="fill:var(--ink2)">${fmt(mx)}</text>`;
  if (r.mc) g += bar(y1, r.mc.lo, r.mc.hi, narrow ? 'MC' : T('モンテカルロ'), 's4');
  g += bar(y2, r.stMin, r.stMax, narrow ? T('統計') : T('統計 ±3σ'), 'accent');
  g += bar(y3, r.wcMin, r.wcMax, narrow ? 'WC' : T('ワーストケース'), 'warn');
  g += `<line x1="${X(r.mean)}" y1="${curveTop}" x2="${X(r.mean)}" y2="${y3 + 10}" style="stroke:var(--ink)" stroke-width="1"/>`;
  if (Math.abs(r.mean - r.center) > (hi - lo) * 1e-3) {
    g += `<line x1="${X(r.center)}" y1="${curveTop}" x2="${X(r.center)}" y2="${y3 + 10}" style="stroke:var(--ink2)" stroke-dasharray="2 3"/>`;
    g += `<text x="${X(r.center)}" y="${curveTop + curveH - 4}" text-anchor="middle" font-size="10" style="fill:var(--ink2)">${T('公差中心')}</text>`;
  }
  const sl = specLines(smin, smax, X, curveTop - 6, y3 + 10, curveTop - 11, key, o);
  g += sl.g + axisTicks(lo, hi, X, yAxis, narrow ? 5 : 7);
  return `<svg xmlns="${SVGNS}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${T('出力の分布と規格')}">${g}${sl.hit}</svg>`;
}

function drawBlocks(items, r, W){
  const narrow = W < 560, L = 12, R = 12;
  const dims = items.filter(it => it.type === 'dim');
  const pos = dims.filter(it => it.coef >= 0), neg = dims.filter(it => it.coef < 0);
  const geo = items.filter(it => it.type !== 'dim');
  const val = it => Math.abs(it.coef * it.nom);
  const Sp = pos.reduce((s, it) => s + val(it), 0), Sn = neg.reduce((s, it) => s + val(it), 0);
  const gap = Sp - Sn;
  const GW = Math.max(64, Math.min(120, Math.round(W * 0.14)));
  const WM = W - L - R - GW;
  const spanP = gap >= 0 ? WM + GW : WM, spanN = gap >= 0 ? WM : WM + GW;
  const fz = drag && drag.kind === 'bnom' ? drag.frz : null;
  const rowScale = (list, span, Ssum) => {
    const mw = Math.min(narrow ? 30 : 40, span / Math.max(1, list.length) * 0.5);
    return {mw, s: list.length && Ssum > 0 ? (span - list.length * mw) / Ssum : 0};
  };
  const scP = fz ? fz.p : rowScale(pos, spanP, Sp), scN = fz ? fz.n : rowScale(neg, spanN, Sn);
  const bh = 38, yTitle = 14, yP = 22, yN = yP + bh + 28;
  const list = [];
  const lay = (arr, row, sc) => { let x = L; arr.forEach(it => { const w = sc.mw + sc.s * val(it); list.push({it, row, x, w}); x += w; }); return x; };
  const endP = pos.length ? lay(pos, 'p', scP) : L + spanP;
  const endN = neg.length ? lay(neg, 'n', scN) : L + spanN;
  FIG.blocks = {list, p: scP, n: scN, midY: (yP + bh + yN) / 2, L, yP, yN, bh, endP, endN};
  const gx0 = Math.min(endP, endN), gx1 = Math.max(endP, endN);
  let g = '', hits = '', handles = '';
  g += `<text x="${L}" y="${yTitle}" font-size="11.5" style="fill:var(--accent)">${T('すき間を広げる側（＋）')}</text>`;
  g += `<text x="${L}" y="${yN - 8}" font-size="11.5" style="fill:var(--warn)">${T('すき間を狭める側（−）')}</text>`;
  if (!pos.length) g += `<rect x="${L}" y="${yP}" width="${spanP}" height="${bh}" rx="5" fill="none" style="stroke:var(--accent)" stroke-dasharray="5 4"/><text x="${L + spanP / 2}" y="${yP + bh / 2 + 4}" text-anchor="middle" font-size="12" style="fill:var(--ink2)">${T('＋側の寸法をここに置く')}</text>`;
  if (!neg.length) g += `<rect x="${L}" y="${yN}" width="${spanN}" height="${bh}" rx="5" fill="none" style="stroke:var(--warn)" stroke-dasharray="5 4"/><text x="${L + spanN / 2}" y="${yN + bh / 2 + 4}" text-anchor="middle" font-size="12" style="fill:var(--ink2)">${T('−側の寸法をここに置く')}</text>`;
  const gc = r.nom < 0 ? 'ng' : 'ok', gy = endN <= endP ? yN : yP;
  g += `<line x1="${gx1}" y1="${yP}" x2="${gx1}" y2="${yN + bh}" style="stroke:var(--${gc})" stroke-dasharray="4 3"/>`;
  g += `<line x1="${gx0}" y1="${yP}" x2="${gx0}" y2="${yN + bh}" style="stroke:var(--${gc})" stroke-dasharray="4 3"/>`;
  g += `<rect x="${gx0}" y="${gy}" width="${Math.max(2, gx1 - gx0)}" height="${bh}" style="fill:var(--${gc})" opacity="0.14"/>`;
  const gcx = (gx0 + gx1) / 2;
  g += `<text x="${gcx}" y="${gy + 16}" text-anchor="middle" font-size="12" font-weight="600" style="fill:var(--${gc})">${r.nom < 0 ? T('干渉') : T('すき間')}</text>`;
  g += `<text x="${gcx}" y="${gy + 31}" text-anchor="middle" font-size="11.5" style="fill:var(--${gc})">${fmt(r.nom)}</text>`;
  g += `<line x1="${L}" y1="${yP - 4}" x2="${L}" y2="${yN + bh + 4}" style="stroke:var(--ink2)" stroke-width="1.2"/>`;
  const maxE = Math.max(...dims.map(it => Math.abs(it.coef) * (it.up - it.lo) / 2), 1e-12);
  list.forEach(b => {
    const it = b.it, c = b.row === 'p' ? 'accent' : 'warn', y = b.row === 'p' ? yP : yN;
    const isSel = sel === it.idx, moving = drag && drag.kind === 'bmove' && drag.moved && drag.i === it.idx;
    g += `<rect x="${b.x + 1}" y="${y}" width="${Math.max(1, b.w - 2)}" height="${bh}" rx="4" style="fill:var(--${c});stroke:var(--${isSel ? 'ink' : c})" fill-opacity="${moving ? 0.05 : 0.14}" stroke-width="${isSel ? 2.4 : 1.2}"${moving ? ' stroke-dasharray="4 3"' : ''}/>`;
    const e = Math.abs(it.coef) * (it.up - it.lo) / 2, bw = 3 + 12 * e / maxE, xe = b.x + b.w;
    g += `<rect x="${xe - bw / 2}" y="${y}" width="${bw}" height="${bh}" style="fill:var(--${c})" opacity="0.45"/>`;
    const a = it.coef, coefT = Math.abs(a) === 1 ? '' : `${fmtT(Math.abs(a))}×`;
    const inner = b.w - 10;
    g += `<text x="${b.x + 6}" y="${y + 15}" font-size="12" style="fill:var(--ink)" pointer-events="none">${esc(fitText(it.name, inner, 12))}</text>`;
    g += `<text x="${b.x + 6}" y="${y + 30}" font-size="11" style="fill:var(--ink2)" pointer-events="none">${esc(fitText(`${coefT}${fmtT(it.nom)} ${tolText(it)}`, inner, 11))}</text>`;
    hits += `<rect class="blk" x="${b.x}" y="${y}" width="${b.w}" height="${bh}" fill="transparent" data-drag="bmove" data-i="${it.idx}"/>`;
    handles += `<circle class="h-ring" cx="${xe}" cy="${y + bh / 2}" r="5.5" style="stroke:var(--${c})" pointer-events="none"/>`;
    handles += `<circle cx="${xe}" cy="${y + bh / 2}" r="13" fill="transparent" data-drag="bnom" data-i="${it.idx}"/>`;
  });
  const tg = (drag && drag.kind === 'bmove' && drag.moved && drag.target) || (pal && pal.moved && pal.target);
  if (tg) { const y = tg.row === 'p' ? yP : yN; g += `<line x1="${tg.x}" y1="${y - 5}" x2="${tg.x}" y2="${y + bh + 5}" style="stroke:var(--ink)" stroke-width="3"/>`; }
  if (drag && drag.kind === 'bmove' && drag.moved && drag.pt) {
    const b = list.find(b => b.it.idx === drag.i);
    if (b) g += `<rect x="${drag.pt.x - b.w / 2}" y="${drag.pt.y - bh / 2}" width="${b.w}" height="${bh}" rx="4" style="fill:var(--surface);stroke:var(--ink)" fill-opacity="0.85" stroke-dasharray="4 3" pointer-events="none"/><text x="${drag.pt.x - b.w / 2 + 6}" y="${drag.pt.y + 4}" font-size="12" style="fill:var(--ink)" pointer-events="none">${esc(fitText(b.it.name, b.w - 10))}</text>`;
  }

  const yG = yN + bh + 40;
  const labW = narrow ? 112 : 200, ax0 = L + labW, ax1 = W - R;
  g += `<path d="M${gx0},${yN + bh}L${ax0},${yG}M${gx1},${yN + bh}L${ax1},${yG}" fill="none" style="stroke:var(--line)" stroke-dasharray="3 3"/>`;
  const sp = state.d1.spec[0], smin = sp.min, smax = sp.max;
  let lo = Math.min(r.wcMin, r.stMin), hi = Math.max(r.wcMax, r.stMax);
  if (r.mc) { lo = Math.min(lo, r.mc.lo); hi = Math.max(hi, r.mc.hi); }
  if (isNum(smin)) lo = Math.min(lo, smin);
  if (isNum(smax)) hi = Math.max(hi, smax);
  let span = hi - lo; if (!(span > 0)) span = Math.abs(r.center) * 0.1 || 1;
  lo -= span * 0.06; hi += span * 0.06;
  const fzs = drag && drag.kind === 'spec' && drag.fig === 'blk' ? drag.frz : null;
  if (fzs) { lo = fzs.lo; hi = fzs.hi; }
  FIG.blk = {lo, hi, x0: ax0, x1: ax1};
  const X = v => ax0 + (v - lo) / (hi - lo) * (ax1 - ax0);
  g += `<rect x="${L}" y="${yG}" width="${W - L - R}" height="1" style="fill:var(--line)"/>`;
  g += `<text x="${L}" y="${yG + 16}" font-size="12" font-weight="600" style="fill:var(--ink)">${T('すき間の内訳（ワーストケースの積み上げ）')}</text>`;
  const rowH = 18, yr0 = yG + 46, ce = r.center;
  let cum = 0;
  items.forEach((it, k) => {
    const c = r.contrib[k], e = Math.abs(c.a) * c.h, y = yr0 + k * rowH;
    const col = it.type !== 'dim' ? 's4' : it.coef >= 0 ? 'accent' : 'warn';
    const isSel = sel === it.idx;
    g += `<text x="${L}" y="${y + 4}" font-size="11.5" style="fill:var(--ink)"${isSel ? ' font-weight="700"' : ''}>${esc(fitText(it.name, labW - 62, 11.5))}</text>`;
    g += `<text x="${ax0 - 6}" y="${y + 4}" text-anchor="end" font-size="11" style="fill:var(--ink2)">±${fmt(e)}</text>`;
    if (cum > 0) g += `<rect x="${X(ce - cum)}" y="${y - 2}" width="${Math.max(0.5, X(ce + cum) - X(ce - cum))}" height="4" style="fill:var(--bar2)" opacity="0.6"/>`;
    if (e > 0) {
      g += `<rect x="${X(ce - cum - e)}" y="${y - 5}" width="${Math.max(0.8, X(ce - cum) - X(ce - cum - e))}" height="10" rx="2" style="fill:var(--${col})" opacity="0.85"/>`;
      g += `<rect x="${X(ce + cum)}" y="${y - 5}" width="${Math.max(0.8, X(ce + cum + e) - X(ce + cum))}" height="10" rx="2" style="fill:var(--${col})" opacity="0.85"/>`;
    }
    cum += e;
    if (it.type !== 'float') hits += `<rect x="${L}" y="${y - rowH / 2}" width="${W - L - R}" height="${rowH}" fill="transparent" data-drag="tol" data-i="${it.idx}"/>`;
  });
  let ys = yr0 + items.length * rowH + 6;
  g += `<line x1="${L}" y1="${ys - 4}" x2="${W - R}" y2="${ys - 4}" style="stroke:var(--line)"/>`;
  const sbar = (y, mn, mx, label, c) =>
    `<text x="${L}" y="${y + 4}" font-size="11.5" font-weight="600" style="fill:var(--${c})">${label}</text>
     <line x1="${X(mn)}" y1="${y}" x2="${X(mx)}" y2="${y}" style="stroke:var(--${c})" stroke-width="7" stroke-linecap="round"/>
     <text x="${Math.max(ax0 + 14, X(mn))}" y="${y - 6}" text-anchor="middle" font-size="10.5" style="fill:var(--ink2)">${fmt(mn)}</text>
     <text x="${Math.min(ax1 - 14, X(mx))}" y="${y - 6}" text-anchor="middle" font-size="10.5" style="fill:var(--ink2)">${fmt(mx)}</text>`;
  ys += 16;
  g += sbar(ys, r.wcMin, r.wcMax, T('ワーストケース'), 'warn'); ys += rowH + 8;
  g += sbar(ys, r.stMin, r.stMax, T('統計 ±3σ'), 'accent'); ys += rowH + 8;
  if (r.mc) { g += sbar(ys, r.mc.lo, r.mc.hi, T('モンテカルロ'), 's4'); ys += rowH + 8; }
  g += `<line x1="${X(ce)}" y1="${yr0 - 12}" x2="${X(ce)}" y2="${ys - 8}" style="stroke:var(--ink)" stroke-width="1" stroke-dasharray="2 3"/>`;
  const sl = specLines(smin, smax, X, yr0 - 14, ys - 8, yG + 34, 'blk', 0);
  const yAxis = ys + 4;
  g += sl.g + axisTicks(lo, hi, X, yAxis, narrow ? 4 : 8);
  if (geo.length) g += `<text x="${W - R}" y="${yN + bh + 16}" text-anchor="end" font-size="11" style="fill:var(--s4)">${T('＋ 幾何公差・遊び{0}項目（基準値0。内訳に表示）', geo.length)}</text>`;
  const H = yAxis + 24;
  return `<svg xmlns="${SVGNS}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${T('積み上げブロック図')}">${g}${hits}${handles}${sl.hit}</svg>`;
}

function drawVec(vecs, d, W = 640, frz = null){
  const p = []; vecs.forEach(v => p.push(v.ln, v.an));
  const pts = loopPoints(vecs, p);
  const tx = d.tx || 0, ty = d.ty || 0;
  const wide = W >= 520, pad = 34;
  const iw = wide ? Math.round(W * 0.34) : W - 12, ih = wide ? Math.round(W * 0.36) : 150;
  const pw = wide ? W - iw - 18 : W, ph = Math.round(W * (wide ? 0.6 : 0.62));
  const H = wide ? ph : ph + ih + 10;
  let mp;
  if (frz) mp = frz;
  else {
    const xs = [...pts.map(q => q.x), tx], ys = [...pts.map(q => q.y), ty];
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const s = Math.min((pw - 2 * pad) / ((x1 - x0) || 1), (ph - 2 * pad) / ((y1 - y0) || 1));
    mp = {s, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2};
  }
  FIG.vec = {...mp, W, H, pw, ph, pts};
  const X = x => pw / 2 + (x - mp.cx) * mp.s, Y = y => ph / 2 - (y - mp.cy) * mp.s;
  let g = arrowDefs(['accent', 'ok', 'warn']);
  g += `<circle cx="${X(0)}" cy="${Y(0)}" r="4" style="fill:var(--ink2)"/><text x="${X(0) + 6}" y="${Y(0) + 14}" font-size="11" style="fill:var(--ink2)">${T('原点')}</text>`;
  const f = (d.phi || 0) * Math.PI / 180, al = Math.min(W, H) * 0.16;
  const ax = [[Math.cos(f), Math.sin(f), d.names[0] || T('出力1'), 'ok'], [-Math.sin(f), Math.cos(f), d.names[1] || T('出力2'), 'warn']];
  ax.forEach(([ux, uy, t, c]) => {
    g += `<line x1="${X(tx)}" y1="${Y(ty)}" x2="${X(tx) + ux * al}" y2="${Y(ty) - uy * al}" style="stroke:var(--${c})" stroke-width="1.6" stroke-dasharray="4 3" marker-end="url(#ah-${c})"/>`;
    g += `<text x="${X(tx) + ux * (al + 12)}" y="${Y(ty) - uy * (al + 12) + 4}" text-anchor="middle" font-size="11" style="fill:var(--${c})">${esc(t)}</text>`;
  });
  g += `<path d="M${X(tx) - 5},${Y(ty) - 5}L${X(tx) + 5},${Y(ty) + 5}M${X(tx) - 5},${Y(ty) + 5}L${X(tx) + 5},${Y(ty) - 5}" style="stroke:var(--ink)" stroke-width="1.6"/>`;
  g += `<text x="${Math.max(X(tx) - 8, textW(T('目標点'), 11) + 2)}" y="${Y(ty) - 8}" text-anchor="end" font-size="11" style="fill:var(--ink)">${T('目標点')}</text>`;
  vecs.forEach((v, i) => {
    const a = pts[i], b = pts[i + 1];
    g += `<line x1="${X(a.x)}" y1="${Y(a.y)}" x2="${X(b.x)}" y2="${Y(b.y)}" style="stroke:var(--accent)" stroke-width="2.4" marker-end="url(#ah-accent)"/>`;
    const mx = (X(a.x) + X(b.x)) / 2, my = (Y(a.y) + Y(b.y)) / 2;
    const nx = -(Y(b.y) - Y(a.y)), ny = X(b.x) - X(a.x), nl = Math.hypot(nx, ny) || 1;
    const lbl = `${v.name} ${v.ln}`;
    const lx = Math.min(Math.max(mx + nx / nl * 12, textW(lbl, 11.5) / 2 + 2), pw - textW(lbl, 11.5) / 2 - 2);
    g += `<text x="${lx}" y="${my + ny / nl * 12 + 4}" text-anchor="middle" font-size="11.5" style="fill:var(--ink)" pointer-events="none">${esc(lbl)}</text>`;
    g += `<circle class="h-ring" cx="${X(b.x)}" cy="${Y(b.y)}" r="5.5" style="stroke:var(--accent)" pointer-events="none"/>`;
  });
  g += drawInset(pts, d, wide ? W - iw - 6 : 6, wide ? (H - ih) / 2 : ph + 4, iw, ih, mp.s);
  vecs.forEach((v, i) => { const b = pts[i + 1]; g += `<circle cx="${X(b.x)}" cy="${Y(b.y)}" r="15" fill="transparent" data-drag="tip" data-i="${v.idx}" data-k="${i}"/>`; });
  return `<svg xmlns="${SVGNS}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${T('ベクトル図')}">${g}</svg>`;
}
function drawInset(pts, d, ox, oy, iw, ih, s0){
  const tx = d.tx || 0, ty = d.ty || 0, end = pts[pts.length - 1];
  const f = (d.phi || 0) * Math.PI / 180, ux = Math.cos(f), uy = Math.sin(f);
  const dx = end.x - tx, dy = end.y - ty;
  const g1 = dx * ux + dy * uy, g2 = -dx * uy + dy * ux;
  const ext = Math.max(Math.abs(dx), Math.abs(dy), 1e-6);
  const s = Math.min(iw, ih) * 0.32 / ext;
  const cx = ox + iw / 2, cy = oy + ih / 2 + 6;
  const P = (x, y) => [cx + (x - tx) * s, cy - (y - ty) * s];
  let g = `<rect x="${ox}" y="${oy}" width="${iw}" height="${ih}" rx="6" style="fill:var(--surface);stroke:var(--line)"/>`;
  const mag = s / s0;
  g += `<text x="${ox + 8}" y="${oy + 15}" font-size="11" style="fill:var(--ink2)">${T('目標点付近の拡大（約{0}倍）', mag >= 10 ? numL(Math.round(mag)) : mag.toPrecision(2))}</text>`;
  const al = Math.min(iw, ih) * 0.4;
  [[ux, uy, 'ok', g1], [-uy, ux, 'warn', g2]].forEach(([ax, ay, c, val]) => {
    const [x0, y0] = P(tx, ty);
    g += `<line x1="${x0 - ax * al * 0.5}" y1="${y0 + ay * al * 0.5}" x2="${x0 + ax * al}" y2="${y0 - ay * al}" style="stroke:var(--${c})" stroke-width="1.2" stroke-dasharray="4 3" marker-end="url(#ah-${c})"/>`;
    const [fx, fy] = P(tx + ax * val, ty + ay * val), [ex, ey] = P(end.x, end.y);
    g += `<line x1="${ex}" y1="${ey}" x2="${fx}" y2="${fy}" style="stroke:var(--${c})" stroke-width="1" opacity="0.7"/>`;
    g += `<line x1="${x0}" y1="${y0}" x2="${fx}" y2="${fy}" style="stroke:var(--${c})" stroke-width="3" opacity="0.8"/>`;
  });
  const [x0, y0] = P(tx, ty), [ex, ey] = P(end.x, end.y);
  g += `<path d="M${x0 - 4},${y0 - 4}L${x0 + 4},${y0 + 4}M${x0 - 4},${y0 + 4}L${x0 + 4},${y0 - 4}" style="stroke:var(--ink)" stroke-width="1.5"/>`;
  g += `<circle cx="${ex}" cy="${ey}" r="3.5" style="fill:var(--accent)"/>`;
  g += `<text x="${ox + 8}" y="${oy + ih - 22}" font-size="11.5" font-weight="600" style="fill:var(--ok)">${esc(d.names[0] || T('出力1'))} ${fmt(g1)}</text>`;
  g += `<text x="${ox + 8}" y="${oy + ih - 7}" font-size="11.5" font-weight="600" style="fill:var(--warn)">${esc(d.names[1] || T('出力2'))} ${fmt(g2)}</text>`;
  return g;
}

const snapTo = (v, step) => +(Math.round(v / step) * step).toFixed(decOf(step) + 1);
function svgXY(el, e){
  const svg = el.querySelector('svg'); if (!svg) return {x: 0, y: 0};
  const rc = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal;
  return {x: (e.clientX - rc.left) * vb.width / rc.width, y: (e.clientY - rc.top) * vb.height / rc.height};
}
function blockTarget(pt, exclude){
  const F = FIG.blocks; if (!F) return null;
  const row = pt.y < F.midY ? 'p' : 'n';
  const lst = F.list.filter(b => b.row === row && b.it.idx !== exclude);
  const b = lst.find(b => b.x + b.w / 2 > pt.x);
  const end = lst.length ? lst[lst.length - 1].x + lst[lst.length - 1].w : F.L;
  return {row, before: b ? b.it.idx : null, x: b ? b.x : end};
}
function applyDrag(e){
  const k = drag.kind;
  if (k === 'bnom') {
    const it = state.d1.items[drag.i], pt = svgXY(drag.el, e);
    const s = drag.sc.s > 0 ? drag.sc.s : 10;
    const v = (pt.x - drag.bx - drag.sc.mw) / s / Math.abs(it.coef || 1);
    it.nom = Math.max(0, snapTo(v, Math.max(0.001, niceStep(1 / s / Math.abs(it.coef || 1)))));
  } else if (k === 'bmove') {
    drag.pt = svgXY(drag.el, e);
    drag.target = blockTarget(drag.pt, drag.i);
    redrawBlocks(); return;
  } else if (k === 'spec') {
    const f = FIG[drag.fig], sp = specArr()[drag.o];
    const v = f.lo + (svgXY(drag.el, e).x - f.x0) / (f.x1 - f.x0) * (f.hi - f.lo);
    const step = niceStep((f.hi - f.lo) / 300);
    let x = snapTo(v, step);
    if (drag.s === 'min' && isNum(sp.max)) x = Math.min(x, snapTo(sp.max - step, step));
    if (drag.s === 'max' && isNum(sp.min)) x = Math.max(x, snapTo(sp.min + step, step));
    sp[drag.s] = x;
  } else if (k === 'tol' || k === 'tol2') {
    const dx = e.clientX - drag.x0;
    let h = drag.h0 > 0 ? drag.h0 * Math.exp(dx / 120) : Math.max(0, dx) * 1e-3;
    h = Math.max(0, snapTo(h, niceStep(Math.max(h, 1e-4) / 50)));
    const o = drag.obj, [ku, kl, kt] = drag.keys;
    if (kt) o[kt] = +(2 * h).toFixed(4);
    else { o[ku] = +(drag.c0 + h).toFixed(4); o[kl] = +(drag.c0 - h).toFixed(4); }
  } else if (k === 'tip') {
    const m = FIG.vec, pt = svgXY(drag.el, e);
    const px = m.cx + (pt.x - m.pw / 2) / m.s, py = m.cy - (pt.y - m.ph / 2) / m.s;
    const a = drag.start, v = state.d2.vecs[drag.i];
    let ang = Math.atan2(py - a.y, px - a.x) * 180 / Math.PI;
    if (v.rel) ang -= drag.prevTh * 180 / Math.PI;
    ang = ((ang + 540) % 360) - 180;
    v.ln = snapTo(Math.hypot(px - a.x, py - a.y), niceStep(drag.span / 400));
    v.an = snapTo(ang, 0.1);
  }
  syncInputs(); calc();
}
function startDrag(e, el){
  const t = e.target.closest('[data-drag]'); if (!t) return;
  const kind = t.dataset.drag, i = Number(t.dataset.i);
  drag = {kind, i, el, x0: e.clientX, y0: e.clientY, moved: false};
  if (kind === 'bnom' || kind === 'bmove') {
    const b = FIG.blocks.list.find(b => b.it.idx === i);
    if (!b) { drag = null; return; }
    drag.bx = b.x; drag.sc = b.row === 'p' ? FIG.blocks.p : FIG.blocks.n;
    drag.frz = {p: {...FIG.blocks.p, s: FIG.blocks.p.s > 0 ? FIG.blocks.p.s : 10}, n: {...FIG.blocks.n, s: FIG.blocks.n.s > 0 ? FIG.blocks.n.s : 10}};
  }
  if (kind === 'spec') { drag.fig = t.dataset.fig; drag.o = +t.dataset.o; drag.s = t.dataset.s; const f = FIG[drag.fig]; drag.frz = {lo: f.lo, hi: f.hi}; }
  if (kind === 'tol') {
    const q = state.d1.items[i]; drag.obj = q;
    if (q.type === 'dim') { drag.keys = ['up', 'lo']; drag.h0 = (q.up - q.lo) / 2; drag.c0 = (q.up + q.lo) / 2; }
    else { drag.keys = [null, null, 't']; drag.h0 = q.t / 2; }
  }
  if (kind === 'tol2') {
    const v = state.d2.vecs[i], p = t.dataset.p; drag.obj = v;
    drag.keys = p === 'l' ? ['lup', 'llo'] : ['aup', 'alo'];
    drag.h0 = (v[drag.keys[0]] - v[drag.keys[1]]) / 2; drag.c0 = (v[drag.keys[0]] + v[drag.keys[1]]) / 2;
  }
  if (kind === 'tip') {
    const m = FIG.vec, kk = +t.dataset.k;
    drag.frz = {s: m.s, cx: m.cx, cy: m.cy};
    drag.start = m.pts[kk]; drag.prevTh = kk > 0 ? m.pts[kk].th : 0;
    drag.span = Math.max(m.pw, m.ph) / m.s;
  }
  el.setPointerCapture(e.pointerId);
  e.preventDefault();
}
function applyMove(){
  const arr = state.d1.items, i = drag.i, it = arr[i], tg = drag.target;
  if (!it || !tg) return;
  const toPos = tg.row === 'p';
  arr.splice(i, 1);
  if (((it.coef ?? 1) >= 0) !== toPos) it.coef = -it.coef || (toPos ? 1 : -1);
  const before = tg.before === null ? null : tg.before > i ? tg.before - 1 : tg.before;
  sel = insertDim(it, tg.row, before);
}
function bindDrag(id){
  const el = $(id);
  el.addEventListener('pointerdown', e => startDrag(e, el));
  el.addEventListener('pointermove', e => {
    if (!drag || drag.el !== el) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 4) return;
    drag.moved = true;
    applyDrag(e);
  });
  const end = cancel => {
    if (!drag || drag.el !== el) return;
    const d = drag; drag = null;
    if (!cancel && d.moved && d.kind === 'bmove') { drag = d; applyMove(); drag = null; commit(); save(); renderInputs(); calc(); setSel(sel, true); return; }
    if (!cancel && !d.moved && (d.kind === 'bmove' || d.kind === 'bnom' || (d.kind === 'tol' && id !== 'contrib'))) { setSel(d.i, true); calc(); return; }
    if (d.moved) commit();
    save(); syncInputs(); calc();
  };
  el.addEventListener('pointerup', () => end(false));
  el.addEventListener('pointercancel', () => end(true));
}
['blockFig', 'vecFig', 'distFig0', 'distFig1', 'contrib'].forEach(bindDrag);

const ghost = $('ghost');
$('palette').addEventListener('pointerdown', e => {
  const b = e.target.closest('[data-pal]'); if (!b) return;
  pal = {kind: b.dataset.pal, x0: e.clientX, y0: e.clientY, moved: false, target: null};
  b.setPointerCapture(e.pointerId); e.preventDefault();
  ghost.textContent = b.textContent; ghost.style.borderColor = getComputedStyle(b).borderColor;
});
$('palette').addEventListener('pointermove', e => {
  if (!pal) return;
  if (!pal.moved && Math.hypot(e.clientX - pal.x0, e.clientY - pal.y0) < 6) return;
  pal.moved = true;
  ghost.style.display = 'block'; ghost.style.left = (e.clientX + 12) + 'px'; ghost.style.top = (e.clientY + 12) + 'px';
  const svg = $('blockFig').querySelector('svg');
  let tg = null;
  if (svg) {
    const rc = svg.getBoundingClientRect();
    if (e.clientX >= rc.left && e.clientX <= rc.right && e.clientY >= rc.top && e.clientY <= rc.bottom) {
      tg = (pal.kind === 'pos' || pal.kind === 'neg') ? blockTarget(svgXY($('blockFig'), e), -1) : {drop: true};
    }
  }
  const changed = JSON.stringify(tg) !== JSON.stringify(pal.target);
  pal.target = tg;
  if (changed) redrawBlocks();
});
const palEnd = cancel => {
  if (!pal) return;
  const p = pal; pal = null; ghost.style.display = 'none';
  if (cancel) { redrawBlocks(); return; }
  if (!p.moved) addItem(p.kind, null);
  else if (p.target) addItem(p.kind, p.target.drop ? null : p.target);
  else redrawBlocks();
};
$('palette').addEventListener('pointerup', () => palEnd(false));
$('palette').addEventListener('pointercancel', () => palEnd(true));

let lastAlloc = null;
const floor3 = x => Math.floor(x * 1000 + 1e-9) / 1000;
function allocLabel(p, v){
  if (p.mode === '1d') return p.items[v.i].name;
  return `${p.vecs[v.i].name} ${v.part === 'l' ? T('長さ') : T('角度')}`;
}
function allocTol(p, v, k = 1){
  if (p.mode === '1d') {
    const it = p.items[v.i];
    if (it.type === 'dim') return `±${fmtT(floor3(k * (it.up - it.lo) / 2))}`;
    return `${it.type === 'pos' ? 'φ' : 't'}${fmtT(floor3(k * it.t))}`;
  }
  const q = p.vecs[v.i], [u, l] = v.part === 'l' ? ['lup', 'llo'] : ['aup', 'alo'];
  return `±${fmtT(floor3(k * (q[u] - q[l]) / 2))}${v.part === 'l' ? '' : '°'}`;
}
function renderAlloc(){
  if (!last) { $('allocBox').innerHTML = ''; return; }
  const p = last.p, names = outNames();
  const target = state.alloc.type === 'wc' ? {type: 'wc'} : {type: 'cpk', cpk: state.alloc.cpk > 0 ? state.alloc.cpk : 1.33};
  const data = p.mode === '1d' ? {items: p.items, spec: p.spec} : {vecs: p.vecs, phi: p.opt.phi, tx: p.opt.tx, ty: p.opt.ty, spec: p.spec};
  let a;
  try { a = allocate(p.mode, data, target); } catch(err) { $('allocBox').innerHTML = `<p class="err">${T('計算できなかった：{0}', esc(err.message))}</p>`; return; }
  lastAlloc = {a, p, target};
  if (!a.hasSpec) { $('allocBox').innerHTML = `<p class="note">${T('規格（下限・上限）を入れると、目標を満たすのに必要な公差を計算します。')}</p>`; return; }
  const tName = target.type === 'wc' ? T('ワーストケースで規格内') : T('出力のCpk ≥ {0}', fmtT(target.cpk));
  let h = '';
  const st = a.base.map((r, k) => {
    const sp = p.spec[k] || {};
    if (!isNum(sp.min) && !isNum(sp.max)) return null;
    return (names.length > 1 ? T('{0}：', esc(names[k])) : '') + T('Cpk {0}、ワーストケース{1} 〜 {2}（規格{3} 〜 {4}）', fmtCpk(r.cpk), fmt(r.wcMin), fmt(r.wcMax), isNum(sp.min) ? fmt(sp.min) : '—', isNum(sp.max) ? fmt(sp.max) : '—');
  }).filter(Boolean);
  h += `<p class="alloc-s">${T('現状：{0}', st.join('<br>'))}</p>`;
  h += `<p class="alloc-s"><b>${a.met ? T('現状で目標（{0}）を満たしています。', tName) : T('現状では目標（{0}）を満たしていません。', tName)}</b></p>`;
  const u = a.uniform;
  if (!a.vars.length) h += `<p class="alloc-s">${T('調整できる項目がありません（実測分布と組付けの遊びは対象外）。')}</p>`;
  else if (u.k === null) h += `<p class="alloc-s"><b>${T('案A')}</b>${T('：調整できる項目の公差をすべて0にしても届きません。対象外の項目（実測分布・組付けの遊び）か、平均の位置が原因です。')}</p>`;
  else {
    const pct = Math.round((u.k - 1) * 100);
    const msg = u.cap ? T('全項目の公差を10倍以上に広げても成立します。')
      : u.k >= 1 ? T('全項目の公差を <b>×{0}</b>（{1}%）まで広げても成立します。', u.k.toFixed(3), (pct >= 0 ? '+' : '') + pct)
      : T('全項目の公差を <b>×{0}</b>（{1}%）に縮めれば成立します。', u.k.toFixed(3), pct);
    h += `<p class="alloc-s"><b>${T('案A　全項目を同じ倍率で変える')}</b>${T('：')}${msg}${u.cap ? '' : ` <button class="sm" data-apply="u">${T('この案を反映')}</button>`}</p>`;
    if (!u.cap) {
      const chg = a.vars.map(v => T('{0}：{1} → {2}', esc(allocLabel(p, v)), allocTol(p, v), allocTol(p, v, u.k))).join('<br>');
      h += `<details class="note"><summary>${T('変更後の公差')}</summary><p class="note">${chg}</p></details>`;
    }
  }
  if (a.vars.length) {
    const rows = a.single.map((s, n) => ({s, n})).sort((x, y) => (y.s.k ?? -1) - (x.s.k ?? -1));
    h += `<p class="alloc-s"><b>${T('案B　1項目だけ変える')}</b>${T('（効きやすい順）')}</p><div class="scroll"><table class="tb"><thead><tr><th class="l">${T('項目')}</th><th>${T('現在')}</th><th>${T('必要（上限）')}</th><th>${T('倍率')}</th><th></th></tr></thead><tbody>`;
    h += rows.map(({s, n}) => {
      const v = a.vars[n];
      const need = s.k === null ? T('この項目だけでは不可') : s.cap ? T('10倍以上でも可') : allocTol(p, v, s.k);
      const kk = s.k === null ? '—' : s.cap ? '≥10' : '×' + s.k.toFixed(3);
      const btn = s.k !== null && !s.cap ? `<button class="sm" data-apply="s${n}">${T('反映')}</button>` : '';
      return `<tr><td class="l">${esc(allocLabel(p, v))}</td><td>${allocTol(p, v)}</td><td>${need}</td><td>${kk}</td><td>${btn}</td></tr>`;
    }).join('');
    h += '</tbody></table></div>';
  }
  if (target.type === 'cpk') a.center.forEach((c, k) => {
    if (c === null) return;
    const sp = p.spec[k], half = (sp.max - sp.min) / 2;
    if (Math.abs(c) > half * 0.02) h += `<p class="note">${names.length > 1 ? T('{0}：', esc(names[k])) : ''}${T('平均が規格の中心から{0}ずれています。基準寸法などで{1}寄せると中心に来て、必要な公差は緩くなります。', fmt(-c), (c > 0 ? '+' : '') + fmt(c))}</p>`;
  });
  if (p.mode === '1d') {
    const ex = p.items.filter(it => it.dist === 'meas' || it.type === 'float').map(it => esc(it.name));
    if (ex.length) h += `<p class="note">${T('対象外（固定として計算）：{0}', ex.join(T('、')))}</p>`;
  }
  h += `<p class="note">${T('逆算は正規近似（統計±3σ）とワーストケースで行い、モンテカルロは使っていません。公差域の中心は変えません。反映すると公差は0.001単位に切り捨てます。位置度はφtだけを変え、ボーナス公差のもとのサイズ公差は変えません。')}</p>`;
  $('allocBox').innerHTML = h;
}
$('allocBox').addEventListener('click', e => {
  const b = e.target.closest('[data-apply]'); if (!b || !lastAlloc) return;
  const {a, p} = lastAlloc, key = b.dataset.apply;
  const pairs = key === 'u' ? a.vars.map(v => [v, a.uniform.k]) : [[a.vars[+key.slice(1)], a.single[+key.slice(1)].k]];
  for (const [v, k] of pairs) {
    if (p.mode === '1d') {
      const it = state.d1.items[p.items[v.i].idx];
      if (it.type === 'dim') { const c = (it.up + it.lo) / 2, hn = floor3(k * (it.up - it.lo) / 2); it.up = +(c + hn).toFixed(4); it.lo = +(c - hn).toFixed(4); }
      else it.t = floor3(k * it.t);
    } else {
      const q = state.d2.vecs[p.vecs[v.i].idx], [uk, lk] = v.part === 'l' ? ['lup', 'llo'] : ['aup', 'alo'];
      const c = (q[uk] + q[lk]) / 2, hn = floor3(k * (q[uk] - q[lk]) / 2);
      q[uk] = +(c + hn).toFixed(4); q[lk] = +(c - hn).toFixed(4);
    }
  }
  commit(); save(); renderInputs(); calc();
  notice(T('逆算の結果を公差に反映しました。「元に戻す」で戻せます。'));
});

const caseCache = new Map();
function caseResult(mode, data){
  const p = prepare(mode, data);
  if (p.empty) return null;
  const res = compute(p, 0);
  const nC = Math.min(state.n, 100000);
  if (nC > 0) {
    const key = JSON.stringify([mode, data, nC]);
    const c = caseCache.get(key);
    if (c && c !== 'pending') return {p, res: c, pending: false};
    if (!c) {
      caseCache.set(key, 'pending');
      runJob({mode, items: p.items, vecs: p.vecs, opt: p.opt, n: nC}, m => { if (!m.error) { caseCache.set(key, m.r); renderCases(); } });
    }
    return {p, res, pending: true};
  }
  return {p, res, pending: false};
}
function renderCases(){
  const list = [{name: T('現在の入力'), cur: true, mode: state.mode, data: state.mode === '1d' ? state.d1 : state.d2}, ...cases.map((c, i) => ({...c, i}))];
  let h = `<div class="scroll"><table class="tb wide"><thead><tr><th class="l">${T('ケース')}</th><th class="l">${T('出力')}</th><th>${T('ワーストケース')}</th><th>${T('統計 ±3σ')}</th><th>Cpk</th><th>${T('規格外れ率<br>MC / 正規')}</th><th>${T('判定')}</th><th></th></tr></thead><tbody>`;
  for (const c of list) {
    let rr;
    if (c.cur) rr = last ? {p: last.p, res: last.res, pending: last.pending} : null;
    else rr = caseResult(c.mode, c.data);
    const ops = c.cur ? '' : `<div class="ops"><button class="sm" data-cload="${c.i}">${T('呼び出す')}</button><button class="sm" data-cdel="${c.i}">${T('削除')}</button></div>`;
    const title = `${esc(c.name)}<br><span class="sub" style="color:var(--ink2);font-size:11px">${c.mode === '1d' ? T('1次元') : T('2次元')}</span>`;
    if (!rr) { h += `<tr${c.cur ? ' class="cur"' : ''}><td class="l">${title}</td><td class="l" colspan="6">${T('計算できる項目がありません')}</td><td>${ops}</td></tr>`; continue; }
    const outs = rr.res.outs, nm = outNames(c.mode, c.mode === '2d' ? c.data : state.d2);
    outs.forEach((o, k) => {
      const mc = rr.pending ? '…' : o.mc ? ppmText(o.mc.ppm) : '—';
      const v = o.verdict ? `<span class="v-${o.verdict}">${{ok:T('合格'), warn:T('条件付き'), ng:T('不合格')}[o.verdict]}</span>` : '—';
      h += `<tr${c.cur ? ' class="cur"' : ''}>${k === 0 ? `<td class="l" rowspan="${outs.length}">${title}</td>` : ''}<td class="l">${esc(nm[k])}</td>
        <td>${T('{0} 〜 {1}', fmt(o.wcMin), fmt(o.wcMax))}</td><td>${T('{0} 〜 {1}', fmt(o.stMin), fmt(o.stMax))}</td><td>${fmtCpk(o.cpk)}</td>
        <td>${mc} / ${ppmText(o.ppmNormal)}</td><td>${v}</td>${k === 0 ? `<td rowspan="${outs.length}">${ops}</td>` : ''}</tr>`;
    });
  }
  h += '</tbody></table></div>';
  if (!cases.length) h += `<p class="note">${T('対策前・対策後のように入力を保存しておくと、ここに並べて比べられます。ケースはこの端末のブラウザに保存されます（元に戻すの対象外）。')}</p>`;
  $('casesBox').innerHTML = h;
}
$('caseSave').onclick = () => {
  const name = $('caseName').value.trim() || T('ケース{0}', cases.length + 1);
  cases.push({name, saved: new Date().toISOString(), mode: state.mode, data: clone(state.mode === '1d' ? state.d1 : state.d2)});
  saveCases(); $('caseName').value = ''; renderCases();
};
$('casesBox').addEventListener('click', e => {
  const ld = e.target.closest('[data-cload]'), dl = e.target.closest('[data-cdel]');
  if (ld) {
    const c = cases[+ld.dataset.cload];
    state.mode = c.mode; state[c.mode === '1d' ? 'd1' : 'd2'] = clone(c.data); sel = null;
    commit(); save(); renderInputs(); calc();
    notice(T('「{0}」を呼び出しました。呼び出す前の入力には「元に戻す」で戻れます。', c.name));
  } else if (dl) {
    const c = cases[+dl.dataset.cdel];
    if (confirm(T('ケース「{0}」を削除しますか？（元に戻せません）', c.name))) { cases.splice(+dl.dataset.cdel, 1); saveCases(); renderCases(); }
  }
});

const b64u = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = str => { str = str.replace(/-/g, '+').replace(/_/g, '/'); while (str.length % 4) str += '='; const bin = atob(str), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a; };
async function encodeShare(){
  const bytes = new TextEncoder().encode(snap());
  if (typeof CompressionStream === 'function') {
    try { return 'z=' + b64u(new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer())); } catch(e) {}
  }
  return 'j=' + b64u(bytes);
}
async function decodeShare(hash){
  const m = /^#?(z|j)=([A-Za-z0-9_-]+)$/.exec(hash); if (!m) return null;
  let bytes = unb64u(m[2]);
  if (m[1] === 'z') bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  return JSON.parse(new TextDecoder().decode(bytes));
}
async function loadFromHash(){
  if (!/^#(z|j)=/.test(location.hash)) return;
  try {
    const d = await decodeShare(location.hash);
    const s = sanitize(d);
    if (commitTimer) commit();
    state = s.state; sel = null;
    commit(); save(); renderInputs(); calc();
    notice(T('共有URLの内容を読み込みました。読み込む前の入力には「元に戻す」で戻れます。') + (s.dropped ? T('（読めない項目{0}件を外しました）', s.dropped) : ''));
  } catch(e) { notice(T('共有URLを読み込めませんでした（URLが途中で切れている可能性があります）。')); }
  history.replaceState(null, '', location.pathname + location.search);
}
$('share').onclick = async () => {
  if (commitTimer) commit();
  $('shareUrl').value = location.href.split('#')[0] + '#' + await encodeShare();
  $('sharePanel').hidden = false; $('shareUrl').select();
};
$('shareCopy').onclick = async () => {
  try { await navigator.clipboard.writeText($('shareUrl').value); $('shareCopy').textContent = T('コピーしました'); }
  catch(e) { $('shareUrl').select(); try { document.execCommand('copy'); $('shareCopy').textContent = T('コピーしました'); } catch(_) { $('shareCopy').textContent = T('手動でコピー'); } }
  setTimeout(() => $('shareCopy').textContent = T('コピー'), 2000);
};
$('shareClose').onclick = () => { $('sharePanel').hidden = true; };
addEventListener('hashchange', loadFromHash);

function nowText(){ const d = new Date(), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`; }
function itemValueText(it){
  let s;
  if (it.type === 'dim') s = T('{0}（{1}）', fmtT(it.nom), tolText(it));
  else if (it.type === 'prof') s = `t ${fmtT(it.t)}`;
  else if (it.type === 'pos') s = `φ${fmtT(it.t)}${it.mmc ? T(' Ⓜ（サイズ{0}/{1}）', sgn(it.sup), sgn(it.slo)) : ''}`;
  else s = T('穴{0} {1}/{2}、軸{3} {4}/{5}', fmtT(it.hnom), sgn(it.hup), sgn(it.hlo), fmtT(it.fnom), sgn(it.fup), sgn(it.flo));
  return s;
}
function distText(o){
  let s = DIST_NAME[o.dist] || o.dist;
  if (o.dist === 'cpk') s += o.shift ? T('（Cpk {0}、平均のずれ{1}）', fmtT(o.cpk), fmtT(o.shift)) : T('（Cpk {0}）', fmtT(o.cpk));
  if (o.dist === 'meas') s += T('（平均{0}、σ {1}）', fmtT(o.mean), fmtT(o.sd));
  return s;
}
function buildReport(){
  if (state.mode === 'hole') { $('report').innerHTML = `<p>${T('「穴とボルト」のタブはレポート印刷に対応していません。ほかのタブで印刷してください。')}</p>`; return; }
  if (!last) { $('report').innerHTML = `<p>${T('計算できる入力がありません。')}</p>`; return; }
  const p = last.p, names = outNames(), o0 = last.res.outs;
  let h = `<h1>${T('公差積み上げ計算 レポート')}</h1><p>${T('作成：{0}　計算の種類：{1}　モンテカルロ：{2}', nowText(), p.mode === '1d' ? T('1次元') : T('2次元ベクトルループ'), state.n ? T('{0}回（乱数の種1）', numL(state.n)) : T('行わない'))}</p>`;
  h += `<h2>${T('入力')}</h2><table class="tb"><thead><tr>`;
  if (p.mode === '1d') {
    h += `<th class="l">#</th><th class="l">${T('名称')}</th><th class="l">${T('種類')}</th><th>${T('係数')}</th><th class="l">${T('値')}</th><th class="l">${T('分布')}</th><th>${T('±半幅')}</th></tr></thead><tbody>`;
    h += p.items.map((it, k) => `<tr><td class="l">${it.idx + 1}</td><td class="l">${esc(it.name)}</td><td class="l">${TYPE_NAME[it.type]}</td><td>${fmtT(it.coef)}</td><td class="l">${itemValueText(it)}</td><td class="l">${distText(it)}</td><td>${fmtT(o0[0].contrib[k].h)}</td></tr>`).join('');
  } else {
    h += `<th class="l">#</th><th class="l">${T('名称')}</th><th>${T('長さ')}</th><th>${T('角度（°）')}</th><th class="l">${T('角度の基準')}</th><th class="l">${T('分布')}</th></tr></thead><tbody>`;
    h += p.vecs.map(v => `<tr><td class="l">${v.idx + 1}</td><td class="l">${esc(v.name)}</td><td>${fmtT(v.ln)} ${sgn(v.lup)}/${sgn(v.llo)}</td><td>${fmtT(v.an)} ${sgn(v.aup)}/${sgn(v.alo)}</td><td class="l">${v.rel ? T('前のベクトルから') : T('x軸から')}</td><td class="l">${distText(v)}</td></tr>`).join('');
  }
  h += '</tbody></table>';
  if (p.mode === '2d') h += `<p>${T('測定方向{0}°、目標点 ({1}, {2})', fmtT(p.opt.phi), fmtT(p.opt.tx), fmtT(p.opt.ty))}</p>`;
  if (p.errs.length) h += `<p>${T('入力に不備があり計算から外した行：{0}', p.errs.map(i => i + 1).reduce((x, y) => T('{0}・{1}', x, y)))}</p>`;
  const specT = p.spec.map((sp, k) => esc(names[k]) + ' ' + T('{0} 〜 {1}', isNum(sp.min) ? fmt(sp.min) : '—', isNum(sp.max) ? fmt(sp.max) : '—')).join(T('　'));
  h += `<p>${T('規格：{0}', specT)}</p>`;
  h += `<h2>${T('結果')}</h2>` + $('resBox').innerHTML;
  h += `<h2>${T('図')}</h2>`;
  (p.mode === '1d' ? ['blockFig', 'distFig0'] : ['vecFig', 'distFig0', 'distFig1']).forEach(id => { h += `<div class="fig">${$(id).innerHTML}</div>`; });
  h += `<h2>${T('寄与率')}</h2><table class="tb"><thead><tr><th class="l">${T('項目')}</th><th>${T('±半幅')}</th><th>${T('係数・感度')}</th>` + (p.mode === '1d' ? `<th>${T('統計の寄与')}</th><th>${T('WCの寄与')}</th>` : `<th>${T('{0}の寄与', esc(names[0]))}</th><th>${T('{0}の寄与', esc(names[1]))}</th>`) + '</tr></thead><tbody>';
  if (p.mode === '1d') h += p.items.map((it, k) => { const c = o0[0].contrib[k]; return `<tr><td class="l">${esc(it.name)}</td><td>${fmtT(c.h)}</td><td>${fmtT(c.a)}</td><td>${pctT(c.var)}</td><td>${pctT(c.wc)}</td></tr>`; }).join('');
  else p.vecs.forEach((v, i) => [T('長さ'), T('角度')].forEach((t, j) => { const k = 2 * i + j, c0 = o0[0].contrib[k], c1 = o0[1].contrib[k]; h += `<tr><td class="l">${esc(v.name)} ${t}</td><td>${fmtT(c0.h)}</td><td>${fmtT(c0.a)} / ${fmtT(c1.a)}</td><td>${pctT(c0.var)}</td><td>${pctT(c1.var)}</td></tr>`; }));
  h += '</tbody></table>';
  if (lastAlloc && lastAlloc.a.hasSpec) h += `<h2>${T('必要な公差の逆算（目標：{0}）', lastAlloc.target.type === 'wc' ? T('ワーストケースで規格内') : T('出力のCpk ≥ {0}', fmtT(lastAlloc.target.cpk)))}</h2>` + $('allocBox').innerHTML.replace(/<details[^>]*>/g, '<details open>');
  h += `<h2>${T('計算の前提')}</h2><p class="note">${T('ワーストケース：各項目の |係数|×公差の半幅 の和（2次元は感度係数による線形近似）。統計：各項目の分布から求めたσに係数を掛けた二乗和平方根（正規分布の項目は公差＝±3σ）。判定：全部品が公差内である前提でワーストケースが規格内なら合格、統計（モンテカルロの0.135〜99.865%、なければ ±3σ）で規格内なら条件付き、それ以外は不合格。')}</p>`;
  $('report').innerHTML = h;
}
async function waitMC(){ for (let i = 0; i < 100 && last && last.pending; i++) await new Promise(r => setTimeout(r, 100)); }
$('print').onclick = async () => { await waitMC(); buildReport(); window.print(); };
addEventListener('beforeprint', buildReport);

$('exp').onclick = () => {
  const blob = new Blob([JSON.stringify({...JSON.parse(snap()), cases}, null, 2)], {type: 'application/json'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'stackup.json'; a.click();
  URL.revokeObjectURL(a.href);
};
$('imp').onclick = () => $('file').click();
$('file').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (!d || typeof d !== 'object' || !(Array.isArray(d.rows) || d.d1 || d.d2 || d.d3)) throw 0;
    const s = sanitize(d);
    if (commitTimer) commit();
    state = s.state; sel = null;
    let added = 0;
    if (Array.isArray(d.cases)) { const cs = d.cases.map(sanCase).filter(Boolean); cases.push(...cs); added = cs.length; saveCases(); }
    commit(); save(); renderInputs(); calc();
    notice(T('ファイルを読み込みました。') + (added ? T('ケース{0}件を一覧に追加しました。', added) : '') + (s.dropped ? T('読めない項目{0}件を外しました。', s.dropped) : '') + T('読み込む前の入力には「元に戻す」で戻れます。'));
  } catch(_) { notice(T('読み込めない形式のファイルでした。')); }
  e.target.value = '';
};

const HKEYS = {a: ['nom','up','lo','t','th'], b: ['nom','up','lo','t','th'], f: ['nom','up','lo']};
const HKEYS_FIX = {a: HKEYS.a, b: ['t','th'], f: HKEYS.f};
let h3 = {yaw: -32, el: 30}, hdrag = null;
const hkeys = d => d.kind === 'fixed' ? HKEYS_FIX : HKEYS;
function checkHole(d){
  const bad = [];
  for (const [g, ks] of Object.entries(hkeys(d))) for (const k of ks) if (!isNum(d[g][k])) bad.push(g + '.' + k);
  if (bad.length) return {bad, msg: T('数値が未入力か、正しくありません。')};
  for (const g of d.kind === 'fixed' ? ['a', 'f'] : ['a', 'b', 'f']) if (d[g].up < d[g].lo) return {bad: [g + '.up', g + '.lo'], msg: T('上の許容差が下の許容差より小さくなっています。')};
  for (const g of ['a', 'b']) if (d[g].t < 0) return {bad: [g + '.t'], msg: T('位置度が負になっています。')};
  for (const g of ['a', 'b']) if (!(d[g].th > 0)) return {bad: [g + '.th'], msg: T('板厚は 0 より大きくしてください。')};
  for (const g of d.kind === 'fixed' ? ['a', 'f'] : ['a', 'b', 'f']) if (!(d[g].nom + d[g].lo > 0)) return {bad: [g + '.nom', g + '.lo'], msg: T('最小径が 0 以下になっています。')};
  return null;
}
function holeFld(g, k, label, v){
  return `<label class="fld"><span>${label}</span><input type="number" step="any" inputmode="decimal" data-h="${g}.${k}" value="${v ?? ''}"></label>`;
}
function renderHoleInputs(){
  const d = state.d3, fixed = d.kind === 'fixed';
  $('hKind').value = d.kind;
  const hole = (g, name, cls, full) => `<div class="hgrp ${cls}"><h3><i></i>${name}</h3><div class="g">` +
    (full ? holeFld(g, 'nom', T('穴の基準径'), d[g].nom) + holeFld(g, 'up', T('上の許容差'), d[g].up) + holeFld(g, 'lo', T('下の許容差'), d[g].lo) : '') +
    holeFld(g, 't', T('位置度φ'), d[g].t) + holeFld(g, 'th', T('板厚'), d[g].th) +
    (full ? `<label class="chk"><input type="checkbox" data-h="${g}.mmc"${d[g].mmc ? ' checked' : ''}> ${T('Ⓜ（最大実体公差方式）')}</label>` : '') + '</div></div>';
  $('hInputs').innerHTML = hole('a', T('板A の穴（キリ穴）'), 'ca', true) +
    hole('b', fixed ? T('板B の穴（ねじ穴・圧入穴）') : T('板B の穴（キリ穴）'), 'cb', !fixed) +
    `<div class="hgrp cf"><h3><i></i>${T('ボルト・ピン')}</h3><div class="g">` +
    holeFld('f', 'nom', T('基準径'), d.f.nom) + holeFld('f', 'up', T('上の許容差'), d.f.up) + holeFld('f', 'lo', T('下の許容差'), d.f.lo) +
    '</div></div><div class="err" id="hErr"></div>';
  $('hSep').checked = d.view.sep;
  $('hMag').value = String(d.view.mag);
}
function holeView(d){
  if (d.view.worst) return holeWorstView(d);
  const L = holeLimits(d), v = d.view, c = (x, lo, hi, def) => isNum(x) ? Math.min(hi, Math.max(lo, x)) : def;
  const s = {da: c(v.da, L.a.min, L.a.max, L.a.min), db: L.fixed ? null : c(v.db, L.b.min, L.b.max, L.b.min), f: c(v.f, L.f.min, L.f.max, L.f.max)};
  const z = holeZones(d, s);
  const cl = (x, y, r) => { x = isNum(x) ? x : 0; y = isNum(y) ? y : 0; const m = Math.hypot(x, y); return m > r && m > 0 ? [x * r / m, y * r / m] : [x, y]; };
  [s.ax, s.ay] = cl(v.ax, v.ay, z.za / 2);
  [s.bx, s.by] = cl(v.bx, v.by, z.zb / 2);
  return s;
}
function setHoleView(s){ state.d3.view = {worst: false, mag: state.d3.view.mag, sep: state.d3.view.sep, ...s}; }
const mm = v => T('{0} mm', fmt(v));
function renderHole(){
  const d = state.d3, c = checkHole(d);
  $('hInputs').querySelectorAll('input[data-h]').forEach(inp => inp.classList.toggle('bad', !!c && c.bad.includes(inp.dataset.h)));
  if ($('hErr')) $('hErr').textContent = c ? c.msg : '';
  if (c) { hCtlSig = ''; ['hRes', 'h3d', 'htop', 'hLegend', 'hCtl'].forEach(id => $(id).innerHTML = ''); $('hStat').className = 'hstat'; $('hStat').textContent = T('入力を直すと、結果と図が出ます。'); return; }
  const r = holeCalc(d), L = r.lim, fixed = L.fixed;
  const row = (k, v, cls = '') => `<tr class="${cls}"><td class="k">${k}</td><td>${v}</td></tr>`;
  let h = '<table class="res"><tbody>';
  h += row(T('穴Aの最小径（MMC）H<sub>A</sub>'), mm(L.a.min));
  if (!fixed) h += row(T('穴Bの最小径（MMC）H<sub>B</sub>'), mm(L.b.min));
  h += row(T('ボルトの最大径（MMC）F'), mm(L.f.max));
  h += row(fixed ? T('位置度に使えるすき間 H<sub>A</sub> − F') : T('位置度に使えるすき間 H<sub>A</sub> + H<sub>B</sub> − 2F'), mm(r.allow));
  h += row(T('指示した位置度の合計 T<sub>A</sub> + T<sub>B</sub>'), mm(r.sum));
  h += row(T('余裕（直径）'), `<span class="${r.ok ? 'v-ok' : 'v-ng'}">${mm(r.margin)}</span>`, 'big');
  h += '</tbody></table>';
  const tightName = r.tight.length ? r.tight.map(g => g === 'a' ? T('穴A') : T('穴B')).reduce((x, y) => T('{0}・{1}', x, y)) : '';
  h += r.ok ? `<div class="verdict ok">${T('○ 最悪の状態でも通ります（余裕 {0}）。', mm(r.margin))}</div>`
       : r.tight.length ? `<div class="verdict ng">${T('✕ 通らないことがあります。{0}の最小径がボルトの最大径より小さく、位置度が 0 でもボルトが入りません。', tightName)}</div>`
       : `<div class="verdict ng">${T('✕ 通らないことがあります（{0} 足りません）。位置度を詰めるか、穴を大きく・ボルトを細くしてください。', mm(-r.margin))}</div>`;
  h += `<p class="note">${fixed ? T('最悪の状態：穴Aは最小径、ボルトは最大径で、2 つの穴の中心が公差域の端で逆向きにずれたとき。ボルトは板Bの穴の軸にあるので、板Aの穴のすき間（H<sub>A</sub> − F）で 2 つの位置度を吸収します（ASME Y14.5 の固定ファスナーの式 T<sub>1</sub> + T<sub>2</sub> = H − F と同じ考え方）。')
                                : T('最悪の状態：穴は最小径、ボルトは最大径で、2 つの穴の中心が公差域の端で逆向きにずれたとき。ボルトは両方の穴のすき間の重なりを通るので、2 つのすき間の和で 2 つの位置度を吸収します（両方の穴が同じ大きさなら、ASME Y14.5 の浮動ファスナーの式 T = H − F を板ごとに使うのと同じ）。')}</p>`;
  const lim = v => isNum(v) && v >= 0 ? T('φ{0} 以下', fmt(v)) : T('成立しない（すき間が足りない）');
  h += `<h3>${T('許される位置度')}</h3><table class="res"><tbody>`;
  h += row(T('2 つの合計 T<sub>A</sub> + T<sub>B</sub>'), lim(r.allow));
  h += row(T('等分したときの各値'), lim(r.equal));
  h += row(T('穴Bを今の φ{0} にしたときの穴A', fmt(d.b.t)), lim(r.aMax));
  h += row(T('穴Aを今の φ{0} にしたときの穴B', fmt(d.a.t)), lim(r.bMax));
  h += '</tbody></table>';
  const mmcNotes = [];
  for (const [g, nm] of [['a', T('穴A')], ['b', T('穴B')]]) {
    if (g === 'b' && fixed) continue;
    const w = L[g].max - L[g].min;
    if (d[g].mmc && w > 0) mmcNotes.push(T('{0}が最大径 φ{1} に仕上がると、位置度の公差域は φ{2} に広がります（ボーナス {3}）。すき間も同じ {3} だけ広がるので、最悪の余裕は変わりません。', nm, fmt(L[g].max), fmt(d[g].t + w), fmt(w)));
    else if (!d[g].mmc && w > 0) mmcNotes.push(T('{0}にⓂ が無いので、穴が大きく仕上がっても公差域は φ{1} のままです（すき間だけが広がります）。', nm, fmt(d[g].t)));
  }
  if (mmcNotes.length) h += `<h3>${T('Ⓜ（ボーナス公差）の効き方')}</h3>` + mmcNotes.map(x => `<p class="note">${x}</p>`).join('');
  $('hRes').innerHTML = h;
  renderHoleFigs();
}
function holeGeo(){
  const d = state.d3, s = holeView(d), fit = holeFit(d, s), m = d.view.mag, L = holeLimits(d);
  const rf = s.f / 2;
  const RA = rf + m * (s.da - s.f) / 2, RB = L.fixed ? rf : rf + m * (s.db - s.f) / 2;
  const zmax = g => (d[g].t + (d[g].mmc && !(g === 'b' && L.fixed) ? L[g].max - L[g].min : 0)) * m / 2;
  return {d, s, fit, m, L, rf, RA, RB, A: [s.ax * m, s.ay * m], B: [s.bx * m, s.by * m], bolt: [fit.bolt[0] * m, fit.bolt[1] * m],
          zA: fit.za * m / 2, zB: fit.zb * m / 2, zAmax: zmax('a'), zBmax: zmax('b')};
}
function svgEl(tag, a, parent){
  const e = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(a)) if (v !== null && v !== undefined) e.setAttribute(k, v);
  if (parent) parent.appendChild(e);
  return e;
}
function renderHoleFigs(){
  if (state.mode !== 'hole' || checkHole(state.d3)) return;
  const G = holeGeo();
  renderTop(G); render3D(G); renderHoleCtl(G);
}
function renderTop(G){
  const W = Math.max(300, Math.min(560, $('htop').clientWidth || 560)), H = W, cx = W / 2, cy = H / 2;
  const ext = Math.max(G.RA + Math.max(G.zAmax, Math.hypot(...G.A)), G.RB + Math.max(G.zBmax, Math.hypot(...G.B)), G.rf) * 1.12;
  const k = (W / 2 - 14) / ext, X = x => cx + x * k, Y = y => cy - y * k;
  const svg = svgEl('svg', {viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': T('真上から見た図')});
  svgEl('line', {x1: 8, y1: cy, x2: W - 8, y2: cy, stroke: 'var(--grid)', 'stroke-width': 1}, svg);
  svgEl('line', {x1: cx, y1: 8, x2: cx, y2: H - 8, stroke: 'var(--grid)', 'stroke-width': 1}, svg);
  const circ = (c, r, a) => svgEl('circle', {cx: X(c[0]), cy: Y(c[1]), r: Math.max(0, r * k), fill: 'none', ...a}, svg);
  const ng = !G.fit.ok;
  circ([0, 0], G.zAmax, {stroke: 'var(--s1)', 'stroke-width': 1, 'stroke-dasharray': '1 3', opacity: G.zAmax > G.zA + 1e-12 ? 1 : 0});
  circ([0, 0], G.zBmax, {stroke: 'var(--s2)', 'stroke-width': 1, 'stroke-dasharray': '1 3', opacity: G.zBmax > G.zB + 1e-12 ? 1 : 0});
  circ([0, 0], G.zA, {stroke: 'var(--s1)', 'stroke-width': 1.5, 'stroke-dasharray': '5 3'});
  circ([0, 0], G.zB, {stroke: 'var(--s2)', 'stroke-width': 1.5, 'stroke-dasharray': '5 3'});
  circ(G.bolt, G.rf, {fill: ng ? 'var(--ng)' : 'var(--bar2)', 'fill-opacity': ng ? 0.35 : 0.45, stroke: ng ? 'var(--ng)' : 'var(--ink2)', 'stroke-width': ng ? 2 : 1});
  circ(G.A, G.RA, {stroke: 'var(--s1)', 'stroke-width': 2});
  circ(G.B, G.RB, {stroke: 'var(--s2)', 'stroke-width': 2, 'stroke-dasharray': G.L.fixed ? '6 3' : null});
  svgEl('path', {d: `M${cx - 6} ${cy}h12M${cx} ${cy - 6}v12`, stroke: 'var(--ink)', 'stroke-width': 1.5}, svg);
  for (const [c, col, lab, key] of [[G.B, 'var(--s2)', 'B', 'b'], [G.A, 'var(--s1)', 'A', 'a']]) {
    const g = svgEl('g', {'data-hd': key, style: 'cursor:move'}, svg);
    svgEl('circle', {cx: X(c[0]), cy: Y(c[1]), r: 16, fill: 'transparent'}, g);
    svgEl('circle', {cx: X(c[0]), cy: Y(c[1]), r: 5, fill: col, stroke: 'var(--surface)', 'stroke-width': 1.5}, g);
    const t = svgEl('text', {x: X(c[0]) + (key === 'a' ? 8 : -8), y: Y(c[1]) - 8, 'font-size': 12, 'font-weight': 700, fill: col, 'text-anchor': key === 'a' ? 'start' : 'end'}, g);
    t.textContent = lab;
  }
  if (G.m !== 1) { const t = svgEl('text', {x: 10, y: 18, 'font-size': 12, fill: 'var(--ink2)'}, svg); t.textContent = T('ずれとすき間を ×{0} で表示', G.m); }
  const t2 = svgEl('text', {x: 10, y: H - 10, 'font-size': 12, fill: 'var(--ink2)'}, svg); t2.textContent = T('＋ 真位置');
  $('htop').replaceChildren(svg);
  FIG.htop = {k, cx, cy, m: G.m};
  const sw = (a) => `<svg viewBox="0 0 22 12"><line x1="1" y1="6" x2="21" y2="6" ${a}/></svg>`;
  $('hLegend').innerHTML = [
    [sw('stroke="var(--s1)" stroke-width="2"'), T('穴A')], [sw('stroke="var(--s2)" stroke-width="2"' + (G.L.fixed ? ' stroke-dasharray="6 3"' : '')), G.L.fixed ? T('穴B（ねじ穴・圧入穴）') : T('穴B')],
    [sw('stroke="var(--ink2)" stroke-width="6" opacity=".5"'), T('ボルト')], [sw('stroke="var(--ink2)" stroke-width="1.5" stroke-dasharray="5 3"'), T('位置度の公差域')],
    [sw('stroke="var(--ink2)" stroke-width="1" stroke-dasharray="1 3"'), T('Ⓜ で最大まで広がった公差域')]
  ].map(([i, t]) => `<span>${i}${t}</span>`).join('');
  const st = $('hStat'), f = G.fit;
  st.className = 'hstat ' + (f.ok ? 'ok' : 'ng');
  if (!(f.ra >= 0 && f.rb >= 0)) st.textContent = T('✕ 当たる：ボルトが穴より太い');
  else st.textContent = f.ok ? T('○ 通る：穴どうしの芯は {0} 離れていて、あと {1} 離れても通ります', mm(f.D), mm(f.gap))
                            : T('✕ 当たる：穴どうしの芯は {0} 離れていて、{1} 食い込みます', mm(f.D), mm(-f.gap));
}
let hCtlSig = '';
function renderHoleCtl(G){
  const L = G.L, s = G.s;
  const ranges = [['da', T('穴Aの仕上がり径'), s.da, L.a], ...(L.fixed ? [] : [['db', T('穴Bの仕上がり径'), s.db, L.b]]), ['f', T('ボルトの仕上がり径'), s.f, L.f]];
  const sig = JSON.stringify(ranges.map(r => [r[0], r[3]]));
  if (sig !== hCtlSig) {
    hCtlSig = sig;
    $('hCtl').innerHTML = ranges.map(([key, label, v, l]) => `<div><label for="hr-${key}">${label} <span class="v" data-hv="${key}"></span></label><input type="range" id="hr-${key}" data-hr="${key}" min="${l.min}" max="${l.max}" step="${(l.max - l.min) / 200 || 1}"${l.max > l.min ? '' : ' disabled'}></div>`).join('') + (ranges.length % 2 ? '<div></div>' : '') +
      `<div><label>${T('穴Aのずれ')} <span class="v" data-hv="oa"></span></label></div><div><label>${T('穴Bのずれ')} <span class="v" data-hv="ob"></span></label></div>`;
  }
  const put = (k, t) => { const e = $('hCtl').querySelector(`[data-hv="${k}"]`); if (e) e.textContent = t; };
  for (const [key, , v] of ranges) {
    put(key, 'φ' + fmt(v));
    const inp = $('hr-' + key); if (document.activeElement !== inp) inp.value = v;
  }
  put('oa', T('{0}（公差域の半径 {1}）', fmt(Math.hypot(s.ax, s.ay)), fmt(G.fit.za / 2)));
  put('ob', T('{0}（公差域の半径 {1}）', fmt(Math.hypot(s.bx, s.by)), fmt(G.fit.zb / 2)));
}
function proj(p){
  const a = h3.yaw * Math.PI / 180, e = h3.el * Math.PI / 180;
  const x1 = p[0] * Math.cos(a) - p[1] * Math.sin(a), y1 = p[0] * Math.sin(a) + p[1] * Math.cos(a);
  return [x1, -(p[2] * Math.cos(e) + y1 * Math.sin(e))];
}
function ring(c, r, z, n = 48){ return Array.from({length: n}, (_, i) => { const t = 2 * Math.PI * i / n; return [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t), z]; }); }
function hull(pts){
  const P = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of P) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (const p of P.reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
function render3D(G){
  const W = Math.max(300, Math.min(640, $('h3d').clientWidth || 640)), H = Math.round(W * 0.72);
  const d = G.d, fixed = G.L.fixed;
  const P = Math.max(G.RA, G.RB, G.rf * 1.8) * 2.3;
  const thA = d.a.th, thB = d.b.th, gap = d.view.sep ? Math.max(P * 0.9, G.rf * 3) : 0;
  const zB0 = 0, zB1 = thB, zA0 = thB + gap, zA1 = zA0 + thA;
  const headH = G.rf * 1.3, nutH = G.rf * 1.6, rh = G.rf * 1.75;
  const zBot = fixed ? thB * 0.25 : zB0 - nutH - G.rf * 0.8, zTop = zA1 + headH;
  const zc = (zBot + zTop) / 2;
  const Rxy = Math.SQRT2 * P * 1.04, R = Math.hypot(Rxy, (zTop - zBot) / 2) * 1.02;
  const k = Math.min(W / 2 / Rxy, H / 2 / R), cx = W / 2, cy = H / 2;
  const S = p => { const q = proj([p[0], p[1], p[2] - zc]); return [cx + q[0] * k, cy + q[1] * k]; };
  const pts = a => a.map(S).map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' L');
  const svg = svgEl('svg', {viewBox: `0 0 ${W} ${H}`, role: 'img', tabindex: 0, 'aria-label': T('立体図（矢印キーで回せます）')});
  const ng = !G.fit.ok;
  const cyl = (c, r, z0, z1, fill, stroke, op = 1) => {
    const hp = hull(ring(c, r, z0).concat(ring(c, r, z1)).map(S));
    svgEl('path', {d: 'M' + hp.map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' L') + 'Z', fill, 'fill-opacity': op, stroke, 'stroke-width': 1}, svg);
    svgEl('path', {d: 'M' + pts(ring(c, r, z1)) + 'Z', fill: 'none', stroke, 'stroke-width': 1}, svg);
  };
  const boltFill = ng ? 'var(--ng)' : 'var(--bar2)', boltStroke = ng ? 'var(--ng)' : 'var(--ink2)';
  if (!fixed) cyl(G.bolt, rh, zB0 - nutH, zB0, boltFill, boltStroke, 0.35);
  cyl(G.bolt, G.rf, zBot, zA1, boltFill, boltStroke, 0.9);
  const plate = (z0, z1, hc, hr, col, zone, zoneMax, label) => {
    const sq = z => [[-P, -P, z], [P, -P, z], [P, P, z], [-P, P, z]];
    const top = sq(z1), bot = sq(z0);
    const faces = [0, 1, 2, 3].map(i => { const j = (i + 1) % 4; return [bot[i], bot[j], top[j], top[i]]; });
    faces.forEach(f => {
      const s2 = f.map(S), area = (s2[1][0] - s2[0][0]) * (s2[2][1] - s2[0][1]) - (s2[1][1] - s2[0][1]) * (s2[2][0] - s2[0][0]);
      if (area < 0) svgEl('path', {d: 'M' + pts(f) + 'Z', fill: 'var(--part)', 'fill-opacity': 0.55, stroke: 'var(--ink2)', 'stroke-width': 0.8}, svg);
    });
    const hole = ring(hc, hr, z1, 64).reverse();
    svgEl('path', {d: 'M' + pts(top) + 'Z M' + pts(hole) + 'Z', fill: 'var(--part)', 'fill-opacity': 0.45, 'fill-rule': 'evenodd', stroke: 'var(--ink2)', 'stroke-width': 0.8}, svg);
    const bt = ring(hc, hr, z0, 64).map(S), tp = ring(hc, hr, z1, 64).map(S);
    let iL = 0, iR = 0; tp.forEach((q, i) => { if (q[0] < tp[iL][0]) iL = i; if (q[0] > tp[iR][0]) iR = i; });
    svgEl('path', {d: 'M' + bt.map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' L') + 'Z', fill: 'none', stroke: col, 'stroke-width': 1, opacity: 0.6}, svg);
    for (const i of [iL, iR]) svgEl('line', {x1: tp[i][0], y1: tp[i][1], x2: bt[i][0], y2: bt[i][1], stroke: col, 'stroke-width': 1, opacity: 0.8}, svg);
    svgEl('path', {d: 'M' + tp.map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' L') + 'Z', fill: 'none', stroke: col, 'stroke-width': 2}, svg);
    svgEl('path', {d: 'M' + pts(ring([0, 0], zone, z1, 48)) + 'Z', fill: 'none', stroke: col, 'stroke-width': 1.2, 'stroke-dasharray': '4 3'}, svg);
    const lp = S([P, -P, z1]); const t = svgEl('text', {x: lp[0] + 6, y: lp[1] + 4, 'font-size': 12, fill: 'var(--ink2)'}, svg); t.textContent = label;
  };
  plate(zB0, zB1, G.B, G.RB, 'var(--s2)', G.zB, G.zBmax, fixed ? T('板B（ねじ穴）') : T('板B'));
  if (gap > 0) cyl(G.bolt, G.rf, zB1, zA0, boltFill, boltStroke, 0.9);
  plate(zA0, zA1, G.A, G.RA, 'var(--s1)', G.zA, G.zAmax, T('板A'));
  cyl(G.bolt, rh, zA1, zA1 + headH, boltFill, boltStroke, 0.3);
  const ax0 = S([0, 0, zBot - G.rf]), ax1 = S([0, 0, zTop + G.rf]);
  svgEl('line', {x1: ax0[0], y1: ax0[1], x2: ax1[0], y2: ax1[1], stroke: 'var(--ink)', 'stroke-width': 1, 'stroke-dasharray': '8 3 2 3'}, svg);
  const lb = S([G.bolt[0], G.bolt[1], zA1 + headH]);
  const tb = svgEl('text', {x: lb[0] + rh * k + 6, y: lb[1], 'font-size': 12, fill: ng ? 'var(--ng)' : 'var(--ink2)', 'font-weight': ng ? 700 : 400}, svg);
  tb.textContent = ng ? T('ボルト（当たる）') : T('ボルト');
  if (G.m !== 1) { const t = svgEl('text', {x: 10, y: 18, 'font-size': 12, fill: 'var(--ink2)'}, svg); t.textContent = T('ずれとすき間を ×{0} で表示', G.m); }
  const t3 = svgEl('text', {x: 10, y: H - 10, 'font-size': 12, fill: 'var(--ink2)'}, svg); t3.textContent = T('一点鎖線：真位置の軸');
  $('h3d').replaceChildren(svg);
}
function holeInput(e){
  const el = e.target; if (!el.dataset.h) return;
  const [g, k] = el.dataset.h.split('.');
  state.d3[g][k] = el.type === 'checkbox' ? el.checked : el.value === '' ? null : Number(el.value);
  save();
  if (el.type === 'checkbox') commit(); else commitLater();
  renderHole();
}
$('hInputs').addEventListener('input', e => { if (e.target.type !== 'checkbox') holeInput(e); });
$('hInputs').addEventListener('change', e => { if (e.target.type === 'checkbox') holeInput(e); });
$('hKind').onchange = () => { state.d3.kind = $('hKind').value; state.d3.view = {worst: true, mag: state.d3.view.mag, sep: state.d3.view.sep}; save(); commit(); renderHoleInputs(); renderHole(); };
$('sampleH').onclick = () => { state.d3 = clone(SAMPLE3); save(); commit(); renderHoleInputs(); renderHole(); };
$('hSep').onchange = () => { state.d3.view.sep = $('hSep').checked; save(); commit(); renderHoleFigs(); };
$('hMag').onchange = () => { state.d3.view.mag = Number($('hMag').value); save(); commit(); renderHoleFigs(); };
$('hWorst').onclick = () => { state.d3.view = {worst: true, mag: state.d3.view.mag, sep: state.d3.view.sep}; save(); commit(); renderHoleFigs(); };
$('hView').onclick = () => { h3 = {yaw: -32, el: 30}; renderHoleFigs(); };
$('hTop').onclick = () => { h3 = {yaw: 0, el: 89}; renderHoleFigs(); };
$('hCtl').addEventListener('input', e => {
  const el = e.target; if (!el.dataset.hr) return;
  const s = holeView(state.d3); s[el.dataset.hr] = Number(el.value);
  setHoleView(s); save(); commitLater(); renderHoleFigs();
});
$('htop').addEventListener('pointerdown', e => {
  const g = e.target.closest('[data-hd]'); if (!g || !FIG.htop) return;
  e.preventDefault();
  hdrag = {key: g.dataset.hd, id: e.pointerId};
  $('htop').setPointerCapture(e.pointerId);
});
$('htop').addEventListener('pointermove', e => {
  if (!hdrag || e.pointerId !== hdrag.id) return;
  const svg = $('htop').querySelector('svg'), rc = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal;
  const px = (e.clientX - rc.left) * vb.width / rc.width, py = (e.clientY - rc.top) * vb.height / rc.height;
  const F = FIG.htop, x = (px - F.cx) / F.k / F.m, y = -(py - F.cy) / F.k / F.m;
  const s = holeView(state.d3);
  s[hdrag.key + 'x'] = x; s[hdrag.key + 'y'] = y;
  setHoleView(s);
  setHoleView(holeView(state.d3));
  save(); renderHoleFigs();
});
const hEnd = e => { if (hdrag && e.pointerId === hdrag.id) { hdrag = null; commit(); } };
$('htop').addEventListener('pointerup', hEnd); $('htop').addEventListener('pointercancel', hEnd);
{
  let rot = null;
  $('h3d').addEventListener('pointerdown', e => { rot = {x: e.clientX, y: e.clientY, id: e.pointerId, ...h3}; $('h3d').setPointerCapture(e.pointerId); });
  $('h3d').addEventListener('pointermove', e => {
    if (!rot || e.pointerId !== rot.id) return;
    h3 = {yaw: rot.yaw - (e.clientX - rot.x) * 0.5, el: Math.max(5, Math.min(89, rot.el + (e.clientY - rot.y) * 0.4))};
    render3D(holeGeo());
  });
  const end = e => { if (rot && e.pointerId === rot.id) rot = null; };
  $('h3d').addEventListener('pointerup', end); $('h3d').addEventListener('pointercancel', end);
  $('h3d').addEventListener('keydown', e => {
    const m = {ArrowLeft: [5, 0], ArrowRight: [-5, 0], ArrowUp: [0, 5], ArrowDown: [0, -5]}[e.key];
    if (!m) return;
    e.preventDefault();
    h3 = {yaw: h3.yaw + m[0], el: Math.max(5, Math.min(89, h3.el + m[1]))};
    render3D(holeGeo());
    $('h3d').querySelector('svg').focus();
  });
}

initWorker();
try {
  renderInputs(); calc();
} catch(err) {
  state = freshState(); sel = null; save();
  renderInputs(); calc();
  notice(T('保存データを読み込めなかったため、初期状態に戻しました。'));
}
hist = [snap()]; hpos = 0; updUndo();
if (L0.broken) notice(T('保存データが壊れていたため、初期状態に戻しました。'));
else if (L0.dropped) notice(T('保存データのうち読めない項目{0}件を外しました。', L0.dropped));
loadFromHash();
let rsz; addEventListener('resize', () => { clearTimeout(rsz); rsz = setTimeout(() => { if (state.mode === 'hole') renderHoleFigs(); else if (last) { renderFigs(); } }, 150); });
