// HELLAS RECON v17 — shared state + tiny helpers (Arabic first, full English).
import { GLOSS } from './text20.js';
export const store = { get(k, d) { try { const v = localStorage.getItem('hr20.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem('hr20.' + k, JSON.stringify(v)); } catch { /* storage unavailable */ } } };
export const S = {
  lang: store.get('lang', 'ar'), mode: store.get('mode', 'simple'), base: 'ctx', fn: null, online: false,
  layers: [], tool: 'pin', sel: null, op: {}, legMin: {}, draw: null,
  date: Date.UTC(2026, 10, 14), evaStart: 8,
  route: { a: null, b: null, vehicle: 'rover', hours: 8, routes: [], active: 0, busy: false, sens: null, err: null, sim: null, prop: 'hazard', why: null, cmp: null, alt: null, suit: 0.6, A: { driveHours: 3.5, tilt: 30, kMax: 10, duty: 0.65 } },
  water: { season: 9, liquid: 'pure', sel: null, res: null, busy: false, tab: 'liquid', rk: 'ice', cmp: null },
  life: { kind: 'ancient', sel: null, w: {}, cmp: false },
  comm: { tab: 'talk', site: null, res: null, map: null, busy: false, mapBusy: false, cfg: 'D', mask: 10, orb: { MRO: true, ODY: true, TGO: true } },
  place: { kind: 'slope', sel: null },
  pick: null, card: null, cardTab: 0,
};
export const t = (ar, en) => (S.lang === 'ar' ? ar : en);
export const tl = (o) => (o ? o[S.lang] ?? o.en : '');
export const f = (x, d = 0) => (x === null || x === undefined || !isFinite(x) ? '—' : Number(x).toFixed(d));
export const pct = (x) => (x === null || !isFinite(x) ? '—' : `${Math.round(x)}%`);
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
// numbers inside Arabic: a pure number/unit string is one left-to-right isolate; a string with Arabic words keeps its
// right-to-left order and only each number (with a Latin unit) is isolated, so «4.6 كم²» reads number-then-unit
const AR = /[؀-ۿ]/, LTRRUN = /[A-Za-z0-9θτμσΛΦπ₀ⁿ²³−\-+≥≤<>≈×~±=(\[/.,:%°·⇒→_'’–][A-Za-z0-9θτμσΛΦπ₀ⁿ²³−\-+≥≤<>≈×~±=()\[\]/.,:%°·⇒→_'’– ]*[A-Za-z0-9θτμσΛΦπ₀ⁿ²³%°)\]’'≥≤<>=⇒→]|[A-Za-z0-9]/g;
// plain text only (no HTML): inside Arabic, every Latin/number/formula run becomes a left-to-right isolate
export const bidi = (s) => { s = String(s); return S.lang === 'ar' && AR.test(s) ? s.replace(LTRRUN, (m) => `<span class="n">${m}</span>`) : s; };
export const N = (s) => { s = String(s); return AR.test(s) ? bidi(s) : `<span class="n">${s}</span>`; };
export const ll = (lat, lon, d = 3) => N(`${Math.abs(lat).toFixed(d)}°${lat < 0 ? 'S' : 'N'} ${Math.abs(lon).toFixed(d)}°E`);
export const hm = (sec) => { if (!isFinite(sec)) return '—'; const m = Math.round(sec / 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
export const gl = (key, label) => { const e = GLOSS[key]; return e ? `<a class="gl" data-g="${key}" tabindex="0">${label ?? e[S.lang][0]}</a>` : (label || key); };
export function download(name, data, type = 'application/json') { const a = document.createElement('a'); a.href = typeof data === 'string' && data.startsWith('data:') ? data : URL.createObjectURL(new Blob([data], { type })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { if (!a.href.startsWith('data:')) URL.revokeObjectURL(a.href); a.remove(); }, 800); }
export const X = {}; // shared runtime: G, TI, assets, work(), etc.
