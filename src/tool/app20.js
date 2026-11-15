// HELLAS RECON v20 — point-first mission-design tool for eastern Hellas (DexLab · NASA Space Apps 2026).
// Objects are numbered and coloured: points ن, routes م, areas س. Hover = mini card, click = full card, long-press = help.
// The same tools work on the flat map and on the 3D terrain. One science layer at a time, blended into the ground.
import 'ol/ol.css';
import './ui20.css';
import { unzlibSync } from 'fflate';
import assets from '../data/assets18.json';
import assets19 from '../data/assets19x.json';
import { decodeDEM, slopeGrid } from '../core/grid.js';
import { decodeTI } from '../core/hazard.js';
import { pip } from '../core/astar.js';
import { ROVER19, CRR } from '../core/route19.js';
import { ROVER_A } from '../core/rover.js';
import { S, store, t, f, esc, $, $$, N, ll, download, X } from './util20.js';
import { M, initMap, setOnline, setContours, refreshLabels, setMain, mainOpacity, setGeology, GEOCOL, drawPoints, drawRoutes, drawSites, drawAreas, drawDraft, drawRover, ringArea, flyTo, centerOn, fitLL, fitRegion, exportPNG, setDrawMode, routeColor, ALT } from './map20.js';
import { GROUPS, SIMPLE, L, paint, legendHTML, valueAt, clearLayerCache, layerGrid, labels, chipCol } from './lay20.js';
import { pointAll, mTerrain, mAtm, mIce, mHyd, mLiq, mFe, mMag, mLife, mComm, siteAt, inside, dem4, LIQ_KIND, SRC, pAt } from './sci20.js';
import { pointHTML, areaHTML, layerCard, miniPoint, miniArea, traceHTML, lights, tag, KIND, WHYCOV, areaCheck } from './cards20.js';
import { pointDecision } from './enrich20.js';
import { routeHTML, miniRoute, derive, RKEY, SOIL, decide as routeDecision } from './rt20.js';
import { W, evaStartMs, dist } from './science20.js';
import { profile } from './charts20.js';
import { decide } from './decide20.js';
import { initGlossary, glossaryHTML } from './card20.js';
import { initHelp } from './help20.js';
import { markTerms, termHTML, termsListHTML } from './terms20.js';
import { draggable } from './drag20.js';
import * as T3D from './three20.js';
import { present } from './present20.js';

