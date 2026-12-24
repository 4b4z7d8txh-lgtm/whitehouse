"""Rug, print and leaf textures. Rugs: colour ratio (linear, x .5) so any colour can be chosen; prints: one 3 x 2 sheet; leaves: drawn, with veins"""
import os, numpy as np, cv2, sys
from PIL import Image
from scipy import ndimage as nd
B=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/'; D=B+'tex/'; lin=lambda c: np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4); enc=lambda x: np.where(x<=.0031308,x*12.92,1.055*np.clip(x,1e-9,None)**(1/2.4)-.055)
R=lambda f: lin(np.asarray(Image.open(B+f).convert('RGB'),float)/255); S=lambda f,a: Image.fromarray((np.clip(a,0,1)*255+.5).astype(np.uint8)).save(D+f)
rz=lambda c,w,h: cv2.resize(c,(w,h),interpolation=cv2.INTER_AREA)
def rug(name,src,crop,w,h,k=1.,rot=False,ref=60,ch=.45):
    a=R(src); H,W=a.shape[:2]; x0,y0,x1,y1=crop; c=a[int(y0*H):int(y1*H),int(x0*W):int(x1*W)]; c=c.transpose(1,0,2) if rot else c; c=rz(c,w,h); q=np.percentile(c.mean(-1),ref); s=c[np.abs(c.mean(-1)-q)<.05*q+.01].mean(0); r=np.clip(c/s,0,2)**k; l=r.mean(-1,keepdims=True); r=ch*r+(1-ch)*l; S(name+'_c.png',enc(np.clip(r*.5,0,1))); print(name,c.shape,np.round(s,2))
rug('rug0','pipe/rugs/rugR.png',(.004,.004,.996,.996),1024,1024,1.1,ch=.2)
rug('rug1','pipe/rugs/rugC.png',(.012,.012,.988,.988),1280,890,1.)
rug('rug2','pipe/rugs/rugF.png',(.335,.012,.645,.988),440,1430,1.)
# pile relief: short tufts
n=512; r=np.random.default_rng(1); f=np.hypot(np.fft.fftfreq(n)[:,None]*n,np.fft.rfftfreq(n)[None]*n); a=np.where((f>30)&(f<190),1/(f**.25+1e-6),0); z=np.fft.irfft2(a*np.exp(2j*np.pi*r.random(a.shape)),s=(n,n)); z/=z.std(); z=np.maximum(z,-.8); m=.25/n*1000; dx=(np.roll(z,-1,1)-np.roll(z,1,1))/2/m*.42; dy=(np.roll(z,-1,0)-np.roll(z,1,0))/2/m*.42; q=1/np.sqrt(1+dx*dx+dy*dy); S('pile_n.png',np.stack([-dx*q*.5+.5,dy*q*.5+.5,np.clip(.5+.22*z,0,1)],-1))
# prints
import os
sheet=Image.new('RGB',(3*400,2*530)); box={'C':(.12,.12,.88,.88),'D':(.12,.12,.88,.88),'K':(.12,.12,.88,.88),'O':(.08,.08,.92,.92)}
for i,k in enumerate(sys.argv[1] if len(sys.argv)>1 else 'ABEFGO'):
    im=Image.open(B+f'pipe/art/art{k}.png').convert('RGB'); w,h=im.size; b=box.get(k,(.02,.02,.98,.98)); im=im.crop((int(b[0]*w),int(b[1]*h),int(b[2]*w),int(b[3]*h))); w,h=im.size; a=400/530
    if w/h>a: q=int(h*a); im=im.crop(((w-q)//2,0,(w-q)//2+q,h))
    else: q=int(w/a); im=im.crop((0,(h-q)//2,w,(h-q)//2+q))
    sheet.paste(im.resize((400,530),Image.LANCZOS),((i%3)*400,(i//3)*530))
sheet.save(D+'art_c.png')
# leaves
def fb(n,b,seed,sx=1,sy=1,lo=1): r=np.random.default_rng(seed); f=np.hypot(np.fft.fftfreq(n)[:,None]*n*sy,np.fft.rfftfreq(n)[None]*n*sx); a=np.where(f>=lo,np.maximum(f,1e-6)**(-b/2),0); x=np.fft.irfft2(a*np.exp(2j*np.pi*r.random(a.shape)),s=(n,n)); return x/x.std()
n=512; v,u=np.mgrid[0:n,0:n]/n; v=1-v; s=u*2-1; hx=lambda h: lin(np.array([int(h[i:i+2],16)/255 for i in(1,3,5)])); mixc=lambda a,b,t: a*(1-t[...,None])+b*t[...,None]
c=mixc(np.ones((n,n,3))*hx('#3c6330'),hx('#5d8440'),np.clip(.35+.18*fb(n,2.6,1)+.25*np.abs(s),0,1)); H=np.zeros((n,n)); mid=np.exp(-(np.abs(s)/.022)**2); H-=.4*np.exp(-(np.abs(s)/.05)**2); ve=np.zeros((n,n))
for k in range(9):
    t0=.05+k*.105; p=t0+.20*np.abs(s)**.85-.03*s*s; d=np.abs(v-p); ve=np.maximum(ve,np.exp(-(d/.0055)**2)*(1-.45*np.abs(s)))
    H+=np.cos(np.clip((v-p)/.105,-.5,.5)*2*np.pi)*-.16
nt=np.abs(fb(n,2.2,3,lo=9)); net=np.exp(-(nt/.07)**2)*.35; c=mixc(c,hx('#a9c07a'),np.clip(mid+.8*ve+.22*net,0,1)*.85); c*=(1+.05*fb(n,1.6,5))[...,None]; S('fig_c.png',enc(np.clip(c,0,1))); H=nd.gaussian_filter(H-.25*ve-.05*net,1.2); g=np.gradient(H); dx,dy=g[1]*9,g[0]*9; q=1/np.sqrt(1+dx*dx+dy*dy); S('fig_n.png',np.stack([-dx*q*.5+.5,dy*q*.5+.5,np.full((n,n),.5)],-1))
w1=fb(n,2.6,11,sx=.5); band=np.sin((v*30+1.5*fb(n,2.4,12,sx=.45,lo=1)+.9*w1)*1.0)+.45*np.sin(v*77+2.2*fb(n,2.0,13,sx=.4)); m=1/(1+np.exp(-band*3.2)); c=mixc(np.ones((n,n,3))*hx('#34502f'),hx('#8fa37d'),m*.82); lon=fb(n,1.6,14,sx=4,sy=.05); c*=(1+.05*lon)[...,None]; e=1/(1+np.exp(-(np.abs(s)-.80+.02*fb(n,2.4,15,sx=.01,sy=1))*60)); c=mixc(c,hx('#cdc67c'),e*.95); S('snake_c.png',enc(np.clip(c,0,1)))
