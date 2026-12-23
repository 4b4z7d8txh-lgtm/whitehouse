from furn import *
import furn, time
args=sys.argv[1:]; views=args[0].split(','); RES=int(args[1]); SPP=int(args[2]); OUT=args[3]
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
random.seed(5)
D=json.load(open(S+'/house.json')); objs={o['id']:o for o in D['objs']}; rooms={r['id']:r for r in D['rooms']}
f32=lambda s:np.frombuffer(base64.b64decode(s),np.float32); u32=lambda s:np.frombuffer(base64.b64decode(s),np.uint32)
LEVEL,CEIL=2.85,2.6
def geo(k):
    g=D['geos'][k]; p=f32(g['p']).reshape(-1,3); i=u32(g['i']).reshape(-1,3) if g['i'] else np.arange(len(p)).reshape(-1,3); uv=f32(g['u']).reshape(-1,2) if g['u'] else None
    return p,i,uv,g
def W(e): return Matrix(np.array(e['w']).reshape(4,4).T.tolist())
def raw(e,mat,bv=.002,weld=True,uv=False,name='part'):
    p,i,u,g=geo(e['g']); me=bpy.data.meshes.new(name); me.from_pydata(p.tolist(),[],i.tolist())
    if uv: l=me.uv_layers.new(); l.data.foreach_set('uv',u[i.ravel()].astype(np.float32).ravel())
    me.materials.append(mat); o=link(bpy.data.objects.new(name,me)); o.matrix_world=R@W(e); 
    if weld:
        import bmesh; b=bmesh.new(); b.from_mesh(me); bmesh.ops.remove_doubles(b,verts=b.verts,dist=1e-5); bmesh.ops.dissolve_limit(b,angle_limit=.01,verts=b.verts,edges=b.edges); b.to_mesh(me); b.free()
    grain(o); me.shade_smooth(); 
    if bv: bevel(o,bv,3,35)
    else:
        m=o.modifiers.new('e','EDGE_SPLIT'); m.split_angle=math.radians(35)
    return o
def material(e):
    m=D['mats'][e['m']]; c=tuple(m['color'][:3]); k=e['kind']; r=m['rough']; me=m['metal']
    if m['tr'] and m['op']<.5: return glass()
    if m.get('img'):
        fn=f"{S}/art{e['variant']}.png"; open(fn,'wb').write(base64.b64decode(m['img'].split(',')[1])); return image_mat(fn)
    if m['map'] and m.get('avg'):
        a=tuple(lin(x/255) for x in m['avg'])
        if r>=.95: return fabric(tuple(round(x,3) for x in a))
        if abs(r-.55)<.01: return stone(hexc('#d9ccb6'),'trav')
        if r==.9: return pottery(a)
        return wood(tuple(round(x,3) for x in a),.4,.15)
    if m['em'] and max(m['em'])>0 and r==1 and m['side']==2:
        return shade(c,0)
    c=tuple(round(x,4) for x in c)
    if me==1: return mirror() if r<.05 else CHROME() if r<.2 else BRASS()
    if me==.9: return STEEL()
    if me==.4: return black()
    if me in(.3,.2): return gloss()
    if r==.25 and m['type']=='MeshStandardMaterial': return stone((.82,.80,.77))
    if m['type']=='MeshPhysicalMaterial': return ceramic(c,max(.06,r*.5)) if r<.45 else pottery(c)
    return paint(c,.36)
# ------------------------------------------------ floors laid board by board
def clip(o,r):
    import bmesh; b=bmesh.new(); b.from_mesh(o.data); g=T_=.06
    for co,no in(((r['x0'],0,0),(-1,0,0)),((r['x1'],0,0),(1,0,0)),((0,-r['z1'],0),(0,-1,0)),((0,-r['z0'],0),(0,1,0))):
        bmesh.ops.bisect_plane(b,geom=b.verts[:]+b.edges[:]+b.faces[:],plane_co=co,plane_no=no,clear_outer=True)
    b.to_mesh(o.data); b.free()
def boards(rect,z,mat,pieces,gap,name):
    """pieces: (cx,cy,length,width,angle)"""
    vs=[];fs=[];gr=[];rn=[]; bv=.0012
    for cx,cy,L,w,a in pieces:
        k=len(vs); r=random.random(); c,s=math.cos(a),math.sin(a); lx,ly=L/2-gap,w/2-gap; off=(r*61,r*97%17,r*31%11)
        for hx,hy,zz in((lx,ly,-bv*1.4),(lx-bv,ly-bv,0)):
            for sx,sy in((-1,-1),(1,-1),(1,1),(-1,1)):
                x,y=sx*hx,sy*hy; vs.append((cx+x*c-y*s,cy+x*s+y*c,z+zz)); gr.append((x+off[0],y+off[1],off[2])); rn.append(r)
        fs+=[(k+4,k+5,k+6,k+7)]+[(k+i,k+(i+1)%4,k+4+(i+1)%4,k+4+i) for i in range(4)]
    me=bpy.data.meshes.new(name); me.from_pydata(vs,[],fs); a=me.attributes.new('gr','FLOAT_VECTOR','POINT'); a.data.foreach_set('vector',np.array(gr,np.float32).ravel()); a=me.attributes.new('rnd','FLOAT','POINT'); a.data.foreach_set('value',np.array(rn,np.float32))
    me.materials.append(mat); o=link(bpy.data.objects.new(name,me)); clip(o,rect)
