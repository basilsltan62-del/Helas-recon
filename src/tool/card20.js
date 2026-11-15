// HELLAS RECON v15 — «How do we know?» card (3 tabs), law & algorithm cards, glossary pop-ups, function guides.
import katex from 'katex';
import { LAWS, ALGOS, GLOSS, FN, SRC_T, USES } from './text20.js';
import { S, t, tl, esc, $, $$, N } from './util20.js';

export const tex = (s) => { try { return katex.renderToString(s, { output: 'mathml', displayMode: true, throwOnError: false }); } catch { return `<code>${esc(s)}</code>`; } };
const LAWTEX = {};
const srcChip = (k) => `<span class="sc sc-${SRC_T[k].c}">${tl(SRC_T[k])}</span>`;

export function lawCard(key, open = false) {
  const L = LAWS[key]; if (!L) return '';
  const eq = (LAWTEX[key] ||= tex(L.tex));
  return `<details class="law" ${open ? 'open' : ''}><summary><b>${tl(L.name)}</b><small>${tl(L.what)}</small></summary>
  <div class="eq" dir="ltr">${eq}</div>
  <h5>${t('لماذا هذا القانون؟ وما البدائل؟', 'Why this law? Alternatives?')}</h5><p>${tl(L.why)}</p>
  <h5>${t('المعاملات ومن أين جاءت', 'Parameters and where they come from')}</h5>
  <table class="pt"><tr><th>${t('الرمز', 'Symbol')}</th><th>${t('المعنى', 'Meaning')}</th><th>${t('الوحدة', 'Unit')}</th><th>${t('مصدره', 'Source')}</th></tr>
  ${L.params.map((p) => `<tr><td class="sym" dir="ltr">${esc(p.sym)}</td><td>${tl(p.m)}</td><td dir="ltr">${esc(p.unit)}</td><td>${srcChip(p.t)}<div class="sm">${esc(tl(p.s))}</div></td></tr>`).join('')}</table>
  <h5>${t('أثره على النتيجة', 'Effect on the result')}</h5><p>${tl(L.effect)}</p>
  <h5>${t('حدوده', 'Limits')}</h5><p>${tl(L.limits)}</p><div class="ref">📚 ${esc(L.ref)}</div></details>`;
}
export function algoCard(key) {
  const A = ALGOS[key]; if (!A) return '';
  const row = (h, v) => (tl(v) && tl(v) !== '—' ? `<div class="ar"><b>${h}</b><span>${tl(v)}</span></div>` : '');
  return `<details class="law algo"><summary><b>⚙ ${tl(A.name)}</b><small>${tl(A.where)}</small></summary>
  ${row(t('أين استُخدمت', 'Where used'), A.where)}${row(t('لماذا', 'Why'), A.why)}${row(t('البدائل', 'Alternatives'), A.alt)}${row(t('كيف تعمل', 'How it works'), A.how)}${row(t('السرعة', 'Speed'), A.speed)}${row(t('كيف تحققنا', 'Verification'), A.check)}${row(t('الحدود', 'Limits'), A.limits)}</details>`;
}

