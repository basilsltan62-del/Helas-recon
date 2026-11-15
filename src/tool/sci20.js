// HELLAS RECON v19 — every number with its derivation. Each model returns a TRACE: the question, the inputs (value, unit,
// source, resolution, tag), the equations with the numbers substituted, the result ± uncertainty (Monte Carlo), what moves
// it most (sensitivity), the limits and the references. Cards render these traces, so a card can never disagree with the map.
// Tags: M measured · C computed · A assumption · I inferred · L literature.
import { unzlibSync } from 'fflate';
import { S, t, X, f } from './util20.js';
import { haversine, P_AREOID, H_SCALE, TRIPLE_P, boilingC } from '../core/mars.js';
import { HAZ, kFromTI, rockDensity, pBedrock, Phi } from '../core/hazard.js';
import { ROVER_A, dCrit } from '../core/rover.js';
import { W, season, lifeGrid, LIFE_W, LIFE_F, LIFE_NAME, cellOf, lifeRobust, annualMax } from './science20.js';
import { pip } from '../core/astar.js';

export const TAGS = () => ({ M: t('مقاس', 'measured'), C: t('محسوب', 'computed'), A: t('افتراض', 'assumption'), I: t('مستنتج', 'inferred'), L: t('من الأدبيات', 'literature') });
const T = (id, title, q) => ({ id, title, q, inp: [], st: [], out: [], mc: null, sens: [], lim: [], refs: [], concl: '', conf: 'm' });
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const rnd = (seed) => { let s = seed >>> 0; const u = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); return { u, n: () => Math.sqrt(-2 * Math.log(u() + 1e-12)) * Math.cos(2 * Math.PI * u()) }; };
const q = (a, p) => { const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(p * (b.length - 1)))]; };
// lineage of every dataset: spacecraft → instrument → agency → published product → where we downloaded it → what we did
export const SRC = {
  dem: () => ({ kind: 'P', name: 'HRSC–MOLA blended DEM', craft: 'Mars Global Surveyor + Mars Express', inst: t('ليزر MOLA + كاميرا HRSC المجسمة', 'MOLA laser altimeter + HRSC stereo camera'), agency: 'NASA + ESA/DLR', product: t('نموذج ارتفاع مدمج 200 م (USGS، Fergason 2018)', 'blended 200 m DEM (USGS, Fergason 2018)'), host: 'USGS Astrogeology', proc: t('قصّ المنطقة، استيفاء من 4 خلايا', 'cropped; 4-cell interpolation'), res: '200 m', ref: 'Fergason, Hare & Laura 2018 (USGS Astrogeology)' }),
  ti: () => ({ kind: 'P', name: 'THEMIS thermal inertia mosaic', craft: 'Mars Odyssey', inst: t('كاميرا THEMIS الحرارية (ليلاً)', 'THEMIS thermal camera (night)'), agency: 'NASA/JPL · ASU', product: t('فسيفساء القصور الحراري الكمية 100 م (USGS)', 'quantitative thermal-inertia mosaic 100 m (USGS)'), host: 'USGS Astrogeology', proc: t('أعيد تشكيلها على شبكة 200 م', 'resampled to the 200 m grid'), res: t('100 م → 200 م', '100 m → 200 m'), ref: 'Christensen et al.; Fergason et al. 2006' }),
  swim: () => ({ kind: 'P', name: 'SWIM ice consistency', craft: 'Mars Odyssey + MRO + MGS', inst: t('نيوترونات + حراري + أشكال سطح + رادار SHARAD', 'neutron + thermal + geomorphology + SHARAD radar'), agency: t('PSI بتمويل ناسا', 'PSI, NASA-funded'), product: t('خرائط اتساق الجليد SWIM 2.0', 'SWIM 2.0 ice-consistency maps'), host: 'swim.psi.edu', proc: t('قصّ المنطقة؛ أعلى قيمة حتى 5 م', 'cropped; best value down to 5 m'), res: '0.05° ≈ 3 km', ref: 'Morgan et al. 2021, Nat. Astron. (SWIM, PSI)' }),
  omega: () => ({ kind: 'P', name: 'OMEGA global spectral maps', craft: 'Mars Express', inst: t('مطياف OMEGA (مرئي وتحت أحمر قريب)', 'OMEGA spectrometer (visible–near-IR)'), agency: 'ESA · IAS', product: t('خرائط عالمية للمعايير الطيفية (Ody 2012)', 'global spectral-parameter maps (Ody 2012)'), host: t('أرشيف ESA PSA', 'ESA PSA archive'), proc: t('قصّ المنطقة؛ ترتيب مئيني عالمي', 'cropped; global percentile rank'), res: '0.025° ≈ 1.5 km', ref: 'Ody et al. 2012, JGR (ESA PSA MEX-M-OMEGA-5-DDR-GLOBAL-MAPS)' }),
  carter: () => ({ kind: 'P', name: 'Hydrated-mineral detections', craft: 'Mars Express + MRO', inst: 'OMEGA + CRISM', agency: 'ESA + NASA', product: t('كتالوج رصود المعادن المائية (Carter 2013)', 'hydrated-mineral detection catalogue (Carter 2013)'), host: t('أرشيف ESA PSA', 'ESA PSA archive'), proc: t('المسافة إلى أقرب رصد', 'distance to the nearest detection'), res: t('نقاط رصد', 'detection points'), ref: 'Carter et al. 2013, JGR Planets' }),
  geo: () => ({ kind: 'P', name: 'Geologic map of Mars', craft: 'Viking · MGS · MRO', inst: t('صور وارتفاعات مدارية', 'orbital images and topography'), agency: 'USGS · NASA', product: t('الخريطة الجيولوجية العالمية SIM 3292', 'global geologic map SIM 3292'), host: 'USGS', proc: t('الوحدة التي تقع فيها النقطة', 'the unit containing the point'), res: '1:20M', ref: 'Tanaka et al. 2014 (USGS SIM 3292)' }),
  rad: () => ({ kind: 'S', name: 'MSL RAD surface dose', craft: 'Curiosity (MSL)', inst: t('كاشف الإشعاع RAD على السطح', 'RAD detector on the surface'), agency: 'NASA/JPL · SwRI', product: t('قياس مباشر في فوهة غيل', 'direct measurement in Gale crater'), host: t('منشور علمي', 'published paper'), proc: t('نقطة المعايرة لحسابنا', 'the calibration point of our estimate'), res: t('موقع غيل', 'Gale crater'), ref: 'Hassler et al. 2014, Science; Guo et al. 2018, JGR Planets' }),
};

// ---------------- data access ----------------
export function dem4(lat, lon) {
  const G = X.G, fr = clamp(G.rowOf(lat), 0, G.h - 1.001), fc = clamp(G.colOf(lon), 0, G.w - 1.001), r0 = Math.floor(fr), c0 = Math.floor(fc), ty = fr - r0, tx = fc - c0;
  const cells = [[r0, c0, (1 - ty) * (1 - tx)], [r0, c0 + 1, (1 - ty) * tx], [r0 + 1, c0, ty * (1 - tx)], [r0 + 1, c0 + 1, ty * tx]].map(([r, c, w]) => ({ r, c, w, z: G.z[r * G.w + c], lat: G.latOf(r), lon: G.lonOf(c) }));
  return { v: cells.reduce((s, x) => s + x.w * x.z, 0), cells, r: Math.round(fr), c: Math.round(fc) };
}
export const idxOf = (lat, lon) => { const G = X.G, r = Math.round(G.rowOf(lat)), c = Math.round(G.colOf(lon)); return r < 0 || c < 0 || r >= G.h || c >= G.w ? -1 : r * G.w + c; };
export const inside = (lat, lon) => idxOf(lat, lon) >= 0;
const OM = {};
export function omega(k) {
  if (OM[k]) return OM[k]; const m = X.assets19.omega[k], raw = unzlibSync(Uint8Array.from(atob(m.b64), (c) => c.charCodeAt(0))), a = new Int16Array(raw.slice().buffer), v = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) v[i] = a[i] === m.miss ? NaN : a[i] * m.sc + m.off;
  return (OM[k] = { ...m, v, latOf: (r) => m.lat0 - r * m.d, lonOf: (c) => m.lon0 + c * m.d });
}
export function omAt(k, lat, lon) { const o = omega(k), r = Math.round((o.lat0 - lat) / o.d), c = Math.round((lon - o.lon0) / o.d); if (r < 0 || c < 0 || r >= o.h || c >= o.w) return { v: NaN }; return { v: o.v[r * o.w + c], r, c, lat: o.latOf(r), lon: o.lonOf(c) }; }
export function omNear(k, lat, lon, km) {
  const o = omega(k), r0 = Math.round((o.lat0 - lat) / o.d), c0 = Math.round((lon - o.lon0) / o.d), R = Math.ceil(km / (o.d * 59.27 * Math.cos(lat * Math.PI / 180))) + 1; let n = 0, nv = 0, s = 0, mx = -Infinity, best = null;
  for (let r = r0 - R; r <= r0 + R; r++) for (let c = c0 - R; c <= c0 + R; c++) { if (r < 0 || c < 0 || r >= o.h || c >= o.w) continue; const la = o.latOf(r), lo = o.lonOf(c), d = haversine(lat, lon, la, lo) / 1000; if (d > km) continue; n++; const v = o.v[r * o.w + c]; if (v === v) { nv++; s += v; mx = Math.max(mx, v); if (!best || d < best.d) best = { d, v, lat: la, lon: lo }; } }
  return { n, nv, cover: n ? nv / n : 0, mean: nv ? s / nv : NaN, max: nv ? mx : NaN, nearest: best };
}
// global percentile of an OMEGA value (from a 1.5° line sample of the whole map, ±75° latitude)
export function gpct(k, v) { const P = X.assets19.omega.omegaGlobal?.[k]?.pct; if (!P || !(v === v)) return NaN; const qs = Object.keys(P).map(Number).sort((a, b) => a - b); if (v <= P[qs[0]]) return qs[0]; for (let i = 1; i < qs.length; i++) if (v <= P[qs[i]]) { const a = P[qs[i - 1]], b = P[qs[i]]; return qs[i - 1] + (qs[i] - qs[i - 1]) * (v - a) / (b - a || 1); } return qs.at(-1); }
export function swimAt(key, lat, lon) { const s = X.assets.swim[key], r = Math.floor((lat - s.lat0) / s.dlat), c = Math.floor((lon - s.lon0) / s.dlon), v = s.data[r]?.[c]; return v === undefined || v === null || v === s.nodata ? NaN : v; }
export function geoUnit(lat, lon) { for (const u of X.assets.geology || []) if (u.rings.some((r) => pip(lon, lat, r))) return u; return null; }
export const PG_ELEV = -4501; // m, Curiosity landing site (Bradbury), MOLA areoid — the reference for the RAD measurements
export const pAt = (h, s = 1) => P_AREOID * Math.exp(-h / H_SCALE) * s;

