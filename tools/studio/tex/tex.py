"""tex.py <kind...>  tileable surface maps. <kind>_c.png: colour ratio in linear light x .5 (multiply by 2 x the chosen colour); <kind>_n.png: RG normal, B cavity (.5 neutral)"""
import sys, os, numpy as np
from PIL import Image
from scipy import ndimage as nd
D=os.path.dirname(os.path.abspath(__file__)); W=D+'/../pipe/'; 
lin=lambda c: np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4); enc=lambda x: np.where(x<=.0031308,x*12.92,1.055*np.clip(x,1e-9,None)**(1/2.4)-.055)
load=lambda f: lin(np.asarray(Image.open(W+f).convert('RGB'),np.float64)/255)
def fbm(h,w,beta,sx=1.,sy=1.,lo=1.,hi=1e9,seed=0):
    """Tileable noise with a power-law spectrum; sx, sy stretch the features."""
    r=np.random.default_rng(seed); fy=np.fft.fftfreq(h)[:,None]*h*sy; fx=np.fft.rfftfreq(w)[None]*w*sx; f=np.hypot(fx,fy); a=np.where((f>=lo)&(f<=hi),np.maximum(f,1e-6)**(-beta/2),0); a[0,0]=0
    x=np.fft.irfft2(a*np.exp(2j*np.pi*r.random(a.shape)),s=(h,w)); return x/x.std()
