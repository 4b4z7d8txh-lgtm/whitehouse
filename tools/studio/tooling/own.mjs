// own.mjs <out.glb> <in...>  merges the modelled pieces into one compressed file
import { NodeIO, Document } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { dedup, weld, meshopt, prune, mergeDocuments, unpartition, joinPrimitives, flatten } from '@gltf-transform/functions'; import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
await MeshoptEncoder.ready; await MeshoptDecoder.ready; const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
const [,,out,...ins]=process.argv; const d=new Document(); const sc=d.createScene('s'); d.createBuffer(); let n=0;
for(const f of ins){ const e=await io.read(f); mergeDocuments(d,e); n++; }
for(const s of d.getRoot().listScenes()) if(s!==sc){ for(const c of s.listChildren()) sc.addChild(c); s.dispose(); }
d.getRoot().setDefaultScene(sc); for(const m of d.getRoot().listMaterials()) m.setName(m.getName().replace(/\.\d{3}$/,''));
// AO and book colours need one byte per channel, no alpha
for(const m of d.getRoot().listMeshes()) for(const p of m.listPrimitives()) for(const a of p.listSemantics()) if(/^TANGENT|^TEXCOORD_1/.test(a)) p.setAttribute(a,null);
await d.transform(dedup({keepUniqueNames:true}),weld(),prune({keepAttributes:true}),unpartition(),meshopt({encoder:MeshoptEncoder,level:'medium',quantizePosition:14,quantizeTexcoord:12,quantizeNormal:10,quantizeColor:8}));
await io.write(out,d); console.log(n,'pieces',d.getRoot().listMaterials().map(m=>m.getName()).join('  '));