// ---------- data, workers ----------
const G = decodeDEM(assets.dem), TI = decodeTI(assets.ti, unzlibSync), SLOPE = slopeGrid(G);
Object.assign(X, { G, TI, slope: SLOPE, assets, assets19, H: 0.88, M });
Object.assign(S, { main: store.get('main', 'rough'), op: store.get('op', {}), iso: null, gaps: false, feLocal: false, tool: 'pt', pts: store.get('pts', []), routes: store.get('routes', []).map((r) => ({ ...r, res: null, busy: false, err: null })), areas: store.get('areas', []), sel: null, draft: [], rdraft: [], season: store.get('season', 9), liq: store.get('liq', 'pure'), solar: store.get('solar', 500), W: store.get('W', { wT: 0.4, wE: 0.2, wH: 0.4 }), rover: store.get('rover', {}), trip: null, contours: store.get('contours', true), mode: store.get('mode', 'full'), focus: true, filter: store.get('filter', [{ id: 'ice', op: '>=', v: 0.5 }, { id: 'rough', op: '<', v: 5 }, { id: 'dose', op: '<', v: 200 }]), tasks: store.get('tasks', {}), lgMin: window.innerWidth < 760, objMin: true });
const HEAVY = new Set(['commMap', 'resources']), WK = {}, pend = {}, busy = new Map(); let seq = 0;
function mkWorker() { const src = document.getElementById('wk')?.textContent; if (!src) return null; const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' }))); w.onmessage = (e) => { const p = pend[e.data.id]; if (!p) return; if ('progress' in e.data) { p.prog?.(e.data.progress); return; } delete pend[e.data.id]; busy.delete(e.data.id); busyPill(); p.res(e.data.result); }; w.onerror = (e) => console.warn('worker error', e.message); return w; }
try { WK.i = mkWorker(); WK.h = mkWorker(); } catch (err) { console.warn('worker unavailable', err); }
X.work = (type, data, prog, label) => new Promise((res) => { const id = ++seq; pend[id] = { res, prog }; if (label) { busy.set(id, label); busyPill(); } (HEAVY.has(type) ? WK.h : WK.i).postMessage({ id, type, data }); });
function busyPill() { const el = $('#busy'); if (!el) return; const v = [...new Set(busy.values())]; el.hidden = !v.length; el.innerHTML = v.length ? `<i></i>${t('نحسب', 'Computing')}: ${v.join(' · ')}` : ''; }
const save = () => { store.set('pts', S.pts); store.set('routes', S.routes.map(({ id, n, seq: q, verts, manual, W: w, hidden }) => ({ id, n, seq: q, verts, manual, W: w, hidden }))); store.set('areas', S.areas); store.set('main', S.main === 'filter' ? 'rough' : S.main); store.set('op', S.op); store.set('W', S.W); store.set('rover', S.rover); store.set('season', S.season); store.set('liq', S.liq); store.set('solar', S.solar); store.set('contours', S.contours); store.set('mode', S.mode); store.set('filter', S.filter); store.set('tasks', S.tasks); };
const TG = () => ({ p: t('ن', 'P'), r: t('م', 'R'), a: t('س', 'A') });
X.asy = {}; S.closed = new Set(); S.ttab = {};
document.addEventListener('toggle', (e) => { const d = e.target; if (S.rendering || !d.matches?.('details.trace')) return; if (d.open) S.closed.delete(d.dataset.tr); else S.closed.add(d.dataset.tr); }, true);

// ---------- shell ----------
const app = document.createElement('div'); app.id = 'app'; document.body.appendChild(app);
function shell() {
  document.documentElement.lang = S.lang; document.documentElement.dir = S.lang === 'ar' ? 'rtl' : 'ltr'; document.title = 'HELLAS RECON — Martian Map · DexLab'; app.className = S.mode === 'simple' ? 'simple' : '';
  app.innerHTML = `<header id="top"><div class="brand" data-help="hdr.brand"><b>HELLAS RECON</b><small>DexLab · NASA Space Apps 2026</small></div><ol class="steps" id="steps" data-help="steps"></ol>
    <nav><span class="seg mode" data-help="hdr.mode"><button class="${S.mode === 'simple' ? 'on' : ''}" data-mode="simple">${t('مبسّط', 'Simple')}</button><button class="${S.mode === 'full' ? 'on' : ''}" data-mode="full">${t('كامل', 'Full')}</button></span><button id="bPres" class="pri" data-help="hdr.present"><span>▶</span><span class="tx"> ${t('عرض للجنة', 'Present')}</span></button><button id="bDec" data-help="hdr.dec"><span>🧾</span><span class="tx"> ${t('ورقة القرار', 'Decision sheet')}</span></button><button id="bEx" data-help="hdr.example"><span>↺</span><span class="tx"> ${t('مثال جاهز', 'Example')}</span></button><button id="bAsm" data-help="hdr.asm"><span>⚙</span><span class="tx"> ${t('الافتراضات', 'Assumptions')}</span></button><button id="bRep" data-help="hdr.export"><span>🖨</span><span class="tx"> ${t('اطبع التقرير', 'Print report')}</span></button><button id="bRefs" data-help="hdr.refs"><span>🛰</span><span class="tx"> ${t('بيانات ناسا والتحقق', 'NASA data & checks')}</span></button><button id="bGl" data-help="hdr.gloss"><span>📖</span></button><button id="bLang" data-help="hdr.lang">${S.lang === 'ar' ? 'EN' : 'ع'}</button></nav></header>
  <aside id="rail" data-help="rail"></aside>
  <main id="mapwrap"><div id="map"></div><div id="map3d" hidden></div>
    <div id="mtools" class="float" data-help="tools"></div><div id="dbar" hidden></div>
    <button id="b3d" class="c3d" data-help="tool.3d"><span>2D</span><span>3D</span></button><div id="objW" class="float" data-help="objs"></div>
    <div id="legendW" class="float" hidden></div><button id="bTrip" class="pri" hidden data-help="trip"></button><div id="hud" hidden></div>
    <div id="status" data-help="status"></div><div id="busy" hidden></div><div id="present" hidden></div></main>
  <section id="panel"><div id="pch" data-help="pch"></div><div id="pane"></div></section><div id="dlg" hidden></div>`;
  initMap($('#map'), G, assets); X.M = M; draggable($('#mtools'), 'tools');
  M.onClick = onMapClick; M.onDbl = () => { if ((S.tool === 'area' && S.draft.length >= 3) || (S.tool === 'draw' && S.draft.length >= 2)) { finishDraft(); return true; } return false; }; M.onHover = hover; M.miniCard = mini;
  M.onDrag = (id, lat, lon) => { const p = ptById(id); if (!p || !inside(lat, lon)) { drawAll(); return; } hist(); p.lat = lat; p.lon = lon; delete X.asy[id]; save(); select('pt', id); for (const r of S.routes) if (!r.manual && r.seq.includes(id)) plan(r); };
  M.onFreeMove = (pts) => { drawDraft(pts, false); }; M.onFreeDraw = (verts) => { S.draft = []; drawDraft([]); newManual(verts); };
  setContours(S.contours); setGeology(S.geo, assets); if (S.online) setOnline(true); rail(); tools(); applyMain(); drawAll(); render(); objs(); status();
}

// ---------- rail ----------
const famSw = (id) => chipCol(id, 3);
function rail() {
  const simple = S.mode === 'simple', lb = (id) => `<div class="lbw"><button class="lb ${S.main === id ? 'on' : ''}" data-layer="${id}" data-help="lay.${id}"><i style="background:${famSw(id)}"></i>${L[id].name()}</button><button class="li" data-lcard="${id}" title="${t('بطاقة الطبقة', 'layer card')}">ⓘ</button></div>`;
  $('#rail').innerHTML = `<div class="rh">${t('الطبقات', 'Layers')}<small>${t('طبقة واحدة تلوّن الأرض · ⓘ بطاقتها', 'one layer colours the ground · ⓘ its card')}</small></div>`
    + (simple ? `<div class="grp">${SIMPLE.map(lb).join('')}</div>` : GROUPS().map((g) => `<div class="grp"><div class="gh" data-help="grp.${g.id}"><span>${g.icon}</span>${g.name}</div>${g.layers.map(lb).join('')}</div>`).join(''))
    + `<div class="grp opts"><label data-help="ctl.contours"><input type="checkbox" id="cCont" ${S.contours ? 'checked' : ''}> ${t('خطوط الارتفاع', 'Contours')}</label><label data-help="ctl.geo"><input type="checkbox" id="cGeo" ${S.geo ? 'checked' : ''}> 🪨 ${t('الوحدات الجيولوجية', 'Geologic units')} <button class="li" data-geocard title="${t('بطاقة الجيولوجيا', 'geology card')}">ⓘ</button></label><label data-help="ctl.gaps"><input type="checkbox" id="cGaps" ${S.gaps ? 'checked' : ''}> ▨ ${t('أظهر نقص البيانات', 'Show data gaps')}</label>${S.main === 'liq' || S.main === 'lifeP' ? seasonCtl() : ''}</div>`
    + (simple ? '' : `<div class="grp filt" data-help="ctl.filter"><div class="gh"><span>🔎</span>${t('مرشّح الشروط', 'Condition filter')}</div>${S.filter.map((c, i) => `<div class="fr"><select data-fl="${i}"><option value="">—</option>${Object.keys(L).filter((k) => !L[k].pseudo && !L[k].binary).map((k) => `<option value="${k}" ${c.id === k ? 'selected' : ''}>${L[k].name()}</option>`).join('')}</select><select data-fo="${i}"><option ${c.op === '>=' ? 'selected' : ''}>&gt;=</option><option ${c.op === '<' ? 'selected' : ''}>&lt;</option></select><input type="number" data-fv="${i}" value="${c.v}" step="any"></div>`).join('')}<button class="lb ${S.main === 'filter' ? 'on' : ''}" data-layer="filter"><i style="background:#35d07f"></i>${t('أرني أين تتحقق كلها', 'Show where all hold')}</button></div>`);
}
function seasonCtl() { const w = W(), sn = w.seasons[S.season]; return `<div class="sctl" data-help="ctl.season"><b>${t('الموسم', 'Season')}: Ls ${N(sn.Ls + '°')}</b><input type="range" id="cSeason" min="0" max="${w.seasons.length - 1}" step="1" value="${S.season}"><div class="seg">${Object.entries(LIQ_KIND()).map(([k, v]) => `<button class="${S.liq === k ? 'on' : ''}" data-liq="${k}">${v}</button>`).join('')}</div></div>`; }
function applyMain() {
  if (!S.main || !L[S.main]) { setMain(null); $('#legendW').hidden = true; M.paint = null; return; }
  const r = paint(S.main); M.paint = r; setMain(r, S.op[S.main] ?? 0.85); const el = $('#legendW'); el.hidden = false; el.innerHTML = legendHTML(S.main, r); if (WHYCOV()[S.main]) { const op = $('.op', el); op?.insertAdjacentHTML('beforebegin', `<button class="lnk why" data-lcard="${S.main}">❓ ${t('لماذا لا يغطي اللون كل الخريطة؟', 'Why does the colour not cover the whole map?')}</button>`); } draggable(el, 'legend'); el.classList.toggle('min', !!S.lgMin);
}
function setLayer(id, keep) { S.main = S.main === id && !keep ? null : id; S.iso = null; save(); applyMain(); rail(); status(); if (S.main && S.main !== 'filter' && (!S.sel || S.sel.kind === 'layer')) { S.sel = { kind: 'layer', id: S.main, back: S.sel?.back || null }; render(); $('#pane').scrollTop = 0; } else if (S.sel?.kind === 'layer' && !S.main) { S.sel = null; render(); } chooser(); }
X.setLayer2 = (id) => { S.main = id; S.iso = null; save(); applyMain(); rail(); };

// ---------- toolbar, draft bar, status line ----------
const TOOLS = () => [['pt', '📍', t('نقطة', 'Point')], ['area', '⬠', t('مساحة', 'Area')], ['route', '〰', t('صِل نقاطاً', 'Connect')], ['draw', '✏️', t('ارسم مساراً', 'Draw route')]];
function tools() {
  $('#mtools').innerHTML = TOOLS().map(([k, i, l]) => `<button class="tb ${S.tool === k ? 'on' : ''}" data-tool="${k}" data-help="tool.${k}"><span>${i}</span>${l}</button>`).join('') + `<i class="sep"></i><button class="tb" data-undo data-help="tool.undo"><span>↶</span>${t('تراجع', 'Undo')}</button><button class="tb" data-redo data-help="tool.redo"><span>↷</span>${t('إعادة', 'Redo')}</button><button class="tb" data-clear data-help="tool.clear"><span>🧹</span>${t('مسح', 'Clear')}</button>`; const b3 = $('#b3d'); if (b3) { b3.title = X.T3?.on ? t('عُد إلى الخريطة المسطحة', 'Back to the flat map') : t('اعرض الأرض مجسمة', 'Show the terrain in 3D'); b3.classList.toggle('on', !!X.T3?.on); }
  draggable($('#mtools'), 'tools'); setDrawMode(S.tool === 'draw'); T3D.setDrawing?.(S.tool !== 'pt'); dbar(); status();
}
function dbar() {
  const el = $('#dbar'), T = TG();
  if ((S.tool === 'area' || S.tool === 'draw') && S.draft.length) { const need = S.tool === 'area' ? 3 : 2; el.hidden = false; el.innerHTML = `${t('رؤوس', 'vertices')}: ${N(S.draft.length)} <button class="pri" data-dok ${S.draft.length < need ? 'disabled' : ''}>✓ ${S.tool === 'area' ? t('إنهاء المساحة', 'Finish area') : t('إنهاء المسار', 'Finish route')}</button><button data-dx>✕</button>`; }
  else if (S.tool === 'route') { el.hidden = false; el.innerHTML = S.rdraft.length ? `<b>${T.p}${ptById(S.rdraft[0])?.n} →</b> ${t('انقر الآن نقطة النهاية (نقطة موجودة أو أي مكان)', 'now click the end point (an existing point or anywhere)')} <button data-rx>✕</button>` : `${t('انقر نقطة البداية (نقطة موجودة أو أي مكان)', 'Click the start point (an existing point or anywhere)')} <button data-rx>✕</button>`; }
  else el.hidden = true;
}
function status() {
  const el = $('#status'); if (!el) return; const d3 = X.T3?.on;
  const s = S.trip ? t('الرحلة تعمل: ⏸ للإيقاف، ✕ للخروج', 'Traverse playing: ⏸ to pause, ✕ to exit')
    : S.tool === 'area' ? (S.draft.length ? t('ترسم مساحة: انقر الرؤوس، ثم ✓ أو نقرة مزدوجة للإنهاء', 'Drawing an area: click the corners, then ✓ or double-click to finish') : t('أداة المساحة: انقر أول رأس على الخريطة', 'Area tool: click the first corner on the map'))
    : S.tool === 'route' ? (S.rdraft.length ? t('صِل: انقر نقطة النهاية فيُحسب الطريق فوراً', 'Connect: click the end point and the route is planned at once') : t('صِل: انقر نقطة البداية ثم نقطة النهاية', 'Connect: click the start point, then the end point'))
    : S.tool === 'draw' ? (d3 ? t('ارسم مساراً: انقر الرؤوس على الأرض ثم ✓', 'Draw a route: click vertices on the ground, then ✓') : t('ارسم مساراً: اسحب بالإصبع أو الفأرة، أو انقر الرؤوس ثم ✓', 'Draw a route: drag with finger or mouse, or click vertices then ✓'))
    : t('انقر الخريطة لوضع نقطة · مرّر على أي عنصر لبطاقته المصغّرة · انقره للبطاقة الكاملة', 'Click the map to place a point · hover any object for its mini card · click it for the full card');
  el.textContent = s;
}

// ---------- history ----------
const H = { past: [], fut: [] };
const snap = () => JSON.stringify({ pts: S.pts, routes: S.routes.map(({ id, n, seq: q, verts, manual, W: w }) => ({ id, n, seq: q, verts, manual, W: w })), areas: S.areas });
function hist() { H.past.push(snap()); if (H.past.length > 60) H.past.shift(); H.fut = []; }
function restore(s) { const o = JSON.parse(s), old = Object.fromEntries(S.routes.map((r) => [r.id + JSON.stringify([r.seq, r.verts, r.W]), r.res])); S.pts = o.pts; S.areas = o.areas; S.routes = o.routes.map((r) => ({ ...r, res: old[r.id + JSON.stringify([r.seq, r.verts, r.W])] || null, busy: false, err: null })); X.asy = {}; SITES = {}; save(); if (S.sel && !selObj()) S.sel = null; drawAll(); for (const r of S.routes) if (!r.res) plan(r); render(); objs(); }
function undo() { if (!H.past.length) return; H.fut.push(snap()); restore(H.past.pop()); }
function redo() { if (!H.fut.length) return; H.past.push(snap()); restore(H.fut.pop()); }

// ---------- objects ----------
const ptById = (id) => S.pts.find((p) => p.id === id), rtById = (id) => S.routes.find((r) => r.id === id), arById = (id) => S.areas.find((a) => a.id === id);
const nextN = (arr) => (arr.reduce((m, p) => Math.max(m, p.n), 0) || 0) + 1, uid = (k) => k + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36);
const selObj = () => (!S.sel ? null : S.sel.kind === 'pt' ? ptById(S.sel.id) : S.sel.kind === 'route' ? rtById(S.sel.id) : S.sel.kind === 'area' ? arById(S.sel.id) : S.sel.kind === 'layer' ? L[S.sel.id] : null);
function addPoint(lat, lon, name) { hist(); const p = { id: uid('p'), n: nextN(S.pts), lat, lon, name: name || '' }; S.pts.push(p); S.tasks.pt = true; save(); return p; }
function delObj(kind, id) {
  hist(); if (kind === 'pt') { S.pts = S.pts.filter((p) => p.id !== id); delete X.asy[id]; for (const r of S.routes.slice()) if (!r.manual && r.seq.includes(id)) { r.seq = r.seq.filter((q) => q !== id); if (r.seq.length < 2) S.routes = S.routes.filter((x) => x !== r); else plan(r); } }
  else if (kind === 'route') S.routes = S.routes.filter((r) => r.id !== id); else if (kind === 'area') { S.areas = S.areas.filter((a) => a.id !== id); delete SITES[id]; }
  if (S.sel?.id === id) S.sel = null; save(); drawAll(); render(); objs();
}
function select(kind, id, fly) {
  S.sel = kind ? { kind, id } : null; if (kind) S.chKind = kind; if (kind === 'pt') pointAsync(ptById(id)); if (kind === 'area') S.focus = true; drawAll(); render(); objs(); $('#pane').scrollTop = 0;
  if (fly) flyObj(kind, id); if (kind === 'area') focusArea(arById(id));
}
function flyObj(kind, id) {
  const o = kind === 'pt' ? ptById(id) : kind === 'route' ? rtById(id) : arById(id); if (!o) return;
  const pts = kind === 'pt' ? [[o.lat, o.lon]] : kind === 'route' ? (o.res?.routes[0]?.path || (o.verts || o.seq.map((q) => { const p = ptById(q); return [p.lat, p.lon]; }))) : o.ring.map(([lo, la]) => [la, lo]);
  if (X.T3?.on) T3D.fit3D(pts); else if (kind === 'pt') flyTo(o.lat, o.lon); else fitLL(pts, 110, 14.5);
}
function focusArea(a) { if (!a) return; flyObj('area', a.id); if (S.online) T3D.detailFor?.(a.ring.map(([lo, la]) => [la, lo])); }
async function pointAsync(p) {
  if (!p) return; const key = `${p.lat.toFixed(5)},${p.lon.toFixed(5)},${S.season}`, a = (X.asy[p.id] ||= {}); if (a.key === key) return; a.key = key; a.th = null; a.joint = null;
  const sn = W().seasons[S.season], site = siteAt(p.lat, p.lon);
  const [th, joint] = await Promise.all([X.work('thermal', { site, ms: sn.ms }, null, t('حرارة النقطة', 'point temperature')), X.work('lifeJoint', { site, seasons: W().seasons.map((x) => ({ ms: x.ms, Ls: x.Ls })), k: S.season }, null, t('شروط الحياة', 'life conditions'))]);
  if (a.key !== key) return; a.th = th; a.joint = joint; if (S.sel?.kind === 'pt' && S.sel.id === p.id) render();
}
// area helper: bounds on the 200 m grid + point-in-polygon
function arInfo(a) { const ring = a.ring, lats = ring.map((q) => q[1]), lons = ring.map((q) => q[0]), cl = (v, m) => Math.max(0, Math.min(m, v)); return { ...a, km2: ringArea(ring), inRing: (lat, lon) => pip(lon, lat, ring), r0: cl(Math.floor(G.rowOf(Math.max(...lats))), G.h - 1), r1: cl(Math.ceil(G.rowOf(Math.min(...lats))), G.h - 1), c0: cl(Math.floor(G.colOf(Math.min(...lons))), G.w - 1), c1: cl(Math.ceil(G.colOf(Math.max(...lons))), G.w - 1) }; }
let SITES = {};
function areaSites(a) { const key = JSON.stringify(a.ring); if (SITES[a.id]?.key === key) return SITES[a.id].s; let s = []; try { if (X.res && X.commMap && X.hz) { const D = decide((la, lo) => pip(lo, la, a.ring)); s = D ? D.sites : []; } } catch { s = []; } SITES[a.id] = { key, s }; return s; }
function drawAll() {
  const T = TG(), sel = S.sel; drawPoints(S.pts, sel?.kind === 'pt' ? sel.id : null); drawRoutes(S.routes, sel?.kind === 'route' ? sel.id : null, T.r); drawAreas(S.areas, sel?.kind === 'area' ? sel.id : null, T.a, S.focus);
  const D = X.decision; drawSites(D ? D.sites.filter((s) => !S.pts.some((p) => Math.abs(p.lat - s.lat) + Math.abs(p.lon - s.lon) < 0.003)).map((s) => ({ lat: s.lat, lon: s.lon, rank: D.sites.indexOf(s), tag: s.tag[S.lang], tip: `${s.tag[S.lang]} · ${t('يفوز في', 'wins')} ${f(s.win / 10, 0)}% · ${t('انقر لإضافته نقطة', 'click to add as a point')}` })) : []);
  X.r3d?.(); tripBtn();
}
function finishDraft() {
  if (S.tool === 'area') { if (S.draft.length < 3) return; hist(); const ring = S.draft.map(([la, lo]) => [lo, la]); ring.push(ring[0]); const a = { id: uid('a'), n: nextN(S.areas), ring, name: '' }; S.areas.push(a); S.draft = []; drawDraft([]); S.tasks.area = true; save(); S.tool = 'pt'; tools(); select('area', a.id); }
  else if (S.tool === 'draw') { if (S.draft.length < 2) return; const v = S.draft.slice(); S.draft = []; drawDraft([]); newManual(v); }
}
// ---------- routes ----------
const roverR = () => { const o = {}; for (const k of ['m', 'eta', 'Ph', 'driveHours', 'duty']) if (S.rover[k] !== undefined) o[k] = S.rover[k]; return o; };
const roverA = () => ({ driveHours: S.rover.driveHours ?? ROVER_A.driveHours, duty: S.rover.duty ?? ROVER_A.duty });
function newRoute(seqIds) { hist(); const r = { id: uid('r'), n: nextN(S.routes), seq: seqIds, W: { ...S.W }, res: null }; S.routes.push(r); S.tasks.route = true; save(); S.tool = 'pt'; tools(); S.sel = { kind: 'route', id: r.id }; plan(r); return r; }
function newManual(verts) { const v = verts.filter(([la, lo]) => inside(la, lo)); if (v.length < 2) { toast(t('المسار خارج منطقة الدراسة.', 'The path is outside the study area.')); return; } hist(); const r = { id: uid('r'), n: nextN(S.routes), manual: true, verts: v, seq: [], W: { ...S.W }, res: null }; S.routes.push(r); S.tasks.route = true; save(); S.tool = 'pt'; tools(); S.sel = { kind: 'route', id: r.id }; plan(r); }
async function plan(r) {
  r.busy = true; r.err = null; if (S.sel?.id === r.id) render(); objs(); const tok = (r.tok = (r.tok || 0) + 1); let res;
  if (r.manual) res = await X.work('pathW', { verts: r.verts, W: r.W, R: roverR(), A: roverA() }, null, t('تحليل المسار', 'analysing the path'));
  else { const pts = r.seq.map(ptById).filter(Boolean); if (pts.length < 2) { r.busy = false; return; } res = await X.work('planW', { pts: pts.map((p) => ({ lat: p.lat, lon: p.lon })), W: r.W, R: roverR(), A: roverA() }, null, t('طريق العربة', 'rover route')); }
  if (tok !== r.tok) return; r.busy = false;
  if (!res?.ok) { r.res = null; r.err = res?.reason || 'error'; } else r.res = res;
  drawAll(); if (S.sel?.id === r.id) render(); objs();
}
let wTimer = null;
function setWeights(r, k, v) { const o = { ...r.W }; o[k] = v; const others = Object.keys(o).filter((q) => q !== k), rest = 1 - v, sumO = others.reduce((s, q) => s + o[q], 0); for (const q of others) o[q] = sumO > 0 ? o[q] / sumO * rest : rest / 2; r.W = o; S.W = { ...o }; save(); $$('[data-w]').forEach((el) => { const q = el.dataset.w; el.value = Math.round(r.W[q] * 100); el.nextElementSibling.textContent = Math.round(r.W[q] * 100) + '%'; }); clearTimeout(wTimer); wTimer = setTimeout(() => plan(r), 450); }
const EXT = { time: { wT: 0.9, wE: 0.05, wH: 0.05 }, energy: { wT: 0.05, wE: 0.9, wH: 0.05 }, safe: { wT: 0.05, wE: 0.05, wH: 0.9 } };
function adopt(r, key) { hist(); if (r.manual) { const a = r.verts[0], b = r.verts.at(-1), p1 = { id: uid('p'), n: nextN(S.pts), lat: a[0], lon: a[1], name: '' }; S.pts.push(p1); const p2 = { id: uid('p'), n: nextN(S.pts), lat: b[0], lon: b[1], name: '' }; S.pts.push(p2); r.manual = false; r.verts = null; r.seq = [p1.id, p2.id]; } r.W = { ...EXT[key] }; save(); plan(r); }

