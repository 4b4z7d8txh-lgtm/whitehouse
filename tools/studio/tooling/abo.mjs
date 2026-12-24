// abo.mjs <part>/<parts> [keys]  fit, simplify, recolour-mask, shrink and pack the ABO models
import { Document, NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions'; import { MeshoptEncoder, MeshoptSimplifier, MeshoptDecoder } from 'meshoptimizer'; import sharp from 'sharp'; import fs from 'fs'; import { C } from './abo.config.mjs';
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready, MeshoptDecoder.ready]); sharp.concurrency(1);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const S2L = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
const l2s = v => { v = Math.min(1, Math.max(0, v)); return Math.round(255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055)); };
const hex = h => [1, 3, 5].map(i => S2L[parseInt(h.slice(i, i + 2), 16)]);
const [part, parts] = (process.argv[2] ?? '0/1').split('/').map(Number); const only = process.argv[3]?.split(',');
const SRC = '../abo/glb', OUT = '../pipe/out'; fs.mkdirSync(OUT, { recursive: true });
const keys = (only ?? Object.keys(C)).filter((_, i) => i % parts === part);
for (const key of keys) {
  const c = C[key], t0 = Date.now(); const doc = await io.read(`${SRC}/${c.id}.glb`);
  // ---- one welded mesh in world space
  const P = [], N = [], U = [], I = [];
  for (const node of doc.getRoot().listNodes()) { const m = node.getMesh(); if (!m) continue; const w = node.getWorldMatrix();
    for (const p of m.listPrimitives()) { const b = P.length / 3, pa = p.getAttribute('POSITION'), na = p.getAttribute('NORMAL'), ua = p.getAttribute('TEXCOORD_0'), v = [], q = [];
      for (let i = 0; i < pa.getCount(); i++) { pa.getElement(i, v); P.push(w[0] * v[0] + w[4] * v[1] + w[8] * v[2] + w[12], w[1] * v[0] + w[5] * v[1] + w[9] * v[2] + w[13], w[2] * v[0] + w[6] * v[1] + w[10] * v[2] + w[14]);
        na.getElement(i, v); const n = [w[0] * v[0] + w[4] * v[1] + w[8] * v[2], w[1] * v[0] + w[5] * v[1] + w[9] * v[2], w[2] * v[0] + w[6] * v[1] + w[10] * v[2]], l = Math.hypot(...n) || 1; N.push(n[0] / l, n[1] / l, n[2] / l); ua.getElement(i, q); U.push(q[0], q[1]); }
      const ix = p.getIndices().getArray(); for (const k of ix) I.push(k + b); } }
  // ---- fit to the catalogue box: height exactly, width and depth with a gentle limit
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], P[i]); hi[i % 3] = Math.max(hi[i % 3], P[i]); }
  const sz = hi.map((h, i) => h - lo[i]), r = sz.map((s, i) => c.s[i] / s), sy = r[1]; const g = Math.cbrt(r[0] * r[1] * r[2]);
  const sc = c.mount === 'cushion' ? [r[0], r[1], r[2]] : [Math.min(sy * 1.25, Math.max(sy * .8, r[0])), sy, Math.min(sy * 1.25, Math.max(sy * .8, r[2]))];
  const mid = lo.map((l, i) => (l + hi[i]) / 2), org = [mid[0], c.mount === 'ceiling' ? hi[1] : lo[1], mid[2]];
  for (let i = 0; i < P.length; i++) P[i] = (P[i] - org[i % 3]) * sc[i % 3];
  for (let i = 0; i < N.length; i += 3) { const n = [N[i] / sc[0], N[i + 1] / sc[1], N[i + 2] / sc[2]], l = Math.hypot(...n) || 1; N[i] = n[0] / l; N[i + 1] = n[1] / l; N[i + 2] = n[2] / l; }
  // ---- textures at working size
  const mat = doc.getRoot().listMaterials()[0], W = c.tex, load = async (t, w, ch = 3) => t ? new Uint8Array(await sharp(Buffer.from(t.getImage()), { limitInputPixels: false }).removeAlpha().toColourspace('srgb').resize(w, w, { fit: 'fill', kernel: 'lanczos3' }).raw().toBuffer()) : null;
  const Wm = Math.min(512, W), [B, MRb, NMsrc, MRs] = [await load(mat.getBaseColorTexture(), W), await load(mat.getMetallicRoughnessTexture(), W), mat.getNormalTexture(), await load(mat.getMetallicRoughnessTexture(), Wm)];
  // ---- height (and, for shades, inward facing) per texel, from a UV raster
  const Hm = new Float32Array(Wm * Wm).fill(NaN), Fi = new Uint8Array(Wm * Wm); const wantH = c.glow || c.fix || c.inner;
  if (wantH) for (let i = 0; i < I.length; i += 3) { const a = I[i], b = I[i + 1], d = I[i + 2]; const x = [a, b, d].map(k => (U[k * 2] - Math.floor(U[k * 2] - 1e-6)) * Wm), y = [a, b, d].map(k => (U[k * 2 + 1] - Math.floor(U[k * 2 + 1] - 1e-6)) * Wm);
    const x0 = Math.max(0, Math.floor(Math.min(...x) - .5)), x1 = Math.min(Wm - 1, Math.ceil(Math.max(...x) + .5)), y0 = Math.max(0, Math.floor(Math.min(...y) - .5)), y1 = Math.min(Wm - 1, Math.ceil(Math.max(...y) + .5));
    const D = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]); if (Math.abs(D) < 1e-9) continue;
    const cx = (P[a * 3] + P[b * 3] + P[d * 3]) / 3, cz = (P[a * 3 + 2] + P[b * 3 + 2] + P[d * 3 + 2]) / 3, nx = N[a * 3] + N[b * 3] + N[d * 3], ny = N[a * 3 + 1] + N[b * 3 + 1] + N[d * 3 + 1], nz = N[a * 3 + 2] + N[b * 3 + 2] + N[d * 3 + 2]; const inward = (nx * cx + nz * cz + ny * (((P[a * 3 + 1] + P[b * 3 + 1] + P[d * 3 + 1]) / 3) + .75)) < 0;
    for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) { const px = xx + .5, py = yy + .5; const u = ((px - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (py - y[0])) / D, v = ((x[1] - x[0]) * (py - y[0]) - (px - x[0]) * (y[1] - y[0])) / D; if (u < -.02 || v < -.02 || u + v > 1.02) continue; const o = yy * Wm + xx; Hm[o] = P[a * 3 + 1] * (1 - u - v) + P[b * 3 + 1] * u + P[d * 3 + 1] * v; if (inward) Fi[o] = 1; } }
  // ---- classify texels, average each region, normalise the recolourable ones
  const n = W * W, reg = new Uint8Array(n), groups = [...(c.tint ?? []).map(f => ({ f, kind: 't' })), ...(c.fix ?? []).map(([f, to, k]) => ({ f, kind: 'f', to: hex(to), k })), ...(c.glow ?? []).map(f => ({ f, kind: 'g' }))];
  const sum = groups.map(() => [0, 0, 0, 0]);
  for (let i = 0; i < n; i++) { const o = i * 3, R = MRb ? MRb[o + 1] / 255 : .5, M = MRb ? MRb[o + 2] / 255 : 0; const yy = wantH ? Hm[Math.floor(Math.floor(i / W) * Wm / W) * Wm + Math.floor((i % W) * Wm / W)] : 0;
    for (let k = 0; k < groups.length; k++) if (groups[k].f(B[o], B[o + 1], B[o + 2], R, M, Number.isNaN(yy) ? -1 : yy)) { reg[i] = k + 1; const s = sum[k]; if (!wantH || !Number.isNaN(yy)) { s[0] += S2L[B[o]]; s[1] += S2L[B[o + 1]]; s[2] += S2L[B[o + 2]]; s[3]++; } break; } }
  const mean = sum.map(s => s.slice(0, 3).map(v => v / Math.max(1, s[3]))), out = new Uint8Array(B);
  for (let i = 0; i < n; i++) { const k = reg[i] - 1; if (k < 0) continue; const gk = groups[k], o = i * 3, m = mean[k]; const L = v => .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; const px = [S2L[B[o]], S2L[B[o + 1]], S2L[B[o + 2]]], lr = L(px) / Math.max(1e-4, L(m));
    const pw = gk.kind === 'f' ? gk.k ?? 1 : c.k ?? 1; for (let j = 0; j < 3; j++) { const cr = px[j] / Math.max(2e-3, m[j]); const ratio = (lr * .7 + Math.min(3, cr) * .3) ** pw; out[o + j] = gk.kind === 'f' ? l2s(ratio * gk.to[j]) : l2s(.5 * ratio); } }
  // ---- roughness/metalness with the recolour mask in red: .5 = tint, 1 = tint and lamp glow
  const mr = new Uint8Array(Wm * Wm * 3), f = W / Wm; for (let y = 0; y < Wm; y++) for (let x = 0; x < Wm; x++) { let a = 0, cnt = 0, gl = 0; for (let yy = Math.floor(y * f); yy < (y + 1) * f; yy++) for (let xx = Math.floor(x * f); xx < (x + 1) * f; xx++) { const k = reg[yy * W + xx] - 1; cnt++; if (k >= 0 && groups[k].kind !== 'f') { a++; if (groups[k].kind === 'g' || c.glowTint || (c.inner && Fi[y * Wm + x])) gl++; } }
    const o = (y * Wm + x) * 3; mr[o] = Math.round(127 * a / cnt + 128 * gl / cnt); const q = v => Math.min(255, Math.round(v / 6) * 6); mr[o + 1] = MRs ? q(MRs[o + 1]) : 128; mr[o + 2] = MRs ? (c.metal !== undefined && a / cnt > .5 ? c.metal : q(MRs[o + 2])) : 0; if (c.inner && a / cnt > .5) mr[o + 1] = 96; }
  // ---- simplify, keeping UV seams and shading
  let idx = new Uint32Array(I), pos = new Float32Array(P), nor = new Float32Array(N), uv = new Float32Array(U); const vc = pos.length / 3, tri0 = idx.length / 3;
  { const inter = new Float32Array(vc * 8); for (let i = 0; i < vc; i++) { inter.set(pos.subarray(i * 3, i * 3 + 3), i * 8); inter.set(nor.subarray(i * 3, i * 3 + 3).map(v => Math.round(v * 200) / 200), i * 8 + 3); inter.set(uv.subarray(i * 2, i * 2 + 2), i * 8 + 6); }
    const map = new Map(), re = new Uint32Array(vc); let k = 0; const u32 = new Uint32Array(inter.buffer); for (let i = 0; i < vc; i++) { const h = u32.subarray(i * 8, i * 8 + 8).join(); let v = map.get(h); if (v === undefined) { v = k++; map.set(h, v); } re[i] = v; }
    const p2 = new Float32Array(k * 3), n2 = new Float32Array(k * 3), t2 = new Float32Array(k * 2); for (let i = 0; i < vc; i++) { p2.set(pos.subarray(i * 3, i * 3 + 3), re[i] * 3); n2.set(nor.subarray(i * 3, i * 3 + 3), re[i] * 3); t2.set(uv.subarray(i * 2, i * 2 + 2), re[i] * 2); } idx = idx.map(i => re[i]); pos = p2; nor = n2; uv = t2; }
  if (tri0 > c.tri) { const at = new Float32Array(pos.length / 3 * 5); for (let i = 0; i < pos.length / 3; i++) { at.set(nor.subarray(i * 3, i * 3 + 3), i * 5); at.set(uv.subarray(i * 2, i * 2 + 2), i * 5 + 3); }
    const [ni, err] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, at, 5, [.25, .25, .25, .6, .6], null, c.tri * 3, c.er ?? .02, []); idx = ni; c.err = err; }
  // ---- write
  const d = new Document(); d.createExtension(EXTTextureWebP).setRequired(true); const buf = d.createBuffer(); const m = d.createMaterial('real|' + key).setRoughnessFactor(1).setMetallicFactor(1);
  const tx = async (name, img) => d.createTexture(name).setMimeType('image/webp').setImage(new Uint8Array(await img.toBuffer()));
  m.setBaseColorTexture(await tx('b', sharp(Buffer.from(out), { raw: { width: W, height: W, channels: 3 } }).webp({ quality: 78, effort: 5, smartSubsample: true })));
  m.setMetallicRoughnessTexture(await tx('r', sharp(Buffer.from(mr), { raw: { width: Wm, height: Wm, channels: 3 } }).webp({ nearLossless: true, quality: 40, effort: 5 })));
  if (NMsrc) m.setNormalTexture(await tx('n', sharp(Buffer.from(NMsrc.getImage()), { limitInputPixels: false }).removeAlpha().resize(c.n, c.n, { fit: 'fill' }).webp({ quality: 84, effort: 5, smartSubsample: true }))).setNormalScale(mat.getNormalScale() || 1);
  const prim = d.createPrimitive().setMaterial(m).setIndices(d.createAccessor().setType('SCALAR').setArray(idx).setBuffer(buf)).setAttribute('POSITION', d.createAccessor().setType('VEC3').setArray(pos).setBuffer(buf)).setAttribute('NORMAL', d.createAccessor().setType('VEC3').setArray(nor).setBuffer(buf)).setAttribute('TEXCOORD_0', d.createAccessor().setType('VEC2').setArray(uv).setBuffer(buf));
  d.createScene('s').addChild(d.createNode(key).setMesh(d.createMesh(key).addPrimitive(prim)));
  await d.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeTexcoord: 14, quantizeNormal: 10 })); await io.write(`${OUT}/${key}.glb`, d);
  const T = m2 => m2 ? (m2.getImage().length / 1024).toFixed(0) : '-';
  console.log(`${key.padEnd(15)} ${tri0}->${idx.length / 3} ${sz.map(v => v.toFixed(2))} x${sc.map(v => v.toFixed(2))} ${(fs.statSync(`${OUT}/${key}.glb`).size / 1024).toFixed(0)}KB [b${T(m.getBaseColorTexture())} r${T(m.getMetallicRoughnessTexture())} n${T(m.getNormalTexture())}] mean ${mean.map((v, i) => groups[i].kind + '#' + v.map(q => l2s(q).toString(16).padStart(2, '0')).join('') + ':' + (100 * sum[i][3] / n).toFixed(0) + '%').join(' ')} ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}
