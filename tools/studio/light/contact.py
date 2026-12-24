"""Per-piece floor shading: how much of the light reaching the floor each piece blocks. One 64 px cell per piece in a grey atlas."""
import sys, json, glob, os, numpy as np, trimesh, multiprocessing as mp
from embreex import rtcore_scene as rtcs; from embreex.mesh_construction import TriangleMesh
from scipy.ndimage import gaussian_filter as gf; from PIL import Image
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PX=64; M=.5; NR=256
raw={os.path.basename(f)[:-4]:f for f in glob.glob(R+'/pipe/raw/*.glb')}; own={os.path.basename(f)[:-4]:f for f in glob.glob(R+'/own/glb/*.glb')}
skip={'mirror_0','mirror_1','artFrame_0','artFrame_1','clock_0','curtains_0','curtains_1','shelf_0','shelf_1','wallUnit_0','wallUnit_1','cookerHood_0','cookerHood_1','towelRail_0','towelRail_1','radiator_0','pendant_0','pendant_1','pendant_2','bookfill_0','dressMirror_0','plant_0','plant_1','planterA','planterB'}
JOB={**{k:[f] for k,f in raw.items()},**{k:[f] for k,f in own.items()}}
JOB={k:v for k,v in JOB.items() if k not in skip}; JOB['plant_0']=[raw['planterA'],own['plant_0']]; JOB['plant_1']=[raw['planterB'],own['plant_1']]
def load(f):
    s=trimesh.load(f,force='scene',process=False); g=[]
    for n in s.graph.nodes_geometry: T,k=s.graph[n]; m=s.geometry[k]; g.append(trimesh.transform_points(m.vertices,T)[m.faces])
    return np.concatenate(g)
def one(k):
    t=np.concatenate([load(f) for f in JOB[k]]).astype(np.float32); lo=t.reshape(-1,3).min(0); hi=t.reshape(-1,3).max(0); x0,x1,z0,z1=lo[0]-M,hi[0]+M,lo[2]-M,hi[2]+M
    S=rtcs.EmbreeScene(); TriangleMesh(S,t); X,Z=np.meshgrid((np.arange(PX)+.5)/PX*(x1-x0)+x0,(np.arange(PX)+.5)/PX*(z1-z0)+z0); r=np.random.default_rng(1); n=PX*PX
    i=np.arange(NR); u=((i%16)[None]+r.random((n,NR)))/16; v=((i//16)[None]+r.random((n,NR)))/16; ph=2*np.pi*u; s=np.sqrt(v); d=np.stack([s*np.cos(ph),np.sqrt(1-v),s*np.sin(ph)],-1).reshape(-1,3).astype(np.float32); o=np.repeat(np.stack([X.ravel(),np.full(n,-.004+lo[1]),Z.ravel()],-1),NR,0).astype(np.float32)
    q=S.run(o,d,output=1); far=np.where(q['primID']>=0,q['tfar'],9); b=(np.clip(1.6-far*.35,.0,1)*(far<8)).reshape(n,NR).mean(1).reshape(PX,PX); b=gf(b,.7)
    e=np.minimum.reduce([np.arange(PX)+.5,PX-.5-np.arange(PX)])/PX; ex=np.clip(e*(x1-x0)/M,0,1); ez=np.clip(e*(z1-z0)/M,0,1); fade=lambda q:q*q*(3-2*q); b*=fade(ex)[None]*fade(ez)[:,None]
    return k,b,[round(float(v),3) for v in (x0,z0,x1-x0,z1-z0)],round(float(lo[1]),3)
if __name__=='__main__':
    with mp.get_context('fork').Pool(4) as p: res=p.map(one,sorted(JOB),chunksize=2)
    C=10; rows=(len(res)+C-1)//C; A=np.zeros((rows*PX,C*PX)); meta={}
    for i,(k,b,r,y) in enumerate(res): A[i//C*PX:(i//C+1)*PX,i%C*PX:(i%C+1)*PX]=b; meta[k]=[i,*r]
    Image.fromarray((A*255+.5).astype(np.uint8)).save(R+'/light/contact.png'); json.dump(dict(cols=C,rows=rows,pieces=meta),open(R+'/light/contact.json','w'),separators=(',',':')); print(len(res),A.shape,A.max(),[(k,y) for k,b,r,y in res if abs(y)>.01])