// =============================== TERRAIN: slope, sub-grid roughness, rocks, soft sand → obstacle chance ===============================
export function mTerrain(lat, lon) {
  const G = X.G, hz = X.hz, d4 = dem4(lat, lon), r = clamp(d4.r, 1, G.h - 2), c = clamp(d4.c, 1, G.w - 2), i = r * G.w + c, Z = (rr, cc) => G.z[rr * G.w + cc];
  const tr = T('terrain', t('التضاريس والوعورة', 'Terrain and roughness'), t('هل تستطيع العربة عبور هذا المكان، وما احتمال أن يعترضها عائق في خلية 200 م؟', 'Can the rover cross here, and how likely is an obstacle in a 200 m cell?'));
  tr.inp.push({ l: t('الارتفاع (استيفاء ثنائي الخطية من 4 خلايا)', 'Elevation (bilinear from 4 cells)'), v: d4.v, u: 'm', d: 0, tag: 'M', src: SRC.dem(), raw: d4.cells.map((x) => `${f(x.z, 0)} m × ${f(x.w, 2)}`).join(' + ') });
  const dx = G.dxRow[r], dy = G.dy, gx = ((Z(r - 1, c + 1) + 2 * Z(r, c + 1) + Z(r + 1, c + 1)) - (Z(r - 1, c - 1) + 2 * Z(r, c - 1) + Z(r + 1, c - 1))) / (8 * dx), gy = ((Z(r + 1, c - 1) + 2 * Z(r + 1, c) + Z(r + 1, c + 1)) - (Z(r - 1, c - 1) + 2 * Z(r - 1, c) + Z(r - 1, c + 1))) / (8 * dy);
  const th = Math.atan(Math.hypot(gx, gy)) * 180 / Math.PI;
  tr.st.push({ l: t('الميل بطريقة Horn (نافذة 3×3 خلايا = 600 م)', 'Slope, Horn method (3×3 cells = 600 m)'), tex: '\\tan\\theta=\\sqrt{\\left(\\tfrac{\\partial z}{\\partial x}\\right)^2+\\left(\\tfrac{\\partial z}{\\partial y}\\right)^2}', sub: `∂z/∂x = ${f(gx, 4)}, ∂z/∂y = ${f(gy, 4)} ⇒ θ = ${f(th, 2)}°`, v: th, u: '°', d: 1, tag: 'C' });
  const sig = hz?.sigma[i] ?? NaN, H = X.H ?? 0.88, lim = 30, s20 = Math.max(0.01, sig) * Math.pow(HAZ.ell_m / HAZ.cell_m, H - 1), tb = Math.tan(hz ? hz.sDeg[i] * Math.PI / 180 : th * Math.PI / 180), tl = Math.tan(lim * Math.PI / 180);
  const p1 = 1 - Phi((tl - tb) / s20) + Phi((-tl - tb) / s20), pS = hz ? hz.pSlope[i] : 1 - Math.pow(1 - Math.min(1, p1), HAZ.cell_m / HAZ.corr_m);
  tr.st.push({ l: t('تشتت الميل حول الخلية (نافذة 5×5 = 1 كم)', 'Slope spread around the cell (5×5 = 1 km)'), tex: '\\sigma_{200}=\\sqrt{\\overline{\\tan^2\\theta}-\\overline{\\tan\\theta}^{\\,2}}', sub: `σ₂₀₀ = ${f(sig, 4)}`, v: sig, u: '', d: 4, tag: 'C' });
  tr.st.push({ l: t('نقل الوعورة إلى مقياس العجلات (20 م) بأس هرست المحسوب من هذا النموذج', 'Scale roughness to wheel scale (20 m) with the Hurst exponent fitted on this DEM'), tex: '\\sigma_{20}=\\sigma_{200}\\left(\\tfrac{20}{200}\\right)^{H-1}', sub: `H = ${f(H, 2)} ⇒ σ₂₀ = ${f(s20, 4)}`, v: s20, u: '', d: 4, tag: 'C' });
  tr.st.push({ l: t('احتمال ميل أشد من حد إمالة العربة 30° داخل الخلية (5 مقاطع مستقلة بطول 40 م)', 'Chance of a slope steeper than the 30° tilt limit within the cell (5 independent 40 m pieces)'), tex: 'p_1=1-\\Phi\\!\\left(\\tfrac{\\tan30^\\circ-\\tan\\theta}{\\sigma_{20}}\\right)+\\Phi\\!\\left(\\tfrac{-\\tan30^\\circ-\\tan\\theta}{\\sigma_{20}}\\right),\\quad p_S=1-(1-p_1)^5', sub: `p₁ = ${f(p1 * 100, 3)}% ⇒ p_S = ${f(pS * 100, 2)}%`, v: pS * 100, u: '%', d: 2, tag: 'C' });
  let ti = X.TI[i], imp = false; if (!(ti === ti)) { imp = true; ti = hz && hz.kHat ? HAZ.TIf[0] + hz.kHat[i] * (HAZ.TIrock - HAZ.TIf[0]) : 330; }
  tr.inp.push({ l: t('القصور الحراري', 'Thermal inertia'), v: ti, u: 'J m⁻² K⁻¹ s⁻½', d: 0, tag: imp ? 'I' : 'M', src: SRC.ti(), raw: imp ? t('لا قياس هنا: متوسط الجوار', 'no measurement here: neighbourhood mean') : '' });
  const k = kFromTI(ti), Dc = dCrit(), Nrocks = rockDensity(k, Dc) * 100, pR = hz ? hz.pRock[i] : NaN, pD = hz?.pSand ? hz.pSand[i] : Phi((Math.log(ROVER_A.sandTI) - Math.log(ti)) / 0.15);
  tr.st.push({ l: t('نسبة مساحة الصخور من القصور الحراري (خلط مكوّنين: تربة ناعمة + صخور)', 'Rock area fraction from thermal inertia (two-component mix: fines + rocks)'), tex: 'k=\\dfrac{I-I_f}{I_r-I_f}', sub: `k = (${f(ti, 0)} − 225) / (2500 − 225) = ${f(k * 100, 1)}%`, v: k * 100, u: '%', d: 1, tag: 'C' });
  tr.st.push({ l: t('عدد الصخور الأكبر من الحد الحرج للعربة لكل 100 م² (نموذج Golombek & Rapp)', 'Rocks larger than the rover limit per 100 m² (Golombek & Rapp model)'), tex: 'F_k(D)=k\\,e^{-q(k)D},\\; q(k)=1.79+\\tfrac{0.152}{k},\\; N(D\\ge D_c)=\\int_{D_c}^{\\infty}\\tfrac{-F_k\'(D)}{\\pi D^2/4}dD', sub: `D_c = 0.40 m ÷ 0.5 = ${f(Dc, 2)} m ⇒ N = ${f(Nrocks, 2)}`, v: Nrocks, u: t('صخرة/100 م²', 'rocks/100 m²'), d: 2, tag: 'C' });
  tr.st.push({ l: t('احتمال أن تتجاوز نسبة الصخور حد العربة (10%) مع خطأ القياس واحتمال أن يكون القصور العالي صخراً أساسياً قابلاً للعبور', 'Chance the rock fraction exceeds the rover limit (10%), with measurement error and the bedrock alternative'), tex: 'p_R=(1-p_{bed})\\,\\Pr\\!\\left[\\ln I_{true}>\\ln I_{thr}\\right]', sub: `p_bed = ${f(pBedrock(ti) * 100, 1)}% ⇒ p_R = ${f(pR * 100, 2)}%`, v: pR * 100, u: '%', d: 2, tag: 'C' });
  tr.st.push({ l: t('احتمال رمل ناعم يغرز العجلات (قصور حراري أقل من 150)', 'Chance of soft wheel-embedding sand (thermal inertia below 150)'), tex: 'p_D=\\Phi\\!\\left(\\tfrac{\\ln 150-\\ln I}{0.15}\\right)', sub: `p_D = ${f(pD * 100, 2)}%`, v: pD * 100, u: '%', d: 2, tag: 'C' });
  const p = 1 - (1 - pS) * (1 - (pR || 0)) * (1 - pD);
  tr.st.push({ l: t('احتمال عائق في الخلية (الأسباب مستقلة)', 'Obstacle chance in the cell (independent causes)'), tex: 'p=1-(1-p_S)(1-p_R)(1-p_D)', sub: `p = 1 − (1 − ${f(pS, 4)})(1 − ${f(pR, 4)})(1 − ${f(pD, 4)}) = ${f(p * 100, 2)}%`, v: p * 100, u: '%', d: 2, tag: 'C' });
  tr.out = [{ l: t('الميل', 'Slope'), v: th, u: '°', d: 1, key: 'slope' }, { l: t('صخور أكبر من الحد / 100 م²', 'Rocks above the limit / 100 m²'), v: Nrocks, u: '', d: 2, key: 'rocks' }, { l: t('احتمال عائق للعربة', 'Rover obstacle chance'), v: p * 100, u: '%', d: 1, key: 'rough' }];
  const parts = [['slope', -Math.log(1 - pS)], ['rock', -Math.log(1 - (pR || 0))], ['sand', -Math.log(1 - pD)]], tot = parts.reduce((s2, x) => s2 + x[1], 0) || 1, nm = { slope: t('منحدرات صغيرة', 'small slopes'), rock: t('صخور', 'rocks'), sand: t('رمل ناعم', 'soft sand') };
  tr.sens = parts.map(([k2, v]) => ({ l: nm[k2], share: v / tot })).sort((a, b) => b.share - a.share);
  tr.concl = p < 0.05 ? t(`أرض سهلة للعربة: احتمال عائق ${f(p * 100, 1)}% فقط في هذه الخلية.`, `Easy ground: only ${f(p * 100, 1)}% obstacle chance in this cell.`) : p < 0.2 ? t(`أرض تحتاج انتباهاً: احتمال عائق ${f(p * 100, 0)}%، وأكبر سبب: ${tr.sens[0].l}.`, `Needs care: ${f(p * 100, 0)}% obstacle chance, mostly ${tr.sens[0].l}.`) : t(`أرض صعبة: احتمال عائق ${f(p * 100, 0)}%، والسبب الأول: ${tr.sens[0].l}. الأفضل الالتفاف حولها.`, `Hard ground: ${f(p * 100, 0)}% obstacle chance, mainly ${tr.sens[0].l}. Better to go around.`);
  tr.conf = imp ? 'l' : 'm';
  tr.lim = [t('نموذج الارتفاع بدقة 200 م لا يرى الصخور ولا المنحدرات الصغيرة مباشرة؛ نقدّرها إحصائياً.', 'The 200 m DEM cannot see boulders or small slopes; we estimate them statistically.'), t('القصور الحراري العالي قد يعني صخوراً أو صخراً أساسياً متماسكاً؛ نأخذ الاحتمالين بالحسبان.', 'High thermal inertia may mean boulders or solid bedrock; both are weighed.'), t('تمديد الوعورة إلى 20 م يفترض أن سلوك التضاريس كسري (هرست ثابت).', 'Scaling roughness to 20 m assumes fractal terrain (constant Hurst exponent).'), t('الأشرطة المائلة في خريطة العوائق سببها حدود صور THEMIS الملتقطة في أوقات مختلفة داخل فسيفساء القصور الحراري، لا تضاريس حقيقية.', 'Diagonal bands in the obstacle map come from seams between THEMIS images taken at different times in the thermal-inertia mosaic, not from real terrain.')];
  tr.refs = ['Horn 1981, Proc. IEEE', 'Golombek & Rapp 1997, JGR', 'Golombek et al. 2003, JGR (rock size–frequency)', 'NASA/JPL Perseverance: 0.40 m obstacles, 30° tilt'];
  return tr;
}