def warp(a,dx,dy): h,w=a.shape[:2]; y,x=np.mgrid[0:h,0:w].astype(float); return nd.map_coordinates(a,[y+dy,x+dx],order=1,mode='grid-wrap')
blur=lambda a,s: nd.gaussian_filter(a,s,mode='wrap')
sm=lambda a,b,x: (lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def colour(k,r,q=1): Image.fromarray((np.clip(enc(np.clip(r*.5,0,1)),0,1)*255+.5).astype(np.uint8)).save(f'{D}/{k}_c.png')
def relief(k,H,mpp,gain=1.,cav=None,mm=1.):
    """H height in mm, mpp metres per pixel. Shallow reliefs are stored steeper than they are, so 8 bits are enough; the app divides by the amount in reliefs.json."""
    dx=(np.roll(H,-1,1)-np.roll(H,1,1))/2/(mpp*1000)*gain; dy=(np.roll(H,-1,0)-np.roll(H,1,0))/2/(mpp*1000)*gain; z=1/np.sqrt(1+dx*dx+dy*dy); nx,ny=-dx*z,dy*z; up=max(1.,float(int(min(40,.62/np.percentile(np.hypot(nx,ny),99.8))))); s=np.minimum(1,.95/np.maximum(np.hypot(nx,ny)*up,1e-6)); f=f'{D}/reliefs/{k}.txt'; os.makedirs(os.path.dirname(f),exist_ok=True); open(f,'w').write(str(int(up)))
    n=np.stack([nx*up*s*.5+.5,ny*up*s*.5+.5,np.full_like(z,.5) if cav is None else np.clip(cav,0,1)],-1); Image.fromarray((n*255+.5).astype(np.uint8)).save(f'{D}/{k}_n.png')
def tint(lum,sat=(1,1,1)): return lum[...,None]**np.array(sat)
# ------------------------------------------------------------------ real oak
def staves():
    A=load('wood/oakA.png'); E=load('wood/oakE.png'); out=[]
    for y0,y1 in((28,232),(246,425),(434,614),(624,802),(812,992),(1004,1186)):
        out.append((A[y0:y1,190:2410],1.0))
    for y0,y1 in((150,325),(350,560),(575,790),(860,985)): out.append((E[y0:y1,20:1650 if y0!=350 else 760],.55))
    r=[]
    for s,k in out:
        s=s/blur(np.maximum(s,1e-4).mean(-1),90)[...,None]*1.; s=s/s.mean((0,1)); s=1+(s-1)*k; l=s.mean(-1,keepdims=True); s=.28*s+.72*l**np.array([.93,1.0,1.10]); r.append(s/s.mean((0,1)))
    return r
def plank(ST,R,w,L,ppm,scale):
    """One board w x L metres, long axis = rows, cut at a random place from a scanned stave."""
    for _ in range(40):
        s=ST[R.integers(len(ST))] ; kx=1444*scale; need=int(L*kx); wid=int(w*kx)
        if s.shape[1]>need+4 and s.shape[0]>=wid*.92: break
    else: s=max(ST,key=lambda a:a.shape[1]); need=min(need,s.shape[1]-2)
    wid=min(wid,s.shape[0]); x=R.integers(0,s.shape[1]-need); y=R.integers(0,s.shape[0]-wid+1); c=s[y:y+wid,x:x+need]
    if R.random()<.5: c=c[::-1]
    if R.random()<.5: c=c[:,::-1]
    return c.transpose(1,0,2)
def rez(c,h,w):
    import cv2; return cv2.resize(c,(w,h),interpolation=cv2.INTER_AREA if h<c.shape[0] else cv2.INTER_CUBIC)
def boards(k,mw,mh,cells,ppm,ppn,scale,seed,cc=1.25,tone=.075):
    """cells: list of (x,y,w,L,vertical) in metres."""
    ST=staves(); R=np.random.default_rng(seed); S=int(round(ppn/ppm))*ppm if 0 else ppn; H,Wd=round(mh*S),round(mw*S); C=np.full((H,Wd,3),.30); Z=np.full((H,Wd),-1.1); 
    for x,y,w,L,vert in cells:
        b=plank(ST,R,w,L,S,scale); pw,pl=round(w*S),round(L*S); b=rez(b,pl,pw); b=np.clip(b,.05,3)**cc; t=1+R.normal(0,tone); hue=R.normal(0,.010); b=b*t*np.array([1+hue,1,1-hue*1.3])
        l=np.log(np.clip(b.mean(-1),.05,3)); g=(l-nd.gaussian_filter(l,6)); yy,xx=np.mgrid[0:pl,0:pw]; e=np.minimum(np.minimum(xx,pw-1-xx),np.minimum(yy,pl-1-yy))/S*1000
        z=np.clip(g,-.35,.2)*.32-np.clip(1.6-e,0,1.6)**2*.42+R.normal(0,.0)+(xx/pw-.5)*R.normal(0,.16)+(yy/pl-.5)*R.normal(0,.2)
        z+=-.10*((xx/pw-.5)*2)**2+0.05*nd.gaussian_filter(R.normal(size=z.shape),(40,9))*20
        b=b*(1-.55*np.exp(-(e/1.0)**2))[...,None]
        if not vert: b=b.transpose(1,0,2); z=z.T
        x0,y0=round(x*S),round(y*S); hh,ww=z.shape; iy=(np.arange(y0,y0+hh))%H; ix=(np.arange(x0,x0+ww))%Wd; C[np.ix_(iy,ix)]=b; Z[np.ix_(iy,ix)]=z
    C=C/np.median(C.reshape(-1,3),0); Hc,Wc=round(mh*ppm),round(mw*ppm); colour(k,np.stack([rez(C[...,i],Hc,Wc) for i in range(3)],-1)); l=C.mean(-1); cav=.5+np.clip((l-blur(l,5))*.55,-.45,.35); relief(k,Z,1/S,1.,cav)
def oak():
    R=np.random.default_rng(4); c=[]
    for i in range(12):
        a=[0,.27+R.random()*.12,.62+R.random()*.12,1]; off=((i*.37)%1)*4.8+R.random()*.3
        for b in range(3): c.append((i*.19,off+a[b]*4.8,.19,(a[b+1]-a[b])*4.8,True))
    boards('oak',2.28,4.8,c,256,448,.70,7)
def herringbone():
    c=[]; n=4; per=.56; w=.07
    for k in range(8):
        for i in range(4):
            for j in range(4): c+=[(i*per+k*w,j*per+k*w,w,n*w,False),(i*per+k*w+n*w,j*per+k*w-(n-1)*w,w,n*w,True)]
    boards('herringbone',2.24,2.24,c,256,458,.95,9,1.3,.1)
def woodgen():
    """Continuous grain for timber details: 0.5 x 1 m of glued staves, grain along v."""
    ST=staves(); cols=[]
    for i,(q,x) in enumerate(((5,200),(2,420),(0,260),(4,500))):
        c=ST[q].transpose(1,0,2)[x:x+1560]; k=120; c=c.copy(); t=np.linspace(0,1,k)[:,None,None]; c[:k]=c[:k]*t+c[-k:]*(1-t); c=c[:-k]; c=rez(c,1024,128); cols.append(c/c.mean((0,1))*(1+(.03 if i%2 else -.03)))
    t=np.clip(np.concatenate(cols,1),.1,3)**1.2; t/=t.mean((0,1)); colour('wood',t); l=np.log(t.mean(-1)); g=l-blur(l,5); relief('wood',np.clip(g,-.4,.25)*.3,1/1024,1.,.5+np.clip(g*.5,-.4,.3))
# ------------------------------------------------------------------ stone
def marble(n,seed,m=2.4,dens=1.):
    """Veins run along the zero lines of smooth warped noise, so they branch and taper like the real thing. m = metres covered."""
    wx,wy=[fbm(n,n,3.4,lo=1,seed=seed+i)*n*.05+fbm(n,n,2.4,lo=8,seed=seed+4+i)*n*.0035/m*2.4 for i in(1,2)]; base=warp(fbm(n,n,2.6,lo=1,seed=seed+3),wx,wy); out=np.zeros((n,n))
    for i,(lo,hi,w,amp,cut) in enumerate(((1,3,5.0,.8,.1),(1,4,1.6,1.,-.2),(2,7,1.1,.75,.25),(4,13,.7,.55,.5),(8,26,.5,.4,.8))):
        f=warp(fbm(n,n,3.2,sx=1.7,sy=.75,lo=lo*dens,hi=hi*dens*3,seed=seed+10+i),wx+.45*wy,wy-.3*wx); gy,gx=np.gradient(f); d=np.abs(f)/(np.hypot(gx,gy)+2e-3)*m*1000/n
        k=fbm(n,n,3.0,lo=1,seed=seed+20+i); q=sm(cut-.5,cut+1.1,k); w_=w*(.45+1.1*sm(-1,1.6,fbm(n,n,3,lo=2,seed=seed+30+i))); out=np.maximum(out,amp*q*(np.exp(-d/w_)*.85+np.exp(-d/(w_*9))*.30))
    return out,base
def quartz():
    n=1024; v,b=marble(n,43,2.4,1.); l=(1-.50*np.clip(v,0,1.1))*(1-.016*b); colour('quartz',np.stack([l,l*(1-.010*v),l*(1-.045*v)],-1)/np.median(l))
def checker():
    n=512*2; v,b=marble(n,62,1.6,1.6); d,b2=marble(n,91,1.6,1.6); s=n//4; C=np.zeros((n,n,3)); R=np.random.default_rng(2); Z=np.zeros((n,n)); yy,xx=np.mgrid[0:s,0:s]; e=np.minimum(np.minimum(xx,s-1-xx),np.minimum(yy,s-1-yy))/n*1600; cav=np.zeros((n,n))
    for i in range(4):
        for k in range(4):
            y,x=R.integers(0,n,2); f=lambda a: np.roll(np.roll(a,-y,0),-x,1)[:s,:s]
            if R.random()<.5: g=f; f=lambda a: np.rot90(g(a))
            if (i+k)%2==0: L=(1-.46*np.clip(f(v),0,1.1))*(1-.035*f(b)); q=np.stack([L,L*1.0,L*1.005],-1)
            else: t=np.clip(f(d),0,1.4); L=.62+.05*f(b2)+t**1.3*3.6; q=np.stack([L,L*.985,L*.96],-1)
            q=q*(1+R.normal(0,.03))*(1-.42*np.exp(-(e/1.5)**2))[...,None]; C[i*s:(i+1)*s,k*s:(k+1)*s]=q; Z[i*s:(i+1)*s,k*s:(k+1)*s]=-np.clip(1.6-e,0,2)**2*.3+(xx/s-.5)*R.normal(0,.35)+(yy/s-.5)*R.normal(0,.35); cav[i*s:(i+1)*s,k*s:(k+1)*s]=.5-.5*np.exp(-(e/1.4)**2)
    colour('checker',np.stack([rez(C[...,i],512,512) for i in range(3)],-1)); Z=rez(Z,512,512); relief('checker',Z,1.6/512,1.,rez(cav,512,512))
def travertine():
    P=614; n=1228; base=fbm(n,n,2.6,sx=1.6,sy=.13,lo=1,seed=5); wv=fbm(n,n,3.4,sx=1,lo=1,seed=6)*26; st=warp(base,0*wv,wv); fine=warp(fbm(n,n,1.7,sx=1.5,sy=.09,lo=6,seed=7),0*wv,wv); cl=fbm(n,n,2.6,lo=2,seed=8)
    holes=warp(fbm(n,n,1.6,sx=1.4,sy=.32,lo=14,hi=220,seed=9),0*wv,wv); m=sm(.2,1.4,cl+.3*st); pit=sm(2.05,2.75,holes+.55*m); L=1+.060*st+.040*fine+.02*cl; q=np.stack([L*(1+.012*st),L,L*(1-.03*st)],-1)*(1-.42*pit)[...,None]
    R=np.random.default_rng(3); C=np.zeros((n,n,3)); Z=np.zeros((n,n)); cav=np.full((n,n),.5); tw,th=n//4,n//8; yy,xx=np.mgrid[0:th,0:tw]; e=np.minimum(np.minimum(xx,tw-1-xx),np.minimum(yy,th-1-yy))/n*2400
    for r in range(8):
        for c in range(4):
            y,x=R.integers(0,n,2); f=lambda a: np.roll(np.roll(a,-y,0),-x,1)[:th,:tw]; fl=R.random()<.5; g=(lambda a:f(a)[::-1,::-1]) if fl else f; t=1+R.normal(0,.035); G=np.exp(-(e/1.55)**4); q_=g(q)*t; q_=q_*(1-G)[...,None]+np.array([1.02,1.0,.96])*.86*G[...,None]; p_=g(pit)
            iy=np.arange(r*th,(r+1)*th); ix=(np.arange(c*tw,(c+1)*tw)+(tw//2 if r%2 else 0))%n; C[np.ix_(iy,ix)]=q_; Z[np.ix_(iy,ix)]=-np.clip(2.6-e,0,2.6)**2*.13-p_*.5+g(fine)*.018+(xx/tw-.5)*R.normal(0,.3)+(yy/th-.5)*R.normal(0,.25); cav[np.ix_(iy,ix)]=.5-.45*np.maximum(G,p_*.8)
    colour('travertine',np.stack([rez(C[...,i],P,P) for i in range(3)],-1)/1.0); relief('travertine',rez(Z,1024,1024),2.4/1024,1.,rez(cav,1024,1024))
def concrete():
    n=819; a=fbm(n,n,2.7,lo=1,seed=1); b=fbm(n,n,1.5,lo=20,seed=2); t=fbm(n,n,2.2,sx=.5,lo=2,seed=3); L=1+.030*a+.022*b+.018*t; R=np.random.default_rng(5); p=np.zeros((n,n)); 
    for _ in range(420): y,x=R.integers(0,n,2); p[y,x]=R.random()
    p=np.clip(blur(p,.8)*5,0,1); L=L*(1-.35*p); colour('concrete',np.stack([L*(1+.006*a),L,L*(1-.008*a)],-1))
    m=512; z=fbm(m,m,2.0,lo=3,seed=11)*.05+fbm(m,m,1.2,lo=40,seed=12)*.008; h=np.zeros((m,m)); 
    for _ in range(170): y,x=R.integers(0,m,2); h[y,x]=R.random()
    h=np.clip(blur(h,1.1)*7,0,1); relief('concrete',z-h*.7,1.2/m,1.,.5+.10*fbm(m,m,2.4,lo=2,seed=13)-.3*h)
def terrazzo():
    import cv2; n=1024; m=1.6; R=np.random.default_rng(8); big=np.zeros((n,n,4),np.float64); pal=[(.485,.23,.145),(.27,.31,.20),(.16,.21,.24),(.045,.042,.038),(.68,.58,.43),(.82,.79,.73),(.36,.33,.30),(.6,.48,.36)]; occ=np.zeros((n,n),np.uint8)
    for s0,cnt in((15,90),(9,360),(5.5,1000),(3,2800),(1.7,4200)):
        for _ in range(cnt):
            x,y=R.random(2)*n; r=s0*R.uniform(.7,1.3)/1000/m*n; k=R.integers(5,9); an=np.sort(R.random(k))*2*np.pi; rr=r*R.uniform(.65,1.15,k); el=R.uniform(.6,1); ro=R.random()*np.pi; px=np.cos(an)*rr; py=np.sin(an)*rr*el; pts=np.stack([x+px*np.cos(ro)-py*np.sin(ro),y+px*np.sin(ro)+py*np.cos(ro)],-1); c=np.array(pal[R.integers(len(pal))])*R.uniform(.8,1.2)
            hit=False; plan=[]
            for ox in(-n,0,n):
                for oy in(-n,0,n):
                    q=pts+[ox,oy]
                    if q[:,0].max()<0 or q[:,1].max()<0 or q[:,0].min()>n or q[:,1].min()>n: continue
                    mk=np.zeros((n,n),np.uint8) if 0 else None; x0,y0=np.floor(q.min(0)).astype(int)-1; x1,y1=np.ceil(q.max(0)).astype(int)+2; x0_,y0_=max(0,x0),max(0,y0); x1_,y1_=min(n,x1),min(n,y1)
                    if x1_<=x0_ or y1_<=y0_: continue
                    t=np.zeros((y1_-y0_,x1_-x0_),np.uint8); cv2.fillPoly(t,[np.round((q-[x0_,y0_])*16).astype(np.int32)],255,cv2.LINE_AA,4); hit|=bool((occ[y0_:y1_,x0_:x1_]&(t>40)).any()); plan.append((x0_,y0_,x1_,y1_,t))
            if hit: continue
            for x0_,y0_,x1_,y1_,t in plan:
                a=(t/255.)[...,None]; v=big[y0_:y1_,x0_:x1_]; v[...,:3]=v[...,:3]*(1-a)+c*a; v[...,3:]=np.maximum(v[...,3:],a); occ[y0_:y1_,x0_:x1_]|=(t>40).astype(np.uint8)
    g=fbm(n,n,2.0,lo=8,seed=2)*.06; A=big[...,3]; rgb=np.where(A[...,None]>0,big[...,:3]/np.maximum(A[...,None],.05),.5)*(1+g)[...,None]; im=np.concatenate([np.clip(enc(np.clip(rgb,0,1)),0,1),A[...,None]],-1); Image.fromarray((im*255+.5).astype(np.uint8)).resize((768,768),Image.LANCZOS).save(D+'/terrazzo_c.png')
def zellige():
    n=1200; k=12; s=n//k; R=np.random.default_rng(6); C=np.zeros((n,n,3)); Z=np.zeros((n,n)); cav=np.full((n,n),.5); yy,xx=np.mgrid[0:s,0:s]; A=fbm(n,n,2.8,lo=5,seed=1); B=fbm(n,n,2.4,lo=14,seed=2); F=fbm(n,n,1.6,lo=60,seed=3); E=fbm(n,n,2.0,lo=20,seed=4)
    for i in range(k):
        for j in range(k):
            sl=(slice(i*s,(i+1)*s),slice(j*s,(j+1)*s)); e=np.minimum(np.minimum(xx,s-1-xx),np.minimum(yy,s-1-yy))/n*1200+E[sl]*.45; t=R.normal(0,.13); L=(1+t)*(1+.05*A[sl]+.018*B[sl]+.008*F[sl]); pool=np.exp(-np.clip(e,0,99)/7); L*=1-.20*pool; edge=sm(3.2,1.8,e); grout=sm(2.3,1.3,e); c=np.stack([L*(1-.02*t*8*.2),L,L*(1+.02)],-1); chip=np.clip(edge-grout,0,1)
            c=c*(1-chip[...,None]*.0)+chip[...,None]*np.array([.35,.3,.25])*0; C[sl]=c*(1-grout[...,None])+np.array([1.42,1.36,1.28])*grout[...,None]
            Z[sl]=(xx/s-.5)*R.normal(0,1.15)+(yy/s-.5)*R.normal(0,1.15)+A[sl]*.16+B[sl]*.07-np.clip(4.5-e,0,4.5)**2*.085; cav[sl]=.5-.48*grout-.1*chip+.03*B[sl]
    colour('zellige',np.stack([rez(C[...,i],512,512) for i in range(3)],-1)); relief('zellige',rez(Z,768,768),1.2/768,1.,rez(cav,768,768))
# ------------------------------------------------------------------ wall finishes
def plaster():
    n=512; m=2.8; a=fbm(n,n,3.0,lo=1,seed=1); wx,wy=[fbm(n,n,3.0,lo=1,seed=i)*30 for i in(2,3)]; s=warp(fbm(n,n,2.2,sx=.35,sy=1.3,lo=2,seed=4),wx,wy); s2=warp(fbm(n,n,2.2,sx=1.3,sy=.35,lo=2,seed=5),wx,wy); mk=sm(-.4,.4,fbm(n,n,3,lo=1,seed=6)); t=s*mk+s2*(1-mk); L=1+.006*a+.022*(t-.55*blur(t,13)); colour('plaster',np.stack([L*(1+.002*a),L,L*(1-.003*a)],-1))  # broad patches kept faint: painted walls look even
    m=512; wx,wy=[fbm(m,m,3.0,lo=1,seed=i)*34 for i in(12,13)]; z=0
    for i in range(3): q=warp(fbm(m,m,2.4,sx=.22,sy=1.4,lo=1,seed=14+i),wx*(1-i*.8),wy); z=z+np.maximum(q,0)**1.0*sm(.0,.9,fbm(m,m,3,lo=1,seed=20+i))
    z=blur(z,.8)*.20+fbm(m,m,1.4,lo=50,seed=30)*.006; g=blur(np.abs(np.gradient(z)[0]),1.5); relief('plaster',z,1.4/m,1.,.5+np.clip(z-blur(z,12),-.5,.5)*.6)
def limewash():
    n=512; R=np.random.default_rng(3); a=fbm(n,n,2.5,lo=1,seed=1); import cv2; st=np.zeros((n,n))
    for _ in range(2600):
        x,y=R.random(2)*n; L=R.uniform(18,62); an=R.choice([-1,1])*R.uniform(.5,1.1); w=int(R.uniform(3,11)); v=R.normal(); t=np.zeros((160,160),np.float32); d=np.array([np.cos(an),np.sin(an)])*L; cv2.line(t,tuple(np.int32((80-d)*1)),tuple(np.int32(80+d)),1.,w,cv2.LINE_AA); t=cv2.GaussianBlur(t,(0,0),1.1); iy=(np.arange(160)+int(y))%n; ix=(np.arange(160)+int(x))%n; st[np.ix_(iy,ix)]=st[np.ix_(iy,ix)]*(1-t*.55)+v*t*.55
    fib=warp(fbm(n,n,1.4,sx=.6,sy=.6,lo=20,seed=4),0*a,0*a); L=1+.040*a+.044*st/st.std()+.014*fib; colour('limewash',np.stack([L*(1+.006*a),L,L*(1-.01*a)],-1))
    s=st/st.std(); z=blur(s,.7)*.05+fbm(n,n,1.3,lo=40,seed=5)*.014; relief('limewash',z,1.6/n,1.,.5+.05*s)
def paint():
    n=512; z=fbm(n,n,.6,lo=30,hi=130,seed=1)*.02+fbm(n,n,2.6,lo=1,hi=30,seed=2)*.05; relief('paint',z,.6/n,1.,.5+fbm(n,n,2.4,lo=1,seed=3)*.02)
def linen():
    n=512; m=.96; R=np.random.default_rng(2); r=np.repeat(R.normal(size=(n//2,1)),2,0); c=np.repeat(R.normal(size=(1,n//2)),2,1); a=r*(.35+.9*fbm(n,n,2.0,sx=4,sy=.10,lo=3,seed=3)); b=c*(.35+.9*fbm(n,n,2.0,sx=.10,sy=4,lo=3,seed=4)); sl=np.clip(fbm(n,n,1.2,sx=2.2,sy=.12,lo=8,seed=5)-1.7,0,2); sv=np.clip(fbm(n,n,1.2,sx=.12,sy=2.2,lo=8,seed=6)-1.9,0,2); L=1+.022*a+.018*b+.05*sl+.04*sv+.012*fbm(n,n,2.4,lo=1,seed=7); colour('linen',np.stack([L,L,L*.995],-1))
    t=128; y,x=np.mgrid[0:n,0:n]/n*t*np.pi; jit=fbm(n,n,2,lo=2,seed=8)*.5; u=np.abs(np.sin(x+jit)); v=np.abs(np.sin(y+jit)); par=(np.floor(x/np.pi)+np.floor(y/np.pi))%2; th=1+.35*np.repeat(np.repeat(R.normal(size=(t,t)),n//t,0),n//t,1); H=np.where(par>0,u**.7*(.65+.35*v),v**.7*(.65+.35*u))*blur(th,1); relief('linen',H*.17,.16/n,1.,.18+.6*H/H.max())
def sisal():
    a=load('rugs/rugA.png'); h,w=a.shape[:2]; print('rugA',a.shape); c=a[h//2-260:h//2+260,w//2-260:w//2+260]; l=c/blur(c.mean(-1),30)[...,None]; n=512; c=rez(l,n,n); k=48; t=np.linspace(0,1,k)
    for ax in(0,1): c=np.moveaxis(c,ax,0); f=c[-k:].copy(); c[:k]=c[:k]*t[:,None,None]+(f*(1-t)[:,None,None]); c=np.moveaxis(c,0,ax)
    p=48; y,x=np.mgrid[0:n,0:n]/n*p; R=np.random.default_rng(4); rib=np.abs(np.sin(np.pi*(y+0*x)))**.6; tw=.5+.5*np.sin(2*np.pi*(x*1.0+np.floor(y)*.5)+fbm(n,n,2,lo=2,seed=1)*.5); th=np.repeat(np.repeat(R.normal(size=(p,p*2)),1,0),1,1); th=rez(th.astype(np.float64),n,n) if 0 else nd.zoom(th,(n/p,n/p/2),order=1,mode='grid-wrap'); H=rib*(.62+.38*tw)*(1+.10*th); L=.70+.42*H/H.mean()*.75; L=L*(1+.05*fbm(n,n,1.8,sx=1.2,sy=.4,lo=2,seed=5)+.10*th); colour('sisal',np.stack([L*1.0,L*.995,L*.975],-1)/L.mean()); relief('sisal',H*1.1,.48/n,1.,.12+.62*H/H.max())
def metal():
    n=256; z=fbm(n,n,.8,sx=1.,sy=.015,lo=3,seed=1); colour('metal',tint(1+.05*z)); relief('metal',z*.006,.3/n,1.,.5+.08*z)
if __name__=='__main__':
    import time
    for k in sys.argv[1:]: t=time.time(); globals()[k](); print('OK',k,f'{time.time()-t:.1f}s',flush=True)
