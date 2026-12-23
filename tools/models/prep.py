import numpy as np, json, base64, os
from PIL import Image, ImageFilter
S=os.path.dirname(os.path.abspath(__file__)); O=S+'/app/out/'
D=json.load(open(S+'/house.json')); f32=lambda s:np.frombuffer(base64.b64decode(s),np.float32)
def blur(a,s):
    r=int(3*s+1); k=np.exp(-np.arange(-r,r+1)**2/(2*s*s)); k/=k.sum()
    for ax in(0,1): a=np.apply_along_axis(lambda v:np.convolve(np.pad(v,r),k,'valid'),ax,a)
    return a
# ---------- light atlas: denoised per wall face, so light never leaks between faces
rects={}; tiles=[]
for e in D['meshes']:
    sid=e['sid']; p=f'{S}/app/raw/{sid}.npy'
    if not sid or not os.path.exists(p): continue
    a=np.load(p); H,W=a.shape[:2]; E=a[...,0].copy(); valid=(a[...,3]>.5)&(E>2e-5); g=D['geos'][e['g']]; uv=f32(g['u']).reshape(-1,2); n=len(uv)//3
    idx=np.frombuffer(base64.b64decode(g['i']),np.uint32) if g['i'] else np.arange(len(uv)); q=np.round(uv[idx]*20000).astype(int); par={}
    def find(x):
        while par.setdefault(x,x)!=x: x=par[x]
        return x
    for t in range(0,len(q),3):
        r=[find(tuple(q[t+k])) for k in range(3)]; par[r[1]]=r[0]; par[find(r[2])]=find(r[0])
    cells={}
    for t in q: k=find(tuple(t)); c=cells.setdefault(k,[9e9,9e9,-9e9,-9e9]); u,v=t/20000.; c[0]=min(c[0],u);c[1]=min(c[1],1-v);c[2]=max(c[2],u);c[3]=max(c[3],1-v)
    SG=3.2 if np.median(E[E>0])<.02 else 1.9; out=np.zeros((H,W)); done=np.zeros((H,W),bool)
    for x0,y0,x1,y1 in cells.values():
        X0,X1=max(0,int(np.floor(x0*W-.3))),min(W,int(np.ceil(x1*W+.3))); Y0,Y1=max(0,int(np.floor(y0*H-.3))),min(H,int(np.ceil(y1*H+.3)))
        # interior texels only: edge texels can sit half inside a neighbouring wall
        sub=E[Y0:Y1,X0:X1]; m=valid[Y0:Y1,X0:X1].astype(float)
        if min(sub.shape)>8: m[:1]=m[-1:]=0; m[:,:1]=m[:,-1:]=0
        l=np.log(np.maximum(sub,1e-4)); w=blur(m,SG); f=np.where(w>.02,blur(l*m,SG)/np.maximum(w,1e-6),0)
        for s in(4,12):
            if (w<=.02).any() and m.any(): w2=blur(m,s); f=np.where(w>.02,f,blur(l*m,s)/np.maximum(w2,1e-9)); w=np.maximum(w,(w2>.005)*.03)
        out[Y0:Y1,X0:X1]=np.exp(f); done[Y0:Y1,X0:X1]=True
    out[~done]=np.median(out[done]); t=np.clip((out/.13)**.3,.36,1); t=np.maximum(t,np.median(t[done])*.9) if sid in('doors','stairs') else t; tiles.append((sid,(t*255).round().astype(np.uint8)))
tiles.sort(key=lambda t:-t[1].shape[0]); AW=1024; x=y=rh=0; A=np.zeros((2048,AW),np.uint8)
for sid,t in tiles:
    h,w=t.shape
    if x+w>AW: x=0; y+=rh; rh=0
    A[y:y+h,x:x+w]=t; rects[sid]=[x,y,w,h]; x+=w; rh=max(rh,h)
A=A[:y+rh]; Image.fromarray(A).save(O+'light.webp',quality=92,method=6); json.dump(rects,open(O+'light.json','w'),separators=(',',':')); print('light',A.shape)
# ---------- seamless greyscale materials (brightest = 1; the app tints them)
rg=np.random.default_rng(3)
def noise(h,w,sy,sx,seed=None):  # periodic gaussian-filtered noise, unit variance
    fy=np.fft.fftfreq(h)[:,None]; fx=np.fft.fftfreq(w)[None]; n=np.fft.fft2(rg.standard_normal((h,w)))*np.exp(-2*np.pi**2*((fy*sy)**2+(fx*sx)**2)); a=np.fft.ifft2(n).real; return (a-a.mean())/a.std()
