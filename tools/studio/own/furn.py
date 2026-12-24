from lib import *
WALNUT=hexc('#6f5644'); LINEN=hexc('#efeae2')
def legs(w,d,h,mw,mat,r=.02):
    for a in(-1,1):
        for b in(-1,1): lathe([(r*.65,0),(r*.7,.01),(r,h-.01),(r,h)],mat,mw@T(a*w,b*d,0,rx=b*.12,ry=-a*.12 and a*.0),seg=24,sub=0)
def sofa(mw,v,c):
    W=[2.1,1.6,1.25][v]; f=fabric(c); n=3 if v==0 else 2
    soft(W-.02,.86,.17,f,mw@T(0,.01,.215),.0,.002,.12,1,14.,seam=False)
    for s in(-1,1): soft(.86,.50,.20,f,mw@T(s*(W/2-.1),-.0,.375,ry=math.pi/2,rz=0)@T(0,0,0,rz=math.pi/2)@T(0,0,0,rz=-math.pi/2)@T(0,0,0,rz=math.pi/2) if False else mw@Matrix(((0,0,1,s*(W/2-.1)),(1,0,0,0),(0,1,0,.385),(0,0,0,1))),.012,.004,.2,2+s,9.)
    soft(W-.36,.56,.18,f,mw@Matrix(((1,0,0,0),(0,0,-1,.36),(0,1,0,.52),(0,0,0,1))),.01,.004,.2,1,9.)
    sw=(W-.4)/n
    for i in range(n):
        x=-W/2+.2+sw*(i+.5); soft(sw-.006,.68,.15,f,mw@T(x,-.085,.375,rz=.004*(i-1)),.03,.006,.24,i,7.)
        soft(sw-.01,.44,.15,f,mw@T(x,.205,.655,rx=math.pi/2-.2,ry=.012*(i-1)),.045,.011,.3,i+1,5.)
    legs(W/2-.12,.34,.14,mw,wood(WALNUT))
def armchair(mw,v,c):
    f=fabric(c); wing=v==1
    soft(.80,.76,.16,f,mw@T(0,0,.25),0,.002,.12,1,14.,seam=False)
    ah=.36
    for s in(-1,1): soft(.74,ah,.14,f,mw@Matrix(((0,0,1,s*.35),(1,0,0,-.02),(0,1,0,.43),(0,0,0,1))),.012,.004,.22,1+s,7.)
    bh=.78 if wing else .52
    soft(.80 if wing else .82,bh,.15,f,mw@T(0,.31,.25+bh/2+.02,rx=math.pi/2-.1),.015,.004,.22,2,8.)
    if wing:
        for s in(-1,1): soft(.27,.44,.075,f,mw@T(s*.375,.16,.84,rz=s*.12)@Matrix(((0,0,1,0),(1,0,0,0),(0,1,0,0),(0,0,0,1))),.006,.002,.25,1,5.)
    soft(.565,.60,.15,f,mw@T(0,-.07,.415),.035,.006,.26,0,6.)
    soft(.55,.38 if not wing else .5,.13,f,mw@T(0,.2,.63 if not wing else .7,rx=math.pi/2-.22),.04,.009,.3,1,5.)
    legs(.32,.3,.18,mw,wood(WALNUT))