def under(r,z,c): n=paint(c,.9); x0,x1,y0,y1=r['x0'],r['x1'],-r['z1'],-r['z0']; mesh('sub',[(x0,y0,z),(x1,y0,z),(x1,y1,z),(x0,y1,z)],[(0,1,2,3)],n)
def floor(room):
    z=room['level']*LEVEL; k=room['floor']['kind']; c=hexc(room['floor']['color'])
    if k=='sisal': return False
    if k=='concrete': return False
    for r in room['rects']:
        x0,x1,y0,y1=r['x0'],r['x1'],-r['z1'],-r['z0']; P=[]
        if k=='oak':
            w=.18; rr=random.Random(3); n0=math.floor(y0/w)-1
            for i in range(n0,math.ceil(y1/w)+2):
                rr.seed(i*13+1); x=-6-rr.random()*2
                while x<6: L=rr.choice([1.2,1.5,1.8,2.1]); P.append((x+L/2,(i+.5)*w,L,w,0)); x+=L
            P=[p for p in P if p[0]+p[2]/2>x0 and p[0]-p[2]/2<x1]; boards(r,z,wood(c,.36,.12,.6),P,.0006,'oak')
            under(r,z-.0025,(.05,.03,.02))
        elif k=='herringbone':
            w,L=.09,.45; s2=math.sqrt(.5); n=int(L/w+.5)
            for a in range(-14,15):
                for b in range(-90,91):
                    # block pair in lattice coordinates (rotated 45 deg)
                    ux=a*2*n*0+b*w+a*L*1; uy=b*w-a*L
                    for ang,(px,py) in((0,(L/2,w/2)),(math.pi/2,(L+w/2,L/2-(n-1)*w*0+w*0))):
                        X,Y=ux+px,uy+(py if ang==0 else L/2-(L-w)); wx=(X-Y)*s2; wy=(X+Y)*s2+(y0+y1)/2; P.append((wx+.9,wy,L,w,ang+math.pi/4))
            P=[p for p in P if x0-.4<p[0]<x1+.4 and y0-.4<p[1]<y1+.4]; boards(r,z,wood(c,.36,.12,.6),P,.0005,'herring'); under(r,z-.0025,(.05,.03,.02))
        else:
            w,h=.6,.3
            for j in range(math.floor(y0/h)-1,math.ceil(y1/h)+1):
                for i in range(math.floor(x0/w)-2,math.ceil(x1/w)+2): P.append((i*w+(j%2)*w/2,(j+.5)*h,w,h,0))
            boards(r,z,stone(c,'trav'),P,.0014,'tile'); under(r,z-.0016,(.52,.47,.40))
    return True
# ------------------------------------------------ house shell
TRIM=lambda c:paint(hexc(c),.3)
def split(e,mat,bv):
    # one object per box; a hair of random growth stops overlapping faces from sharing a plane
    import bmesh; p=geo(e['g'])[0]; k=0; rr=random.Random(1)
    while k<len(p):
        q=p[k:k+36]; isbox=len(q)==36 and len(set(map(tuple,q.round(4))))==8; n=36 if isbox else 6; q=p[k:k+n].astype(float); k+=n
        if isbox: c=q.mean(0); d=q-c; q=c+d*(1+rr.uniform(.0003,.0035)/np.linalg.norm(d,axis=1)[:,None])
        me=bpy.data.meshes.new('trim'); me.from_pydata(q.tolist(),[],[(j,j+1,j+2) for j in range(0,n,3)]); b=bmesh.new(); b.from_mesh(me); bmesh.ops.remove_doubles(b,verts=b.verts,dist=1e-4); bmesh.ops.dissolve_limit(b,angle_limit=.01,verts=b.verts,edges=b.edges); b.to_mesh(me); b.free()
        me.materials.append(mat); o=link(bpy.data.objects.new('trim',me)); o.matrix_world=R@W(e); grain(o)
        if isbox: bevel(o,bv)
