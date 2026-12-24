"""Pieces with no product model: kitchen, bathroom, hearth, screens, lamps, books and plants. x right, -y front, z up, metres."""
import lib, furn; from lib import *; import bmesh
I=Matrix()
def m_(n): return bpy.data.materials.get(n) or bpy.data.materials.new(n)
P=lambda t='tint': m_('paint|'+t)
STONE=lambda: m_('stone|quartz'); TRAV=lambda: m_('stone|trav'); BR=lambda: m_('metal|brass'); CH=lambda: m_('metal|chrome'); ST=lambda: m_('metal|steel'); IR=lambda: m_('metal|iron'); BK=lambda: m_('black|'); GL=lambda: m_('gloss|'); GS=lambda: m_('glass|'); CE=lambda t='#f4f3ef': m_('ceramic|'+t); WD=lambda t='tint': m_('wood|'+t); FB=lambda t='tint': m_('fabric|'+t); BODY=lambda: m_('body|')
def bx(s,p,m,bv=.0025,r=None): return box(s,p,m,I,bv,r)
def flat(v,f,m,name='flat',smooth=False): return mesh(name,v,f,m,I,smooth)
def sweep(prof,x0,x1,m,name='sweep',bev=0):
    """A profile of (y,z) points run along x, with flat ends (butts cleanly against its neighbour)."""
    n=len(prof); v=[(x0,y,z) for y,z in prof]+[(x1,y,z) for y,z in prof]; f=[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]+[tuple(range(n))[::-1],tuple(range(n,2*n))]
    o=mesh(name,v,f,m,I); bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(o.data); bm.free()
    for p in o.data.polygons: p.use_smooth=len(p.vertices)==4
    o.modifiers.new('w','EDGE_SPLIT').split_angle=math.radians(35); return o
def top(w,y0=-.32,y1=.32,z=.88,t=.04,m=None,x0=None):
    """Worktop with an eased front edge; ends are flat so a run of units reads as one slab."""
    r=.006; a=[(y0+r-r*math.cos(k),z+r-r*math.sin(k)) for k in np.linspace(0,math.pi/2,4)]; b=[(y0+r-r*math.cos(k),z+t-r+r*math.sin(k)) for k in np.linspace(0,math.pi/2,4)]
    return sweep([(y1,z)]+a[::-1]+b+[(y1,z+t)],-w/2 if x0 is None else x0,w/2 if x0 is None else x0+w,m or STONE(),'top')
def ring(o_,i_,z0,z1,m,name='ring',seg=64):
    """Slab with a rounded opening. o_=(x0,y0,x1,y1); i_=(half-w,half-d,cy,exponent)."""
    x0,y0,x1,y1=o_; hw,hd,cy,e=i_; an=[2*math.pi*(k+.5)/seg for k in range(seg)]; inn=[(math.copysign(abs(math.cos(a))**(2/e),math.cos(a))*hw,cy+math.copysign(abs(math.sin(a))**(2/e),math.sin(a))*hd) for a in an]
    out=[]
    for x,y in inn:
        dx,dy=x,y-cy; k=min((x1 if dx>0 else -x0)/max(1e-6,abs(dx)),((y1-cy) if dy>0 else (cy-y0))/max(1e-6,abs(dy))); out.append((dx*k,cy+dy*k))
    for cx,cy_ in((x0,y0),(x1,y0),(x1,y1),(x0,y1)): k=min(range(seg),key=lambda i:(out[i][0]-cx)**2+(out[i][1]-cy_)**2); out[k]=(cx,cy_)
    v=[(x,y,z1) for x,y in out]+[(x,y,z1) for x,y in inn]+[(x,y,z0) for x,y in inn]+[(x,y,z0) for x,y in out]; f=[]
    for k in range(seg): j=(k+1)%seg; f+=[(k,j,seg+j,seg+k),(seg+k,seg+j,2*seg+j,2*seg+k),(2*seg+k,2*seg+j,3*seg+j,3*seg+k),(3*seg+k,3*seg+j,j,k)]
    o=mesh(name,v,f,m,I); o.modifiers.new('w','EDGE_SPLIT').split_angle=math.radians(40); o.data.shade_smooth(); return o
def bar(x,y,z,L,vert=False,m=None,r=.0055,off=.032):
    """Slim bar pull on two posts, standing off a front at depth y."""
    m=m or BR(); d=(0,0,1) if vert else (1,0,0); a=[x-d[0]*L/2,y-off,z-d[2]*L/2]; b=[x+d[0]*L/2,y-off,z+d[2]*L/2]; tube([a,b],r,m,I,False)
    for s in(-1,1): k=(L/2-.018)*s; tube([(x+d[0]*k,y+.004,z+d[2]*k),(x+d[0]*k,y-off,z+d[2]*k)],r*.85,m,I,False)
def knob_(x,y,z,m=None,s=1.): 
    lathe([(.006*s,0),(.006*s,.012*s),(.013*s,.017*s),(.0145*s,.022*s),(.0125*s,.0275*s),(.0005,.029*s)],m or BR(),T(x,y,z,rx=math.pi/2),seg=28)
def shaker(x,z,w,h,y,m=None,rail=.068,t=.02):
    """Framed door or drawer front, face at depth y (towards -y), with a chamfered inner edge."""
    m=m or P(); 
    if h<.2: return bx((w,t,h),(x,y+t/2,z),m,.0022)
    a,b,d=w/2,h/2,.0085; q=[(a,b,0),(a-rail,b-rail,0),(a-rail-.004,b-rail-.004,d)]; e=.0022
    L=[(a,b,e+.0),(a-e,b-e,0),(a-rail,b-rail,0),(a-rail-.003,b-rail-.003,d)]; v=[]; f=[]
    for hx,hz,dy in L: v+=[(x-hx,y+dy,z-hz),(x+hx,y+dy,z-hz),(x+hx,y+dy,z+hz),(x-hx,y+dy,z+hz)]
    v+=[(x-a,y+t,z-b),(x+a,y+t,z-b),(x+a,y+t,z+b),(x-a,y+t,z+b)]; n=len(L)
    for k in range(n-1):
        for i in range(4): j=(i+1)%4; f.append((k*4+i,k*4+j,(k+1)*4+j,(k+1)*4+i))
    f.append(tuple((n-1)*4+i for i in range(4)))
    for i in range(4): j=(i+1)%4; f.append((n*4+i,n*4+j,j,i))
    f.append(tuple(n*4+3-i for i in range(4)))
    return flat(v,f,m,'shaker')