// ---------- trip playback ----------
function tripStart() {
  const r = S.sel?.kind === 'route' ? rtById(S.sel.id) : S.routes.find((q) => q.res), key = (S.sel?.kind === 'route' && S.sel.key) || 'user', u = r?.res?.routes.find((q) => q.key === key) || r?.res?.routes.find((q) => q.key === 'user'); if (!u) return; const d = derive(u);
  S.trip = { u, d, k: 0, play: true, speed: 1, pos: 0, T: u.T, dur: 30000, label: `${TG().r}${r.n}${key !== 'user' ? ' · ' + RKEY()[key] : ''}` }; const h = $('#hud'); h.dataset.sig = ''; h.hidden = false; app.classList.add('tripping'); tripBtn(); status(); setTimeout(() => M.map.updateSize(), 30); tripLoop(); if (X.T3?.on) T3D.chase?.(true);
}
function tripStop() { if (!S.trip) return; S.trip = null; $('#hud').hidden = true; app.classList.remove('tripping'); tripBtn(); drawRover(); T3D.chase?.(false); T3D.rover3d?.(); status(); }
function tripLoop() {
  const tr = S.trip; if (!tr) return; const now = performance.now(); if (tr.play) tr.pos = Math.min(1, tr.pos + (now - (tr.last ?? now)) / tr.dur * tr.speed); tr.last = now;
  const tt = tr.pos * tr.T, rows = tr.u.rows; let k = 0; while (k < rows.length - 1 && rows[k].T < tt) k++; tr.k = k;
  const q = rows[k], q0 = rows[Math.max(0, k - 1)], heading = Math.atan2((q.lon - q0.lon) * Math.cos(q.lat * Math.PI / 180), q.lat - q0.lat);
  drawRover(q.lat, q.lon, heading, rows.slice(0, k + 1).map((x) => [x.lat, x.lon])); if (!X.T3?.on) centerOn(q.lat, q.lon); else T3D.rover3d?.(q.lat, q.lon, heading);
  hudTrip(q, tt); if (tr.pos >= 1) tr.play = false; requestAnimationFrame(tripLoop);
}
function hudTrip(q, tt) {
  const tr = S.trip, d = tr.d, R = d.R, dh = d.dh, sol = Math.floor(tt / 3600 / dh), tSol = tt / 3600 - sol * dh, rows = tr.u.rows; let eSol = 0; for (let i = 0; i <= tr.k; i++) if (rows[i].T >= sol * dh * 3600) eSol += rows[i].E;
  const soc = Math.max(0, Math.min(100, 100 - (eSol / 3600 - R.mmrtgW * tSol) / R.battWh * 100)), so = SOIL()[q.ti < ROVER_A.sandTI ? 0 : q.ti < ROVER_A.looseTI ? 1 : q.ti < 600 ? 2 : 3], el = $('#hud'), sig = `${tr.play}|${tr.speed}`;
  if (el.dataset.sig !== sig || !el.firstChild) { el.dataset.sig = sig; el.innerHTML = `<div class="hl"><div class="hh"><b>🚙 ${t('مراقبة الرحلة', 'Traverse monitor')} ${tr.label}</b><button class="ib big2" data-tp>${tr.play ? '⏸' : '▶'}</button><button class="ib" data-tsp title="${t('السرعة', 'speed')}">×${tr.speed}</button><button class="ib" data-t3 title="${t('تابِعها في المجسم', 'follow in 3D')}">${X.T3?.on ? '2D' : '3D'}</button><button class="ib" data-tx>✕</button></div><div class="hg"></div><div class="hr"></div></div><div class="hp"><div class="hpw">${profile(tr.u, dh).replace('<svg class="ch', '<svg preserveAspectRatio="none" class="ch').replace(/<div class="chcap">.*?<\/div>/, '')}<i class="hcur"></i></div><input type="range" id="tScrub" min="0" max="1000" value="0"><small class="mut">${t('مقطع الارتفاع على طول الطريق: الخط الأصفر موقع العربة الآن. اسحب المؤشر للانتقال.', 'Elevation along the route: the yellow line is the rover now. Drag the slider to jump.')}</small></div>`; }
  $('.hg', el).innerHTML = `<div><small>${t('السول', 'Sol')}</small><b>${N(sol + 1)}</b><small>/ ${N(Math.ceil(d.sols))}</small></div><div><small>${t('المسافة', 'Distance')}</small><b>${N(f(q.D / 1000, 2))}</b><small>/ ${N(f(tr.u.D / 1000, 1) + ' km')}</small></div><div><small>${t('البطارية', 'Battery')}</small><b class="${soc < 30 ? 'warn' : ''}">${N(f(soc, 0) + '%')}</b><span class="bat"><i style="width:${soc}%"></i></span></div><div><small>${t('الارتفاع', 'Elevation')}</small><b>${N(f(q.z, 0))}</b><small>m</small></div>`;
  $('.hr', el).innerHTML = `<span>${t('الميل', 'slope')} <b>${N(f(Math.abs(q.th), 1) + '°')}</b> ${q.th > 0.5 ? '↗' : q.th < -0.5 ? '↘' : '→'}</span><span>${so}</span><span>${t('السرعة', 'speed')} <b>${N(f(q.v * 3600, 0) + ' m/h')}</b></span><span class="${q.p > 0.3 ? 'warn' : ''}">${t('احتمال عائق', 'obstacle')} <b>${N(f((q.p || 0) * 100, 0) + '%')}</b></span>`;
  const cur = $('.hcur', el); if (cur) cur.style.left = ((40 + q.D / tr.u.D * 332) / 380 * 100).toFixed(2) + '%';
  if (document.activeElement?.id !== 'tScrub') $('#tScrub', el).value = Math.round(tr.pos * 1000);
}
// the ▶ button on the map for the selected route
function tripBtn() { const el = $('#bTrip'); if (!el) return; const r = S.sel?.kind === 'route' ? rtById(S.sel.id) : null, ok = !!r?.res && !S.trip && !S.presenting; el.hidden = !ok; if (ok) el.innerHTML = `▶ ${t('راقب الرحلة على', 'Watch the traverse on')} ${TG().r}${r.n}${S.sel.key && S.sel.key !== 'user' ? ' · ' + RKEY()[S.sel.key] : ''}`; }

// ---------- hover: mini cards for objects, readout for the ground ----------
function mini(ft) {
  const k = ft.get('kind'), id = ft.get('id'), T = TG();
  if (k === 'pt') { const p = ptById(id); return p ? miniPoint(p, T.p) : null; }
  if (k === 'route') { const r = rtById(id); return r ? miniRoute(r, ft.get('key') || 'user', T.r) : null; }
  if (k === 'area') { const a = arById(id); return a ? miniArea(arInfo(a), T.a) : null; }
  return null;
}
function hover(lat, lon) {
  if (!inside(lat, lon) || S.presenting) return null; const out = [];
  if (S.main && L[S.main]) { const v = valueAt(S.main, lat, lon); out.push(`${L[S.main].name()}: <b>${v === v ? (L[S.main].binary ? '✓' : N(f(v, L[S.main].d) + ' ' + (L[S.main].unit || ''))) : t('لا قياس هنا', 'no measurement here')}</b>`); }
  out.push(`${t('الارتفاع', 'Elevation')}: <b>${N(f(dem4(lat, lon).v, 0) + ' m')}</b>`);
  if (S.sel?.kind === 'pt') { const p = ptById(S.sel.id); if (p) out.push(`${t('إلى', 'to')} ${TG().p}${p.n}: <b>${N(f(dist(lat, lon, p.lat, p.lon) / 1000, 2) + ' km')}</b> ${t('خط مستقيم', 'straight line')}`); }
  return out.join('<br>');
}
// nearest object to a ground position (used by the 3D view, where there are no map features)
X.nearObj = (lat, lon, tolM) => {
  let best = null, bd = tolM; const mk = (o) => ({ get: (k) => o[k] });
  for (const p of S.pts) { const d = dist(lat, lon, p.lat, p.lon); if (d < bd) { bd = d; best = mk({ kind: 'pt', id: p.id }); } } if (best) return best;
  for (const s of X.decision?.sites || []) if (dist(lat, lon, s.lat, s.lon) < tolM && !S.pts.some((p) => Math.abs(p.lat - s.lat) + Math.abs(p.lon - s.lon) < 0.003)) return mk({ kind: 'site', i: X.decision.sites.indexOf(s) });
  const near = (path) => { let m = Infinity; for (let i = 0; i < path.length; i += 1) { const d = dist(lat, lon, path[i][0], path[i][1]); if (d < m) m = d; } return m; };
  for (const r of S.routes) { if (!r.res || r.hidden) continue; for (const q of r.res.routes) { if (q.key !== 'user' && S.sel?.id !== r.id) continue; const d = near(q.path) - (q.key === 'user' ? 30 : 0); if (d < bd) { bd = d; best = mk({ kind: 'route', id: r.id, key: q.key }); } } } if (best) return best;
  for (const a of S.areas) { const ring = a.ring; for (let i = 0; i + 1 < ring.length; i++) { const n = 12; for (let k = 0; k <= n; k++) { const lo = ring[i][0] + (ring[i + 1][0] - ring[i][0]) * k / n, la = ring[i][1] + (ring[i + 1][1] - ring[i][1]) * k / n; if (dist(lat, lon, la, lo) < tolM) return mk({ kind: 'area', id: a.id }); } } }
  return null;
};
function onMapClick(lat, lon, ft) {
  if (S.trip || S.presenting) return; if (!inside(lat, lon)) { toast(t('خارج منطقة الدراسة (بيانات 200 م متاحة داخل المستطيل فقط).', 'Outside the study area (200 m data exist inside the box only).')); return; }
  const k = ft?.get('kind');
  if (S.tool === 'area' || S.tool === 'draw') { S.draft.push([lat, lon]); drawDraft(S.draft, S.tool === 'area'); X.r3d?.(); dbar(); status(); return; }
  if (S.tool === 'route') { let id = k === 'pt' ? ft.get('id') : null; if (!id) { const p = addPoint(lat, lon); id = p.id; drawAll(); } if (S.rdraft.at(-1) !== id) S.rdraft.push(id); if (S.rdraft.length >= 2) { const q = S.rdraft.slice(0, 2); S.rdraft = []; newRoute(q); return; } drawAll(); dbar(); status(); return; }
  if (k === 'pt') return select('pt', ft.get('id'));
  if (k === 'route' || k === 'risk') { const key = ft.get('key'); if (key && key !== 'user' && S.sel?.id === ft.get('id')) { adopt(rtById(ft.get('id')), key); return; } return select('route', ft.get('id')); }
  if (k === 'area') return select('area', ft.get('id'));
  if (k === 'site') { const s = X.decision.sites[ft.get('i')], p = addPoint(s.lat, s.lon, s.tag[S.lang]); return select('pt', p.id); }
  const p = addPoint(lat, lon); select('pt', p.id);
}