// =============================== ATMOSPHERE: pressure, density, column, radiation dose ===============================
export function mAtm(lat, lon) {
  const d4 = dem4(lat, lon), h = d4.v, Phi_ = S.solar ?? 500, c0 = 0.28, c1 = -2.9e-4, kap = -(c0 + c1 * Phi_), DG = 210, Q = 0.64 / 0.21, Tair = 210, R = 188.92, g = 3.711;
  const P = pAt(h), PG = pAt(PG_ELEV), rho = P / (R * Tair), col = P / g, D = DG + kap * (P - PG), Hq = D * Q;
  const tr = T('atm', t('الضغط والكثافة والإشعاع', 'Pressure, density and radiation'), t('كم هواء فوق هذه النقطة، وكم يحمينا من الأشعة الكونية؟', 'How much air is above this point, and how much does it shield us from cosmic rays?'));
  tr.inp.push({ l: t('الارتفاع', 'Elevation'), v: h, u: 'm', d: 0, tag: 'M', src: SRC.dem(), raw: d4.cells.map((x) => `${f(x.z, 0)}`).join(', ') + ' m' });
  tr.inp.push({ l: t('الضغط عند المستوى المرجعي (متوسط سنوي)', 'Pressure at the datum (annual mean)'), v: P_AREOID, u: 'Pa', d: 0, tag: 'L', src: { name: 'NASA Mars Fact Sheet; Viking/REMS', res: '—', ref: 'Williams, NASA GSFC' } });
  tr.inp.push({ l: t('الارتفاع المميّز للغلاف', 'Atmospheric scale height'), v: H_SCALE, u: 'm', d: 0, tag: 'L', src: { name: 'NASA Mars Fact Sheet', res: '—', ref: 'Williams, NASA GSFC' } });
  tr.inp.push({ l: t('حرارة الهواء القريب من السطح', 'Near-surface air temperature'), v: Tair, u: 'K', d: 0, tag: 'A', src: { name: t('متوسط المريخ ± 15 K', 'Mars mean ± 15 K'), res: '—', ref: 'NASA Mars Fact Sheet' } });
  tr.inp.push({ l: t('جرعة كيوريوسيتي المقاسة في غيل', 'Curiosity measured dose at Gale'), v: DG, u: 'µGy/day', d: 0, tag: 'M', src: SRC.rad(), raw: '210 ± 40 µGy/day; 0.64 ± 0.12 mSv/day' });
  tr.inp.push({ l: t('تعديل النشاط الشمسي للأشعة الكونية Φ', 'Solar modulation Φ'), v: Phi_, u: 'MV', d: 0, tag: 'A', src: { name: t('قيمة متوسطة؛ تُغيَّر من الافتراضات', 'mid value; change in assumptions'), res: '—', ref: 'Guo et al. 2018 (400–700 MV observed)' } });
  tr.st.push({ l: t('الضغط من معادلة توازن الهواء مع الارتفاع (نفس المعادلة في نموذج الحرارة والماء)', 'Pressure from hydrostatic balance (the same equation used by the heat and water model)'), tex: 'P=P_0\\,e^{-h/H}', sub: `P = 610 × e^(${f(-h, 0)}/11100) = 610 × ${f(Math.exp(-h / H_SCALE), 4)} = ${f(P, 0)} Pa`, v: P, u: 'Pa', d: 0, tag: 'C' });
  tr.st.push({ l: t('مقارنة بنقطة الماء الثلاثية', 'Compared with the triple point of water'), tex: 'P\\;\\text{vs}\\;611.657\\ \\text{Pa}', sub: `${f(P, 0)} ${P >= TRIPLE_P ? '≥' : '<'} 611.657 ⇒ ${P >= TRIPLE_P ? t('الماء النقي يمكن أن يكون سائلاً بين 0 °م و', 'pure water can be liquid between 0 °C and ') + f(boilingC(P), 1) + ' °C' : t('الماء النقي لا يبقى سائلاً', 'pure water cannot stay liquid')}`, v: boilingC(P), u: '°C', d: 1, tag: 'C' });
  tr.st.push({ l: t('كثافة الهواء (غاز مثالي، CO₂)', 'Air density (ideal gas, CO₂)'), tex: '\\rho=\\dfrac{P}{R\\,T},\\quad R=\\dfrac{8.314}{0.04401}=188.9\\ \\text{J kg}^{-1}\\text{K}^{-1}', sub: `ρ = ${f(P, 0)} / (188.9 × ${Tair}) = ${f(rho, 4)} kg/m³`, v: rho, u: 'kg/m³', d: 4, tag: 'C' });
  tr.st.push({ l: t('كتلة عمود الهواء فوق النقطة (درعنا الطبيعي)', 'Air column mass above the point (our natural shield)'), tex: '\\sigma=\\dfrac{P}{g}', sub: `σ = ${f(P, 0)} / 3.711 = ${f(col, 0)} kg/m² = ${f(col / 10, 1)} g/cm²`, v: col / 10, u: 'g/cm²', d: 1, tag: 'C' });
  tr.st.push({ l: t('ميل الجرعة مع الضغط كما قاسه RAD (يقل التأثير كلما زاد النشاط الشمسي)', 'Dose–pressure slope measured by RAD (weaker when the Sun is active)'), tex: '-\\kappa=c_0+c_1\\Phi,\\; c_0=0.28,\\; c_1=-2.9\\times10^{-4}', sub: `−κ = 0.28 − 0.00029 × ${Phi_} = ${f(-kap, 3)} µGy/day/Pa`, v: -kap, u: 'µGy/day/Pa', d: 3, tag: 'C' });
  tr.st.push({ l: t('الجرعة هنا بالنسبة لغيل (الفرق بالضغط من نفس النموذج يلغي أخطاءه المشتركة)', 'Dose here relative to Gale (the pressure difference from the same model cancels shared errors)'), tex: 'D=D_{Gale}+\\kappa\\,(P-P_{Gale})', sub: `P_Gale = 610 × e^(4501/11100) = ${f(PG, 0)} Pa ⇒ D = 210 − ${f(-kap, 3)} × (${f(P, 0)} − ${f(PG, 0)}) = ${f(D, 0)} µGy/day`, v: D, u: 'µGy/day', d: 0, tag: 'C' });
  tr.st.push({ l: t('الجرعة المكافئة (تأثيرها على الجسم)', 'Dose equivalent (effect on the body)'), tex: 'H=D\\,\\bar Q,\\quad \\bar Q=\\tfrac{0.64}{0.21}=3.05', sub: `H = ${f(D, 0)} × 3.05 = ${f(Hq, 0)} µSv/day = ${f(Hq * 365.25 / 1000, 0)} mSv/year`, v: Hq * 365.25 / 1000, u: 'mSv/yr', d: 0, tag: 'C' });
  // Monte Carlo
  const rg = rnd(91), N = 2000, Ps = [], Ds = [], rhos = [];
  for (let k = 0; k < N; k++) { const s = 0.9 + 0.2 * rg.u(), hh = h + 10 * rg.n(), P2 = pAt(hh, s), PG2 = pAt(PG_ELEV, s), kp = -((c0 + 0.03 * rg.n()) + (c1 + 0.6e-4 * rg.n()) * Phi_), D2 = DG + 40 * rg.n() + kp * (P2 - PG2); Ps.push(P2); Ds.push(D2); rhos.push(P2 / (R * (Tair + 15 * rg.n()))); }
  tr.mc = { N, vary: [t('الموسم: الضغط ±10% (دورة تجمّد CO₂)', 'season: pressure ±10% (CO₂ cycle)'), t('الارتفاع ±10 م', 'elevation ±10 m'), t('حرارة الهواء ±15 K', 'air temperature ±15 K'), t('جرعة غيل ±40', 'Gale dose ±40'), t('معاملا RAD c₀ و c₁ بخطئهما', 'RAD c₀, c₁ with their errors')], rows: [[t('الضغط', 'Pressure'), q(Ps, 0.5), q(Ps, 0.05), q(Ps, 0.95), 'Pa', 0], [t('الكثافة', 'Density'), q(rhos, 0.5), q(rhos, 0.05), q(rhos, 0.95), 'kg/m³', 4], [t('الجرعة', 'Dose'), q(Ds, 0.5), q(Ds, 0.05), q(Ds, 0.95), 'µGy/day', 0]] };
  tr.sens = [{ l: t('جرعة غيل المرجعية (تتغير مع النشاط الشمسي)', 'Gale reference dose (varies with solar activity)'), share: 0.86 }, { l: t('الموسم', 'Season'), share: 0.08 }, { l: t('معاملات RAD', 'RAD coefficients'), share: 0.06 }];
  { const vs = (fn) => { const a = []; for (let k = 0; k < 400; k++) a.push(fn(rnd(k + 7))); const m = a.reduce((x, y) => x + y, 0) / a.length; return a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length; };
    const vG = vs((r2) => 40 * r2.n()), vS = vs((r2) => { const s = 0.9 + 0.2 * r2.u(); return kap * (pAt(h, s) - pAt(PG_ELEV, s)); }), vK = vs((r2) => -((c0 + 0.03 * r2.n()) + (c1 + 0.6e-4 * r2.n()) * Phi_) * (P - PG)), tot = vG + vS + vK;
    tr.sens = [{ l: t('جرعة غيل المرجعية (النشاط الشمسي)', 'Gale reference dose (solar activity)'), share: vG / tot }, { l: t('الموسم (دورة الضغط)', 'Season (pressure cycle)'), share: vS / tot }, { l: t('معاملات RAD', 'RAD coefficients'), share: vK / tot }].sort((a, b) => b.share - a.share); }
  tr.out = [{ l: t('الضغط', 'Pressure'), v: P, u: 'Pa', d: 0, key: 'pres' }, { l: t('الكثافة', 'Density'), v: rho, u: 'kg/m³', d: 4, key: 'dens' }, { l: t('عمود الهواء', 'Air column'), v: col / 10, u: 'g/cm²', d: 1 }, { l: t('جرعة الأشعة الكونية', 'Cosmic-ray dose'), v: D, u: 'µGy/day', d: 0, key: 'dose' }, { l: t('المكافئة السنوية', 'Annual equivalent'), v: Hq * 365.25 / 1000, u: 'mSv/yr', d: 0 }];
  const dPct = (D - DG) / DG * 100;
  tr.concl = t(`الضغط ${f(P, 0)} باسكال (${f(P / 610, 2)} ضعف المستوى المرجعي). الهواء فوقك ${f(col / 10, 1)} غ/سم²، فالجرعة ${f(D, 0)} ميكروغراي/يوم، أي ${f(Math.abs(dPct), 0)}% ${dPct < 0 ? 'أقل' : 'أكثر'} من موقع كيوريوسيتي.`, `Pressure ${f(P, 0)} Pa (${f(P / 610, 2)}× the datum). ${f(col / 10, 1)} g/cm² of air above you gives ${f(D, 0)} µGy/day, ${f(Math.abs(dPct), 0)}% ${dPct < 0 ? 'less' : 'more'} than at Curiosity.`);
  tr.lim = [t('العلاقة بين الجرعة والضغط قيست في غيل بين 18.9 و25.7 غ/سم²؛', 'The dose–pressure relation was measured at Gale between 18.9 and 25.7 g/cm²;') + (col / 10 > 25.7 ? t(' هنا نمدّها خارج هذا المدى (استقراء).', ' here we extend it beyond that range (extrapolation).') : t(' هذه النقطة داخل المدى.', ' this point is inside that range.')), t('لا نحسب حجب الجدران والمنحدرات لجزء من السماء، ولا العواصف الشمسية المفاجئة.', 'Shielding by nearby walls and solar particle storms are not included.'), t('الضغط متوسط سنوي؛ يتغير ±10% مع تجمّد CO₂ في القطبين، وهذا داخل حساب عدم اليقين.', 'Pressure is an annual mean; it varies ±10% with polar CO₂ freezing, included in the uncertainty.')];
  tr.refs = ['Hassler et al. 2014, Science 343', 'Guo et al. 2018, JGR Planets (doi:10.1002/2016JE005206)', 'NASA Mars Fact Sheet (Williams)', 'IAPWS triple point 611.657 Pa'];
  tr.conf = col / 10 > 25.7 ? 'm' : 'h';
  return tr;
}