def cab(w,x=0,h=.78,z0=.1,d=.56,y=.02,m=None): bx((w-.002,d,h),(x,y,z0+h/2),m or P(),.001); bx((w,.5,z0),(x,y+.02,z0/2),P('dark'),.001)
F_=-.282 # face of the doors
# ---------------------------------------------------------------- kitchen
def baseUnit(v):
    cab(.6); top(.6)
    if v==1:
        for z,h in((.7965,.147),(.569,.3),(.2645,.3)): shaker(0,z,.594,h,F_); bar(0,F_,z+(0 if h<.2 else h/2-.034),.19)
    else: shaker(0,.49,.594,.76,F_); bar(0,F_,.836,.32) if v==2 else bar(.226,F_,.745,.16,True)
def tapSwan(x,y,z,m=None,s=1.):
    m=m or CH(); mw=T(x,y,z); lathe([(.026,0),(.026,.005),(.021,.009),(.0165,.03),(.0165,.1*s),(.0135,.106*s)],m,mw,seg=36,sub=0)
    pts=[(0,0,.1*s),(0,0,.24*s)]+[(0,-.085*s+.085*s*math.cos(a),.24*s+.085*s*math.sin(a)) for a in np.linspace(.25,math.pi-.1,9)]+[(0,-.172*s,.205*s)]; tube([tuple(p) for p in pts],.0105,m,mw); lathe([(.012,0),(.0125,.022)],m,mw@T(0,-.172*s,.19*s),seg=24,sub=0)
    tube([(.014,0,.06*s),(.034,0,.063*s)],.009,m,mw,False); tube([(.034,0,.063*s),(.082,-.004,.082*s)],.0045,m,mw,False)
def sinkUnit(v):
    if v==0:
        cab(.8,h=.58); bx((.798,.02,.2),(0,-.25,.78),P(),.001); bx((.798,.02,.2),(0,.29,.78),P(),.001); [bx((.018,.55,.2),(s*.39,.02,.78),P(),.001) for s in(-1,1)]; [shaker(s*.2,.49,.394,.76,F_) for s in(-1,1)]; [bar(s*.036,F_,.745,.16,True) for s in(-1,1)]
        ring((-.4,-.32,.4,.32),(.285,.2,-.01,9),.88,.92,STONE(),'top'); w=ST()
        loft([(.287,.202,.879,-.01,9),(.285,.2,.872,-.01,9),(.278,.193,.74,-.01,8),(.262,.178,.722,-.01,7),(.12,.08,.717,-.01,4),(.04,.04,.714,-.01,2)],w,I,72,False,False)
        lathe([(.044,.0),(.044,.004),(.03,.005),(.028,-.004),(.0005,-.004)],CH(),T(0,-.01,.7155),seg=36,sub=0); tapSwan(0,.232,.92)
    else:
        w=CE(); cab(.8,h=.56); [shaker(s*.2,.378,.394,.536,F_) for s in(-1,1)]; [bar(s*.036,F_,.52,.16,True) for s in(-1,1)]
        for s in(-1,1): bx((.098,.56,.22),(s*.35,.02,.76),P(),.001); top(.1,x0=-.4 if s<0 else .3)
        bx((.6,.09,.04),(0,.275,.9),STONE(),.001); bx((.6,.1,.2),(0,.27,.77),P(),.001)
        O=[(.299,.268,.652,-.047,16),(.3,.272,.66,-.047,16),(.3,.272,.893,-.047,16),(.297,.269,.9,-.047,16),(.282,.254,.9,-.047,14),(.278,.25,.895,-.047,13),(.27,.24,.70,-.047,10),(.25,.22,.684,-.047,8),(.05,.05,.68,-.047,2)]; loft(O,w,I,96,True,True)
        lathe([(.044,.0),(.044,.004),(.03,.005),(.028,-.004),(.0005,-.004)],CH(),T(0,-.047,.682),seg=36,sub=0); tapSwan(0,.262,.92)
def ovenDoor(x,z,w,h,y,frame=None):
    bx((w,.026,h),(x,y+.013,z),GL(),.003); a,b=w/2-.055,h/2-.06; bx((a*2,.002,b*2),(x,y-.0006,z-.012),m_('gloss|soft'),.0005); bar(x,y,z+h/2-.036,w-.07,False,ST(),.008,.045)
