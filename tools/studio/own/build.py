"""build.py <part>/<parts> [names]  -> glb/<name>.glb with box-projected UVs in metres and soft baked contact shading in the vertex colours"""
import sys; av=sys.argv[1:]; sys.argv=['x']; import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import lib, furn; from lib import *; import bmesh, time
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
osoft=lib.soft
def soft(*a,**k):
    a=list(a)
    if len(a)>10: a[10]=16
    else: k['nn']=24
    return osoft(*a,**k)
furn.soft=soft
import pieces; part,parts=map(int,av[0].split('/')); names=(av[1].split(',') if len(av)>1 else list(pieces.JOBS)); names=[n for i,n in enumerate(names) if i%parts==part]
O=os.path.dirname(os.path.abspath(__file__))+'/glb'; os.makedirs(O,exist_ok=True)
sc.render.engine='CYCLES'; sc.cycles.samples=40; sc.render.threads_mode='FIXED'; sc.render.threads=1; sc.world=bpy.data.worlds.new('w'); sc.world.light_settings.distance=.28
NOAO={'glass|','mirror|'}; WALL={'wallUnit','cookerHood','towelRail','radiator','shelf','mirror','artFrame','clock','curtains'}; HANG={'pendant'}
for name in names:
    t0=time.time(); kind=name.split('_')[0]; fn,v=pieces.JOBS[name]; before=set(bpy.data.objects); fn(v); new=[o for o in bpy.data.objects if o not in before]
    for o in new:
        for md in o.modifiers:
            if md.type=='SUBSURF': md.levels=0 if o.name.startswith('soft') or len(o.data.polygons)>400 else 1
            if md.type=='BEVEL': md.segments=2
        if o.type=='CURVE': o.data.bevel_resolution=0 if o.data.bevel_depth<.004 else 1 if o.data.bevel_depth<.007 else 3; o.data.resolution_u=6
        if o.name.startswith(('duvet','curtain')): [o.modifiers.remove(m) for m in list(o.modifiers)]
    dg=bpy.context.evaluated_depsgraph_get(); dg.update(); ms=[]
    for o in new: e=o.evaluated_get(dg); me=bpy.data.meshes.new_from_object(e,depsgraph=dg); me.transform(o.matrix_world); (me.flip_normals() if o.matrix_world.determinant()<0 else None); me.calc_loop_triangles(); ms.append([o,me,len(me.loop_triangles)])
    T0=sum(m[2] for m in ms); budget=pieces.BUDGET.get(kind,10**9); big=sum(m[2] for m in ms if m[2]>150); ratio=min(1,max(.05,(budget-(T0-big))/max(1,big))); parts_=[]
    for o,me,n in ms:
        q=link(bpy.data.objects.new('p',me))
        if n>150 and ratio<1 and not o.name.startswith('leafo'):
            d=q.modifiers.new('d','DECIMATE'); d.ratio=ratio; dg=bpy.context.evaluated_depsgraph_get(); m2=bpy.data.meshes.new_from_object(q.evaluated_get(dg),depsgraph=dg); q.modifiers.clear(); q.data=m2; me=m2
        keep=me.uv_layers.get('leaf')
        if keep: keep.name='UVMap'
        else:
            for l in list(me.uv_layers): me.uv_layers.remove(l)
            uv=me.uv_layers.new(name='UVMap'); inv=o.matrix_world.inverted(); r3=inv.to_3x3(); co=[inv@x.co for x in me.vertices]; a=np.array([c[:] for c in co]) if co else np.zeros((1,3)); ext=a.max(0)-a.min(0); L=int(np.argmax(ext)); off=random.random()
            for p in me.polygons:
                nn=r3@p.normal; ax=max(range(3),key=lambda i:abs(nn[i])); rest=[i for i in range(3) if i!=ax]
                if L in rest: rest.remove(L); a_,b_=rest[0],L
                else: a_,b_=rest
                for li in p.loop_indices: c=co[me.loops[li].vertex_index]; uv.data[li].uv=(c[a_]+off,c[b_]+off*3)
        # inset the big flat faces so contact shading stays in the corners
        bm=bmesh.new(); bm.from_mesh(me); fs=[f for f in bm.faces if f.calc_area()>.012 and min(e.calc_length() for e in f.edges)>.07]
        if fs and not keep and n<400: bmesh.ops.inset_individual(bm,faces=fs,thickness=.016,use_even_offset=True); bm.to_mesh(me)
        bm.free(); parts_.append(q)
    for o in new: bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action='DESELECT'); [q.select_set(True) for q in parts_]; bpy.context.view_layer.objects.active=parts_[0]; bpy.ops.object.join(); J=parts_[0]; me=J.data
    for n in [a.name for a in me.attributes if a.name in('gr','rnd')]: me.attributes.remove(me.attributes[n])
    ca=me.color_attributes.new('Color','BYTE_COLOR','POINT'); me.color_attributes.active_color=ca; fl=[]
    if kind in WALL: fl.append(mesh('w',[(-3,.001,-3),(3,.001,-3),(3,.001,3),(-3,.001,3)],[(0,1,2,3)]))
    elif kind not in HANG: fl.append(mesh('f',[(-3,-3,-.002),(3,-3,-.002),(3,3,-.002),(-3,3,-.002)],[(0,1,2,3)]))
    if kind=='bedding': # the bed it lies on keeps light off it too
        had=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.dirname(O)+f'/../pipe/plain/bed_{v}.glb'); fl+=[x for x in bpy.data.objects if x not in had]
    bpy.ops.object.select_all(action='DESELECT'); J.select_set(True); bpy.context.view_layer.objects.active=J; [setattr(m,'use_nodes',True) for m in me.materials]
    bpy.ops.object.bake(type='AO',target='VERTEX_COLORS'); [bpy.data.objects.remove(x) for x in fl]
    n=len(me.vertices); buf=np.empty(n*4,np.float32); ca.data.foreach_get('color',buf); buf=buf.reshape(-1,4); g=np.clip(buf[:,0],0,1).astype(np.float64); ed=np.empty(len(me.edges)*2,np.int32); me.edges.foreach_get('vertices',ed); ed=ed.reshape(-1,2); deg=np.bincount(ed.ravel(),minlength=n)
    for _ in range(1): s=np.bincount(ed[:,0],g[ed[:,1]],n)+np.bincount(ed[:,1],g[ed[:,0]],n); g=(g*2+s)/(2+deg)
    g=g/max(.5,np.percentile(g,90)); g=np.clip(g,0,1)**.8*(.62 if kind not in('radiator','curtains') else .42); g=g+(1-g.max())
    # book cloth and paper colours travel in the vertex colours
    col=np.ones((n,3)); mi=np.empty(len(me.polygons),np.int32); me.polygons.foreach_get('material_index',mi)
    for k,m in enumerate(me.materials):
        if m.name.startswith('book|'):
            vv=[v_ for p in np.nonzero(mi==k)[0] for v_ in me.polygons[p].vertices]; col[vv]=hexc(m.name[5:]) 
        if m.name in NOAO: vv=[v_ for p in np.nonzero(mi==k)[0] for v_ in me.polygons[p].vertices]; g[vv]=1
    buf[:,:3]=(g[:,None]*col); buf[:,3]=1; ca.data.foreach_set('color',buf.astype(np.float32).ravel())
    bk=[k for k,m in enumerate(me.materials) if m.name.startswith('book|')]
    if bk: me.materials[bk[0]]=bpy.data.materials.get('book|') or bpy.data.materials.new('book|'); mi[np.isin(mi,bk)]=bk[0]; me.polygons.foreach_set('material_index',mi)
    J.name=name; me.name=name; me.calc_loop_triangles(); bpy.ops.object.select_all(action='DESELECT'); J.select_set(True); bpy.context.view_layer.objects.active=J
    bpy.ops.export_scene.gltf(filepath=f'{O}/{name}.glb',export_format='GLB',use_selection=True,export_yup=True,export_apply=False,export_vertex_color='ACTIVE',export_active_vertex_color_when_no_material=True,export_tangents=False,export_animations=False)
    lo=[min(v_.co[i] for v_ in me.vertices) for i in range(3)]; hi=[max(v_.co[i] for v_ in me.vertices) for i in range(3)]
    print('OK',name,T0,'->',len(me.loop_triangles),'box',[round(b-a,2) for a,b in zip(lo,hi)],'z',round(lo[2],3),round(hi[2],3),'y',round(lo[1],2),round(hi[1],2),f'{time.time()-t0:.1f}s',flush=True); bpy.data.objects.remove(J)
