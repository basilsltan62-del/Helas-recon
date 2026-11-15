// HELLAS RECON v15 — light, main-thread science: seasonal water maps, life factors, area statistics, route Monte Carlo, science stops.
import { unzlibSync } from 'fflate';
import { pip } from '../core/astar.js';
import { pressureAt, haversine, sunAt } from '../core/mars.js';
import { VEHICLES, rockDensity } from '../core/hazard.js';
import { PERSEVERANCE as PV, ROVER_A, slip, roverSpeed, dCrit, solEnergyWh } from '../core/rover.js';
import { S, t, X } from './util20.js';

// ---------- seasons ----------
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const cache = {};
export const W = () => X.assets.wseason;
export function season(k, kind) { const key = k + kind; return (cache[key] ||= unzlibSync(b64(W().seasons[k][kind]))); }
export const seasonName = (Ls) => { const i = Math.floor(((Ls % 360) + 360) % 360 / 90); return S.lang === 'ar' ? ['خريف', 'شتاء', 'ربيع', 'صيف'][i] + ' (نصف الكرة الجنوبي)' : ['autumn', 'winter', 'spring', 'summer'][i] + ' (southern hemisphere)'; };
export const seasonShort = (Ls) => { const i = Math.floor(((Ls % 360) + 360) % 360 / 90); return S.lang === 'ar' ? ['خريف', 'شتاء', 'ربيع', 'صيف'][i] : ['Autumn', 'Winter', 'Spring', 'Summer'][i]; };
export function cellOf(lat, lon) { const G = X.G, w = W(), r = Math.floor((lat - G.lat0) / G.dlat / w.step), c = Math.floor((lon - G.lon0) / G.dlon / w.step); if (r < 0 || c < 0 || r >= w.h2 || c >= w.w2) return -1; return r * w.w2 + c; }
export function annualMax(kind) { const key = 'max' + kind; if (cache[key]) return cache[key]; const w = W(), out = new Uint8Array(w.w2 * w.h2); for (let k = 0; k < 12; k++) { const a = season(k, kind); for (let i = 0; i < out.length; i++) if (a[i] > out[i]) out[i] = a[i]; } return (cache[key] = out); }
export function waterStats(k, kind, ring) {
  const w = W(), a = season(k, kind), G = X.G; let n = 0, sum = 0, mx = 0, over = 0;
  for (let r = 0; r < w.h2; r++) for (let c = 0; c < w.w2; c++) { const la = G.latOf(Math.min(G.h - 1, r * w.step + 4)), lo = G.lonOf(Math.min(G.w - 1, c * w.step + 4)); if (ring && !pip(lo, la, ring)) continue; const v = a[r * w.w2 + c]; n++; sum += v; mx = Math.max(mx, v); if (v >= 30) over++; }
  return { n, mean: n ? sum / n : 0, max: mx, over: n ? over / n * 100 : 0 };
}

