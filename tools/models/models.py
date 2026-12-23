"""Lightweight versions of the modelled furniture for the app: one GLB, one node per kind/variant/material."""
import sys; sys.argv=['x']
import lib, furn; from lib import *; import bmesh
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; random.seed(5)
SENT=(.5,.25,.125)
def srgb(c): return '#'+''.join('%02x'%round(255*(12.92*x if x<=.0031308 else 1.055*x**(1/2.4)-.055)) for x in c[:3])
def slot(kind):
    def f(*a,**k):
        c=a[0] if a else None
        if isinstance(c,str): c=hexc(c)
        key='' if c is None else 'tint' if all(abs(x-y)<1e-6 for x,y in zip(c,SENT)) else 'soft' if kind=='fabric' and abs(c[0]-(.5+.4*.45))<.03 and abs(c[1]-.25-.63*.45)<.03 else 'dark' if kind=='paint' and abs(c[0]-.25)<.01 and abs(c[2]-.0625)<.01 else srgb(c)
        if kind=='metal': key='chrome' if c[0]>.8 else 'brass' if c[2]<.3 else 'steel'
        n=f'{kind}|{key}'; return bpy.data.materials.get(n) or bpy.data.materials.new(n)
    return f
for k in('fabric','wood','paint','ceramic','pottery','metal','black','gloss','leafmat'): setattr(lib,k,slot(k)); setattr(furn,k,slot(k))
class FakeN: # one-off materials inside builders (soil)
    def __init__(s,n): s.m=bpy.data.materials.get(n+'|') or bpy.data.materials.new(n+'|')
    def __getattr__(s,k): return lambda *a,**kw: None
furn.N=FakeN; furn.LEAF=(6,4)
osoft=lib.soft
def soft(*a,**k):
    a=list(a); 
    if len(a)>10: a[10]=10
    else: k['nn']=18
    return osoft(*a,**k)