def cooker(v):
    if v==0:
        cab(.6); top(.6); shaker(0,.189,.594,.158,F_); y=F_-.004
        bx((.594,.03,.092),(0,y+.015,.82),GL(),.002); [lathe([(.021,0),(.021,.016),(.019,.02),(.0005,.0205)],ST(),T(s*.215,y,.82,rx=math.pi/2),seg=36,sub=0) for s in(-1,1)]; bx((.11,.001,.03),(0,y-.0006,.822),m_('screen|clock'),.0002)
        ovenDoor(0,.525,.594,.49,y); bx((.56,.49,.006),(0,-.005,.923),GL(),.002)
        for x,yy,r in((-.135,-.125,.09),(.14,-.12,.075),(-.14,.11,.075),(.13,.105,.1)):
            c=np.linspace(0,2*math.pi,49); vs=[(x+q*math.cos(a),yy+q*math.sin(a),.9264) for q in(r,r-.0016) for a in c[:-1]]; flat(vs,[(i,(i+1)%48,48+(i+1)%48,48+i) for i in range(48)],m_('paint|#8a8d90'),'mark')
        return
    E=m_('ceramic|tint'); w=1.0; bx((w,.58,.76),(0,.02,.5),E,.006); bx((w-.06,.5,.11),(0,.05,.055),BK(),.002); y=-.285
    for s in(-1,1):
        X=s*.2475; bx((.48,.028,.44),(X,y+.004,.475),E,.008); bx((.3,.004,.22),(X,y-.0115,.49),GL(),.012); bar(X,y-.01,.658,.36,False,ST(),.0085,.05)
    bx((.975,.026,.105),(0,y+.004,.19),E,.008); bar(0,y-.008,.215,.5,False,ST(),.0085,.045); bx((w,.03,.095),(0,y-.002,.79),E,.008)
    for i in range(7): X=-.39+i*.13; lathe([(.025,0),(.025,.004),(.018,.006),(.0165,.026),(.0145,.03),(.0005,.0305)],ST(),T(X,y-.017,.79,rx=math.pi/2),seg=32,sub=0); bx((.003,.008,.026),(X,y-.046,.79),BK(),.0008)
    bx((w,.63,.028),(0,.0,.894),ST(),.004); bx((.94,.52,.004),(0,.02,.909),IR(),.001); bx((w,.03,.06),(0,.305,.93),ST(),.004); tube([(-.47,-.345,.865),(.47,-.345,.865)],.009,ST(),I,False); [tube([(s*.44,-.3,.865),(s*.44,-.345,.865)],.007,ST(),I,False) for s in(-1,1)]
    for X,Y,r in((-.33,-.12,.045),(-.33,.15,.035),(0,.02,.062),(.33,-.12,.035),(.33,.15,.045)): lathe([(r+.012,0),(r+.012,.008),(r,.012),(r,.02),(r*.85,.024),(.0005,.0245)],IR(),T(X,Y,.911),seg=32,sub=0)
    for X in(-.33,0,.33):
        for yy in(-.21,.02,.25): bx((.3,.011,.011),(X,yy,.945),IR(),.002)
        for xx in(-.145,0,.145): bx((.011,.47,.011),(X+xx,.02,.945),IR(),.002)
        for a in(-1,1):
            for b in(-1,1): bx((.012,.012,.03),(X+a*.145,.02+b*.225,.925),IR(),.002)
def fridge(v):
    B=BODY(); bx((.596,.58,1.8),(0,.04,.925),B if v else m_('paint|#a9acae'),.004); bx((.56,.5,.04),(0,.05,.02),BK(),.002); y=-.305
    for z,h in((1.262,1.158),(.361,.624)): bx((.596,.055,h),(0,y+.03,z),B,.009)
    bx((.02,.012,.42),(-.262,y-.038,1.0),ST(),.005); bx((.02,.012,.3),(-.262,y-.038,.5),ST(),.005)
    for z in(.82,1.18,.38,.62): bx((.012,.036,.012),(-.262,y-.018,z),ST(),.002)
    bx((.592,.05,.004),(0,y+.035,.678),BK(),.001)
def tallUnit(v):
    cab(.6,h=2.0); shaker(0,.746,.594,1.272,F_); shaker(0,1.741,.594,.706,F_); bar(.226,F_,1.2,.32,True); bar(.226,F_,1.58,.22,True)
def island(v):
    bx((1.8,.60,.80),(0,.14,.5),P(),.002); bx((1.76,.56,.1),(0,.16,.05),P('dark'),.001)
    top(1.9,-.475,.475,.9,.04); bx((.004,.9,.034),(-.9515,0,.92),STONE(),.001); bx((.004,.9,.034),(.9515,0,.92),STONE(),.001)
    for i in(-1,0,1): # working side faces +y, panelled side faces the stools
        o=shaker(0,.5,.594,.776,0); o.matrix_world=T(i*.6,.462,0,rz=math.pi); n=len(bpy.context.scene.collection.objects); bar(0,0,.835,.19); [setattr(q,'matrix_world',T(i*.6,.462,0,rz=math.pi)@q.matrix_world) for q in list(bpy.context.scene.collection.objects)[n:]]
        shaker(i*.6,.5,.592,.776,-.178)
    for s in(-1,1): o=shaker(0,.5,.6,.776,0,rail=.08); o.matrix_world=T(s*.918,.14,0,rz=s*math.pi/2)
def wallUnit(v): # origin on the wall at mid height
    w,h,d=.6,.72,.31; y=-d
    if v==0: bx((w-.002,d,h),(0,-d/2,0),P(),.001); shaker(0,0,.594,.712,y-.02); bar(.226,y-.02,-.24,.16,True); return
    t=.018; 
    for s in(-1,1): bx((t,d,h),(s*(w/2-t/2-.001),-d/2,0),P(),.001)
    for z in(-h/2+t/2,h/2-t/2): bx((w-2*t,d,t),(0,-d/2,z),P(),.001)
    bx((w-2*t,.008,h-2*t),(0,-.006,0),P(),.0005); [bx((w-2*t,d-.03,.012),(0,-d/2,z),GS() if 0 else P(),.001) for z in(-.11,.12)]
    r=.062; a,b=.297,.356
    for s in(-1,1): bx((r,.02,b*2),(s*(a-r/2),y-.01,0),P(),.0022); bx((a*2-2*r,.02,r),(0,y-.01,s*(b-r/2)),P(),.0022)
    bx((a*2-2*r+.004,.003,b*2-2*r+.004),(0,y-.008,0),GS(),.0); bar(.262,y-.02,-.24,.16,True)
    W=CE('#f1efe9'); R=random.Random(4)
    for z0,items in((-.342,'ppb'),(-.104,'gbg'),(.126,'cgc')):
        for k,q in enumerate(items):
            x=-.17+k*.17; yy=-.16+R.uniform(-.02,.02)
            if q=='p': [lathe([(.05,0),(.055,.002),(.092,.012),(.094,.014),(.054,.005),(.0005,.004)],W,T(x,yy,z0+i*.0075),seg=36,sub=0) for i in range(6)]
            if q=='b': [lathe([(.026,0),(.03,.004),(.06,.035),(.07,.055),(.067,.055),(.05,.03),(.0005,.012)],W,T(x,yy,z0+i*.017),seg=36,sub=0) for i in range(4)]
            if q=='g': [lathe([(.028,0),(.03,.002),(.035,.1),(.0335,.1),(.0285,.006),(.0005,.005)],GS(),T(x+a_*.045,yy+b_*.06,z0),seg=28,sub=0) for a_ in(-1,1) for b_ in(-.7,.7)]
            if q=='c': [(lathe([(.025,0),(.036,.006),(.041,.03),(.042,.085),(.039,.085),(.037,.03),(.0005,.008)],CE('#cfc6b6'),T(x+a_*.052,yy,z0),seg=32,sub=0),tube([(x+a_*.052+.04,yy,z0+.07),(x+a_*.052+.066,yy,z0+.062),(x+a_*.052+.062,yy,z0+.03),(x+a_*.052+.038,yy,z0+.022)],.0045,CE('#cfc6b6'),I)) for a_ in(-1,1)]