// =============================== WATER (1): ICE ===============================
export function mIce(lat, lon) {
  const b = [['SWIM2_c0_1', t('0–1 م', '0–1 m')], ['SWIM2_c1_5', t('1–5 م', '1–5 m')], ['SWIM2_c_5', t('أعمق من 5 م', 'deeper than 5 m')]].map(([k, l]) => ({ k, l, v: swimAt(k, lat, lon) }));
  const tr = T('ice', t('الجليد', 'Ice'), t('هل يوجد جليد مدفون قريب من السطح هنا، وعلى أي عمق؟', 'Is there buried ice near the surface here, and at what depth?'));
  for (const x of b) tr.inp.push({ l: t('اتساق البيانات مع وجود جليد، عمق ', 'Ice consistency, depth ') + x.l, v: x.v, u: '−1…+1', d: 2, tag: 'M', src: SRC.swim() });
  const cls = (v) => (!(v === v) ? t('لا بيانات', 'no data') : v >= 0.5 ? t('متسق بقوة مع الجليد', 'strongly consistent with ice') : v > 0 ? t('متسق جزئياً', 'partly consistent') : v === 0 ? t('محايد', 'neutral') : t('غير متسق', 'inconsistent'));
  tr.st.push({ l: t('معنى القيمة: كل مجموعة بيانات «تصوّت» من −1 (تنفي الجليد) إلى +1 (تؤيده)، والقيمة متوسطها الموزون', 'Meaning: each dataset votes from −1 (rules ice out) to +1 (supports it); the value is their weighted mean'), tex: 'C=\\dfrac{\\sum_i w_i\\,c_i}{\\sum_i w_i},\\quad c_i\\in[-1,1]', sub: b.map((x) => `${x.l}: ${f(x.v, 2)} → ${cls(x.v)}`).join(' · '), v: Math.max(...b.map((x) => (x.v === x.v ? x.v : -2))), u: '', d: 2, tag: 'C' });
  const best = b.slice(0, 2).filter((x) => x.v === x.v).sort((p, q2) => q2.v - p.v)[0];
  tr.out = [{ l: t('أعلى اتساق حتى 5 م', 'Best consistency to 5 m'), v: best?.v ?? NaN, u: '', d: 2, key: 'ice' }, { l: t('على عمق', 'at depth'), txt: best?.l ?? '—' }, { l: t('أعمق من 5 م', 'deeper than 5 m'), v: b[2].v, u: '', d: 2 }];
  tr.concl = !best ? t('لا تغطية لبيانات الجليد هنا.', 'No ice data coverage here.') : best.v >= 0.5 ? t(`البيانات متسقة بقوة مع جليد مدفون على عمق ${best.l} (قيمة ${f(best.v, 2)}). هذا مؤشر توفر مورد ماء، لا قياس لكميته.`, `Data strongly consistent with buried ice at ${best.l} (value ${f(best.v, 2)}). An indicator of a water resource, not its amount.`) : best.v > 0 ? t(`اتساق جزئي مع الجليد (${f(best.v, 2)} على عمق ${best.l}): بعض البيانات تؤيد وبعضها محايد.`, `Partial consistency (${f(best.v, 2)} at ${best.l}): some datasets support ice, others are neutral.`) : t('البيانات لا تؤيد وجود جليد قريب هنا.', 'The data do not support near-surface ice here.');
  tr.lim = [t('بكسل البيانات حوالي 3 كم: لا يحدد مكان الجليد داخل البكسل.', 'Pixels are ~3 km: the ice position inside a pixel is unknown.'), t('الاتساق ليس احتمالاً ولا سماكة ولا نقاوة؛ يقول فقط إن الأدلة المستقلة تتفق.', 'Consistency is not a probability, thickness or purity; it says independent evidence agrees.'), t('الرادار SHARAD أكّد جليداً مدفوناً في ركام شرق هيلاس (Holt 2008)؛ التحقق في هذه الخلية يحتاج حفراً.', 'SHARAD confirmed buried ice in debris aprons east of Hellas (Holt 2008); confirming this cell needs drilling.')];
  tr.refs = ['Morgan et al. 2021, Nature Astronomy 5', 'SWIM project, Planetary Science Institute', 'Holt et al. 2008, Science 322'];
  tr.conf = best && best.v >= 0.5 ? 'm' : 'l';
  return tr;
}