for e in D['meshes']:
    sid=e['sid']; m=D['mats'][e['m']]
    if sid:
        if sid.endswith('-walls'): raw(e,plaster(hexc(rooms[sid[:-6]]['wall'])),0,False)
        elif sid.endswith('-ceiling'): raw(e,plaster(hexc('#f3f0ea'),True),0,False)
        elif sid.endswith('-floor'):
            rm=rooms[sid[:-6]]
            if not floor(rm): raw(e,carpet(hexc(rm['floor']['color'])) if rm['floor']['kind']=='sisal' else stone(hexc(rm['floor']['color']),'concrete'),0,False)
        else: split(e,wood(hexc('#b08a62'),.36,.12,.7) if sid=='stairs' else paint(hexc('#3f4c4f'),.18) if sid=='front-door' else TRIM({'doors':'#ebe6dc'}.get(sid,'#f1ede5')),.004 if sid=='stairs' else .0025)
    elif not e['pid']:
        if m['type'] in('MeshBasicMaterial','ShaderMaterial'): continue
        t=D['geos'][e['g']]['type']
        if m['op']<.5: raw(e,glass(),0,False)
        elif t in('CircleGeometry','ConeGeometry'): continue
        elif t=='ShapeGeometry':
            n=N('render'); v=n.n('NewGeometry').outputs['Position']; n.P(Base_Color=n.mix(n.ramp(n.noise(v,1.2,5.),.3,.7),(.70,.66,.57),(.80,.765,.68)),Roughness=.95,Normal=n.bump(n.noise(v,110.,3.),.004)); raw(e,n.m,0,False)
        elif t=='BoxGeometry' and m['metal']!=1:
            c=tuple(m['color'][:3])
            if W(e).translation.y>4: raw(e,paint((.82,.80,.76),.4),.01)
            else: raw(e,stone(hexc('#b9b2a6'),'concrete'),.008)
        else: raw(e,BRASS(),.002)
# ------------------------------------------------ furniture
def omat(o):
    q=o['quaternion']; from mathutils import Quaternion
    w=Matrix.Translation(o['position'])@Quaternion((q[3],q[0],q[1],q[2])).to_matrix().to_4x4()@Matrix.Scale(o['scale'],4)
    return R@w@R.inverted()
