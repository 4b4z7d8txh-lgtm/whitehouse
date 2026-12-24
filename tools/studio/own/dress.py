"""dress.py <1|2>   bedding for the double (1) or king (2) bed, from the settled duvet of cloth.py: soft creases on the duvet, a white
band turned down at the pillows and a throw across the foot. Writes cloth/dress<n>.npz, read by pieces.py."""
import bpy, sys, os, numpy as np
from mathutils import noise, Vector
from mathutils.bvhtree import BVHTree
from scipy.ndimage import map_coordinates as mc, gaussian_filter as gf
K=int(sys.argv[1]); H=os.path.dirname(os.path.abspath(__file__)); MW,MT,FT,PL=[None,(.640,.497,.955,-.50),(.735,.560,.985,-.47)][K]; C=.022
z=np.load(f'{H}/cloth/bed{K}_duvet.npz'); X=MW+.235; Y0=-FT-.20; Y1=-PL+.02; nx=round(2*X/C); ny=round((Y1-Y0)/C); f=z['f'][:nx*ny]; P=np.full((ny+1,nx+1,3),np.nan)
for v in np.unique(f): u=z['uv'][v]; P[round((u[1]-Y0)/(Y1-Y0)*ny),round((u[0]+X)/(2*X)*nx)]=z['v'][v]
assert not np.isnan(P).any(),'gaps in the duvet'
L,W=Y1-Y0,2*X
# the simulation used plain blocks; the real frame is a little larger, so the cloth is eased out until it clears the frame
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{H}/../pipe/plain/bed_{K}.glb'); bv=[]; bf=[]
for o in bpy.data.objects:
    if o.type=='MESH': o.data.calc_loop_triangles(); n0=len(bv); bv+=[tuple(o.matrix_world@q.co) for q in o.data.vertices]; bf+=[tuple(n0+i for i in t.vertices) for t in o.data.loop_triangles]
BED=BVHTree.FromPolygons(bv,bf)
def gap(p,T=BED):
    """How far each point is outside the bed or another cloth, and which way is out (pillows are left alone)."""
    q=p.reshape(-1,3); d=np.full(len(q),.2); n=np.zeros_like(q)
    for i,x in enumerate(q):
        l,m,_,_=T.find_nearest(x,.09)
        if l is not None and (T is not BED or m.z>-.35 and not(l.y>-PL-.03 and l.z>MT+.004)): d[i]=(Vector(x)-l)@m; n[i]=m
    return d.reshape(p.shape[:-1]),n.reshape(p.shape)
def ease(p,m,s,under=()):
    """Move a cloth out of the bed and of the cloths under it, spreading the movement so it stays smooth."""
    for t in range(7*(1+len(under))):
        T,mm=((BED,m),*under)[t%(1+len(under))]; d,n=gap(p,T); need=np.maximum(mm-d,0)
        if need.max()<5e-4: continue
        push=n*need[...,None]; soft=gf(push,(s,s,0),mode='nearest'); k=np.linalg.norm(push,axis=-1,keepdims=True); p=p+np.where(k>1e-9,np.maximum(1,np.einsum('ijk,ijk->ij',soft,n)[...,None]/np.maximum(k,1e-9))*push,soft)
    return p
P=ease(P,.013,1.6)
def at(u,v):
    """The settled duvet at cloth coordinates; past its hem it carries on in the direction it was hanging."""
    j=(v-Y0)/L*ny; i=(u+X)/W*nx; jc,ic=np.clip(j,0,ny),np.clip(i,0,nx); g=lambda a,b: np.stack([mc(P[...,k],[a,b],order=3,mode='nearest') for k in range(3)],-1); p=g(jc,ic); e=3.
    for d,c,n,ax in((i-ic,ic,nx,1),(j-jc,jc,ny,0)):
        if np.abs(d).max()>0: q=g(jc,np.clip(ic-np.sign(d)*e,0,nx)) if ax else g(np.clip(jc-np.sign(d)*e,0,ny),ic); p=p+(p-q)/e*np.abs(d)[...,None]
    return p
def normals(p): a=np.gradient(p,axis=1); b=np.gradient(p,axis=0); n=np.cross(a,b); return n/np.maximum(np.linalg.norm(n,axis=-1,keepdims=True),1e-9)
nz=lambda u,v,s,o: np.array([noise.noise(Vector((a*s,b*s,o))) for a,b in zip(u.ravel(),v.ravel())]).reshape(u.shape)
def creases(u,v,o,k=1.):
    """Broad soft swells, a few long folds and small puckers, in metres."""
    wu=u+.10*nz(u,v,2.,o+5); wv=v+.10*nz(u,v,2.,o+9); big=nz(u,v,2.3,o); a=np.maximum(0,1-np.abs(nz(wu*1.1+wv*.5,wv*1.3-wu*.4,2.6,o+1))*2.4)**4; b=np.maximum(0,1-np.abs(nz(wu*.7-wv*1.1,wv*.9+wu*.8,5.5,o+2))*2.6)**4; c=np.maximum(0,1-np.abs(nz(wu,wv,12.,o+3))*2.6)**3
    return k*(.016*big+.013*a+.0075*b+.0028*c)