// ---------- objects window + query field ----------
function objs() {
  const el = $('#objW'); if (!el) return; const T = TG(), on = (k, id) => (S.sel?.kind === k && S.sel.id === id ? 'on' : '');
  const row = (k, o, col, tag, name, extra) => `<div class="orow ${on(k, o.id)}"><button class="oc" data-sel="${k}:${o.id}"><span class="chipn" style="background:${col}">${tag}${o.n}</span><span class="on">${name}</span>${extra ? `<small>${extra}</small>` : ''}</button><button class="ib" data-eye="${k}:${o.id}" title="${t('أظهر/أخفِ', 'show/hide')}">${o.hidden ? '◌' : '👁'}</button><button class="ib" data-delobj="${k}:${o.id}" title="${t('احذف', 'delete')}">✕</button></div>`;
  const body = S.pts.map((p) => row('pt', p, '#ffcc66', T.p, esc(p.name || ll(p.lat, p.lon, 2).replace(/<[^>]+>/g, '')))).join('')
    + S.routes.map((r) => { const u = r.res?.routes.find((q) => q.key === 'user'); return row('route', r, routeColor(r), T.r, r.manual ? '✏️ ' + t('مرسوم', 'drawn') : r.seq.map((id) => T.p + (ptById(id)?.n ?? '?')).join('→'), r.busy ? '⏳' : r.err ? '⛔' : u ? N(f(u.D / 1000, 1) + ' km') : ''); }).join('')
    + S.areas.map((a) => row('area', a, '#ffcc66', T.a, esc(a.name || t('مساحة', 'area')), N(f(ringArea(a.ring), 0) + ' km²'))).join('');
  const sr = S.sel?.kind === 'route' ? rtById(S.sel.id) : null;
  el.innerHTML = `<div class="oh"><b>${t('العناصر', 'Objects')}</b><input id="qf" placeholder="${T.p}1 · ${T.r}1 · ${T.a}1 ⏎" title="${t('اكتب الحرف والرقم ثم Enter لفتح البطاقة', 'type the letter and number, then Enter, to open the card')}" data-help="objs.q"><button class="ib" data-objmin>▾</button></div>
  <div class="ob">${body || `<div class="mut">${t('لا عناصر بعد: انقر الخريطة لوضع نقطة.', 'Nothing yet: click the map to place a point.')}</div>`}
  ${sr?.res ? `<div class="oalt">${t('بدائل', 'Options of')} ${T.r}${sr.n}: ${['time', 'energy', 'safe'].filter((k) => sr.res.routes.some((q) => q.key === k)).map((k) => `<span style="color:${ALT[k]}">▬ ${RKEY()[k]}</span>`).join(' ')}</div>` : ''}
  ${S.pts.length >= 2 ? `<button class="lnk" data-connect-all>〰 ${t('صِل كل النقاط بالترتيب', 'Connect all points in order')}</button>` : ''}${S.pts.length || S.areas.length ? `<button class="lnk" data-csv="geo">⬇ GeoJSON</button>` : ''}</div>`;
  draggable(el, 'objs'); el.classList.toggle('min', !!S.objMin); chooser();
}
function query(s) { const m = String(s).trim().match(/^([نمسPRApra])\s*(\d+)$/); if (!m) { toast(t('اكتب مثلاً: ن1 أو م2 أو س1', 'Type e.g. P1, R2 or A1')); return; } const c = m[1].toLowerCase(), n = +m[2], k = c === 'ن' || c === 'p' ? 'pt' : c === 'م' || c === 'r' ? 'route' : 'area', o = (k === 'pt' ? S.pts : k === 'route' ? S.routes : S.areas).find((x) => x.n === n); if (!o) { toast(t('لا يوجد عنصر بهذا الرقم.', 'No object with that number.')); return; } select(k, o.id, true); }

