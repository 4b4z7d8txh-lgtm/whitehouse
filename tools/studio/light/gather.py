"""Second pass over the daylight. The first pass (light.py) finds roughly where light lands; this one looks at every wall,
floor and ceiling again with thousands of rays aimed at the windows and sunlit patches, so dim rooms come out smooth.
Writes gather.npz."""
import sys, os, numpy as np, multiprocessing as mp
import light as L
from light import *
Z=np.load(D+'/trace.npz'); ESC=Z['esc']; SUNL=Z['sun']; NEAR=1.0; NR=int(os.environ.get('NR','3600')); KW=int(os.environ.get('KW','144')); KS=int(os.environ.get('KS','320'))
def portal(o,_old=L.portal):
    """The open front door lets daylight in too."""
    return _old(dict(o,kind='window'))
def bounce(direct,H,n=7):
    g=np.zeros_like(direct); h=np.where(H<0,NT,H)
    for _ in range(n): q=np.append((direct+g)*alb[:,None],np.zeros((1,direct.shape[1])),0).astype(np.float32); g=np.stack([q[:,k][h].mean(1) for k in range(direct.shape[1])],-1)
    return g
def prepare():
    global SOFT,LITP,PAIR,WALL
    gs=np.array(GS)[None]; soft=np.concatenate([ESC[:,:1],ESC[:,1:]*gs],1); g=bounce(np.concatenate([ESC[:,:1],SUNL+ESC[:,1:]*gs],1),Z['H'])
    SOFT=np.append((soft+g)*alb[:,None],np.zeros((1,4)),0)                      # radiosity without direct sun
    area=np.array([1/s['ppm']**2 for s in SF])[S]; LITP=[]                       # sunlit texels, by sun
    for i in range(3): k=np.nonzero(SUNL[:,i]>.02)[0]; k=k[np.lexsort((k,ROOM[k]))]; LITP.append((k,SUNL[k,i]*alb[k]*area[k],ROOM[k]))
    WALL=[(rooms[r],o) for r in range(len(rooms)) for o in WIN[rooms[r]] if portal(o) is not None]
    # which windows can be seen from which rooms, through doorways and up the stairs
    PAIR={}; R=np.random.default_rng(3); main=np.array([s['main'] for s in SF])[S]
    for ri,r in enumerate(rooms):
        t=np.nonzero((ROOM==ri)&main)[0]; PAIR[ri]=[]
        for wr,o in WALL:
            if wr==r: PAIR[ri].append((o,True)); continue
            c,a,b,n,A=portal(o); m=60000; q=R.choice(t,m); tp=c+R.random((m,1))*a+R.random((m,1))*b; d=tp-(P[q]+N[q]*.004); l=np.linalg.norm(d,axis=1); d/=l[:,None]; f=((d*N[q]).sum(1)>0)&(d@n>0)
            if f.any() and (hit(P[q][f]+N[q][f]*.004,d[f])[0]<0).any(): PAIR[ri].append((o,False))
def through_any(o,d):
    res=np.zeros(len(o),bool)
    for _,w in WALL: c,a,b,n,A=portal(w); dn=d@n; t=((c-o)@n)/np.where(np.abs(dn)<1e-6,1e-6,dn); h=o+d*t[:,None]-c; u=h@a/(a@a); v=h@b/(b@b); res|=(t>0)&(u>=0)&(u<=1)&(v>=0)&(v<=1)
    return res
