// HELLAS RECON v20 — 2D map. The science layer is blended INTO the imagery (CSS mix-blend-mode: color + multiply), a soft
// valley shading adds depth, and every object is numbered and coloured: points ن, routes م (each its own colour, the
// options of the selected route in fixed colours), areas س. Hovering any object shows its mini card; routes can be drawn by hand.
import Map from 'ol/Map.js'; import View from 'ol/View.js';
import TileLayer from 'ol/layer/Tile.js'; import ImageLayer from 'ol/layer/Image.js'; import VectorLayer from 'ol/layer/Vector.js';
import XYZ from 'ol/source/XYZ.js'; import ImageCanvasSource from 'ol/source/ImageCanvas.js'; import ImageStatic from 'ol/source/ImageStatic.js'; import VectorSource from 'ol/source/Vector.js';
import Feature from 'ol/Feature.js'; import { Point, LineString, Polygon } from 'ol/geom.js';
import { Style, Stroke, Fill, Circle as CircleStyle, RegularShape, Text } from 'ol/style.js';
import { ScaleLine, Zoom, Rotate, Attribution } from 'ol/control.js';
import { defaults as defaultInteractions, Translate, DragPan } from 'ol/interaction.js';
import Overlay from 'ol/Overlay.js';
import { addCoordinateTransforms, get as getProj } from 'ol/proj.js';
import { getArea } from 'ol/sphere.js';
import { EQC, P, LL, extentLL, ctxGrid, CX, K, R } from '../v14/proj.js';
import { paint as paintPx } from '../v14/colors.js';
import { S, t, X } from './util20.js';
addCoordinateTransforms(EQC, getProj('EPSG:4326'), (c) => [c[0] / CX, c[1] / K], (c) => [c[0] * CX, c[1] * K]);

export const M = { map: null, L: {}, src: {}, ext: null };
const FONT = (sz, w = 700) => `${w} ${sz}px system-ui, "Segoe UI", Tahoma, Arial, sans-serif`;
export const iso = (s) => String(s).replace(/(?:T\+)?[−\-+]?\d[\d.,:]*\s?(?:%|°|km|m|h)?/g, (m) => `⁦${m}⁩`);
const lbl = (text, color, o = {}) => new Text({ text: iso(text), font: FONT(o.size || 12), fill: new Fill({ color: o.fg || '#fff' }), backgroundFill: new Fill({ color: o.bg || 'rgba(12,14,19,.86)' }), backgroundStroke: new Stroke({ color, width: 1.4 }), padding: [3, 6, 2, 6], offsetX: o.dx ?? 0, offsetY: o.dy ?? -22, textAlign: 'center', overflow: true });
const IAU_AR = { 'Dao Vallis': 'وادي داو', 'Apia': 'فوهة أبيا', 'Mliba': 'فوهة مليبا', 'Mare Hadriacum': 'بحر هادرياكوم', 'Tungla': 'فوهة تونغلا', 'Ayr': 'فوهة آير', 'Daan': 'فوهة دان', 'Poti': 'فوهة بوتي', 'Sungari Vallis': 'وادي سونغاري' };
export const iauName = (n) => (S.lang === 'ar' ? IAU_AR[n] || n : n);
export const PT = '#ffcc66', CASE = '#12151b', RISK = '#ff5a3c';
export const RCOL = ['#ffffff', '#ffe14d', '#ff9ad5', '#7df0e6', '#ffb37a', '#d9f99d']; // route م1, م2 … (each its own colour)
export const ALT = { time: '#3fa0ff', energy: '#35d07f', safe: '#c59bff' };            // options of the selected route
export const routeColor = (r) => RCOL[(r.n - 1) % RCOL.length];