// =============================== WATER (2): HYDRATED MINERALS ===============================
export function mHyd(lat, lon) {
  const sites = (X.assets19.omega.hydSites || []).map(([lo, la, om, cr]) => ({ lon: lo, lat: la, id: om || cr, d: haversine(lat, lon, la, lo) / 1000 })).sort((a, b) => a.d - b.d);
  const near = sites[0], n100 = sites.filter((s) => s.d <= 100).length, n500 = sites.filter((s) => s.d <= 500).length, cov = omNear('BD530', lat, lon, 10);
  const tr = T('hyd', t('المعادن المائية', 'Hydrated minerals'), t('هل في الصخور هنا معادن تشكّلت بوجود الماء (طين، كبريتات)؟', 'Do the rocks here contain minerals formed with water (clays, sulfates)?'));
  tr.inp.push({ l: t('أقرب رصد لمعادن مائية', 'Nearest hydrated-mineral detection'), v: near?.d, u: 'km', d: 0, tag: 'M', src: SRC.carter(), raw: near ? `${f(Math.abs(near.lat), 2)}°S ${f(near.lon, 2)}°E · ${near.id}` : '' });
  tr.inp.push({ l: t('تغطية OMEGA الصالحة ضمن 10 كم', 'Usable OMEGA coverage within 10 km'), v: cov.cover * 100, u: '%', d: 0, tag: 'M', src: SRC.omega(), raw: `${cov.nv} / ${cov.n} ${t('بكسل', 'pixels')}` });
  tr.st.push({ l: t('عدد الرصود حول النقطة', 'Detections around the point'), tex: 'n(d\\le100\\,\\text{km}),\\; n(d\\le500\\,\\text{km})', sub: `${n100} · ${n500}`, v: n100, u: '', d: 0, tag: 'C' });
  tr.st.push({ l: t('هل الغياب دليل؟ الطيف يُرى فقط حيث التغطية صالحة والغبار قليل', 'Is absence evidence? Spectra only show where coverage is usable and dust is thin'), tex: '\\text{evidence of absence}\\propto\\text{coverage}', sub: `${t('التغطية', 'coverage')} ${f(cov.cover * 100, 0)}% ⇒ ${cov.cover > 0.5 ? t('غياب الرصد ذو معنى', 'absence is meaningful') : t('غياب الرصد ضعيف الدلالة', 'absence is weak evidence')}`, v: cov.cover * 100, u: '%', d: 0, tag: 'I' });
  tr.out = [{ l: t('رصود ضمن 100 كم', 'Detections within 100 km'), v: n100, u: '', d: 0, key: 'hyd' }, { l: t('أقرب رصد', 'Nearest detection'), v: near?.d, u: 'km', d: 0 }];
  tr.concl = n100 ? t(`يوجد ${n100} رصد لمعادن مائية ضمن 100 كم.`, `${n100} hydrated-mineral detections within 100 km.`) : t(`لم تُرصد معادن مائية هنا؛ أقرب رصد على بعد ${f(near?.d, 0)} كم. تغطية الطيف المحلية ${f(cov.cover * 100, 0)}% فقط، لذا الغياب ${cov.cover > 0.5 ? 'ذو دلالة' : 'لا ينفي وجودها'}.`, `No hydrated minerals detected here; nearest is ${f(near?.d, 0)} km away. Local spectral coverage is only ${f(cov.cover * 100, 0)}%, so absence ${cov.cover > 0.5 ? 'is meaningful' : 'does not rule them out'}.`);
  tr.lim = [t('الكتالوج يضم رصوداً مؤكدة فقط؛ صور CRISM عالية الدقة لا تغطي كل المكان.', 'The catalogue lists confirmed detections only; high-resolution CRISM images do not cover everywhere.'), t('قاع هيلاس كثير الغبار الجوي والصقيع شتاءً، فكثير من بكسلات OMEGA رُفضت.', 'Hellas floor often has aerosols and winter frost, so many OMEGA pixels were rejected.')];
  tr.refs = ['Carter et al. 2013, JGR Planets 118', 'Ody et al. 2012, JGR 117'];
  tr.conf = cov.cover > 0.5 ? 'm' : 'l';
  return tr;
}

