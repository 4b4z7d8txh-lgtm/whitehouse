"""Bake the house's daylight: where sky and sun light lands, and how it bounces from room to room.
Outputs light_a.png (sky direct, sky bounced, corner shading), light_b.png (bounced sun: morning, afternoon, evening), light.json (layout, scales, bounce weights) and probes.bin (the same light sampled in the air of every room, for furniture)."""
import json, base64, sys, time, os, numpy as np, multiprocessing as mp
from embreex import rtcore_scene as rtcs; from embreex.mesh_construction import TriangleMesh
D=os.path.dirname(os.path.abspath(__file__)); T0=time.time(); say=lambda *a: print(f'{time.time()-T0:5.1f}s',*a,flush=True)
J=json.load(open(D+'/shell.json')); f32=lambda s:np.frombuffer(base64.b64decode(s),np.float32)
PPM=32.; TRIM=12.; NI=int(os.environ.get('NI','64')); NW=int(os.environ.get('NW','64')); LH=2.85
SUN=[np.array(s,float)/np.linalg.norm(s) for s in((7,6.5,-9),(-1.5,11,-8),(-8.5,3.3,-8))]
rng=np.random.default_rng(1)
# ---------------------------------------------------------------- surfaces and texels
SF=[]; V=[];UV=[];SI=[]; tex_p=[];tex_n=[];tex_s=[];tex_xy=[]; off=0; ALB={'floor':.42,'walls':.72,'ceiling':.82}
for k,s in enumerate(J['S']):
    p=f32(s['p']).reshape(-1,3).astype(float); n=f32(s['n']).reshape(-1,3).astype(float); u=f32(s['u']).reshape(-1,2).astype(float); i=np.frombuffer(base64.b64decode(s['i']),np.uint32) if s['i'] else np.arange(len(p)); t=i.reshape(-1,3)
    main=s['id'].rsplit('-',1)[-1] in ALB; ppm=PPM if main else TRIM; W,H=max(4,int(np.ceil(s['w']*ppm))),max(4,int(np.ceil(s['h']*ppm))); xy=np.stack([u[:,0]*s['w']*ppm,(1-u[:,1])*s['h']*ppm],-1)
    idx=np.full((H,W),-1,np.int64); P=[];N=[];Q=[]
    for a,b,c in t:
        A,B,C=xy[a],xy[b],xy[c]; d=(B[0]-A[0])*(C[1]-A[1])-(C[0]-A[0])*(B[1]-A[1])
        if abs(d)<1e-9: continue
        x0,y0=np.floor(np.minimum(np.minimum(A,B),C)-.5).astype(int); x1,y1=np.ceil(np.maximum(np.maximum(A,B),C)+.5).astype(int); X,Y=np.meshgrid(np.arange(max(0,x0),min(W,x1+1)),np.arange(max(0,y0),min(H,y1+1))); X=X.ravel();Y=Y.ravel(); px=X+.5;py=Y+.5
        w1=((px-A[0])*(C[1]-A[1])-(C[0]-A[0])*(py-A[1]))/d; w2=((B[0]-A[0])*(py-A[1])-(px-A[0])*(B[1]-A[1]))/d; w0=1-w1-w2; e=1e-6; ok=(w0>=-e)&(w1>=-e)&(w2>=-e)&(idx[Y,X]<0)
        if not ok.any(): continue
        X,Y,w0,w1,w2=X[ok],Y[ok],w0[ok,None],w1[ok,None],w2[ok,None]; idx[Y,X]=off+len(Q)*0+sum(map(len,Q))+np.arange(len(X)); P.append(w0*p[a]+w1*p[b]+w2*p[c]); nn=n[a]; N.append(np.repeat(nn[None],len(X),0)); Q.append(np.stack([X,Y],-1))
    cnt=sum(map(len,Q)); SF.append(dict(id=s['id'],main=main,ppm=ppm,W=W,H=H,idx=idx,w=s['w'],h=s['h'],cells=s['cells'],a=off,b=off+cnt,kind=s['id'].rsplit('-',1)[-1] if main else 'trim')); off+=cnt
    if cnt: tex_p.append(np.concatenate(P)); tex_n.append(np.concatenate(N)); tex_s.append(np.full(cnt,k)); tex_xy.append(np.concatenate(Q))
    V.append(p[i]); UV.append(u[i]); SI.append(np.full(len(t),k))