export function initMap(el, G, A) {
  const s = G.lat0 + G.h * G.dlat, n = G.lat0, w = G.lon0, e = G.lon0 + G.w * G.dlon; M.ext = [s, w, n, e]; M.G = G;
  M.L.grey = new ImageLayer({ source: new ImageStatic({ url: shade(G).toDataURL(), imageExtent: extentLL(s, w, n, e), projection: EQC, interpolate: true }), zIndex: 0 });
  const st = (h, z) => new ImageLayer({ source: new ImageStatic({ url: 'data:image/jpeg;base64,' + h.b64, imageExtent: extentLL(h.extent[1], h.extent[0], h.extent[3], h.extent[2]), projection: EQC, interpolate: true }), zIndex: z });
  M.L.ctxReg = st(A.ctxRegion, 2); M.L.ctxDemo = st(A.ctxDemo, 3); M.L.ctxHi = (A.ctxHi || []).map((h) => st(h, 3));
  M.L.ctxTiles = new TileLayer({ zIndex: 4, visible: false, source: new XYZ({ projection: 'MARS:GEO', tileGrid: ctxGrid(), maxZoom: 12, crossOrigin: 'anonymous', tileUrlFunction: (c) => `https://astro.arcgis.com/arcgis/rest/services/OnMars/CTX1/MapServer/tile/${c[0]}/${c[2]}/${c[1]}`, attributions: 'CTX: NASA/JPL/MSSS, Caltech Murray Lab (Esri OnMars)' }) });
  // depth: valleys and crater floors slightly darker (topographic position from the DEM), multiplied into the image
  const simg = (cv, cls, z, op) => new ImageLayer({ className: cls, zIndex: z, opacity: op, source: new ImageStatic({ url: cv.toDataURL(), imageExtent: extentLL(s, w, n, e), projection: EQC, interpolate: true }) });
  M.toneCv = toneCanvas(G); M.L.tone = simg(M.toneCv, 'lay-col', 5, 0.9); M.reliefCv = reliefCanvas(G); M.L.relief = simg(M.reliefCv, 'lay-soft', 5.5, 0.55);
  // crisp class boundaries (curved contour lines of the smoothed class field), drawn for the visible part only
  const p00 = P(G.lat0 + 0.5 * G.dlat, G.lon0 + 0.5 * G.dlon), p11 = P(G.lat0 + 1.5 * G.dlat, G.lon0 + 1.5 * G.dlon), bx = p11[0] - p00[0], by = p11[1] - p00[1];
  M.L.cls = new ImageLayer({ zIndex: 11, source: new ImageCanvasSource({ projection: EQC, ratio: 1.3, canvasFunction: (ext, res, pr, size) => { const cv = document.createElement('canvas'); cv.width = size[0]; cv.height = size[1]; const R0 = M.main, ln = R0?.lines; if (!ln || res > 520) return cv; const x = cv.getContext('2d'), sx = pr / res, X0 = (q) => (p00[0] + bx * q - ext[0]) * sx, Y0 = (r) => (ext[3] - (p00[1] + by * r)) * sx;
    const q0 = (ext[0] - p00[0]) / bx, q1 = (ext[2] - p00[0]) / bx, r0 = (ext[3] - p00[1]) / by, r1 = (ext[1] - p00[1]) / by, B = ln.B, iso = S.iso; x.lineWidth = Math.max(1, (res < 60 ? 1.5 : 1.1) * pr); x.lineCap = 'round';
    for (let L0 = 1; L0 <= 4; L0++) { if (iso !== null && iso !== undefined && L0 !== iso && L0 !== iso + 1) continue; x.strokeStyle = R0.edge[L0]; x.beginPath(); for (let br = Math.max(0, Math.floor(Math.min(r0, r1) / B)); br <= Math.min(ln.bh - 1, Math.floor(Math.max(r0, r1) / B)); br++) for (let bq = Math.max(0, Math.floor(Math.min(q0, q1) / B)); bq <= Math.min(ln.bw - 1, Math.floor(Math.max(q0, q1) / B)); bq++) { const a = ln.buckets[br * ln.bw + bq]; for (let i = 0; i < a.length; i += 5) if (a[i] === L0) { x.moveTo(X0(a[i + 1]), Y0(a[i + 2])); x.lineTo(X0(a[i + 3]), Y0(a[i + 4])); } } x.stroke(); }
    return cv; } }) });
  M.aoCv = aoCanvas(G); M.L.ao = new ImageLayer({ className: 'lay-mul', zIndex: 6, opacity: 0.85, source: new ImageStatic({ url: M.aoCv.toDataURL(), imageExtent: extentLL(s, w, n, e), projection: EQC, interpolate: true }) });
  const vec = (k, z, style, dcl) => { M.src[k] = new VectorSource(); M.L[k] = new VectorLayer({ source: M.src[k], zIndex: z, style, declutter: dcl || false, updateWhileInteracting: true, updateWhileAnimating: true }); return M.L[k]; };
  vec('geo', 12); M.L.geo.setVisible(false); vec('box', 19); vec('contours', 20, contourStyle, 'lab'); vec('names', 25, null, 'lab'); vec('dim', 27); vec('area', 28); vec('alts', 30); vec('route', 31); vec('marks', 32); vec('sites', 38, null, 'lab'); vec('pts', 40); vec('draft', 41); vec('sim', 45);
  M.map = new Map({ target: el, layers: Object.values(M.L).flat().filter(Boolean),
    view: new View({ projection: EQC, center: P(-38.3, 89.0), zoom: 8.6, maxZoom: 17.5, minZoom: 7.5, extent: extentLL(s - 0.4, w - 0.6, n + 0.4, e + 0.6), constrainOnlyCenter: true }),
    controls: [new Zoom(), new Rotate({ autoHide: false, label: '⇧', tipLabel: t('الشمال للأعلى', 'North up') }), new ScaleLine({ units: 'metric', bar: true, steps: 4, text: false, minWidth: 100 }), new Attribution({ collapsible: true, collapsed: true })],
    interactions: defaultInteractions({ altShiftDragRotate: true, pinchRotate: true, doubleClickZoom: false }) });
  const drag = new Translate({ layers: [M.L.pts], hitTolerance: 8 }); M.map.addInteraction(drag);
  drag.on('translateend', (ev) => { const ft = ev.features.item(0); if (!ft) return; const q = LL(ft.getGeometry().getCoordinates()); M.onDrag?.(ft.get('id'), q.lat, q.lon); });
  staticVectors(A);
  // the edge of the study area, labelled: outside it no data were prepared (it is not a boundary on Mars)
  { const ring = [P(s, w), P(s, e), P(n, e), P(n, w), P(s, w)], ft = new Feature({ geometry: new LineString(ring) }); ft.setStyle((_, res) => [new Style({ stroke: new Stroke({ color: 'rgba(255,255,255,.75)', width: 1.4, lineDash: [3, 5] }) }), ...(res < 420 ? [new Style({ geometry: new Point(P(n, (w + e) / 2)), text: new Text({ text: t('حدود منطقة الدراسة: 200 × 166 كم (خارجها لا بيانات مجهّزة)', 'Study-area edge: 200 × 166 km (no data prepared outside)'), font: FONT(11.5, 700), fill: new Fill({ color: '#fff' }), stroke: new Stroke({ color: 'rgba(0,0,0,.9)', width: 3.5 }), offsetY: -11, overflow: true }) })] : [])]); M.src.box.addFeature(ft); }
  M.tip = new Overlay({ element: Object.assign(document.createElement('div'), { className: 'maptip' }), offset: [16, 14], positioning: 'top-left', stopEvent: false }); M.map.addOverlay(M.tip);
  const objAt = (px) => M.map.forEachFeatureAtPixel(px, (x) => (x.get('kind') ? x : null), { hitTolerance: 7, layerFilter: (l) => l !== M.L.dim });
  M.map.on('singleclick', (ev) => { if (M.freeDone) { M.freeDone = false; return; } const ft = objAt(ev.pixel); const p = LL(ev.coordinate); M.onClick?.(p.lat, p.lon, ft); });
  M.map.on('dblclick', (ev) => { const p = LL(ev.coordinate); if (M.onDbl?.(p.lat, p.lon)) ev.preventDefault(); });
  M.map.on('pointermove', (ev) => { if (ev.dragging) return; const ft = objAt(ev.pixel), p = LL(ev.coordinate); const txt = (ft && M.miniCard?.(ft)) || ft?.get('tip') || M.onHover?.(p.lat, p.lon); const el2 = M.tip.getElement(); if (txt) { el2.innerHTML = txt; el2.classList.toggle('mini', !!(ft && ft.get('kind') !== 'iau')); const sz = M.map.getSize(), rx = ev.pixel[0] > sz[0] * 0.55, by = ev.pixel[1] > sz[1] * 0.55; M.tip.setPositioning((by ? 'bottom-' : 'top-') + (rx ? 'right' : 'left')); M.tip.setOffset([rx ? -18 : 18, by ? -16 : 16]); M.tip.setPosition(ev.coordinate); } else M.tip.setPosition(undefined); M.map.getTargetElement().style.cursor = ft ? 'pointer' : S.tool === 'draw' ? 'crosshair' : ''; });
  M.map.getViewport().addEventListener('pointerleave', () => M.tip.setPosition(undefined));
  freehand();
  return M.map;
}
// free-hand route drawing: with the «draw» tool, press and drag to sketch; a plain click adds a vertex instead
function freehand() {
  const vp = M.map.getViewport(); let pts = null, start = null;
  const ll = (e) => { const r = vp.getBoundingClientRect(), c = M.map.getCoordinateFromPixel([e.clientX - r.left, e.clientY - r.top]); const q = LL(c); return [q.lat, q.lon]; };
  vp.addEventListener('pointerdown', (e) => { if (S.tool !== 'draw' || e.button > 0) return; start = [e.clientX, e.clientY]; pts = [ll(e)]; }, true);
  vp.addEventListener('pointermove', (e) => { if (!pts || S.tool !== 'draw') return; if (Math.hypot(e.clientX - start[0], e.clientY - start[1]) < 8 && pts.length < 2) return; const p = ll(e), q = pts.at(-1); if (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) > 0.0008) { pts.push(p); M.onFreeMove?.(pts); } }, true);
  const up = () => { if (!pts) return; const got = pts; pts = null; if (got.length >= 4) { M.freeDone = true; M.onFreeDraw?.(simplify(got, 0.0012)); } };
  vp.addEventListener('pointerup', up, true); vp.addEventListener('pointercancel', () => (pts = null), true);
}
export function setDrawMode(on) { M.map.getInteractions().forEach((i) => { if (i instanceof DragPan) i.setActive(!on); }); const vp = M.map.getViewport(); if (M.ta0 === undefined) M.ta0 = vp.style.touchAction || ''; vp.style.touchAction = on ? 'none' : M.ta0; /* otherwise the browser cancels a finger drag after the first few pixels */ }
// Douglas–Peucker in degrees (≈ 70 m tolerance) so a shaky hand gives a clean line
export function simplify(p, tol) {
  if (p.length < 3) return p; const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1; const st = [[0, p.length - 1]];
  while (st.length) { const [a, b] = st.pop(); let md = 0, mi = -1; const ax = p[a][1], ay = p[a][0], bx = p[b][1], by = p[b][0], dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-12;
    for (let i = a + 1; i < b; i++) { const tt = Math.max(0, Math.min(1, ((p[i][1] - ax) * dx + (p[i][0] - ay) * dy) / L2)), d = Math.hypot(p[i][1] - ax - tt * dx, p[i][0] - ay - tt * dy); if (d > md) { md = d; mi = i; } }
    if (md > tol) { keep[mi] = 1; st.push([a, mi], [mi, b]); } }
  return p.filter((_, i) => keep[i]);
}
function shade(G) {
  const { w, h, z, dy, dxRow } = G, L1 = [-0.55, 0.55, 0.63];
  return paintPx(w, h, (i) => { const r = (i / w) | 0, c = i - r * w, zz = (rr, cc) => z[Math.max(0, Math.min(h - 1, rr)) * w + Math.max(0, Math.min(w - 1, cc))]; const gx = (zz(r, c + 1) - zz(r, c - 1)) / (2 * dxRow[r]) * 4, gy = (zz(r - 1, c) - zz(r + 1, c)) / (2 * dy) * 4, nl = Math.hypot(gx, gy, 1); const s1 = Math.max(0, (-gx * L1[0] - gy * L1[1] + L1[2]) / nl), v = Math.min(255, 150 * (0.4 + 0.65 * s1) + 18); return [v * 1.03, v * 0.97, v * 0.9, 255]; });
}
// Mars tones by elevation (low = deep rust, high = pale sand). Blended as «color»: the surface image keeps its own light and detail.
export function toneCanvas(G) {
  const { w, h, z } = G, s = Float32Array.from(z).filter((v) => v === v).sort(), lo = s[Math.floor(s.length * 0.02)], hi = s[Math.floor(s.length * 0.98)], st = [[115, 56, 36], [161, 87, 51], [194, 122, 74], [214, 158, 107], [224, 189, 148]];
  return paintPx(w, h, (i) => { const v = z[i], q = Math.max(0, Math.min(0.9999, ((v === v ? v : lo) - lo) / (hi - lo))) * 4, k = Math.floor(q), f2 = q - k, a = st[k], b = st[k + 1]; return [a[0] + (b[0] - a[0]) * f2, a[1] + (b[1] - a[1]) * f2, a[2] + (b[2] - a[2]) * f2, 255]; });
}
// soft relief from the DEM (Sun from the north-west, ×3), centred on mid-grey so «soft-light» only adds shape
export function reliefCanvas(G) {
  const { w, h, z, dy, dxRow } = G; return paintPx(w, h, (i) => { const r = (i / w) | 0, c = i - r * w, zz = (rr, cc) => z[Math.max(0, Math.min(h - 1, rr)) * w + Math.max(0, Math.min(w - 1, cc))]; const gx = (zz(r, c + 1) - zz(r, c - 1)) / (2 * dxRow[r]) * 3, gy = (zz(r - 1, c) - zz(r + 1, c)) / (2 * dy) * 3, v = Math.max(40, Math.min(225, 128 + 150 * (-gx * -0.6 + gy * 0.6) / Math.hypot(gx, gy, 1))); return [v, v, v, 255]; });
}
// valley shading: height minus the mean of a ~2.4 km box (integral image); lower-than-surroundings → darker
export function aoCanvas(G) {
  const { w, h, z } = G, I = new Float64Array((w + 1) * (h + 1)); for (let r = 0; r < h; r++) { let s = 0; for (let c = 0; c < w; c++) { s += z[r * w + c]; I[(r + 1) * (w + 1) + c + 1] = I[r * (w + 1) + c + 1] + s; } }
  const k = 6, cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d'), im = x.createImageData(w, h), D = im.data;
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) { const r0 = Math.max(0, r - k), r1 = Math.min(h, r + k + 1), c0 = Math.max(0, c - k), c1 = Math.min(w, c + k + 1), m = (I[r1 * (w + 1) + c1] - I[r0 * (w + 1) + c1] - I[r1 * (w + 1) + c0] + I[r0 * (w + 1) + c0]) / ((r1 - r0) * (c1 - c0)), d = z[r * w + c] - m, v = 255 * Math.max(0.62, Math.min(1, 1 + d / 260)), o = (r * w + c) * 4; D[o] = D[o + 1] = D[o + 2] = v; D[o + 3] = 255; }
  x.putImageData(im, 0, 0); return cv;
}
export function setOnline(on) { S.online = on; M.L.ctxTiles.setVisible(!!on); }
// the one filled science layer = colour canvas (blend «color») + grey canvas (blend «multiply»)
export function setMain(res, opacity) {
  for (const k of ['mainC', 'mainM']) { if (M.L[k]) M.map.removeLayer(M.L[k]); M.L[k] = null; } M.main = res || null;
  if (res) { const [s, w, n, e] = res.ext, mk = (cv, cls, z) => new ImageLayer({ className: cls, zIndex: z, opacity: opacity ?? 0.85, source: new ImageStatic({ url: cv.toDataURL(), imageExtent: extentLL(s, w, n, e), projection: EQC, interpolate: true }) });
    M.L.mainM = mk(res.mul, 'lay-mul', 9); M.L.mainC = mk(res.col, 'lay-col', 10); M.map.addLayer(M.L.mainM); M.map.addLayer(M.L.mainC); }
  M.L.cls?.getSource().changed(); X.ov3d?.();
}
export function mainOpacity(v) { M.L.mainC?.setOpacity(v); M.L.mainM?.setOpacity(v); X.ov3d?.(); }
function contourStyle(ft, res) {
  const z = ft.get('z'), major = ft.get('major'); if (!major && res > 140) return null;
  const st = new Style({ stroke: new Stroke({ color: major ? 'rgba(255,244,225,.5)' : 'rgba(255,244,225,.26)', width: major ? 1.1 : 0.7 }) });
  if ((major && z % 500 === 0 && res < 90) || (!major && res < 25)) st.setText(new Text({ text: `‎${String(z).replace('-', '−')} m‎`, placement: 'point', font: FONT(major ? 10.5 : 9.5, major ? 700 : 500), fill: new Fill({ color: '#fff4e1' }), stroke: new Stroke({ color: 'rgba(0,0,0,.85)', width: 3 }), repeat: major ? 900 : 650 }));
  return st;
}
export const GEOCOL = { lNh: [150, 120, 205], eHv: [226, 96, 66] };
export function setGeology(on, A) { M.L.geo.setVisible(!!on); if (!on || M.src.geo.getFeatures().length) return; for (const u of A.geology || []) { const c = GEOCOL[u.unit] || [160, 160, 160], ft = new Feature({ geometry: new Polygon(u.rings.map((r) => r.map(([lo, la]) => P(la, lo)))) }); ft.setProperties({ tip: `${u.unit}: ${u.desc}` }); ft.setStyle(new Style({ fill: new Fill({ color: `rgba(${c},.26)` }), stroke: new Stroke({ color: `rgba(${c},.95)`, width: 2, lineDash: [10, 5] }), text: new Text({ text: u.unit, font: FONT(15, 800), fill: new Fill({ color: '#fff' }), stroke: new Stroke({ color: `rgb(${c.map((x) => Math.round(x * 0.45))})`, width: 4 }), overflow: true }) })); M.src.geo.addFeature(ft); } }
export function setContours(on) { M.L.contours.setVisible(on); }
function staticVectors(A) {
  for (const c of A.contours || []) for (const ln of c.lines) { const pts = []; for (let k = 0; k < ln.length; k += 2) pts.push(P(ln[k + 1], ln[k])); if (pts.length < 2) continue; const ft = new Feature({ geometry: new LineString(pts) }); ft.setProperties({ z: c.z, major: !!c.idx }); M.src.contours.addFeature(ft); }
  for (const x of A.iau || []) { const ft = new Feature({ geometry: new Point(P(x.lat, x.lon)) }); ft.setProperties({ x, kind: 'iau', tip: `${iauName(x.name)} · ${t('اسم رسمي (IAU)', 'official name (IAU)')}` }); M.src.names.addFeature(ft); }
  M.L.names.setStyle((ft) => new Style({ text: new Text({ text: iauName(ft.get('x').name), font: `italic ${FONT(13, 700)}`, fill: new Fill({ color: '#fff' }), stroke: new Stroke({ color: 'rgba(0,0,0,.9)', width: 3.5 }) }) }));
}
export function refreshLabels() { for (const k of ['names', 'contours', 'pts', 'sites']) { M.src[k].getFeatures().forEach((ft) => { const x = ft.get('x'); if (x && ft.get('kind') === 'iau') ft.set('tip', `${iauName(x.name)} · ${t('اسم رسمي (IAU)', 'official name (IAU)')}`); }); M.src[k].changed(); M.L[k].changed(); } }
const pt = (lat, lon, props, style) => { const ft = new Feature({ geometry: new Point(P(lat, lon)) }); ft.setProperties(props); if (style) ft.setStyle(style); return ft; };
const badge = (txt, col, o = {}) => new Text({ text: txt, font: FONT(o.size || 12, 800), fill: new Fill({ color: CASE }), backgroundFill: new Fill({ color: col }), backgroundStroke: new Stroke({ color: CASE, width: 2 }), padding: [2, 5, 1, 5], offsetY: o.dy ?? 0, offsetX: o.dx ?? 0, overflow: true });
// numbered points (draggable); the selected one gets a ring
export function drawPoints(pts, selId) {
  M.src.pts.clear();
  for (const p of pts) { if (p.hidden) continue; const on = p.id === selId; M.src.pts.addFeature(pt(p.lat, p.lon, { kind: 'pt', id: p.id }, [new Style({ image: new CircleStyle({ radius: on ? 16 : 12, fill: new Fill({ color: on ? 'rgba(255,204,102,.28)' : 'rgba(0,0,0,0)' }), stroke: new Stroke({ color: on ? PT : 'rgba(0,0,0,0)', width: 2 }) }) }), new Style({ image: new CircleStyle({ radius: 11, fill: new Fill({ color: PT }), stroke: new Stroke({ color: CASE, width: 2.2 }) }), text: new Text({ text: String(p.n), font: FONT(12, 800), fill: new Fill({ color: CASE }) }) }), ...(p.name ? [new Style({ text: lbl(p.name, PT, { size: 11, dy: -25 }) })] : [])])); }
}
const lineXY = (r) => (r.disp && r.disp.pts.length > 1 ? r.disp.pts : r.path).map(([la, lo]) => P(la, lo));
const road = (col, main, dash) => (ft, res) => { const W = Math.max(main ? 6 : 4.5, Math.min(main ? 13 : 9, (main ? 46 : 32) / res)), g = ft.getGeometry(), st = (c, w, d) => new Style({ stroke: new Stroke({ color: c, width: w, lineCap: 'round', lineJoin: 'round', lineDash: d }) });
  return [st('rgba(38,24,15,.30)', W + 7), st('rgba(52,33,22,.82)', W), st('rgba(214,190,160,.80)', W - 3.2), st(col, main ? 1.5 : 1.3, dash ? [7, 7] : undefined)].map((x) => { x.setGeometry(g); return x; }); };