// ---------- «show me the card of …»: kind, then number/colour ----------
function chooser() {
  const el = $('#pch'); if (!el) return; const T = TG(), k = S.sel?.kind || S.chKind || 'pt'; S.chKind = k;
  const kinds = [['pt', '📍', t('نقطة', 'Point'), S.pts.length], ['route', '〰', t('مسار', 'Route'), S.routes.length], ['area', '⬠', t('مساحة', 'Area'), S.areas.length], ['layer', '🗺', t('طبقة الخريطة', 'Map layer'), 1]];
  const on = (kk, id) => (S.sel?.kind === kk && S.sel.id === id ? 'on' : '');
  const items = k === 'pt' ? S.pts.map((p) => `<button class="cc ${on('pt', p.id)}" data-sel="pt:${p.id}"><span class="chipn" style="background:#ffcc66">${T.p}${p.n}</span>${esc(p.name || '')}</button>`)
    : k === 'route' ? S.routes.map((r) => `<button class="cc ${on('route', r.id)}" data-sel="route:${r.id}"><span class="chipn" style="background:${routeColor(r)}">${T.r}${r.n}</span>${r.manual ? '✏️' : r.seq.map((id) => T.p + (ptById(id)?.n ?? '?')).join('→')}</button>`)
    : k === 'area' ? S.areas.map((a) => `<button class="cc ${on('area', a.id)}" data-sel="area:${a.id}"><span class="chipn" style="background:#ffcc66">${T.a}${a.n}</span>${esc(a.name || '')}</button>`)
    : (S.mode === 'simple' ? SIMPLE : Object.keys(L).filter((id) => !L[id].pseudo)).map((id) => `<button class="cc ${on('layer', id)}" data-lcard="${id}"><i class="sw" style="background:${chipCol(id, 3)}"></i>${L[id].name()}</button>`);
  const sr = k === 'route' && S.sel?.kind === 'route' ? rtById(S.sel.id) : null, opts = sr?.res ? `<div class="pchi alt"><span class="mut">${t('خيارات هذا المسار', 'Options of this route')}:</span>${sr.res.routes.map((q) => `<button class="cc ${(S.sel.key || 'user') === q.key ? 'on' : ''}" data-rkey="${q.key}"><i class="sw" style="background:${q.key === 'user' ? routeColor(sr) : ALT[q.key]}"></i>${q.key === 'user' ? `${T.r}${sr.n}` : RKEY()[q.key]}</button>`).join('')}</div>` : '';
  const empty = { pt: t('لا نقاط بعد: انقر الخريطة لوضع نقطة.', 'No points yet: click the map to place one.'), route: t('لا مسارات بعد: اختر أداة «صِل» وانقر نقطتين.', 'No routes yet: choose “Connect” and click two points.'), area: t('لا مساحات بعد: اختر أداة «مساحة» وانقر الرؤوس.', 'No areas yet: choose “Area” and click the corners.') }[k];
  el.innerHTML = `<div class="pchk"><b>${t('أرني بطاقة', 'Show the card of')}:</b>${kinds.map(([kk, ic, l, n]) => `<button class="${k === kk ? 'on' : ''}" data-chk="${kk}">${ic} ${l}${kk !== 'layer' ? ` <small>${N(n)}</small>` : ''}</button>`).join('')}<button class="ib pexp" data-pexp title="${t('وسّع البطاقة أو صغّرها', 'widen or narrow the card')}">${app.classList.contains('wide') ? '⤡' : '⤢'}</button></div><div class="pchi">${items.length ? items.join('') : `<span class="mut">${empty}</span>`}</div>${opts}`;
  const st = $('#steps'); if (st) { const cur = !S.sel ? 1 : 2; st.innerHTML = [[1, t('اختر مكاناً على الخريطة', 'Pick a place on the map')], [2, t('اقرأ بطاقته', 'Read its card')], [3, t('قرّر: ورقة القرار', 'Decide: decision sheet')]].map(([n, l]) => `<li class="${n === cur ? 'on' : n < cur ? 'done' : ''}" ${n === 3 ? 'data-dec' : ''}><em>${N(n)}</em>${l}</li>`).join(''); }
}
// ---------- the one-page decision sheet: measured outputs → go / review / no-go, each line with the data behind it ----------
function decisionSheet(ret) {
  const T = TG(), p = (S.sel?.kind === 'pt' && ptById(S.sel.id)) || S.pts[0], r = (S.sel?.kind === 'route' && rtById(S.sel.id)?.res && rtById(S.sel.id)) || S.routes.find((q) => q.res), a = (S.sel?.kind === 'area' && arById(S.sel.id)) || S.areas[0]; let all = [], html = '';
  const src = (M0, go) => { const tr = M0[go]; if (!tr) return ''; const c = [...new Set(tr.inp.filter((x) => x.src?.craft).map((x) => `${x.src.craft} (${x.src.inst})`))].slice(0, 3); return `${tag(KIND[go] || 'C')} ${c.length ? esc(c.join(' + ')) : t('حساب من بطاقات أخرى', 'computed from other cards')}`; };
  const rows = (d, s2) => `<table class="dt dsh">${d.map((x) => `<tr><td><i class="lt lt-${x.lvl}"></i></td><td><b>${x.k}</b></td><td>${x.txt}</td><td class="src">${s2(x)}</td></tr>`).join('')}</table>`;
  if (p) { const as = X.asy[p.id] || {}, M0 = pointAll(p.lat, p.lon, { th: as.th, joint: as.joint }), { d } = pointDecision(M0); all = all.concat(d); html += `<h4><span class="chipn" style="background:#ffcc66">${T.p}${p.n}</span> ${t('موقع القاعدة', 'Base site')}: ${esc(p.name || '')} <small class="mut">${ll(p.lat, p.lon, 3)}</small></h4>${rows(d, (x) => src(M0, x.go))}`; }
  if (r) { const u = r.res.routes.find((q) => q.key === 'user'), dc = routeDecision(u, derive(u), r.res.routes); all = all.concat(dc.x); html += `<h4><span class="chipn" style="background:${routeColor(r)}">${T.r}${r.n}</span> ${t('طريق العربة', 'Rover route')} <small class="mut">${N(f(u.D / 1000, 1) + ' km')}</small></h4>${rows(dc.x, () => `${tag('C')} MOLA+HRSC DEM · THEMIS · ${t('نموذج Perseverance', 'Perseverance model')}`)}${dc.advice ? `<div class="finding">${dc.advice}</div>` : ''}`; }
  if (a) { const ck = areaCheck(arInfo(a)); all = all.concat(ck.d); html += `<h4><span class="chipn" style="background:#ffcc66">${T.a}${a.n}</span> ${t('منطقة العمل', 'Work zone')} <small class="mut">${N(f(ringArea(a.ring), 0) + ' km²')}</small></h4>${rows(ck.d, () => `${tag('X')} ${t('إحصاء خلايا الطبقات داخل الحدود', 'layer-cell statistics inside the outline')}`)}`; }
  const nr = all.filter((x) => x.lvl === 'r').length, ny = all.filter((x) => x.lvl === 'y').length, v = !all.length ? ['y', t('ضع نقطة أولاً', 'Place a point first')] : nr ? ['r', t(`غير جاهز: ${nr} بند أحمر يجب حلّه`, `Not ready: ${nr} red item(s) must be resolved`)] : ny ? ['y', t(`صالح مع مراجعة: ${ny} بند أصفر`, `Go with review: ${ny} yellow item(s)`)] : ['g', t('صالح: كل البنود خضراء', 'Go: every item is green')];
  const out = `<h3>🧾 ${t('ورقة قرار البعثة', 'Mission decision sheet')}</h3><div class="verdict v-${v[0]}"><i class="lt lt-${v[0]}"></i><b>${v[1]}</b></div><p class="mut">${t('كل سطر: الإشارة، الرقم المقاس أو المحسوب، ثم نوع المعلومة والبيانات التي بُني عليها. الأخضر صالح، الأصفر يحتاج مراجعة، الأحمر مانع. التفاصيل الكاملة في بطاقة كل عنصر.', 'Each line: the light, the measured or computed number, then the kind of information and the data behind it. Green is go, yellow needs review, red blocks. Full details are in each object’s card.')}</p>${html || `<div class="mut">${t('لا عناصر بعد.', 'No objects yet.')}</div>`}<h4>⚠ ${t('ما لا تغطيه هذه الورقة', 'What this sheet does not cover')}</h4><ul class="lim"><li>${t('لا قياس مباشر للضغط أو الإشعاع أو الماء السائل في هيلاس: كلها محسوبة.', 'No direct measurement of pressure, radiation or liquid water in Hellas: all computed.')}</li><li>${t('الارتفاعات بدقة 200 م، والعواصف الترابية غير محسوبة.', 'Elevations are at 200 m, and dust storms are not modelled.')}</li></ul><div class="rowbtn"><button data-preport>🖨 ${t('اطبع التقرير العلمي الكامل', 'Print the full scientific report')}</button></div>`; if (ret) return out; dialog(out, 'wide sheet');
}
// ---------- geology card (USGS global geologic map units inside the study area) ----------
function geologyCard() {
  const U = assets.geology || [], n = { lNh: 0, eHv: 0 }; let tot = 0; for (let r = 0; r < G.h; r += 4) for (let c = 0; c < G.w; c += 4) { tot++; const la = G.latOf(r), lo = G.lonOf(c); for (const u of U) if (u.rings.some((q) => pip(lo, la, q))) { n[u.unit] = (n[u.unit] || 0) + 1; break; } }
  const D = { lNh: [t('وحدة المرتفعات، أواخر العصر النوخي', 'Late Noachian highland unit'), t('صخور قديمة جداً (نحو 3.7–3.8 مليار سنة) من زمن كان الماء السائل فيه أكثر وجوداً: أولوية للبحث عن آثار الحياة القديمة والمعادن المائية.', 'Very old rocks (about 3.7–3.8 billion years) from a time when liquid water was more common: a priority for ancient-life traces and hydrated minerals.')], eHv: [t('وحدة بركانية، أوائل العصر الهسبيري', 'Early Hesperian volcanic unit'), t('سهول حمم بازلتية (نحو 3.6–3.7 مليار سنة): أرض أصلب وأكثر استواء، والبازلت يحوي معادن حديد منها الماغنتيت.', 'Basaltic lava plains (about 3.6–3.7 billion years): harder, flatter ground, and basalt carries iron minerals including magnetite.')] };
  dialog(`<h3>🪨 ${t('بطاقة الطبقة: الوحدات الجيولوجية', 'Layer card: geologic units')}</h3>
  <h4><em class="num">①</em>${t('ما هي؟', 'What is it?')}</h4><div class="plain">${t('خريطة تقسم السطح إلى مناطق بحسب نوع الصخر وعمره، رسمها جيولوجيون من صور وارتفاعات المركبات المدارية. تجيب عن السؤال: ما نوع الأرض التي نقف عليها ومتى تكوّنت؟', 'A map dividing the surface into regions by rock type and age, drawn by geologists from orbiter images and elevations. It answers: what kind of ground are we on, and when did it form?')}</div>
  <h4><em class="num">②</em>${t('الوحدات داخل منطقتنا', 'Units inside our area')}</h4><table class="dt"><tr><th></th><th>${t('الرمز', 'Code')}</th><th>${t('الوحدة', 'Unit')}</th><th>${t('ماذا تعني للقرار', 'Meaning for the decision')}</th><th>${t('حصتها', 'Share')}</th></tr>${U.map((u) => `<tr><td><i class="sw" style="background:rgb(${GEOCOL[u.unit]})"></i></td><td class="v">${u.unit}</td><td>${D[u.unit]?.[0] || esc(u.desc)}</td><td>${D[u.unit]?.[1] || ''}</td><td class="v">${N(f((n[u.unit] || 0) / tot * 100, 0) + '%')}</td></tr>`).join('')}<tr><td></td><td class="v">—</td><td colspan="2">${t('خارج الوحدتين (وحدات أخرى لم نجهّزها)', 'outside the two units (other units not prepared)')}</td><td class="v">${N(f((tot - Object.values(n).reduce((a, b) => a + b, 0)) / tot * 100, 0) + '%')}</td></tr></table>
  <h4><em class="num">③</em>${t('البيانات المستخدمة', 'Data used')}</h4><table class="dt"><tr><td>${tag('P')}</td><td><a href="https://pubs.usgs.gov/sim/3292/" target="_blank" rel="noopener">USGS Scientific Investigations Map 3292</a>: Tanaka et al. 2014, ${t('الخريطة الجيولوجية العالمية للمريخ، مقياس 1:20,000,000، مبنية على بيانات MOLA و THEMIS و CTX (ناسا) و HRSC (وكالة الفضاء الأوروبية). أخذنا حدود الوحدتين كما هي وقصصناها على منطقتنا.', 'the global geologic map of Mars at 1:20,000,000, built on MOLA, THEMIS and CTX (NASA) and HRSC (ESA) data. We took the two unit outlines as is and clipped them to our area.')}</td></tr></table>
  <h4><em class="num">④</em>${t('أين تدخل في حساباتنا (التقاطع)', 'Where it enters our computations (the crossing)')}</h4><table class="dt"><tr><td>→ ${t('مؤشر الماغنتيت', 'Magnetite indicator')}</td><td>${tag('X')} ${t('الوحدة البركانية ترفع المؤشر لأن البازلت يحوي الماغنتيت.', 'The volcanic unit raises the indicator because basalt carries magnetite.')}</td></tr><tr><td>→ ${t('مؤشر الحياة القديمة', 'Ancient-life index')}</td><td>${tag('X')} ${t('عمر الصخر سياق للتفسير؛ لا يدخل رقمياً في المؤشر.', 'Rock age is context for interpretation; it does not enter the index numerically.')}</td></tr></table>
  <h4><em class="num">⑤</em>${t('الثقة وما ينقصنا', 'Confidence and gaps')}</h4><ul class="ver"><li class="ok">✅ ${t('خريطة منشورة ومحكّمة من هيئة المساحة الجيولوجية الأمريكية.', 'A published, peer-reviewed map from the US Geological Survey.')}</li><li class="no">⚠️ ${t('مقياسها عالمي: حدود الوحدات تقريبية ببضعة كيلومترات، ولا تُظهر التفاصيل المحلية. لا عيّنات صخرية من هيلاس.', 'It is a global-scale map: unit boundaries are approximate to a few kilometres and local detail is not shown. No rock samples exist from Hellas.')}</li></ul>`, 'wide');
}
// ---------- panel ----------
const MODELS = { terrain: mTerrain, atm: mAtm, ice: mIce, hyd: mHyd, liq: mLiq, fe: mFe, mag: mMag, lifeA: (a, b) => mLife(a, b, 'ancient'), lifeP: (a, b) => mLife(a, b, 'present'), comm: mComm };
const openSet = () => new Set($$('#pane details[open]').map((d) => d.dataset.tr).filter(Boolean));
function render() {
  if (!$('#pane')) return; const keep = openSet(), sc = $('#pane').scrollTop, sel = S.sel, T = TG(); let html = '';
  if (S.open) keep.add(S.open);
  if (!sel || !selObj()) { S.sel = null; html = overview(); }
  else if (sel.kind === 'pt') { const p = ptById(sel.id), a = X.asy[p.id] || {}; html = pointHTML(p, pointAll(p.lat, p.lon, { th: a.th, joint: a.joint }), a, S.pts.filter((q) => q.id !== p.id), keep, T.p, dist); }
  else if (sel.kind === 'area') { const a = arInfo(arById(sel.id)); html = areaHTML(a, areaSites(a), T.a, T.p); }
  else if (sel.kind === 'route') { const r = rtById(sel.id); html = r.busy ? `<div class="mut pad">⏳ ${t('نحسب الطريق وبدائله…', 'Planning the route and its options…')}</div>` : r.err ? `<div class="warnbox">${t('لا يوجد طريق ممكن: ميل أشد من 30° يقطع كل الطرق، أو نقطة خارج المنطقة. حرّك إحدى النقاط.', 'No route possible: slopes above 30° block every path, or a point is outside the area. Move one of the points.')}</div>` : r.res ? (() => { const nm = r.manual ? t('مسار مرسوم باليد', 'Hand-drawn route') : r.seq.map((id) => T.p + (ptById(id)?.n ?? '?')).join(' → '), key = sel.key && r.res.routes.some((q) => q.key === sel.key) ? sel.key : 'user'; if (key === 'user') return routeHTML(r, T.r, T.p, nm); const alt = r.res.routes.find((q) => q.key === key); return routeHTML({ ...r, viewCol: ALT[key], manual: false, altOf: key, res: { ...r.res, routes: [{ ...alt, key: 'user' }] } }, T.r, T.p, `${nm} · ${RKEY()[key]}`); })() : ''; }
  else if (sel.kind === 'layer') html = `<button class="lnk back" data-back>← ${t('رجوع', 'Back')}</button>` + lcardPane(sel.id);
  S.rendering = true; $('#pane').innerHTML = html; for (const d of $$('#pane details')) if (keep.has(d.dataset.tr)) d.open = true; if (S.mode === 'full') for (const d of $$('#pane details.trace')) if (!S.closed.has(d.dataset.tr)) d.open = true; for (const d of $$('#pane details.trace')) d.dataset.tab = S.ttab[d.dataset.tr] ?? 0; for (const b2 of $$('#pane [data-ttab]')) b2.classList.toggle('on', b2.dataset.ttab === b2.closest('details.trace').dataset.tab); markTerms($('#pane')); setTimeout(() => (S.rendering = false), 0); chooser();
  if (S.open) { const el = $(`#pane details[data-tr="${S.open}"]`); if (el) { el.open = true; el.scrollIntoView({ block: 'start' }); } S.open = null; } else $('#pane').scrollTop = sc;
}
X.render = render;
function overview() {
  const D = X.decision, tk = S.tasks, done = tk.pt && tk.route && tk.area, li = (k, txt) => `<li class="${tk[k] ? 'done' : ''}">${tk[k] ? '✅' : '⬜'} ${txt}</li>`;
  return `<div class="intro"><h2>${t('ابدأ من هنا', 'Start here')}</h2><p>${t('هذه أداة لتصميم بعثة في أعمق مكان على المريخ. كل رقم فيها معه مصدره وطريقة حسابه.', 'A tool to design a mission in the deepest place on Mars. Every number carries its source and derivation.')}</p>
  ${done ? '' : `<ul class="tasks">${li('pt', t('<b>ضع نقطة</b>: انقر أي مكان على الخريطة لتعرف كل شيء عنه.', '<b>Place a point</b>: click anywhere on the map to learn everything about it.'))}${li('route', t('<b>صِل نقطتين</b>: أداة «صِل» تقترح أفضل طريق للعربة، أو «ارسم مساراً» بيدك.', '<b>Connect two points</b>: “Connect” suggests the best rover route, or “Draw route” by hand.'))}${li('area', t('<b>ارسم مساحة</b>: لتعرف هل تصلح منطقة عمل للبعثة.', '<b>Draw an area</b>: to see whether it suits a mission work zone.'))}</ul>`}
  <p class="mut">${t('مرّر على أي عنصر لبطاقته المصغّرة، وانقره للبطاقة الكاملة. اضغط مطولاً أو بالزر الأيمن على أي زر أو عنوان لشرحه.', 'Hover any object for its mini card, click it for the full card. Long-press or right-click any button or title for an explanation.')}</p></div>
  ${D ? `<div class="intro"><h3>${t('اقتراح أولي لموقع القاعدة', 'First suggestion for the base site')}</h3><p>${t(`من ${D.n} موقعاً مستوياً وآمناً، قارنّا 4 أهداف (العلم، الأمان، الاستدامة، الاتصال) بـ 1000 توزيع أوزان عشوائي.`, `From ${D.n} flat, safe candidates we compared 4 objectives (science, safety, sustainability, comms) under 1000 random weightings.`)}</p><div class="chips">${D.sites.map((s, i) => `<button data-addsite="${i}">◆ ${s.tag[S.lang]}: ${t('يفوز', 'wins')} ${N(f(s.win / 10, 0) + '%')}</button>`).join('')}</div><small class="mut">${t('انقر موقعاً لإضافته نقطة.', 'Click a site to add it as a point.')}</small></div>` : ''}`;
}
function lcardPane(id) { const p = S.pts[0], c = p ? [p.lat, p.lon] : [-38.478, 87.907], k = L[id].model, a = p ? X.asy[p.id] || {} : {}; if (!k) return ''; const tr = k === 'liq' ? mLiq(c[0], c[1], a.th) : MODELS[k](c[0], c[1]); return layerCard(id, tr, S.main === id ? M.paint : paint(id)); }