// =============================== WATER (3): POSSIBLE LIQUID (season) + point thermal model (async) ===============================
export const LIQ_KIND = () => ({ pure: t('ماء نقي', 'pure water'), chl: t('محلول كلوريد', 'chloride brine'), per: t('محلول بيركلورات', 'perchlorate brine') });
export function mLiq(lat, lon, th) {
  const w = W(), k = S.season, sn = w.seasons[k], j = cellOf(lat, lon), vals = { pure: j >= 0 ? season(k, 'pure')[j] : NaN, chl: j >= 0 ? season(k, 'chl')[j] : NaN, per: j >= 0 ? season(k, 'per')[j] : NaN };
  const tr = T('liq', t('الماء السائل المحتمل', 'Possible liquid water'), t(`هل يمكن أن يبقى الماء سائلاً هنا ولو لساعات في السول، في موسم Ls ${sn.Ls}°؟`, `Can water stay liquid here even for hours per sol, at season Ls ${sn.Ls}°?`));
  tr.inp.push({ l: t('القصور الحراري', 'Thermal inertia'), v: X.TI[idxOf(lat, lon)], u: 'J m⁻² K⁻¹ s⁻½', d: 0, tag: 'M', src: SRC.ti() }, { l: t('الارتفاع', 'Elevation'), v: dem4(lat, lon).v, u: 'm', d: 0, tag: 'M', src: SRC.dem() }, { l: t('بياض السطح', 'Surface albedo'), v: 0.22, u: '', d: 2, tag: 'A', src: { name: t('قيمة نموذجية ± 0.05 (في التجارب)', 'typical value ± 0.05 (in the runs)'), res: '—', ref: 'TES albedo range' } }, { l: t('عتامة الغبار وبخار الماء حسب الموسم', 'Dust opacity and water vapour by season'), v: sn.Ls, u: 'Ls °', d: 0, tag: 'A', src: { name: t('مناخ نموذجي', 'typical climatology'), res: '—', ref: 'Montabone et al. 2015; Smith 2004' } });
  tr.st.push({ l: t('حرارة السطح ساعة بساعة: توازن طاقة + توصيل حراري في التربة (26 طبقة، 8 سولات حتى الاستقرار)', 'Surface temperature hour by hour: energy balance + heat conduction in the soil (26 layers, 8 sols to settle)'), tex: '(1-A)Q_\\odot+L_\\downarrow=\\varepsilon\\sigma T_s^4+k\\left.\\tfrac{\\partial T}{\\partial z}\\right|_0,\\quad \\tfrac{\\partial T}{\\partial t}=\\kappa\\tfrac{\\partial^2T}{\\partial z^2}', sub: th ? `T_s: ${f(th.dc.Tmin - 273.15, 0)} … ${f(th.dc.Tmax - 273.15, 0)} °C` : t('يُحسب الآن…', 'computing…'), v: th ? th.dc.Tmax - 273.15 : NaN, u: '°C', d: 0, tag: 'C' });
  if (th) {
    tr.st.push({ l: t('شرط الماء النقي: فوق 0 °م، تحت درجة الغليان عند هذا الضغط، والضغط فوق النقطة الثلاثية', 'Pure water: above 0 °C, below boiling at this pressure, pressure above the triple point'), tex: '273.15\\le T_s\\le T_b(P),\\; P\\ge611.657\\,\\text{Pa}', sub: `P = ${f(th.dc.P, 0)} Pa, T_b = ${f(th.ww.Tboil - 273.15, 1)} °C ⇒ ${f(th.ww.pure, 1)} h/sol`, v: th.ww.pure, u: 'h/sol', d: 1, tag: 'C' });
    const bs = th.ww.salts.filter((x) => x.hours > 0).sort((a, b) => b.hours - a.hours)[0];
    tr.st.push({ l: t('شرط المحلول الملحي: الحرارة فوق نقطة التجمّد المشتركة للملح، والرطوبة النسبية فوق نشاطه المائي', 'Brine: temperature above the salt eutectic and relative humidity above its water activity'), tex: 'T_s\\ge T_{eut},\\quad RH_{liq}=\\dfrac{e}{e_{liq}(T_s)}\\ge a_w', sub: bs ? `${bs.name}: T_eut = ${f(bs.Teut - 273.15, 0)} °C, a_w = ${f(bs.aw, 2)} ⇒ ${f(bs.hours, 1)} h/sol` : t('لا ملح يحقق الشرطين معاً في هذا الموسم', 'no salt meets both conditions this season'), v: bs ? bs.hours : 0, u: 'h/sol', d: 1, tag: 'C' });
    tr.mc = { N: th.mc.N, vary: [t('القصور الحراري ×e^(±0.15)', 'thermal inertia ×e^(±0.15)'), t('البياض 0.17–0.27', 'albedo 0.17–0.27'), t('الغبار ×0.7–1.3', 'dust ×0.7–1.3'), t('بخار الماء ×0.6–1.5', 'water vapour ×0.6–1.5'), t('الضغط ±10%', 'pressure ±10%')], rows: [[t('ساعات الماء النقي', 'Pure-water hours'), th.mc.pure.med, th.mc.pure.p10, th.mc.pure.p90, 'h/sol', 1], [t('أعلى حرارة', 'Max temperature'), th.mc.Tmax.med - 273.15, th.mc.Tmax.p10 - 273.15, th.mc.Tmax.p90 - 273.15, '°C', 0]], p: { pure: th.mc.pure.p, brine: Math.max(...th.mc.salts.map((x) => x.p)) } };
  }
  tr.st.push({ l: t(`خريطة الموسم: نسبة 40 تجربة احتمالية تحقق فيها الشرط (شبكة 1.6 كم)`, 'Season map: share of 40 Monte Carlo runs meeting the condition (1.6 km grid)'), tex: 'p=\\dfrac{n_{ok}}{N}', sub: `${LIQ_KIND().pure} ${f(vals.pure, 0)}% · ${LIQ_KIND().chl} ${f(vals.chl, 0)}% · ${LIQ_KIND().per} ${f(vals.per, 0)}%`, v: vals[S.liq || 'pure'], u: '%', d: 0, tag: 'C' });
  tr.out = [{ l: t('احتمال نافذة ماء نقي', 'Pure-water window chance'), v: vals.pure, u: '%', d: 0, key: 'liq' }, { l: t('احتمال محلول بيركلورات', 'Perchlorate brine chance'), v: vals.per, u: '%', d: 0 }];
  if (th) tr.out.push({ l: t('ساعات ماء نقي في السول', 'Pure-water hours per sol'), v: th.ww.pure, u: 'h', d: 1 });
  const best = Math.max(vals.pure || 0, vals.chl || 0, vals.per || 0);
  tr.concl = best >= 50 ? t(`في هذا الموسم يتحقق شرط بقاء الماء سائلاً في ${f(best, 0)}% من التجارب${th ? `، لمدة ${f(Math.max(th.ww.pure, ...th.ww.salts.map((x) => x.hours)), 1)} ساعة في السول` : ''}. السائل عابر: يتبخر أو يتجمد بعد ساعات.`, `This season the liquid condition holds in ${f(best, 0)}% of runs${th ? `, for ${f(Math.max(th.ww.pure, ...th.ww.salts.map((x) => x.hours)), 1)} h per sol` : ''}. The liquid is transient.`) : best > 0 ? t(`نافذة السائل ممكنة لكن غير مؤكدة (${f(best, 0)}% من التجارب).`, `A liquid window is possible but uncertain (${f(best, 0)}% of runs).`) : t('لا نافذة ماء سائل في هذا الموسم هنا.', 'No liquid window here this season.');
  tr.lim = [t('نموذج حراري أحادي البعد بمناخ نموذجي؛ لا يرى الظلال الصغيرة ولا الصقيع المحلي.', '1-D thermal model with typical climate; it misses small shadows and local frost.'), t('«سائل» هنا يعني أن الشروط الفيزيائية تسمح، لا أننا رأينا ماءً.', '“Liquid” means physics allows it, not that water was seen.'), t('الماء النقي عند هذا الضغط يغلي قرب 7 °م: نافذته ضيقة.', 'Pure water boils near 7 °C at this pressure: the window is narrow.')];
  tr.refs = ['Murphy & Koop 2005, QJRMS (vapour pressure)', 'Rivera-Valentín et al. 2020, Nat. Astron. (brines)', 'Chevrier et al. 2009; Pestova et al. 2005 (eutectics)', 'Kieffer 2013, JGR (thermal model)'];
  tr.conf = th ? 'm' : 'l';
  return tr;
}