// ---------- life factors (coarse grid of the water precompute) ----------
export const LIFE_F = ['channel', 'sediment', 'basin', 'shield', 'water', 'warm', 'ice', 'access', 'hirise'];
// v19: science-only weights (engineering factors — access, imagery — belong to the mission decision, not to a life index)
export const LIFE_W = { ancient: { channel: 25, sediment: 25, basin: 20, shield: 15, water: 0, warm: 0, ice: 15, access: 0, hirise: 0 }, present: { channel: 0, sediment: 10, basin: 0, shield: 20, water: 30, warm: 20, ice: 20, access: 0, hirise: 0 } };
export const LIFE_NAME = {
  channel: { ar: 'شكل قناة أو وادٍ', en: 'Channel / valley shape', src: 'MOLA+HRSC', fn: 'place', why: { ar: 'الماء الجاري القديم ترك قنوات؛ قاعها يجمع الرواسب.', en: 'Ancient flowing water carved channels; their floors collect sediment.' } },
  sediment: { ar: 'رواسب ناعمة', en: 'Fine sediments', src: 'THEMIS', fn: 'place', why: { ar: 'الطين والرمل الناعم يحفظان آثار الحياة أفضل من الصخر.', en: 'Fine mud and sand preserve biosignatures better than rock.' } },
  basin: { ar: 'منخفض يجمع الماء', en: 'Low basin floor', src: 'MOLA+HRSC', fn: 'place', why: { ar: 'الماء يجري إلى الأسفل ويتجمع في المنخفضات.', en: 'Water flows downhill and pools in lows.' } },
  shield: { ar: 'حماية جوية من الإشعاع', en: 'Air shielding', src: 'MOLA + RAD', fn: 'route', why: { ar: 'الهواء الأكثف في القاع يمتص جزءاً من الأشعة الكونية.', en: 'Thicker air on deep floors absorbs some cosmic rays.' } },
  water: { ar: 'نافذة ماء سائل اليوم', en: 'Liquid window today', src: 'THEMIS + TES', fn: 'water', why: { ar: 'الحياة تحتاج ماءً سائلاً ولو لساعات.', en: 'Life needs liquid water, even for hours.' } },
  warm: { ar: 'دفء النهار', en: 'Daytime warmth', src: 'THEMIS + Mars24', fn: 'water', why: { ar: 'التفاعلات الكيميائية أسرع في الدفء.', en: 'Chemistry runs faster when warm.' } },
  ice: { ar: 'جليد مدفون محتمل', en: 'Possible buried ice', src: 'SWIM 2.0', fn: 'water', why: { ar: 'الجليد مخزن ماء قريب من السطح.', en: 'Ice stores water near the surface.' } },
  access: { ar: 'سهولة الوصول', en: 'Easy to reach', src: 'MOLA+HRSC', fn: 'route', why: { ar: 'لا فائدة من موقع لا يستطيع الرائد بلوغه بأمان.', en: 'A site is useless if explorers cannot reach it safely.' } },
  hirise: { ar: 'صور عالية الدقة متوفرة', en: 'High-res images exist', src: 'HiRISE', fn: 'place', why: { ar: 'صور HiRISE تسمح بالتخطيط الدقيق للمحطة.', en: 'HiRISE images allow precise planning of the stop.' } },
};
let LIFE = null;
export const LIFE_W0 = JSON.parse(JSON.stringify(LIFE_W));
export function lifeReindex(mode) { const L = lifeGrid(), n = L.n, s2 = new Float32Array(n), wt = LIFE_W[mode]; let tot = 0; for (const k of LIFE_F) tot += wt[k]; for (let j = 0; j < n; j++) { let v = 0; for (const k of LIFE_F) v += wt[k] / tot * L.F[k][j]; s2[j] = v; } const sorted = Array.from(s2).sort((a, b) => a - b); L.idx[mode] = { s: s2, q70: sorted[Math.floor(n * 0.7)], q90: sorted[Math.floor(n * 0.9)], best: s2.indexOf(Math.max(...s2)) }; }
export function lifeGrid() {
  if (LIFE) return LIFE;
  const G = X.G, w = W(), st = w.step, n = w.w2 * w.h2, z = G.z, TI = X.TI, SL = X.slope, A = X.assets;
  // summed-area table → 2 km box mean of elevation (topographic position)
  const W1 = G.w + 1, sat = new Float64Array(W1 * (G.h + 1));
  for (let r = 0; r < G.h; r++) { let row = 0; for (let c = 0; c < G.w; c++) { row += z[r * G.w + c]; sat[(r + 1) * W1 + c + 1] = sat[r * W1 + c + 1] + row; } }
  const box = (r, c, k) => { const r0 = Math.max(0, r - k), r1 = Math.min(G.h - 1, r + k), c0 = Math.max(0, c - k), c1 = Math.min(G.w - 1, c + k); return (sat[(r1 + 1) * W1 + c1 + 1] - sat[r0 * W1 + c1 + 1] - sat[(r1 + 1) * W1 + c0] + sat[r0 * W1 + c0]) / ((r1 - r0 + 1) * (c1 - c0 + 1)); };
  let zmin = Infinity, zmax = -Infinity; for (const v of z) { if (v < zmin) zmin = v; if (v > zmax) zmax = v; }
  const wmax = annualMax('per'), pmax = annualMax('pure'), tmax = annualMax('tmax'), sw = A.swim.SWIM2_c1_5;
  const F = {}; for (const k of LIFE_F) F[k] = new Float32Array(n); const lat = new Float32Array(n), lon = new Float32Array(n);
  for (let r = 0; r < w.h2; r++) for (let c = 0; c < w.w2; c++) {
    const j = r * w.w2 + c, rr = Math.min(G.h - 1, r * st + 4), cc = Math.min(G.w - 1, c * st + 4), i = rr * G.w + cc, la = G.latOf(rr), lo = G.lonOf(cc); lat[j] = la; lon[j] = lo;
    let sT = 0, nT = 0, sS = 0, nS = 0; for (let a = 0; a < st; a++) for (let b = 0; b < st; b++) { const r2 = r * st + a, c2 = c * st + b; if (r2 >= G.h || c2 >= G.w) continue; const q = r2 * G.w + c2; if (TI[q] === TI[q]) { sT += TI[q]; nT++; } sS += SL[q]; nS++; }
    const ti = nT ? sT / nT : NaN, sl = nS ? sS / nS : 0, tpi = z[i] - box(rr, cc, 10);
    F.channel[j] = clamp(-tpi / 80); F.sediment[j] = ti === ti ? Math.exp(-(((Math.log(ti) - Math.log(260)) / 0.45) ** 2)) : 0.5;
    F.basin[j] = (zmax - z[i]) / (zmax - zmin); F.shield[j] = clamp((pressureAt(z[i]) - 550) / 450);
    F.water[j] = Math.max(wmax[j], pmax[j]) / 100; F.warm[j] = clamp((tmax[j] + 120 - 230) / 60);
    const sr = Math.floor((la - sw.lat0) / sw.dlat), sc = Math.floor((lo - sw.lon0) / sw.dlon), v = sw.data[sr]?.[sc]; F.ice[j] = v === null || v === undefined || v === sw.nodata ? 0.5 : clamp((v + 1) / 2);
    F.access[j] = clamp((20 - sl) / 15); F.hirise[j] = (A.hirise || []).some((fp) => pip(lo, la, fp.ring)) ? 1 : 0;
  }
  LIFE = { F, lat, lon, n, idx: {} };
  for (const mode of ['ancient', 'present']) { const s = new Float32Array(n), wt = LIFE_W[mode]; for (let j = 0; j < n; j++) { let v = 0; for (const k of LIFE_F) v += wt[k] / 100 * F[k][j]; s[j] = v; } const sorted = Array.from(s).sort((a, b) => a - b); LIFE.idx[mode] = { s, q70: sorted[Math.floor(n * 0.7)], q90: sorted[Math.floor(n * 0.9)], best: s.indexOf(Math.max(...s)) }; }
  return LIFE;
}
const clamp = (x) => Math.max(0, Math.min(1, x));
export function lifeAt(lat, lon, mode) { const L = lifeGrid(), j = cellOf(lat, lon); if (j < 0) return null; const I = L.idx[mode]; const fac = {}; for (const k of LIFE_F) fac[k] = L.F[k][j]; const s = I.s[j]; let rank = 0; for (let q = 0; q < L.n; q++) if (I.s[q] > s) rank++; return { j, s, fac, cls: s >= I.q90 ? 2 : s >= I.q70 ? 1 : 0, top: (rank / L.n) * 100 }; }
export function lifeArea(ring, mode) { const L = lifeGrid(), I = L.idx[mode]; let best = -1, n = 0, sum = 0, hi = 0; const fac = {}; for (const k of LIFE_F) fac[k] = 0; for (let j = 0; j < L.n; j++) { if (!pip(L.lon[j], L.lat[j], ring)) continue; n++; sum += I.s[j]; if (I.s[j] >= I.q90) hi++; for (const k of LIFE_F) fac[k] += L.F[k][j]; if (best < 0 || I.s[j] > I.s[best]) best = j; } if (!n) return null; for (const k of LIFE_F) fac[k] /= n; return { n, mean: sum / n, hi: hi / n * 100, best, bestLL: [L.lat[best], L.lon[best]], s: I.s[best], fac }; }
// weight robustness: perturb all weights ×U(0.5, 1.5) — how often does the chosen cell stay in the top 10 %?
export function lifeRobust(j, mode, N = 200) { const L = lifeGrid(), base = LIFE_W[mode]; let keep = 0, s0 = 1; for (let k = 0; k < N; k++) { s0 = (s0 * 16807) % 2147483647; const w = {}; let tot = 0; for (const f of LIFE_F) { s0 = (s0 * 16807) % 2147483647; w[f] = base[f] * (0.5 + s0 / 2147483647); tot += w[f]; } const sc = (q) => { let v = 0; for (const f of LIFE_F) v += w[f] / tot * L.F[f][q]; return v; }; const me = sc(j); let above = 0; for (let q = 0; q < L.n; q += 3) if (sc(q) > me) above++; if (above / (L.n / 3) <= 0.1) keep++; } return keep / N * 100; }

