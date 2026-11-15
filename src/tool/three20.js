// HELLAS RECON v20 — 3D of the whole study area at the full 200 m DEM, with the same tools as the flat map:
// points, areas, routes, drafts, hover mini cards, dragging. The science layer is blended INSIDE the terrain shader
// (hue from the class, light and detail from the image), routes are constant-width screen-space lines, and a compass
// gizmo + keyboard rotate, tilt and zoom. Relief is strengthened honestly: vertical exaggeration (shown), low sun,
// valley shading from the DEM, and an apparent surface texture from the CTX image (visual only, not a measurement).
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { S, t, X, $, N } from './util20.js';
import { M, LL, P, PT, RISK, CASE, ALT, routeColor } from './map20.js';
import { sunAt } from '../core/mars.js';
import { rockDensity } from '../core/hazard.js';
import { dCrit } from '../core/rover.js';
import { decodeDEM } from '../core/grid.js';
import { draggable } from './drag20.js';

const R_M = 3396190, KD = R_M * Math.PI / 180, LIFT = 14;
export const T3 = { on: false, exag: 3, hour: 8, rocks: true, chase: false, orbit: false, drawing: false, gmin: true };
let renderer, scene, camera, controls, group, terrain, ctxMesh, mat, sun, hemi, rover, rockMesh, rockKey = '', G, A, B, cosLat = 1, latC = 0, lonC = 0, zRef = 0, BB = null, baseCv = null, baseTx = null, imgs = {}, objs = null, detail = [], built = false, tip = null;
const U = { ovTone: { value: null }, ovCol: { value: null }, ovMul: { value: null }, ovDim: { value: null }, ovOn: { value: 0 }, ovOp: { value: 0.85 } }, LM = [];
const toXZ = (lat, lon) => [(lon - lonC) * KD * cosLat, -(lat - latC) * KD];
const fromXZ = (x, z) => ({ lat: latC - z / KD, lon: lonC + x / (KD * cosLat) });
const zAt = (lat, lon) => { if (G.inside(lat, lon)) { const v = G.elev(lat, lon); if (v === v) return v; } const v = B.elev(lat, lon); return v === v ? v : zRef; };
export const hAt = (lat, lon) => zAt(lat, lon) - zRef;
const mob = () => Math.min(window.innerWidth, window.innerHeight) < 700;
const BASIN = () => ({ w: B.lon0, s: B.lat0 + B.h * B.dlat, e: B.lon0 + B.w * B.dlon, n: B.lat0 });
const REG = () => ({ w: G.lon0, s: G.lat0 + G.h * G.dlat, e: G.lon0 + G.w * G.dlon, n: G.lat0 });
function loadImg(k, src) { if (imgs[k]) return imgs[k]; const im = new Image(); im.crossOrigin = 'anonymous'; im.src = src; imgs[k] = im.decode().then(() => im).catch(() => null); return imgs[k]; }
function drawGeo(x, img, ext, bb, W, H) {
  if (!img) return; const iw = img.width, ih = img.height, a = Math.max(ext.w, bb.w), b = Math.min(ext.e, bb.e), c = Math.max(ext.s, bb.s), d = Math.min(ext.n, bb.n); if (a >= b || c >= d) return;
  x.drawImage(img, (a - ext.w) / (ext.e - ext.w) * iw, (ext.n - d) / (ext.n - ext.s) * ih, (b - a) / (ext.e - ext.w) * iw, (d - c) / (ext.n - ext.s) * ih, (a - bb.w) / (bb.e - bb.w) * W, (bb.n - d) / (bb.n - bb.s) * H, (b - a) / (bb.e - bb.w) * W, (d - c) / (bb.n - bb.s) * H);
}
const ext4 = (e) => ({ w: e[0], s: e[1], e: e[2], n: e[3] });
function shade(nx, ny, hs, dxm, dym, dark) { const cv = document.createElement('canvas'); cv.width = nx; cv.height = ny; const x = cv.getContext('2d'), im = x.createImageData(nx, ny), D = im.data, Lv = [-0.5, 0.5, 0.7071];
  for (let r = 0; r < ny; r++) for (let c = 0; c < nx; c++) { const i = r * nx + c, zx = (hs[r * nx + Math.min(nx - 1, c + 1)] - hs[r * nx + Math.max(0, c - 1)]) / (2 * dxm), zy = (hs[Math.max(0, r - 1) * nx + c] - hs[Math.min(ny - 1, r + 1) * nx + c]) / (2 * dym), nl = Math.hypot(zx, zy, 1), v = Math.max(0, (-zx * Lv[0] - zy * Lv[1] + Lv[2]) / nl), g = dark ? 46 + 110 * v : 70 + 150 * v; D[i * 4] = g * 1.03; D[i * 4 + 1] = g * 0.9; D[i * 4 + 2] = g * 0.78; D[i * 4 + 3] = 255; }
  x.putImageData(im, 0, 0); return cv; }
