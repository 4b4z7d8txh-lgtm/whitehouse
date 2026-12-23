import bpy, json, base64, math, random, os, sys
import numpy as np
from mathutils import Matrix, Vector, Euler, noise
S=os.path.dirname(os.path.abspath(__file__))
R=Matrix.Rotation(math.pi/2,4,'X')
D=None
def lin(c): return c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4
def hexc(h): h=h.lstrip('#'); return tuple(lin(int(h[i:i+2],16)/255) for i in (0,2,4))
def scale_c(c,k): return tuple(min(1,x*k) for x in c)
def mixc(a,b,t): return tuple(x+(y-x)*t for x,y in zip(a,b))

# ---------------------------------------------------------------- nodes
class N:
    def __init__(s,name):
        s.m=bpy.data.materials.new(name); s.m.use_nodes=True; s.t=s.m.node_tree
        s.p=next(n for n in s.t.nodes if n.type=='BSDF_PRINCIPLED'); s.o=next(n for n in s.t.nodes if n.type=='OUTPUT_MATERIAL')
    def n(s,typ,inp={},**kw):
        n=s.t.nodes.new('ShaderNode'+typ)
        for k,v in kw.items(): setattr(n,k,v)
        for k,v in inp.items(): s.set(n,k,v)
        return n
    def set(s,n,k,v):
        i=n.inputs[k]
        if isinstance(v,bpy.types.NodeSocket): s.t.links.new(v,i)
        elif isinstance(v,(tuple,list)) and i.type=='RGBA' and len(v)==3: i.default_value=(*v,1)
        else: i.default_value=v
    def P(s,**kw):
        for k,v in kw.items(): s.set(s.p,k.replace('_',' '),v)
        return s
    def attr(s,name,f='Vector'): return s.n('Attribute',attribute_name=name).outputs[f]
    def obj(s): return s.n('TexCoord').outputs['Object']
    def math(s,op,a,b=0.,c=None):
        n=s.n('Math',operation=op); s.set(n,0,a); s.set(n,1,b)
        if c is not None: s.set(n,2,c)
        return n.outputs[0]
    def mul(s,v,k): n=s.n('VectorMath',operation='MULTIPLY'); s.set(n,0,v); s.set(n,1,k); return n.outputs[0]
    def noise(s,v,sc,det=3.,ro=.5,dist=0.): return s.n('TexNoise',{'Vector':v,'Scale':sc,'Detail':det,'Roughness':ro,'Distortion':dist}).outputs[0]
    def ramp(s,f,lo,hi,a=0.,b=1.): return s.n('MapRange',{0:f,1:lo,2:hi,3:a,4:b}).outputs[0]
    def mix(s,f,a,b): n=s.n('MixRGB'); s.set(n,0,f); s.set(n,1,a); s.set(n,2,b); return n.outputs[0]
    def bump(s,h,dist,strength=1.,normal=None):
        i={'Height':h,'Distance':dist,'Strength':strength}
        if normal is not None: i['Normal']=normal
        return s.n('Bump',i).outputs[0]
M={}
def cached(f):
    def g(*a,**k):
        key=(f.__name__,a,tuple(k.items()))
        if key not in M: M[key]=f(*a,**k)
        return M[key]
    return g
@cached
def paint(c,rough=.38,bump=.00006):
    n=N('paint'); v=n.obj()
    n.P(Base_Color=c,Roughness=n.ramp(n.noise(v,14.),.3,.7,rough-.04,rough+.05),Normal=n.bump(n.noise(v,260.,1.),bump)); return n.m
@cached
def plaster(c,ceil=False):
    n=N('wall'); v=n.n('NewGeometry').outputs['Position']
    big=n.noise(v,.9,3.); col=n.mix(n.ramp(big,.35,.65),scale_c(c,.965),scale_c(c,1.02))
    b=n.bump(n.noise(v,3.,2.),.0025,.6); b=n.bump(n.noise(v,420.,2.),.00025,.8,b)
    n.P(Base_Color=col,Roughness=.72 if not ceil else .9,Normal=b); n.set(n.p,'Specular IOR Level',.35); return n.m