def strat(R,n,m1,m2): k=np.arange(m1*m2); return ((k%m1)[None]+R.random((n,m1*m2)))/m1,((k//m1)[None]+R.random((n,m1*m2)))/m2
def windows(R,p,nn,wins,K):
    """Sky and lawn seen through the given windows, by texel."""
    out=np.zeros((len(p),2))
    if len(p)>4000: return np.concatenate([windows(R,p[a:a+4000],nn[a:a+4000],wins,K) for a in range(0,len(p),4000)])
    for w in wins:
        c,ea,eb,wn,A=portal(w); m1=max(3,min(K//3,int(round(np.sqrt(K*np.linalg.norm(ea)/np.linalg.norm(eb)))))); m2=max(3,K//m1); m=m1*m2; f=np.nonzero(((c+ea/2+eb/2-p)*nn).sum(1)>-1.6)[0]
        if not len(f): continue
        x,y=strat(R,len(f),m1,m2); dv=c+x[...,None]*ea+y[...,None]*eb-p[f][:,None]; l2=(dv**2).sum(-1); dv/=np.sqrt(l2)[...,None]; ct=np.clip((dv*nn[f][:,None]).sum(-1),0,1); cw=np.clip(dv@wn,0,1); wt=(ct*cw/np.maximum(l2,.01)*A/m/np.pi).ravel(); dd=dv.reshape(-1,3); act=np.nonzero(wt>1e-8)[0]
        if not len(act): continue
        vis=np.zeros(len(wt),bool); vis[act]=hit(np.repeat(p[f],m,0)[act],dd[act])[0]<0; e=np.repeat(f,m)
        np.add.at(out[:,0],e,np.where(vis,wt*sky(dd),0)); np.add.at(out[:,1],e,np.where(vis,wt*gnd(dd),0))
    return out
def patches(R,p,nn,ri,K):
    """Sun bounced off the patches it falls on, further than NEAR away. nn=None: arriving from anywhere, with its direction."""
    n=len(p); out=np.zeros((n,3)) if nn is not None else np.zeros((n,3,4))
    for i,(k,B,rm) in enumerate(LITP):
        for sel in (np.nonzero(rm==ri)[0],np.nonzero(rm!=ri)[0]):
            if not len(sel): continue
            c=np.cumsum(B[sel]); tot=c[-1]; u=(np.arange(K)[None]+R.random((n,K)))/K*tot; j=sel[np.minimum(np.searchsorted(c,u.ravel()),len(sel)-1)]; q=k[j]; o=np.repeat(p,K,0); d=P[q]+N[q]*.004-o; l2=(d**2).sum(1); l=np.maximum(np.sqrt(l2),1e-6); d/=l[:,None]; l2=np.maximum(l2,1e-6); cs=np.clip(-(d*N[q]).sum(1),0,1)
            w=cs*tot/K/(np.pi*l2)*(l>=NEAR); w*=np.clip((d*np.repeat(nn,K,0)).sum(1),0,1) if nn is not None else .25*np.pi/np.pi; a=np.nonzero(w>1e-9)[0]
            if not len(a): continue
            _,_,_,tf=hit(o[a],d[a]); pid=hit(o[a],d[a])[0] if False else None; ok=(tf>=l[a]-.02)|~np.isfinite(tf); w[a[~ok]]=0; w=w.reshape(n,K)
            if nn is not None: out[:,i]+=w.sum(1)
            else: out[:,i,0]+=w.sum(1); out[:,i,1:]+=2*np.einsum('nk,nkj->nj',w,d.reshape(n,K,3))
    return out
def job_soft(ix):
    """Everything that varies slowly: far windows and bounced light."""
    R=np.random.default_rng(int(ix[0])+11); p=P[ix]+N[ix]*.004; nn=N[ix]; n=len(ix); far=np.zeros((n,2)); g=np.zeros((n,4)); s1=int(np.sqrt(NR)); s2=NR//s1; t,bt=basis(nn); r1,r2=strat(R,n,s1,s2); ph=2*np.pi*r1; r=np.sqrt(r2)
    d=((t[:,None]*(r*np.cos(ph))[...,None]+bt[:,None]*(r*np.sin(ph))[...,None]+nn[:,None]*np.sqrt(1-r2)[...,None])).reshape(-1,3); m=s1*s2; o=np.repeat(p,m,0); pid,u,v,tf=hit(o,d); tx=tex_at(pid,u,v); tx=np.where(tx<0,NT,tx); q=SOFT[tx]; near=(tf<NEAR)&(tx<NT); sl=np.zeros((len(tx),3)); k=np.nonzero(near)[0]; sl[k]=SUNL[tx[k]]*alb[tx[k],None]; q=q.copy(); q[:,1:]+=sl; g=q.reshape(n,m,4).mean(1)
    mi=np.nonzero(pid<0)[0]; leak=0
    if len(mi): mi=mi[~through_any(o[mi],d[mi])]; leak=len(mi)/len(o)
    for ri in np.unique(ROOM[ix]):
        e=np.nonzero(ROOM[ix]==ri)[0]; far[e]+=windows(R,p[e],nn[e],[w for w,own in PAIR[ri] if not own],KW); g[e,1:]+=patches(R,p[e],nn[e],ri,KS)
    return ix,far,g,leak
def job_own(rg):
    a,b=rg; R=np.random.default_rng(a+5); out=np.zeros((b-a,2)); p=P[a:b]+N[a:b]*.004
    for ri in np.unique(ROOM[a:b]):
        if ri<0: continue
        e=np.nonzero(ROOM[a:b]==ri)[0]
        for c in range(0,len(e),12000): f=e[c:c+12000]; out[f]=windows(R,p[f],N[a:b][f],[w for w,own in PAIR[ri] if own],KW)
    return a,b,out
def coarse(step):
    """A sparse grid of texels on every wall face."""
    pick=np.zeros(NT,bool)
    for s in SF:
        if not s['main']: continue
        pp=s['ppm']
        for c in s['cells']:
            x0,y0=int(c['x']*pp-.01),int(c['y']*pp-.01); x1,y1=int(np.ceil((c['x']+c['w'])*pp)),int(np.ceil((c['y']+c['h'])*pp)); sub=s['idx'][y0:y1,x0:x1]
            k=[np.unique(np.linspace(0,n-1,max(1,min(n,int(np.ceil((n-1)/step))+1))).round().astype(int)) for n in sub.shape]; q=sub[np.ix_(*k)]; pick[q[q>=0]]=True
    return np.nonzero(pick)[0]
if __name__=='__main__':
    prepare(); say('ready; windows seen',{rooms[r]:(sum(o for _,o in v),sum(not o for _,o in v)) for r,v in PAIR.items()},'sunlit',[len(k[0]) for k in LITP])
    ix=coarse(3); only=os.environ.get('ROOM_ONLY'); own_ix=np.array([s['main'] for s in SF])[S]
    if only: ix=ix[ROOM[ix]==rooms.index(only)]
    say('points',len(ix),'of',int(own_ix.sum())); far=np.zeros((NT,2)); g=np.zeros((NT,4)); own=np.zeros((NT,2)); np_=int(os.environ.get('PROCS','4')); jobs=np.array_split(ix,max(1,len(ix)//300)); lk=[]
    with mp.get_context('fork').Pool(np_) as pool:
        for n,(k,f,b,l) in enumerate(pool.imap_unordered(job_soft,jobs)):
            far[k]=f; g[k]=b; lk.append(l)
            if n%40==0: say(f'{n}/{len(jobs)}')
        say('soft light done; leaks',float(np.mean(lk)))
        rg=[(s['a']+a,min(s['b'],s['a']+a+12000)) for s in SF if s['main'] and (not only or s['id'].startswith(only)) for a in range(0,s['b']-s['a'],12000)]
        for a,b,o in pool.imap_unordered(job_own,rg): own[a:b]=o
    np.savez(D+'/gather.npz',ix=ix,far=far[ix],g=g[ix],own=own); say('saved')