def cookerHood(v):
    M=ST() if v==0 else BK(); bx((.6,.5,.045),(0,-.25,-.4225),M,.003); bx((.52,.40,.004),(0,-.25,-.4465),m_('gloss|soft'),.0005)
    a,b=(.298,-.498,-.002),(.13,-.262,-.002); v_=[(-a[0],a[1],-.4),(a[0],a[1],-.4),(a[0],a[2],-.4),(-a[0],a[2],-.4),(-b[0],b[1],-.2),(b[0],b[1],-.2),(b[0],b[2],-.2),(-b[0],b[2],-.2)]
    o=flat(v_,[(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7),(3,2,1,0)],M,'hood'); bevel(o,.003,3); bx((.256,.256,.65),(0,-.13,.125),M,.002)
    for i in range(4): lathe([(.008,0),(.008,.003),(.0005,.0035)],m_('metal|chrome'),T(-.045+i*.03,-.5,-.4225,rx=math.pi/2),seg=20,sub=0)
def washer(v):
    W=CE('#f3f2ee'); bx((.596,.55,.835),(0,.02,.4325),W,.01); y=-.262; bx((.59,.02,.108),(0,y,.785),W,.006); bx((.17,.004,.075),(-.195,y-.0105,.785),W,.003); bx((.13,.002,.045),(.17,y-.0105,.785),GL(),.001); bx((.06,.001,.02),(.17,y-.012,.787),m_('screen|clock'),.0002)
    lathe([(.029,0),(.029,.014),(.026,.02),(.0005,.021)],CH(),T(.02,y-.01,.785,rx=math.pi/2),seg=36,sub=0); [lathe([(.006,0),(.006,.003),(.0005,.0035)],CH(),T(.075+i*.0,y-.01,.765+i*.02,rx=math.pi/2),seg=16,sub=0) for i in range(3)]
    q=T(0,y+.012,.42,rx=math.pi/2); lathe([(.232,0),(.232,.012),(.222,.03),(.196,.042),(.17,.036),(.165,.02)],W if v else CH(),q,seg=72,sub=0); lathe([(.166,.02),(.16,.03),(.13,.044),(.07,.052),(.0005,.054)],GL(),q,seg=64,sub=0); bx((.018,.02,.09),(.214,y-.03,.42),CH() if not v else BK(),.006)
    bx((.13,.006,.07),(-.2,y+.006,.085),W,.003); bx((.56,.5,.02),(0,.03,.008),BK(),.002)
# ---------------------------------------------------------------- living
def tv(v):
    w,h=[(1.23,.78),(1.45,.9)][v]; ph=h-.07; z=.07+ph/2; bx((w,.012,ph),(0,0,z),BK(),.0025); bx((w-.012,.002,ph-.014),(0,-.0068,z+.002),m_('gloss|tv'),.0006); bx((w*.62,.045,ph*.5),(0,.026,z-ph*.12),BK(),.012)
    for s in(-1,1): X=s*w*.34; tube([(X,.0,.078),(X,-.02,.03),(X,-.12,.006)],.007,BK(),I); tube([(X,.0,.078),(X,.02,.03),(X,.1,.006)],.007,BK(),I)
def fireplace(v):
    M=TRAV() if v else P(); W,H=1.4,1.15
    for s in(-1,1):
        X=s*.575; bx((.25,.2,.93),(X,.03,.505),M,.003); bx((.275,.225,.13),(X,.02,.085),M,.004); bx((.265,.215,.03),(X,.025,.165),M,.008)
        shaker(X,.5575,.25,.755,-.082,M,.05,.012)  # the full front, so no strip of the box behind shows
        bx((.272,.222,.028),(X,.022,.955),M,.006)
    bx((.9,.19,.17),(0,.03,.885),M,.002); (shaker(0,.885,.78,.105,-.075,M) if not v else bx((.8,.012,.1),(0,-.074,.885),M,.004))
    r=[(.13,.97),(-.085,.97),(-.09,.99),(-.115,1.0),(-.12,1.02),(-.15,1.035),(-.155,1.06),(-.185,1.075),(-.19,1.08),(-.19,1.112),(-.184,1.118),(.13,1.118)]; sweep(r,-.735,.735,M,'mantel')
    # iron insert with an arched opening
    n=28; hw,sp=.29,.40; ar=[(-hw,.04),(-hw,sp)]+[(-hw*math.cos(a),sp+.24*math.sin(a)) for a in np.linspace(0,math.pi,n)][1:-1]+[(hw,sp),(hw,.04)]; ou=[(-.45,.04),(-.45,.55)]+[(-.45+.9*k/(len(ar)-5),.8) for k in range(len(ar)-4)]+[(.45,.55),(.45,.04)]; k=len(ar)
    vs=[(x,-.045,z) for x,z in ou]+[(x,-.045,z) for x,z in ar]+[(x,-.03,z) for x,z in ar]+[(x*.8,.11,.04+(z-.04)*.86) for x,z in ar]; f=[]
    for i in range(k-1): f+=[(i,i+1,k+i+1,k+i),(k+i,k+i+1,2*k+i+1,2*k+i),(2*k+i,2*k+i+1,3*k+i+1,3*k+i)]
    f.append(tuple(3*k+i for i in range(k))); o=flat(vs,f,IR(),'insert'); o.data.shade_smooth(); o.modifiers.new('w','EDGE_SPLIT').split_angle=math.radians(35)
    bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); c=[x for x in bm.faces if abs(x.normal.y)>.9 and x.calc_center_median().y<-.04]; (bmesh.ops.reverse_faces(bm,faces=bm.faces) if c and c[0].normal.y>0 else None); bm.to_mesh(o.data); bm.free()
    tube([(-hw-.012,-.052,.05),(-hw-.012,-.052,sp)]+[(-(hw+.012)*math.cos(a),-.052,sp+.252*math.sin(a)) for a in np.linspace(.12,math.pi-.12,18)]+[(hw+.012,-.052,sp),(hw+.012,-.052,.05)],.009,IR(),I,False)
    bx((1.5,.5,.035),(0,-.08,.0175),TRAV() if v else m_('stone|slate'),.004)
    for i in range(9): bx((.012,.16,.012),(-.2+i*.05,-.0,.105),IR(),.002)
    for z in(.1,.17): tube([(-.24,-.085,z),(.24,-.085,z)],.007,IR(),I,False)
    [bx((.02,.02,.15),(s*.24,-.085,.1),IR(),.003) for s in(-1,1)]
    R=random.Random(4)
    for i in range(7): tube([(R.uniform(-.21,-.1),R.uniform(-.06,.05),.135+i*.022),(R.uniform(.1,.21),R.uniform(-.06,.05),.135+i*.026)],R.uniform(.02,.033),m_('ember|'),I,False)
