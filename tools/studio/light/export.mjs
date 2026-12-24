// export.mjs: every paintable surface with its atlas layout, plus the plan, straight from the app
// node export.mjs <layout>
import fs from 'fs'; import { createRequire } from 'module'; const pw = createRequire(import.meta.url)('playwright'); const layout = process.argv[2] ?? 'classic';
const b = await pw.chromium.launch(); const p = await b.newPage({ viewport: { width: 320, height: 200 } }); p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('http://127.0.0.1:5173/?debug&layout=' + layout); await p.waitForFunction(() => window.__atelier?.store.getState().ready, null, { timeout: 240000 });
const r = await p.evaluate(async () => {
  const b64 = a => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  const { surfaces } = window.__atelier; const plan = window.__atelier.plan(); const S = [];
  for (const s of surfaces.values()) { const g = s.mesh.geometry; s.mesh.updateMatrixWorld(true); S.push({ id: s.id, w: s.width, h: s.height, cells: s.cells, p: b64(new Float32Array(g.attributes.position.array)), n: b64(new Float32Array(g.attributes.normal.array)), u: b64(new Float32Array(g.attributes.uv.array)), i: g.index ? b64(new Uint32Array(g.index.array)) : null, color: s.spec.color }); }
  return JSON.stringify({ S, rooms: plan.rooms, openings: plan.openings, stairs: plan.stairs });
}); fs.writeFileSync('shell.json', r); console.log((r.length / 1e6).toFixed(2), 'MB', JSON.parse(r).S.map(s => `${s.id}:${s.w.toFixed(1)}x${s.h.toFixed(1)}`).join(' ')); await b.close();
