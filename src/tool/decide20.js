// HELLAS RECON v18 — the mission decision: where to put the first base and what the rover explores from it.
// Four objectives per candidate site, each 0…1: science (best ancient-life score reachable 1.5–8 km away), safety (1 − mean rover
// obstacle chance within 2 km), sustainability (buried ice + worst-season solar energy + terrain shelter), communication (usable minutes).
// 1000 random weightings → how often each site wins; the recommendation is the site that wins most, not one hand-picked weighting.
import { X } from './util20.js';
import { W, lifeGrid, valAt, dist, cellOf } from './science20.js';

export const OBJ = ['sci', 'safe', 'sust', 'comm'];
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
export function decide(filter) {
  const G = X.G, w = W(), L = lifeGrid(), I = L.idx.ancient, hz = X.hz, R = X.res?.[3], cm = X.commMap;
  if (!hz || !R || !cm) return null;
  const cand = [];
  for (let r = 1; r < w.h2 - 1; r++) for (let c = 1; c < w.w2 - 1; c++) {
    const j = r * w.w2 + c, la = L.lat[j], lo = L.lon[j], sl = valAt(X.slope, la, lo), p = valAt(hz.p, la, lo);
    if (!(sl < 5) || !(p < 0.2)) continue; if (filter && !filter(la, lo)) continue;
    // science: best ancient-life cell 1.5–8 km away (what a rover can reach in a few weeks)
    let sci = 0, tj = -1; for (let a = -5; a <= 5; a++) for (let b = -5; b <= 5; b++) { const q = (r + a) * w.w2 + (c + b); if (r + a < 0 || c + b < 0 || r + a >= w.h2 || c + b >= w.w2) continue; const d = dist(la, lo, L.lat[q], L.lon[q]); if (d < 1500 || d > 8000) continue; if (I.s[q] > sci) { sci = I.s[q]; tj = q; } }
    if (tj < 0) continue;
    // safety: mean rover obstacle chance within ~2 km
    let sp = 0, n = 0; const rr = Math.round(G.rowOf(la)), cc = Math.round(G.colOf(lo)); for (let a = -10; a <= 10; a += 2) for (let b = -10; b <= 10; b += 2) { const q = (rr + a) * G.w + cc + b; if (rr + a < 0 || cc + b < 0 || rr + a >= G.h || cc + b >= G.w) continue; const v = hz.p[q]; if (v === v) { sp += v; n++; } }
    const ri = Math.min(R.h2 - 1, Math.floor(rr / R.step)) * R.w2 + Math.min(R.w2 - 1, Math.floor(cc / R.step)), ci = Math.min(cm.h2 - 1, Math.floor(rr / cm.step)) * cm.w2 + Math.min(cm.w2 - 1, Math.floor(cc / cm.step));
    cand.push({ j, lat: la, lon: lo, tj, tLat: L.lat[tj], tLon: L.lon[tj], raw: { sci, safe: 1 - (n ? sp / n : 1), ice: L.F.ice[j], sun: R.insol[ri], shel: 1 - R.shelter[ri], comm: cm.use[ci] } });
  }
  if (cand.length < (filter ? 1 : 5)) return null;
  const nrm = (k) => { let a = Infinity, b = -Infinity; for (const c of cand) { a = Math.min(a, c.raw[k]); b = Math.max(b, c.raw[k]); } return (v) => (b > a ? (v - a) / (b - a) : 0.5); };
  const ns = nrm('sci'), nf = nrm('safe'), ni = nrm('ice'), nu = nrm('sun'), nh = nrm('shel'), nc = nrm('comm');
  for (const c of cand) c.o = { sci: ns(c.raw.sci), safe: nf(c.raw.safe), sust: 0.4 * ni(c.raw.ice) + 0.4 * nu(c.raw.sun) + 0.2 * nh(c.raw.shel), comm: nc(c.raw.comm) };
  // Pareto front: sites no other site beats on all four objectives
  let pareto = 0; for (const a of cand) { a.dom = cand.some((b) => b !== a && OBJ.every((k) => b.o[k] >= a.o[k]) && OBJ.some((k) => b.o[k] > a.o[k])); if (!a.dom) pareto++; }
  // 1000 random weightings (uniform over all ways to split 100 %)
  const rnd = rng(7), N = 1000; for (const c of cand) { c.win = 0; c.top3 = 0; }
  const score = (c, wt) => OBJ.reduce((s, k, i) => s + wt[i] * c.o[k], 0);
  for (let t = 0; t < N; t++) { const e = OBJ.map(() => -Math.log(1 - rnd())), s = e.reduce((a, b) => a + b, 0), wt = e.map((x) => x / s); const top = cand.filter((c) => !c.dom).map((c) => [score(c, wt), c]).sort((a, b) => b[0] - a[0]); top[0][1].win++; const picked = []; for (const [, c] of top) { if (picked.every((q) => dist(q.lat, q.lon, c.lat, c.lon) > 8000)) picked.push(c); if (picked.length === 3) break; } picked.forEach((c) => c.top3++); }
  // neighbouring cells are one place: wins of candidates within 8 km of a stronger one are added to it
  const eq = [0.25, 0.25, 0.25, 0.25], ranked = cand.filter((c) => !c.dom).sort((a, b) => b.win - a.win || b.top3 - a.top3 || score(b, eq) - score(a, eq)), sites = [];
  for (const c of ranked) { const s = sites.find((q) => dist(q.lat, q.lon, c.lat, c.lon) <= 8000); if (s) { s.win += c.win; s.n++; } else sites.push({ ...c, n: 1 }); }
  sites.sort((a, b) => b.win - a.win); sites.length = Math.min(3, sites.length);
  // what would change the decision: give one objective 55 % of the weight
  const flips = OBJ.map((k, i) => { const wt = OBJ.map((_, q) => (q === i ? 0.55 : 0.15)); const b = cand.filter((c) => !c.dom).sort((x, y) => score(y, wt) - score(x, wt))[0]; return { k, site: b, same: dist(b.lat, b.lon, sites[0].lat, sites[0].lon) <= 8000 }; });
  return { n: cand.length, pareto, N, sites, flips, at: (lat, lon) => { const j = cellOf(lat, lon); return cand.find((c) => c.j === j) || null; } };
}
