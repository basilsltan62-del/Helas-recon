// HELLAS RECON v18 — every floating window on the map can be moved by its ⋮⋮ grip; double-click the grip to put it back.
import { store } from './util20.js';
export function draggable(el, key) {
  if (!el || el.querySelector(':scope > .grip')) return; const g = document.createElement('i'); g.className = 'grip'; g.textContent = '⋮⋮'; g.title = '⇕'; el.prepend(g);
  const box = () => el.parentElement.getBoundingClientRect(), put = (x, y) => { const b = box(), w = el.offsetWidth, h = el.offsetHeight; x = Math.max(0, Math.min(b.width - w, x)); y = Math.max(0, Math.min(b.height - Math.min(h, 40), y)); Object.assign(el.style, { left: x + 'px', top: y + 'px', right: 'auto', bottom: 'auto', insetInlineStart: 'auto', insetInlineEnd: 'auto', transform: 'none' }); return [x, y]; };
  const saved = store.get('pos.' + key, null); if (saved) requestAnimationFrame(() => put(saved[0], saved[1]));
  let st = null;
  g.addEventListener('pointerdown', (e) => { const r = el.getBoundingClientRect(), b = box(); st = [e.clientX - (r.left - b.left), e.clientY - (r.top - b.top)]; g.setPointerCapture(e.pointerId); e.preventDefault(); e.stopPropagation(); });
  g.addEventListener('pointermove', (e) => { if (!st) return; const b = box(); put(e.clientX - b.left - st[0], e.clientY - b.top - st[1]); });
  g.addEventListener('pointerup', () => { if (!st) return; st = null; store.set('pos.' + key, [parseFloat(el.style.left), parseFloat(el.style.top)]); });
  g.addEventListener('dblclick', () => { store.set('pos.' + key, null); Object.assign(el.style, { left: '', top: '', right: '', bottom: '', insetInlineStart: '', insetInlineEnd: '', transform: '' }); });
}