// ---------- area statistics on the fine grid ----------
export function areaStats(ring, arr, opt = {}) {
  const G = X.G; let s = Infinity, n2 = -Infinity, w = Infinity, e = -Infinity; for (const [lo, la] of ring) { s = Math.min(s, la); n2 = Math.max(n2, la); w = Math.min(w, lo); e = Math.max(e, lo); }
  const r0 = Math.max(0, Math.floor(G.rowOf(n2))), r1 = Math.min(G.h - 1, Math.ceil(G.rowOf(s))), c0 = Math.max(0, Math.floor(G.colOf(w))), c1 = Math.min(G.w - 1, Math.ceil(G.colOf(e)));
  const vals = [], step = Math.max(1, Math.round(Math.sqrt(((r1 - r0) * (c1 - c0)) / 40000)));
  for (let r = r0; r <= r1; r += step) for (let c = c0; c <= c1; c += step) { if (!pip(G.lonOf(c), G.latOf(r), ring)) continue; const v = arr[r * G.w + c]; if (v === v) vals.push(opt.map ? opt.map(v) : v); }
  if (!vals.length) return null; vals.sort((a, b) => a - b); const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  const hist = opt.breaks ? opt.breaks.map((b, k) => vals.filter((v) => v >= b && (k === opt.breaks.length - 1 || v < opt.breaks[k + 1])).length / vals.length * 100) : null;
  return { n: vals.length, min: vals[0], max: vals.at(-1), mean, p50: vals[vals.length >> 1], hist };
}
export const valAt = (arr, lat, lon) => { const G = X.G, r = Math.round(G.rowOf(lat)), c = Math.round(G.colOf(lon)); if (r < 0 || c < 0 || r >= G.h || c >= G.w) return NaN; return arr[r * G.w + c]; };