def cushion(mw,v,c): soft(.46,.46,.05,fabric(c,1.3),mw@T(0,.02,.32,rx=math.pi/2-.35),.075,.012,.5,int(abs(mw[0][3]*10))%3,2.6)
def bed(mw,v,c):
    w,d=[(.95,2.05),(1.45,2.1),(1.65,2.15)][v]; f=fabric(c,1.2); sh=fabric(LINEN,.7,.2); du=fabric(mixc(c,(.9,.88,.84),.45),.8,.2)
    soft(w,d-.08,.2,f,mw@T(0,-.02,.25),0,.002,.1,1,16.,seam=False)
    soft(w-.05,d-.14,.2,sh,mw@T(0,-.02,.45),.008,.003,.13,2,14.)
    # channelled headboard
    n=max(5,round(w/.18)); cw=(w+.08)/n
    for i in range(n): soft(cw-.002,1.02,.085,f,mw@T(-(w+.08)/2+cw*(i+.5),d/2-.05,.6,rx=math.pi/2),.012,.0015,.2,i,8.,28,seam=False)
    # duvet: draped sheet falling over three sides, generated height field with folds
    L=d*.70; ov=.24; nx,ny=150,130; vs=[];fs=[]; top=.575; hw=(w-.05)/2; foot=-d/2+.05
    for j in range(ny+1):
        for i in range(nx+1):
            s=(i/nx*2-1)*(hw+ov); t=j/ny*(L+ov)   # t from head side to beyond the foot
            y0=foot+L-t; over_x=max(0,abs(s)-hw+.03); over_y=max(0,t-L+.03)
            def fold(o,edge):   # arc round the mattress edge then hang
                r=.05
                a=min(o/r,math.pi/2); out=r*math.sin(a); dn=r*(1-math.cos(a))+max(0,o-r*math.pi/2); return out,dn
            ox,dx=fold(over_x,0); oy,dy=fold(over_y,0)
            x=math.copysign(min(abs(s),hw-.03)+ox,s) ; y=max(y0,foot+.03)-oy
            q=Vector((s*1.5,t*1.5,3.+v)); big=noise.fractal(q,1.,2.,2)
            ridge=1-abs(noise.noise(Vector((s*2.2+t*.9,t*2.6-s*.7,9.+v))))*2; ridge=max(0,ridge)**5
            ridge2=max(0,1-abs(noise.noise(Vector((s*4.5-t*2.,t*3.+s*2.5,4.))))*2)**6
            z=top+.035+.018*big+.022*ridge+.009*ridge2-max(dx,dy)
            hang=max(dx,dy); 
            if hang>.01:
                k=min(1,hang/.15); along=t if dx>=dy else s
                wave=(math.sin(along*13+2*noise.noise(Vector((along*2,1,v))))*.5+noise.noise(Vector((along*6,hang*2,2.))))*.03*k
                if dx>=dy: x+=math.copysign(abs(wave)+.012,s)
                else: y-=abs(wave)+.012
            vs.append((x,y,z))
    for j in range(ny):
        for i in range(nx): a=j*(nx+1)+i; fs.append((a,a+nx+1,a+nx+2,a+1))
    o=mesh('duvet',vs,fs,du,mw,True); m=o.modifiers.new('so','SOLIDIFY'); m.thickness=.035; m.offset=1; m2=o.modifiers.new('s','SUBSURF'); m2.levels=0; m2.render_levels=1
    ps=[0] if v==0 else [-w/4,w/4]; pw=.66 if v else .68
    for k,x in enumerate(ps):
        soft(min(pw,w*.47 if v else pw),.44,.055,sh,mw@T(x,d/2-.18,.79,rx=1.18,rz=.03*(k*2-1)),.075,.014,.5,k,2.6)
        soft(min(pw,w*.47 if v else pw),.42,.055,du,mw@T(x,d/2-.37,.765,rx=.98,rz=-.05*(k*2-1)),.07,.014,.5,k+1,2.6)
    for a in(-1,1):
        for b in(-1,1): box((.05,.05,.15),(a*(w/2-.07),b*(d/2-.12),.075),wood(WALNUT),mw)
