// HELLAS RECON v19 — background workers (two copies: one for interactive jobs, one for long maps).
import { makeGrid, localStd } from '../core/grid.js';
import { analyse, planRoute, timeField } from "../core/astar.js";
import { VEHICLES, vehiclePlan, hurstFromDEM, hazardFields, HAZ } from '../core/hazard.js';
import { horizon, horizonAt, relayWindows } from '../core/sky.js';
import { ORBITERS, orbitModel } from '../core/orbits.js';
import { diurnal, waterWindows, mcWindows, annualCalendar, eLiq } from '../core/thermal.js';
import { sunAt, toXYZ, D2R, marsTime } from '../core/mars.js';
import { makeRng, quantile } from '../core/rng.js';
import { roverSpeedKmh, ROVER_A } from '../core/rover.js';
import { tauClim } from '../core/thermal.js';
import { runNav, CONFIGS } from '../core/navsim.js';
import { makeCtx, planLegs, ROVER19, lineCells as lineCellsG, steps as rSteps } from '../core/route19.js';

let g = null, ti = null, Hfit = null, relief = null; const HZ = {}, BACK = {}; let LAST = { cells: [], vehicle: 'walk' };
const veh = (v, vo) => ({ ...VEHICLES[v], ...(vo || {}) });
const Phi = (x) => 0.5 * (1 + Math.tanh(0.7978845608 * (x + 0.044715 * x * x * x)));
// rover: add soft-sand embedding risk (Spirit, 2009): P(TI < sandTI) with the TI error σ
const hz = (v, vo) => { const key = v + JSON.stringify(vo || {}); if (HZ[key]) return HZ[key]; const V = veh(v, vo), f = hazardFields(g, ti, V, Hfit);
  if (v === 'rover') { const n = f.p.length, pSand = new Float32Array(n), sTI = (vo && vo.sandTI) || ROVER_A.sandTI; for (let i = 0; i < n; i++) { const t2 = ti[i] === ti[i] ? ti[i] : NaN; pSand[i] = t2 === t2 ? Phi((Math.log(sTI) - Math.log(t2)) / 0.15) : 0.05; const p = 1 - (1 - f.p[i]) * (1 - pSand[i]); f.p[i] = p; f.risk[i] = -Math.log(Math.max(1e-6, 1 - p)); } f.pSand = pSand; }
  return (HZ[key] = f); };
const tiFill = () => { if (X_TI) return X_TI; const a = Float32Array.from(ti), v = Array.from(ti).filter((x) => x === x).sort((p, q) => p - q), med = v[v.length >> 1]; for (let i = 0; i < a.length; i++) if (!(a[i] === a[i])) a[i] = med; return (X_TI = a); };
let X_TI = null;
const planOpt = (v, vo, A) => { const V = veh(v, vo), o = vehiclePlan(V); if (v === 'rover') { const T = tiFill(), AA = { ...ROVER_A, ...(A || {}) }; o.speedFn = (s2, j) => roverSpeedKmh(s2, T[j], AA); o.vmaxKmh = 0.152; } return o; };
const post = (id, result, transfer = []) => self.postMessage({ id, result }, transfer);
const SWEEP = [0, 300, 1200, 4800, 20000];