// =============================== IRON OXIDES: ferric (hematite family) and magnetite indicator ===============================
export function mFe(lat, lon) {
  const a = omAt('BD530', lat, lon), b = omAt('NNPHS', lat, lon), nb = omNear('BD530', lat, lon, 3), nn = omNear('NNPHS', lat, lon, 3), near = a.v === a.v ? a : nb.nearest || omNear('BD530', lat, lon, 25).nearest;
  const bd = a.v === a.v ? a.v : near?.v ?? NaN, nps = b.v === b.v ? b.v : nn.mean, gp = gpct('BD530', bd), gn = gpct('NNPHS', nps);
  const tr = T('fe', t('الهيماتيت وأكاسيد الحديد', 'Hematite and iron oxides'), t('هل السطح هنا مؤكسد (حديد ثلاثي)، وهل توجد علامة هيماتيت بلوري؟', 'Is the surface oxidised (ferric iron), and is there a sign of crystalline hematite?'));
  tr.inp.push({ l: t('عمق حزمة الحديد الثلاثي BD530', 'Ferric band depth BD530'), v: bd, u: '', d: 3, tag: 'M', src: SRC.omega(), raw: a.v === a.v ? t('بكسل النقطة نفسها', 'the point’s own pixel') : near ? t(`لا بيانات هنا؛ أقرب بكسل صالح على بعد ${f(near.d, 1)} كم`, `no data here; nearest valid pixel ${f(near.d, 1)} km away`) : t('لا بيانات ضمن 25 كم', 'no data within 25 km') });
  tr.inp.push({ l: t('نسبة الانعكاس 0.88/0.78 ميكرون', 'Reflectance ratio 0.88/0.78 µm'), v: nps, u: '', d: 3, tag: 'M', src: SRC.omega() });
  tr.st.push({ l: t('درجة أكسدة السطح من حافة الامتصاص عند 0.53 ميكرون', 'Degree of oxidation from the 0.53 µm absorption edge'), tex: 'BD530=1-\\dfrac{R(0.55)}{\\tfrac12R(0.44)+\\tfrac12R(0.65)}', sub: `BD530 = ${f(bd, 3)} ⇒ ${t('المئين العالمي', 'global percentile')} ${f(gp, 0)}`, v: gp, u: t('مئين', 'pct'), d: 0, tag: 'C' });
  tr.st.push({ l: t('حجم حبيبات أكاسيد الحديد: نسبة > 1 تعني حبيبات نانوية (غبار)، < 1 تعني حبيبات أكبر أو حزمة بيروكسين', 'Grain size of the oxides: ratio > 1 means nanophase (dust); < 1 coarser grains or a pyroxene band'), tex: 'r=\\dfrac{R(0.88)}{R(0.78)}', sub: `r = ${f(nps, 3)} ${nps < 1 ? '< 1' : '≥ 1'} ⇒ ${nps < 1 ? t('غبار قليل؛ حبيبات أخشن أو بيروكسين', 'little dust; coarser grains or pyroxene') : t('غطاء غبار نانوي', 'nanophase dust cover')} · ${t('المئين', 'percentile')} ${f(gn, 0)}`, v: nps, u: '', d: 3, tag: 'I' });
  tr.st.push({ l: t('الهيماتيت البلوري الرمادي يُرصد بالأشعة تحت الحمراء الحرارية (TES)؛ خريطته العالمية لا تضم هيلاس', 'Grey crystalline hematite is seen in thermal infrared (TES); its global map does not include Hellas'), tex: '\\text{TES hematite: Meridiani, Aram, Valles Marineris}', sub: t('لا رصد عند دقة ~3 كم', 'not detected at ~3 km resolution'), v: 0, u: '', d: 0, tag: 'L' });
  const ox = !(gp === gp) ? t('غير معروفة', 'unknown') : gp < 10 ? t('ضعيفة جداً', 'very weak') : gp < 50 ? t('دون المتوسط', 'below average') : gp < 90 ? t('فوق المتوسط', 'above average') : t('عالية', 'high');
  tr.out = [{ l: t('الأكسدة (مئين عالمي)', 'Oxidation (global percentile)'), v: gp, u: '', d: 0, key: 'fe' }, { l: 'BD530', v: bd, u: '', d: 3 }, { l: t('هيماتيت بلوري', 'Crystalline hematite'), txt: t('لا دليل', 'no evidence') }];
  tr.concl = t(`أكسدة الحديد هنا ${ox}${gp === gp ? ` (المئين ${f(gp, 0)} عالمياً)` : ''}. لا دليل على هيماتيت بلوري؛ ${!(nps === nps) ? 'لا قياس لغطاء الغبار هنا' : nps < 1 ? 'السطح قليل الغبار، وهو أقرب إلى صخر بازلتي غير متجوّى' : 'السطح مغطى بغبار نانوي يحجب الصخر تحته'}.`, `Iron oxidation here is ${ox}${gp === gp ? ` (global percentile ${f(gp, 0)})` : ''}. No evidence of crystalline hematite; ${!(nps === nps) ? 'no dust-cover measurement here' : nps < 1 ? 'the surface has little dust, closer to unweathered basalt' : 'nanophase dust hides the rock below'}.`);
  tr.lim = [t(`OMEGA غطّى ${f(nb.cover * 100, 0)}% فقط من البكسلات ضمن 3 كم.`, `OMEGA covered only ${f(nb.cover * 100, 0)}% of pixels within 3 km.`), t('BD530 يقيس الحديد الثلاثي عامة (غبار + صخور)، لا الهيماتيت وحده.', 'BD530 measures ferric iron in general (dust + rocks), not hematite alone.'), t('النسبة < 1 قد تأتي من حزمة البيروكسين قرب 0.9 ميكرون لا من أكاسيد الحديد.', 'A ratio < 1 may come from the pyroxene band near 0.9 µm instead of iron oxides.')];
  tr.refs = ['Ody et al. 2012, JGR 117', 'Morris et al. 2000, JGR (BD530)', 'Christensen et al. 2001, JGR 106 (TES hematite)'];
  tr.conf = a.v === a.v ? 'm' : 'l';
  return tr;
}
export function mMag(lat, lon) {
  const u = geoUnit(lat, lon), px = omNear('PYX', lat, lon, 5), al = omAt('ALB', lat, lon), gPY = X.assets19.omega.omegaGlobal?.PYX?.pct, gAL = X.assets19.omega.omegaGlobal?.ALB?.pct;
  const pv = px.mean, sGeo = u ? (/v$/.test(u.unit) ? 1 : 0.5) : 0, sPy = !(pv === pv) ? 0 : pv >= gPY['50'] ? 1 : 0.5, sAl = !(al.v === al.v) ? 0 : al.v <= gAL['25'] ? 1 : al.v <= gAL['50'] ? 0.5 : 0, score = sGeo + sPy + sAl;
  const tr = T('mag', t('الماغنتيت (مؤشر غير مباشر)', 'Magnetite (indirect indicator)'), t('هل الصخور هنا من النوع الذي يحمل الماغنتيت عادة (بازلت بركاني داكن)؟', 'Are the rocks here of the kind that usually carries magnetite (dark volcanic basalt)?'));
  tr.inp.push({ l: t('الوحدة الجيولوجية', 'Geologic unit'), v: NaN, txt: u ? `${u.unit} — ${u.desc}` : '—', tag: 'M', src: SRC.geo() });
  tr.inp.push({ l: t('حزمة البيروكسين عند 2 ميكرون (متوسط 5 كم)', 'Pyroxene 2 µm band (5 km mean)'), v: pv, u: '', d: 4, tag: 'M', src: SRC.omega(), raw: `${px.nv}/${px.n} ${t('بكسل صالح', 'valid pixels')}` });
  tr.inp.push({ l: t('البياض عند 1.08 ميكرون', 'Albedo at 1.08 µm'), v: al.v, u: '', d: 3, tag: 'M', src: SRC.omega() });
  tr.inp.push({ l: t('مغنطة القشرة في هيلاس', 'Crustal magnetisation in Hellas'), v: NaN, txt: t('شبه معدومة', 'nearly none'), tag: 'L', src: { name: 'MGS MAG/ER', res: '~200 km', ref: 'Acuña et al. 1999, Science 284' } });
  tr.st.push({ l: t('نقاط المؤشر: وحدة بركانية = 1 (مرتفعات نواشية = 0.5)، بيروكسين فوق الوسيط العالمي = 1، سطح داكن (ربع أدنى عالمياً) = 1', 'Indicator points: volcanic unit = 1 (Noachian highland = 0.5), pyroxene above global median = 1, dark surface (global lowest quarter) = 1'), tex: 'M=s_{geo}+s_{pyx}+s_{alb}\\in[0,3]', sub: `${f(sGeo, 1)} + ${f(sPy, 1)} + ${f(sAl, 1)} = ${f(score, 1)}`, v: score, u: '/3', d: 1, tag: 'I' });
  tr.st.push({ l: t('المغنطة: الاصطدام الذي شكّل هيلاس سخّن القشرة فوق درجة كوري للماغنتيت (580 °م) فمحا مغنطتها', 'Magnetisation: the Hellas impact heated the crust above magnetite’s Curie point (580 °C), erasing its remanence'), tex: 'T>T_C=580^\\circ\\text{C}\\Rightarrow M_{rem}\\to0', sub: t('لا يمكن رصد الماغنتيت مغناطيسياً من المدار هنا', 'magnetite cannot be detected magnetically from orbit here'), v: 0, u: '', d: 0, tag: 'L' });
  const cls = score >= 2 ? t('مرتفع نسبياً', 'relatively high') : score >= 1 ? t('متوسط', 'medium') : t('منخفض', 'low');
  tr.out = [{ l: t('مؤشر الماغنتيت', 'Magnetite indicator'), v: score, u: '/3', d: 1, key: 'mag' }, { l: t('التصنيف', 'Class'), txt: cls }];
  tr.concl = t(`المؤشر ${f(score, 1)} من 3 (${cls}): ${u && /v$/.test(u.unit) ? 'وحدة بركانية' : 'مرتفعات قديمة'}${pv === pv ? `، بيروكسين ${sPy === 1 ? 'واضح' : 'ضعيف'}` : ''}. الماغنتيت معدن ثانوي شائع في البازلت، لكن لا قياس مباشر له من المدار.`, `Indicator ${f(score, 1)}/3 (${cls}): ${u && /v$/.test(u.unit) ? 'volcanic unit' : 'old highlands'}${pv === pv ? `, ${sPy === 1 ? 'clear' : 'weak'} pyroxene` : ''}. Magnetite is a common accessory mineral in basalt, but there is no direct orbital measurement of it.`);
  tr.lim = [t('لا توجد خريطة مدارية للماغنتيت: هذا مؤشر صخري لا رصد.', 'There is no orbital magnetite map: this is a rock-type indicator, not a detection.'), t('العتبات (الوسيط والربع الأدنى) اختيار منا ومعلنة.', 'The thresholds (median, lowest quarter) are our declared choice.')];
  tr.refs = ['Acuña et al. 1999, Science 284', 'Ody et al. 2012, JGR 117', 'Tanaka et al. 2014, USGS SIM 3292'];
  tr.conf = 'l';
  return tr;
}