@cached
def wood(c,rough=.42,varn=.0,contrast=1.):
    n=N('wood'); g=n.attr('gr'); r=n.attr('rnd','Fac')
    a=n.noise(n.mul(g,(.55,5.5,5.5)),1.,2.,.45)
    rings=n.math('SINE',n.math('MULTIPLY',a,62.)); rings=n.ramp(rings,-.6,1.)
    fine=n.noise(n.mul(g,(3.,170.,170.)),1.,4.,.65); mid=n.noise(n.mul(g,(1.1,24.,24.)),1.,3.)
    f=n.math('ADD',n.math('MULTIPLY',rings,.27),n.math('MULTIPLY',n.ramp(fine,.3,.7),.36)); f=n.math('ADD',f,n.math('MULTIPLY',n.ramp(mid,.3,.7),.3))
    dk=mixc(c,scale_c((c[0]*.50,c[1]*.42,c[2]*.35),1),contrast); lt=mixc(c,scale_c(c,1.32),contrast)
    col=n.mix(f,dk,lt)
    col=n.n('HueSaturation',{'Hue':n.ramp(r,0.,1.,.494,.506),'Saturation':n.ramp(r,0.,1.,1.05,.88),'Value':n.ramp(n.math('FRACT',n.math('MULTIPLY',r,7.3)),0.,1.,.8,1.16),'Color':col}).outputs[0]
    pores=n.ramp(fine,.28,.5); 
    n.P(Base_Color=col,Roughness=n.ramp(f,0.,1.,rough+.12,rough-.05),Normal=n.bump(n.math('ADD',pores,n.math('MULTIPLY',rings,.3)),.00025,.7),Coat_Weight=varn,Coat_Roughness=.25); return n.m
@cached
def fabric(c,weave=1.,sheen=.35,trans=0.):
    n=N('fabric'); v=n.obj()
    w=n.noise(n.mul(v,(90.,900.,900.)),1./weave,1.); w2=n.noise(n.mul(v,(900.,900.,90.)),1./weave,1.); w3=n.noise(n.mul(v,(900.,90.,900.)),1./weave,1.)
    t=n.math('MAXIMUM',n.math('MAXIMUM',w,w2),w3); f=n.ramp(t,.45,.72)
    big=n.noise(v,5.,3.)
    col=n.mix(f,scale_c(c,.62),scale_c(c,1.16)); col=n.mix(n.math('MULTIPLY',n.ramp(big,.35,.65),.18),col,scale_c(c,.8))
    n.P(Base_Color=col,Roughness=.92,Sheen_Weight=sheen,Sheen_Roughness=.45,Normal=n.bump(t,.0009*weave,.7)); n.set(n.p,'Specular IOR Level',.2)
    if trans:
        tr=n.n('BsdfTranslucent',{'Color':scale_c(c,.9)}); mx=n.n('MixShader',{0:trans,1:n.p.outputs[0],2:tr.outputs[0]}); n.t.links.new(mx.outputs[0],n.o.inputs[0])
    return n.m
@cached
def carpet(c):
    n=N('carpet'); v=n.n('NewGeometry').outputs['Position']
    a=n.noise(v,170.,3.,.6); b=n.noise(v,2.2,3.)
    vo=n.n('TexVoronoi',{'Vector':v,'Scale':210.}).outputs[0]
    h=n.math('SUBTRACT',a,n.math('MULTIPLY',vo,.7))
    col=n.mix(n.ramp(h,-.1,.45),scale_c(c,.5),scale_c(c,1.12)); col=n.mix(n.math('MULTIPLY',n.ramp(b,.35,.65),.22),col,scale_c(c,.78))
    n.P(Base_Color=col,Roughness=1.,Sheen_Weight=.4,Normal=n.bump(h,.006,.9)); n.set(n.p,'Specular IOR Level',.1); return n.m
