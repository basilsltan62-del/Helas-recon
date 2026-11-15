// HELLAS RECON v20 — small explanatory charts (inline SVG, drawn from the same numbers as the cards, so they export with the report).
import { S, t, f, N } from './util20.js';
const AX = '#5b6678', TX = '#aeb8c8', W = 380;
const svg = (h, body, cls = '') => `<svg class="ch ${cls}" viewBox="0 0 ${W} ${h}" role="img">${body}</svg>`;
const clean = (s) => String(s).replace(/<\/?span[^>]*>/g, '').replace(/&(?!\w+;|#)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const tx = (x, y, s0, o = {}, s = clean(s0)) => `<text x="${x}" y="${y}" fill="${o.c || TX}" font-size="${o.z || 10}" text-anchor="${o.a || 'start'}" ${o.b ? 'font-weight="700"' : ''}>${s}</text>`;
const cap = (s) => `<div class="chcap">${s}</div>`;
// --- water phase diagram with this point on it: is liquid water physically allowed here? ---
export function phase(P, Tmin, Tmax, Tboil) {
  const h = 170, x0 = 38, x1 = W - 8, y0 = 12, y1 = h - 26, T0 = -100, T1 = 30, lp0 = Math.log(100), lp1 = Math.log(3000);
  const X = (T) => x0 + (T - T0) / (T1 - T0) * (x1 - x0), Y = (p) => y1 - (Math.log(p) - lp0) / (lp1 - lp0) * (y1 - y0);
  const eI = (T) => 611.657 * Math.exp(6139 * (1 / 273.16 - 1 / (T + 273.15))), eL = (T) => 611.657 * Math.exp(5423 * (1 / 273.16 - 1 / (T + 273.15)));
  let sub = '', boil = ''; for (let T = -60; T <= 0.01; T += 2) sub += `${X(T)},${Y(Math.max(100, eI(T)))} `; for (let T = 0; T <= 22; T += 1) boil += `${X(T)},${Y(Math.min(3000, eL(T)))} `;
  const liq = `${X(0)},${Y(611.657)} ${X(0)},${y0} ${X(22)},${y0} ` + Array.from({ length: 23 }, (_, k) => `${X(22 - k)},${Y(Math.min(3000, eL(22 - k)))}`).join(' ');
  const has = Tmin === Tmin && Tmin !== undefined, a = has ? Math.max(T0, Tmin) : -60, b = has ? Math.min(T1, Tmax) : 10, in1 = P >= 611.657 && b >= 0, yb = Y(P);
  return svg(h, `<polygon points="${liq}" fill="#2e6fc0" opacity=".45"/><polyline points="${sub}" fill="none" stroke="#cfe6ff" stroke-width="1.6"/><polyline points="${boil}" fill="none" stroke="#ffb37a" stroke-width="1.6"/><line x1="${X(0)}" y1="${Y(611.657)}" x2="${X(0)}" y2="${y0}" stroke="#cfe6ff" stroke-width="1.6"/>
    <line x1="${x0}" y1="${y1}" x2="${x1}" y2="${y1}" stroke="${AX}"/><line x1="${x0}" y1="${y0}" x2="${x0}" y2="${y1}" stroke="${AX}"/>
    ${[-100, -50, 0, 30].map((T) => tx(X(T), h - 12, `${T}°C`, { a: 'middle' })).join('')}${[100, 611.657, 1000, 3000].map((p) => tx(x0 - 4, Y(p) + 3, p === 611.657 ? '612' : p, { a: 'end' })).join('')}${tx(4, 10, 'Pa')}
    ${tx(X(-70), Y(1500), t('جليد', 'ice'), { c: '#cfe6ff', b: 1 })}${tx(X(9), Y(2100), t('سائل', 'liquid'), { c: '#9fc8f2', b: 1, a: 'middle' })}${tx(X(-20), Y(160), t('بخار', 'vapour'), { c: '#ffd9b8', b: 1 })}
    <circle cx="${X(0.01)}" cy="${Y(611.657)}" r="3.5" fill="#fff"/>${tx(X(0) - 6, Y(611.657) + 14, t('النقطة الثلاثية', 'triple point'), { a: 'end' })}
    <line x1="${X(a)}" y1="${yb}" x2="${X(b)}" y2="${yb}" stroke="#ffcc66" stroke-width="5" stroke-linecap="round"/>${in1 ? `<line x1="${X(0)}" y1="${yb}" x2="${X(Math.min(b, Tboil ?? 7))}" y2="${yb}" stroke="#35d07f" stroke-width="5" stroke-linecap="round"/>` : ''}
    ${tx(X(a), yb - 7, `${t('نقطتك', 'your point')}: ${f(P, 0)} Pa`, { c: '#ffcc66', b: 1 })}`) + cap(t(`الشريط الأصفر: مدى حرارة السطح خلال السول عند ضغط نقطتك${has ? '' : ' (يُحسب…)'}. الجزء الأخضر يقع داخل منطقة السائل.`, `Yellow bar: the surface-temperature range over a sol at your point’s pressure${has ? '' : ' (computing…)'}. The green part lies inside the liquid region.`));
}
// --- surface temperature over one sol with the liquid-water hours shaded ---
export function diurnal(th) {
  if (!th) return ''; const Ts = th.dc.Ts, n = Ts.length, h = 130, x0 = 34, x1 = W - 8, y0 = 10, y1 = h - 22, lo = Math.min(...Ts) - 273.15 - 5, hi = Math.max(Math.max(...Ts) - 273.15, th.ww.Tboil - 273.15) + 6;
  const X = (i) => x0 + (i + 0.5) / n * (x1 - x0), Y = (c) => y1 - (c - lo) / (hi - lo) * (y1 - y0); let band = '';
  th.ww.pureMask.forEach((m, i) => { if (m) band += `<rect x="${x0 + i / n * (x1 - x0)}" y="${y0}" width="${(x1 - x0) / n + 0.5}" height="${y1 - y0}" fill="#35d07f" opacity=".3"/>`; });
  return svg(h, `${band}<line x1="${x0}" y1="${Y(0)}" x2="${x1}" y2="${Y(0)}" stroke="#cfe6ff" stroke-dasharray="4 3"/>${tx(x1, Y(0) - 3, t('تجمّد 0°C', 'freezing 0°C'), { a: 'end', c: '#cfe6ff' })}<line x1="${x0}" y1="${Y(th.ww.Tboil - 273.15)}" x2="${x1}" y2="${Y(th.ww.Tboil - 273.15)}" stroke="#ffb37a" stroke-dasharray="4 3"/>${tx(x1, Y(th.ww.Tboil - 273.15) - 3, `${t('غليان', 'boiling')} ${f(th.ww.Tboil - 273.15, 1)}°C`, { a: 'end', c: '#ffb37a' })}
    <polyline points="${Array.from(Ts, (T, i) => `${X(i)},${Y(T - 273.15)}`).join(' ')}" fill="none" stroke="#ffcc66" stroke-width="2.2"/><line x1="${x0}" y1="${y1}" x2="${x1}" y2="${y1}" stroke="${AX}"/><line x1="${x0}" y1="${y0}" x2="${x0}" y2="${y1}" stroke="${AX}"/>
    ${[0, 6, 12, 18, 24].map((hr) => tx(x0 + hr / 24 * (x1 - x0), h - 8, `${hr}h`, { a: 'middle' })).join('')}${tx(x0 - 4, Y(Math.max(...Ts) - 273.15) + 3, f(Math.max(...Ts) - 273.15, 0), { a: 'end' })}${tx(x0 - 4, Y(Math.min(...Ts) - 273.15) + 3, f(Math.min(...Ts) - 273.15, 0), { a: 'end' })}`) + cap(t(`حرارة السطح خلال سول واحد (ساعة شمسية محلية). الأخضر: ساعات يُسمح فيها بماء نقي سائل = ${f(th.ww.pure, 1)} ساعة. التذبذب اليومي ${f(Math.max(...Ts) - Math.min(...Ts), 0)} درجة.`, `Surface temperature over one sol (local solar hours). Green: hours when pure liquid water is allowed = ${f(th.ww.pure, 1)} h. Daily swing ${f(Math.max(...Ts) - Math.min(...Ts), 0)} K.`));
}
// --- liquid-window chance through the Martian year ---
export function seasonBars(vals, Ls, cur) {
  const h = 96, x0 = 26, x1 = W - 6, y1 = h - 22, bw = (x1 - x0) / vals.length;
  return svg(h, vals.map((v, i) => `<rect x="${x0 + i * bw + 2}" y="${y1 - (v || 0) / 100 * (y1 - 8)}" width="${bw - 4}" height="${(v || 0) / 100 * (y1 - 8) + 0.5}" fill="${i === cur ? '#ffcc66' : '#41b6c4'}" rx="2"/>${tx(x0 + i * bw + bw / 2, h - 9, Ls[i], { a: 'middle', z: 9 })}`).join('') + `<line x1="${x0}" y1="${y1}" x2="${x1}" y2="${y1}" stroke="${AX}"/>${tx(x0 - 3, 14, '100%', { a: 'end', z: 9 })}${tx(x0 - 3, y1, '0', { a: 'end', z: 9 })}`) + cap(t('احتمال نافذة ماء نقي سائل في كل موسم (Ls بالدرجات؛ 270° منتصف صيف الجنوب). الأصفر: الموسم المختار.', 'Chance of a pure-liquid window in each season (Ls in degrees; 270° is southern midsummer). Yellow: the chosen season.'));
}
// --- where this point ranks in the study area, layer by layer ---
export function rankStrips(rows) {
  const h = rows.length * 22 + 8, x0 = 128, x1 = W - 40;
  return svg(h, rows.map(([lab, r, good], i) => { const y = 14 + i * 22, ok = r === r; return `${tx(x0 - 6, y + 4, lab, { a: 'end', z: 10.5 })}<rect x="${x0}" y="${y - 4}" width="${x1 - x0}" height="8" rx="4" fill="#2a3240"/>${ok ? `<circle cx="${x0 + r / 100 * (x1 - x0)}" cy="${y}" r="6" fill="${good === undefined ? '#ffcc66' : good ? '#35d07f' : '#ff8a5c'}" stroke="#12151b" stroke-width="1.5"/>${tx(x1 + 6, y + 4, N(f(r, 0) + '%'), { z: 10.5 })}` : tx(x1 + 6, y + 4, '—')}`; }).join('')) + cap(t('موضع النقطة بين كل خلايا المنطقة: 0% = أدنى قيمة، 100% = أعلى قيمة.', 'Where the point sits among all cells of the area: 0% = lowest value, 100% = highest.'));
}
// --- route: elevation profile coloured by slope, risk marks, night stops ---
export function profile(u, dh) {
  const R = u.rows, h = 130, x0 = 40, x1 = W - 8, y0 = 12, y1 = h - 22, zs = R.map((q) => q.z), lo = Math.min(...zs, u.z0) - 4, hi = Math.max(...zs, u.z0) + 4, X = (d) => x0 + d / u.D * (x1 - x0), Y = (z) => y1 - (z - lo) / (hi - lo || 1) * (y1 - y0);
  const col = (th) => (Math.abs(th) < 5 ? '#fff3b0' : Math.abs(th) < 10 ? '#f6c453' : Math.abs(th) < 20 ? '#ee8b3a' : '#d94e2f'); let segs = '', marks = '', px = X(0), py = Y(u.z0), nights = '', sol = 1;
  for (const q of R) { const x = X(q.D), y = Y(q.z); segs += `<line x1="${px}" y1="${py}" x2="${x}" y2="${y}" stroke="${col(q.th)}" stroke-width="2.4" stroke-linecap="round"/>`; if (q.blocked || (q.p || 0) > 0.3) marks += `<circle cx="${x}" cy="${y}" r="3" fill="#ff5a3c" stroke="#12151b"/>`; if (q.T / 3600 >= sol * dh) { nights += `<line x1="${x}" y1="${y0}" x2="${x}" y2="${y1}" stroke="#5b6678" stroke-dasharray="2 4"/>`; sol++; } px = x; py = y; }
  return svg(h, `${sol <= 40 ? nights : ''}${segs}${marks}<line x1="${x0}" y1="${y1}" x2="${x1}" y2="${y1}" stroke="${AX}"/><line x1="${x0}" y1="${y0}" x2="${x0}" y2="${y1}" stroke="${AX}"/>${tx(x0 - 4, Y(hi - 4) + 3, f(hi - 4, 0), { a: 'end', z: 9 })}${tx(x0 - 4, Y(lo + 4) + 3, f(lo + 4, 0), { a: 'end', z: 9 })}${tx(x0, h - 8, '0')}${tx(x1, h - 8, f(u.D / 1000, 1) + ' km', { a: 'end' })}${tx(4, 9, 'm', { z: 9 })}`) + cap(t('مقطع الارتفاع على طول الطريق. لون الخط = الميل (أصفر فاتح أقل من 5°، برتقالي 10–20°، أحمر أكثر من 20°). النقاط الحمراء: مقاطع خطرة. الخطوط المنقطة: نهاية كل سول.', 'Elevation along the route. Line colour = slope (pale yellow under 5°, orange 10–20°, red above 20°). Red dots: risky cells. Dotted lines: end of each sol.'));
}
// --- route options: sols against expected obstacles ---
export function tradeoff(items) {
  const h = 120, x0 = 34, x1 = W - 14, y0 = 12, y1 = h - 26, xs = items.map((i) => i.sols), ys = items.map((i) => i.L), xa = Math.min(...xs) * 0.9, xb = Math.max(...xs) * 1.1 + 0.1, yb = Math.max(...ys) * 1.25 + 0.05;
  const X = (v) => x0 + (v - xa) / (xb - xa) * (x1 - x0), Y = (v) => y1 - v / yb * (y1 - y0), seen = {};
  return svg(h, `<line x1="${x0}" y1="${y1}" x2="${x1}" y2="${y1}" stroke="${AX}"/><line x1="${x0}" y1="${y0}" x2="${x0}" y2="${y1}" stroke="${AX}"/>${tx(x1, h - 8, t('السولات ←', 'sols →'), { a: 'end' })}${tx(4, 10, t('عوائق متوقعة', 'expected obstacles'))}${tx(x0 - 4, Y(0) + 3, '0', { a: 'end' })}${tx(x0 - 4, y0 + 8, f(yb, 1), { a: 'end' })}` + items.map((i) => { const k = `${Math.round(X(i.sols))},${Math.round(Y(i.L))}`, off = (seen[k] = (seen[k] || 0) + 1) - 1; return `<circle cx="${X(i.sols) + off * 9}" cy="${Y(i.L)}" r="${i.main ? 7 : 5.5}" fill="${i.col}" stroke="#12151b" stroke-width="1.5"/>${off ? '' : tx(X(i.sols) + 10, Y(i.L) - 8, N(`${f(i.sols, 0)} · ${f(i.L, 1)}`), { z: 9.5 })}`; }).join('')) + cap(t('كل دائرة خيار بلونه: كلما اتجهت يساراً وأسفل كان أسرع وأأمن. الدوائر المتلاصقة = خيارات متطابقة تقريباً.', 'Each dot is an option in its colour: further left and lower = faster and safer. Touching dots = nearly identical options.'));
}
// --- battery at the end of each driving day ---
export function battery(u, d) {
  const dh = d.dh, R = d.R, n = Math.max(1, Math.ceil(d.driveH / dh)), per = new Array(n).fill(0); for (const q of u.rows) per[Math.min(n - 1, Math.floor(q.T / 3600 / dh))] += q.E / 3600;
  const soc = per.map((e) => Math.max(0, 100 - Math.max(0, e - R.mmrtgW * dh) / R.battWh * 100)), h = 84, x0 = 30, x1 = W - 6, y1 = h - 20, bw = (x1 - x0) / n;
  return svg(h, soc.map((s, i) => `<rect x="${x0 + i * bw + 1}" y="${y1 - s / 100 * (y1 - 8)}" width="${Math.max(1, bw - 2)}" height="${s / 100 * (y1 - 8)}" fill="${s < 30 ? '#ff5a3c' : s < 60 ? '#f6c453' : '#35d07f'}" rx="1.5"/>`).join('') + `<line x1="${x0}" y1="${y1}" x2="${x1}" y2="${y1}" stroke="${AX}"/>${tx(x0 - 3, 14, '100%', { a: 'end', z: 9 })}${tx(x0, h - 6, t('سول 1', 'sol 1'), { z: 9 })}${tx(x1, h - 6, `${t('سول', 'sol')} ${n}`, { a: 'end', z: 9 })}`) + cap(t(`شحن البطارية عند نهاية قيادة كل سول (تبدأ ممتلئة؛ المولد النووي يعطي ${f(R.mmrtgW, 0)} واط باستمرار ويعيد شحنها ليلاً).`, `Battery charge at the end of each sol’s drive (starts full; the RTG gives ${f(R.mmrtgW, 0)} W continuously and recharges it overnight).`));
}
// --- Monte Carlo distribution of the number of sols ---
export function solsHist(sim, d) {
  if (!sim?.length) return ''; const lo = Math.floor(sim[0]), hi = Math.ceil(sim.at(-1)) + 1, nb = Math.min(16, Math.max(4, hi - lo)), bins = new Array(nb).fill(0); for (const s of sim) bins[Math.min(nb - 1, Math.floor((s - lo) / (hi - lo) * nb))]++;
  const mx = Math.max(...bins), h = 84, x0 = 10, x1 = W - 10, y1 = h - 20, bw = (x1 - x0) / nb, X = (v) => x0 + (v - lo) / (hi - lo) * (x1 - x0);
  return svg(h, bins.map((b, i) => `<rect x="${x0 + i * bw + 1}" y="${y1 - b / mx * (y1 - 8)}" width="${bw - 2}" height="${b / mx * (y1 - 8)}" fill="#8c96c6" rx="1.5"/>`).join('') + `<line x1="${X(d.mc.p10)}" y1="6" x2="${X(d.mc.p10)}" y2="${y1}" stroke="#ffcc66" stroke-dasharray="3 3"/><line x1="${X(d.mc.p90)}" y1="6" x2="${X(d.mc.p90)}" y2="${y1}" stroke="#ffcc66" stroke-dasharray="3 3"/><line x1="${x0}" y1="${y1}" x2="${x1}" y2="${y1}" stroke="${AX}"/>${tx(x0, h - 6, lo, { z: 9 })}${tx(x1, h - 6, `${hi} ${t('سول', 'sols')}`, { a: 'end', z: 9 })}`) + cap(t(`توزيع عدد السولات في 1500 تجربة (نغيّر نسبة الحركة والانزلاق وزمن الالتفاف). بين الخطين الأصفرين 80% من التجارب: ${f(d.mc.p10, 0)}–${f(d.mc.p90, 0)}.`, `Distribution of sols over 1500 runs (moving share, slip and detour time varied). 80% of runs fall between the yellow lines: ${f(d.mc.p10, 0)}–${f(d.mc.p90, 0)}.`));
}
// --- class shares bar (area / layer) ---
export const classBar = (shares, cols) => `<span class="cls">${shares.map((c, k) => (c > 0 ? `<i style="width:${c * 100}%;background:${cols[k]}"></i>` : '')).join('')}</span>`;
export function classHist(shares, cols, labs) {
  const h = 104, x0 = 8, x1 = W - 8, y1 = h - 30, bw = (x1 - x0) / shares.length, mx = Math.max(...shares, 0.01);
  return svg(h, shares.map((s, i) => `<rect x="${x0 + i * bw + 6}" y="${y1 - s / mx * (y1 - 16)}" width="${bw - 12}" height="${s / mx * (y1 - 16) + 0.5}" fill="${cols[i]}" rx="2" stroke="#12151b"/>${tx(x0 + i * bw + bw / 2, y1 - s / mx * (y1 - 16) - 4, N(f(s * 100, s < 0.1 ? 1 : 0) + '%'), { a: 'middle', b: 1 })}${tx(x0 + i * bw + bw / 2, h - 14, labs[i] || '', { a: 'middle', z: 9 })}`).join('') + `<line x1="${x0}" y1="${y1}" x2="${x1}" y2="${y1}" stroke="${AX}"/>`);
}
// --- sensitivity bars ---
export const sensBars = (sens) => `<div class="bars">${sens.map((s) => `<div class="br"><span>${s.l}</span><i style="--w:${Math.round(s.share * 100)}%"></i><b>${N(f(s.share * 100, 0) + '%')}</b></div>`).join('')}</div>`;
void S;
