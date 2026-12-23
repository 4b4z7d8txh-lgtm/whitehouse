import { createRequire } from 'module'; import fs from 'fs';
let pw; try { pw = createRequire('/opt/')('playwright'); } catch { pw = createRequire('/')('playwright'); }
const b=await pw.chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const p=await b.newPage({viewport:{width:320,height:200}}); p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('http://localhost:5173/?debug'); await p.waitForFunction(()=>window.__atelier?.store.getState().ready,null,{timeout:55000});
const r=await p.evaluate(async()=>{
 const urls=performance.getEntriesByType('resource').map(e=>e.name);
 const reg=(await import('/src/systems/registry.ts')).registry;
 let root=[...reg.placed.values()][0]; while(root.parent) root=root.parent; root.updateMatrixWorld(true);
 // plain JSON dump: geometry + material facts, one entry per mesh (instances expanded in Blender)
 const geos={},mats={},meshes=[]; const objs=window.__atelier.store.getState().objects;
 const b64=a=>{const u=new Uint8Array(a.buffer,a.byteOffset,a.byteLength);let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(s)};
 root.traverse(o=>{ if(!o.isMesh||!o.visible) return; const g=o.geometry; 
  if(!g.attributes.position||!g.attributes.normal) return;
  let pid=null,q=o,chain=[]; while(q){ if(q.userData.placedId){pid=q.userData.placedId;break} q=q.parent; }
  if(!geos[g.uuid]) geos[g.uuid]={p:b64(new Float32Array(g.attributes.position.array)),n:b64(new Float32Array(g.attributes.normal.array)),u:g.attributes.uv?b64(new Float32Array(g.attributes.uv.array)):null,i:g.index?b64(new Uint32Array(g.index.array)):null,type:g.type,par:g.parameters&&!g.parameters.shapes?g.parameters:null};
  const m=o.material; if(Array.isArray(m)) return;
  if(!mats[m.uuid]) mats[m.uuid]={type:m.type,color:m.color?.toArray(),rough:m.roughness,metal:m.metalness,op:m.opacity,tr:m.transparent,em:m.emissive?.toArray(),emi:m.emissiveIntensity,map:!!m.map,side:m.side};
  if(m.map&&!o.userData.surfaceId&&m.map.image){const c=document.createElement('canvas');c.width=c.height=1;const x=c.getContext('2d');x.drawImage(m.map.image,0,0,1,1);const d=x.getImageData(0,0,1,1).data;mats[m.uuid].avg=[d[0],d[1],d[2]]; const kk=objs.find(x=>x.id===pid)?.kind; if(kk==='artwork'&&m.roughness>0.8&&m.map.image.width>300)mats[m.uuid].img=m.map.image.toDataURL('image/png');}
  const ob=objs.find(x=>x.id===pid);
  const e={g:g.uuid,m:m.uuid,w:o.matrixWorld.toArray(),sid:o.userData.surfaceId??null,pid,kind:ob?.kind??null,variant:ob?.variant,color:ob?.color};
  if(o.isInstancedMesh){e.inst=b64(new Float32Array(o.instanceMatrix.array));e.ic=o.instanceColor?b64(new Float32Array(o.instanceColor.array)):null;e.n=o.count}
  meshes.push(e);
 });
 const cat=(await import('/src/scene/Catalogue.tsx')).CATALOGUE;
 return JSON.stringify({geos,mats,meshes,objs,rooms:(await import('/src/scene/plan.ts')).ROOMS,tints:Object.fromEntries(Object.entries(cat).map(([k,v])=>[k,v.tint]))});
});
fs.writeFileSync('house.json',r); const d=JSON.parse(r); console.log(r.length/1e6,'MB meshes',d.meshes.length,'geos',Object.keys(d.geos).length,'surf',d.meshes.filter(m=>m.sid).map(m=>m.sid).join(' ')); console.log('loose',JSON.stringify(d.meshes.filter(m=>!m.sid&&!m.pid).map(m=>[d.geos[m.g].type,d.mats[m.m].type,d.mats[m.m].op]).slice(0,60)));
await b.close();