P=np.concatenate(tex_p); N=np.concatenate(tex_n); S=np.concatenate(tex_s); V=np.concatenate(V).reshape(-1,3,3); UV=np.concatenate(UV).reshape(-1,3,2); SI=np.concatenate(SI); NT=len(P); say('texels',NT,'tris',len(V))
alb=np.array([ALB.get(s['kind'],.72) for s in SF])[S]
# outside shell: walls with openings, roof, ground
def quad(a,b,c,d): return [[a,b,c],[a,c,d]]
X_=[]; E=5.3; top=2*LH+.06
for ax in('x','z'):
    for at in(-5,5):
        ops=[o for o in J['openings'] if o['axis']==ax and abs(o['at']-at)<.01]; us=sorted({-E,E,*[o['from'] for o in ops],*[o['to'] for o in ops]}); vs=sorted({-.06,top,*[o['level']*LH+o['y0'] for o in ops],*[o['level']*LH+o['y1'] for o in ops]})
        for u0,u1 in zip(us,us[1:]):
            for v0,v1 in zip(vs,vs[1:]):
                um,vm=(u0+u1)/2,(v0+v1)/2
                if any(o['from']<um<o['to'] and o['level']*LH+o['y0']<vm<o['level']*LH+o['y1'] for o in ops): continue
                q=lambda u,v:[np.sign(at)*E,v,u] if ax=='x' else [u,v,np.sign(at)*E]; X_+=quad(q(u0,v0),q(u1,v0),q(u1,v1),q(u0,v1))
r=E+.25; X_+=quad([-r,top,-r],[r,top,-r],[r,top,r],[-r,top,r]); nx=len(X_); TV=np.concatenate([V,np.array(X_,float)]).astype(np.float32)
# ---------------------------------------------------------------- windows as light portals, per room
rooms=[r['id'] for r in J['rooms']]; RD={r['id']:r for r in J['rooms']}
def inroom(r,x,z,m=0.): return np.any([(x>q['x0']-m)&(x<q['x1']+m)&(z>q['z0']-m)&(z<q['z1']+m) for q in RD[r]['rects']],0)
WIN={r:[] for r in rooms}
for o in J['openings']:
    if o['kind'] not in('window','front'): continue
    s=-np.sign(o['at']); mid=(o['from']+o['to'])/2; x,z=(o['at']+s*.3,mid) if o['axis']=='x' else (mid,o['at']+s*.3)
    for r in rooms:
        if RD[r]['level']==o['level'] and inroom(r,x,z): WIN[r].append(o)
WIN['hall']+=[o for o in WIN['landing']]*0
def portal(o):
    """Corner, edge vectors, outward normal and area of an opening, on the inner wall plane."""
    b=o['level']*LH; g=np.sign(o['at']); pl=o['at']-g*.055; u0,u1,y0,y1=o['from'],o['to'],b+o['y0'],b+o['y1']
    if o['kind']=='front': return None
    if o['axis']=='x': return np.array([pl,y0,u0]),np.array([0,0,u1-u0]),np.array([0,y1-y0,0]),np.array([g,0,0]),(u1-u0)*(y1-y0)
    return np.array([u0,y0,pl]),np.array([u1-u0,0,0]),np.array([0,y1-y0,0]),np.array([0,0,g]),(u1-u0)*(y1-y0)
surf_room=[s['id'].rsplit('-',1)[0] if s['main'] else None for s in SF]
def room_of(p):
    out=np.full(len(p),-1)
    for k,r in enumerate(rooms): m=(p[:,1]>LH-.13)==(RD[r]['level']==1); out[m&inroom(r,p[:,0],p[:,2])]=k
    return out