furn.soft=soft
O=dict(furn.OVER); O.pop('rug'); O.update(diningChair=furn.chair,barStool=furn.barstool,cornerSofa=furn.corner_sofa,footstool=furn.footstool,officeChair=furn.office)
JOBS=[('sofa',0,9000),('sofa',1,7500),('sofa',2,7500),('cornerSofa',0,10000),('cornerSofa',1,10000),('armchair',0,6500),('armchair',1,7000),('footstool',0,1800),('footstool',1,2000),('cushion',0,1500),('bed',0,9000),('bed',1,11000),('bed',2,11000),('curtains',0,8000),('curtains',1,8000),('plant',0,7000),('plant',1,9000),('toilet',0,4000),('basin',0,3500),('basin',1,4500),('bath',0,4000),('diningChair',1,2600),('barStool',1,1800),('officeChair',0,4500),('vase',0,1000),('vase',1,1000)]
sc.render.engine='CYCLES'; sc.cycles.samples=48; sc.world=bpy.data.worlds.new('w'); sc.world.light_settings.distance=.45
out=[]; tot=0
for kind,v,budget in JOBS:
    before=set(bpy.data.objects); O[kind](Matrix(),v,SENT); new=[o for o in bpy.data.objects if o not in before]
    dg=bpy.context.evaluated_depsgraph_get(); dg.update(); ms=[]
    for o in new:
        for md in o.modifiers:
            if md.type=='SUBSURF': md.levels=0 if o.name.startswith('soft') or len(o.data.polygons)>400 else 1
            if md.type=='BEVEL': md.segments=2
        if o.type=='CURVE': o.data.bevel_resolution=0 if o.data.bevel_depth<.005 else 2; o.data.resolution_u=5
        if o.name.startswith('duvet'): [o.modifiers.remove(m) for m in list(o.modifiers)]
        if o.name.startswith('curtain'): [o.modifiers.remove(m) for m in list(o.modifiers)]
    dg.update()
    for o in new:
        e=o.evaluated_get(dg); me=bpy.data.meshes.new_from_object(e,depsgraph=dg); me.transform(o.matrix_world); me.calc_loop_triangles(); ms.append([o,me,len(me.loop_triangles)])
    T0=sum(m[2] for m in ms); big=sum(m[2] for m in ms if m[2]>150); ratio=min(1,max(.05,(budget-(T0-big))/max(1,big)))
    parts=[]
    for o,me,n in ms:
        q=link(bpy.data.objects.new('p',me))
        if n>150 and ratio<1 and not o.name.startswith('leaf'):
            d=q.modifiers.new('d','DECIMATE'); d.ratio=ratio; dg=bpy.context.evaluated_depsgraph_get(); m2=bpy.data.meshes.new_from_object(q.evaluated_get(dg),depsgraph=dg); q.modifiers.clear(); q.data=m2; me=m2
        # metre-scale box-projected UVs, turned so wood grain runs along the piece
        for l in list(me.uv_layers): me.uv_layers.remove(l)
        uv=me.uv_layers.new(name='UVMap'); inv=o.matrix_world.inverted(); r3=inv.to_3x3(); co=[inv@x.co for x in me.vertices]; a=np.array([c[:] for c in co]) if co else np.zeros((1,3)); ext=a.max(0)-a.min(0); L=int(np.argmax(ext)); off=random.random()
        for p in me.polygons:
            nn=r3@p.normal; ax=max(range(3),key=lambda i:abs(nn[i])); rest=[i for i in range(3) if i!=ax]
            if L in rest: rest.remove(L); a_,b_=rest[0],L
            else: a_,b_=rest
            for li in p.loop_indices: c=co[me.loops[li].vertex_index]; uv.data[li].uv=(c[a_]+off,c[b_]+off*3)
        parts.append(q)
    for o in new: bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action='DESELECT')
    for q in parts: q.select_set(True)
    bpy.context.view_layer.objects.active=parts[0]; bpy.ops.object.join(); J=parts[0]; me=J.data
    for n in [a.name for a in me.attributes if a.name in('gr','rnd')]: me.attributes.remove(me.attributes[n])
    ca=me.color_attributes.new('Color','BYTE_COLOR','POINT'); me.color_attributes.active_color=ca
    fl=mesh('floor',[(-3,-3,-.002),(3,-3,-.002),(3,3,-.002),(-3,3,-.002)],[(0,1,2,3)]) if kind not in('curtains',) else None
    bpy.ops.object.select_all(action='DESELECT'); J.select_set(True); bpy.context.view_layer.objects.active=J
    for m in me.materials: m.use_nodes=True
    bpy.ops.object.bake(type='AO',target='VERTEX_COLORS')
    if fl: bpy.data.objects.remove(fl)
    # soften: keep the shading gentle, it multiplies the real-time light
    n=len(me.vertices); buf=np.empty(n*4,np.float32); ca.data.foreach_get('color',buf); buf=buf.reshape(-1,4); g=np.clip(buf[:,:1],0,1)
    nb=[[] for _ in range(n)]
    for e in me.edges: a_,b_=e.vertices; nb[a_].append(b_); nb[b_].append(a_)
    for _ in range(2): g=np.array([(g[i,0]*2+sum(g[j,0] for j in nb[i]))/(2+len(nb[i])) for i in range(n)],np.float32)[:,None]
    g=g/max(.5,np.percentile(g,92)); g=np.clip(g,0,1)**.7*.6+.4; buf[:,:3]=g; ca.data.foreach_set('color',buf.ravel())
    J.name=f'{kind}_{v}'; me.name=J.name; me.calc_loop_triangles(); t=len(me.loop_triangles); tot+=t; out.append(J); J.hide_render=True; print(J.name,T0,'->',t,[m.name for m in me.materials],flush=True)
print('total',tot)
bpy.ops.object.select_all(action='DESELECT')
for o in out: o.hide_render=False; o.select_set(True)
bpy.ops.export_scene.gltf(filepath=S+'/app/furniture.glb',export_format='GLB',use_selection=True,export_yup=True,export_apply=False,export_vertex_color='ACTIVE',export_active_vertex_color_when_no_material=True,export_tangents=False,export_animations=False)
print(os.path.getsize(S+'/app/furniture.glb')/1e6,'MB')