// =============================== LIFE (ancient / present) ===============================
const LIFE_TF = () => ({
  channel: [t('موقع طبوغرافي نسبي: الارتفاع ناقص متوسط 4 كم حوله', 'Topographic position: height minus the 4 km mean around'), 'F=\\operatorname{clamp}(-\\Delta z/80\\,\\text{m})'],
  sediment: [t('القصور الحراري قرب 260 = رواسب ناعمة متماسكة', 'Thermal inertia near 260 = fine cohesive sediment'), 'F=e^{-\\left(\\frac{\\ln I-\\ln260}{0.45}\\right)^2}'],
  basin: [t('مكان منخفض في المنطقة', 'Low in the region'), 'F=\\dfrac{z_{max}-z}{z_{max}-z_{min}}'],
  shield: [t('هواء أكثف = حماية من الإشعاع', 'Thicker air = radiation shield'), 'F=\\operatorname{clamp}\\!\\left(\\tfrac{P-550}{450}\\right)'],
  water: [t('أعلى احتمال نافذة سائل خلال السنة', 'Best liquid-window chance over the year'), 'F=\\max_{Ls}p_{liq}/100'],
  warm: [t('أعلى حرارة نهارية', 'Peak daytime temperature'), 'F=\\operatorname{clamp}\\!\\left(\\tfrac{T_{max}-230}{60}\\right)'],
  ice: [t('اتساق الجليد على عمق 1–5 م', 'Ice consistency at 1–5 m'), 'F=\\tfrac{C_{1-5}+1}{2}'],
});
export function mLife(lat, lon, mode, joint) {
  const L = lifeGrid(), j = cellOf(lat, lon), Wt = LIFE_W[mode], tf = LIFE_TF();
  const tr = T(mode === 'ancient' ? 'lifeA' : 'lifeP', mode === 'ancient' ? t('الحياة القديمة (مؤشر)', 'Ancient life (index)') : t('الحياة الحالية (مؤشر)', 'Present life (index)'), mode === 'ancient' ? t('هل هذا مكان جيد للبحث عن آثار حياة قديمة محفوظة؟', 'Is this a good place to search for preserved signs of ancient life?') : t('هل تتحقق هنا اليوم شروط تسمح بحياة ميكروبية ولو لساعات؟', 'Are conditions for microbial life met here today, even for hours?'));
  if (j < 0) { tr.concl = t('خارج منطقة الدراسة.', 'Outside the study area.'); return tr; }
  let s = 0; const rows = [];
  for (const k of LIFE_F) { if (!Wt[k]) continue; const F = L.F[k][j]; s += Wt[k] / 100 * F; rows.push({ k, F, w: Wt[k] }); tr.st.push({ l: `${LIFE_NAME[k][S.lang]} — ${tf[k]?.[0] || ''}`, tex: tf[k]?.[1] || 'F', sub: `F = ${f(F, 2)} × ${Wt[k]}% = ${f(F * Wt[k], 1)}`, v: F * Wt[k], u: t('نقطة', 'pts'), d: 1, tag: 'C' }); }
  let rank = 0; const I = L.idx[mode]; for (let q2 = 0; q2 < L.n; q2++) if (I.s[q2] > I.s[j]) rank++;
  tr.st.push({ l: t('المؤشر = مجموع العوامل الموزونة (الأوزان حكم علمي معلن)', 'Index = weighted sum of factors (weights are a declared scientific judgement)'), tex: 'I=\\sum_i w_i F_i', sub: `I = ${f(s * 100, 0)} / 100 ⇒ ${t('أفضل من', 'better than')} ${f(100 - rank / L.n * 100, 0)}% ${t('من المنطقة', 'of the area')}`, v: s * 100, u: '/100', d: 0, tag: 'C' });
  const rob = lifeRobust(j, mode); tr.mc = { N: 200, vary: [t('كل وزن × عامل عشوائي بين 0.5 و1.5', 'every weight × a random factor 0.5–1.5')], rows: [], robust: rob };
  tr.sens = rows.map((r) => ({ l: LIFE_NAME[r.k][S.lang], share: (r.F * r.w) / Math.max(1e-6, s * 100) })).sort((a, b) => b.share - a.share);
  if (mode === 'present' && joint) {
    const b = joint.base; tr.st.push({ l: t('الشرط المشترك ساعة بساعة: ماء سائل و نشاط مائي ≥ 0.60 و حرارة ≥ −18 °م معاً', 'Joint condition hour by hour: liquid AND water activity ≥ 0.60 AND temperature ≥ −18 °C together'), tex: 'h=\\sum_t \\mathbb 1[\\,liq_t\\wedge a_{w,t}\\ge0.6\\wedge T_t\\ge255\\,\\text K\\,]\\,\\Delta t', sub: `${f(b.h, 1)} h/sol (${t('حرارة كافية', 'warm enough')} ${f(b.hT, 1)} h · ${t('رطوبة كافية', 'humid enough')} ${f(b.hA, 1)} h · ${t('سائل', 'liquid')} ${f(b.hL, 1)} h)`, v: b.h, u: 'h/sol', d: 1, tag: 'C' });
    tr.mc.rows.push([t('احتمال تحقق الشرط المشترك', 'Chance the joint condition is met'), joint.mc.p * 100, NaN, NaN, '%', 0]);
  }
  tr.out = [{ l: t('المؤشر', 'Index'), v: s * 100, u: '/100', d: 0, key: mode === 'ancient' ? 'lifeA' : 'lifeP' }, { l: t('ترتيبه في المنطقة', 'Rank in the area'), v: 100 - rank / L.n * 100, u: t('% أفضل من', '% better than'), d: 0 }];
  if (joint && mode === 'present') tr.out.push({ l: t('ساعات الشرط المشترك', 'Joint-condition hours'), v: joint.base.h, u: 'h/sol', d: 1 });
  tr.concl = mode === 'ancient' ? t(`مؤشر الحياة القديمة ${f(s * 100, 0)}/100، أفضل من ${f(100 - rank / L.n * 100, 0)}% من المنطقة. أقوى عامل: ${tr.sens[0]?.l}. يبقى ضمن أفضل 10% في ${f(rob, 0)}% من تجارب تغيير الأوزان.`, `Ancient-life index ${f(s * 100, 0)}/100, better than ${f(100 - rank / L.n * 100, 0)}% of the area. Strongest factor: ${tr.sens[0]?.l}. Stays in the top 10% in ${f(rob, 0)}% of weight changes.`) : t(`مؤشر الحياة الحالية ${f(s * 100, 0)}/100.${joint ? ` الشرط المشترك يتحقق ${f(joint.base.h, 1)} ساعة في السول.` : ''} هذا تقييم صلاحية لا رصد لحياة.`, `Present-life index ${f(s * 100, 0)}/100.${joint ? ` The joint condition holds ${f(joint.base.h, 1)} h per sol.` : ''} This is habitability, not a detection of life.`);
  tr.lim = [t('المؤشر ترتيب نسبي داخل المنطقة، لا احتمال لوجود حياة.', 'The index ranks places within the area; it is not a probability of life.'), t('لا رصد لمعادن مائية هنا، وهي أقوى دليل على بيئة مائية قديمة؛ هذا ينقص الثقة.', 'No hydrated minerals are detected here — the strongest evidence of an old aqueous setting; this lowers confidence.'), t('شبكة العوامل 1.6 كم.', 'Factor grid is 1.6 km.')];
  tr.refs = ['Westall et al. 2015, Astrobiology 15', 'Rummel et al. 2014, Astrobiology 14 (Special Regions)', 'Stevens et al. 2019 (water activity limits)'];
  tr.conf = rob >= 70 ? 'm' : 'l';
  return tr;
}

// =============================== COMMUNICATION (relay minutes) ===============================
export function mComm(lat, lon) {
  const cm = X.commMap, G = X.G, rr = Math.round(G.rowOf(lat)), cc = Math.round(G.colOf(lon)); const tr = T('comm', t('الاتصال بالمدارات', 'Orbiter relay'), t('كم دقيقة تستطيع العربة إرسال بياناتها عبر المدارات من هنا؟', 'How many minutes can the rover relay data through orbiters from here?'));
  if (!cm) { tr.concl = t('يُحسب الآن…', 'computing…'); return tr; }
  const ci = Math.min(cm.h2 - 1, Math.floor(rr / cm.step)) * cm.w2 + Math.min(cm.w2 - 1, Math.floor(cc / cm.step)), v = cm.use[ci];
  tr.inp.push({ l: t('مدارات المريخ ومداراتها', 'Mars orbiters and their orbits'), v: NaN, txt: 'MRO · Mars Odyssey · TGO', tag: 'L', src: { name: t('عناصر مدارية منشورة', 'published orbital elements'), res: '—', ref: 'NASA/ESA' } }, { l: t('أفق التضاريس (36 اتجاهاً)', 'Terrain horizon (36 directions)'), v: NaN, txt: t('من نموذج الارتفاع', 'from the DEM'), tag: 'C', src: SRC.dem() });
  tr.st.push({ l: t('دقائق يكون فيها مدار فوق الأفق المحلي بأكثر من 10° خلال 8 ساعات عمل', 'Minutes with an orbiter more than 10° above the local horizon during 8 working hours'), tex: 't_{use}=\\sum_{passes}\\int \\mathbb 1[\\,e(t)>\\max(10^\\circ,h_{terrain}(az))\\,]\\,dt', sub: `${f(v, 0)} min`, v, u: 'min', d: 0, tag: 'C' });
  tr.out = [{ l: t('دقائق الاتصال', 'Contact minutes'), v, u: 'min', d: 0, key: 'comm' }];
  tr.concl = t(`${f(v, 0)} دقيقة اتصال صالحة خلال يوم العمل.`, `${f(v, 0)} usable contact minutes in the working day.`);
  tr.lim = [t('شبكة 3.2 كم؛ مدارات مبسطة (كبلر + J2).', '3.2 km grid; simplified orbits (Kepler + J2).')]; tr.refs = ['Vallado 2013 (orbit propagation)']; tr.conf = 'm';
  return tr;
}

// all point models at once (sync part)
export function pointAll(lat, lon, asy = {}) {
  return { terrain: mTerrain(lat, lon), atm: mAtm(lat, lon), ice: mIce(lat, lon), hyd: mHyd(lat, lon), liq: mLiq(lat, lon, asy.th), fe: mFe(lat, lon), mag: mMag(lat, lon), lifeA: mLife(lat, lon, 'ancient'), lifeP: mLife(lat, lon, 'present', asy.joint), comm: mComm(lat, lon) };
}
export const siteAt = (lat, lon) => { const G = X.G, r = Math.round(G.rowOf(lat)), c = Math.round(G.colOf(lon)), i = r * G.w + c, dzdx = (G.z[i + 1] - G.z[i - 1]) / (2 * G.dxRow[r]), dzdy = (G.z[i - G.w] - G.z[i + G.w]) / (2 * G.dy); let ti = X.TI[i]; if (!(ti === ti)) ti = 330; return { lat, lon, elev: G.z[i], TI: ti, slopeDeg: Math.atan(Math.hypot(dzdx, dzdy)) * 180 / Math.PI, aspectDeg: (Math.atan2(-dzdx, -dzdy) * 180 / Math.PI + 360) % 360 }; };
void annualMax;