// cells crossed by the straight segment a→b (supercover), in order
function lineCells(a, b) { const W = g.w, r0 = (a / W) | 0, c0 = a % W, r1 = (b / W) | 0, c1 = b % W, n = Math.max(Math.abs(r1 - r0), Math.abs(c1 - c0)) * 2 + 1, out = []; for (let k = 0; k <= n; k++) { const r = Math.round(r0 + (r1 - r0) * k / n), c = Math.round(c0 + (c1 - c0) * k / n), i = r * W + c; if (out[out.length - 1] !== i) { const L = out[out.length - 1]; if (L !== undefined) { const lr = (L / W) | 0, lc = L % W; if (lr !== r && lc !== c) out.push(lr * W + c); } out.push(i); } } return out; }
function smooth(cells, f, plan) {
  if (!cells || cells.length < 4) return null; const maxS = plan.maxSlopeDeg || 30, out = [cells[0]], anchors = [cells[0]]; let i = 0;
  while (i < cells.length - 1) {
    let best = i + 1, worst = f.p[cells[i + 1]] || 0;
    for (let j = i + 2; j < cells.length && j - i <= 40; j++) { worst = Math.max(worst, f.p[cells[j]] || 0); const L = lineCells(cells[i], cells[j]); let ok = true; for (const c of L) { const sd = f.sDeg ? f.sDeg[c] : 0; if (!(f.p[c] <= worst + 0.02) || sd > maxS || !(g.z[c] > -9000)) { ok = false; break; } } if (ok) best = j; }
    const L = lineCells(cells[i], cells[best]); for (let k = 1; k < L.length; k++) out.push(L[k]); anchors.push(cells[best]); i = best;
  }
  return { cells: out, anchors };
}
// display line: anchors as lat/lon, rounded twice (Chaikin), each vertex tied to its nearest path index for colouring and clicks
function dispLine(anchors, path) {
  if (!anchors) return null; let pts = anchors.map((c) => [g.latOf((c / g.w) | 0), g.lonOf(c % g.w)]);
  for (let it = 0; it < 2; it++) { if (pts.length < 3) break; const o = [pts[0]]; for (let k = 0; k < pts.length - 1; k++) { const [a, b] = [pts[k], pts[k + 1]]; o.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]], [0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]); } o.push(pts.at(-1)); pts = o; }
  const dense = []; for (let k = 0; k < pts.length - 1; k++) { const [a, b] = [pts[k], pts[k + 1]], n = Math.max(1, Math.ceil(Math.hypot(a[0] - b[0], (a[1] - b[1]) * 0.79) / 0.0009)); for (let q = 0; q < n; q++) dense.push([a[0] + (b[0] - a[0]) * q / n, a[1] + (b[1] - a[1]) * q / n]); } dense.push(pts.at(-1));
  let j = 0; const idx = dense.map(([la, lo]) => { let bd = 1e9, bj = j; for (let q = Math.max(0, j - 3); q < Math.min(path.length, j + 40); q++) { const d = (path[q][0] - la) ** 2 + ((path[q][1] - lo) * 0.79) ** 2; if (d < bd) { bd = d; bj = q; } } j = bj; return bj; });
  return { pts: dense, idx };
}
self.onmessage = (e) => {
  const { id, type, data } = e.data;
  try {
    if (type === 'init') { g = makeGrid(new Float32Array(data.z), data.meta); ti = new Float32Array(data.ti); relief = localStd(g, 7); Hfit = hurstFromDEM(g); return post(id, { H: Hfit.H, fit: Hfit.fit }); }
    if (type === 'hazard') { const f = hz(data.vehicle, data.vo); const out = {}; for (const k of ['p', 'pSlope', 'pRock', 'kHat', 'sDeg', 'sigma']) out[k] = f[k].slice(); out.pSand = f.pSand ? f.pSand.slice() : new Float32Array(f.p.length); out.imputed = f.imputed.slice(); return post(id, out, [...['p', 'pSlope', 'pRock', 'kHat', 'sDeg', 'sigma', 'pSand'].map((k) => out[k].buffer), out.imputed.buffer]); }
    if (type === 'pathW') { // analyse a hand-drawn path (vertices in order) with the same step model, plus the planner's options between its ends
      const f = hz('rover', data.vo), T = tiFill(), R = { ...ROVER19, ...(data.R || {}) }, A = { ...ROVER_A, ...(data.A || {}) }, out = [];
      const dec = (q) => ({ ...q, p: f.p[q.i], pS: f.pSlope[q.i], pR: f.pRock[q.i], pD: f.pSand ? f.pSand[q.i] : 0, k: f.kHat[q.i], sd: f.sDeg[q.i] });
      const ctx0 = makeCtx(g, T, f.risk, data.W, R, A), ci = (p) => Math.max(0, Math.min(g.h - 1, Math.round(g.rowOf(p[0])))) * g.w + Math.max(0, Math.min(g.w - 1, Math.round(g.colOf(p[1]))));
      let cells = []; for (let k = 0; k + 1 < data.verts.length; k++) { const L = lineCellsG(g, ci(data.verts[k]), ci(data.verts[k + 1])); cells = cells.length ? cells.concat(L.slice(1)) : L; }
      if (cells.length < 2) return post(id, { ok: false, reason: 'short' });
      const st = rSteps(ctx0, cells), path = cells.map((i) => [g.latOf((i / g.w) | 0), g.lonOf(i % g.w)]);
      out.push({ key: 'user', manual: true, W: ctx0.W, N0: ctx0.N0, R, path, disp: { pts: data.verts, idx: [] }, rows: st.rows.map(dec), D: st.D, T: st.T, E: st.E, Et: st.Et, Eh: st.Eh, L: st.L, C: st.C, up: st.up, down: st.down, maxTh: st.maxTh, z0: st.z0, expanded: 0, blockedM: st.rows.filter((q) => q.blocked).reduce((a, q) => a + q.d, 0) });
      const ends = [{ lat: data.verts[0][0], lon: data.verts[0][1] }, { lat: data.verts.at(-1)[0], lon: data.verts.at(-1)[1] }];
      for (const [key, W] of [['time', { wT: 0.96, wE: 0.02, wH: 0.02 }], ['energy', { wT: 0.02, wE: 0.96, wH: 0.02 }], ['safe', { wT: 0.02, wE: 0.02, wH: 0.96 }]]) { const ctx = makeCtx(g, T, f.risk, W, R, A), r = planLegs(ctx, ends); if (!r.ok) continue;
        out.push({ key, W: ctx.W, N0: ctx.N0, R, path: r.path, disp: dispLine(r.anchors, r.path), rows: r.rows.map(dec), D: r.D, T: r.T, E: r.E, Et: r.Et, Eh: r.Eh, L: r.L, C: r.C, up: r.up, down: r.down, maxTh: r.maxTh, z0: r.z0, expanded: r.expanded }); }
      return post(id, { ok: true, routes: out });
    }
    if (type === 'planW') { // weighted rover routes: the user's weights + the three single-objective extremes
      const f = hz('rover', data.vo), T = tiFill(), R = { ...ROVER19, ...(data.R || {}) }, A = { ...ROVER_A, ...(data.A || {}) };
      const sets = [['user', data.W], ['time', { wT: 0.96, wE: 0.02, wH: 0.02 }], ['energy', { wT: 0.02, wE: 0.96, wH: 0.02 }], ['safe', { wT: 0.02, wE: 0.02, wH: 0.96 }]];
      const out = [];
      for (const [key, W] of sets) { const ctx = makeCtx(g, T, f.risk, W, R, A), r = planLegs(ctx, data.pts); if (!r.ok) { if (key === 'user') return post(id, { ok: false, reason: r.reason, leg: r.leg }); continue; }
        const rows = r.rows.map((q) => ({ ...q, p: f.p[q.i], pS: f.pSlope[q.i], pR: f.pRock[q.i], pD: f.pSand ? f.pSand[q.i] : 0, k: f.kHat[q.i], sd: f.sDeg[q.i] }));
        out.push({ key, W: ctx.W, N0: ctx.N0, R, path: r.path, disp: dispLine(r.anchors, r.path), rows, D: r.D, T: r.T, E: r.E, Et: r.Et, Eh: r.Eh, L: r.L, C: r.C, up: r.up, down: r.down, maxTh: r.maxTh, z0: r.z0, expanded: r.expanded }); }
      return post(id, { ok: true, routes: out });
    }
    if (type === 'plan') {
      const f = hz(data.vehicle, data.vo), a = data.pts[0], plan = planOpt(data.vehicle, data.vo, data.A), T = tiFill();
      const key = `${data.vehicle}|${JSON.stringify(data.vo || {})}|${JSON.stringify(data.A || {})}|${a.lat.toFixed(5)}|${a.lon.toFixed(5)}`, back = (BACK[key] ||= timeField(g, a, plan, true, [])).T;
      const raw = [];
      for (const wR of SWEEP) { const r = planRoute(g, data.pts, { ...plan, risk: f.risk, wRisk: wR }, [], relief); if (r.ok) raw.push({ ...r, wRisk: wR }); else if (!raw.length && wR === SWEEP.at(-1)) return post(id, { routes: [], reason: r.reason }); }
      const kept = [];
      for (const r of raw) { const set = new Set(r.cells); if (kept.every((k) => { let sh = 0; for (const c of k.cells) if (set.has(c)) sh++; return sh / Math.max(k.cells.length, r.cells.length) < 0.8; })) kept.push(r); }
      let pick = kept; if (kept.length > 3) pick = [kept[0], kept[Math.floor(kept.length / 2)], kept.at(-1)];
      // any-angle smoothing: replace stair-steps by straight runs when every crossed cell is as safe as the cells it replaces
      pick = pick.map((r) => { const sm = smooth(r.cells, f, plan); return sm ? { ...r, ...analyse(g, sm.cells, { ...plan, risk: f.risk, wRisk: r.wRisk }), cells: sm.cells, anchors: sm.anchors } : r; });
      if (data.keep !== false) LAST = { cells: pick.map((r) => r.cells), vehicle: data.vehicle, vo: data.vo };
      const routes = pick.map((r) => {
        const pP = [], pS = [], pR = [], pSd = [], tB = [], tiA = [], kA = [], sA = [], sky = [];
        r.cells.forEach((i, k) => { pP.push(f.p[i]); pS.push(f.pSlope[i]); pR.push(f.pRock[i]); pSd.push(f.pSand ? f.pSand[i] : 0); tB.push(back[i]); tiA.push(T[i]); kA.push(f.kHat[i]); sA.push(f.sDeg[i]); });
        // open sky along the path (sampled every 3 cells): share of the sky above 10° not hidden by terrain
        const n = r.cells.length, step = 3; let last = null;
        for (let k = 0; k < n; k++) { if (k % step === 0 || k === n - 1) { const [la, lo] = [g.latOf((r.cells[k] / g.w) | 0), g.lonOf(r.cells[k] % g.w)], hor = horizon(g, la, lo, 36, 12000); let o = 0; for (const h of hor) o += (90 - Math.max(10, h)) / 80; last = o / hor.length; } sky.push(last); }
        const { cells, anchors, ...rest } = r; void cells; return { ...rest, pP, pS, pR, pSand: pSd, tBack: tB, ti: tiA, kHat: kA, sDeg: sA, sky, disp: dispLine(anchors, rest.path) };
      });
      return post(id, { routes });
    }
    if (type === 'resources') { // survival resources per coarse cell: radiation shelter (terrain blocks sky), solar energy (dust, slope, horizon)
      const st = data.step || 16, w2 = Math.ceil(g.w / st), h2 = Math.ceil(g.h / st), shelter = new Float32Array(w2 * h2), insol = new Float32Array(w2 * h2), svf = new Float32Array(w2 * h2);
      const mt = marsTime(data.ms), Ls = mt.Ls, rAU = 1.5237 * (1 - 0.0934 ** 2) / (1 + 0.0934 * Math.cos((Ls - 251) * D2R)), S0 = 1361 / (rAU * rAU), tau = tauClim(Ls);
      const NS = 48, sun = []; for (let k = 0; k < NS; k++) { const tt = data.ms + k * 88775244 / NS, s2 = sunAt(tt, -38.3, 89.0); sun.push([s2.elev, s2.az]); }
      for (let r = 0; r < h2; r++) for (let c = 0; c < w2; c++) {
        const rr = Math.min(g.h - 2, r * st + (st >> 1)), cc = Math.min(g.w - 2, c * st + (st >> 1)), la = g.latOf(rr), lo = g.lonOf(cc), hor = horizon(g, la, lo, 36, 15000), j = r * w2 + c;
        let s2 = 0, sv = 0; for (const h of hor) { const sh = Math.sin(Math.max(0, h) * D2R); s2 += sh * sh; sv += Math.cos(Math.max(0, h) * D2R) ** 2; } shelter[j] = 1 - s2 / hor.length; svf[j] = sv / hor.length;
        const i0 = rr * g.w + cc, gx = (g.z[i0 + 1] - g.z[i0 - 1]) / (2 * g.dxRow[rr]), gy = (g.z[i0 - g.w] - g.z[i0 + g.w]) / (2 * g.dy), nl = Math.hypot(gx, gy, 1), nx = -gx / nl, ny = -gy / nl, nz = 1 / nl;
        let E = 0; for (const [el, az] of sun) { if (el <= 0) continue; const mu = Math.sin(el * D2R), tr = Math.exp(-tau / Math.max(0.05, mu)), dif = S0 * mu * (1 - tr) * 0.5 * svf[j]; let dir = 0; if (el > horizonAt(hor, az)) { const sx = Math.cos(el * D2R) * Math.sin(az * D2R), sy = Math.cos(el * D2R) * Math.cos(az * D2R); dir = S0 * tr * Math.max(0, nx * sx + ny * sy + nz * mu); } E += (dir + dif) * 24.66 / NS; }
        insol[j] = E / 1000;
      }
      return post(id, { w2, h2, step: st, shelter, insol, svf, Ls, tau, S0 }, [shelter.buffer, insol.buffer, svf.buffer]);
    }
    if (type === 'routeSens') { // one-at-a-time sensitivity of hazard exposure Λ along the SAME path (no re-planning)
      const cells0 = LAST.cells[data.idx]; if (!cells0) return post(id, null);
      // crop the grid to the route's box (+ margin) so the 8 hazard re-computations take a fraction of a second
      let r0 = 1e9, r1 = -1, c0 = 1e9, c1 = -1; for (const i of cells0) { const r = (i / g.w) | 0, c = i - r * g.w; r0 = Math.min(r0, r); r1 = Math.max(r1, r); c0 = Math.min(c0, c); c1 = Math.max(c1, c); }
      const mg = 14; r0 = Math.max(0, r0 - mg); r1 = Math.min(g.h - 1, r1 + mg); c0 = Math.max(0, c0 - mg); c1 = Math.min(g.w - 1, c1 + mg);
      const w2 = c1 - c0 + 1, h2 = r1 - r0 + 1, z2 = new Float32Array(w2 * h2), t2 = new Float32Array(w2 * h2);
      for (let r = 0; r < h2; r++) { z2.set(g.z.subarray((r + r0) * g.w + c0, (r + r0) * g.w + c1 + 1), r * w2); t2.set(ti.subarray((r + r0) * g.w + c0, (r + r0) * g.w + c1 + 1), r * w2); }
      const g2 = makeGrid(z2, { w: w2, h: h2, lon0: g.lon0 + c0 * g.dlon, lat0: g.lat0 + r0 * g.dlat, dlon: g.dlon, dlat: g.dlat }), cells = cells0.map((i) => { const r = (i / g.w) | 0, c = i - r * g.w; return (r - r0) * w2 + (c - c0); });
      const v0 = veh(LAST.vehicle, LAST.vo), lam = (veh, H, sig) => { const keep = HAZ.sigLnTI; if (sig) HAZ.sigLnTI = sig; const F = hazardFields(g2, t2, veh, { ...Hfit, H }); HAZ.sigLnTI = keep; return analyse(g2, cells, { ...vehiclePlan(veh), risk: F.risk }).risk; };
      const base = lam(v0, Hfit.H);
      const rows = [
        ['side', lam({ ...v0, sideSlopeDeg: v0.sideSlopeDeg + 5 }, Hfit.H), lam({ ...v0, sideSlopeDeg: v0.sideSlopeDeg - 5 }, Hfit.H), `${v0.sideSlopeDeg - 5}–${v0.sideSlopeDeg + 5}°`],
        ['kMax', lam({ ...v0, kMax: v0.kMax * 1.5 }, Hfit.H), lam({ ...v0, kMax: v0.kMax * 0.75 }, Hfit.H), `${Math.round(v0.kMax * 75)}–${Math.round(v0.kMax * 150)}%`],
        ['H', lam(v0, Hfit.H + 0.05), lam(v0, Hfit.H - 0.05), `${(Hfit.H - 0.05).toFixed(2)}–${(Hfit.H + 0.05).toFixed(2)}`],
        ['tiSig', lam(v0, Hfit.H, 0.10), lam(v0, Hfit.H, 0.25), '0.10–0.25'],
      ];
      return post(id, { base, rows });
    }
    if (type === 'thermal') {
      const s = data.site, dc = diurnal(s, data.ms), ww = waterWindows(dc), mc = mcWindows(s, data.ms, makeRng(11), 40), cal = data.cal ? annualCalendar(s, data.ms) : null;
      return post(id, { dc: { Ts: Array.from(dc.Ts), P: dc.P, tau: dc.tau, Ls: dc.Ls, Tf: dc.Tf }, ww: { ...ww, salts: ww.salts.map((x) => ({ id: x.id, name: x.name, Teut: x.Teut, aw: x.aw, hours: x.hours, mask: Array.from(x.mask) })), pureMask: Array.from(ww.pureMask), rhIce: Array.from(ww.rhIce), rhLiq: Array.from(ww.rhLiq) }, mc, cal });
    }
    if (type === 'relay') {
      const hor = horizon(g, data.lat, data.lon, 120, 20000), models = ORBITERS.filter((o) => data.orb[o.id]).map((o) => orbitModel(o, data.t0, 7));
      const passes = relayWindows(models, data.lat, data.lon, hor, data.t0, data.span, data.mask);
      const sun = []; for (let tt = data.t0; tt <= data.t0 + data.span; tt += 600000) { const s = sunAt(tt, data.lat, data.lon); sun.push([tt, s.elev, s.az, s.ltst]); }
      return post(id, { hor: Array.from(hor), passes, sun });
    }
    if (type === 'commMap') {
      const st = data.step || 16, w2 = Math.ceil(g.w / st), h2 = Math.ceil(g.h / st), dt = 30000, K2 = Math.floor(data.span / dt) + 1;
      const models = ORBITERS.filter((o) => data.orb[o.id]).map((o) => orbitModel(o, data.t0, 7));
      const pos = models.map((m) => { const a = new Float64Array(K2 * 3); for (let k = 0; k < K2; k++) a.set(m.pos(data.t0 + k * dt), k * 3); return a; });
      const use = new Float32Array(w2 * h2), geo = new Float32Array(w2 * h2), mask = data.mask;
      for (let r = 0; r < h2; r++) {
        for (let c = 0; c < w2; c++) {
          const lat = g.latOf(Math.min(g.h - 1, r * st + (st >> 1))), lon = g.lonOf(Math.min(g.w - 1, c * st + (st >> 1))), hor = horizon(g, lat, lon, 36, 15000);
          const s = toXYZ(lat, lon, 0), sl = Math.sin(lat * D2R), cl = Math.cos(lat * D2R), so = Math.sin(lon * D2R), co = Math.cos(lon * D2R); let u = 0, q = 0;
          for (let k = 0; k < K2; k++) {
            let up = false, clear = false;
            for (const a of pos) { const dx = a[k * 3] - s[0], dy = a[k * 3 + 1] - s[1], dz = a[k * 3 + 2] - s[2]; const ee = -so * dx + co * dy, nn = -sl * co * dx - sl * so * dy + cl * dz, uu = cl * co * dx + cl * so * dy + sl * dz; const el = Math.atan2(uu, Math.hypot(ee, nn)) / D2R; if (el < mask) continue; up = true; const az = (Math.atan2(ee, nn) / D2R + 360) % 360; if (el >= Math.max(mask, horizonAt(hor, az))) { clear = true; break; } }
            if (up) q += dt; if (clear) u += dt;
          }
          use[r * w2 + c] = u / 60000; geo[r * w2 + c] = q / 60000;
        }
        if (r % 8 === 0) self.postMessage({ id, progress: r / h2 });
      }
      return post(id, { w2, h2, step: st, use, geo }, [use.buffer, geo.buffer]);
    }
    if (type === 'simTrack') { // explorer position over time: is any orbiter in clear view? sun elevation?
      const models = ORBITERS.map((o) => orbitModel(o, data.t0, 7)), out = [];
      for (const [lat, lon, tms] of data.samples) {
        const hor = horizon(g, lat, lon, 24, 10000), s = sunAt(tms, lat, lon); let clear = false, up = false;
        for (const m of models) { const w = relayWindows([m], lat, lon, hor, tms, 0, 10); if (w.length) { up = true; if (w[0].clearFrac > 0) clear = true; } }
        out.push({ clear, up, sun: s.elev, ltst: s.ltst });
      }
      return post(id, out);
    }
    if (type === 'fields') { // time from base to every cell and back (for "best site I can return from")
      const plan = planOpt(data.vehicle, data.vo, data.A), key = `${data.vehicle}|${data.base.lat.toFixed(5)}|${data.base.lon.toFixed(5)}`;
      const back = (BACK[key] ||= timeField(g, data.base, plan, true, [])).T.slice(), out = timeField(g, data.base, plan, false, []).T.slice();
      return post(id, { out, back }, [out.buffer, back.buffer]);
    }
    if (type === 'waterSens') { // one-at-a-time: hours of the liquid window when each uncertain input is at its low / high value
      const s = data.site, hours = (o, wS = 1) => { const ww = waterWindows(diurnal({ ...s, TI: s.TI * (o.tiF || 1) }, data.ms, { sols: 5, albedo: o.albedo ?? 0.22, tauScale: o.tau ?? 1, seasonal: o.P ?? 1 }), wS); return data.kind === 'pure' ? ww.pure : Math.max(...[0, 1, 3].map((k) => ww.salts[k].hours)); };
      const base = hours({}), rows = [['vap', hours({}, 0.6), hours({}, 1.5), '×0.6–1.5'], ['TI', hours({ tiF: 0.85 }), hours({ tiF: 1.15 }), '±15%'], ['alb', hours({ albedo: 0.27 }), hours({ albedo: 0.17 }), '0.17–0.27'], ['dust', hours({ tau: 1.3 }), hours({ tau: 0.7 }), '×0.7–1.3'], ['P', hours({ P: 0.9 }), hours({ P: 1.1 }), '±10%']];
      return post(id, { base, rows });
    }
    if (type === 'commSens') { // usable minutes at a site: orbital phase (12 seeds), mask 5/15°, without Odyssey
      const hor = horizon(g, data.lat, data.lon, 120, 20000), mins = (seed, mask, orb) => { const ms = ORBITERS.filter((o) => orb[o.id]).map((o) => orbitModel(o, data.t0, seed)); return relayWindows(ms, data.lat, data.lon, hor, data.t0, data.span, mask).reduce((a, p) => a + p.clearFrac * p.durMs, 0) / 60000; };
      const seeds = Array.from({ length: 12 }, (_, k) => mins(k + 1, data.mask, data.orb)).sort((a, b) => a - b), base = mins(7, data.mask, data.orb);
      const rows = [['phase', seeds[0], seeds.at(-1), '12×'], ['mask', mins(7, 15, data.orb), mins(7, 5, data.orb), '5–15°'], ['ody', mins(7, data.mask, { ...data.orb, ODY: false }), base, 'ODY']];
      return post(id, { base, seeds, rows });
    }
    if (type === 'lifeJoint') { // present-day habitability as a strict AND in time: liquid AND a_w ≥ 0.60 AND T ≥ −18 °C, hour by hour
      const s = data.site, n0 = 96, hs = 24 / n0;
      const scan = (dc, ww, Tt, At) => { let h = 0, hT = 0, hA = 0, hL = 0, awWarm = 0, Thum = -1e9; for (let i = 0; i < dc.Ts.length; i++) { const T = dc.Ts[i], aw = ww.rhLiq[i], liq = !!ww.pureMask[i] || ww.salts.some((x) => x.mask[i]); if (T >= Tt) { hT += hs; awWarm = Math.max(awWarm, aw); } if (aw >= At) { hA += hs; Thum = Math.max(Thum, T); } if (liq) hL += hs; if (T >= Tt && aw >= At && liq) h += hs; } return { h, hT, hA, hL, awWarm, Thum }; };
      const rows = []; let sumT = 0, nT = 0;
      for (const sn of data.seasons) { const dc = diurnal(s, sn.ms, { sols: 6 }), ww = waterWindows(dc), a = scan(dc, ww, 255.15, 0.6), b = scan(dc, ww, 245.15, 0.5); for (const T of dc.Ts) { sumT += T; nT++; } rows.push({ Ls: sn.Ls, ...a, cospar: b.h, Tmax: Math.max(...dc.Ts), Tmin: Math.min(...dc.Ts), e: ww.e }); }
      const sn = data.seasons[data.k], dc = diurnal(s, sn.ms, { sols: 8 }), ww = waterWindows(dc), base = scan(dc, ww, 255.15, 0.6);
      const liq = Array.from(dc.Ts, (_, i) => (ww.pureMask[i] || ww.salts.some((x) => x.mask[i]) ? 1 : 0));
      const rng = makeRng(23), mc = []; for (let j = 0; j < 40; j++) { const TI = s.TI * Math.exp(0.15 * rng.n()), albedo = 0.17 + 0.10 * rng.u(), tauScale = 0.7 + 0.6 * rng.u(), wScale = 0.6 + 0.9 * rng.u(), seasonal = 0.9 + 0.2 * rng.u(); const d2 = diurnal({ ...s, TI }, sn.ms, { albedo, tauScale, seasonal, sols: 6 }), w2 = waterWindows(d2, wScale), q = scan(d2, w2, 255.15, 0.6); mc.push({ h: q.h, awWarm: q.awWarm, Thum: q.Thum }); }
      const eNeed = 0.6 * eLiq(255.15);
      return post(id, { rows, k: data.k, Ts: Array.from(dc.Ts), aw: Array.from(ww.rhLiq), liq, base, e: ww.e, eNeed, meanT: sumT / nT, mc: { N: mc.length, p: mc.filter((x) => x.h > 0).length / mc.length, awWarmMax: Math.max(...mc.map((x) => x.awWarm)), ThumMax: Math.max(...mc.map((x) => x.Thum)) } });
    }
    if (type === 'navMC') {
      const rows = [];
      for (const cfg of CONFIGS) { const fin = []; for (let k = 0; k < data.K; k++) { const r = runNav(g, data.path, { ...data.base, ...cfg.s }, { ...data.sim, seed: 500 + k }); fin.push(r.finalErr); self.postMessage({ id, progress: (CONFIGS.indexOf(cfg) * data.K + k + 1) / (CONFIGS.length * data.K) }); } rows.push({ id: cfg.id, med: quantile(fin, 0.5), p95: quantile(fin, 0.95) }); }
      return post(id, rows);
    }
    post(id, { ok: false, error: 'unknown ' + type });
  } catch (err) { post(id, { ok: false, error: String((err && err.stack) || err) }); }
};