def key(o): return o['kind']+str(o['variant'])
SHAKER={'baseUnit','sinkUnit','tallUnit','island','wallUnit','wardrobe','cooker'}; done=set()
sofas=[o for o in D['objs'] if o['kind']=='sofa']
own={}
def place(e):
    global done
    if not e['pid']: return
    o=objs[e['pid']]; k=o['kind']
    if k in OVER or (k in('diningChair','barStool') and o['variant']==1):
        if o['id'] in done: return
        done.add(o['id']); mw=omat(o)
        if k=='cushion': mw=Matrix.Translation((0,0,.012))@mw
        (OVER.get(k) or {'diningChair':chair,'barStool':barstool}[k])(mw,o['variant'],tuple(round(x,4) for x in hexc(o.get('color') or D['tints'].get(k) or '#ffffff'))); return
    m=D['mats'][e['m']]; g=D['geos'][e['g']]; par=g['par'] or {}; t=g['type']
    if m['type']=='MeshBasicMaterial': return
    w=W(e)
    if 'inst' in e: # books
        ins=f32(e['inst']).reshape(-1,4,4); ic=f32(e['ic']).reshape(-1,3); rr=random.Random(len(done)+int(ins[0][3][1]*100))
        for a,cc in zip(ins,ic):
            if a[0][0]==0: continue
            mm=R@w@Matrix(a.T.tolist())@R.inverted(); s=mm.to_scale(); rt=mm.translation; base=omat(o)
            th,dp,hh=s.x,s.y,s.z; q=Matrix.Translation(rt)@base.to_quaternion().to_matrix().to_4x4()
            cv=fabric(tuple(round(float(x),3) for x in cc),.6,.1) if rr.random()<.45 else paint(tuple(round(float(x),3) for x in cc),.4)
            for sx in(-1,1): box((.0022,dp,hh),(sx*(th/2-.0011),0,0),cv,q,.0005)
            box((th,.003,hh),(0,-dp/2+.001,0),cv,q,.0012); box((th-.004,dp-.007,hh-.006),(0,.001,-.001),paint((.78,.73,.62),.9),q,0)
            if rr.random()<.7: box((th*.7,.0008,hh*rr.uniform(.05,.2)),(0,-dp/2-.0006,hh*rr.uniform(-.1,.25)),BRASS() if rr.random()<.5 else paint((.8,.77,.7),.6),q,0)
        return
    mt=material(e); s=[par.get('width',0),par.get('height',0),par.get('depth',0)] if t=='BoxGeometry' else None
    if k=='sinkUnit':
        if t=='PlaneGeometry': return
        if s==[.6,.2,.42]:
            loft([(.302,.212,.905,0,16),(.30,.21,.912,0,16),(.285,.195,.908,0,14),(.28,.19,.86,0,12),(.268,.178,.735,0,9),(.24,.15,.725,0,7),(.03,.03,.722,0,2)],STEEL() if o['variant']==0 else ceramic((.86,.855,.84)),omat(o),120,False); lathe([(.04,0),(.04,.003),(.03,.004)],CHROME(),omat(o)@T(0,0,.722),seg=32,sub=0); return
        if s[1:2]==[.78] if s else False: w=w@Matrix.Translation((0,-.12,0))@Matrix.Diagonal((1,.69,1,1))
        if t=='CylinderGeometry':
            if par['height']==.3: tap(omat(o)@T(0,.25,.92),.3,.2)
            return
    if k=='bookcase' and s and s[2]==.01: pass
    if k=='fireplace' and t=='BoxGeometry' and max(m['em'] or [0])>0 and m['emi']>1: fire(omat(o)); return
    if k=='fireplace' and t=='CylinderGeometry': return
    if k=='fireplace' and s==[.9,.85,.2]:
        n=N('hearth'); q=n.obj(); n.P(Base_Color=scale_c((.03,.027,.025),1),Roughness=.9,Normal=n.bump(n.noise(q,40.,4.),.01)); b=omat(o)
        for p,z in(((.9,.02,.85),(0,.10,.425)),((.02,.2,.85),(-.44,0,.425)),((.02,.2,.85),(.44,0,.425)),((.9,.2,.05),(0,0,.83))): box(p,z,n.m,b,.002)
        return
    e2=dict(e,w=np.array(w).T.ravel().tolist())
    if k in SHAKER and s and abs(s[2]-.02)<.001 and s[0]>.35 and s[1]>.12 and mt.name.startswith('paint'):
        oo=raw(e2,mt,.0012); b=omat(o); loc=(b.inverted()@(R@w)).translation; flip=k=='island'
        c=b@T(0,0,0,rz=math.pi) if flip else b; x=-loc.x if flip else loc.x; y=(loc.y if not flip else -loc.y)
        rail=.06 if s[1]>.24 else .035
        for sg in(-1,1):
            box((rail,.009,s[1]),(x+sg*(s[0]-rail)/2,y-.0135,loc.z),mt,c,.0012); box((s[0]-2*rail,.009,rail),(x,y-.0135,loc.z+sg*(s[1]-rail)/2),mt,c,.0012)
        return
    if t=='CylinderGeometry' and m['metal']==1 and par['radiusTop']<=.0141 and par['height']<=.031 and k in('bedside','drawers','wardrobe','sideboard','desk'):
        knob(omat(o)@T(*((omat(o).inverted()@(R@w)).translation+Vector((0,.012,0))))); return
    if k=='tv' and t=='PlaneGeometry': mt=gloss((.004,.004,.005),.09)
    soft_=mt.name.startswith('fabric')
    ob=raw(e2,mt,0 if t in('PlaneGeometry','CircleGeometry','SphereGeometry','TorusGeometry','RingGeometry') or (t=='CylinderGeometry' and par.get('openEnded')) else .004 if s and min(s)>.02 and mt.name.startswith('wood') else .0015, uv=bool(m.get('img')), weld=not m.get('img'))
    if t in('SphereGeometry','TorusGeometry','LatheGeometry') : ob.modifiers.new('s','SUBSURF').render_levels=1
    if soft_: ob.modifiers.new('s','SUBSURF').render_levels=1
for e in D['meshes']:
    col=sc.collection.objects; n0=len(col); place(e); own.setdefault(e['pid'],[]).extend(col[n0:])
# lamp bulbs
LAMPS=[]
B={'pendant':(0,0,-.63),'tableLamp':(0,0,.5),'floorLamp':(0,0,1.42)}
for o in D['objs']:
    if o['kind'] in B:
        l=bpy.data.lights.new('bulb','POINT'); l.color=(1,.77,.52); l.shadow_soft_size=.035; q=link(bpy.data.objects.new('bulb',l)); q.matrix_world=omat(o)@Matrix.Translation(B[o['kind']]); LAMPS.append((q,o))
def props():
    from bpy import ops
    # a few lived-in touches on the living-room table: a stack of books and a bowl
    t=next(o for o in D['objs'] if o['kind']=='coffeeTable'); b=omat(t)
    for i,(w,d,h,c) in enumerate([(.30,.23,.03,'#e7e1d4'),(.26,.2,.024,'#6d7258'),(.22,.17,.02,'#a4644b')]): 
        z=.4205+sum([.03,.024,.02][:i]); q=b@T(-.25,.03,z+h/2,rz=.12*i-.1); cv=paint(hexc(c),.45)
        for sg in(-1,1): box((w,d,.0025),(0,0,sg*(h/2-.00125)),cv,q,.0008)
        box((.003,d,h),(-w/2,0,0),cv,q,.001); box((w-.008,d-.008,h-.005),(.001,0,0),paint((.8,.76,.67),.9),q,0)
    lathe([(.0005,0),(.05,0),(.055,.008),(.12,.05),(.145,.075),(.14,.077),(.112,.054),(.05,.014),(.0005,.012)],pottery(hexc('#d8cbb6')),b@T(.24,-.02,.421))