def curtains(mw,v,c):
    f=fabric(c,1.2,.2,.35); h=2.33 if v==0 else 1.45; z1=1.10
    tube([(-1.17,-.1,1.15),(1.17,-.1,1.15)],.013,BRASS(),mw,False)
    for s in(-1,1):
        lathe([(.0005,-.03),(.018,-.02),(.025,0),(.018,.02),(.0005,.03)],BRASS(),mw@T(s*1.19,-.1,1.15),seg=32)
        tube([(s*1.0,0,1.15),(s*1.0,-.1,1.15)],.008,BRASS(),mw,False)
        nx,ny=260,60; vs=[];fs=[]; W=.56
        for j in range(ny+1):
            t=j/ny
            for i in range(nx+1):
                u=i/nx; ph=u*math.pi*2*9+1.6*noise.noise(Vector((u*5,s*3.,t*.7)))*t
                amp=.022+.026*min(1,t*2.5)*(1+.5*noise.noise(Vector((u*7,s*5.,t*1.2)))); wd=W*(1+.10*t+.03*math.sin(t*5+s))
                x=s*.83+(u-.5)*wd+.018*t*math.sin(ph*2+1)*.8; y=-.1-.0-amp*math.sin(ph)+.012*noise.noise(Vector((u*4,t*4,s)))*t
                z=z1+.03-t*h+(.004*math.sin(ph) if j==ny else 0); vs.append((x,y,z))
        for j in range(ny):
            for i in range(nx): a=j*(nx+1)+i; fs.append((a,a+1,a+nx+2,a+nx+1))
        o=mesh('curtain',vs,fs,f,mw,True); m=o.modifiers.new('so','SOLIDIFY'); m.thickness=.0025
        for i in range(9):
            x=s*.83+((i+.5)/9-.5)*W; pts=[(x,-.1+.019*math.cos(a),1.146+.019*math.sin(a)) for a in np.linspace(0,2*math.pi,20)]; tube(pts,.0018,BRASS(),mw,False)
