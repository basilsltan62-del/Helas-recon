// Build-time: Monte Carlo probability that a liquid window exists (pure water / chloride brines / perchlorate brines), 12 seasons.
import assets from '/home/claude/hellas/src/data/assets.json' with { type: 'json' };
import { unzlibSync, zlibSync } from 'fflate';
import fs from 'fs';
import { decodeDEM } from '/home/claude/hellas/src/core/grid.js';
import { decodeTI } from '/home/claude/hellas/src/core/hazard.js';
import { diurnal, waterWindows, solTimes, msForLs } from '/home/claude/hellas/src/core/thermal.js';
import { makeRng } from '/home/claude/hellas/src/core/rng.js';
const g = decodeDEM(assets.dem), ti = decodeTI(assets.ti, unzlibSync), step = 8, N = 12, D2R = Math.PI / 180;
const w2 = Math.ceil(g.w / step), h2 = Math.ceil(g.h / step), n = w2 * h2, ref = Date.UTC(2026, 10, 14, 12);
const CL = [2, 4, 5], PC = [0, 1, 3]; // SALTS order: CaClO4, MgClO4, CaCl2, NaClO4, MgCl2, NaCl
const sites = [];
for (let r = 0; r < h2; r++) for (let c = 0; c < w2; c++) {
  const rr = Math.max(1, Math.min(g.h - 2, r * step + (step >> 1))), cc = Math.max(1, Math.min(g.w - 2, c * step + (step >> 1))), i = rr * g.w + cc;
  const dzdx = (g.z[i + 1] - g.z[i - 1]) / (2 * g.dxRow[rr]), dzdy = (g.z[i - g.w] - g.z[i + g.w]) / (2 * g.dy);
  sites.push({ lat: g.latOf(rr), lon: g.lonOf(cc), elev: g.z[i], TI: ti[i] === ti[i] ? ti[i] : 330, slopeDeg: Math.atan(Math.hypot(dzdx, dzdy)) / D2R, aspectDeg: (Math.atan2(-dzdx, -dzdy) / D2R + 360) % 360 });
}
const seasons = [], t0 = Date.now();
for (let s = 0; s < 12; s++) {
  const Ls = s * 30, ms = msForLs(Ls, ref) + 12 * 3600e3, mts = solTimes(ms, g.lonOf(g.w >> 1), 48), rng = makeRng(100 + s);
  const P = [new Uint8Array(n), new Uint8Array(n), new Uint8Array(n)], Tx = new Uint8Array(n);
  for (let j = 0; j < n; j++) {
    const st = sites[j]; let a = 0, b = 0, c = 0, tx = 0;
    for (let k = 0; k < N; k++) {
      const dc = diurnal({ ...st, TI: st.TI * Math.exp(0.15 * rng.n()) }, ms, { albedo: 0.17 + 0.1 * rng.u(), tauScale: 0.7 + 0.6 * rng.u(), seasonal: 0.9 + 0.2 * rng.u(), sols: 4, steps: 48, layers: 20, mts });
      const ww = waterWindows(dc, 0.6 + 0.9 * rng.u());
      if (ww.pure > 0) a++; if (CL.some((q) => ww.salts[q].hours > 0)) b++; if (PC.some((q) => ww.salts[q].hours > 0)) c++; tx += ww.Tmax;
    }
    P[0][j] = Math.round(a / N * 100); P[1][j] = Math.round(b / N * 100); P[2][j] = Math.round(c / N * 100); Tx[j] = Math.max(0, Math.min(255, Math.round(tx / N - 120)));
  }
  const enc = (u) => Buffer.from(zlibSync(u, { level: 9 })).toString('base64');
  seasons.push({ Ls, ms, pure: enc(P[0]), chl: enc(P[1]), per: enc(P[2]), tmax: enc(Tx), maxPure: Math.max(...P[0]), maxChl: Math.max(...P[1]), maxPer: Math.max(...P[2]) });
  console.log('Ls', Ls, ((Date.now() - t0) / 1000).toFixed(0) + 's', 'max pure/chl/per', Math.max(...P[0]), Math.max(...P[1]), Math.max(...P[2]));
}
fs.writeFileSync('/home/claude/hellas/pre/wseason.json', JSON.stringify({ w2, h2, step, N, seasons }));
console.log('done');