@cached
def stone(c,kind='quartz'):
    n=N(kind); v=n.obj() if kind!='trav' else n.attr('gr')
    if kind=='trav':
        r=n.attr('rnd','Fac'); w=n.noise(n.mul(v,(1.4,9.,9.)),1.,5.,.6,.6); p=n.noise(n.mul(v,(35.,110.,110.)),1.,3.)
        col=n.mix(n.ramp(w,.3,.7),scale_c((c[0]*.86,c[1]*.82,c[2]*.75),1),scale_c(c,1.06)); hole=n.ramp(p,.66,.72); col=n.mix(n.math('MULTIPLY',hole,.55),col,scale_c(c,.4))
        col=n.n('HueSaturation',{'Value':n.ramp(r,0.,1.,.92,1.06),'Color':col}).outputs[0]
        n.P(Base_Color=col,Roughness=n.ramp(w,.3,.7,.3,.42),Normal=n.bump(hole,.0008,-.6))
    elif kind=='concrete':
        v=n.n('NewGeometry').outputs['Position']; w=n.noise(v,1.6,6.,.6,.4); p=n.noise(v,60.,4.)
        n.P(Base_Color=n.mix(n.ramp(w,.3,.7),scale_c(c,.76),scale_c(c,1.1)),Roughness=n.ramp(w,.3,.7,.28,.5),Normal=n.bump(p,.0002))
    else:
        v=n.n('NewGeometry').outputs['Position']; w=n.noise(v,1.3,6.,.62,1.4); vein=n.math('ABSOLUTE',n.math('SUBTRACT',w,.5)); vein=n.ramp(vein,0.,.018,1.,0.)
        sp=n.noise(v,420.,2.)
        col=n.mix(n.math('MULTIPLY',vein,.42),n.mix(n.ramp(sp,.3,.7),scale_c(c,.95),scale_c(c,1.03)),(.36,.33,.3)); n.P(Base_Color=col,Roughness=.16)
    return n.m
@cached
def ceramic(c,rough=.06): n=N('ceramic'); n.P(Base_Color=c,Roughness=rough,Coat_Weight=.6,Coat_Roughness=.03); return n.m
@cached
def pottery(c):
    n=N('pottery'); v=n.obj(); b=n.noise(n.mul(v,(6.,6.,60.)),1.,3.); sp=n.noise(v,130.,2.)
    n.P(Base_Color=n.mix(n.ramp(sp,.62,.7),n.mix(n.ramp(b,.3,.7),scale_c(c,.85),scale_c(c,1.08)),scale_c(c,.35)),Roughness=.5,Normal=n.bump(b,.0012,.6)); return n.m
@cached
def metal(c,rough,brushed=False):
    n=N('metal'); n.P(Base_Color=c,Metallic=1.,Roughness=rough)
    if brushed:
        v=n.obj(); f=n.noise(n.mul(v,(2.,900.,900.)),1.,2.); n.P(Roughness=n.ramp(f,.3,.7,rough-.02,rough+.03),Normal=n.bump(f,.000004)); n.set(n.p,'Anisotropic',.5)
    return n.m
CHROME=lambda: metal((.86,.87,.88),.05); BRASS=lambda: metal((.72,.50,.24),.2); STEEL=lambda: metal((.55,.56,.57),.27,True)
@cached
def black(): n=N('black'); n.P(Base_Color=(.018,.017,.016),Roughness=.38,Metallic=.3); return n.m
@cached
def gloss(c=(.006,.006,.007),r=.04): n=N('gloss'); n.P(Base_Color=c,Roughness=r,Coat_Weight=1.); return n.m
@cached
def glass():
    n=N('pane'); bf=n.n('NewGeometry').outputs['Backfacing']; fr=n.n('Fresnel',{'IOR':n.ramp(bf,0.,1.,1.5,1/1.5)}); a=n.n('BsdfTransparent',{'Color':(.965,.985,.975)}); b=n.n('BsdfGlossy',{'Roughness':0.})
    m=n.n('MixShader',{0:fr.outputs[0],1:a.outputs[0],2:b.outputs[0]}); n.t.links.new(m.outputs[0],n.o.inputs[0]); return n.m
@cached
def mirror(): return metal((.93,.94,.94),.0)
@cached
def shade(c,e):
    n=N('shade'); v=n.obj(); w=n.noise(n.mul(v,(500.,500.,50.)),1.,1.)
    d=n.n('BsdfDiffuse',{'Color':n.mix(w,scale_c(c,.8),c)}); t=n.n('BsdfTranslucent',{'Color':scale_c(c,.95)}); m=n.n('MixShader',{0:.5,1:d.outputs[0],2:t.outputs[0]}); n.t.links.new(m.outputs[0],n.o.inputs[0]); return n.m