ROOM=np.where(np.array([surf_room[k] is not None for k in range(len(SF))])[S],np.array([rooms.index(r) if r else -1 for r in surf_room])[S],room_of(P+N*.05))
# sky radiance 1; below the horizon a sunlit lawn and hedges
def sky(d): y=d[:,1]; return np.where(y>0,.75+.35*np.clip(y,0,1)**.5,.30)
def gnd(d): return np.where(d[:,1]<=.02,1.,0.)  # share of the view that is ground, lit by the sun
GS=[.22*max(.12,s[1]) for s in SUN]
SC=None
def scene():
    global SC
    if SC is None: SC=rtcs.EmbreeScene(); TriangleMesh(SC,TV)
    return SC
def hit(o,d,full=True):
    r=scene().run(o.astype(np.float32),d.astype(np.float32),output=1); return r['primID'],r['u'],r['v'],r['tfar']
def basis(n):
    s=np.where(n[:,2]>=0,1.,-1.); a=-1/(s+n[:,2]); b=n[:,0]*n[:,1]*a; return np.stack([1+s*n[:,0]**2*a,s*b,-s*n[:,0]],-1),np.stack([b,s+n[:,1]**2*a,-n[:,1]],-1)
def tex_at(pid,u,v):
    """Texel under each hit; -1 when it is not part of the house."""
    out=np.full(len(pid),-1,np.int64); m=(pid>=0)&(pid<len(V)); q=pid[m]; w=UV[q]; c=w[:,0]*(1-u[m]-v[m])[:,None]+w[:,1]*u[m][:,None]+w[:,2]*v[m][:,None]; sf=SI[q]; r=np.full(len(q),-1,np.int64)
    for k in np.unique(sf):
        s=SF[k]; g=sf==k; x=np.clip((c[g,0]*s['w']*s['ppm']).astype(int),0,s['W']-1); y=np.clip(((1-c[g,1])*s['h']*s['ppm']).astype(int),0,s['H']-1); r[g]=s['idx'][y,x]
    out[m]=r; return out
def through_own(o,d,room,lim=60.):
    """Does an escaping ray leave by a window of the given room? Those are sampled separately."""
    res=np.zeros(len(o),bool)
    for w in WIN[rooms[room]] if room>=0 else []:
        q=portal(w)
        if q is None: continue
        c,a,b,n,A=q; dn=d@n; t=((c-o)@n)/np.where(np.abs(dn)<1e-6,1e-6,dn); h=o+d*t[:,None]-c; u=h@a/(a@a); v=h@b/(b@b); res|=(t>0)&(u>=0)&(u<=1)&(v>=0)&(v<=1)
    return res