# ---------------------------------------------------------------- bathroom
def toilet(v): 
    furn.toilet(I,0,None)
def basin(v): furn.basin(I,v,SENT)
def bath(v): furn.bath(I,0,None)
def shower(v):
    W=CE('#efeeea'); bx((.9,.9,.045),(0,0,.0225),W,.008); ring((-.43,-.43,.43,.43),(.395,.395,0,14),.0455,.0495,W,'lip'); lathe([(.055,0),(.055,.004),(.05,.006),(.0005,.006)],CH(),T(0,.30,.0455),seg=40,sub=0)
    g=lambda s,p: bx(s,p,GS(),.0)
    g((.008,.87,1.93),(.44,0,1.02)); [bx((.022,.016,1.95),(.44,y,1.025),CH(),.002) for y in(.437,-.437)]; bx((.018,.87,.012),(.44,0,1.992),CH(),.002)
    if v==0:
        g((.40,.008,1.93),(.235,-.44,1.02)); g((.43,.008,1.9),(-.215,-.44,1.02)); [bx((.016,.022,1.95),(x,-.44,1.025),CH(),.002) for x in(-.437,)]; bx((.89,.018,.022),(0,-.44,1.995),CH(),.002)
        tube([(-.03,-.448,.95),(-.03,-.49,.95),(-.03,-.49,1.25),(-.03,-.448,1.25)],.008,CH(),I,False)
    else: tube([(.44,-.42,1.985),(-.0,.43,1.985)],.008,CH(),I,False)
    y=.415; tube([(0,y,1.02),(0,y,2.0),(0,y-.03,2.03),(0,y-.28,2.03)],.0105,CH(),I); lathe([(.02,.02),(.02,.012),(.125,.008),(.125,0),(.0005,0)],CH(),T(0,y-.28,1.985),seg=56,sub=0)
    tube([(-.15,y-.02,1.05),(.15,y-.02,1.05)],.021,CH(),I,False); [lathe([(.024,0),(.024,.03),(.0005,.031)],CH(),T(s*.15,y-.02,1.05,ry=s*math.pi/2),seg=28,sub=0) for s in(-1,1)]
    tube([(.03,y-.03,1.5),(.03,y-.07,1.56)],.011,CH(),I,False); lathe([(.012,0),(.03,.012),(.036,.02),(.0005,.021)],CH(),T(.03,y-.075,1.57,rx=1.2),seg=28,sub=0); tube([(.03,y-.03,1.5),(.05,y-.05,1.2),(.09,y-.03,.86),(.06,y-.03,.8),(.02,y-.03,.98)],.0055,CH(),I)
def towelRail(v): # against a wall, y=0
    M=CH() if v==0 else BK(); y=-.06; [tube([(s*.225,y,-.49),(s*.225,y,.49)],.016,M,I,False) for s in(-1,1)]; [lathe([(.016,0),(.016,.004),(.0005,.008)],M,T(s*.225,y,z,rx=0 if z>0 else math.pi),seg=20,sub=0) for s in(-1,1) for z in(-.49,.49)]
    zs=[-.44,-.38,-.32,-.2,-.14,-.08,.06,.12,.18,.32,.38,.44]; [tube([(-.225,y,z),(.225,y,z)],.0105,M,I,False) for z in zs]; [tube([(s*.225,y,z),(s*.225,0,z)],.008,M,I,False) for s in(-1,1) for z in(-.3,.3)]
    # a folded towel over one rail
    vs=[];nx,n1=30,40; w=.36
    for j in range(n1+1):
        t=j/n1; L=.62; s=t*L-.26; r=.016
        for i in range(nx+1):
            x=(i/nx-.5)*w; k=.004*math.sin(x*42+s*6)+.003*noise.noise(Vector((x*9,s*7,1.)))
            if s<-.02: yy,zz=y+r+k*.6,.18+s
            elif s>.03: yy,zz=y-r-.004+k-.012*min(1,(s-.03)*3),.18+.02-s
            else: a=math.pi*(s+.02)/.05; yy,zz=y+r*math.cos(a),.18+r*math.sin(a)+.003
            vs.append((x+.02,yy,zz))
    o=flat(vs,[(j*(nx+1)+i,j*(nx+1)+i+1,(j+1)*(nx+1)+i+1,(j+1)*(nx+1)+i) for j in range(n1) for i in range(nx)],FB('#e9e4d9'),'towel',True); m=o.modifiers.new('so','SOLIDIFY'); m.thickness=.009; m.offset=0
def radiator(v): # wall piece centred on its height
    M=P(); n=16; w=.95
    for i in range(n):
        x=-w/2+w*(i+.5)/n
        for y in(-.035,-.085): tube([(x,y,-.265),(x,y,.265)],.0125,M,I,False)
        for z in(-.265,.265): loft([(.024,.043,z-.019,-.06,3.),(.028,.047,z-.011,-.06,3.),(.028,.047,z+.011,-.06,3.),(.024,.043,z+.019,-.06,3.)],M,T(x,0,0),18)
    for s in(-1,1): tube([(s*.47,-.06,-.265),(s*.505,-.06,-.265),(s*.505,-.06,-.30)],.009,CH(),I,False)
    lathe([(.016,0),(.018,.012),(.018,.045),(.012,.052),(.0005,.053)],CE(),T(.505,-.06,-.268),seg=28,sub=0)