props()
# ------------------------------------------------ outside
def tri_roof():
    E=5.55; zb=2*LEVEL+.06+.24; H=3.2; n=N('slate'); uvn=n.n('UVMap').outputs[0]
    br=n.n('TexBrick',{'Vector':uvn,'Color1':(.055,.056,.062),'Color2':(.15,.145,.15),'Mortar':(.012,.012,.012),'Scale':1.,'Mortar Size':.004,'Brick Width':.3,'Row Height':.2},offset=.5)
    yy=n.n('SeparateXYZ',{0:uvn}).outputs[1]; saw=n.math('FRACT',n.math('DIVIDE',yy,.2)); nz=n.noise(n.n('NewGeometry').outputs['Position'],9.,5.)
    n.P(Base_Color=n.mix(n.math('MULTIPLY',nz,.5),br.outputs[0],(.13,.125,.11)),Roughness=.62,Normal=n.bump(n.math('SUBTRACT',n.math('MULTIPLY',nz,.25),n.math('ADD',saw,n.math('MULTIPLY',br.outputs[1],.8))),.018,.9))
    c=[(-E,-E,zb),(E,-E,zb),(E,E,zb),(-E,E,zb)]; me=bpy.data.meshes.new('roof'); me.from_pydata(c+[(0,0,zb+H)],[],[(i,(i+1)%4,4) for i in range(4)]); u=me.uv_layers.new(); sl=math.hypot(E,H)
    for i in range(4):
        for k,q in enumerate([(0,0),(2*E,0),(E,sl)]): u.data[i*3+k].uv=q
    me.materials.append(n.m); link(bpy.data.objects.new('roof',me))
    lead=paint((.09,.09,.095),.5)
    for a in c: tube([(a[0],a[1],a[2]+.03),(0,0,zb+H+.03)],.06,lead,Matrix(),False)
    g=paint((.78,.76,.72),.3); q=E+.05
    for a,b in(((-q,-q),(q,-q)),((q,-q),(q,q)),((q,q),(-q,q)),((-q,q),(-q,-q))): tube([(*a,zb-.05),(*b,zb-.05)],.055,g,Matrix(),False)
    for x in(-5.2,5.2): tube([(x,-5.6,zb-.08),(x,-5.38,zb-.35),(x,-5.38,0)],.035,g,Matrix(),False)
    # sills, chimney
    for x,w,z in[(-2.9,2.7,.6),(-2.75,2.6,LEVEL+.85),(3.7,1.5,LEVEL+.85),(.95,.8,LEVEL+1.)]: box((w,.16,.06),(x,-5.33,z-.03),stone(hexc('#cfc8ba'),'concrete'),Matrix(),.006)
    n=N('brick'); br=n.n('TexBrick',{'Vector':n.n('Mapping',{0:n.obj(),2:(math.pi/2,0,0)}).outputs[0],'Color1':(.22,.075,.045),'Color2':(.33,.13,.08),'Mortar':(.35,.32,.28),'Scale':1.,'Mortar Size':.006,'Brick Width':.225,'Row Height':.075}); n.P(Base_Color=br.outputs[0],Roughness=.9,Normal=n.bump(br.outputs[1],.004,-1.)); box((.9,.55,1.7),(-3.3,-.6,zb+2.2),n.m,Matrix(),.004)
    for x in(-3.5,-3.1): lathe([(.13,0),(.11,.05),(.10,.38),(.12,.42),(.10,.43)],pottery(hexc('#a9674f')),T(x,-.6,zb+3.05))
