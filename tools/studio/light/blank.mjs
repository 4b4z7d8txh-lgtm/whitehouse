// blank.mjs: an unlit stand-in for a new layout, so the app can start and export.mjs can read the house from it.
// node --experimental-strip-types blank.mjs <layout>
import fs from 'fs'; import { LAYOUTS } from '../../../src/scene/layouts.ts';
const L = LAYOUTS.find((l) => l.id === process.argv[2]); const at = new URL(`../../../src/assets/light/${L.id}/`, import.meta.url); fs.mkdirSync(at, { recursive: true });
const rooms = {}; let o = 0; const M = Math.max, m = Math.min;
for (const r of L.rooms) { const x0 = m(...r.rects.map((q) => q.x0)), x1 = M(...r.rects.map((q) => q.x1)), z0 = m(...r.rects.map((q) => q.z0)), z1 = M(...r.rects.map((q) => q.z1)); const n = [M(3, Math.round((x1 - x0) / 0.62)), 5, M(3, Math.round((z1 - z0) / 0.62))], y = r.level * 2.85; rooms[r.id] = { n, o, min: [x0 + 0.16, y + 0.12, z0 + 0.16], max: [x1 - 0.16, y + 2.55, z1 - 0.16] }; o += n[0] * n[1] * n[2]; }
const surfaces = {}; for (const r of L.rooms) for (const p of ['walls', 'floor', 'ceiling']) surfaces[`${r.id}-${p}`] = [1, 1, 2, 2, 0.3, 0.4, 0.3, 0.01, 0.03, 0.01, 0.01, 0.01];
fs.writeFileSync(new URL('light.json', at), JSON.stringify({ rooms, surfaces, size: [4, 4], scale: { sky: 0.3, bounce: 0.1, sun: 0.1 }, power: 2.4, probes: o }));
fs.writeFileSync(new URL('probes.bin', at), Buffer.alloc(o * 40, 0x20)); for (const k of ['a', 'b']) fs.copyFileSync(new URL('../classic/light-' + k + '.webp', at), new URL(`light-${k}.webp`, at));