// ---- small visual helpers ----
export function confMeter(lvl, why) { const n = { h: 3, m: 2, l: 1 }[lvl], c = { h: '#3ad07a', m: '#ffd23f', l: '#ff8a3d' }[lvl], w = { h: t('عالية', 'high'), m: t('متوسطة', 'medium'), l: t('منخفضة', 'low') }[lvl]; return `<div class="conf" style="--cc:${c}"><span class="m">${[0, 1, 2].map((i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span><b>${t('الثقة', 'Confidence')}: ${w}</b><span>${why}</span></div>`; }
export function stackSVG(layers, result, fc) {
  const h = 46 * layers.length + 64; let s = `<svg class="stack" viewBox="0 0 440 ${h}" style="direction:ltr"><defs><marker id="arw" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#fff"/></marker></defs>`;
  layers.forEach((L, k) => { const y = 12 + k * 46; s += `<polygon points="210,${y} 300,${y} 270,${y + 26} 180,${y + 26}" fill="${L.color}" fill-opacity=".88" stroke="#fff" stroke-opacity=".35"/><text x="172" y="${y + 12}" fill="#e8edf5" font-size="12.5" font-weight="700" text-anchor="end">${esc(L.name)}</text><text x="172" y="${y + 27}" fill="#93a1b8" font-size="10.5" text-anchor="end">${esc(L.mission)}</text><text x="310" y="${y + 18}" fill="#fff" font-size="12.5" font-weight="700">${esc(L.val)}</text>`; });
  const yb = 12 + layers.length * 46;
  s += `<line x1="240" y1="4" x2="240" y2="${yb + 2}" stroke="#fff" stroke-width="2" stroke-dasharray="3 3" marker-end="url(#arw)"/><circle cx="240" cy="4" r="4" fill="#fff"/><rect x="120" y="${yb + 8}" width="240" height="36" rx="9" fill="${fc}" fill-opacity=".25" stroke="${fc}"/><text x="240" y="${yb + 31}" fill="#fff" font-size="13.5" font-weight="800" text-anchor="middle">${esc(result)}</text></svg>`;
  return s;
}
export function rangeBar(r) {
  const X = (v) => Math.max(0, Math.min(100, (v - r.min) / (r.max - r.min) * 100));
  let s = `<div class="range"><div class="ln"></div><div class="bx" style="inset-inline-start:${X(r.lo).toFixed(1)}%;width:${Math.max(1, X(r.hi) - X(r.lo)).toFixed(1)}%"></div><div class="md" style="inset-inline-start:${X(r.mid).toFixed(1)}%"></div>`;
  for (const v of [r.lo, r.mid, r.hi]) s += `<div class="lb" style="inset-inline-start:${X(v).toFixed(1)}%">${N(r.fmt(v))}</div>`;
  if (r.bud != null) s += `<div class="bud" style="inset-inline-start:${X(r.bud).toFixed(1)}%"><span>${r.budTxt}</span></div>`;
  return s + `</div><div class="sm mut">${r.label}</div>`;
}
export function tornado(rows, base, unitTxt, fmtF) {
  if (!rows?.length) return '';
  const all = rows.flatMap((r) => [r[1], r[2]]).concat(base), lo0 = Math.min(...all), hi0 = Math.max(...all), pad = (hi0 - lo0) * 0.08 || 1, mn = lo0 - pad, mx = hi0 + pad, X = (v) => (v - mn) / (mx - mn) * 100;
  const sorted = rows.slice().sort((a, b) => Math.abs(b[2] - b[1]) - Math.abs(a[2] - a[1]));
  return `<div class="tor">${sorted.map((r) => { const a = Math.min(r[1], r[2]), b = Math.max(r[1], r[2]); return `<div class="tn">${r[0]}<small>${N(r[3])}</small></div><div class="bar"><i style="inset-inline-start:${X(a).toFixed(1)}%;width:${Math.max(1.5, X(b) - X(a)).toFixed(1)}%"></i><b style="inset-inline-start:${X(base).toFixed(1)}%"></b><span style="${X(b) > 62 ? `right:${(100 - X(a) + 1.5).toFixed(1)}%` : `left:${(X(b) + 1.5).toFixed(1)}%`}">${N(r[4] || `${(fmtF || fmt)(a)}–${(fmtF || fmt)(b)}`)}</span></div>`; }).join('')}</div><div class="sm mut">${unitTxt}</div>`;
}
const fmt = (v) => (Math.abs(v) >= 10 ? v.toFixed(0) : v.toFixed(1));
export { obsHTML };