@cached
def glow(c,s): n=N('glow'); n.P(Base_Color=(0,0,0),Emission_Color=c,Emission_Strength=s); return n.m
@cached
def leafmat(c):
    n=N('leaf'); r=n.n('ObjectInfo').outputs['Random']; q=n.attr('rnd','Fac')
    col=n.mix(q,scale_c(c,.55),scale_c(c,1.35)); n.P(Base_Color=col,Roughness=.38)
    t=n.n('BsdfTranslucent',{'Color':n.mix(q,scale_c((c[0]*1.5,c[1]*1.6,c[2]*.6),.8),scale_c((c[0]*1.8,c[1]*1.9,c[2]*.6),1.))}); m=n.n('MixShader',{0:.3,1:n.p.outputs[0],2:t.outputs[0]}); n.t.links.new(m.outputs[0],n.o.inputs[0]); return n.m
def image_mat(path):
    n=N('art'); i=n.n('TexImage',image=bpy.data.images.load(path)); n.P(Base_Color=i.outputs[0],Roughness=.6,Coat_Weight=.7,Coat_Roughness=.03); return n.m

# ---------------------------------------------------------------- mesh
def link(o): bpy.context.scene.collection.objects.link(o); return o
def mesh(name,v,f,mat=None,mw=None,smooth=False):
    me=bpy.data.meshes.new(name); me.from_pydata([tuple(map(float,x)) for x in v],[],f); me.update()
    o=link(bpy.data.objects.new(name,me)); 
    if mat: me.materials.append(mat)
    if mw is not None: o.matrix_world=mw
    if smooth: me.shade_smooth()
    grain(o); return o
def grain(o,rnd=None,seed=None):
    """Grain coordinates: x along the piece's longest side, random offset per piece."""
    me=o.data; n=len(me.vertices)
    if not n: return
    co=np.empty(n*3,np.float32); me.vertices.foreach_get('co',co); co=co.reshape(-1,3)
    ax=np.argsort(-(co.max(0)-co.min(0))); r=random.random()
    a=me.attributes.get('gr') or me.attributes.new('gr','FLOAT_VECTOR','POINT'); a.data.foreach_set('vector',(co[:,ax]+np.array([r*37,r*91%13,r*53%17])).astype(np.float32).ravel())
    b=me.attributes.get('rnd') or me.attributes.new('rnd','FLOAT','POINT'); b.data.foreach_set('value',np.full(n,r,np.float32))
def bevel(o,w=.003,seg=3,ang=40):
    m=o.modifiers.new('b','BEVEL'); m.width=w; m.segments=seg; m.limit_method='ANGLE'; m.angle_limit=math.radians(ang); m.harden_normals=False
    o.data.shade_smooth(); wn=o.modifiers.new('w','WEIGHTED_NORMAL'); wn.keep_sharp=True; return o
def box(s,p,mat,mw,bv=.003,r=None,name='box'):
    x,y,z=(k/2 for k in s); v=[(a*x,b*y,c*z) for a in(-1,1) for b in(-1,1) for c in(-1,1)]
    f=[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]
    m=mw@Matrix.Translation(p)@(Euler(r).to_matrix().to_4x4() if r else Matrix())
    o=mesh(name,v,f,mat,m); 
    if bv: bevel(o,min(bv,min(s)*.45),3)
    return o
def tube(pts,r,mat,mw,smooth=True,name='tube'):
    c=bpy.data.curves.new(name,'CURVE'); c.dimensions='3D'; c.bevel_depth=r; c.bevel_resolution=6; c.use_fill_caps=True; c.resolution_u=12
    if smooth and len(pts)>2:
        s=c.splines.new('NURBS'); s.points.add(len(pts)-1); s.order_u=3; s.use_endpoint_u=True
    else: s=c.splines.new('POLY'); s.points.add(len(pts)-1)
    for q,p in zip(s.points,pts): q.co=(*p,1)
    c.materials.append(mat); o=link(bpy.data.objects.new(name,c)); o.matrix_world=mw; return o
def loft(rings,mat,mw,seg=72,cap0=True,cap1=True,name='loft',sub=1):
    """rings: (half-x, half-y, z, centre-y, superellipse exponent)"""
    v=[];f=[]
    for hx,hy,z,cy,e in rings:
        for i in range(seg):
            a=2*math.pi*i/seg; c,s=math.cos(a),math.sin(a)
            v.append((math.copysign(abs(c)**(2/e),c)*hx,cy+math.copysign(abs(s)**(2/e),s)*hy,z))
    for k in range(len(rings)-1):
        for i in range(seg): j=(i+1)%seg; f.append((k*seg+i,k*seg+j,(k+1)*seg+j,(k+1)*seg+i))
    if cap0: f.append(tuple(range(seg))[::-1])
    if cap1: f.append(tuple((len(rings)-1)*seg+i for i in range(seg)))
    o=mesh(name,v,f,mat,mw,True)
    if sub: m=o.modifiers.new('s','SUBSURF'); m.levels=m.render_levels=sub
    return o