// ---------- route: timeline, point of no return, hotspots, Monte Carlo, science stops ----------
export const RESERVE_H = 1, STOP_MIN = 15, DETOUR_MIN = 3, DOSE_SOL = 0.64;
export const ROVER_DETOUR_MIN = 15;
export const soilOf = (ti) => (ti < ROVER_A.sandTI ? 0 : ti < ROVER_A.looseTI ? 1 : ti < 600 ? 2 : 3);
export const SOIL_NAME = () => [t('رمل ناعم', 'soft sand'), t('تربة رخوة', 'loose soil'), t('تربة متماسكة', 'firm soil'), t('صخر أو قشرة', 'rock / crust')];
// per-segment attributes (shared by rover and crew): slope, tilt, soil, speed, time, energy, rocks above clearance, hazard, open sky
export function segments(r, rover, A) {
  const n = r.path.length, km = r.profile.map((p) => p[0]), seg = [];
  for (let i = 1; i < n; i++) { const d = km[i] - km[i - 1], dz = r.profile[i][1] - r.profile[i - 1][1], s2 = dz / (d || 1), th = Math.atan(Math.abs(s2)) * 180 / Math.PI, ti = r.ti[i], k = r.kHat[i];
    const v = rover ? roverSpeed(s2, ti, A) : 1000 * 6 * Math.exp(-3.5 * Math.abs(s2 + 0.05)) * S.route.suit, sl = rover ? slip(th, ti, A) * (s2 >= 0 ? 1 : 0.5) : 0, tH = d / v;
    seg.push({ i, d, km0: km[i - 1], s: s2, th: s2 >= 0 ? th : -th, tilt: Math.max(th, r.sDeg[i] || 0), ti, soil: soilOf(ti), k, rocks: rockDensity(k, rover ? dCrit(A) : 1.0) * 1e4, v, slip: sl, tH, E: rover ? PV.drive_W * tH : 0, p: Math.max(r.pP[i - 1], r.pP[i]), cause: [r.pS[i], r.pR[i], r.pSand ? r.pSand[i] : 0].indexOf(Math.max(r.pS[i], r.pR[i], r.pSand ? r.pSand[i] : 0)), sky: r.sky ? r.sky[i] : 1 }); }
  return seg;
}
export function derive(r) {
  if (S.route.vehicle === 'rover') return deriveRover(r);
  const v = VEHICLES[S.route.vehicle], n = r.path.length, km = r.profile.map((p) => p[0]);
  const tOut = [0]; for (let i = 1; i < n; i++) { const d = km[i] - km[i - 1], s = (r.profile[i][1] - r.profile[i - 1][1]) / (d || 1); tOut.push(tOut[i - 1] + d / (6 * Math.exp(-3.5 * Math.abs(s + 0.05)) * S.route.suit / 3.6)); }
  const stops = scienceStops(r); const elapsed = tOut.map((tt, i) => tt + STOP_MIN * 60 * stops.filter((q) => q.i < i).length);
  const B = (S.route.hours - RESERVE_H) * 3600; let pnr = null; for (let i = 0; i < n; i++) if (elapsed[i] + r.tBack[i] > B) { pnr = i; break; }
  const hot = []; let cur = null;
  for (let i = 0; i < n; i++) { const p = r.pP[i]; if (p > 0.3) { if (!cur) cur = { i0: i, i1: i, im: i, p }; cur.i1 = i; if (p > cur.p) { cur.p = p; cur.im = i; } } else if (cur) { hot.push(cur); cur = null; } }
  if (cur) hot.push(cur);
  const hotspots = hot.sort((a, b) => b.p - a.p).slice(0, 4).map((h) => { const [la, lo] = r.path[h.im], slope = r.pS[h.im] >= r.pR[h.im]; return { lat: la, lon: lo, km: km[h.im] / 1000, p: h.p, slope, txt: slope ? t('⚠ منحدر حاد', '⚠ steep spot') : t('⚠ صخور', '⚠ rocks'), tip: `${slope ? t('منحدرات صغيرة أشد من حد المركبة', 'small slopes steeper than the vehicle limit') : t('صخور كثيرة متوقعة', 'many rocks expected')} · ${Math.round(h.p * 100)}%` }; });
  const arrive = elapsed[n - 1], back = r.tBack[n - 1], mc = routeMC(r, tOut, back, stops.length, B);
  const lat = r.path[n - 1][0], hrs = S.route.hours;
  return { tOut, elapsed, pnr, hotspots, stops, B, km, arrive, back, mc, dose: DOSE_SOL * hrs / 24.66, margin: B - (arrive + back), lat, seg: segments(r, false) };
}
export function routeMC(r, tOut, back, nStops, B, N = 2000) {
  let s0 = 12345; const u = () => (s0 = (s0 * 16807) % 2147483647) / 2147483647, gauss = () => Math.sqrt(-2 * Math.log(u() + 1e-12)) * Math.cos(2 * Math.PI * u());
  const pois = (lam) => { let k = 0, p = Math.exp(-Math.min(lam, 60)), F = p, x = u(); while (x > F && k < 400) { k++; p *= lam / k; F += p; } return k; };
  const arr = [], rt = []; let okA = 0, okR = 0; const out = tOut.at(-1), stop = nStops * STOP_MIN * 60;
  for (let k = 0; k < N; k++) { const sf = Math.max(0.6, 1 + 0.12 * gauss()), det = pois(r.risk) * (2 + 3 * u()) * 60, a = out / sf + det + stop, b = back / sf; arr.push(a); rt.push(a + b); if (a <= B) okA++; if (a + b <= B) okR++; }
  arr.sort((a, b) => a - b); const q = (p) => arr[Math.floor(p * (N - 1))];
  return { pArrive: okA / N * 100, pRound: okR / N * 100, p10: q(0.1), p50: q(0.5), p90: q(0.9) };
}
const SCI_W = { channel: 20, sediment: 20, basin: 10, ice: 5, water: 5 }; // science value only (access / imagery excluded)
export function scienceStops(r) {
  const L = lifeGrid(), cand = [], km = r.profile.map((p) => p[0]), tot = km.at(-1), sc = (j) => { let v = 0; for (const k in SCI_W) v += SCI_W[k] * L.F[k][j]; return v / 60; };
  r.path.forEach(([la, lo], i) => { if (km[i] < 800 || tot - km[i] < 500) return; const j = cellOf(la, lo); if (j >= 0) cand.push({ i, la, lo, s: sc(j), j }); });
  cand.sort((a, b) => b.s - a.s); const pick = [];
  for (const c of cand) { if (pick.length >= 3) break; if (pick.every((p) => Math.abs(km[p.i] - km[c.i]) > 1500)) pick.push(c); }
  pick.sort((a, b) => a.i - b.i);
  return pick.map((p, k) => { let bk = 'sediment', bv = -1; for (const f in SCI_W) { const v = SCI_W[f] * L.F[f][p.j]; if (v > bv) { bv = v; bk = f; } } return { n: k + 1, i: p.i, lat: p.la, lon: p.lo, s: p.s, key: bk, txt: `${k + 1} · ${LIFE_NAME[bk][S.lang]}`, tip: `🔬 ${t('محطة علمية', 'science stop')} ${k + 1}: ${LIFE_NAME[bk][S.lang]} (${t('15 دقيقة لأخذ عينة', '15 min to sample')})` }; });
}
function deriveRover(r) {
  const A = { ...ROVER_A, ...(S.route.A || {}) }, seg = segments(r, true, A), km = r.profile.map((p) => p[0]), n = r.path.length, stops = scienceStops(r);
  const driveH = seg.reduce((a, q) => a + q.tH, 0), detH = r.risk * ROVER_DETOUR_MIN / 60, solsDrive = (driveH + detH) / A.driveHours, sols = Math.ceil(solsDrive + stops.length * A.stopSols);
  const elapsed = [0]; seg.forEach((q) => elapsed.push(elapsed.at(-1) + q.tH * 3600));
  const hot = []; let cur = null;
  for (let i = 0; i < n; i++) { const p = r.pP[i]; if (p > 0.3) { if (!cur) cur = { im: i, p }; if (p > cur.p) { cur.p = p; cur.im = i; } } else if (cur) { hot.push(cur); cur = null; } }
  if (cur) hot.push(cur);
  const CN = () => [[t('⚠ منحدر', '⚠ steep'), t('منحدرات صغيرة أشد من حد إمالة العربة 30°', 'small slopes steeper than the 30° tilt limit')], [t('⚠ صخور', '⚠ rocks'), t(`صخور أعلى من 40 سم (قطر ≥ ${dCrit(A).toFixed(1)} م)`, `rocks taller than 40 cm (≥ ${dCrit(A).toFixed(1)} m across)`)], [t('⚠ رمل ناعم', '⚠ soft sand'), t('خطر انغراس العجلات كما حدث لـ Spirit عام 2009', 'wheel-embedding risk, as happened to Spirit in 2009')]];
  const hotspots = hot.sort((a, b) => b.p - a.p).slice(0, 4).map((h) => { const [la, lo] = r.path[h.im], c = [r.pS[h.im], r.pR[h.im], r.pSand[h.im]], ci = c.indexOf(Math.max(...c)); return { lat: la, lon: lo, km: km[h.im] / 1000, p: h.p, cause: ci, txt: CN()[ci][0], tip: `${CN()[ci][1]} · ${Math.round(h.p * 100)}%` }; });
  // Monte Carlo on sols: AutoNav duty ±15 %, slip ×0.7–1.3, detours Poisson(Λ) × 5–25 min
  let s0 = 777; const u = () => (s0 = (s0 * 16807) % 2147483647) / 2147483647, pois = (lam) => { let k = 0, p = Math.exp(-Math.min(lam, 80)), F = p; const x = u(); while (x > F && k < 500) { k++; p *= lam / k; F += p; } return k; };
  const sim = []; for (let k = 0; k < 1500; k++) { const du = 0.85 + 0.3 * u(), sx = 0.7 + 0.6 * u(); let h = 0; for (const q of seg) { const v = PV.vTop_mh * A.duty * du * Math.max(0.02, 1 - Math.min(1, q.slip * sx)); h += q.d / v; } h += pois(r.risk) * (5 + 20 * u()) / 60; sim.push(h / A.driveHours + stops.length * A.stopSols); }
  sim.sort((a, b) => a - b); const qq = (p) => sim[Math.floor(p * (sim.length - 1))];
  const flatMax = PV.vTop_mh * A.duty * (1 - A.slipFirm[0]) * A.driveHours, perSol = km.at(-1) / Math.max(1e-6, solsDrive);
  return { rover: true, A, seg, km, stops, hotspots, elapsed, driveH, detH, solsDrive, sols, mc: { p10: qq(0.1), p50: qq(0.5), p90: qq(0.9) }, energyWh: PV.drive_W * (driveH + detH), solWh: solEnergyWh(), driveSolWh: PV.drive_W * A.driveHours, flatMax, perSol, pnr: null, arrive: driveH * 3600, back: NaN, B: Infinity, margin: 0, dose: 0 };
}
// UTC ms of a given local true solar time on the EVA day
export function evaStartMs(dayMs, lat, lon, hour) { let best = dayMs, bd = 99; for (let tt = dayMs; tt < dayMs + 26 * 3600e3; tt += 300e3) { const h = sunAt(tt, lat, lon).ltst, d = Math.abs(h - hour); if (d < bd) { bd = d; best = tt; } } return best; }
export const dist = haversine;