function meshFor(bb, nx, ny, yOff, sample) {
  const pos = new Float32Array(nx * ny * 3), uv = new Float32Array(nx * ny * 2), ruv = new Float32Array(nx * ny * 2), hs = new Float32Array(nx * ny), R0 = REG();
  for (let r = 0; r < ny; r++) for (let c = 0; c < nx; c++) { const la = bb.n - (bb.n - bb.s) * r / (ny - 1), lo = bb.w + (bb.e - bb.w) * c / (nx - 1), k = r * nx + c, [x, z] = toXZ(la, lo), h = sample ? sample(r, c, la, lo) : hAt(la, lo); hs[k] = h; pos[k * 3] = x; pos[k * 3 + 1] = h + yOff; pos[k * 3 + 2] = z; uv[k * 2] = c / (nx - 1); uv[k * 2 + 1] = 1 - r / (ny - 1); ruv[k * 2] = (lo - R0.w) / (R0.e - R0.w); ruv[k * 2 + 1] = (la - R0.s) / (R0.n - R0.s); }
  const idx = new Uint32Array((nx - 1) * (ny - 1) * 6); let q = 0; for (let r = 0; r < ny - 1; r++) for (let c = 0; c < nx - 1; c++) { const a = r * nx + c, b = a + 1, d = a + nx, e = d + 1; idx[q++] = a; idx[q++] = d; idx[q++] = b; idx[q++] = b; idx[q++] = d; idx[q++] = e; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('ruv', new THREE.BufferAttribute(ruv, 2)); geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeVertexNormals(); return { geo, hs };
}
// terrain material: the layer is blended in the shader exactly like the flat map (blend «color» then «multiply»),
// in display (sRGB) space so both views show the same colours.
function overlayMat(map, bump) {
  const m = new THREE.MeshLambertMaterial({ map, bumpMap: map, bumpScale: bump });
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U);
    sh.vertexShader = 'attribute vec2 ruv; varying vec2 vRuv;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vRuv = ruv;');
    sh.fragmentShader = 'uniform sampler2D ovTone; uniform sampler2D ovCol; uniform sampler2D ovMul; uniform sampler2D ovDim; uniform float ovOn; uniform float ovOp; varying vec2 vRuv;\n' + sh.fragmentShader.replace('#include <map_fragment>', `vec4 sampledDiffuseColor = texture2D( map, vMapUv );
    if (vRuv.x >= 0.0 && vRuv.x <= 1.0 && vRuv.y >= 0.0 && vRuv.y <= 1.0) {
      vec3 b = pow(clamp(sampledDiffuseColor.rgb, 0.0, 1.0), vec3(1.0 / 2.2)); const vec3 LW = vec3(0.3, 0.59, 0.11);
      { vec3 tn = texture2D(ovTone, vRuv).rgb; float lb0 = dot(b, LW); vec3 c0 = tn + (lb0 - dot(tn, LW)); float l0 = dot(c0, LW), n0 = min(c0.r, min(c0.g, c0.b)), x0 = max(c0.r, max(c0.g, c0.b)); if (n0 < 0.0) c0 = l0 + (c0 - l0) * l0 / (l0 - n0 + 1e-5); if (x0 > 1.0) c0 = l0 + (c0 - l0) * (1.0 - l0) / (x0 - l0 + 1e-5); b = mix(b, c0, 0.9); }
      if (ovOn > 0.5) { vec4 oc = texture2D(ovCol, vRuv); float mu = texture2D(ovMul, vRuv).r;
        if (oc.a > 0.003) { vec3 s = oc.rgb; float lb = dot(b, LW); vec3 c = s + (lb - dot(s, LW)); float l = dot(c, LW), mn = min(c.r, min(c.g, c.b)), mx = max(c.r, max(c.g, c.b));
          if (mn < 0.0) c = l + (c - l) * l / (l - mn + 1e-5); if (mx > 1.0) c = l + (c - l) * (1.0 - l) / (mx - l + 1e-5); b = mix(b, c, oc.a * ovOp); }
        b *= mix(1.0, mu, ovOp); }
      b *= texture2D(ovDim, vRuv).r; sampledDiffuseColor.rgb = pow(b, vec3(2.2)); }
    diffuseColor *= sampledDiffuseColor;`); };
  return m;
}
const tex1 = (v) => { const cv = document.createElement('canvas'); cv.width = cv.height = 2; const x = cv.getContext('2d'); x.fillStyle = v; x.fillRect(0, 0, 2, 2); return new THREE.CanvasTexture(cv); };
function init3D(el) {
  G = X.G; A = X.assets; B = decodeDEM(A.basin); let s = 0; for (const v of G.z) s += v; zRef = s / G.z.length;
  renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, stencil: true }); renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.outputColorSpace = THREE.SRGBColorSpace; el.appendChild(renderer.domElement);
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(46, 1, 10, 8e6); group = new THREE.Group(); group.scale.y = T3.exag; scene.add(group);
  hemi = new THREE.HemisphereLight(0xf2dcc4, 0x3a2a20, 0.8); scene.add(hemi); sun = new THREE.DirectionalLight(0xfff1dd, 1.45); scene.add(sun); scene.add(sun.target);
  U.ovTone.value = tex1('#b0764a'); U.ovCol.value = tex1('rgba(0,0,0,0)'); U.ovMul.value = tex1('#fff'); U.ovDim.value = tex1('#fff');
  controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 60; controls.maxDistance = 1.6e6; controls.maxPolarAngle = Math.PI * 0.485; controls.screenSpacePanning = false; controls.autoRotateSpeed = 0.9;
  controls.addEventListener('end', () => { clearTimeout(T3.dt); T3.dt = setTimeout(updateDetail, 350); });
  controls.addEventListener('start', () => { T3.tw = null; });
  rover = buildRover(); rover.visible = false; group.add(rover);
  tip = document.createElement('div'); tip.id = 'tip3d'; tip.className = 'maptip'; tip.hidden = true; el.appendChild(tip);
  const cv = renderer.domElement; let down = null, drag = null;
  cv.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; tip.hidden = true; if (e.button > 0 || S.tool !== 'pt' || S.trip || S.presenting) return; const p = pick(e); if (!p) return; const ft = X.nearObj?.(p.lat, p.lon, tolAt(p)); if (ft?.get('kind') === 'pt') { drag = { id: ft.get('id'), moved: false }; controls.enabled = false; cv.setPointerCapture?.(e.pointerId); } });
  cv.addEventListener('pointermove', (e) => {
    if (drag) { if (Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) return; const p = pick(e); if (!p) return; drag.moved = true; drag.lat = p.lat; drag.lon = p.lon; const o = objs?.children.find((q) => q.userData.pid === drag.id); if (o) { const [x, z] = toXZ(p.lat, p.lon); o.position.set(x, hAt(p.lat, p.lon), z); } return; }
    if (e.buttons || e.pointerType === 'touch') return; const p = pick(e); if (!p) { tip.hidden = true; return; }
    const ft = X.nearObj?.(p.lat, p.lon, tolAt(p)), txt = (ft && M.miniCard?.(ft)) || M.onHover?.(p.lat, p.lon); if (!txt) { tip.hidden = true; return; }
    tip.hidden = false; tip.innerHTML = txt; tip.classList.toggle('mini', !!ft); cv.style.cursor = ft ? 'pointer' : T3.drawing ? 'crosshair' : '';
    const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, tw = tip.offsetWidth, th = tip.offsetHeight; let x = mx + 20, y = my + 18; if (x + tw > r.width - 6) x = Math.max(6, mx - 20 - tw); if (y + th > r.height - 6) y = Math.max(6, my - 18 - th); tip.style.left = `${x}px`; tip.style.top = `${y}px`; });
  cv.addEventListener('pointerup', (e) => {
    if (drag) { const d = drag; drag = null; controls.enabled = true; if (d.moved && d.lat !== undefined) { M.onDrag?.(d.id, d.lat, d.lon); down = null; return; } }
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return; const p = pick(e); if (!p) return; M.onClick?.(p.lat, p.lon, X.nearObj?.(p.lat, p.lon, tolAt(p) * (e.pointerType === 'touch' ? 2 : 1))); });
  cv.addEventListener('dblclick', (e) => { const p = pick(e); if (p) M.onDbl?.(p.lat, p.lon); });
  cv.addEventListener('pointerleave', () => (tip.hidden = true));
  document.addEventListener('keydown', onKey);
  new ResizeObserver(() => size(el)).observe(el); size(el);
}
// the DEM is stored in whole metres: on the very flat basin floor that makes 1 m terraces under a low Sun.
// A 3×3 binomial filter applied 8 times (σ ≈ 400 m) removes them. This is the DISPLAY surface only: cards always use the real DEM.
let ZS = null;
function smoothZ() { let a = Float32Array.from(G.z); const w = G.w, h = G.h; for (let pass = 0; pass < 8; pass++) { const b = new Float32Array(a.length); for (let r = 0; r < h; r++) { const r0 = Math.max(0, r - 1) * w, r1 = r * w, r2 = Math.min(h - 1, r + 1) * w; for (let c = 0; c < w; c++) { const c0 = Math.max(0, c - 1), c2 = Math.min(w - 1, c + 1); b[r1 + c] = (a[r0 + c0] + 2 * a[r0 + c] + a[r0 + c2] + 2 * a[r1 + c0] + 4 * a[r1 + c] + 2 * a[r1 + c2] + a[r2 + c0] + 2 * a[r2 + c] + a[r2 + c2]) / 16; } } a = b; } return a; }
async function build(stIn) {
  const bb = REG(); BB = bb; latC = (bb.n + bb.s) / 2; lonC = (bb.w + bb.e) / 2; cosLat = Math.cos(latC * Math.PI / 180);
  const st = stIn || +new URLSearchParams(location.search).get('q3d') || (mob() ? 2 : 1); T3.step = st; const nx = Math.ceil(G.w / st), ny = Math.ceil(G.h / st), wm = (bb.e - bb.w) * KD * cosLat, hm = (bb.n - bb.s) * KD;
  ZS = smoothZ(); const { geo, hs } = meshFor(bb, nx, ny, 0, (r, c) => ZS[Math.min(G.h - 1, r * st) * G.w + Math.min(G.w - 1, c * st)] - zRef);
  const maxT = Math.min(renderer.capabilities.maxTextureSize, mob() ? 2048 : 4096), Wt = maxT, Ht = Math.round(maxT * hm / wm);
  baseCv = document.createElement('canvas'); baseCv.width = Wt; baseCv.height = Ht; const x = baseCv.getContext('2d');
  x.drawImage(shade(nx, ny, hs, wm / (nx - 1), hm / (ny - 1)), 0, 0, Wt, Ht);
  drawGeo(x, await loadImg('reg', 'data:image/jpeg;base64,' + A.ctxRegion.b64), ext4(A.ctxRegion.extent), bb, Wt, Ht);
  if (M.aoCv) { x.globalCompositeOperation = 'multiply'; x.globalAlpha = 0.9; x.drawImage(M.aoCv, 0, 0, Wt, Ht); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; } // valleys darker (from the DEM)
  baseTx = new THREE.CanvasTexture(baseCv); baseTx.colorSpace = THREE.SRGBColorSpace; baseTx.anisotropy = renderer.capabilities.getMaxAnisotropy?.() || 8;
  mat = overlayMat(baseTx, 12); Object.assign(mat, { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp });
  terrain = new THREE.Mesh(geo, mat); group.add(terrain);
  const cb = BASIN(), c2 = meshFor(cb, 200, 160, -40), txb = new THREE.CanvasTexture(shade(200, 160, c2.hs, (cb.e - cb.w) * KD * cosLat / 199, (cb.n - cb.s) * KD / 159, true)); txb.colorSpace = THREE.SRGBColorSpace;
  ctxMesh = new THREE.Mesh(c2.geo, new THREE.MeshLambertMaterial({ map: txb, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.KeepStencilOp })); ctxMesh.renderOrder = 1; group.add(ctxMesh);
  for (const [k, im] of [['demo', A.ctxDemo], ...(A.ctxHi || []).map((h, i) => ['hi' + i, h])]) await addPatch(ext4(im.extent), await loadImg(k, 'data:image/jpeg;base64,' + im.b64), false);
  if (M.toneCv) setTex('ovTone', M.toneCv);
  built = true;
}
async function addPatch(e, img, online, lev = 0) {
  if (!img) return null; const wm = (e.e - e.w) * KD * cosLat, hm = (e.n - e.s) * KD, sp = lev ? 200 : 60, n = Math.max(lev ? 6 : 24, Math.min(lev ? 120 : 220, Math.round(Math.max(wm, hm) / sp))), nx = wm >= hm ? n : Math.max(6, Math.round(n * wm / hm)), ny = hm > wm ? n : Math.max(6, Math.round(n * hm / wm));
  const { geo } = meshFor(e, nx, ny, 1.5 + lev * 0.4, lev ? (r, c, la, lo) => hS(la, lo) : null); let tx;
  if (lev) { /* some server tiles are slightly malformed JPEGs: go through a canvas, and skip a tile that decodes to black */ const cv = document.createElement('canvas'); cv.width = img.naturalWidth || 512; cv.height = img.naturalHeight || 512; const x = cv.getContext('2d', { willReadFrequently: false }); x.drawImage(img, 0, 0); const pr = document.createElement('canvas'); pr.width = pr.height = 8; const px = pr.getContext('2d'); px.drawImage(cv, 0, 0, 8, 8); let mx = 0; try { const dd = px.getImageData(0, 0, 8, 8).data; for (let i = 0; i < dd.length; i += 4) mx = Math.max(mx, dd[i]); } catch { mx = 255; } if (mx < 10) { geo.dispose(); return null; } tx = new THREE.CanvasTexture(cv); } else { const cv = document.createElement('canvas'); cv.width = Math.min(4096, img.width); cv.height = Math.round(cv.width * img.height / img.width); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); tx = new THREE.CanvasTexture(cv); }
  tx.needsUpdate = true; tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; const m = overlayMat(tx, lev ? 3 : 6); Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -2 - lev, polygonOffsetUnits: -2 - lev * 2 });
  const mesh = new THREE.Mesh(geo, m); mesh.renderOrder = 0.5 + lev * 0.01; mesh.userData = { e, online }; group.add(mesh); detail.push(mesh); return mesh;
}
// smoothed height (the same surface as the terrain mesh), bilinear
function hS(la, lo) { if (!ZS || !G.inside(la, lo)) return hAt(la, lo); const r = Math.max(0, Math.min(G.h - 1.001, G.rowOf(la))), c = Math.max(0, Math.min(G.w - 1.001, G.colOf(lo))), r0 = Math.floor(r), c0 = Math.floor(c), fr = r - r0, fc = c - c0, i = r0 * G.w + c0; return (ZS[i] * (1 - fc) + ZS[i + 1] * fc) * (1 - fr) + (ZS[i + G.w] * (1 - fc) + ZS[i + G.w + 1] * fc) * fr - zRef; }
// online imagery in the 3D view: the SAME CTX tiles as the flat map, as a pyramid.
// Level 10 (20 m/px), 11 (10 m) and 12 (5 m) in rings around the target, sized by the viewing distance; tiles that fall out of view are released, so GPU memory stays bounded (≈ 90 tiles at most).
const TP = new Map(); let tpBusy = 0;
const TURL = (L, r, c) => `https://astro.arcgis.com/arcgis/rest/services/OnMars/CTX1/MapServer/tile/${L}/${r}/${c}`;
function ringTiles(L, c, radM, cap) {
  const dd = 180 / 2 ** L, R0 = REG(), dLa = radM / KD, dLo = radM / (KD * cosLat), out = [];
  const r0 = Math.floor((90 - Math.min(R0.n, c.lat + dLa)) / dd), r1 = Math.floor((90 - Math.max(R0.s, c.lat - dLa)) / dd), c0 = Math.floor((Math.max(R0.w, c.lon - dLo) + 180) / dd), c1 = Math.floor((Math.min(R0.e, c.lon + dLo) + 180) / dd);
  for (let r = r0; r <= r1; r++) for (let q = c0; q <= c1; q++) { const la = 90 - (r + 0.5) * dd, lo = -180 + (q + 0.5) * dd; out.push({ L, r, c: q, d: Math.hypot((la - c.lat) * KD, (lo - c.lon) * KD * cosLat) }); }
  return out.sort((a, b) => a.d - b.d).slice(0, cap);
}
async function needTile(q) {
  const key = `${q.L}/${q.r}/${q.c}`, now = performance.now(), have = TP.get(key); if (have) { have.used = now; return; } const rec = { used: now, mesh: null, L: q.L }; TP.set(key, rec); tpBusy++;
  const im = await loadImg('t' + key, TURL(q.L, q.r, q.c)); tpBusy--; if (!im || !im.naturalWidth) { rec.failed = true; return; } if (!TP.has(key)) return; if (!T3.on && !built) return;
  const dd = 180 / 2 ** q.L; rec.mesh = await addPatch({ w: -180 + q.c * dd, e: -180 + (q.c + 1) * dd, n: 90 - q.r * dd, s: 90 - (q.r + 1) * dd }, im, true, q.L - 9); gizNote();
}
function dropTile(key) { const rec = TP.get(key); if (!rec) return; TP.delete(key); const m = rec.mesh; if (m) { group.remove(m); detail = detail.filter((x) => x !== m); m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); } }
async function updateDetail() {
  if (!T3.on || !S.online || !built) return; const d = camera.position.distanceTo(controls.target), c = fromXZ(controls.target.x, controls.target.z), want = [], phone = mob();
  if (d < 26000) want.push(...ringTiles(12, c, Math.max(4000, d * 0.75), phone ? 9 : 25));
  if (d < 80000) want.push(...ringTiles(11, c, Math.max(9000, d * 0.9), phone ? 9 : 30));
  if (d < 170000) want.push(...ringTiles(10, c, Math.max(22000, d * 0.95), phone ? 12 : 36)); // farther out the embedded image (≈ 50 m/px) already exceeds what the screen can show
  const keep = new Set(want.map((q) => `${q.L}/${q.r}/${q.c}`)); for (const q of want) needTile(q);
  for (const L of [10, 11, 12]) { const old = [...TP.entries()].filter(([k, v]) => v.L === L && !keep.has(k)).sort((a, b) => a[1].used - b[1].used); for (let i = 0; i < old.length - (phone ? 4 : 10); i++) dropTile(old[i][0]); }
  gizNote();
}
function gizNote() { const el = $('#giz .gimg'); if (!el) return; const n = { 10: 0, 11: 0, 12: 0 }; for (const v of TP.values()) if (v.mesh) n[v.L]++; el.textContent = S.online ? t(`صور السطح: ${n[10]} بلاطة بدقة 20 م · ${n[11]} بدقة 10 م · ${n[12]} بدقة 5 م (تُحمَّل حول الهدف عند الاقتراب)`, `Surface images: ${n[10]} tiles at 20 m · ${n[11]} at 10 m · ${n[12]} at 5 m (loaded around the target as you approach)`) : t('بلا إنترنت: صورة المنطقة المضمّنة (نحو 50 م للبكسل) وصور 5 م حول المواقع فقط.', 'Offline: the embedded area image (about 50 m per pixel) and 5 m images around the sites only.'); }
export function detailFor() { setTimeout(updateDetail, 900); }
const FT = { n: 0, s: 0, last: 0, done: false };
function perf() { const now = performance.now(); if (FT.last) { FT.s += now - FT.last; FT.n++; } FT.last = now; if (!FT.done && FT.n >= 40) { FT.done = true; if (FT.s / FT.n > 70 && T3.step === 1) { const st = 2, nx = Math.ceil(G.w / st), ny = Math.ceil(G.h / st), { geo } = meshFor(BB, nx, ny, 0, (r, c) => ZS[Math.min(G.h - 1, r * st) * G.w + Math.min(G.w - 1, c * st)] - zRef); terrain.geometry.dispose(); terrain.geometry = geo; T3.step = 2; } } }
function size(el) { const w = el.clientWidth || 800, h = el.clientHeight || 600; renderer.setSize(w, h, false); renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%'; camera.aspect = w / h; camera.updateProjectionMatrix(); for (const m of LM) m.resolution.set(w, h); T3.vw = w; T3.vh = h; }
// picking: march the view ray over the height field (no mesh ray-casting: 1.7 M triangles would be slow)
const ray = new THREE.Raycaster(), v2 = new THREE.Vector2();
function pick(e) {
  const r = renderer.domElement.getBoundingClientRect(); v2.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(v2, camera); const o = ray.ray.origin, d = ray.ray.direction;
  const below = (tt) => { const x = o.x + d.x * tt, y = o.y + d.y * tt, z = o.z + d.z * tt, q = fromXZ(x, z); return y <= hAt(q.lat, q.lon) * T3.exag; };
  let t0 = 0, t1 = 0; for (let k = 0; k < 900; k++) { t1 = t0 + Math.max(60, t0 * 0.012); if (below(t1)) { for (let i = 0; i < 14; i++) { const m = (t0 + t1) / 2; if (below(m)) t1 = m; else t0 = m; } const q = fromXZ(o.x + d.x * t1, o.z + d.z * t1); q.dist = t1; return q; } t0 = t1; if (t0 > 4e6) break; }
  return null;
}
const tolAt = (p) => Math.max(120, (p.dist || 20000) * 2 * Math.tan(camera.fov * Math.PI / 360) / (T3.vh || 600) * 13);
const pinH = () => Math.max(40, Math.min(2500, (camera?.position.distanceTo(controls.target) || 20000) * 0.04)) * 2 / T3.exag;
function setView(az, pol, dist) { const sp = new THREE.Spherical(Math.max(controls.minDistance, Math.min(controls.maxDistance, dist)), Math.max(0.05, Math.min(controls.maxPolarAngle, pol)), az); camera.position.setFromSpherical(sp).add(controls.target); controls.update(); }
const view = () => ({ az: controls.getAzimuthalAngle(), pol: controls.getPolarAngle(), dist: controls.getDistance() });
function loop() {
  if (!T3.on) return;
  if (T3.tw) { const w = T3.tw, k = Math.min(1, (performance.now() - w.t0) / w.dur), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2; controls.target.lerpVectors(w.a, w.b, e); let da = w.az1 - w.az0; da = Math.atan2(Math.sin(da), Math.cos(da)); setView(w.az0 + da * e, w.p0 + (w.p1 - w.p0) * e, Math.exp(Math.log(w.d0) + (Math.log(w.d1) - Math.log(w.d0)) * e)); if (k >= 1) { T3.tw = null; updateDetail(); } }
  controls.autoRotate = T3.orbit && !T3.chase && !T3.tw; controls.update();
  if (T3.chase && T3.follow) { const { x, y, z, hx, hz } = T3.follow, tgt = new THREE.Vector3(x, y, z); controls.target.lerp(tgt, 0.2); const want = new THREE.Vector3(x - hx * 520, y + 260, z - hz * 520); camera.position.lerp(want, 0.08); }
  const d = camera.position.distanceTo(controls.target); if (T3.rocks && d < 2500 && X.hz) rocksAround(); else if (rockMesh) rockMesh.visible = false;
  if (objs) { const h = pinH(); for (const o of objs.children) if (o.userData.pin) { o.userData.pin.scale.y = h / 300; o.userData.lab.position.y = h; } }
  if (RM.length) { const rw = Math.max(16, Math.min(4000, d * 0.011)); for (const [m, f] of RM) m.linewidth = rw * f; }
  const ring = $('#giz .gring'); if (ring) ring.style.transform = `rotate(${controls.getAzimuthalAngle()}rad)`;
  if (S.online && (T3.fr = (T3.fr || 0) + 1) % 45 === 0 && tpBusy < 4) updateDetail();
  renderer.render(scene, camera);
}
// ---- Perseverance to scale: 3.0 × 2.7 × 2.2 m (NASA/JPL); enlarged with distance so it stays visible ----
function buildRover() {
  const g = new THREE.Group(), body = new THREE.MeshLambertMaterial({ color: 0xe8e4dc }), dark = new THREE.MeshLambertMaterial({ color: 0x333333 });
  const b = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 2.0), body); b.position.y = 1.15; g.add(b); const mast = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.2, 0.2), body); mast.position.set(0.9, 2.1, 0.5); g.add(mast);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.3), dark); head.position.set(0.9, 2.2, 0.5); g.add(head);
  for (const x of [-1.2, 0, 1.2]) for (const z of [-1.2, 1.2]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.2625, 0.2625, 0.4, 16), dark); w.rotation.x = Math.PI / 2; w.position.set(x, 0.2625, z); g.add(w); }
  const halo = new THREE.Mesh(new THREE.RingGeometry(9, 12, 40), new THREE.MeshBasicMaterial({ color: 0xffcc66, side: THREE.DoubleSide, depthTest: false })); halo.rotation.x = -Math.PI / 2; halo.position.y = 0.5; halo.renderOrder = 9; g.add(halo); return g;
}
export function rover3d(lat, lon, heading) {
  if (!T3.on || !rover) return; if (lat === undefined) { rover.visible = false; T3.follow = null; return; } const [x, z] = toXZ(lat, lon), y = hAt(lat, lon);
  rover.visible = true; rover.position.set(x, y, z); rover.rotation.y = -heading + Math.PI / 2; const sc = Math.min(40, Math.max(1, camera.position.distanceTo(controls.target) / 900)); rover.scale.set(sc, sc / T3.exag, sc);
  T3.follow = { x, y: y * T3.exag, z, hx: Math.sin(heading), hz: -Math.cos(heading) };
}
export function chase(on) { T3.chase = !!on; if (!on) T3.follow = null; }
// ---- statistical rocks (Golombek's law from THEMIS rock cover), positions illustrative ----
function rocksAround() {
  const tg = controls.target, p = fromXZ(tg.x, tg.z), key = `${Math.round(tg.x / 300)}|${Math.round(tg.z / 300)}`;
  if (rockMesh && rockKey === key) { rockMesh.visible = true; return; } rockKey = key; if (rockMesh) { group.remove(rockMesh); rockMesh.geometry.dispose(); }
  const Dmin = dCrit(), rr = Math.round(G.rowOf(p.lat)), cc = Math.round(G.colOf(p.lon)), kHat = X.hz?.kHat; if (!kHat) return;
  const MAX = 30000, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); let n = 0, seed = (rr * 7919 + cc) >>> 0; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 0), new THREE.MeshLambertMaterial({ color: 0x8a7462 }), MAX);
  for (let dr = -4; dr <= 4; dr++) for (let dc = -4; dc <= 4; dc++) { const r2 = rr + dr, c2 = cc + dc; if (r2 < 0 || c2 < 0 || r2 >= G.h || c2 >= G.w) continue; const k = kHat[r2 * G.w + c2]; if (!(k > 0.005)) continue;
    const qq = 1.79 + 0.152 / k, Nn = Math.round(rockDensity(k, Dmin) * G.dxRow[r2] * G.dy); seed = ((r2 * 92821) ^ (c2 * 68917)) >>> 0;
    for (let i = 0; i < Nn && n < MAX; i++) { const D = Dmin - Math.log(rnd() + 1e-9) / qq; if (rnd() > (Dmin / D) ** 2) continue; const la = G.latOf(r2) + (rnd() - 0.5) * G.dlat, lo = G.lonOf(c2) + (rnd() - 0.5) * G.dlon, [x, z] = toXZ(la, lo); e.set(rnd() * 3, rnd() * 3, rnd() * 3); q.setFromEuler(e); m4.compose(new THREE.Vector3(x, hAt(la, lo) + D * 0.12, z), q, new THREE.Vector3(D, D * 0.5 / T3.exag, D * (0.7 + 0.5 * rnd()))); mesh.setMatrixAt(n++, m4); } }
  mesh.count = n; mesh.instanceMatrix.needsUpdate = true; rockMesh = mesh; group.add(mesh);
}
function label(txt, color, big) { const cv = document.createElement('canvas'), x = cv.getContext('2d'), fs = big ? 30 : 26, font = `800 ${fs}px system-ui, Tahoma, sans-serif`; x.font = font; const w = Math.max(fs + 14, Math.ceil(x.measureText(txt).width) + 22); cv.width = w; cv.height = fs + 18; x.font = font; x.fillStyle = color; x.strokeStyle = CASE; x.lineWidth = 3; x.beginPath(); x.roundRect(2, 2, w - 4, fs + 14, 14); x.fill(); x.stroke(); x.fillStyle = CASE; x.textBaseline = 'middle'; x.textAlign = 'center'; x.direction = S.lang === 'ar' ? 'rtl' : 'ltr'; x.fillText(txt, w / 2, (fs + 18) / 2 + 1); const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, depthTest: false, sizeAttenuation: false })); sp.scale.set(w / 1900, (fs + 18) / 1900 / T3.exag, 1); sp.center.set(0.5, 0); sp.renderOrder = 12; return sp; }
// ---- constant-width lines draped on the ground (dark casing + colour), like the flat map ----
function drape(pts, close) {
  const out = [], src = close ? [...pts, pts[0]] : pts;
  for (let i = 0; i < src.length; i++) { const [la, lo] = src[i]; if (i) { const [a, b] = src[i - 1], dm = Math.hypot((la - a) * KD, (lo - b) * KD * cosLat), n = Math.min(400, Math.ceil(dm / 150)); for (let k = 1; k < n; k++) { const q = a + (la - a) * k / n, w = b + (lo - b) * k / n, [x, z] = toXZ(q, w); out.push(x, hAt(q, w) + LIFT, z); } } const [x, z] = toXZ(la, lo); out.push(x, hAt(la, lo) + LIFT, z); }
  return out;
}
function lmat(color, w, dash) { const m = new LineMaterial({ color, linewidth: w, dashed: !!dash, dashSize: dash || 1, gapSize: dash ? dash * 0.65 : 0, transparent: true, depthTest: false, depthWrite: false }); m.resolution.set(T3.vw || 800, T3.vh || 600); LM.push(m); return m; }
function fat(pts, color, w, o = {}) {
  const g = new THREE.Group(), pos = drape(pts, o.close); if (pos.length < 6) return g; const geo = new LineGeometry(); geo.setPositions(pos);
  const a = new Line2(geo, lmat(0x12151b, w + 3.4)); a.renderOrder = o.top ? 7 : 5; g.add(a); const b = new Line2(geo, lmat(color, w, o.dash)); if (o.dash) b.computeLineDistances(); b.renderOrder = o.top ? 8 : 6; g.add(b); return g;
}
const RM = [];
function road(pts, color, main, dash) {
  const g = new THREE.Group(), pos = drape(pts, false); if (pos.length < 6) return g; const geo = new LineGeometry(); geo.setPositions(pos);
  const strip = (c, op, f, ro) => { const m = new LineMaterial({ color: c, linewidth: 40, worldUnits: true, transparent: true, opacity: op, depthTest: false, depthWrite: false }); m.resolution.set(T3.vw || 800, T3.vh || 600); LM.push(m); RM.push([m, f * (main ? 1 : 0.7)]); const l = new Line2(geo, m); l.renderOrder = ro; g.add(l); };
  strip(0x26180f, 0.3, 1.7, 5); strip(0x342116, 0.85, 1, 5.2); strip(0xd6bea0, 0.82, 0.64, 5.4);
  const th = new Line2(geo, lmat(color, main ? 1.6 : 1.4, dash ? 260 : 0)); if (dash) th.computeLineDistances(); th.renderOrder = main ? 8 : 6; g.add(th); return g;
}
function dots(list, color, px) { const pos = []; for (const [la, lo] of list) { const [x, z] = toXZ(la, lo); pos.push(x, hAt(la, lo) + LIFT * 1.5, z); } const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); const cv = document.createElement('canvas'); cv.width = cv.height = 32; const x = cv.getContext('2d'); x.beginPath(); x.arc(16, 16, 12, 0, 7); x.fillStyle = color; x.fill(); x.lineWidth = 4; x.strokeStyle = CASE; x.stroke(); const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; const p = new THREE.Points(geo, new THREE.PointsMaterial({ map: tx, size: px * (window.devicePixelRatio > 1 ? 1.6 : 1), sizeAttenuation: false, transparent: true, depthTest: false })); p.renderOrder = 8; return p; }
const TG = () => ({ p: t('ن', 'P'), r: t('م', 'R'), a: t('س', 'A') });
// ---- all objects: points (pins), routes, areas, the draft being drawn, suggested sites ----
export function refreshObjs() {
  if (!group || !built) return; if (objs) { group.remove(objs); objs.traverse((o) => { if (o.geometry && !o.isSprite) o.geometry.dispose?.(); if (o.material) { const i = LM.indexOf(o.material); if (i >= 0) LM.splice(i, 1); const j = RM.findIndex((q) => q[0] === o.material); if (j >= 0) RM.splice(j, 1); o.material.map?.dispose?.(); o.material.dispose?.(); } }); }
  objs = new THREE.Group(); group.add(objs); const T = TG(), sel = S.sel;
  for (const a of S.areas) { if (a.hidden) continue; const on = sel?.kind === 'area' && sel.id === a.id, pts = a.ring.slice(0, -1).map(([lo, la]) => [la, lo]); objs.add(fat(pts, PT, on ? 3.4 : 2.4, { close: true, dash: on ? 0 : 700 })); const sp = label(`${T.a}${a.n}`, PT); const [x, z] = toXZ(pts[0][0], pts[0][1]); sp.position.set(x, hAt(pts[0][0], pts[0][1]) + 60, z); objs.add(sp); }
  for (const r of S.routes) { const rs = r.res?.routes; if (!rs || r.hidden) continue; const on = sel?.kind === 'route' && sel.id === r.id, u = rs.find((q) => q.key === 'user'), col = routeColor(r);
    const ln = (q) => (q.disp && q.disp.pts.length > 1 ? q.disp.pts : q.path); if (on) for (const q of rs) if (q.key !== 'user') objs.add(road(ln(q), ALT[q.key], false, true));
    objs.add(road(ln(u), col, true, false)); const mid = u.path[Math.floor(u.path.length / 2)], sp = label(`${T.r}${r.n}`, col), [x, z] = toXZ(mid[0], mid[1]); sp.position.set(x, hAt(mid[0], mid[1]) + 80, z); objs.add(sp);
    if (on) { const mk = []; let last = -99; u.rows.forEach((q, k) => { if (!((q.p || 0) > 0.3 || q.blocked) || k - last < 8) return; last = k; mk.push([q.lat, q.lon]); }); if (mk.length) objs.add(dots(mk, RISK, 11)); } }
  const dr = S.draft || []; if (dr.length) { if (dr.length >= 2) objs.add(fat(dr, PT, 3, { close: S.tool === 'area' && dr.length >= 3, dash: S.tool === 'area' ? 500 : 0 })); objs.add(dots(dr, PT, 13)); }
  if (S.tool === 'route' && S.rdraft?.length >= 2) { const q = S.rdraft.map((id) => S.pts.find((p) => p.id === id)).filter(Boolean).map((p) => [p.lat, p.lon]); objs.add(fat(q, '#ffffff', 2.2, { dash: 600 })); }
  for (const p of S.pts) { if (p.hidden) continue; const [x, z] = toXZ(p.lat, p.lon), y = hAt(p.lat, p.lon), on = sel?.kind === 'pt' && sel.id === p.id, g = new THREE.Group(); g.position.set(x, y, z); g.userData.pid = p.id;
    const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 300, 0)]), new THREE.LineBasicMaterial({ color: on ? 0xffffff : 0xffcc66, depthTest: false })); ln.renderOrder = 9; g.add(ln);
    const sp = label(`${T.p}${p.n}${p.name ? ' ' + p.name : ''}`, on ? '#ffffff' : PT, on); sp.position.set(0, 300, 0); g.add(sp); g.userData.pin = ln; g.userData.lab = sp; objs.add(g); }
  for (const s of X.decision?.sites || []) { if (S.pts.some((p) => Math.abs(p.lat - s.lat) + Math.abs(p.lon - s.lon) < 0.004)) continue; const [x, z] = toXZ(s.lat, s.lon), sp = label('◆ ' + (s.tag?.[S.lang] || ''), '#d6dbe3'); sp.position.set(x, hAt(s.lat, s.lon) + 60, z); objs.add(sp); }
  dimTex();
}
// the science layer (same two canvases as the flat map) and the dimming outside the focused area
function setTex(key, cv, srgb) { const old = U[key].value, tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.NoColorSpace; tx.anisotropy = 4; tx.generateMipmaps = false; tx.minFilter = THREE.LinearFilter; tx.magFilter = THREE.LinearFilter; U[key].value = tx; old?.dispose?.(); void srgb; }
export function refreshOverlay() {
  if (!T3.on || !built) return; const p = M.main && S.main ? M.main : null;
  if (p) { setTex('ovCol', p.col); setTex('ovMul', mulWithLines(p)); U.ovOn.value = 1; U.ovOp.value = S.op[S.main] ?? 0.85; } else U.ovOn.value = 0;
}
// the darkening canvas at 2× with the class boundary lines drawn in (so boundaries are curved lines in 3D too)
function mulWithLines(p) {
  if (!p.lines) return p.mul; const k = mob() ? 2 : 3, cv = document.createElement('canvas'); cv.width = p.mul.width * k; cv.height = p.mul.height * k; const x = cv.getContext('2d'); x.imageSmoothingEnabled = true; x.drawImage(p.mul, 0, 0, cv.width, cv.height);
  x.strokeStyle = 'rgba(128,128,128,.9)'; x.lineWidth = 1.15; x.lineCap = 'round'; x.beginPath(); const iso = S.iso; for (const a of p.lines.buckets) for (let i = 0; i < a.length; i += 5) { if (iso !== null && iso !== undefined && a[i] !== iso && a[i] !== iso + 1) continue; x.moveTo((a[i + 1] + 0.5) * k, (a[i + 2] + 0.5) * k); x.lineTo((a[i + 3] + 0.5) * k, (a[i + 4] + 0.5) * k); } x.stroke(); return cv;
}
function dimTex() {
  const a = S.sel?.kind === 'area' && S.focus ? S.areas.find((q) => q.id === S.sel.id) : null, key = a ? JSON.stringify(a.ring) : ''; if (T3.dimKey === key) return; T3.dimKey = key;
  const cv = document.createElement('canvas'); if (!a) { cv.width = cv.height = 2; const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 2, 2); setTex('ovDim', cv); return; }
  cv.width = 1008; cv.height = 830; const x = cv.getContext('2d'), R0 = REG(); x.fillStyle = '#a0a0a0'; x.fillRect(0, 0, 1008, 830); x.fillStyle = '#fff'; x.beginPath(); a.ring.forEach(([lo, la], i) => { const px = (lo - R0.w) / (R0.e - R0.w) * 1008, py = (R0.n - la) / (R0.n - R0.s) * 830; if (i) x.lineTo(px, py); else x.moveTo(px, py); }); x.fill(); setTex('ovDim', cv);
}
// ---- Sun & sky (Mars24 at the chosen local hour) ----
export function setSun() {
  const day = Date.UTC(2026, 10, 14); let best = day, bd = 99; for (let tt = day; tt < day + 26 * 3600e3; tt += 600e3) { const h = sunAt(tt, latC, lonC).ltst, dd = Math.abs(h - T3.hour); if (dd < bd) { bd = dd; best = tt; } } const s = sunAt(best, latC, lonC), el = s.elev, az = s.az;
  const e = Math.max(4, el) * Math.PI / 180, a = az * Math.PI / 180, D = 6e5; sun.position.set(Math.sin(a) * Math.cos(e) * D, Math.sin(e) * D, -Math.cos(a) * Math.cos(e) * D); sun.target.position.set(0, 0, 0);
  sun.intensity = el > 0 ? Math.min(3.4, 1.2 / Math.max(0.14, Math.sin(e))) : 0.1; hemi.intensity = el > 0 ? 1.15 : 0.25;
  const k = Math.max(0, Math.min(1, (el - 2) / 18)), sky = el < -3 ? new THREE.Color('#0d0f16') : new THREE.Color('#5d7ea6').lerp(new THREE.Color('#c99a6e'), k);
  const gc = document.createElement('canvas'); gc.width = 2; gc.height = 256; const gx = gc.getContext('2d'), gr = gx.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#' + sky.clone().multiplyScalar(0.35).getHexString()); gr.addColorStop(0.75, '#' + sky.clone().multiplyScalar(0.8).getHexString()); gr.addColorStop(1, '#' + sky.getHexString()); gx.fillStyle = gr; gx.fillRect(0, 0, 2, 256); const bt = new THREE.CanvasTexture(gc); bt.colorSpace = THREE.SRGBColorSpace; scene.background?.dispose?.(); scene.background = bt; scene.fog = new THREE.FogExp2(sky, 1 / 9e5); T3.sunEl = el;
}
// ---- the gizmo: compass ring to rotate, tilt, zoom, north, fit, orbit, exaggeration, sun hour ----
function gizmo(on) {
  let el = $('#giz'); if (!on) { if (el) el.hidden = true; return; } if (!el) { el = document.createElement('div'); el.id = 'giz'; el.className = 'float'; el.dataset.help = 'giz'; $('#mapwrap').appendChild(el); gizEvents(el); }
  el.hidden = false; const v = view();
  el.innerHTML = `<div class="gtop"><div class="gring" data-help="giz.ring" title="${t('اسحب الحلقة لتدوير المشهد', 'drag the ring to rotate the scene')}"><b>N</b><i></i></div><div class="gb"><button data-gz="0.7" title="${t('قرّب', 'zoom in')}">＋</button><button data-gz="1.4" title="${t('أبعد', 'zoom out')}">－</button><button data-gn title="${t('الشمال للأعلى', 'north up')}">⇧</button><button data-gf title="${t('كل المنطقة', 'whole area')}">⌂</button><button data-go class="${T3.orbit ? 'on' : ''}" title="${t('دوران تلقائي حول الهدف', 'auto-orbit the target')}">⟳</button><button data-gm title="${t('صغّر', 'minimise')}">▾</button></div></div>
  <div class="gs"><label data-help="giz.tilt">${t('الإمالة', 'Tilt')}<input type="range" data-tilt min="5" max="87" step="1" value="${Math.round(v.pol * 180 / Math.PI)}"></label>
  <label data-help="giz.exag">${t('تضخيم الارتفاع', 'Vertical exaggeration')} <b>×${N(T3.exag)}</b><input type="range" data-exag min="1" max="6" step="0.5" value="${T3.exag}"></label>
  <label data-help="giz.sun">${t('ساعة الشمس', 'Sun hour')} <b>${N(T3.hour + ':00')}</b><input type="range" data-hour min="6" max="18" step="1" value="${T3.hour}"></label>
  <small class="mut">${t(`الارتفاعات مضخّمة ×${T3.exag} للرؤية؛ الأرقام في البطاقات حقيقية. دقة التضاريس 200 م (منعّمة قليلاً للعرض)، وملمس السطح من صورة CTX للإيضاح فقط.`, `Heights are exaggerated ×${T3.exag} for viewing; card numbers are real. Terrain is 200 m (lightly smoothed for display); the surface texture comes from the CTX image and is visual only.`)} <span class="kbd">Q/E · W/S · ←↑↓→ · +/−</span></small><small class="mut gimg"></small></div>`; gizNote();
  draggable(el, 'giz'); el.classList.toggle('min', !!T3.gmin);
}
function gizEvents(el) {
  el.addEventListener('input', (e) => { const d = e.target.dataset; if (d.exag !== undefined) { T3.exag = +e.target.value; group.scale.y = T3.exag; rockKey = ''; refreshObjs(); e.target.previousElementSibling.innerHTML = '×' + N(T3.exag); $('#giz small').firstChild.textContent = t(`الارتفاعات مضخّمة ×${T3.exag} للرؤية؛ الأرقام في البطاقات حقيقية. دقة التضاريس 200 م، وملمس السطح من صورة CTX للإيضاح فقط. `, `Heights are exaggerated ×${T3.exag} for viewing; card numbers are real. Terrain is 200 m; the surface texture comes from the CTX image and is visual only. `); } else if (d.hour !== undefined) { T3.hour = +e.target.value; setSun(); e.target.previousElementSibling.innerHTML = N(T3.hour + ':00'); } else if (d.tilt !== undefined) { const v = view(); T3.tw = null; setView(v.az, +e.target.value * Math.PI / 180, v.dist); } });
  el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset, v = view(); T3.tw = null;
    if (d.gz) setView(v.az, v.pol, v.dist * +d.gz); else if ('gn' in d) tween(null, 0, v.pol, v.dist); else if ('gf' in d) fitAll(); else if ('go' in d) { T3.orbit = !T3.orbit; b.classList.toggle('on', T3.orbit); } else if ('gm' in d) { T3.gmin = !T3.gmin; el.classList.toggle('min', T3.gmin); } });
  let rot = null; const ang = (e, r) => Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2));
  el.addEventListener('pointerdown', (e) => { const ring = e.target.closest('.gring'); if (!ring) return; e.stopPropagation(); e.preventDefault(); const r = ring.getBoundingClientRect(); rot = { r, a0: ang(e, r), az0: view().az }; ring.setPointerCapture?.(e.pointerId); T3.tw = null; T3.orbit = false; }, true);
  el.addEventListener('pointermove', (e) => { if (!rot) return; const v = view(); setView(rot.az0 + (ang(e, rot.r) - rot.a0), v.pol, v.dist); });
  const end = () => { rot = null; }; el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}
