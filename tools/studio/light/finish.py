"""Put the traced daylight together: light atlas for walls, floors and ceilings, probes for furniture and trim.
Needs trace.npz (light.py) and gather.npz (gather.py). Writes light_a.png, light_b.png, light.json, probes_raw.bin."""
import gather as G, numpy as np, json, multiprocessing as mp
from gather import *
from PIL import Image
from scipy.ndimage import gaussian_filter as gf, distance_transform_edt as edt
KIND=np.array([{'floor':0,'walls':1,'ceiling':2,'trim':1}[s['kind']] for s in SF])[S]
def spread(s,val,known,sig):
    """Values known at a sparse set of texels, spread smoothly over each wall face without crossing a corner."""
    n=val.shape[1]; H,W=s['H'],s['W']; im=np.zeros((H,W,n)); m=np.zeros((H,W)); at=s['idx']>=0; k=np.zeros((H,W),bool); k[at]=known[s['idx'][at]-s['a']]; im[k]=val[s['idx'][k]-s['a']]; m[k]=1; out=np.zeros_like(im); p=s['ppm']
    for c in s['cells']:
        x0,y0=int(c['x']*p-.01),int(c['y']*p-.01); x1,y1=int(np.ceil((c['x']+c['w'])*p)),int(np.ceil((c['y']+c['h'])*p)); q=m[y0:y1,x0:x1]
        if not q.any(): continue
        w=gf(q,sig,mode='constant',truncate=5); f=np.stack([gf(im[y0:y1,x0:x1,j],sig,mode='constant',truncate=5) for j in range(n)],-1)/np.maximum(w,1e-9)[...,None]; good=w>1e-6; i=edt(~good,return_distances=False,return_indices=True); out[y0:y1,x0:x1]=f[i[0],i[1]]
    return out
def probes(r):
    room=RD[r]; b=room['level']*LH; x0,x1=min(q['x0'] for q in room['rects']),max(q['x1'] for q in room['rects']); z0,z1=min(q['z0'] for q in room['rects']),max(q['z1'] for q in room['rects']); top=2.8 if r=='hall' else 2.55; nx,ny,nz=max(3,round((x1-x0)/.62)),5,max(3,round((z1-z0)/.62)); m=.16
    lo=np.array([x0+m,b+.12,z0+m]); hi=np.array([x1-m,b+top,z1-m]); gx,gy,gz=[np.linspace(lo[i],hi[i],n) for i,n in enumerate((nx,ny,nz))]; Zz,Yy,Xx=np.meshgrid(gz,gy,gx,indexing='ij'); pts=np.stack([Xx,Yy,Zz],-1).reshape(-1,3); n=len(pts); valid=inroom(r,pts[:,0],pts[:,2],-.1); st=J['stairs']
    k=(st['zBottom']-pts[:,2])/(st['zBottom']-st['zTop'])*LH; ins=(pts[:,0]>st['x0']-.03)&(pts[:,0]<st['x1'])&(pts[:,2]>st['zTop'])&(pts[:,2]<st['zBottom']); valid&=~(ins&(pts[:,1]<k+.05)&(pts[:,1]<LH)); R=np.random.default_rng(5); NRP=4096; i=np.arange(NRP)+.5; ph=np.pi*(1+5**.5)*i; cz=1-2*i/NRP; d0=np.stack([np.cos(ph)*np.sqrt(1-cz**2),cz,np.sin(ph)*np.sqrt(1-cz**2)],-1)
    C=np.zeros((n,5,4)); ri=rooms.index(r); gs=np.array(GS)
    for a in range(0,n,60):
        p=pts[a:a+60]; o=np.repeat(p,NRP,0); d=np.tile(d0,(len(p),1)); pid,u,v,tf=hit(o,d); t=tex_at(pid,u,v); t=np.where(t<0,NT,t); f=G.SOFT[t].copy(); k=np.nonzero((tf<NEAR)&(t<NT))[0]; f[k,1:]+=SUNL[t[k]]*alb[t[k],None]; miss=np.nonzero(pid<0)[0]; miss=miss[~through_any(o[miss],d[miss])]; Lr=np.zeros((len(o),5)); Lr[:,1:]=f; Lr[miss,0]=sky(d[miss]); Lr[miss,2:]+=gnd(d[miss])[:,None]*gs[None]
        Lr=Lr.reshape(len(p),NRP,5); C[a:a+60,:,0]+=Lr.mean(1); C[a:a+60,:,1:]+=2*np.einsum('prk,rj->pkj',Lr,d0)/NRP
        for w,_ in G.PAIR[ri]:
            c,ea,eb,wn,A=portal(w); X,Y=strat(R,len(p),16,16); dv=(c+X[...,None]*ea+Y[...,None]*eb)-p[:,None]; l2=(dv**2).sum(-1); dv/=np.sqrt(l2)[...,None]; w_=np.clip(dv@wn,0,1)/np.maximum(l2,.02)*A/256/(4*np.pi); dd=dv.reshape(-1,3); vis=(hit(np.repeat(p,256,0),dd)[0]<0).reshape(w_.shape); ls=np.where(vis,w_*sky(dd).reshape(w_.shape),0); lg=np.where(vis,w_*gnd(dd).reshape(w_.shape),0)
            for kk,l in((0,ls),(2,lg*GS[0]),(3,lg*GS[1]),(4,lg*GS[2])): C[a:a+60,kk,0]+=l.sum(1); C[a:a+60,kk,1:]+=2*np.einsum('pr,prj->pj',l,dv)
        # sunlit patches further off: radiance B/pi over the solid angle they fill, averaged over the sphere
        C[a:a+60,2:]+=patches(R,p,None,ri,512)
    from scipy.spatial import cKDTree
    if (~valid).any(): C[~valid]=C[valid][cKDTree(pts[valid]).query(pts[~valid])[1]]
    return r,C,[nx,ny,nz],lo.tolist(),hi.tolist()