LEAF=(14,8)
def leafmesh(name,L,W,mat,curl=.25,seed=0):
    r=random.Random(seed); vs=[];fs=[]; n,mn=LEAF
    for i in range(n+1):
        t=i/n; w=W*(math.sin(math.pi*t**.72)**.85)*(1-.12*math.sin(t*9)); 
        if i==0: w=.004
        for j in range(mn+1):
            s=j/mn*2-1; x=s*w/2; vs.append((x,L*t*math.cos(curl*t),-L*curl*t*t+abs(s)*w*.22+.006*math.sin(t*22+seed)*abs(s)*2-(.006 if j==mn//2 else 0)))
    for i in range(n):
        for j in range(mn): a=i*(mn+1)+j; fs.append((a,a+1,a+mn+2,a+mn+1))
    me=bpy.data.meshes.new(name); me.from_pydata(vs,[],fs); me.shade_smooth(); me.materials.append(mat)
    a=me.attributes.new('rnd','FLOAT','POINT'); a.data.foreach_set('value',np.full(len(vs),r.random(),np.float32)); return me
LV=[]
def plant(mw,v,c):
    """A fiddle-leaf fig (tall) or rubber plant (small) in a fired pot."""
    if not LV: LV.extend(leafmesh(f'leaf{i}',.24,.15,leafmat(hexc('#4d7a35')),.25+.12*(i%4),i) for i in range(12))
    r=random.Random(int(mw[0][3]*31)+v); pot=pottery(hexc('#e6dfd2') if v else hexc('#a9674f'))
    lathe([(.0005,0),(.12,0),(.128,.01),(.165,.3),(.172,.335),(.168,.342),(.158,.335),(.152,.29),(.0005,.285)],pot,mw)
    n=N('soil'); q=n.noise(n.obj(),60.,4.); n.P(Base_Color=n.mix(q,(.02,.013,.009),(.09,.06,.04)),Roughness=1.,Normal=n.bump(q,.02)); lathe([(.0005,.30),(.153,.30)],n.m,mw,sub=0)
    bark=wood(hexc('#6b5442'),.8); H=1.42 if v else .85
    for b in range(4 if v else 5):
        a=b*2.4+r.random(); lean=.10+.11*r.random(); h=H*(1-.18*r.random()*b*.6); p=[]
        for k in range(8):
            t=k/7; p.append(Vector((math.cos(a)*(.03+lean*t**1.5),math.sin(a)*(.03+lean*t**1.5),.28+(h-.28)*t))+Vector((r.uniform(-.008,.008),r.uniform(-.008,.008),0)))
        tube(p,.0075,bark,mw)
        m=17 if v else 13
        for k in range(m):
            t=.22+.78*k/(m-1); f=t*7; i=min(6,int(f)); q=p[i].lerp(p[i+1],f-i); az=k*2.4+a; up=.15+1.0*t**3+r.uniform(-.2,.2); s=(1.12-.45*t**4)*r.uniform(.8,1.1)*(1 if v else .8)
            o=link(bpy.data.objects.new('leaf',r.choice(LV))); o.matrix_world=mw@Matrix.Translation(q)@Euler((up,r.uniform(-.25,.25),az),'XYZ').to_matrix().to_4x4()@Matrix.Scale(s,4)
def rug(mw,v,c):
    w,d=[(1.9,1.9),(2.3,1.6),(.8,2.6)][v]; n=N('rug'); p=n.obj(); a=n.noise(p,260.,3.,.6); vo=n.n('TexVoronoi',{'Vector':p,'Scale':150.}).outputs[0]
    h=n.math('SUBTRACT',a,n.math('MULTIPLY',vo,.7)); sx=n.n('SeparateXYZ',{0:p})
    if v==0: dist=n.math('SUBTRACT',w/2,n.n('VectorMath',{0:p},operation='LENGTH').outputs['Value'])
    else: dist=n.math('MINIMUM',n.math('SUBTRACT',w/2,n.math('ABSOLUTE',sx.outputs[0])),n.math('SUBTRACT',d/2,n.math('ABSOLUTE',sx.outputs[1])))
    band=n.math('MULTIPLY',n.math('GREATER_THAN',dist,.12),n.math('LESS_THAN',dist,.155)); b2=n.math('MULTIPLY',n.math('GREATER_THAN',dist,.19),n.math('LESS_THAN',dist,.2))
    col=n.mix(n.math('MULTIPLY',n.math('MAXIMUM',band,b2),.55),c,scale_c(c,.35)); col=n.mix(n.ramp(h,-.1,.45,.6,0.),col,scale_c(c,.3))
    big=n.noise(p,3.,2.); col=n.mix(n.ramp(big,.35,.65,0.,.18),col,scale_c(c,.7))
    n.P(Base_Color=col,Roughness=1.,Sheen_Weight=.5,Normal=n.bump(h,.008,.9)); n.set(n.p,'Specular IOR Level',.1)
    if v==0: loft([(w/2,w/2,0,0,2.),(w/2,w/2,.013,0,2.),(w/2-.006,w/2-.006,.018,0,2.)],n.m,mw,sub=0)
    else: box((w,d,.017),(0,0,.0095),n.m,mw,.006)
def tap(mw,h,reach,mono=True):
    lathe([(.024,0),(.024,.006),(.0165,.012),(.0165,h*.62)],CHROME(),mw,seg=40,sub=0)
    tube([(0,0,h*.55),(0,0,h*.95),(0,-reach*.35,h*1.12),(0,-reach*.85,h*1.05),(0,-reach,h*.82)],.0105,CHROME(),mw)
    tube([(.012,0,h*.45),(.055,0,h*.52)],.006,CHROME(),mw,False)
def toilet(mw,v,c):
    w=ceramic((.86,.855,.84))
    loft([(.10,.19,0,.03,2.6),(.105,.195,.02,.03,2.6),(.10,.185,.12,.03,2.5),(.125,.21,.26,.0,2.4),(.175,.25,.36,-.05,2.25),(.182,.255,.395,-.055,2.25),(.176,.249,.402,-.055,2.25)],w,mw)
    seat=ceramic((.88,.875,.86),.12)
    loft([(.178,.228,.404,-.075,2.3),(.183,.233,.408,-.075,2.3),(.183,.233,.418,-.075,2.3),(.178,.228,.422,-.075,2.3)],seat,mw)
    loft([(.18,.232,.425,-.074,2.3),(.185,.236,.43,-.074,2.3),(.184,.235,.44,-.074,2.3),(.16,.21,.449,-.074,2.3),(.05,.08,.452,-.074,2.2)],seat,mw)
    box((.34,.18,.06),(0,.21,.375),w,mw,.02)
    box((.37,.165,.37),(0,.25,.578),w,mw,.028); box((.392,.187,.032),(0,.248,.779),w,mw,.012)
    lathe([(.021,0),(.021,.004),(.018,.006)],CHROME(),mw@T(0,.25,.795),seg=40,sub=0)
def basin(mw,v,c):
    w=ceramic((.86,.855,.84))
    if v==0:
        lathe([(.105,0),(.1,.03),(.078,.12),(.074,.45),(.095,.68)],w,mw@T(0,.09,0)); hw,hd=.275,.215; z0=.67
        rr=[(.12,.10,z0,.05,2.3),(.2,.17,.73,.01,2.6),(hw-.006,hd-.004,.82,0,3.),(hw,hd,.85,0,3.2),(hw-.004,hd-.004,.872,0,3.2),(hw-.012,hd-.012,.876,0,3.2),(.225,.145,.868,-.035,2.6),(.21,.13,.845,-.035,2.5),(.15,.09,.765,-.03,2.2),(.03,.03,.748,-.02,2.)]
    else:
        for s in(-1,1): front(mw,s*.197,.46,.385,.56,-.215,paint(c))
        box((.8,.44,.6),(0,.01,.46),paint(c),mw); box((.74,.38,.16),(0,.03,.08),paint(scale_c(c,.5)),mw)
        for s in(-1,1): knob(mw@T(s*.04,-.232,.6))
        rr=[(.4,.235,.77,0,12),(.402,.237,.775,0,12),(.402,.237,.865,0,12),(.398,.233,.87,0,12),(.27,.15,.866,-.03,4.),(.255,.135,.845,-.03,3.6),(.2,.1,.79,-.03,2.8),(.03,.03,.778,-.02,2.)]
    loft(rr,w,mw,96); lathe([(.021,0),(.021,.003),(.016,.004)],CHROME(),mw@T(0,-.02,.75 if v==0 else .78),seg=32,sub=0); tap(mw@T(0,.165,.868),.15,.12)
def bath(mw,v,c):
    w=ceramic((.87,.865,.85)); box((1.66,.71,.53),(0,0,.265),paint((.80,.79,.77)),mw,.006)
    # skirt top is hollowed by drawing the tub as a separate shell above a shortened panel
    o=bpy.context.scene.collection.objects[-1]; bpy.data.objects.remove(o)
    for y in(-.352,.352): box((1.66,.014,.53),(0,y,.265),paint((.80,.79,.77)),mw,.003)
    for x in(-.826,.826): box((.014,.70,.53),(x,0,.265),paint((.80,.79,.77)),mw,.003)
    loft([(.85,.375,.525,0,14),(.852,.377,.53,0,14),(.852,.377,.552,0,14),(.846,.371,.56,0,14),(.775,.30,.558,0,5.),(.76,.285,.54,0,4.6),(.70,.245,.32,0,4.),(.62,.2,.17,0,3.4),(.4,.13,.14,0,3.),(.03,.03,.138,0,2.)],w,mw,120,False)
    tap(mw@T(-.815,0,.556,rz=math.pi/2),.16,.15); lathe([(.03,0),(.03,.004),(.02,.006)],CHROME(),mw@T(-.42,0,.146),seg=32,sub=0)
def knob(mw,m=None): # points along -y
    lathe([(.006,0),(.006,.012),(.0135,.016),(.0145,.023),(.012,.028),(.0005,.029)],m or BRASS(),mw@T(0,0,0,rx=math.pi/2),seg=32)
def front(mw,x,z,w,h,y,mat,rail=.062):
    """Shaker door or drawer front facing -y at depth y."""
    box((w,.014,h),(x,y,z),mat,mw,.001)
    for s in(-1,1): box((rail,.008,h),(x+s*(w-rail)/2,y-.010,z),mat,mw,.0015); box((w-2*rail,.008,rail),(x,y-.010,z+s*(h-rail)/2),mat,mw,.0015)
def fire(mw):
    n=N('ember'); q=n.noise(n.obj(),18.,5.,.65); f=n.ramp(q,.48,.68); n.P(Base_Color=(.012,.01,.009),Roughness=1.,Emission_Color=n.mix(f,(1,.08,.005),(1,.42,.08)),Emission_Strength=n.math('MULTIPLY',f,4.),Normal=n.bump(q,.02)); r=random.Random(4)
    for i in range(7): tube([(r.uniform(-.3,-.12),-.06+r.uniform(-.05,.05),.08+i*.028),(r.uniform(.12,.3),-.06+r.uniform(-.05,.05),.08+i*.03)],r.uniform(.025,.04),n.m,mw,False)
def chair(mw,v,c):
    f=fabric(c); m=wood(WALNUT)
    for a in(-1,1):
        tube([(a*.185,-.19,.43),(a*.195,-.205,0)],.0165,m,mw,False); tube([(a*.185,.19,.0),(a*.185,.185,.44),(a*.18,.235,.86)],.0155,m,mw)
        box((.018,.35,.045),(a*.185,0,.41),m,mw)
    for y in(-.185,.185): box((.35,.018,.045),(0,y,.41),m,mw)
    soft(.46,.46,.06,f,mw@T(0,-.01,.462),.018,.004,.25,int(abs(mw[0][3]*9))%3,6.,32); soft(.43,.40,.05,f,mw@T(0,.2,.70,rx=math.pi/2-.12),.012,.004,.25,1,6.,32)
def barstool(mw,v,c):
    f=fabric(c); k=black(); soft(.41,.39,.06,f,mw@T(0,0,.735),.018,.004,.25,1,5.,32)
    P=[(a*.13,b*.13,.70,a*.19,b*.19,0) for a,b in((-1,-1),(1,-1),(1,1),(-1,1))]
    for p in P: tube([p[:3],p[3:]],.0105,k,mw,False)
    q=[(p[0]+(p[3]-p[0])*.64,p[1]+(p[4]-p[1])*.64,.25) for p in P]
    for i in range(4): tube([q[i],q[(i+1)%4]],.008,k,mw,False)
def vase(mw,v,c):
    P=[(.05,0),(.062,.004),(.08,.07),(.088,.15),(.078,.24),(.05,.32),(.036,.37),(.037,.42),(.046,.46),(.041,.46),(.031,.42),(.03,.36),(.0005,.3)] if v%2==0 else [(.07,0),(.085,.004),(.125,.06),(.14,.11),(.125,.17),(.08,.22),(.052,.25),(.052,.28),(.062,.3),(.056,.3),(.045,.275),(.045,.25),(.0005,.2)]
    lathe([(.0005,0)]+P,ceramic(hexc(['#efe9df','#8d977a','#b9826a','#363533'][v%4]),.16) if v%2==0 else pottery(hexc(['#efe9df','#8d977a','#b9826a','#363533'][v%4])),mw)
def corner_sofa(mw,v,c):
    # three-local plan: long run across the back, chaise on +x (mirrored for v=1)
    f=fabric(c); g=1 if v==0 else -1; W_,D_=2.6,1.75; yb=D_/2
    X=lambda x:g*x
    soft(W_-.02,.86,.17,f,mw@T(0,yb-.45,.215),0,.002,.12,1,14.,seam=False); soft(.88,D_-.02,.168,f,mw@T(X(W_/2-.45),0,.215),0,.002,.12,1,14.,seam=False)
    soft(.86,.50,.20,f,mw@Matrix(((0,0,1,X(-W_/2+.1)),(1,0,0,yb-.45),(0,1,0,.385),(0,0,0,1))),.012,.004,.2,1,9.)
    soft(W_-.2,.56,.18,f,mw@Matrix(((1,0,0,X(.09)),(0,0,-1,yb-.1),(0,1,0,.52),(0,0,0,1))),.01,.004,.2,1,9.)
    for i in(0,1): soft(.75,.68,.15,f,mw@T(X(-W_/2+.575+i*.757),yb-.545,.375),.03,.006,.24,i,7.)
    soft(.83,D_-.24,.15,f,mw@T(X(W_/2-.45),-.1,.375),.025,.006,.2,2,9.)
    for i in range(3): soft(.77,.44,.15,f,mw@T(X(-W_/2+.585+i*.79),yb-.265,.655,rx=math.pi/2-.2),.045,.011,.3,i,5.)
    m=wood(WALNUT)
    for x,y in((-W_/2+.12,yb-.1),(W_/2-.12,yb-.1),(-W_/2+.12,yb-.8),(W_/2-.12,-yb+.1),(W_/2-.78,-yb+.1)): lathe([(.013,0),(.014,.01),(.02,.13),(.02,.14)],m,mw@T(X(x),y,0),seg=20,sub=0)
def footstool(mw,v,c):
    f=fabric(c)
    if v==0: loft([(.235,.235,.02,0,2.),(.262,.262,.05,0,2.),(.272,.272,.2,0,2.),(.262,.262,.35,0,2.),(.235,.235,.392,0,2.),(.12,.12,.412,0,2.),(.01,.01,.415,0,2.)],f,mw); [tube([(r*math.cos(a),r*math.sin(a),z) for a in np.linspace(0,2*math.pi,49)],.0045,f,mw,False) for r,z in((.262,.05),(.256,.362))]
    else: soft(.55,.55,.26,f,mw@T(0,0,.265),.02,.004,.16,1,8.); legs(.2,.2,.15,mw,wood(WALNUT))
def office(mw,v,c):
    f=fabric(c); k=black(); ch=CHROME()
    soft(.5,.48,.07,f,mw@T(0,0,.48),.018,.003,.25,1,5.); soft(.46,.52,.055,f,mw@T(0,.235,.83,rx=math.pi/2-.12),.014,.003,.25,2,5.)
    tube([(0,.08,.43),(0,.27,.44),(0,.285,.6),(0,.275,.78)],.016,k,mw); box((.24,.2,.035),(0,0,.425),k,mw,.008)
    lathe([(.026,.09),(.026,.27),(.018,.275),(.018,.42)],ch,mw,seg=28,sub=0)
    for s in(-1,1): tube([(s*.2,.05,.44),(s*.29,.05,.46),(s*.3,.04,.68)],.012,k,mw); box((.055,.25,.025),(s*.3,-.01,.69),k,mw,.01)
    for i in range(5):
        a=i/5*2*math.pi; q=mw@T(0,0,0,rz=a); tube([(0,0,.115),(0,-.15,.1),(0,-.28,.075)],.017,ch,q)
        for s in(-1,1): lathe([(.0005,-.009),(.026,-.009),(.028,0),(.026,.009),(.0005,.009)],k,q@T(s*.014,-.285,.028,ry=math.pi/2),seg=20,sub=0)
OVER=dict(vase=vase,sofa=sofa,armchair=armchair,cushion=cushion,bed=bed,curtains=curtains,plant=plant,rug=rug,toilet=toilet,basin=basin,bath=bath)