// ---------- dialogs ----------
function dialog(html, cls = '') { const d = $('#dlg'); d.hidden = false; d.innerHTML = `<div class="dlgb ${cls}"><button class="ib dlgx" data-dlgx>✕</button>${html}</div>`; }
function assumptions() {
  const R = { ...ROVER19, ...roverR() }, A = roverA(), w = W();
  const row = (k, l, v, min, max, st, u, src) => `<label class="asr"><span>${l}<small>${src}</small></span><input type="number" data-asm="${k}" value="${v}" min="${min}" max="${max}" step="${st}"><em>${u}</em></label>`;
  dialog(`<h3>⚙ ${t('الافتراضات', 'Assumptions')}</h3><p class="mut">${t('كل ما ليس قياساً مباشراً تجده هنا ويمكنك تغييره؛ تُعاد الحسابات فوراً.', 'Everything that is not a direct measurement is here and can be changed; everything recomputes at once.')}</p>
  <h4>${t('العربة (المرجع: Perseverance)', 'Rover (reference: Perseverance)')}</h4>${row('m', t('الكتلة', 'Mass'), R.m, 200, 5000, 1, 'kg', t('منشور: 1025', 'published: 1025'))}${row('eta', t('كفاءة نقل الحركة', 'Drivetrain efficiency'), R.eta, 0.1, 0.95, 0.05, '', t('افتراض', 'assumption'))}${row('Ph', t('قدرة الأجهزة أثناء القيادة', 'Avionics power while driving'), R.Ph, 0, 600, 10, 'W', t('افتراض', 'assumption'))}${row('driveHours', t('ساعات القيادة في السول', 'Drive hours per sol'), A.driveHours, 0.5, 12, 0.5, 'h', t('افتراض عملياتي', 'operations assumption'))}${row('duty', t('نسبة وقت الحركة الفعلي', 'Moving share of drive time'), A.duty, 0.1, 1, 0.05, '', t('افتراض', 'assumption'))}
  <div class="mut">${t('مقاومة التدحرج حسب التربة (رمل / رخوة / متماسكة / صخر)', 'Rolling resistance by soil (sand / loose / firm / rock)')}: ${N(CRR.join(' / '))}</div>
  <h4>${t('البيئة', 'Environment')}</h4>${row('solar', t('تعديل النشاط الشمسي للأشعة الكونية Φ', 'Solar modulation Φ'), S.solar, 300, 1000, 10, 'MV', t('رُصد 400–700 في غيل', '400–700 observed at Gale'))}
  <label class="asr"><span>${t('الموسم (للماء والحياة الحالية)', 'Season (water, present life)')}</span><select data-asm="season">${w.seasons.map((s, i) => `<option value="${i}" ${i === S.season ? 'selected' : ''}>Ls ${s.Ls}°</option>`).join('')}</select></label>
  <button class="lnk" data-asmreset>↺ ${t('استعد القيم الافتراضية', 'Restore defaults')}</button>`);
}
const PAPERS = [['Guo et al. 2018, JGR Planets: dose vs. atmospheric depth (RAD)', 'https://arxiv.org/abs/1712.06987'], ['Hassler et al. 2014, Science: Mars surface radiation (RAD)', 'https://doi.org/10.1126/science.1244797'], ['Christensen et al. 2001, JGR: global hematite (TES)', 'https://doi.org/10.1029/2000JE001415'], ['Acuña et al. 1999, Science: crustal magnetisation (MGS)', 'https://doi.org/10.1126/science.284.5415.790'], ['Golombek & Rapp 1997, JGR: rock size–frequency', 'https://doi.org/10.1029/96JE03319'], ['Morgan et al. 2021, Nature Astronomy: SWIM', 'https://doi.org/10.1038/s41550-020-01290-z'], ['Carter et al. 2013, JGR Planets: hydrated minerals', 'https://doi.org/10.1029/2012JE004145'], ['Ody et al. 2012, JGR: OMEGA global maps', 'https://doi.org/10.1029/2012JE004117']];
const HOSTS = { dem: 'https://astrogeology.usgs.gov/search/map/mars_mgs_mola_mex_hrsc_blended_dem_global_200m', ti: 'https://astrogeology.usgs.gov/search?pmi-target=mars', swim: 'https://swim.psi.edu/', omega: 'https://archives.esac.esa.int/psa/ftp/MARS-EXPRESS/OMEGA/MEX-M-OMEGA-5-DDR-GLOBAL-MAPS-V1.0/', carter: 'https://archives.esac.esa.int/psa/ftp/MARS-EXPRESS/OMEGA/MEX-M-OMEGA-5-DDR-GLOBAL-MAPS-V1.0/', geo: 'https://pubs.usgs.gov/sim/3292/', rad: 'https://doi.org/10.1126/science.1244797' };
function dataPage(ret) {
  const use = { dem: t('الارتفاع، الميل، الضغط، الجرعة، المجسم', 'elevation, slope, pressure, dose, 3D'), ti: t('الصخور، الرمل، حرارة السطح، الماء السائل', 'rocks, sand, surface temperature, liquid water'), swim: t('الجليد', 'ice'), omega: t('أكسدة الحديد، مؤشر الماغنتيت، تغطية المعادن المائية', 'iron oxidation, magnetite indicator, hydrated coverage'), carter: t('رصود المعادن المائية', 'hydrated-mineral detections'), geo: t('نوع الصخر (مؤشر الماغنتيت)', 'rock type (magnetite indicator)'), rad: t('معايرة جرعة الإشعاع', 'radiation dose calibration') };
  const rows = Object.entries(SRC).map(([k, fn]) => { const s = fn(); return `<tr><td><b>${esc(s.craft)}</b><br><small>${esc(s.inst)}</small></td><td>${esc(s.agency)}</td><td><a href="${HOSTS[k]}" target="_blank" rel="noopener">${esc(s.product)}</a><br><small>${esc(s.ref)}</small></td><td class="v">${N(esc(s.res))}</td><td>${use[k]}</td></tr>`; }).join('') + `<tr><td><b>Mars Reconnaissance Orbiter</b><br><small>${t('كاميرا CTX', 'CTX camera')}</small></td><td>NASA/JPL · MSSS</td><td><a href="https://murray-lab.caltech.edu/CTX/" target="_blank" rel="noopener">${t('فسيفساء CTX العالمية 5 م (Caltech Murray Lab)', 'global CTX mosaic 5 m (Caltech Murray Lab)')}</a></td><td class="v">${N('5 m')}</td><td>${t('صورة السطح في الخريطة والمجسم', 'surface image of the map and 3D')}</td></tr>`;
  const PG = pAt(-4501), V1 = pAt(-3627), V2 = pAt(-4505), v0 = ROVER19.vTop * ROVER19.duty * 3600 * 0.981;
  const chk = [[t('الضغط عند كيوريوسيتي (غيل، −4501 م)', 'Pressure at Curiosity (Gale, −4501 m)'), `${f(PG, 0)} Pa`, t('REMS قاس نحو 730–925 باسكال خلال السنة', 'REMS measured about 730–925 Pa over the year'), PG >= 730 && PG <= 925], [t('الضغط عند فايكنغ 1 (−3627 م)', 'Pressure at Viking 1 (−3627 m)'), `${f(V1, 0)} Pa`, t('قاس نحو 690–900 باسكال', 'measured about 690–900 Pa'), V1 >= 690 && V1 <= 900], [t('الضغط عند فايكنغ 2 (−4505 م)', 'Pressure at Viking 2 (−4505 m)'), `${f(V2, 0)} Pa`, t('قاس نحو 740–1010 باسكال', 'measured about 740–1010 Pa'), V2 >= 740 && V2 <= 1010], [t('الجرعة عند غيل', 'Dose at Gale'), '210 µGy/day', t('مطابقة لقياس RAD لأنها نقطة المعايرة (ليست تحققاً مستقلاً)', 'equals the RAD measurement because it is the calibration point (not an independent check)'), null], [t('مسافة القيادة في السول على أرض مستوية', 'Drive distance per sol on flat ground'), `${f(v0 * ROVER_A.driveHours, 0)} m`, t('الرقم القياسي لبرسفيرنس نحو 348 م في سول واحد: نموذجنا يمثل أفضل الأيام لا المتوسط', 'Perseverance’s record is about 348 m in one sol: our model represents the best days, not the average'), null], [t('درجة غليان الماء عند 1000 باسكال', 'Boiling point of water at 1000 Pa'), '7.0 °C', t('جداول البخار: 6.97 °م', 'steam tables: 6.97 °C'), true]];
  const out = `<h3>🛰 ${t('بيانات ناسا والوكالات المستخدمة', 'NASA and agency data used')}</h3><div class="tscroll big"><table class="dt"><tr><th>${t('المركبة والجهاز', 'Spacecraft and instrument')}</th><th>${t('الوكالة', 'Agency')}</th><th>${t('المنتج والمصدر', 'Product and source')}</th><th>${t('الدقة', 'Res.')}</th><th>${t('ماذا أخذنا منه', 'What we took')}</th></tr>${rows}</table></div>
  <h3>✅ ${t('التحقق: نماذجنا مقابل قياسات حقيقية', 'Checks: our models against real measurements')}</h3><table class="dt"><tr><th>${t('الكمية', 'Quantity')}</th><th>${t('نموذجنا', 'Our model')}</th><th>${t('القياس', 'Measurement')}</th><th></th></tr>${chk.map(([a, b, c, ok]) => `<tr><td>${a}</td><td class="v">${N(b)}</td><td>${c}</td><td>${ok === null ? 'ℹ️' : ok ? '✅' : '⚠️'}</td></tr>`).join('')}</table><div class="mut">${t('مديات القياس من الأدبيات المنشورة وهي تقريبية؛ نموذج الضغط يعطي المتوسط السنوي.', 'Measured ranges are approximate values from the literature; the pressure model gives the annual mean.')}</div>
  <h3>⚠ ${t('ما لا تعرفه الأداة', 'What the tool does not know')}</h3><ul class="lim"><li>${t('طيف OMEGA يغطي نحو 15% فقط من المنطقة: المعادن المائية وأكاسيد الحديد غير محسومة في الباقي.', 'OMEGA spectra cover only about 15% of the area: hydrated minerals and iron oxides are undecided elsewhere.')}</li><li>${t('لا قياس مباشر للضغط أو الإشعاع أو الماء السائل في هيلاس: كلها محسوبة.', 'No direct measurement of pressure, radiation or liquid water in Hellas: all computed.')}</li><li>${t('الماغنتيت مؤشر غير مباشر. مؤشرا الحياة ترتيب لا احتمال.', 'Magnetite is an indirect indicator. The life indices are rankings, not probabilities.')}</li><li>${t('الارتفاعات بدقة 200 م: الصخور والمنحدرات الأصغر مقدّرة إحصائياً.', 'Elevations are at 200 m: smaller rocks and slopes are statistical estimates.')}</li><li>${t('العواصف الترابية (وهيلاس من منابعها) غير محسوبة.', 'Dust storms (Hellas is one of their sources) are not modelled.')}</li></ul>
  <h3>📚 ${t('الدراسات', 'Papers')}</h3><ul class="refs2">${PAPERS.map(([a, u]) => `<li><a href="${u}" target="_blank" rel="noopener">${esc(a)}</a></li>`).join('')}</ul><p class="mut">${t('الأدوات: OpenLayers 10 (BSD-2)، three.js r169 (MIT)، KaTeX (MIT)، fflate (MIT). كل الحسابات تجري في متصفحك.', 'Tools: OpenLayers 10 (BSD-2), three.js r169 (MIT), KaTeX (MIT), fflate (MIT). All computation runs in your browser.')}</p>`; if (ret) return out; dialog(out, 'wide');
}