def save(name,a,q=88): print(name,a.shape,'mean',round(float(a.mean()),3)); Image.fromarray((np.clip(a,0,1)*255).round().astype(np.uint8)).save(O+name+'.webp',quality=q,method=6)
h,w=1024,512 # wood: 2 m along the grain x 1 m
X=np.arange(w)[None]/w; warp=noise(h,w,260,34)*.75+noise(h,w,60,9)*.13
ph=(X*24+warp*1.0)%1; ring=np.where(ph<.82,ph/.82,(1-ph)/.18)**1.7; fine=noise(h,w,40,.7); pore=np.clip(noise(h,w,9,.55)-1.35,0,None)
wd=.87-.12*ring*(.75+.25*noise(h,w,160,40))+.026*fine-.075*pore+.035*noise(h,w,220,50); save('wood',np.clip(wd/1.0,.2,1))
h=w=512 # fabric: 0.32 m, chunky linen weave of 64 threads
t=np.arange(h); th=8; r_=(t//th)[:,None]; c_=(t//th)[None]; over=((r_+c_)%2==0); u=(t%th+.5)/th; bx=np.sin(np.pi*u); 
rowv=rg.normal(0,1,(64,8)).repeat(8,0).repeat(64,1); colv=rg.normal(0,1,(8,64)).repeat(8,1).repeat(64,0)
hgt=np.where(over,bx[:,None]**.6*(.62+.38*np.sin(np.pi*u)[None]),bx[None]**.6*(.62+.38*np.sin(np.pi*u)[:,None])); tone=np.where(over,rowv,colv)
fb=.62+.27*hgt+.035*tone+.022*noise(h,w,1.2,1.2); save('fabric',fb,84)
cp=noise(512,512,1.6,1.6)*.09+noise(512,512,4,4)*.045+noise(512,512,40,40)*.02+.76; save('carpet',cp,82) # 0.6 m of twist pile
base=noise(512,512,70,70)*.012+noise(512,512,18,18)*.008; v=np.zeros((512,512))
for s,a in((90,.05),(55,.03)): v+=np.exp(-(np.abs(noise(512,512,s,s)+.18*noise(512,512,14,14))/.05)**1.2)*a
save('stone',.95+base-v*.8+noise(512,512,.8,.8)*.006)
# ---------- garden
def im(n): return Image.open(f'{S}/app/{n}.png').convert('RGBA')
def bleed(i): # keep leaf colour under transparent pixels so edges stay green
    a=np.asarray(i).astype(float); al=a[...,3:]/255; s=a[...,:3]*al
    b=[np.asarray(Image.fromarray(np.clip(c,0,255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(6))).astype(float) for c in(s,)][0]; wa=np.asarray(Image.fromarray((al[...,0]*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(6))).astype(float)[...,None]/255
    fill=np.where(wa>.03,b/np.maximum(wa,.03),np.array([60,85,40])); a[...,:3]=np.where(al>.02,a[...,:3],fill); return Image.fromarray(np.clip(a,0,255).astype(np.uint8))
bleed(im('trees')).save(O+'trees.webp',quality=80,method=6); bleed(im('hedge')).save(O+'hedge.webp',quality=80,method=6); bleed(im('shrub')).save(O+'shrub.webp',quality=82,method=6)
L=np.asarray(im('lawn').convert('RGB')).astype(float); m=L.mean((0,1)); big=np.stack([blur(L[...,c],50)*1.0 for c in range(3)],-1); big/=blur(np.ones(L.shape[:2]),50)[...,None]; L=np.clip(L/np.maximum(big,1)*m,0,255)
n=64; k=np.linspace(0,1,n)[:,None,None]
def seam(a): b=a[:-n].copy(); b[:n]=a[:n]*k+a[-n:]*(1-k); return b
L=seam(L); L=seam(L.transpose(1,0,2)).transpose(1,0,2); Image.fromarray(L.astype(np.uint8)).resize((512,512),Image.LANCZOS).save(O+'lawn.webp',quality=78,method=6); print('lawn',m)
ims=[Image.open(O+n+'.webp').convert('RGB').resize((400,400)) for n in('wood','fabric','carpet','stone','lawn')]; A2=Image.fromarray(A).convert('RGB'); A2.thumbnail((500,800)); sh=Image.new('RGB',(2000,1250),'#8899bb'); [sh.paste(i,(k*400,0)) for k,i in enumerate(ims)]; sh.paste(A2,(0,410))
for k,nm in enumerate(('trees','hedge','shrub')): i=Image.open(O+nm+'.webp').convert('RGBA'); i.thumbnail((1450,260)); sh.paste(i,(520,420+k*270),i)
sh.save(S+'/r/prep.png')