const stroke3 = (col, w) => [new Style({ stroke: new Stroke({ color: 'rgba(8,10,14,.55)', width: w + 6.5, lineCap: 'round', lineJoin: 'round' }) }), new Style({ stroke: new Stroke({ color: CASE, width: w + 3.6, lineCap: 'round', lineJoin: 'round' }) }), new Style({ stroke: new Stroke({ color: col, width: w, lineCap: 'round', lineJoin: 'round' }) })];
// routes: each its own colour with a number badge; for the selected route its three options in fixed colours; red marks on risky cells
export function drawRoutes(routes, selId, tag) {
  M.src.alts.clear(); M.src.route.clear(); M.src.marks.clear();
  for (const rt of routes) { const rs = rt.res?.routes; if (!rs || rt.hidden) continue; const u = rs.find((x) => x.key === 'user'), on = rt.id === selId, col = routeColor(rt);
    if (on) for (const a of rs) { if (a.key === 'user') continue; const ft = new Feature({ geometry: new LineString(lineXY(a)) }); ft.setProperties({ kind: 'route', id: rt.id, key: a.key }); ft.setStyle(road(ALT[a.key], false, true)); M.src.alts.addFeature(ft); }
    const xy = lineXY(u), base = new Feature({ geometry: new LineString(xy) }); base.setProperties({ kind: 'route', id: rt.id, key: 'user' }); base.setStyle(road(col, true, false)); M.src.route.addFeature(base);
    const mid = xy[Math.floor(xy.length * 0.5)]; M.src.route.addFeature(pt(0, 0, { kind: 'route', id: rt.id, key: 'user' }, new Style({ geometry: new Point(mid), text: badge(`${tag}${rt.n}`, col, { dy: -16 }) })));
    for (let i = 8; i < 0; i += 26) { const dx = xy[i + 1][0] - xy[i - 1][0], dy = xy[i + 1][1] - xy[i - 1][1]; M.src.route.addFeature(pt(0, 0, {}, new Style({ geometry: new Point(xy[i]), image: new RegularShape({ points: 3, radius: 4.2, rotation: Math.PI / 2 - Math.atan2(dy, dx), fill: new Fill({ color: CASE }) }) }))); }
    if (on) { let last = -9; u.rows.forEach((q, k) => { if (!((q.p || 0) > 0.3 || q.blocked) || k - last < 3) return; last = k; M.src.marks.addFeature(pt(q.lat, q.lon, { kind: 'risk', id: rt.id, tip: q.blocked ? `⛔ ${t('ميل أشد من حد العربة', 'steeper than the rover limit')} (${Math.abs(q.th).toFixed(0)}°)` : `⚠ ${t('احتمال عائق', 'obstacle chance')} ${Math.round(q.p * 100)}% · ${t('ميل', 'slope')} ${Math.abs(q.th).toFixed(0)}°` }, new Style({ image: new CircleStyle({ radius: 4.6, fill: new Fill({ color: RISK }), stroke: new Stroke({ color: CASE, width: 1.5 }) }) }))); }); }
  }
}
export function drawSites(sites) { M.src.sites.clear(); for (const s2 of sites || []) M.src.sites.addFeature(pt(s2.lat, s2.lon, { kind: 'site', i: s2.rank, tip: s2.tip }, new Style({ image: new RegularShape({ points: 4, radius: 8, angle: Math.PI / 4, fill: new Fill({ color: s2.rank === 0 ? PT : '#e6eaf0' }), stroke: new Stroke({ color: CASE, width: 2 }) }), text: lbl(s2.tag, s2.rank === 0 ? PT : '#e6eaf0', { size: 11, dy: -19 }), zIndex: 10 - s2.rank }))); }
// areas: dashed outline + number badge; the focused one dims everything outside it
export function drawAreas(areas, selId, tag, focus) {
  M.src.area.clear(); M.src.dim.clear();
  for (const a of areas) { if (a.hidden) continue; const xy = a.ring.map(([lo, la]) => P(la, lo)), on = a.id === selId, ft = new Feature({ geometry: new Polygon([xy]) }); ft.setProperties({ kind: 'area', id: a.id });
    ft.setStyle([new Style({ stroke: new Stroke({ color: CASE, width: on ? 5.5 : 4.5 }) }), new Style({ stroke: new Stroke({ color: PT, width: on ? 2.8 : 2, lineDash: on ? undefined : [9, 6] }) }), new Style({ geometry: new Point(xy[0]), text: badge(`${tag}${a.n}`, PT, { dy: -14 }) })]); M.src.area.addFeature(ft);
    if (on && focus) { const [s, w, n, e] = M.ext, o = [P(s - 3, w - 4), P(s - 3, e + 4), P(n + 3, e + 4), P(n + 3, w - 4), P(s - 3, w - 4)], d = new Feature({ geometry: new Polygon([o, xy.slice().reverse()]) }); d.setStyle(new Style({ fill: new Fill({ color: 'rgba(6,8,12,.62)' }) })); M.src.dim.addFeature(d); } }
}
export function drawDraft(pts, closed) {
  M.src.draft.clear(); if (!pts || !pts.length) return; const xy = pts.map(([la, lo]) => P(la, lo));
  if (closed && xy.length >= 3) { const ft = new Feature({ geometry: new Polygon([[...xy, xy[0]]]) }); ft.setStyle([new Style({ stroke: new Stroke({ color: CASE, width: 5 }), fill: new Fill({ color: 'rgba(255,204,102,.12)' }) }), new Style({ stroke: new Stroke({ color: PT, width: 2.4, lineDash: [8, 5] }) })]); M.src.draft.addFeature(ft); }
  else if (xy.length >= 2) { const ft = new Feature({ geometry: new LineString(xy) }); ft.setStyle([new Style({ stroke: new Stroke({ color: CASE, width: 5.5, lineCap: 'round' }) }), new Style({ stroke: new Stroke({ color: PT, width: 2.6, lineDash: closed ? [8, 5] : undefined, lineCap: 'round' }) })]); M.src.draft.addFeature(ft); }
  xy.forEach((c, i) => M.src.draft.addFeature(pt(0, 0, {}, new Style({ geometry: new Point(c), image: new CircleStyle({ radius: i === 0 ? 6.5 : 4.5, fill: new Fill({ color: PT }), stroke: new Stroke({ color: CASE, width: 1.6 }) }) }))));
}
export function drawRover(lat, lon, heading, trail) { M.src.sim.clear(); if (lat === undefined) return; if (trail && trail.length > 1) { const ft = new Feature({ geometry: new LineString(trail.map(([la, lo]) => P(la, lo))) }); ft.setStyle([new Style({ stroke: new Stroke({ color: 'rgba(255,204,102,.35)', width: 9, lineCap: 'round', lineJoin: 'round' }) }), new Style({ stroke: new Stroke({ color: '#ffcc66', width: 2.6, lineCap: 'round', lineJoin: 'round' }) })]); M.src.sim.addFeature(ft); } M.src.sim.addFeature(pt(lat, lon, {}, [new Style({ image: new CircleStyle({ radius: 15, fill: new Fill({ color: 'rgba(255,204,102,.22)' }), stroke: new Stroke({ color: PT, width: 2 }) }) }), new Style({ image: new RegularShape({ points: 3, radius: 9.5, rotation: heading || 0, fill: new Fill({ color: PT }), stroke: new Stroke({ color: CASE, width: 2 }) }) })])); }
export function ringArea(ring) { const g = new Polygon([ring.map(([lo, la]) => P(la, lo))]); return getArea(g, { projection: EQC, radius: R }) / 1e6; }
export function flyTo(lat, lon, zoom, duration = 800) { M.map.getView().animate({ center: P(lat, lon), zoom: zoom ?? Math.max(M.map.getView().getZoom(), 11), duration }); }
export function centerOn(lat, lon) { M.map.getView().setCenter(P(lat, lon)); }
export function fitLL(pts, pad = 60, maxZoom = 13.6) {
  const xs = pts.map((p) => P(p[0], p[1])); const ext = [Math.min(...xs.map((p) => p[0])), Math.min(...xs.map((p) => p[1])), Math.max(...xs.map((p) => p[0])), Math.max(...xs.map((p) => p[1]))];
  const [Wd] = M.map.getSize() || [800, 600], mob = Wd < 760; M.map.getView().fit(ext, { padding: mob ? [110, 30, 70, 30] : [100, pad, 90, pad], duration: 700, maxZoom });
}
export function fitRegion() { const [s, w, n, e] = M.ext; fitLL([[s, w], [n, e]], 20); }
// map picture for the report: layers composited with their blend modes, plus title, north arrow, scale bar and the class key
export function exportPNG(title, lines, key) {
  return new Promise((res) => {
    M.map.once('rendercomplete', () => {
      const size = M.map.getSize(), pr = window.devicePixelRatio || 1, Wd = size[0] * pr, H = size[1] * pr, top = 70 * pr, out = document.createElement('canvas'); out.width = Wd; out.height = H + top;
      const ctx = out.getContext('2d'); ctx.fillStyle = '#0d1016'; ctx.fillRect(0, 0, out.width, out.height); let tainted = false;
      for (const cv of M.map.getViewport().querySelectorAll('.ol-layer canvas, canvas.ol-layer, .lay-col canvas, .lay-mul canvas, .lay-soft canvas, canvas.lay-col, canvas.lay-mul, canvas.lay-soft')) { if (!cv.width) continue; const host = cv.classList.contains('lay-col') || cv.classList.contains('lay-mul') || cv.classList.contains('lay-soft') ? cv : cv.parentNode, op = host.style.opacity || cv.style.opacity; ctx.globalAlpha = op === '' ? 1 : Number(op); ctx.globalCompositeOperation = host.classList.contains('lay-col') ? 'color' : host.classList.contains('lay-mul') ? 'multiply' : host.classList.contains('lay-soft') ? 'soft-light' : 'source-over';
        const m = cv.style.transform.match(/^matrix\(([^(]*)\)$/); ctx.setTransform(1, 0, 0, 1, 0, top); if (m) { const v = m[1].split(',').map(Number); ctx.setTransform(v[0], v[1], v[2], v[3], v[4], v[5] + top); } try { ctx.drawImage(cv, 0, 0); } catch { tainted = true; } }
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.direction = 'ltr'; ctx.fillStyle = '#e8edf5'; ctx.font = `800 ${20 * pr}px system-ui, sans-serif`; ctx.fillText('HELLAS RECON', 16 * pr, 28 * pr);
      ctx.font = `${13 * pr}px system-ui, Tahoma, sans-serif`; ctx.fillStyle = '#93a1b8'; ctx.fillText(title, 16 * pr, 52 * pr);
      ctx.textAlign = 'right'; ctx.fillStyle = '#ff8a3d'; ctx.font = `800 ${16 * pr}px system-ui, sans-serif`; ctx.fillText('DexLab', Wd - 16 * pr, 28 * pr); ctx.font = `${12 * pr}px system-ui, Tahoma, sans-serif`; ctx.fillStyle = '#93a1b8'; lines.slice(0, 2).forEach((s2, i) => ctx.fillText(s2, Wd - 16 * pr, (48 + i * 15) * pr));
      // north arrow + scale bar
      const rot = M.map.getView().getRotation(), nx = Wd - 40 * pr, ny = top + 46 * pr; ctx.save(); ctx.translate(nx, ny); ctx.rotate(rot); ctx.fillStyle = 'rgba(12,14,19,.8)'; ctx.beginPath(); ctx.arc(0, 0, 22 * pr, 0, 7); ctx.fill(); ctx.fillStyle = '#ff5a3c'; ctx.beginPath(); ctx.moveTo(0, -17 * pr); ctx.lineTo(6 * pr, 4 * pr); ctx.lineTo(-6 * pr, 4 * pr); ctx.fill(); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = `800 ${11 * pr}px system-ui`; ctx.fillText('N', 0, 17 * pr); ctx.restore();
      const mpp = M.map.getView().getResolution() / pr, nice = [100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000].find((d) => d / mpp > 90 * pr) || 50000, bw = nice / mpp; ctx.fillStyle = 'rgba(12,14,19,.8)'; ctx.fillRect(14 * pr, out.height - 34 * pr, bw + 16 * pr, 26 * pr); ctx.fillStyle = '#fff'; ctx.fillRect(22 * pr, out.height - 16 * pr, bw, 3 * pr); ctx.textAlign = 'left'; ctx.font = `${11 * pr}px system-ui`; ctx.fillText(nice >= 1000 ? `${nice / 1000} km` : `${nice} m`, 22 * pr, out.height - 20 * pr);
      if (key && key.chips.length) { const kw = 150 * pr, x0 = 14 * pr, y0 = top + 12 * pr, hh = (26 + key.chips.length * 18) * pr; ctx.fillStyle = 'rgba(12,14,19,.84)'; ctx.fillRect(x0, y0, kw + 60 * pr, hh); ctx.fillStyle = '#fff'; ctx.font = `700 ${12 * pr}px system-ui, Tahoma`; ctx.direction = key.rtl ? 'rtl' : 'ltr'; ctx.textAlign = 'left'; ctx.fillText(key.title, x0 + 8 * pr, y0 + 17 * pr); ctx.font = `${11 * pr}px system-ui, Tahoma`; key.chips.forEach(([c, l], i) => { ctx.fillStyle = c; ctx.fillRect(x0 + 8 * pr, y0 + (26 + i * 18) * pr, 16 * pr, 12 * pr); ctx.fillStyle = '#e8edf5'; ctx.fillText(l, x0 + 30 * pr, y0 + (36 + i * 18) * pr); }); }
      try { res({ url: out.toDataURL('image/png'), tainted }); } catch { res({ url: null, tainted: true }); }
    });
    M.map.renderSync();
  });
}
export { P, LL };
M.P = P; M.LL = LL;