// ---------- exports (only when asked) ----------
function csvOut(kind) {
  const q = (v) => (typeof v === 'string' ? `"${v.replace(/"/g, '""').replace(/<[^>]+>/g, '')}"` : v === undefined || v === null || !(v === v) ? '' : v), T = TG();
  if (kind === 'pts') { const rows = []; let head = null; for (const p of S.pts) { const a = X.asy[p.id] || {}, M0 = pointAll(p.lat, p.lon, { th: a.th, joint: a.joint }), cols = Object.values(M0).flatMap((tr) => tr.out.filter((o) => !o.txt).map((o) => [`${tr.id}: ${o.l.replace(/<[^>]+>/g, '')} [${o.u || ''}]`, o.v])); head ||= ['id', 'name', 'lat', 'lon', 'elevation_m', ...cols.map((c) => c[0])]; rows.push([T.p + p.n, p.name, p.lat.toFixed(5), p.lon.toFixed(5), dem4(p.lat, p.lon).v.toFixed(0), ...cols.map((c) => (c[1] === c[1] && c[1] !== undefined ? +Number(c[1]).toPrecision(5) : ''))]); } if (!rows.length) return; download('HELLAS_points.csv', '﻿' + [head, ...rows].map((r) => r.map(q).join(',')).join('\n'), 'text/csv'); }
  else if (kind === 'route') { const r = rtById(S.sel?.id); const u = r?.res?.routes.find((x) => x.key === 'user'); if (!u) return; download(`HELLAS_route_${T.r}${r.n}.csv`, '﻿' + [['lat', 'lon', 'distance_m', 'elevation_m', 'slope_deg', 'speed_m_per_h', 'time_s', 'traction_J', 'total_energy_J', 'obstacle_rate', 'obstacle_chance', 'thermal_inertia', 'blocked'], ...u.rows.map((x) => [x.lat.toFixed(5), x.lon.toFixed(5), x.D.toFixed(0), x.z.toFixed(0), x.th.toFixed(2), (x.v * 3600).toFixed(0), x.T.toFixed(0), x.Et.toFixed(0), x.E.toFixed(0), x.lam.toFixed(4), (x.p || 0).toFixed(3), (x.ti || 0).toFixed(0), x.blocked ? 1 : 0])].map((x) => x.join(',')).join('\n'), 'text/csv'); }
  else if (kind === 'area') { const a = arById(S.sel?.id); if (!a) return; const ai = arInfo(a), rows = [['layer', 'unit', 'cells', 'coverage', 'min', 'p10', 'median', 'p90', 'max', 'class1', 'class2', 'class3', 'class4', 'class5']]; import('./lay20.js').then(({ stats }) => { for (const id of Object.keys(L)) { if (L[id].pseudo) continue; const s = stats(id, ai.inRing); if (!s?.n) continue; rows.push([L[id].name(), L[id].unit, s.n, s.cover.toFixed(3), s.min, s.p10, s.med, s.p90, s.max, ...s.cls.map((c) => c.toFixed(3))]); } download(`HELLAS_area_${T.a}${a.n}.csv`, '﻿' + rows.map((r) => r.map(q).join(',')).join('\n'), 'text/csv'); }); }
  else if (kind === 'geo') { const feats = [...S.pts.map((p) => ({ type: 'Feature', properties: { id: T.p + p.n, name: p.name, elevation_m: Math.round(dem4(p.lat, p.lon).v) }, geometry: { type: 'Point', coordinates: [p.lon, p.lat] } })), ...S.routes.filter((r) => r.res).map((r) => { const u = r.res.routes.find((x) => x.key === 'user'); return { type: 'Feature', properties: { id: T.r + r.n, manual: !!r.manual, distance_m: Math.round(u.D), sols: +derive(u).sols.toFixed(1), expected_obstacles: +u.L.toFixed(2) }, geometry: { type: 'LineString', coordinates: u.path.map(([la, lo]) => [lo, la]) } }; }), ...S.areas.map((a) => ({ type: 'Feature', properties: { id: T.a + a.n, name: a.name, km2: Math.round(ringArea(a.ring)) }, geometry: { type: 'Polygon', coordinates: [a.ring] } }))]; download('HELLAS_objects.geojson', JSON.stringify({ type: 'FeatureCollection', crs_note: 'Mars 2000 planetocentric, east-positive longitude', features: feats }, null, 1), 'application/geo+json'); }
}
async function reportBody() {
  let png = null; const key = S.main && L[S.main] && M.paint ? { title: L[S.main].name(), rtl: S.lang === 'ar', chips: (L[S.main].binary ? [1] : [0, 1, 2, 3, 4]).map((k) => [chipCol(S.main, k), `${labels(S.main)[k]}${L[S.main].unit && !L[S.main].binary && (k === 0 || k === 4) ? '' : ''}`]) } : null;
  try { png = X.T3?.on ? T3D.snapshot() : (await Promise.race([exportPNG(t('خريطة البعثة: شرق هيلاس', 'Mission map: eastern Hellas'), ['DexLab · NASA Space Apps 2026'], key), new Promise((r) => setTimeout(() => r({ url: null }), 5000))])).url; } catch { png = null; }
  const T = TG(), parts = [], all = new Set(['terrain', 'atm', 'ice', 'hyd', 'liq', 'fe', 'mag', 'lifeA', 'lifeP', 'comm']);
  for (const p of S.pts) { const a = X.asy[p.id] || {}; parts.push(`<section>${pointHTML(p, pointAll(p.lat, p.lon, { th: a.th, joint: a.joint }), a, S.pts.filter((q) => q.id !== p.id), all, T.p, dist)}</section>`); }
  for (const r of S.routes) if (r.res) parts.push(`<section>${routeHTML(r, T.r, T.p, r.manual ? t('مسار مرسوم باليد', 'Hand-drawn route') : r.seq.map((id) => T.p + (ptById(id)?.n ?? '?')).join(' → '))}</section>`);
  for (const a of S.areas) { const ai = arInfo(a); parts.push(`<section>${areaHTML(ai, areaSites(ai), T.a, T.p)}</section>`); }
  if (S.main && L[S.main] && !L[S.main].pseudo) parts.push(`<section>${lcardPane(S.main)}</section>`);
  const body = parts.join('').replace(/<details /g, '<details open ').replace(/<button[^>]*>.*?<\/button>/g, '').replace(/<input[^>]*class="pname"[^>]*value="([^"]*)"[^>]*>/g, '<b class="ft">$1</b>').replace(/<div class="wctl".*?<\/div><\/div>/g, '');
  return { png, body: body.replace(/ data-tab="\d"/g, '').replace(/<div class="ttabs">.*?<\/div>/g, '') };
}
const AI_NOTE = () => t('بُنيت هذه الأداة بمساعدة نموذج ذكاء اصطناعي (Claude من Anthropic) في كتابة الشيفرة وصياغة النصوص، بتوجيه ومراجعة فريق DexLab. البيانات العلمية مأخوذة من مصادرها المذكورة أعلاه ولم يولّدها الذكاء الاصطناعي. لا تحتوي الأداة على صور أو فيديو مولّدة بالذكاء الاصطناعي.', 'This tool was built with the assistance of an AI model (Claude by Anthropic) for writing code and drafting text, directed and reviewed by the DexLab team. The scientific data come from the sources listed above and were not AI-generated. The tool contains no AI-generated images or video.');
async function reportHTML() {
  const { png, body } = await reportBody(), T = TG(), toc = [t('الخريطة وورقة القرار', 'Map and decision sheet'), ...S.pts.map((p) => `${t('بطاقة النقطة', 'Point card')} ${T.p}${p.n}${p.name ? ': ' + esc(p.name) : ''}`), ...S.routes.filter((r) => r.res).map((r) => `${t('بطاقة المسار', 'Route card')} ${T.r}${r.n}`), ...S.areas.map((a) => `${t('بطاقة المساحة', 'Area card')} ${T.a}${a.n}`), ...(S.main && L[S.main] && !L[S.main].pseudo ? [`${t('بطاقة الطبقة', 'Layer card')}: ${L[S.main].name()}`] : []), t('البيانات المستخدمة ومصادرها، والتحقق، وما لا تعرفه الأداة', 'Data used and sources, checks, and what the tool does not know'), t('الإفصاح عن استخدام الذكاء الاصطناعي', 'AI use disclosure')];
  return `<div class="rh"><div><h1>HELLAS RECON · ${t('التقرير العلمي للبعثة', 'Mission scientific report')}</h1><div class="rm">DexLab · NASA Space Apps 2026 · Interplanetary Survival Guide: Martian Map · ${N(new Date().toISOString().slice(0, 10))}</div></div></div>
  ${png ? `<img class="rmap" src="${png}">` : `<div class="mut">${t('تعذّر التقاط صورة الخريطة.', 'The map image could not be captured.')}</div>`}
  <div class="toc"><b>${t('محتويات التقرير', 'Contents')}</b><ol>${toc.map((x) => `<li>${x}</li>`).join('')}</ol></div>
  <section class="first">${decisionSheet(true).replace(/<div class="rowbtn">.*?<\/div>/, '')}</section>${body}
  <section>${dataPage(true)}</section><section><h3>🤖 ${t('الإفصاح عن استخدام الذكاء الاصطناعي', 'AI use disclosure')}</h3><p>${AI_NOTE()}</p></section>`;
}
async function printView() {
  toast(t('نجهّز التقرير…', 'Preparing the report…')); const html = await reportHTML(); let el = $('#printview'); if (!el) { el = document.createElement('div'); el.id = 'printview'; document.body.appendChild(el); }
  el.innerHTML = `<div class="pvbar"><b>${t('التقرير العلمي: معاينة قبل الطباعة', 'Scientific report: print preview')}</b><button class="pri" data-pvprint>🖨 ${t('اطبع أو احفظ PDF', 'Print or save as PDF')}</button><button data-pvsave>⬇ ${t('احفظه ملف HTML', 'Save as an HTML file')}</button><button data-pvx>✕ ${t('أغلق', 'Close')}</button></div><div class="paper">${html}</div>`; el.hidden = false; el.scrollTop = 0; $('#dlg').hidden = true;
}
async function report() {
  const html0 = await reportHTML(), css = [...document.styleSheets].map((s2) => { try { return [...s2.cssRules].map((r) => r.cssText).join('\n'); } catch { return ''; } }).join('\n');
  download('HELLAS_RECON_report.html', `<!doctype html><html lang="${S.lang}" dir="${S.lang === 'ar' ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>HELLAS RECON report</title><style>${css} html,body{overflow:auto;height:auto;background:#fff}</style></head><body><div id="printview"><div class="paper">${html0}</div></div></body></html>`, 'text/html');
}
function toast(msg) { let el = $('#toast'); if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.appendChild(el); } el.textContent = msg; el.hidden = false; clearTimeout(el._t); el._t = setTimeout(() => (el.hidden = true), 3400); }
X.toast = toast;
// ---------- ready-made example: base A → science target, with its route ----------
async function example(silent) {
  const D = X.decision; if (!D) return; if (!silent) hist(); tripStop(); S.pts = []; S.routes = []; S.areas = []; S.sel = null; X.asy = {}; SITES = {}; S.tool = 'pt'; S.draft = []; S.rdraft = [];
  const a = { id: uid('p'), n: 1, lat: D.sites[0].lat, lon: D.sites[0].lon, name: t('القاعدة A', 'Base A') }, b = { id: uid('p'), n: 2, lat: D.sites[0].tLat, lon: D.sites[0].tLon, name: t('هدف علمي', 'Science target') }; S.pts.push(a, b);
  const r = { id: uid('r'), n: 1, seq: [a.id, b.id], W: { wT: 0.4, wE: 0.2, wH: 0.4 }, res: null }; S.routes.push(r); save(); tools(); drawAll(); objs(); S.sel = { kind: 'pt', id: a.id }; pointAsync(a); render();
  if (!X.T3?.on) fitLL([[a.lat, a.lon], [b.lat, b.lon]], 130); await plan(r); drawAll(); objs(); render();
}
X.example = example;

