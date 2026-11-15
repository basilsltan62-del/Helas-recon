// Build HELLAS RECON v20 into one self-contained HTML (app + worker + CSS + data inlined).
import * as esbuild from 'esbuild';
import fs from 'fs';
const root = new URL('..', import.meta.url).pathname;
const common = { bundle: true, minify: true, format: 'iife', target: ['chrome100', 'firefox100', 'safari15'], loader: { '.json': 'json' }, write: false, logLevel: 'warning', legalComments: 'none' };
const w = await esbuild.build({ ...common, entryPoints: [root + 'src/v20/worker20.js'], outfile: 'w.js' });
const a = await esbuild.build({ ...common, entryPoints: [root + 'src/v20/app20.js'], outdir: 'out' });
const js = a.outputFiles.find((f) => f.path.endsWith('.js')).text, css = a.outputFiles.find((f) => f.path.endsWith('.css'))?.text || '';
const esc = (s) => s.replace(/<\/script/gi, '<\\/script');
const html = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>HELLAS RECON — Martian Map · DexLab</title>
<meta name="description" content="Point-first Mars mission-design tool for eastern Hellas: every number with its derivation; rover routes by time, energy and obstacles. DexLab — NASA Space Apps 2026.">
<style>${css}</style></head><body><script id="wk" type="text/plain">${esc(w.outputFiles[0].text)}</script><script>${esc(js)}</script></body></html>`;
fs.mkdirSync(root + 'dist', { recursive: true });
fs.writeFileSync(root + 'dist/HELLAS_RECON_v22.html', html);
console.log('dist/HELLAS_RECON_v22.html', (html.length / 1024).toFixed(0), 'KB');