def ellipse(r,z,cy=0,e=2.,ry=None): return (r,ry or r,z,cy,e)
def lathe(prof,mat,mw,name='lathe',**k): return loft([ellipse(max(r,.0005),z) for r,z in prof],mat,mw,name=name,**k)

SOFT={}
def soft(w,d,h,mat,mw,crown=.03,wr=.006,edge=.35,seed=0,p=5.,nn=46,seam=True,name='soft'):
    """Upholstered cushion: rounded slab with a crowned top, seam line, puckers and slack creases."""
    key=(round(w,3),round(d,3),round(h,3),crown,wr,edge,seed%3,p,nn)
    if key not in SOFT:
        v=[];f=[];sd=seed%3*7.7
        def wrap_pt(u,t,side):
            # u,t in [-1,1] over the panel; profile rounds down to the seam
            e=(1-abs(u)**p)*(1-abs(t)**p); prof=max(e,0)**edge
            cr=(1-u*u)*(1-t*t)
            cx=math.copysign(1-(1-abs(u))**1.0,u); ct=math.copysign(1-(1-abs(t))**1.0,t)
            corner=1-.045*abs(u*t)**3
            X=cx*w/2*corner; Y=ct*d/2*corner
            q=Vector((X*3.1+sd,Y*3.1,side*2.+sd)); k=noise.fractal(q,1.,2.,3)
            edgeN=math.exp(-((1-max(abs(u),abs(t)))/.16)**2)
            al=(Y if abs(u)>abs(t) else X); puck=math.sin(al*75+3*noise.noise(Vector((al*9,sd,side))))*edgeN*wr*.45*min(1,(1-max(abs(u),abs(t)))*18)
            crease=-abs(noise.noise(Vector((X*4.+sd,Y*7.,side*5.))))**.6*wr*1.2*prof
            return (X,Y,side*(h/2*prof+crown*cr*prof)+side*(k*wr*1.3*prof+puck+crease+wr*.5*prof))
        def dist(i): # denser near the edges
            a=2*i/nn-1; return math.copysign(1-(1-abs(a))**1.7,a)
        idx={}
        for side in(1,-1):
            for i in range(nn+1):
                for j in range(nn+1):
                    rim=i in(0,nn) or j in(0,nn)
                    if rim and (i,j,1) in idx: idx[(i,j,side)]=idx[(i,j,1)]; continue
                    idx[(i,j,side)]=len(v); v.append(wrap_pt(dist(i),dist(j),side))
            for i in range(nn):
                for j in range(nn):
                    q=(idx[(i,j,side)],idx[(i+1,j,side)],idx[(i+1,j+1,side)],idx[(i,j+1,side)]); f.append(q if side>0 else q[::-1])
        o=mesh(name,v,f,None,None,True); rim=[v[idx[(i,0,1)]] for i in range(nn+1)]+[v[idx[(nn,j,1)]] for j in range(1,nn+1)]+[v[idx[(i,nn,1)]] for i in range(nn-1,-1,-1)]+[v[idx[(0,j,1)]] for j in range(nn-1,0,-1)]
        SOFT[key]=(o.data,rim); bpy.data.objects.remove(o)
    me,rim=SOFT[key]; me=me.copy(); me.materials.clear(); me.materials.append(mat)
    o=link(bpy.data.objects.new(name,me)); o.matrix_world=mw; m=o.modifiers.new('s','SUBSURF'); m.levels=0; m.render_levels=1
    if seam:
        c=bpy.data.curves.new('pipe','CURVE'); c.dimensions='3D'; c.bevel_depth=.0035; s=c.splines.new('POLY'); s.points.add(len(rim)-1); s.use_cyclic_u=True
        for q,pp in zip(s.points,rim): q.co=(*pp,1)
        c.materials.append(mat); l=link(bpy.data.objects.new('pipe',c)); l.matrix_world=mw
    return o
def T(x,y,z,rx=0,ry=0,rz=0): return Matrix.Translation((x,y,z))@Euler((rx,ry,rz)).to_matrix().to_4x4()
