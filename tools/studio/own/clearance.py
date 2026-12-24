"""clearance.py <1|2> [glb]   where does the bed show through its bedding? Counts spots on the frame with cloth close behind and none in front"""
import bpy, sys, os, numpy as np; from mathutils import Vector; from mathutils.bvhtree import BVHTree
K=int(sys.argv[1]); H=os.path.dirname(os.path.abspath(__file__)); PL=[None,-.50,-.47][K]
def load(p):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=p); V=[];F=[]
    for o in bpy.data.objects:
        if o.type=='MESH': me=o.data; me.calc_loop_triangles(); n=len(V); V+=[tuple(o.matrix_world@v.co) for v in me.vertices]; F+=[tuple(n+i for i in t.vertices) for t in me.loop_triangles]
    return V,F
C=BVHTree.FromPolygons(*load(sys.argv[2] if len(sys.argv)>2 else f'{H}/glb/bedding_{K}.glb')); v,f=load(f'{H}/../pipe/plain/bed_{K}.glb'); v=np.array(v); f=np.array(f); R=np.random.default_rng(1)
a,b,c=v[f[:,0]],v[f[:,1]],v[f[:,2]]; cr=np.cross(b-a,c-a); ar=np.linalg.norm(cr,axis=1); N=cr/np.maximum(ar,1e-12)[:,None]; k=R.choice(len(f),90000,p=ar/ar.sum()); s=np.sort(R.random((90000,2)),1); p=a[k]*s[:,:1]+b[k]*(s[:,1:]-s[:,:1])+c[k]*(1-s[:,1:]); n=N[k]; keep=p[:,1]<-PL-.06; p,n=p[keep],n[keep]; bad=[]
for q,m in zip(p,n):
    q,m=Vector(q),Vector(m)
    if C.ray_cast(q-m*.0004,-m,.04)[0] is not None and C.ray_cast(q+m*.0004,m,.25)[0] is None: bad.append(q)
print('bed',K,'spots checked',len(p),'showing through',len(bad))
if bad: B=np.array(bad); H_,e=np.histogramdd(B,bins=(6,8,5)); print('  most at',[(tuple(float(np.round((e[d][i[d]]+e[d][i[d]+1])/2,2)) for d in range(3)),int(H_[tuple(i)])) for i in np.dstack(np.unravel_index(np.argsort(-H_.ravel())[:5],H_.shape))[0]])