def faces(h,w,flip=False): a=np.arange((h-1)*w).reshape(h-1,w)[:,:-1].ravel(); q=np.stack([a,a+1,a+w+1,a+w],1); return q[:,::-1] if flip else q
grid=lambda u0,u1,v0,v1,c: np.meshgrid(np.linspace(u0,u1,round((u1-u0)/c)+1),np.linspace(v0,v1,round((v1-v0)/c)+1))
out={}
def put(n,p,u,v,fl): out[n+'_v']=p.reshape(-1,3).astype(np.float32); out[n+'_uv']=np.stack([u,v],-1).reshape(-1,2).astype(np.float32); out[n+'_f']=fl.astype(np.int32)
# duvet: the upper cloth, its hem tucked under so it looks filled
U,V=grid(-X,X,Y0,Y1,.0125); base=at(U,V); N=normals(gf(base,(1.5,1.5,0))); hem=np.minimum.reduce([X-np.abs(U),V-Y0,Y1-V]); env=np.clip(hem/.09,0,1); D=creases(U,V,3.+K)*env; D=np.maximum(D,.009-gap(base)[0]); top=base+N*D[...,None]
def surface(u,v):
    """The creased duvet anywhere, with its normals."""
    p=at(u,v); inside=(np.abs(u)<=X)&(v>=Y0)&(v<=Y1); d=mc(D,[(np.clip(v,Y0,Y1)-Y0)/L*(D.shape[0]-1),(np.clip(u,-X,X)+X)/W*(D.shape[1]-1)],order=1); n=normals(gf(p,(2.,2.,0))); return p+n*d[...,None],n
h,w=U.shape; ring=np.concatenate([np.arange(w),np.arange(1,h)*w+w-1,(h-1)*w+np.arange(w-2,-1,-1),np.arange(h-2,0,-1)*w]); vp=top.reshape(-1,3); vn=N.reshape(-1,3); uv=np.stack([U,V],-1).reshape(-1,2); cu=np.array([0,(Y0+Y1)/2]); d=cu-uv[ring]; d/=np.linalg.norm(d,axis=1,keepdims=True)
R=[]; Ruv=[]
for t_,dn in((.004,.012),(.02,.026),(.06,.034)): q=uv[ring]+d*t_; b=at(q[:,0][None],q[:,1][None])[0]; R.append(b-vn[ring]*dn); Ruv.append(uv[ring]-d*(.02+t_))
m=len(ring); F=[faces(h,w)]; pv=ring; off=h*w
for k in range(3): cr=off+k*m+np.arange(m); F.append(np.stack([pv,cr,np.roll(cr,-1),np.roll(pv,-1)],1)); pv=cr
DUVET=BVHTree.FromPolygons(vp.tolist(),faces(h,w).tolist())
out['duvet_v']=np.concatenate([vp]+R).astype(np.float32); out['duvet_uv']=np.concatenate([uv]+Ruv).astype(np.float32); out['duvet_f']=np.concatenate(F).astype(np.int32)
def lay(n,u,v,lift,extra,o,thick):
    """A cloth lying on the duvet: it follows the broad shape, bridges the small hollows and never sinks in."""
    s,nn=surface(u,v); sm=gf(s,(2.6,2.6,0)); up=np.einsum('ijk,ijk->ij',s-sm,nn); own=creases(u,v,o,extra); lift=lift+np.maximum(own,-.3*lift); g=gf(np.maximum(up,0),1.2)+lift; p=sm+nn*np.maximum(g,up+lift*.6)[...,None]
    # past the duvet's hem nothing holds the cloth in shape, so it hangs evenly
    w=np.clip((np.abs(u)-(X-.17))/.12,0,1); w=(w*w*(3-2*w))[...,None]
    for _ in range(3): q=np.pad(p,((9,9),(9,9),(0,0)),mode='reflect',reflect_type='odd'); q=gf(q,(3.2,3.2,0))[9:-9,9:-9]; p=ease(p+(q-p)*w,.017,2.6,((DUVET,.009),))
    nn=normals(gf(p,(1.2,1.2,0)))
    h,w=u.shape; ring=np.concatenate([np.arange(w),np.arange(1,h)*w+w-1,(h-1)*w+np.arange(w-2,-1,-1),np.arange(h-2,0,-1)*w]); a=(p+nn*thick).reshape(-1,3); b=(p-nn*thick*.3).reshape(-1,3)[ring]; m=len(ring); cr=h*w+np.arange(m); mid=(a[ring]+b)/2; uv=np.stack([u,v],-1).reshape(-1,2)
    out[n+'_v']=np.concatenate([a,b]).astype(np.float32); out[n+'_uv']=np.concatenate([uv,uv[ring]+.01]).astype(np.float32); out[n+'_f']=np.concatenate([faces(h,w),np.stack([ring,cr,np.roll(cr,-1),np.roll(ring,-1)],1)]).astype(np.int32)
# throw: a little askew, hanging further than the duvet
u,v=grid(-(X+.09),X+.09,-FT+.18,-FT+.71,.014); lay('throw',u,v+u*.055+.012*nz(u,v*0,1.7,50.+K),.007,.55,31.+K,.005)
# the band turned down at the pillows, rolling over the duvet's end
u,v=grid(-(X+.012),X+.012,Y1-.30,Y1+.0,.0135); lay('band',u,v+.010*nz(u,v*0,2.1,70.+K),.009,.5,41.+K,.007)
np.savez_compressed(f'{H}/cloth/dress{K}.npz',**out); print(K,{n[:-2]:(len(out[n]),len(out[n[:-1]+'f'])) for n in out if n.endswith('_v')},'lowest',[round(float(out[n][:,2].min()),3) for n in out if n.endswith('_v')])