def garden():
    n=N('lawn'); v=n.n('NewGeometry').outputs['Position']; n.P(Base_Color=n.mix(n.noise(v,.6,6.,.65),(.045,.078,.018),(.11,.155,.042)),Roughness=1.); o=mesh('ground',[(-90,-90,-.045),(90,-90,-.045),(90,90,-.045),(-90,90,-.045)],[(0,1,2,3)],n.m)
    rr=random.Random(2); gm=leafmat((.14,.215,.05)); tufts=[]
    for k in range(6):
        vs=[];fs=[];rn=[]
        for _ in range(520):
            x,y=rr.uniform(-.3,.3),rr.uniform(-.3,.3); a=rr.random()*6.28; h=rr.uniform(.025,.055); l=rr.uniform(0,.025); w=.0017; i=len(vs); dx,dy=math.cos(a),math.sin(a); r=rr.random()
            vs+=[(x-dy*w,y+dx*w,0),(x+dy*w,y-dx*w,0),(x+dy*w*.7+dx*l*.4,y-dx*w*.7+dy*l*.4,h*.6),(x-dy*w*.7+dx*l*.4,y+dx*w*.7+dy*l*.4,h*.6),(x+dx*l,y+dy*l,h)]; fs+=[(i,i+1,i+2,i+3),(i+3,i+2,i+4)]; rn+=[r]*5
        me=bpy.data.meshes.new('tuft'); me.from_pydata(vs,[],fs); me.materials.append(gm); a=me.attributes.new('rnd','FLOAT','POINT'); a.data.foreach_set('value',np.array(rn,np.float32)); tufts.append(me)
    for i in range(-32,33):
        for j in range(-32,33):
            x,y=i*.5,j*.5
            if max(abs(x),abs(y))<5.4: continue
            if abs(x-.5)<.85 and -9.4<y<-5: continue
            o=link(bpy.data.objects.new('t',rr.choice(tufts))); o.matrix_world=T(x+rr.uniform(-.08,.08),y+rr.uniform(-.08,.08),-.045,rz=rr.random()*6.28)
    # trees and hedge
    lm=leafmat(hexc('#5d7f3a')); bark=N('bark'); b=bark.noise(bark.mul(bark.obj(),(14.,14.,2.)),1.,5.); bark.P(Base_Color=bark.mix(b,(.03,.022,.016),(.16,.12,.085)),Roughness=1.,Normal=bark.bump(b,.04))
    def leaves(cent,num,size,name):
        L=len(cent); q=np.random.default_rng(3); ci=q.integers(0,L,num); C=np.array([c[:3] for c in cent])[ci]; Rr=np.array([c[3] for c in cent])[ci]; d=q.normal(size=(num,3)); d/=np.linalg.norm(d,axis=1)[:,None]; P=C+d*(Rr*q.uniform(.55,1.08,num))[:,None]
        a=q.normal(size=(num,3)); a/=np.linalg.norm(a,axis=1)[:,None]; bb=np.cross(a,d+.3*q.normal(size=(num,3))); bb/=np.linalg.norm(bb,axis=1)[:,None]; sz=(size*q.uniform(.7,1.3,num))[:,None]
        V=np.stack([P-a*sz,P+bb*sz*.45,P+a*sz,P-bb*sz*.45],1).reshape(-1,3); me=bpy.data.meshes.new(name); me.from_pydata(V.tolist(),[],np.arange(num*4).reshape(-1,4).tolist()); me.materials.append(lm); at=me.attributes.new('rnd','FLOAT','POINT'); at.data.foreach_set('value',np.repeat(q.random(num),4).astype(np.float32)); return me
    trees=[]
    for k in range(3):
        cs=[(rr.gauss(0,1.35),rr.gauss(0,1.35),rr.uniform(3.2,7.2),rr.uniform(.6,1.15)) for _ in range(26)]; me=leaves(cs,60000,.055,f'tree{k}'); c=bpy.data.curves.new('br','CURVE'); c.dimensions='3D'; c.bevel_depth=1.; c.bevel_resolution=3
        for x,y,z,_ in [(0,0,6,0)]+cs[:14]:
            s=c.splines.new('NURBS'); s.points.add(3); z0=rr.uniform(1.4,2.6) if x else 0
            for p,co,rd in zip(s.points,[(0,0,z0),(x*.15,y*.15,z0+(z-z0)*.3),(x*.55,y*.55,z0+(z-z0)*.65),(x,y,z)],[.13 if not x else .05,.10 if not x else .035,.05 if not x else .02,.012]): p.co=(*co,1); p.radius=rd
            s.use_endpoint_u=True
        c.materials.append(bark.m); trees.append((me,c))
    for x,y,s in[(-9,14,1.15),(-3.5,18,1.3),(4,16,1.1),(10,13,1.2),(15,20,1.5),(-15,21,1.5),(1,25,1.6),(-16,6,1.2),(-17,-3,1.3),(-14,-6,1.1),(16,4,1.25),(18,-5,1.4),(13.5,-2,.95),(-10,9,.9),(22,12,1.5),(-23,13,1.6),(9,24,1.6),(-9,26,1.7),(-22,-12,1.4)]:
        k=rr.choice(trees); m=T(x,y,-.05,rz=rr.random()*6)@Matrix.Scale(s,4)
        for d in k: o=link(bpy.data.objects.new('tree',d)); o.matrix_world=m
    hd=leaves([(rr.uniform(-1.5,1.5),rr.uniform(-.25,.25),rr.uniform(.15,1.35),.32) for _ in range(110)],70000,.032,'hedge')
    core=paint((.012,.018,.006),1.)
    for side in range(4):
        for i in range(-4,5):
            p=(i*3,11,0) if side==0 else (13,i*3,0) if side==1 else (-13,i*3,0) if side==2 else (i*3,-20,0)
            o=link(bpy.data.objects.new('hedge',hd)); o.matrix_world=T(*p,rz=0 if side in(0,3) else math.pi/2); box((3.02,.22,1.3),(0,0,.62),core,o.matrix_world,0)
    bush=leaves([(rr.gauss(0,.22),rr.gauss(0,.16),rr.uniform(.12,.5),.18) for _ in range(20)],9000,.024,'bush')
    for x in(-4.8,-4.1,-3.4,-2.6,-1.9,-1.2,1.75,2.4,3.1,3.8,4.6): o=link(bpy.data.objects.new('bush',bush)); o.matrix_world=T(x+rr.uniform(-.1,.1),-5.75,-.05,rz=rr.random()*6)@Matrix.Scale(rr.uniform(.8,1.25),4)