// ---- model vs observation ----
function obsHTML(o) {
  if (o.table) return `<h4>🔭 ${o.title}</h4><table class="cross obs"><tr>${o.head.map((h) => `<th>${h}</th>`).join('')}</tr>${o.table.map((r) => `<tr>${r.map((c, i) => `<td>${i ? N(c) : c}</td>`).join('')}</tr>`).join('')}</table><p class="why1">${o.note}</p><div class="ref">📚 ${esc(o.src)}</div>`;
  const mx = Math.max(...o.rows.map((r) => r[1] ?? r[2])) * 1.1;
  return `<h4>🔭 ${o.title}</h4><div class="obsb">${o.rows.map(([lab, ob, md]) => { const v = ob ?? md; return `<div><span>${lab}</span><i class="${ob != null ? 'ob' : 'md'}" style="width:${(v / mx * 100).toFixed(1)}%"></i><b>${N(f(v) + ' ' + o.unit)}</b></div>`; }).join('')}</div><div class="tll"><span><i style="background:#9fd8ff"></i>${t('مرصود', 'observed')}</span><span><i style="background:var(--fc)"></i>${t('نموذجنا', 'our model')}</span></div><p class="why1">${o.note}</p><div class="ref">📚 ${esc(o.src)}</div>`;
}
const f = (v) => (Math.abs(v) >= 10 ? Math.round(v) : Math.round(v * 10) / 10);
// ---- the card ----
export function explainHTML(E) {
  const fc = FN[E.fn].color, tab = S.cardTab;
  const tabs = [t('ببساطة', 'Simply'), t('العلم', 'The science'), t('الدقة والخيارات', 'Accuracy & options')];
  let body = '';
  if (tab === 0) {
    body = `<div class="ans">${E.answer}</div>${confMeter(E.conf.lvl, E.conf.why)}
    <h4>${t('رحلة النتيجة في 4 خطوات', 'How the answer was made — 4 steps')}</h4>
    <ol class="journey">
      <li><b>${t('البيانات', 'Data')}</b><div class="chips">${E.data.map((d) => `<span class="dchip" style="--dc:${d.color}"><i></i>${esc(d.name)}<small>${esc(d.mission)}</small></span>`).join('')}</div></li>
      <li><b>${t('تراكبها عند المكان نفسه', 'Stacked at the same spot')}</b>${stackSVG(E.data, E.result, fc)}</li>
      <li><b>${t('القوانين — بكلمات بسيطة', 'The laws — in plain words')}</b><ul class="plain">${E.steps.map((s) => `<li>${s}</li>`).join('')}</ul></li>
      <li><b>${t('النتيجة', 'Result')}</b><div class="resbox" style="--fc:${fc}">${E.result}</div></li>
    </ol>
    <div class="mean"><b>${t('ماذا يعني لك؟', 'What does it mean for you?')}</b>${E.meaning}</div>`;
  } else if (tab === 1) {
    const U = { ...USES[E.fn], laws: E.laws || USES[E.fn].laws };
    body = `<p class="mut">${t('كل قانون أو معادلة استُخدمت هنا، مع معاملاتها ومصدر كل معامل. انقر العنوان لفتحه.', 'Every law or equation used here, with its parameters and the source of each. Tap a title to open it.')}</p>
    <div class="legend-src">${Object.keys(SRC_T).map(srcChip).join(' ')}</div>
    ${U.laws.map((k, i) => lawCard(k, i === 0)).join('')}
    <h4>${t('تقاطع البيانات', 'How the datasets intersect')}</h4>
    <table class="cross"><tr><th>${t('البيانات', 'Dataset')}</th><th>${t('المهمة', 'Mission')}</th><th>${t('الدقة', 'Resolution')}</th><th>${t('دورها هنا', 'Role here')}</th></tr>${E.cross.map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${N(r[2])}</td><td>${r[3]}</td></tr>`).join('')}</table>
    <h4>${t('الخوارزميات المستخدمة', 'Algorithms used')}</h4>${U.algos.map(algoCard).join('')}`;
  } else {
    body = `${E.range ? `<h4>${t('مدى النتيجة', 'Range of the result')}</h4>${rangeBar(E.range)}` : ''}
    ${E.tornado ? `<h4>${t('ما الذي يغيّر النتيجة أكثر؟', 'What changes the result most?')}</h4>${tornado(E.tornado.rows, E.tornado.base, E.tornado.label, E.tornado.fmt)}` : ''}
    ${E.obs ? obsHTML(E.obs) : ''}
    <h4>${t('ما تحققنا منه وما لم نتحقق', 'Verified / not verified')}</h4><ul class="ver">${E.verified.map(([ok, s]) => `<li class="${ok ? 'ok' : 'no'}">${ok ? '✓' : '✗'} ${s}</li>`).join('')}</ul>
    <h4>${t('الخيارات المستخدمة', 'Options used')}</h4><div class="opts">${E.options.map(([k, v, step]) => `<div><span>${k}</span><b><bdi>${v}</bdi></b>${step ? `<a href="#" data-edit="${step}" title="${t('غيّر', 'change')}">✎</a>` : ''}</div>`).join('')}</div>
    <div class="row exp"><button data-x="png">🖼 ${t('صورة الخريطة', 'Map image')}</button><button data-x="report">📄 ${t('تقرير', 'Report')}</button>${E.geo ? `<button data-x="geojson">🗺 GeoJSON</button>` : ''}</div>`;
  }
  return `<div class="card" style="--fc:${fc}"><div class="ch"><div class="tt">ⓘ ${t('كيف عرفنا؟', 'How do we know?')} <small>${esc(E.title)}</small><button class="x" data-close>✕</button></div><div class="tabs">${tabs.map((x, i) => `<button class="${i === tab ? 'on' : ''}" data-tab="${i}">${x}</button>`).join('')}</div></div><div class="cb">${body}</div></div>`;
}

// ---- glossary pop-up (any element with .gl) ----
export function initGlossary() {
  const pop = Object.assign(document.createElement('div'), { className: 'gpop', hidden: true }); document.body.appendChild(pop);
  const show = (a) => { const e = GLOSS[a.dataset.g]; if (!e) return; const [term, def] = e[S.lang]; const o = e[S.lang === 'ar' ? 'en' : 'ar'][0]; pop.innerHTML = `<b>${esc(term)}</b> <small>${esc(o)}</small><p>${esc(def)}</p>`; pop.hidden = false; const r = a.getBoundingClientRect(), W = window.innerWidth; pop.style.top = `${Math.min(window.innerHeight - 160, r.bottom + 6)}px`; pop.style.left = `${Math.max(8, Math.min(W - 300, r.left + r.width / 2 - 140))}px`; };
  document.addEventListener('click', (e) => { const a = e.target.closest('.gl'); if (a) { e.preventDefault(); e.stopPropagation(); show(a); return; } if (!e.target.closest('.gpop')) pop.hidden = true; }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') pop.hidden = true; if (e.key === 'Enter' && document.activeElement?.classList.contains('gl')) show(document.activeElement); });
}
export function glossaryHTML() { return `<div class="gloss">${Object.entries(GLOSS).sort((a, b) => a[1][S.lang][0].localeCompare(b[1][S.lang][0], S.lang)).map(([k, e]) => `<div id="g-${k}"><b>${esc(e[S.lang][0])}</b> <small>${esc(e[S.lang === 'ar' ? 'en' : 'ar'][0])}</small><p>${esc(e[S.lang][1])}</p></div>`).join('')}</div>`; }

// ---- long-press guide for a function button ----
export function guideHTML(fn) {
  const F = FN[fn];
  return `<div class="guide" style="--fc:${F.color}"><div class="gh"><span class="gi">${F.icon}</span><div><b>${tl(F.name)}</b><small>${tl(F.q)}</small></div><button class="x" data-gclose>✕</button></div>
  <dl><dt>${t('ما هي؟', 'What is it?')}</dt><dd>${tl(F.what)}</dd><dt>${t('لماذا تفيدك؟', 'Why is it useful?')}</dt><dd>${tl(F.why)}</dd><dt>${t('كيف بُنيت؟', 'How was it built?')}</dt><dd>${tl(F.how)}</dd><dt>${t('مدخلاتك', 'Your inputs')}</dt><dd>${tl(F.inputs)}</dd></dl>
  <button class="pri" data-try="${fn}">▶ ${t('جرّب مثالاً', 'Try an example')}: ${tl(F.ex)}</button></div>`;
}
export function bindLongPress(btn, onLong) {
  let tm = null, hov = null, fired = false;
  btn.addEventListener('pointerdown', () => { fired = false; tm = setTimeout(() => { fired = true; onLong(); }, 550); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => btn.addEventListener(ev, () => clearTimeout(tm)));
  btn.addEventListener('mouseenter', () => { hov = setTimeout(onLong, 1100); }); btn.addEventListener('mouseleave', () => clearTimeout(hov));
  btn.addEventListener('click', (e) => { clearTimeout(hov); if (fired) { e.preventDefault(); e.stopImmediatePropagation(); fired = false; } }, true);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
}
export { $, $$ };
