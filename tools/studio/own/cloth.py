"""cloth.py <1|2> [frames]   a duvet dropped on the double (1) or king (2) bed and left to settle.
Writes cloth/bed<n>_duvet.npz (points, faces, cloth coordinates in metres); dress.py makes the bedding from it."""
import bpy, bmesh, sys, os, math, time, numpy as np
from mathutils import noise, Vector
a=sys.argv[1:]; K=int(a[0]); FR=int(a[1]) if len(a)>1 else 70; H=os.path.dirname(os.path.abspath(__file__)); t0=time.time()
# mattress half width, its top, the rail's half width and top, foot of the mattress, foot of the rail, where the pillows end (all metres; the head is at +y)
MW,MT,RW,RT,FT,FR_,PL=[None,(.640,.497,.725,.290,.955,1.050,-.50),(.735,.560,.800,.392,.985,1.075,-.47)][K]
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; sc.frame_end=400; sc.render.fps=24
def obj(n,v,f): m=bpy.data.meshes.new(n); m.from_pydata(v,[],f); o=bpy.data.objects.new(n,m); sc.collection.objects.link(o); return o
def solid(o,out=.006,fric=18.):
    o.modifiers.new('c','COLLISION'); c=o.collision; c.thickness_outer=out; c.thickness_inner=.05; c.cloth_friction=fric; c.damping=.6; return o
def block(n,x,y0,y1,z0,z1,r):
    o=obj(n,[(sx*x,y,z) for sx in(-1,1) for y in(y0,y1) for z in(z0,z1)],[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]); m=o.modifiers.new('b','BEVEL'); m.width=r; m.segments=5
    s=o.modifiers.new('s','SUBSURF'); s.subdivision_type='SIMPLE'; s.levels=2; return o
def bake_mesh(o):
    dg=bpy.context.evaluated_depsgraph_get(); m=bpy.data.meshes.new_from_object(o.evaluated_get(dg),depsgraph=dg); o.modifiers.clear(); o.data=m; return o
bed=[solid(bake_mesh(block('mattress',MW,-FT,.98,.10,MT,.045))),solid(bake_mesh(block('rail',RW,-FR_,1.0,.05,RT,.02)))]
def sheet(n,x,y0,y1,z,cell,seed,thick=0.,amp=.012):
    """A cloth of half width x from y0 (foot side) to y1, hung above the bed; with a thickness it is a closed bag."""
    nx=int(round(2*x/cell)); ny=int(round((y1-y0)/cell)); V=[];U=[];F=[]; layers=[1,-1] if thick else [1]
    for s in layers:
        for j in range(ny+1):
            for i in range(nx+1):
                px=-x+2*x*i/nx; py=y0+(y1-y0)*j/ny; e=min(i,nx-i,j,ny-j)*cell; puff=thick/2*min(1,e/.05)**.5 if thick else 0
                w=amp*noise.fractal(Vector((px*2.1,py*2.1,seed)),.8,2.,3); V.append((px,py,z+w+s*puff)); U.append((px,py))
    N=(nx+1)*(ny+1)
    for k,s in enumerate(layers):
        for j in range(ny):
            for i in range(nx): q=[k*N+j*(nx+1)+i,k*N+j*(nx+1)+i+1,k*N+(j+1)*(nx+1)+i+1,k*N+(j+1)*(nx+1)+i]; F.append(q if s>0 else q[::-1])
    o=obj(n,V,F); uv=o.data.uv_layers.new(name='leaf')
    for l in o.data.loops: uv.data[l.index].uv=U[l.vertex_index]
    if thick:
        bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5); bm.to_mesh(o.data); bm.free()
    return o
def drop(o,frames,mass,stiff,bend,press=0.,grow=.0,air=1.,selfd=.006,q=7):
    m=o.modifiers.new('cloth','CLOTH'); s=m.settings; s.quality=q; s.mass=mass; s.air_damping=air; s.tension_stiffness=s.compression_stiffness=stiff; s.shear_stiffness=stiff*.35; s.bending_stiffness=bend; s.tension_damping=s.compression_damping=8; s.shear_damping=6; s.bending_damping=1.5
    if press: s.use_pressure=True; s.uniform_pressure_force=press; s.use_pressure_volume=False
    s.shrink_min=-grow; c=m.collision_settings; c.use_collision=True; c.collision_quality=4; c.distance_min=.005; c.use_self_collision=True; c.self_distance_min=selfd; c.self_friction=8; m.point_cache.frame_start=1; m.point_cache.frame_end=frames+5
    for f in range(1,frames+1): sc.frame_set(f)
    bake_mesh(o); sc.frame_set(1); v=np.array([p.co[:] for p in o.data.vertices]); print(o.name,len(v),'points','z',v[:,2].min().round(3),v[:,2].max().round(3),'x',v[:,0].min().round(3),v[:,0].max().round(3),'y',v[:,1].min().round(3),v[:,1].max().round(3),f'{time.time()-t0:.0f}s',flush=True); return o
def save(o,n):
    m=o.data; m.calc_loop_triangles(); uv=np.zeros((len(m.vertices),2)); L=m.uv_layers['leaf'].data
    for l in m.loops: uv[l.vertex_index]=L[l.index].uv[:]
    np.savez_compressed(f'{H}/cloth/bed{K}_{n}.npz',v=np.array([p.co[:] for p in m.vertices],np.float32),f=np.array([p.vertices[:] for p in m.polygons],np.int32),uv=uv.astype(np.float32))
# y runs towards the head, so the foot end is negative
top=-PL+.02
d=sheet('duvet',MW+.235,-FT-.20,top,MT+.10,.022,3+K,.055); drop(d,FR,.55,18.,1.2,2.2,.045,1.5); save(d,'duvet')
print('done',f'{time.time()-t0:.0f}s')