if not all(v.startswith('s-') for v in views): tri_roof(); garden()
# ------------------------------------------------ light, camera, render
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; nt=w.node_tree; bg=next(n for n in nt.nodes if n.type=='BACKGROUND'); sky=nt.nodes.new('ShaderNodeTexSky'); sky.sky_type='MULTIPLE_SCATTERING'; sky.sun_disc=False; nt.links.new(sky.outputs[0],bg.inputs[0])
sl=bpy.data.lights.new('sun','SUN'); sl.angle=math.radians(.6); sun=link(bpy.data.objects.new('sun',sl))
def daylight(az,el,sunp,skyp,col=(1,.93,.82)):
    d=Vector((math.cos(el)*math.cos(az),math.cos(el)*math.sin(az),math.sin(el))); sun.rotation_euler=d.to_track_quat('Z','Y').to_euler(); sl.energy=sunp; sl.color=col
    sky.sun_elevation=el; sky.sun_rotation=math.pi/2-az; bg.inputs[1].default_value=skyp
# window portals
import re
for e in D['meshes']:
    if not e['sid'] and not e['pid'] and D['mats'][e['m']]['type']=='MeshPhysicalMaterial':
        p=D['geos'][e['g']]['par']; l=bpy.data.lights.new('portal','AREA'); l.shape='RECTANGLE'; l.size=p['width']; l.size_y=p['height']; l.cycles.is_portal=True; o=link(bpy.data.objects.new('portal',l)); m=R@W(e); c=m.translation
        n=Vector((-1 if c.x>0 else 1,0,0)) if abs(c.x)>5 else Vector((0,-1 if c.y>0 else 1,0)); q=n.to_track_quat('-Z','Y').to_matrix().to_4x4(); o.matrix_world=Matrix.Translation(c)@q
A=math.radians
# view: camera xyz (z up), target, lens, exposure, (sun azimuth, elevation), sun, sky, lamp watts
V={
 'living':((-1.25,-.85,1.4),(-3.35,-3.7,.72),21,1.3,(A(238),A(30)),5,.6,2),
 'kitchen':((-1.0,.75,1.45),(3.3,3.6,1.0),23,1.55,(A(112),A(33)),5,.6,2),
 'dining':((-.4,.0,1.45),(-3.6,3.4,.8),22,1.5,(A(125),A(30)),5,.6,2),
 'bedroom':((-4.4,-3.95,1.45+LEVEL),(-.6,-2.85,.6+LEVEL),21,1.3,(A(232),A(28)),5,.6,2.5),
 'bathroom':((-.5,1.2,1.45+LEVEL),(.02,4.6,.8+LEVEL),18,2.6,(A(80),A(32)),5,.7,4),
 'hall':((.5,-4.0,1.45),(.62,-.6,1.25),19,1.4,(A(262),A(24)),5,.6,3),
 'bedroom2':((-3.25,.2,1.45+LEVEL),(-2.65,3.9,.7+LEVEL),20,1.85,(A(140),A(30)),5,.6,2.5),
 'exterior':((6.4,-15.6,1.65),(-.2,-4.0,2.9),27,-.2,(A(226),A(33)),4.4,.24,30),
}
cam=bpy.data.objects.new('cam',bpy.data.cameras.new('cam')); link(cam); sc.camera=cam; cam.data.clip_start=.02
r=sc.render; sc.render.engine='CYCLES'; cy=sc.cycles; cy.device='CPU'; cy.samples=SPP; cy.use_adaptive_sampling=True; cy.adaptive_threshold=.02 if SPP>100 else .08; cy.use_denoising=True; cy.denoiser='OPENIMAGEDENOISE'
cy.max_bounces=12; cy.diffuse_bounces=7; cy.glossy_bounces=5; cy.transparent_max_bounces=24; cy.sample_clamp_indirect=8; cy.blur_glossy=.6; cy.caustics_reflective=False; cy.caustics_refractive=False
r.resolution_x=RES; r.resolution_y=int(RES*.625); r.use_persistent_data=True; r.threads_mode='FIXED'; r.threads=4
sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'
print('built',len(sc.objects),round(time.process_time(),1),flush=True)
ST=Vector((0,300,0))
def first(kind,n=0,near=None):
    L=[o for o in D['objs'] if o['kind']==kind]
    if near: L.sort(key=lambda o:(Vector(o['position'])-Vector(near['position'])).length)
    return L[n]
