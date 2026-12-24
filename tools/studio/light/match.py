"""Last step for the light: nudge the points in the air that lie next to walls, floors and ceilings until a
surface lit by them looks like the traced surface beside it, so skirting, doors, switches and rugs sit in the same light.
Reads light_a.png, light_b.png, light.json and probes_raw.bin (finish.py), writes probes.bin."""
import json, numpy as np, scipy.sparse as sp
from scipy.sparse.linalg import lsqr
from gather import *
from PIL import Image
m=json.load(open(D+'/light.json')); im=[np.asarray(Image.open(D+f'/light_{k}.png')).astype(float)/255 for k in 'ab']; raw=np.fromfile(D+'/probes_raw.bin','<f2').reshape(-1,5,4).astype(float); pw,sc=m['power'],m['scale']
def gather_(s,n):
    ln=np.sqrt((s[:,1:]**2).sum(1))+1e-6; k=np.minimum(ln*.5/np.maximum(s[:,0],1e-5),.95); q=np.clip(.5+.5*(s[:,1:]*n).sum(1)/ln,0,1); p=1+2*k; low=(1-k)/(1+k); return s[:,0]*(low+(1-low)*(p+1)*q**p)
def weights(r,p):
    g=m['rooms'][r]; lo,hi=np.array(g['min']),np.array(g['max']); n=np.array(g['n']); c=np.clip((p-lo)/(hi-lo),0,1)*(n-1); i=np.minimum(c.astype(int),n-2); f=c-i; I,J_,V=[],[],[]
    for dz in(0,1):
        for dy in(0,1):
            for dx in(0,1): I.append(np.arange(len(p))); J_.append(((i[:,2]+dz)*n[1]+i[:,1]+dy)*n[0]+i[:,0]+dx); V.append(np.abs(1-dx-f[:,0])*np.abs(1-dy-f[:,1])*np.abs(1-dz-f[:,2]))
    return sp.csr_matrix((np.concatenate(V),(np.concatenate(I),np.concatenate(J_))),shape=(len(p),int(np.prod(n)))),g['o']
R=np.random.default_rng(1); out=raw.copy(); print('room      before p10 p50 p90    after p10 p50 p90')
for r in rooms:
    p,n,t=[],[],[]
    for s in SF:
        if not s['main'] or rooms[ROOM[s['a']]]!=r: continue
        x,y=m['surfaces'][s['id']][:2]; at=s['idx']>=0; yy,xx=np.nonzero(at); ix=s['idx'][at]; a=im[0][y+yy,x+xx]; b=im[1][y+yy,x+xx]; ok=np.nonzero(a[:,2]>.75)[0]; k=R.choice(ok,min(len(ok),2500),replace=False); p.append(P[ix[k]]); n.append(N[ix[k]]); t.append(np.stack([a[k,0]**pw*sc['sky'],a[k,1]**pw*sc['bounce'],*(b[k]**pw*sc['sun']).T],-1))
    p,n,t=map(np.concatenate,(p,n,t)); W,o=weights(r,p); M=W.shape[1]; walls=np.abs(n[:,1])<.5; show=[]
    for ch in range(5):
        x=raw[o:o+M,ch].copy(); x0=x.copy(); floor=max(t[:,ch].mean()*.15,1e-6); rel=1/(t[:,ch]+floor); reg=.3*np.sqrt(len(p)/M)/(np.abs(x0[:,:1]).repeat(4,1)+floor)
        for it in range(6):
            s=W@x; g=gather_(s,n); Jc=[]
            for j in range(4): h=np.maximum(np.abs(s[:,0])*1e-3,1e-7); q=s.copy(); q[:,j]+=h; Jc.append(sp.diags((gather_(q,n)-g)/h*rel)@W)
            A=sp.vstack([sp.hstack(Jc),sp.diags(reg.T.ravel())]).tocsr(); b=np.concatenate([(t[:,ch]-g)*rel,((x0-x)*reg).T.ravel()]); d=lsqr(A,b,damp=1e-4,iter_lim=150)[0].reshape(4,M).T; x=x+d*.8; x[:,0]=np.maximum(x[:,0],x0[:,0]*.4)
        out[o:o+M,ch]=x
    # never far from what was traced: no direction may gain or lose more than a quarter or so
    new=out[o:o+M]; old=raw[o:o+M]; t_=np.ones(M); dirs=np.array([[x,y,z] for x in(-1,0,1) for y in(-1,0,1) for z in(-1,0,1) if x or y or z],float); dirs/=np.linalg.norm(dirs,axis=1)[:,None]
    for grp in(slice(0,2),slice(2,5)):
        A0=old[:,grp].sum(1); lim=np.ones(M); todo=np.ones(M,bool); base=np.stack([gather_(A0,np.repeat(v[None],M,0)) for v in dirs],1)+A0[:,:1]*.08+1e-6
        for f in np.linspace(1,0,26):
            q=A0+(new[:,grp].sum(1)-A0)*f; r_=(np.stack([gather_(q,np.repeat(v[None],M,0)) for v in dirs],1)+A0[:,:1]*.08+1e-6)/base; good=(r_.min(1)>.8)&(r_.max(1)<1.3)|(f==0); lim[todo&good]=f; todo&=~good
        new[:,grp]=old[:,grp]+(new[:,grp]-old[:,grp])*lim[:,None,None]; t_=np.minimum(t_,lim)
    out[o:o+M]=new
    a=lambda S: (gather_(W@(S[o:o+M,0]+S[o:o+M,1]),n)/(t[:,0]+t[:,1]+1e-4))[walls]; print('%-9s'%r,'   ',*np.percentile(a(raw),[10,50,90]).round(2),'      ',*np.percentile(a(out),[10,50,90]).round(2),'   change of mean light %.2f'%(out[o:o+M,:2,0].sum()/raw[o:o+M,:2,0].sum()))
out.astype('<f2').tofile(D+'/probes.bin'); print(np.isfinite(out).all(), out.shape)
