import { diurnal } from '../src/core/thermal.js';
import { marsTime } from '../src/core/mars.js';
const land = Date.UTC(2012, 7, 6, 5, 17), SOLMS = 88775244;
for (const [sol, TI] of [[40, 300], [80, 300], [110, 300], [140, 450], [180, 450], [80, 450], [160, 300]]) {
  const ms = land + sol * SOLMS, dc = diurnal({ lat: -4.59, lon: 137.44, elev: -4500, TI, slopeDeg: 0, aspectDeg: 0 }, ms, { albedo: 0.22 });
  const mx = Math.max(...dc.Ts) - 273.15, mn = Math.min(...dc.Ts) - 273.15;
  console.log(`sol ${sol} Ls ${marsTime(ms).Ls.toFixed(0)} TI ${TI}: max ${mx.toFixed(1)} C  min ${mn.toFixed(1)} C`);
}