if __name__=='__main__':
    prepare(); say('ready'); Q=np.load(D+'/gather.npz'); far=np.zeros((NT,2)); g=np.zeros((NT,4)); known=np.zeros(NT,bool); far[Q['ix']]=Q['far']; g[Q['ix']]=Q['g']; known[Q['ix']]=np.isfinite(Q['g']).all(1)&np.isfinite(Q['far']).all(1); g[~known]=0; far[~known]=0; say('points kept',int(known.sum()),'of',len(Q['ix'])); own=Q['own']; ao=Z['ao']
    with mp.get_context('fork').Pool(int(os.environ.get('PROCS','4'))) as pool: PR=pool.map(probes,rooms,chunksize=1)
    say('probes',sum(len(p[1]) for p in PR)); meta={'rooms':{},'surfaces':{}}; blob=[]; o=0
    for r,C,dm,lo,hi in PR: meta['rooms'][r]=dict(n=dm,o=o,min=[round(v,3) for v in lo],max=[round(v,3) for v in hi]); blob.append(C.reshape(-1,20)); o+=len(C)
    np.concatenate(blob).astype('<f2').tofile(D+'/probes_raw.bin')
    # which surfaces the bounced light came from, so new paint colours tint it correctly
    H=Z['H']; rad=G.SOFT.sum(1); rad[:NT]+=(SUNL*alb[:,None]).sum(1); hk=np.append(KIND,3)[np.where(H<0,NT,H)]; qh=rad[np.where(H<0,NT,H)]; W3=np.stack([(qh*(hk==k)).sum(1) for k in range(3)],-1); del hk,qh
    tiles=[]; gs=np.array(GS)[None]
    for s in SF:
        if not s['main']: continue
        a,b=s['a'],s['b']; near,_=blur_cells(s,own[a:b],1.); wide=spread(s,np.concatenate([far[a:b],g[a:b]],1),known[a:b],2.6); im3,_=blur_cells(s,ao[a:b],1.6); A=np.stack([near[...,0]+wide[...,0],wide[...,2],im3],-1); B=wide[...,3:]+(near[...,1:]+wide[...,1:2])*gs; w=W3[a:b].sum(0); w=w/max(1e-9,w.sum()); tiles.append((s['id'],A,B,w))
    scale=dict(sky=float(max(t[1][...,0].max() for t in tiles)),bounce=float(max(t[1][...,1].max() for t in tiles)),sun=float(max(np.percentile(t[2],99.97) for t in tiles))); print(scale); PW=2.4
    tiles.sort(key=lambda t:-t[1].shape[0]); AW=1024; x=y=rh=0; OA=np.zeros((2400,AW,3)); OB=np.zeros((2400,AW,3)); r=np.random.default_rng(0)
    for sid,A,B,w in tiles:
        ii=edt(~(A[...,0]+A[...,1]>1e-7),return_distances=False,return_indices=True); A=A[ii[0],ii[1]]; B=B[ii[0],ii[1]]; h,wd=A.shape[:2]
        if x+wd+2>AW: x=0; y+=rh; rh=0
        pad=lambda a: np.pad(a,((1,1),(1,1),(0,0)),mode='edge'); OA[y:y+h+2,x:x+wd+2]=pad(np.stack([(A[...,0]/scale['sky'])**(1/PW),(A[...,1]/scale['bounce'])**(1/PW),A[...,2]],-1)); OB[y:y+h+2,x:x+wd+2]=pad((B/scale['sun'])**(1/PW)); s=next(q for q in SF if q['id']==sid)
        meta['surfaces'][sid]=[x+1,y+1,round(s['w']*s['ppm'],3),round(s['h']*s['ppm'],3)]+[round(float(v),3) for v in w]+[round(float(v),5) for v in(A[...,0].mean(),A[...,1].mean(),*B.mean((0,1)))]; x+=wd+2; rh=max(rh,h+2)
    HH=y+rh; meta.update(size=[AW,HH],scale=scale,power=PW,probes=o)
    # a little noise spreads the 8-bit steps, which the app blurs away again
    for n,O in(('a',OA),('b',OB)): q=np.clip(O[:HH],0,1)*255; Image.fromarray(np.clip(np.floor(q+r.random(q.shape)*(q>0)),0,255).astype(np.uint8)).save(D+f'/light_{n}.png')
    json.dump(meta,open(D+'/light.json','w'),separators=(',',':')); say('atlas',HH)