# ---------------------------------------------------------------- bedroom, hall, shelves
def bed(v): furn.bed(I,0,SENT)
def bedding(v): # for the two beds that came with a bare mattress; made by cloth.py and dress.py. The turned-down band matches each bed's own pillows
    z=np.load(os.path.dirname(os.path.abspath(__file__))+f'/cloth/dress{v}.npz')
    for n,m in(('duvet','fabric|soft'),('throw','fabric|tint'),('band','fabric|'+('#e6e4e0','#d9d7d2')[v-1])):
        o=mesh(n,z[n+'_v'].tolist(),z[n+'_f'].tolist(),m_(m),None,True); uv=o.data.uv_layers.new(name='leaf'); q=z[n+'_uv'][[l.vertex_index for l in o.data.loops]]; uv.data.foreach_set('uv',q.astype(np.float32).ravel())
def dressMirror(v): # stands on the dressing table top at z=0
    o,i=.0,.0; n=56; a,b,z0=.27,.33,.36
    ringp=[(a*math.cos(t),0,z0+b*math.sin(t)) for t in np.linspace(0,2*math.pi,n+1)]; tube(ringp,.011,BR(),I,False)
    vs=[(0,-.002,z0)]+[(a*math.cos(t),-.002,z0+b*math.sin(t)) for t in np.linspace(0,2*math.pi,n+1)[:-1]]; flat(vs,[(0,1+i_,1+(i_+1)%n) for i_ in range(n)],m_('mirror|'),'glass'); vs=[(x,.004,z) for x,_,z in vs]; flat(vs,[(0,1+(i_+1)%n,1+i_) for i_ in range(n)],WD('#6f5644'),'back')
    tube([(0,.0,z0-b),(0,.0,.02)],.009,BR(),I,False); lathe([(.09,0),(.09,.008),(.03,.014),(.012,.03)],BR(),I,seg=44,sub=0)
def coatStand(v):
    M=WD('#9c7752'); lathe([(.019,.16),(.0195,.9),(.017,1.72),(.024,1.75),(.02,1.785),(.0005,1.795)],M,I,seg=28)
    for i in range(3): a=i*2*math.pi/3+.3; c,s=math.cos(a),math.sin(a); tube([(0,0,.44),(c*.12,s*.12,.2),(c*.225,s*.225,.012)],.0125,M,I)
    for i in range(4): a=i*math.pi/2+.4; c,s=math.cos(a),math.sin(a); tube([(c*.01,s*.01,1.60),(c*.07,s*.07,1.62),(c*.125,s*.125,1.685)],.0095,M,I); lathe([(.0005,0),(.0145,.005),(.0145,.012),(.0005,.018)],M,T(c*.125,s*.125,1.683),seg=20,sub=0)
    for i in range(4): a=i*math.pi/2+.4+math.pi/4; c,s=math.cos(a),math.sin(a); tube([(c*.01,s*.01,1.34),(c*.06,s*.06,1.35),(c*.09,s*.09,1.395)],.0085,M,I)
    # a wool coat on one peg
    vs=[]; nx,nz=44,36
    for j in range(nz+1):
        t=j/nz; z=1.655-t*.98; hw=.035+.185*min(1,(t*3.4))**.55+.05*t; hd=.028+.058*min(1,t*3)**.6
        for i in range(nx):
            a=2*math.pi*i/nx; f_=1+.13*math.sin(a*5+t*2)*min(1,t*2)+.07*noise.noise(Vector((math.cos(a)*2,math.sin(a)*2,t*4))); vs.append((.075*math.cos(.4)+hw*math.cos(a)*f_*.86,.075*math.sin(.4)-.03+hd*math.sin(a)*f_,z+.012*math.sin(a*3)*t))
    flat(vs,[(j*nx+i,j*nx+(i+1)%nx,(j+1)*nx+(i+1)%nx,(j+1)*nx+i)[::-1] for j in range(nz) for i in range(nx)],FB('#6b6657'),'coat',True)
BOOKS=['#e8e1d3','#d8cdb9','#b9a98c','#8f8a78','#5e6a63','#39454a','#8c4f38','#c08a5a','#f1ede4','#a8b0a6','#6e5a48','#2f3236']
def book(x,y,z,t,h,d,c,R,rx=0.,flat_=False):
    """One hardback: cloth cover with a rounded spine and a paper block."""
    m=m_('book|'+c); pg=m_('book|#efe8d8'); q=T(x,y,z,ry=rx) if not flat_ else T(x,y,z,ry=math.pi/2)
    s=[(-t/2,0),(-t/2,-d+.006),(-t*.36,-d+.0015),(0,-d),(t*.36,-d+.0015),(t/2,-d+.006),(t/2,0)]; n=len(s); v=[(a,b,0) for a,b in s]+[(a,b,h) for a,b in s]; f=[(i,i+1,n+i+1,n+i) for i in range(n-1)]+[tuple(range(n)),tuple(range(2*n-1,n-1,-1))]
    o=mesh('bk',v,f,m,q); w=.0022; box((t-2*w,d-.012,h-.007),(0,-(d-.012)/2+.001,h/2),pg,q,.0)
    if R.random()<.55: k=R.uniform(.62,.86)*h; box((t*.72,.0008,h*.05),(0,-d-.0003,k),m_('book|#c9a764') if R.random()<.5 else pg,q,0)
def books(x0,x1,z,y,R,h0=.17,h1=.27,d0=.13,d1=.19):
    x=x0
    while x<x1:
        t=R.choice([.014,.018,.022,.028,.034,.042])*R.uniform(.9,1.1); 
        if x+t>x1: break
        h=R.uniform(h0,h1); d=R.uniform(d0,d1); book(x+t/2,y,z,t,h,d,R.choice(BOOKS),R); x+=t+.0012
    return x