def job_texels(rg):
    a,b=rg; R=np.random.default_rng(a+7); n=b-a; p=P[a:b]+N[a:b]*.004; nn=N[a:b]; t,bt=basis(nn); out=dict(a=a,b=b); H=np.full((n,NI),-1,np.int32); esc=np.zeros((n,2)); ao=np.zeros(n)
    s1=int(np.sqrt(NI)); s2=NI//s1; k=np.arange(NI); r1=((k%s1)[None]+R.random((n,NI)))/s1; r2=((k//s1)[None]+R.random((n,NI)))/s2; ph=2*np.pi*r1; r=np.sqrt(r2); d=(t[:,None]*(r*np.cos(ph))[...,None]+bt[:,None]*(r*np.sin(ph))[...,None]+nn[:,None]*np.sqrt(1-r2)[...,None]).reshape(-1,3); o=np.repeat(p,NI,0)
    pid,u,v,tf=hit(o,d); H[:]=tex_at(pid,u,v).reshape(n,NI); miss=pid<0; ao=1-(np.clip(1-np.where(miss,9,tf)/.45,0,1)**1.4).reshape(n,NI).mean(1)
    if miss.any():
        rm=np.repeat(ROOM[a:b],NI); mi=np.nonzero(miss)[0]; keep=np.ones(len(mi),bool)
        for q in np.unique(rm[mi]): g=rm[mi]==q; keep[g]=~through_own(o[mi[g]],d[mi[g]],q)
        mi=mi[keep]; np.add.at(esc[:,0],mi//NI,sky(d[mi])/NI); np.add.at(esc[:,1],mi//NI,gnd(d[mi])/NI)
    for q in np.unique(ROOM[a:b]):
        if q<0: continue
        g=np.nonzero(ROOM[a:b]==q)[0]
        for w in WIN[rooms[q]]:
            pt=portal(w)
            if pt is None: continue
            c,ea,eb,wn,A=pt; f=g[((c+ea/2+eb/2-p[g])*nn[g]).sum(1)>-1.6]; m1=int(round(np.sqrt(NW*np.linalg.norm(ea)/np.linalg.norm(eb)))); m1=max(3,min(NW//3,m1)); m2=max(3,NW//m1); m=m1*m2; k=np.arange(m)
            for ch in range(0,len(f),20000):
                e=f[ch:ch+20000]; x=((k%m1)[None]+R.random((len(e),m)))/m1; y=((k//m1)[None]+R.random((len(e),m)))/m2; tp=c+x[...,None]*ea+y[...,None]*eb; dv=tp-p[e][:,None]; l2=(dv**2).sum(-1); dv/=np.sqrt(l2)[...,None]; ct=np.clip((dv*nn[e][:,None]).sum(-1),0,1); cw=np.clip(dv@wn,0,1); wt=(ct*cw/np.maximum(l2,.01)*A/m/np.pi).ravel(); dd=dv.reshape(-1,3); act=wt>1e-7; oo=np.repeat(p[e],m,0); vis=np.zeros(len(wt),bool)
                if act.any(): pid,_,_,_=hit(oo[act],dd[act]); vis[np.nonzero(act)[0]]=pid<0
                np.add.at(esc[:,0],np.repeat(e,m),np.where(vis,wt*sky(dd),0)); np.add.at(esc[:,1],np.repeat(e,m),np.where(vis,wt*gnd(dd),0))
    sun=np.zeros((n,3))
    for i,sd in enumerate(SUN): c=nn@sd; m=np.nonzero(c>.01)[0]; pid,_,_,_=hit(p[m]+nn[m]*.01,np.repeat(sd[None],len(m),0)); sun[m,i]=np.where(pid<0,c[m],0)
    return dict(a=a,b=b,H=H,esc=esc,ao=ao,sun=sun)
def blur_cells(s,val,sig,valid=None):
    """Smooth inside each wall face only, so light never leaks round a corner."""
    from scipy.ndimage import gaussian_filter as gf
    im=np.zeros((s['H'],s['W'])+val.shape[1:]); ok=s['idx']>=0; im[ok]=val[s['idx'][ok]-s['a']]; m=ok.astype(float); out=im.copy(); p=s['ppm']
    for c in s['cells']:
        x0,y0=int(c['x']*p-.01),int(c['y']*p-.01); x1,y1=int(np.ceil((c['x']+c['w'])*p)),int(np.ceil((c['y']+c['h'])*p)); q=m[y0:y1,x0:x1]
        if not q.any(): continue
        w=gf(q,sig,mode='constant'); sub=im[y0:y1,x0:x1]*(q if val.ndim==1 else q[...,None]); f=np.stack([gf(sub[...,k],sig,mode='constant') for k in range(val.shape[1])],-1)/np.maximum(w,1e-6)[...,None] if val.ndim>1 else gf(sub,sig,mode='constant')/np.maximum(w,1e-6); out[y0:y1,x0:x1]=np.where((w>1e-4) if val.ndim==1 else (w>1e-4)[...,None],f,0)
    return out,out[ok][np.argsort(s['idx'][ok])]
if __name__=='__main__':
    ctx=mp.get_context('fork'); ch=[(a,min(NT,a+24000)) for a in range(0,NT,24000)]; H=np.zeros((NT,NI),np.int32); esc=np.zeros((NT,2)); ao=np.zeros(NT); sun=np.zeros((NT,3))
    with ctx.Pool(4) as pool:
        for r in pool.imap_unordered(job_texels,ch): a,b=r['a'],r['b']; H[a:b]=r['H']; esc[a:b]=r['esc']; ao[a:b]=r['ao']; sun[a:b]=r['sun']
    say('traced; sky mean',esc[:,0].mean().round(4)); np.savez(D+'/trace.npz',H=H,esc=esc,ao=ao,sun=sun); say('saved')