function onKey(e) {
  if (!T3.on || e.target.matches?.('input, select, textarea') || e.ctrlKey || e.metaKey || S.presenting) return; const k = e.key.toLowerCase(), v = view(); let used = true;
  if (k === 'q') setView(v.az - 0.12, v.pol, v.dist); else if (k === 'e') setView(v.az + 0.12, v.pol, v.dist); else if (k === 'w') setView(v.az, v.pol - 0.06, v.dist); else if (k === 's') setView(v.az, v.pol + 0.06, v.dist);
  else if (k === '+' || k === '=') setView(v.az, v.pol, v.dist * 0.8); else if (k === '-' || k === '_') setView(v.az, v.pol, v.dist * 1.25);
  else if (k.startsWith('arrow')) { const f = new THREE.Vector3(-Math.sin(v.az), 0, -Math.cos(v.az)), r = new THREE.Vector3(Math.cos(v.az), 0, -Math.sin(v.az)), st = v.dist * 0.09, mv = k === 'arrowup' ? f : k === 'arrowdown' ? f.negate() : k === 'arrowright' ? r : r.negate(); mv.multiplyScalar(st); controls.target.add(mv); camera.position.add(mv); const q = fromXZ(controls.target.x, controls.target.z); controls.target.y = hAt(q.lat, q.lon) * T3.exag; clearTimeout(T3.dt); T3.dt = setTimeout(updateDetail, 500); }
  else used = false; if (used) { T3.tw = null; e.preventDefault(); const sl = $('#giz [data-tilt]'); if (sl) sl.value = Math.round(view().pol * 180 / Math.PI); }
}
function tween(target, az, pol, dist, dur = 900) { const v = view(); T3.tw = { t0: performance.now(), dur, a: controls.target.clone(), b: target || controls.target.clone(), az0: v.az, az1: az ?? v.az, p0: v.pol, p1: pol ?? v.pol, d0: v.dist, d1: dist ?? v.dist }; }
// fly so the given places fill the view (keeps the current heading, oblique look)
export function fit3D(pts, o = {}) {
  if (!T3.on || !pts?.length) return; let a = 90, b = -90, c = 360, d = -360; for (const [la, lo] of pts) { a = Math.min(a, la); b = Math.max(b, la); c = Math.min(c, lo); d = Math.max(d, lo); }
  const la = (a + b) / 2, lo = (c + d) / 2, [x, z] = toXZ(la, lo), rad = Math.hypot((b - a) * KD, (d - c) * KD * cosLat) / 2, dist = Math.max(o.min || 9000, rad * (rad > 60000 ? 1.75 : 2.6));
  tween(new THREE.Vector3(x, hAt(la, lo) * T3.exag, z), o.az, o.pol ?? 58 * Math.PI / 180, dist, o.dur);
}
const fitAll = () => fit3D([[BB.s, BB.w], [BB.n, BB.e]], { az: 0, pol: 52 * Math.PI / 180 });
export function setDrawing(on) { T3.drawing = !!on; if (controls) { controls.enableRotate = !on; controls.enablePan = !on; } if (on) T3.orbit = false; }
export async function show3D(on) {
  const el = $('#map3d');
  if (!on) { T3.on = false; el.hidden = true; $('#app').classList.remove('is3d'); gizmo(false); if (controls) { const p = fromXZ(controls.target.x, controls.target.z); if (G.inside(p.lat, p.lon)) { const vw = M.map.getView(); vw.setCenter(P(p.lat, p.lon)); const res = controls.getDistance() / ((el.clientHeight || 600) * 1.1); vw.setResolution(Math.max(vw.getMinResolution?.() || 1, Math.min(vw.getMaxResolution?.() || 2000, res))); } } renderer?.setAnimationLoop(null); setTimeout(() => M.map.updateSize(), 30); return true; }
  try { if (!renderer) { el.hidden = false; init3D(el); } } catch (err) { console.warn(err); el.hidden = true; return false; }
  T3.on = true; el.hidden = false; $('#app').classList.add('is3d'); if (!built) await build();
  const c = LL(M.map.getView().getCenter()), res = M.map.getView().getResolution(), cc = G.inside(c.lat, c.lon) ? c : { lat: latC, lon: lonC }, [x, z] = toXZ(cc.lat, cc.lon), y = hAt(cc.lat, cc.lon) * T3.exag, dist = Math.max(2500, Math.min(2.6e5, res * (el.clientHeight || 600) * 1.05));
  controls.target.set(x, y, z); size(el); setView(-0.35, 60 * Math.PI / 180, dist); setDrawing(S.tool !== 'pt');
  setSun(); refreshOverlay(); T3.dimKey = null; refreshObjs(); gizmo(true); FT.n = 0; FT.s = 0; FT.last = 0; renderer.setAnimationLoop(() => { loop(); perf(); }); requestAnimationFrame(() => size(el)); updateDetail(); return true;
}
X.ov3d = () => { if (T3.on) refreshOverlay(); };
X.r3d = () => { if (T3.on) refreshObjs(); };
export function snapshot() { renderer.render(scene, camera); return renderer.domElement.toDataURL('image/png'); }
export function flyTo3D(lat, lon, dist = 6000) { fit3D([[lat, lon]], { min: dist }); }
export function orbitTour(ms = 6000) { if (!T3.on) return Promise.resolve(); const t0 = performance.now(), v = view(); T3.tw = null; return new Promise((ok) => { const step = () => { const k = (performance.now() - t0) / ms; if (k >= 1 || !T3.on || S.presStop) return ok(); setView(v.az + k * Math.PI * 0.6, v.pol, v.dist); requestAnimationFrame(step); }; step(); }); }
