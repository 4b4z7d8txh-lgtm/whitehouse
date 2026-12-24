// raw.mjs <outdir> files...  plain copies (no mesh compression) for Blender
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { dequantize } from '@gltf-transform/functions'; import { MeshoptDecoder } from 'meshoptimizer'; import fs from 'fs'; import path from 'path';
await MeshoptDecoder.ready; const [,, out, ...fsx] = process.argv; fs.mkdirSync(out, { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
for (const f of fsx) { const d = await io.read(f); await d.transform(dequantize()); for (const e of d.getRoot().listExtensionsUsed()) if (/meshopt|quantization/.test(e.extensionName)) e.dispose(); await io.write(path.join(out, path.basename(f)), d); }
