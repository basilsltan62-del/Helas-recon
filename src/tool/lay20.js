// HELLAS RECON v20 — map layers as FIVE DISCRETE CLASSES (no blended ramp). The colour becomes part of the ground:
// hue + saturation come from the class, light and detail come from the surface image ("color" blend), plus a gentle
// darkening for higher classes ("multiply"). The lowest class keeps the natural image. Where there is no measurement the
// ground is hatched grey. One filled layer at a time; every layer is resampled to the study-area frame (1008 × 830).
import { S, t, X, f, N } from './util20.js';
import { W, season, lifeGrid } from './science20.js';
import { omega, gpct, geoUnit, pAt, PG_ELEV } from './sci20.js';

export const NAT = '#8a8f98'; // legend chip of the un-tinted lowest class
export const PAL = {
  terrain: ['#fff3b0', '#f6c453', '#ee8b3a', '#d94e2f', '#8c1d2c'],
  ice: ['#e8f6e9', '#a8ddb5', '#4eb3d3', '#2b8cbe', '#084081'],
  hyd: ['#dff3ef', '#5fbfb0', '#5fbfb0', '#5fbfb0', '#5fbfb0'],
  liq: ['#f7fcb9', '#addd8e', '#41b6c4', '#225ea8', '#0c2c84'],
  fe: ['#fee8c8', '#fdbb84', '#ef6548', '#b30000', '#4d0000'],
  mag: ['#eceff4', '#a3b1c6', '#6b7fa3', '#3f4d73', '#1c2238'],
  life: ['#ffffcc', '#c2e699', '#78c679', '#31a354', '#006837'],
  atm: ['#edf8fb', '#b3cde3', '#8c96c6', '#8856a7', '#810f7c'],
  dose: ['#fff7f3', '#fcc5c0', '#f768a1', '#ae017e', '#49006a'],
  filter: ['#000000', '#35d07f', '#35d07f', '#35d07f', '#35d07f'],
};
export const GROUPS = () => [
  { id: 'terrain', icon: '⛰️', name: t('التضاريس', 'Terrain'), layers: ['slope', 'rough', 'rocks'] },
  { id: 'water', icon: '💧', name: t('الماء', 'Water'), layers: ['ice', 'hyd', 'liq'] },
  { id: 'iron', icon: '🧲', name: t('أكاسيد الحديد', 'Iron oxides'), layers: ['fe', 'mag'] },
  { id: 'life', icon: '🧬', name: t('الحياة', 'Life'), layers: ['lifeA', 'lifeP'] },
  { id: 'atm', icon: '🌫️', name: t('الغلاف الجوي', 'Atmosphere'), layers: ['pres', 'dens', 'dose'] },
];
export const SIMPLE = ['rough', 'ice', 'liq', 'dose', 'lifeA'];
const G = () => X.G;
const gridG = (a) => ({ w: G().w, h: G().h, lon0: G().lon0, lat0: G().lat0, dlon: G().dlon, dlat: G().dlat, a });
const gridLife = (a) => { const w = W(); return { w: w.w2, h: w.h2, lon0: G().lon0, lat0: G().lat0, dlon: G().dlon * w.step, dlat: G().dlat * w.step, a }; };
const gridOm = (k, fn) => { const o = omega(k), a = new Float32Array(o.w * o.h); for (let i = 0; i < a.length; i++) a[i] = fn ? fn(i, o) : o.v[i]; return { w: o.w, h: o.h, lon0: o.lon0 - o.d / 2, lat0: o.lat0 + o.d / 2, dlon: o.d, dlat: -o.d, a }; };
const quant = (a, Q) => { const v = Array.from(a).filter((x) => x === x).sort((p, q) => p - q), qq = (p) => v[Math.floor(p * (v.length - 1))]; return Q.map(qq); };
const atmGrid = (fn) => { const g = G(), a = new Float32Array(g.w * g.h); for (let i = 0; i < a.length; i++) a[i] = fn(g.z[i]); return gridG(a); };
const DOSE = (h) => { const Phi = S.solar ?? 500, kap = -(0.28 - 2.9e-4 * Phi); return 210 + kap * (pAt(h) - pAt(PG_ELEV)); };
const TOPQ = [0.5, 0.7, 0.85, 0.95];
const lifeLab = () => [t('دون الوسيط', 'below median'), t('أفضل 50%', 'top 50%'), t('أفضل 30%', 'top 30%'), t('أفضل 15%', 'top 15%'), t('أفضل 5%', 'top 5%')];
const rng = (br, u, d) => [`< ${f(br[0], d)}`, `${f(br[0], d)}–${f(br[1], d)}`, `${f(br[1], d)}–${f(br[2], d)}`, `${f(br[2], d)}–${f(br[3], d)}`, `> ${f(br[3], d)}`].map((x, k) => (k === 0 || k === 4 ? `${x}${u ? ' ' + u : ''}` : x));