// ---------- events ----------
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-dec]')) return decisionSheet();
  const hw = e.target.closest('[data-how]'); if (hw && !e.target.closest('button')) { S.closed.delete(hw.dataset.how); S.open = hw.dataset.how; if (S.sel?.kind !== 'pt') { const p = S.pts[0]; if (p) { S.sel = { kind: 'pt', id: p.id }; pointAsync(p); } } render(); return; }
  const tr = e.target.closest('tr[data-alt]'); if (tr && !e.target.closest('button')) return;
  const b = e.target.closest('button'); if (!b) { if (e.target.id === 'dlg') $('#dlg').hidden = true; return; } const ds = b.dataset;
  if (ds.ttab !== undefined) { const d = b.closest('details.trace'); d.dataset.tab = ds.ttab; S.ttab[d.dataset.tr] = ds.ttab; for (const q of $$('[data-ttab]', d)) q.classList.toggle('on', q === b); return; }
  if (ds.rkey) { if (S.sel?.kind === 'route') { S.sel.key = ds.rkey; render(); tripBtn(); $('#pane').scrollTop = 0; } return; }
  if ('pexp' in ds) { app.classList.toggle('wide'); chooser(); setTimeout(() => M.map.updateSize(), 60); return; }
  if (ds.chk) { S.chKind = ds.chk; const o = ds.chk === 'pt' ? S.pts[0] : ds.chk === 'route' ? S.routes[0] : ds.chk === 'area' ? S.areas[0] : null; if (ds.chk === 'layer') { const id = S.main && S.main !== 'filter' ? S.main : 'rough'; S.sel = { kind: 'layer', id, back: null }; if (S.main !== id) setLayer(id, true); render(); objs(); } else if (o) select(ds.chk, o.id, true); else { S.sel = null; render(); objs(); } return; }
  if ('geocard' in ds) { e.preventDefault(); return geologyCard(); }
  if (b.id === 'bDec') return decisionSheet(); if ('print' in ds) { window.print(); return; }
  if (ds.layer) return setLayer(ds.layer);
  if (ds.lcard) { S.sel = { kind: 'layer', id: ds.lcard, back: S.sel?.kind === 'layer' ? S.sel.back : S.sel }; if (S.main !== ds.lcard) setLayer(ds.lcard, true); render(); objs(); $('#pane').scrollTop = 0; return; }
  if ('back' in ds) { S.sel = S.sel?.back || null; render(); objs(); return; }
  if (ds.tool) { S.tool = S.tool === ds.tool && ds.tool !== 'pt' ? 'pt' : ds.tool; S.draft = []; drawDraft([]); S.rdraft = []; tools(); X.r3d?.(); return; }
  if ('undo' in ds) return undo(); if ('redo' in ds) return redo();
  if ('clear' in ds) { hist(); tripStop(); S.pts = []; S.routes = []; S.areas = []; S.sel = null; X.asy = {}; SITES = {}; save(); drawAll(); render(); objs(); return; }
  if (b.id === 'b3d') { X.toggle3D(); return; }
  if ('dok' in ds) return finishDraft(); if ('dx' in ds) { S.draft = []; drawDraft([]); X.r3d?.(); dbar(); status(); return; }
  if ('rx' in ds) { S.rdraft = []; S.tool = 'pt'; tools(); return; }
  if (ds.sel) { const [k, id] = ds.sel.split(':'); return select(k, id, true); }
  if (ds.eye) { const [k, id] = ds.eye.split(':'), o = k === 'pt' ? ptById(id) : k === 'route' ? rtById(id) : arById(id); o.hidden = !o.hidden; save(); drawAll(); objs(); return; }
  if (ds.delobj) { const [k, id] = ds.delobj.split(':'); return delObj(k, id); }
  if ('objmin' in ds) { S.objMin = !S.objMin; $('#objW').classList.toggle('min', S.objMin); return; }
  if ('connectAll' in ds) { newRoute(S.pts.map((p) => p.id)); return; }
  if (ds.routefrom) { S.tool = 'route'; S.rdraft = [ds.routefrom]; tools(); return; }
  if (ds.adopt) { const r = rtById(S.sel?.id); if (r) adopt(r, ds.adopt); return; }
  if ('trip' in ds || b.id === 'bTrip') return tripStart(); if ('t3' in ds) { X.toggle3D().then(() => { if (S.trip) { T3D.chase?.(!!X.T3?.on); $('#hud').dataset.sig = ''; } }); return; } if ('tx' in ds) return tripStop(); if ('tp' in ds) { S.trip.play = !S.trip.play; if (S.trip.pos >= 1) S.trip.pos = 0; return; } if ('tsp' in ds) { S.trip.speed = S.trip.speed >= 8 ? 1 : S.trip.speed * 2; return; }
  if ('lgx' in ds) { setLayer(S.main); return; } if ('lgmin' in ds) { S.lgMin = !S.lgMin; $('#legendW').classList.toggle('min', S.lgMin); return; }
  if (ds.iso !== undefined) { const k = +ds.iso; S.iso = S.iso === k ? null : k; applyMain(); return; }
  if (ds.fescope !== undefined) { S.feLocal = ds.fescope === '1'; S.iso = null; applyMain(); if (S.sel?.kind === 'layer') render(); return; }
  if (ds.liq) { S.liq = ds.liq; save(); clearLayerCache('liq'); applyMain(); rail(); render(); return; }
  if (ds.addsite) { const s = X.decision.sites[+ds.addsite], p = addPoint(s.lat, s.lon, s.tag[S.lang]); return select('pt', p.id, true); }
  if (ds.fly) { const [la, lo] = ds.fly.split(',').map(Number); if (X.T3?.on) T3D.fit3D([[la, lo]]); else flyTo(la, lo, 12.5); return; }
  if (ds.addpt) { const [la, lo] = ds.addpt.split(',').map(Number), p = addPoint(la, lo); return select('pt', p.id, true); }
  if ('view3d' in ds) { if (!X.T3?.on) X.toggle3D().then(() => S.sel && flyObj(S.sel.kind, S.sel.id)); else if (S.sel) flyObj(S.sel.kind, S.sel.id); return; }
  if ('focus' in ds) { S.focus = !S.focus; drawAll(); render(); return; }
  if (ds.csv) return csvOut(ds.csv);
  if (ds.copy !== undefined) { navigator.clipboard?.writeText(ds.copy).then(() => toast(t('نُسخ الحساب.', 'Calculation copied.')), () => toast(t('تعذّر النسخ.', 'Copy failed.'))); return; }
  if (ds.mode) { S.mode = ds.mode; save(); if (S.mode === 'simple' && S.main && !SIMPLE.includes(S.main)) S.main = 'rough'; app.classList.toggle('simple', S.mode === 'simple'); $$('.mode button').forEach((x) => x.classList.toggle('on', x.dataset.mode === S.mode)); rail(); applyMain(); render(); return; }
  if (b.id === 'bLang') { S.lang = S.lang === 'ar' ? 'en' : 'ar'; store.set('lang', S.lang); const was3 = X.T3?.on; if (was3) T3D.show3D(false); shell(); refreshLabels(); if (was3) X.toggle3D(); return; }
  if (b.id === 'bRep' || 'preport' in ds) return printView(); if ('pvprint' in ds) { window.print(); return; } if ('pvsave' in ds) return report(); if ('pvx' in ds) { $('#printview').hidden = true; return; } if (b.id === 'bRefs') return dataPage(); if (b.id === 'bAsm') return assumptions(); if (b.id === 'bEx') return example();
  if (b.id === 'bGl') { dialog(`<h3>📖 ${t('القاموس: كل مصطلح بجملة بسيطة', 'Glossary: every term in a plain sentence')}</h3>${termsListHTML()}${glossaryHTML()}`, 'wide'); return; } if ('dlgx' in ds) { $('#dlg').hidden = true; return; }
  if ('asmreset' in ds) { S.rover = {}; S.solar = 500; save(); clearLayerCache(); applyMain(); $('#dlg').hidden = true; for (const r of S.routes) plan(r); render(); return; }
  if (b.id === 'bPres') return present(true);
});
document.addEventListener('click', (e) => { const tm = e.target.closest('.term'); let pop = $('#tpop'); if (!tm) { if (pop && !e.target.closest('#tpop')) pop.hidden = true; return; } if (!pop) { pop = document.createElement('div'); pop.id = 'tpop'; pop.className = 'tpop'; document.body.appendChild(pop); } pop.innerHTML = termHTML(tm.dataset.term); pop.hidden = false; const r = tm.getBoundingClientRect(), w = Math.min(330, window.innerWidth - 16); pop.style.width = w + 'px'; pop.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; pop.style.top = (r.bottom + 170 > window.innerHeight ? Math.max(8, r.top - pop.offsetHeight - 8) : r.bottom + 8) + 'px'; e.stopPropagation(); }, true);
document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.dataset.w) { const r = rtById(S.sel?.id); if (r) setWeights(r, el.dataset.w, Math.max(0, Math.min(1, +el.value / 100))); return; }
  if (el.dataset.lop !== undefined && el.closest('#legendW')) { const v = +el.value; S.op[S.main] = v; save(); mainOpacity(v); el.nextElementSibling.textContent = Math.round(v * 100) + '%'; return; }
  if (el.id === 'cSeason') { S.season = +el.value; save(); clearLayerCache('liq'); applyMain(); rail(); for (const id in X.asy) delete X.asy[id].key; if (S.sel?.kind === 'pt') pointAsync(ptById(S.sel.id)); render(); return; }
  if (el.id === 'tScrub' && S.trip) { S.trip.pos = +el.value / 1000; S.trip.play = false; return; }
});
document.addEventListener('change', (e) => {
  const el = e.target, ds = el.dataset;
  if (el.id === 'cCont') { S.contours = el.checked; save(); setContours(el.checked); return; }
  if (el.id === 'cGeo') { S.geo = el.checked; setGeology(S.geo, assets); return; }
  if (el.id === 'cGaps') { S.gaps = el.checked; applyMain(); return; }
  if (ds.fl !== undefined || ds.fo !== undefined || ds.fv !== undefined) { const i = +(ds.fl ?? ds.fo ?? ds.fv), c = S.filter[i]; if (ds.fl !== undefined) { c.id = el.value; if (c.id) { const g = layerGrid(c.id); if (g) { c.v = +Number(g.breaks[2]).toPrecision(3); rail(); } } } else if (ds.fo !== undefined) c.op = el.value === '<' ? '<' : '>='; else c.v = +el.value; save(); clearLayerCache('filter'); if (S.main === 'filter') applyMain(); return; }
  if (ds.pname) { const p = ptById(ds.pname); if (p) { hist(); p.name = el.value.slice(0, 40); save(); drawAll(); objs(); } return; }
  if (ds.aname) { const a = arById(ds.aname); if (a) { hist(); a.name = el.value.slice(0, 40); save(); objs(); } return; }
  if (ds.asm) { const k = ds.asm, v = +el.value; if (k === 'solar') { S.solar = v; clearLayerCache('dose'); } else if (k === 'season') { S.season = v; clearLayerCache('liq'); for (const id in X.asy) delete X.asy[id].key; if (S.sel?.kind === 'pt') pointAsync(ptById(S.sel.id)); } else S.rover[k] = v; save(); applyMain(); rail(); if (['m', 'eta', 'Ph', 'driveHours', 'duty'].includes(k)) for (const r of S.routes) plan(r); render(); }
});
document.addEventListener('keydown', (e) => {
  if (e.target.id === 'qf' && e.key === 'Enter') { query(e.target.value); e.target.value = ''; return; }
  if (e.target.matches('input, select, textarea') || S.presenting) return; const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); } else if (e.ctrlKey || e.metaKey) return;
  else if (e.key === 'Escape') { if (!$('#dlg').hidden) $('#dlg').hidden = true; else if (S.trip) tripStop(); else if (S.draft.length || S.rdraft.length) { S.draft = []; S.rdraft = []; drawDraft([]); X.r3d?.(); dbar(); status(); } else if (S.tool !== 'pt') { S.tool = 'pt'; tools(); } }
  else if (k === 'p') { S.tool = 'pt'; tools(); } else if (k === 'a') { S.tool = 'area'; tools(); } else if (k === 'r') { S.tool = 'route'; tools(); } else if (k === 'd') { S.tool = 'draw'; tools(); }
  else if (e.key === 'Enter' && (S.draft.length || S.rdraft.length)) { if (S.tool === 'route') { if (S.rdraft.length >= 2) { const q = S.rdraft.slice(); S.rdraft = []; newRoute(q); } } else finishDraft(); }
  else if (e.key === 'Delete' && S.sel && S.sel.kind !== 'layer') delObj(S.sel.kind, S.sel.id);
});

// ---------- 3D toggle (keeps the place and the selection) ----------
X.toggle3D = async () => { const on = !X.T3?.on; const ok = await T3D.show3D(on); if (on && ok === false) { toast(t('تعذّر تشغيل العرض المجسم على هذا الجهاز.', '3D could not start on this device.')); return; } tools(); };
X.T3 = T3D.T3;
Object.assign(X, { valueAt, pointAll, addPoint, select, plan, setLayer, tripStart, tripStop, fitRegion, fitLL, flyTo, flyObj, drawAll, ptById, rtById, arById, newRoute, newManual, arInfo, objs, query, traceHTML });
window.__HR = { S, X, M };

// ---------- boot ----------
(async () => {
  shell(); initHelp(); initGlossary?.();
  const z = Float32Array.from(G.z), meta = { w: G.w, h: G.h, lon0: G.lon0, lat0: G.lat0, dlon: G.dlon, dlat: G.dlat };
  WK.h.postMessage({ id: ++seq, type: 'init', data: { z: z.slice().buffer, meta, ti: TI.slice().buffer } });
  const init = await X.work('init', { z: z.buffer, meta, ti: TI.slice().buffer }, null, t('تجهيز', 'starting')); X.H = init.H;
  X.hz = await X.work('hazard', { vehicle: 'rover' }, null, t('العوائق أمام العربة', 'rover obstacles')); clearLayerCache(); applyMain(); render();
  const img = new Image(); img.crossOrigin = 'anonymous'; const to = setTimeout(() => (img.src = ''), 6000); img.onload = () => { clearTimeout(to); setOnline(true); }; img.onerror = () => clearTimeout(to); img.src = 'https://astro.arcgis.com/arcgis/rest/services/OnMars/CTX1/MapServer/tile/8/182/381';
  const t0 = evaStartMs(Date.UTC(2026, 10, 14), -38.3, 89.0, 8);
  const [res3, cm] = await Promise.all([X.work('resources', { ms: W().seasons[3].ms, step: 16 }, null, t('الطاقة في أسوأ موسم', 'worst-season energy')), X.work('commMap', { t0, span: 8 * 3600e3, mask: 10, orb: { MRO: true, ODY: true, TGO: true }, step: 16 }, null, t('خريطة الاتصال', 'contact map'))]);
  X.res = { 3: res3 }; X.commMap = cm;
  const D = decide(); if (D) { D.sites.forEach((s, i) => (s.tag = { ar: `الموقع ${'ABC'[i]}`, en: `Site ${'ABC'[i]}` })); X.decision = D; }
  const q = new URLSearchParams(location.search);
  if (!S.pts.length && !S.areas.length && D && !q.get('empty')) await example(true);
  else { drawAll(); objs(); if (S.pts[0]) select('pt', S.pts[0].id); await Promise.all(S.routes.map((r) => plan(r))); }
  H.past = []; H.fut = [];
  if (q.get('layer') && L[q.get('layer')]) { S.main = q.get('layer'); applyMain(); rail(); }
  X.ready = true; drawAll(); render(); objs();
})();