def stack(x,y,z,n,R):
    for i in range(n): t=R.uniform(.02,.036); book(x+R.uniform(-.008,.008),y+.09,z+t/2,t,R.uniform(.2,.25),R.uniform(.15,.18),R.choice(BOOKS),R,flat_=True) if False else box((R.uniform(.19,.235),R.uniform(.14,.165),t-.001),(x+R.uniform(-.008,.008),y+R.uniform(-.006,.006),z+t/2),m_('book|'+R.choice(BOOKS)),I,.0015); z+=t
    return z
def pot(x,y,z,r,h,c): lathe([(r*.7,0),(r*.78,.004),(r,h*.45),(r*.86,h*.82),(r*.5,h),(r*.42,h),(r*.7,h*.8),(.0005,h*.3)],m_('pottery|'+c),T(x,y,z),seg=40)
def shelf(v):
    M=WD('#b48e66') if v==0 else BK(); bx((.92,.22,.03),(0,-.11,.02),M,.003); [(bx((.022,.17,.005),(x,-.085,.0025),BK(),.001),bx((.022,.005,.12),(x,-.0025,-.055),BK(),.001),tube([(x,-.16,0),(x,-.01,-.105)],.005,BK(),I,False)) for x in(-.33,.33)]
    R=random.Random(12+v); x=books(-.43,-.06,.035,-.012,R,.17,.24,.13,.17); z=stack(.1,-.11,.035,3,R); pot(.1,-.11,z,.035,.06,'#efe9df'); pot(.31,-.11,.035,.062,.15,'#8d977a' if v else '#b9826a')
def bookfill(v): # styled shelves for the fitted bookcase; z values are its measured shelf heights
    R=random.Random(23); y=.085; W=.40
    x=books(-W,-.02,.673,y,R,.18,.25,.15,.2); bx((.27,.2,.15),(.22,.0,.749),m_('fabric|#c9bca4'),.012); bx((.1,.004,.03),(.22,-.102,.77),m_('book|#8f8a78'),.001)
    z=stack(-.25,.0,.98,3,R); pot(-.25,.0,z,.05,.085,'#8d977a'); books(-.06,W,.98,y,R,.17,.235,.14,.19)
    x=books(-W,.06,1.28,y,R,.17,.24,.14,.19); pot(.2,-.01,1.28,.06,.19,'#efe9df'); z=stack(.33,.02,1.28,2,R) if False else 0
    books(-.02,.24,1.59,y,R,.17,.24,.14,.19); pot(-.24,-.01,1.59,.075,.13,'#b9826a'); z=stack(.33,.0,1.59,0,R)
def stool(v):
    M=WD('#b48e66'); lathe([(.0005,.405),(.15,.405),(.172,.412),(.178,.425),(.176,.442),(.165,.449),(.09,.444),(.0005,.441)],M,I,seg=56)
    p=[]
    for i in range(3): a=i*2*math.pi/3+.5; c,s=math.cos(a),math.sin(a); tube([(c*.105,s*.105,.41),(c*.158,s*.158,.0)],.0145,M,I,False); p.append((c*.135,s*.135,.17))
    for i in range(3): tube([p[i],p[(i+1)%3]],.0085,M,I,False)
def pendantGlobe(v):
    lathe([(.05,-.022),(.05,-.004),(.046,0),(.0005,0)],BR(),I,seg=44,sub=0); tube([(0,0,-.02),(0,0,-.45)],.0032,BK(),I,False); lathe([(.0045,.045),(.012,.04),(.03,.01),(.036,0),(.036,-.012)],BR(),T(0,0,-.475),seg=40,sub=0)
    lathe([(.0005,-.16)]+[(.165*math.sin(a),-.16*math.cos(a)) for a in np.linspace(.12,math.pi-.22,26)],m_('shade|opal'),T(0,0,-.635),seg=56,sub=0)
def mirrorFrame(v):
    if v==0: n=96; tube([(.392*math.cos(t),-.012,.392*math.sin(t)) for t in np.linspace(0,2*math.pi,n+1)],.0115,BR(),I,False); return
    for s in(-1,1): bx((.034,.03,1.3),(s*.283,-.015,0),WD('#b48e66'),.004); bx((.532,.03,.034),(0,-.015,s*.633),WD('#b48e66'),.004)
def artFrame(v): # v0 oak, v1 black, with a bevelled mount
    M=WD('#b48e66') if v==0 else BK(); w,h,f=.62,.8,.018
    for s in(-1,1): bx((f,.034,h),(s*(w-f)/2,-.017,0),M,.002); bx((w-2*f,.034,f),(0,-.017,s*(h-f)/2),M,.002)
    a,b=w/2-f,h/2-f; i,j=.215,.285; y=-.018; V=[(-a,y,-b),(a,y,-b),(a,y,b),(-a,y,b),(-i,y,-j),(i,y,-j),(i,y,j),(-i,y,j),(-i+.003,y+.003,-j+.003),(i-.003,y+.003,-j+.003),(i-.003,y+.003,j-.003),(-i+.003,y+.003,j-.003)]
    flat(V,[(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,9,8),(5,6,10,9),(6,7,11,10),(7,4,8,11)],m_('mount|'),'mount')
def clockBody(v):
    q=T(0,0,0,rx=math.pi/2); lathe([(.0005,.0),(.198,.0),(.2,.004),(.2,.036),(.197,.042),(.189,.043),(.186,.038),(.185,.016)],WD('#6f5644'),q,seg=88,sub=0); n=64; flat([(0,-.022,0)]+[(.186*math.cos(2*math.pi*k/n),-.022,.186*math.sin(2*math.pi*k/n)) for k in range(n)],[(0,1+k,1+(k+1)%n) for k in range(n)],m_('mount|'),'face')
    for i in range(12): a=i*math.pi/6; L=.026 if i%3 else .036; o=box((.0045 if i%3 else .007,.0015,L),(0,0,.163-L/2+.008),BK(),T(0,-.0228,0)@Euler((0,a,0)).to_matrix().to_4x4(),0)