SETS={  # leader, offset, yaw, followers carried with it
 's-sofa':((3.3,.55,30,34),[(first('sofa'),0,0,8,[first('cushion',0),first('cushion',1)]),(first('rug',0),.1,-.75,8,[])]),
 's-armchair':((2.5,.66,30,30),[(first('armchair',0),-.35,0,-22,[]),(first('sideTable'),.55,.25,0,[first('tableLamp')])]),
 's-wingback':((2.5,.66,30,30),[(first('armchair',1),-.3,0,20,[]),(first('plant',0),.65,.35,0,[])]),
 's-bed':((4.0,.6,32,32),[(first('bed',0),0,0,16,[first('bedside',0),first('bedside',1),first('tableLamp',0,first('bedside',0)),first('tableLamp',0,first('bedside',1))])]),
 's-dining':((3.9,.5,33,30),[(first('diningTable'),0,0,24,[o for o in D['objs'] if o['kind']=='diningChair'])]),
 's-storage':((3.6,.85,28,30),[(first('bookcase'),-1.0,.2,10,[]),(first('sideboard'),.55,.2,-4,[first('vase',0,first('sideboard'))])]),
}
def studio(v):
    (dist,tz,lens,_),items=SETS[v]; new=[]
    for lead,x,y,yaw,fol in items:
        inv=omat(lead).inverted(); base=Matrix.Translation(ST+Vector((x,y,0)))@Matrix.Rotation(A(yaw),4,'Z')
        for f in [lead]+fol:
            for o in own[f['id']]: c=o.copy(); link(c); c.matrix_world=base@inv@o.matrix_world; new.append(c)
            if 'Lamp' in f['kind']: l=bpy.data.lights.new('b','POINT'); l.energy=5; l.color=(1,.77,.52); l.shadow_soft_size=.04; c=link(bpy.data.objects.new('b',l)); c.matrix_world=base@inv@omat(f)@T(0,0,.5); new.append(c)
    # seamless paper sweep
    pr=[(-7,0)]+[(3.2-0*k+1.2*math.sin(k/14*math.pi/2),1.2-1.2*math.cos(k/14*math.pi/2)) for k in range(15)]+[(4.4,8)]
    vs=[(x,y,z) for y,z in pr for x in(-14,14)]; o=mesh('sweep',vs,[(2*i,2*i+1,2*i+3,2*i+2) for i in range(len(pr)-1)],paint((.60,.565,.51),.8,0.),Matrix.Translation(ST),True); new.append(o)
    for p,sz,e,cl in(((-3.6,-2.2,3.2),2.4,190,(1,.95,.88)),((3.8,-3.,2.4),3.2,48,(.9,.95,1)),((.5,.8,4.6),2.6,80,(1,1,1))):
        l=bpy.data.lights.new('box','AREA'); l.size=sz; l.energy=e; l.color=cl; c=link(bpy.data.objects.new('box',l)); c.matrix_world=Matrix.Translation(ST+Vector(p))@(Vector((0,0,.5))-Vector(p)).to_track_quat('-Z','Y').to_matrix().to_4x4(); new.append(c)
    cam.location=ST+Vector((dist*.10,-dist,1.25)); d=ST+Vector((0,0,tz))-cam.location; cam.rotation_euler=d.to_track_quat('-Z','Y').to_euler(); cam.data.lens=lens; cam.data.shift_y=0
    sl.energy=0; bg.inputs[1].default_value=.02; sc.view_settings.exposure=.35
    for q,_ in LAMPS: q.hide_render=True
    return new
if __name__=='__main__':
    for v in views:
        if v.startswith('s-'):
            t0=time.time(); new=studio(v); r.filepath=f'{OUT}-{v}.png'; bpy.ops.render.render(write_still=True); [bpy.data.objects.remove(o) for o in new]; print(v,round(time.time()-t0,1),'s',flush=True); continue
        t0=time.time(); p,t,lens,ex,(az,el),sp,sk,lw=V[v]; cam.location=p; d=Vector(t)-Vector(p); cam.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
        # keep verticals upright: level the camera and shift the frame instead
        flat=Vector((d.x,d.y,0)); cam.rotation_euler=flat.to_track_quat('-Z','Y').to_euler(); cam.data.lens=lens; cam.data.shift_y=max(-.3,min(.3,(d.z/flat.length)*lens/36))
        daylight(az,el,sp,sk); lvl=p[2]>LEVEL
        for q,o in LAMPS: near=((q.matrix_world.translation-Vector(p)).length<7 and (q.matrix_world.translation.z>LEVEL)==lvl) or v=='exterior'; q.hide_render=not near; q.data.energy=lw
        vs_=sc.view_settings; vs_.use_white_balance=True; vs_.white_balance_temperature={'kitchen':8200,'dining':7600,'bathroom':7000,'bedroom2':7000}.get(v,6500); sc.view_settings.exposure=ex; r.filepath=f'{OUT}-{v}.png'; bpy.ops.render.render(write_still=True); print(v,round(time.time()-t0,1),'s',flush=True)