// id → definition. br: the four thresholds between the five classes; mean: what each class means for a decision
export const L = {
  slope: { fam: 'terrain', name: () => t('الميل', 'Slope'), unit: '°', d: 0, res: '200 m', src: 'HRSC–MOLA DEM (USGS)', grid: () => gridG(X.slope), br: () => [5, 10, 20, 30], mean: () => [t('سهل', 'easy'), t('مقبول', 'fine'), t('صعب', 'hard'), t('خطر', 'risky'), t('ممنوع للعربة', 'rover limit')], model: 'terrain', dep: [] },
  rough: { fam: 'terrain', name: () => t('احتمال عائق للعربة', 'Rover obstacle chance'), unit: '%', d: 0, res: '200 m', src: 'DEM + THEMIS TI', grid: () => (X.hz ? gridG(Float32Array.from(X.hz.p, (v) => v * 100)) : null), br: () => [1, 5, 20, 50], mean: () => [t('أرض مفتوحة', 'open ground'), t('سهل', 'easy'), t('انتبه', 'care'), t('التفّ حوله', 'go around'), t('شبه مغلق', 'nearly closed')], model: 'terrain', dep: ['ti'] },
  rocks: { fam: 'terrain', name: () => t('نسبة مساحة الصخور', 'Rock area fraction'), unit: '%', d: 0, res: '200 m', src: 'THEMIS TI', grid: () => (X.hz ? gridG(Float32Array.from(X.hz.kHat, (v) => v * 100)) : null), br: () => [3, 7, 12, 25], mean: () => [t('قليلة', 'few'), t('عادية', 'normal'), t('كثيرة', 'many'), t('حد العربة', 'rover limit'), t('حقل صخور', 'boulder field')], model: 'terrain', dep: ['ti'] },
  ice: { fam: 'ice', name: () => t('اتساق الجليد (حتى 5 م)', 'Ice consistency (to 5 m)'), unit: '', d: 2, res: '≈3 km', src: 'SWIM (PSI)', grid: () => { const s1 = X.assets.swim.SWIM2_c0_1, s2 = X.assets.swim.SWIM2_c1_5, h = s1.data.length, w = s1.data[0].length, a = new Float32Array(w * h); for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) { const v1 = s1.data[r][c], v2 = s2.data[r][c], ok = (v) => v !== null && v !== s1.nodata; a[r * w + c] = ok(v1) || ok(v2) ? Math.max(ok(v1) ? v1 : -1, ok(v2) ? v2 : -1) : NaN; } return { w, h, lon0: s1.lon0, lat0: s1.lat0, dlon: s1.dlon, dlat: s1.dlat, a }; }, br: () => [0.001, 0.25, 0.5, 0.75], lab: () => ['≤ 0', '0–0.25', '0.25–0.5', '0.5–0.75', '> 0.75'], mean: () => [t('لا دليل', 'no evidence'), t('ضعيف', 'weak'), t('جزئي', 'partial'), t('قوي', 'strong'), t('قوي جداً', 'very strong')], model: 'ice', dep: [] },
  hyd: { fam: 'hyd', name: () => t('المعادن المائية: تغطية الطيف', 'Hydrated minerals: spectral coverage'), unit: '', d: 0, res: '≈1.5 km', src: 'OMEGA + Carter 2013', grid: () => gridOm('BD530', (i, o) => (o.v[i] === o.v[i] ? 1 : NaN)), br: () => [0.5, 2, 3, 4], lab: () => ['', t('طيف صالح، لا رصد', 'usable spectra, none found'), '', '', ''], mean: () => ['', '', '', '', ''], model: 'hyd', dep: ['omega'], binary: true },
  liq: { fam: 'liq', name: () => t('احتمال نافذة ماء سائل', 'Liquid-window chance'), unit: '%', d: 0, res: '1.6 km', src: t('نموذج حراري + THEMIS', 'thermal model + THEMIS'), grid: () => gridLife(Float32Array.from(season(S.season, S.liq || 'pure'))), br: () => [1, 10, 30, 60], lab: () => ['0', '1–10%', '10–30%', '30–60%', '> 60%'], mean: () => [t('لا نافذة', 'no window'), t('نادر', 'rare'), t('ممكن', 'possible'), t('مرجّح', 'likely'), t('شبه مؤكد', 'near certain')], model: 'liq', dep: ['ti'] },
  fe: { fam: 'fe', name: () => t('أكسدة الحديد (هيماتيت)', 'Iron oxidation (hematite)'), unit: '', d: 0, res: '≈1.5 km', src: 'OMEGA BD530', grid: () => gridOm('BD530', (i, o) => gpct('BD530', o.v[i])), br: () => (S.feLocal ? quant(L.fe._g().a, [0.2, 0.4, 0.6, 0.8]) : [10, 25, 50, 90]), lab: () => (S.feLocal ? [t('أدنى 20% محلياً', 'local lowest 20%'), '20–40%', '40–60%', '60–80%', t('أعلى 20% محلياً', 'local top 20%')] : ['< p10', 'p10–25', 'p25–50', 'p50–90', '> p90']), mean: () => [t('ضعيفة جداً', 'very weak'), t('ضعيفة', 'weak'), t('دون المتوسط', 'below average'), t('فوق المتوسط', 'above average'), t('عالية', 'high')], model: 'fe', dep: ['omega'], tintAll: true },
  mag: { fam: 'mag', name: () => t('مؤشر الماغنتيت', 'Magnetite indicator'), unit: '/3', d: 1, res: '≈1.5 km', src: 'OMEGA + geology', grid: () => { const py = omega('PYX'), al = omega('ALB'), gP = X.assets19.omega.omegaGlobal.PYX.pct, gA = X.assets19.omega.omegaGlobal.ALB.pct; return gridOm('ALB', (i, o) => { const av = al.v[i]; if (!(av === av)) return NaN; const r = (i / o.w) | 0, c = i % o.w, u = geoUnit(o.latOf(r), o.lonOf(c)); const sg = u ? (/v$/.test(u.unit) ? 1 : 0.5) : 0, pv = py.v[i], sp = pv === pv ? (pv >= gP['50'] ? 1 : 0.5) : 0, sa = av <= gA['25'] ? 1 : av <= gA['50'] ? 0.5 : 0; return sg + sp + sa; }); }, br: () => [0.75, 1.25, 1.75, 2.75], lab: () => ['0–0.5', '1', '1.5', '2–2.5', '3'], mean: () => [t('منخفض', 'low'), t('منخفض', 'low'), t('متوسط', 'medium'), t('مرتفع نسبياً', 'fairly high'), t('الأعلى', 'highest')], model: 'mag', dep: ['omega'], tintAll: true },
  lifeA: { fam: 'life', name: () => t('مؤشر الحياة القديمة', 'Ancient-life index'), unit: '/100', d: 0, res: '1.6 km', src: t('مركّب من 5 عوامل', 'composite of 5 factors'), grid: () => gridLife(Float32Array.from(lifeGrid().idx.ancient.s, (v) => v * 100)), q: TOPQ, lab: lifeLab, mean: () => ['', '', '', t('هدف جيد', 'good target'), t('هدف أول', 'prime target')], model: 'lifeA', dep: ['ti'] },
  lifeP: { fam: 'life', name: () => t('مؤشر الحياة الحالية', 'Present-life index'), unit: '/100', d: 0, res: '1.6 km', src: t('مركّب من 5 عوامل', 'composite of 5 factors'), grid: () => gridLife(Float32Array.from(lifeGrid().idx.present.s, (v) => v * 100)), q: TOPQ, lab: lifeLab, mean: () => ['', '', '', t('صالح نسبياً', 'fairly habitable'), t('الأصلح', 'most habitable')], model: 'lifeP', dep: ['ti'] },
  pres: { fam: 'atm', name: () => t('الضغط الجوي', 'Air pressure'), unit: 'Pa', d: 0, res: '200 m', src: 'DEM + P₀e^(−h/H)', grid: () => atmGrid((h) => pAt(h)), br: () => [900, 940, 970, 1000], mean: () => [t('حافة الحوض', 'basin rim'), '', '', '', t('القاع: أكثف هواء', 'floor: densest air')], model: 'atm', dep: [] },
  dens: { fam: 'atm', name: () => t('كثافة الهواء', 'Air density'), unit: 'kg/m³', d: 4, res: '200 m', src: 'P/(RT)', grid: () => atmGrid((h) => pAt(h) / (188.92 * 210)), br: () => [900, 940, 970, 1000].map((p) => p / (188.92 * 210)), mean: () => ['', '', '', '', t('أكثف هواء', 'densest air')], model: 'atm', dep: [] },
  dose: { fam: 'dose', name: () => t('جرعة الأشعة الكونية', 'Cosmic-ray dose'), unit: 'µGy/day', d: 0, res: '200 m', src: 'RAD (Curiosity) + DEM', grid: () => atmGrid(DOSE), br: () => [198, 202, 206, 210], mean: () => [t('الأقل: أفضل حماية', 'lowest: best shielding'), '', '', '', t('مثل غيل أو أعلى', 'Gale level or more')], model: 'atm', dep: [] },
  filter: { fam: 'filter', name: () => t('مرشّح الشروط', 'Condition filter'), unit: '', d: 0, res: '200 m', src: t('تقاطع الطبقات', 'layer intersection'), grid: () => { const C = (S.filter || []).filter((c) => c.id && L[c.id]); if (!C.length) return null; const TW = G().w, TH = G().h, a = new Float32Array(TW * TH).fill(1); for (const c of C) { const v = regionValues(c.id); if (!v) return null; for (let i = 0; i < a.length; i++) if (!(c.op === '<' ? v[i] < c.v : v[i] >= c.v)) a[i] = 0; } return gridG(a); }, br: () => [0.5, 2, 3, 4], lab: () => ['', t('يحقق كل الشروط', 'meets all conditions'), '', '', ''], mean: () => ['', '', '', '', ''], model: null, dep: [], binary: true, pseudo: true },
};
L.fe._g = () => rawGrid('fe');
const CACHE = {}, RV = {};
const ckey = (id) => id + (id === 'liq' ? `|${S.season}|${S.liq}` : id === 'dose' ? `|${S.solar}` : id === 'filter' ? '|' + JSON.stringify(S.filter) + S.season + S.liq + S.solar : '');
function rawGrid(id) { const key = ckey(id); if (CACHE[key]) return CACHE[key]; const g = L[id].grid(); if (!g) return null; return (CACHE[key] = g); }
export function layerGrid(id) { const g = rawGrid(id); if (!g) return null; g.breaks = L[id].br ? L[id].br() : quant(g.a, L[id].q); return g; }
export const clearLayerCache = (id) => { for (const k in CACHE) if (!id || k.startsWith(id) || k.startsWith('filter')) delete CACHE[k]; for (const k in SM) if (!id || k.startsWith(id) || k.startsWith('filter')) delete SM[k]; for (const k in RV) if (!id || k.startsWith(id) || k.startsWith('filter')) delete RV[k]; };
export const classOf = (v, br) => (!(v === v) ? -1 : v < br[0] ? 0 : v < br[1] ? 1 : v < br[2] ? 2 : v < br[3] ? 3 : 4);
export const labels = (id) => { const D = L[id], g = layerGrid(id); return D.lab ? D.lab() : rng(g.breaks, D.unit, D.d); };
// the layer resampled to the study-area frame (bilinear inside its own grid; nearest next to missing data)
export function regionValues(id) {
  const key = ckey(id); if (RV[key]) return RV[key]; const g = rawGrid(id); if (!g) return null; const R = G(), TW = R.w, TH = R.h, out = new Float32Array(TW * TH);
  if (g.w === TW && g.h === TH && g.lon0 === R.lon0) { out.set(g.a); return (RV[key] = out); }
  for (let r = 0; r < TH; r++) { const la = R.lat0 + (r + 0.5) * R.dlat, fy = (la - g.lat0) / g.dlat - 0.5, y0 = Math.floor(fy), ty = fy - y0;
    for (let c = 0; c < TW; c++) { const lo = R.lon0 + (c + 0.5) * R.dlon, fx = (lo - g.lon0) / g.dlon - 0.5, x0 = Math.floor(fx), tx = fx - x0, i = r * TW + c;
      const yy0 = Math.max(0, Math.min(g.h - 1, y0)), yy1 = Math.max(0, Math.min(g.h - 1, y0 + 1)), xx0 = Math.max(0, Math.min(g.w - 1, x0)), xx1 = Math.max(0, Math.min(g.w - 1, x0 + 1));
      if (fy < -1 || fx < -1 || fy > g.h || fx > g.w) { out[i] = NaN; continue; }
      const a = g.a[yy0 * g.w + xx0], b = g.a[yy0 * g.w + xx1], d = g.a[yy1 * g.w + xx0], e = g.a[yy1 * g.w + xx1];
      if (a === a && b === b && d === d && e === e && !L[id].binary) out[i] = (a * (1 - tx) + b * tx) * (1 - ty) + (d * (1 - tx) + e * tx) * ty; else out[i] = g.a[(ty < 0.5 ? yy0 : yy1) * g.w + (tx < 0.5 ? xx0 : xx1)]; } }
  return (RV[key] = out);
}
// where a layer rests on inference instead of a measurement (thermal inertia missing → neighbourhood mean)
export function gapMask(id) { if (!L[id].dep.includes('ti')) return null; const R = G(), m = new Uint8Array(R.w * R.h); let n = 0; for (let i = 0; i < m.length; i++) if (!(X.TI[i] === X.TI[i])) { m[i] = 1; n++; } return n ? { m, share: n / m.length } : null; }
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const STR = [0, 0.58, 0.68, 0.76, 0.82], MUL = [255, 255, 244, 226, 204];
// Display classes with SMOOTH boundaries: the class is turned into a continuous coordinate (class + position inside it),
// lightly blurred (σ ≈ 1 cell = 200 m) and cut again at the whole numbers. Class boundaries then become curved contour
// lines (marching squares) instead of the squares of the data grid. Shares in the legend still come from the raw values.
const SM = {};
function smooth(id, v, br) {
  const key = ckey(id) + '|' + br.join(','); if (SM[key]) return SM[key]; const R = G(), w = R.w, h = R.h, n = w * h; let c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = v[i]; if (!(x === x)) { c[i] = NaN; continue; } const k = classOf(x, br), lo = k ? br[k - 1] : null, hi = k < 4 ? br[k] : null; c[i] = k + (lo !== null && hi !== null && hi > lo ? Math.min(0.999, Math.max(0, (x - lo) / (hi - lo))) : 0.5); }
  for (let pass = 0; pass < 2; pass++) { const o = new Float32Array(n); for (let r = 0; r < h; r++) for (let q = 0; q < w; q++) { const i = r * w + q; if (!(c[i] === c[i])) { o[i] = NaN; continue; } let s = 0, ws = 0; for (let dr = -1; dr <= 1; dr++) { const rr = r + dr; if (rr < 0 || rr >= h) continue; for (let dc = -1; dc <= 1; dc++) { const cc = q + dc; if (cc < 0 || cc >= w) continue; const x = c[rr * w + cc]; if (!(x === x)) continue; const wt = (dr ? 1 : 2) * (dc ? 1 : 2); s += x * wt; ws += wt; } } o[i] = s / ws; } c = o; }
  // marching squares at the levels 1, 2, 3, 4 → segments in grid coordinates (cell centres), bucketed for fast drawing
  const B = 24, bw = Math.ceil(w / B), bh = Math.ceil(h / B), buckets = Array.from({ length: bw * bh }, () => []);
  for (let r = 0; r < h - 1; r++) for (let q = 0; q < w - 1; q++) { const a = c[r * w + q], b = c[r * w + q + 1], d = c[(r + 1) * w + q + 1], e = c[(r + 1) * w + q]; if (!(a === a && b === b && d === d && e === e)) continue; const lo = Math.min(a, b, d, e), hi = Math.max(a, b, d, e), l0 = Math.max(1, Math.ceil(lo)), l1 = Math.min(4, Math.floor(hi)); if (l0 > l1 || lo === hi) continue;
    for (let L0 = l0; L0 <= l1; L0++) { if (L0 === lo) continue; const p = []; if ((a < L0) !== (b < L0)) p.push(q + (L0 - a) / (b - a), r); if ((b < L0) !== (d < L0)) p.push(q + 1, r + (L0 - b) / (d - b)); if ((e < L0) !== (d < L0)) p.push(q + (L0 - e) / (d - e), r + 1); if ((a < L0) !== (e < L0)) p.push(q, r + (L0 - a) / (e - a)); const bk = buckets[Math.floor(r / B) * bw + Math.floor(q / B)]; if (p.length >= 4) bk.push(L0, p[0], p[1], p[2], p[3]); if (p.length === 8) bk.push(L0, p[4], p[5], p[6], p[7]); } }
  const ks = new Int8Array(n); for (let i = 0; i < n; i++) ks[i] = c[i] === c[i] ? Math.max(0, Math.min(4, Math.floor(c[i]))) : -1;
  return (SM[key] = { ks, lines: { B, bw, bh, buckets: buckets.map((x) => Float32Array.from(x)) } });
}
// two canvases in the study-area frame: `col` (class hue, alpha = strength) and `mul` (grey: darkening + no-data hatch)
export function paint(id) {
  const v = regionValues(id), g = layerGrid(id); if (!v || !g) return null; const R = G(), TW = R.w, TH = R.h, D = L[id], fam = PAL[D.fam].map(hex), br = g.breaks, iso = S.iso, gm = S.gaps ? gapMask(id) : null, sm = D.binary || D.pseudo ? null : smooth(id, v, br);
  const mk = () => { const cv = document.createElement('canvas'); cv.width = TW; cv.height = TH; return cv; }, col = mk(), mul = mk(), xc = col.getContext('2d'), xm = mul.getContext('2d'), ic = xc.createImageData(TW, TH), im = xm.createImageData(TW, TH), C = ic.data, Mu = im.data, cnt = [0, 0, 0, 0, 0]; let nod = 0;
  for (let i = 0; i < v.length; i++) { const k0 = classOf(v[i], br), k = sm && k0 >= 0 ? sm.ks[i] : k0, o = i * 4, r = (i / TW) | 0, c = i - r * TW; let m = 255;
    if (k0 < 0 || (gm && gm.m[i])) { if (k0 < 0) nod++; else cnt[k0]++; if (k0 < 0 && !D.dep.includes('omega') && !S.gaps && id !== 'ice') { Mu[o] = Mu[o + 1] = Mu[o + 2] = 255; Mu[o + 3] = 255; continue; } const st = ((r + c) & 7) < 3; C[o] = C[o + 1] = C[o + 2] = 128; C[o + 3] = 150; m = st ? 120 : 215; }
    else { cnt[k0]++; const show = iso === null || iso === undefined || iso === k, s = show ? (k === 0 && D.tintAll ? 0.36 : STR[k]) : 0; if (s > 0) { const q = fam[k]; C[o] = q[0]; C[o + 1] = q[1]; C[o + 2] = q[2]; C[o + 3] = 255 * s; m = MUL[k]; } else if (iso !== null && iso !== undefined) m = 150; }
    Mu[o] = Mu[o + 1] = Mu[o + 2] = m; Mu[o + 3] = 255; }
  xc.putImageData(ic, 0, 0); xm.putImageData(im, 0, 0); const tot = v.length;
  return { id, col, mul, ext: [R.lat0 + R.h * R.dlat, R.lon0, R.lat0, R.lon0 + R.w * R.dlon], g, lines: sm ? sm.lines : null, edge: fam.map((q) => `rgba(${Math.round(q[0] * 0.45)},${Math.round(q[1] * 0.45)},${Math.round(q[2] * 0.45)},.85)`), shares: cnt.map((n) => n / tot), nodata: nod / tot, gap: gm ? gm.share : 0, km2: D.binary ? cnt[1] * R.dy * R.dy * Math.cos(38.3 * Math.PI / 180) / 1e6 : 0 };
}
export function valueAt(id, lat, lon) { const g = layerGrid(id); if (!g) return NaN; const r = Math.floor((lat - g.lat0) / g.dlat), c = Math.floor((lon - g.lon0) / g.dlon); if (r < 0 || c < 0 || r >= g.h || c >= g.w) return NaN; return g.a[r * g.w + c]; }
// percentile of a value within the whole layer (for «where does this point rank?»)
const QT = {};
export function rankOf(id, v) { const key = ckey(id); if (!QT[key]) { const g = rawGrid(id); if (!g) return NaN; QT[key] = Array.from(g.a).filter((x) => x === x).sort((p, q) => p - q); } const a = QT[key]; if (!(v === v) || !a.length) return NaN; let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < v) lo = m + 1; else hi = m; } return lo / a.length * 100; }
export function stats(id, inRing) {
  const g = layerGrid(id); if (!g) return null; const v = []; let tot = 0;
  for (let r = 0; r < g.h; r++) for (let c = 0; c < g.w; c++) { if (inRing && !inRing(g.lat0 + (r + 0.5) * g.dlat, g.lon0 + (c + 0.5) * g.dlon)) continue; tot++; const a = g.a[r * g.w + c]; if (a === a) v.push(a); }
  if (!v.length) return { n: 0, tot, cover: 0 }; v.sort((p, q) => p - q); const qq = (p) => v[Math.floor(p * (v.length - 1))], br = g.breaks, cls = [0, 0, 0, 0, 0];
  for (const a of v) cls[classOf(a, br)]++;
  return { n: v.length, tot, cover: v.length / tot, min: v[0], p10: qq(0.1), med: qq(0.5), p90: qq(0.9), max: v.at(-1), mean: v.reduce((s, a) => s + a, 0) / v.length, cls: cls.map((n) => n / v.length), cellKm: Math.abs(g.dlat) * 59.27 };
}
export const chipCol = (id, k) => (k === 0 && !L[id].tintAll ? NAT : PAL[L[id].fam][k]);
// legend window: five class chips (click = show that class alone) with each class's share of the area, colour strength, source
export function legendHTML(id, P) {
  if (!id) return ''; const g = layerGrid(id), D = L[id]; if (!g) return `<div class="lgw"><b>${D.name()}</b><div class="mut">${t('يُحسب…', 'computing…')}</div></div>`;
  const lab = labels(id), mean = D.mean(), op = S.op[id] ?? 0.85, sh = P?.shares || [], ks = D.binary ? [1] : [0, 1, 2, 3, 4];
  const chips = ks.map((k) => `<button class="lgc ${S.iso === k ? 'on' : ''}" data-iso="${k}" title="${t('أظهر هذه الفئة وحدها', 'show this class alone')}"><i style="background:${chipCol(id, k)}"></i><b>${N(lab[k])}</b>${mean[k] ? `<em>${mean[k]}</em>` : ''}<small>${sh[k] !== undefined ? N(f(sh[k] * 100, sh[k] < 0.1 ? 1 : 0) + '%') : ''}</small></button>`).join('');
  return `<div class="lgw" data-lid="${id}"><div class="lgh"><b>${D.name()}</b>${D.unit && !D.binary ? `<span class="u">${N(D.unit)}</span>` : ''}<button class="ib" data-lgmin title="${t('اطوِ', 'collapse')}">▾</button><button class="ib" data-lgx title="${t('أخفِ الطبقة', 'hide layer')}">✕</button></div>
  <div class="lgbody"><div class="lgcs">${chips}</div>${(P?.nodata || 0) > 0.005 || P?.gap ? `<div class="lgnd"><i class="hatch"></i>${t('مخطط رمادي = لا قياس هنا', 'grey hatch = no measurement here')} <b>${N(f(((P.nodata || 0) + (P.gap || 0)) * 100, 0) + '%')}</b></div>` : ''}${D.binary && P?.km2 ? `<div class="lgnd">${t('المساحة المحققة', 'Area that qualifies')}: <b>${N(f(P.km2, 0) + ' km²')}</b></div>` : ''}
  ${id === 'fe' ? `<div class="seg"><button class="${!S.feLocal ? 'on' : ''}" data-fescope="0">${t('مقارنة بالمريخ كله', 'vs. all of Mars')}</button><button class="${S.feLocal ? 'on' : ''}" data-fescope="1">${t('داخل منطقتنا', 'within our area')}</button></div>` : ''}
  <div class="lgsrc">${N(D.src)} · ${t('الدقة', 'resolution')} ${N(D.res)} · ${t('النسبة = حصة الفئة من المنطقة', '% = class share of the area')}</div>
  <label class="op">${t('قوة اللون', 'Colour strength')}<input type="range" data-lop min="0.25" max="1" step="0.05" value="${op}"><span>${Math.round(op * 100)}%</span></label>
  ${D.pseudo ? '' : `<button class="lnk" data-lcard="${id}">ⓘ ${t('بطاقة الطبقة: من أين جاءت وكيف حُسبت؟', 'Layer card: where it comes from and how it is computed')}</button>`}</div></div>`;
}