def curtains(v): furn.curtains(I,v,SENT)
# ---------------------------------------------------------------- plants
def leaf(name,L,W,mat,curl,fold,seed,ns=9,nw=4,shape=.72,wav=.006):
    vs=[];fs=[];uv=[]
    for i in range(ns+1):
        t=i/ns; w=W*(math.sin(math.pi*min(1,t)**shape)**.8); w=max(w,.0022)
        for j in range(nw+1): s=j/nw*2-1; vs.append((s*w/2,L*t*math.cos(curl*t),-L*curl*t*t*.9+abs(s)*w*fold+wav*math.sin(t*17+seed+s*1.5)*abs(s))); uv.append((j/nw,t))
    for i in range(ns):
        for j in range(nw): a=i*(nw+1)+j; fs.append((a,a+1,a+nw+2,a+nw+1))
    me=bpy.data.meshes.new(name); me.from_pydata(vs,[],fs); me.shade_smooth(); me.materials.append(mat); l=me.uv_layers.new(name='leaf'); l.data.foreach_set('uv',np.array([uv[me.loops[k].vertex_index] for k in range(len(me.loops))],np.float32).ravel()); return me
def put(me,m): o=link(bpy.data.objects.new('leafo',me)); o.matrix_world=m; return o
def soilDisc(z,r): lathe([(.0005,z+.006),(r*.5,z+.004),(r,z)],m_('soil|'),I,seg=36,sub=0)
def plantSnake(v): # stands in the terrazzo planter: rim about .45 up
    R=random.Random(3); mt=m_('leaf|snake'); z=.395; soilDisc(z,.135)
    for k in range(17):
        a=k*2.399; r=.022+.085*math.sqrt(k/17); L=R.uniform(.42,.70)*(1.08-.35*k/17); W=R.uniform(.046,.064); lean=.05+.26*(r/.11)*R.uniform(.7,1.2); tw=R.uniform(-.7,.7); n=14; vs=[];uv=[]
        for i in range(n+1):
            t=i/n; w=W*(.55+.45*math.sin(min(1,t*1.5)*math.pi/2))*(1-max(0,(t-.62)/.38)**2.2); w=max(w,.0015); an=tw*t+R.uniform(-.0,.0)
            for j in range(5): s=j/4*2-1; d=.012*(1-s*s)*-1+.0; x_=s*w/2; vs.append((x_*math.cos(an)-d*math.sin(an),x_*math.sin(an)+d*math.cos(an)-L*lean*t*t,L*t*math.cos(lean*t))); uv.append((j/4,t*L/.7))
        me=bpy.data.meshes.new('sn'); me.from_pydata(vs,[],[(i*5+j,i*5+j+1,i*5+j+6,i*5+j+5) for i in range(n) for j in range(4)]); me.shade_smooth(); me.materials.append(mt); l=me.uv_layers.new(name='leaf'); l.data.foreach_set('uv',np.array([uv[me.loops[q].vertex_index] for q in range(len(me.loops))],np.float32).ravel()); put(me,T(r*math.cos(a),r*math.sin(a),z-.01,rz=a+math.pi/2))
def plantFig(v): # fiddle-leaf fig, for the patterned pot: rim about .28 up
    R=random.Random(8); mt=m_('leaf|fig'); z=.235; soilDisc(z,.125); LS=[leaf(f'fg{i}',.25,.165,mt,.35+.16*(i%4),.16,i*1.7,shape=1.32) for i in range(10)]; bark=WD('#75604b'); H=1.52
    for b,(a0,le,h) in enumerate(((.4,.10,H),(2.5,.15,H*.86),(4.5,.13,H*.70))):
        p=[Vector((math.cos(a0)*(.018+le*t**1.4),math.sin(a0)*(.018+le*t**1.4),z+(h-z)*t))+Vector((R.uniform(-.012,.012),R.uniform(-.012,.012),0))*(t>0) for t in np.linspace(0,1,8)]; tube([tuple(q) for q in p],.0095-.0015*b,bark,I)
        m=19-3*b
        for k in range(m):
            t=.34+.66*k/(m-1); f=t*7; i=min(6,int(f)); q=p[i].lerp(p[i+1],f-i); az=k*2.399+a0; up=.05+.95*max(0,(t-.45)/.55)**2+R.uniform(-.18,.18); s=(1.12-.42*t**5)*R.uniform(.78,1.08); put(R.choice(LS),Matrix.Translation(q)@Euler((0,0,az)).to_matrix().to_4x4()@Matrix.Translation((0,.012,0))@Euler((up,R.uniform(-.3,.3),0)).to_matrix().to_4x4()@Matrix.Scale(s,4))
SENT=(.5,.25,.125)
JOBS={'baseUnit_0':(baseUnit,0),'baseUnit_1':(baseUnit,1),'baseUnit_2':(baseUnit,2),'sinkUnit_0':(sinkUnit,0),'sinkUnit_1':(sinkUnit,1),'cooker_0':(cooker,0),'cooker_1':(cooker,1),'fridge_0':(fridge,0),'tallUnit_0':(tallUnit,0),'island_0':(island,0),'wallUnit_0':(wallUnit,0),'wallUnit_1':(wallUnit,1),'cookerHood_0':(cookerHood,0),'cookerHood_1':(cookerHood,1),'washer_0':(washer,0),'washer_1':(washer,1),
 'tv_0':(tv,0),'tv_1':(tv,1),'fireplace_0':(fireplace,0),'fireplace_1':(fireplace,1),'toilet_0':(toilet,0),'basin_0':(basin,0),'basin_1':(basin,1),'bath_0':(bath,0),'shower_0':(shower,0),'shower_1':(shower,1),'towelRail_0':(towelRail,0),'towelRail_1':(towelRail,1),'radiator_0':(radiator,0),'bed_0':(bed,0),'bedding_1':(bedding,1),'bedding_2':(bedding,2),'dressMirror_0':(dressMirror,0),'coatStand_0':(coatStand,0),'shelf_0':(shelf,0),'shelf_1':(shelf,1),'stool_0':(stool,0),'bookfill_0':(bookfill,0),'pendant_0':(pendantGlobe,0),'mirror_0':(mirrorFrame,0),'mirror_1':(mirrorFrame,1),'artFrame_0':(artFrame,0),'artFrame_1':(artFrame,1),'clock_0':(clockBody,0),'curtains_0':(curtains,0),'curtains_1':(curtains,1),'plant_0':(plantSnake,0),'plant_1':(plantFig,1)}
BUDGET={'bedding':10500,'curtains':9000,'bed':9000,'toilet':5000,'basin':5000,'bath':5000}
