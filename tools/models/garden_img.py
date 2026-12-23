"""Pictures of the garden for the app: tree line (360 deg), hedge, lawn, shrub, and an interior panorama for reflections."""
import sys; sys.argv=['x','none','64','8','x']
import house; from house import *
r.film_transparent=True; sc.view_settings.view_transform='Standard'; sc.view_settings.look='None'; sc.view_settings.exposure=0; cy.adaptive_threshold=.05
all_=list(sc.objects)
def only(f,extra=()):
    for o in all_: o.hide_render=not(f(o))
def shoot(name,w,h,spp): r.resolution_x,r.resolution_y=w,h; cy.samples=spp; r.filepath=f'{S}/app/{name}.png'; r.image_settings.color_mode='RGBA'; bpy.ops.render.render(write_still=True); print(name,flush=True)
is_=lambda o,*n:any(o.name==x or o.name.startswith(x+'.') for x in n)
sunl=lambda o:o is sun
daylight(A(235),A(42),3.2,.16)
# trees
only(lambda o:is_(o,'tree') or sunl(o)); cam.data.type='PANO'; cam.data.panorama_type='EQUIRECTANGULAR'; cam.data.latitude_min=A(-5); cam.data.latitude_max=A(40); cam.location=(0,0,1.7); cam.rotation_euler=(A(90),0,0); shoot('trees',3072,384,24)
# hedge: one 6 m run, straight on
def clone(name,pos,sc_=1,rz=0): s=next(o for o in all_ if is_(o,name)); o=link(bpy.data.objects.new('c',s.data)); o.matrix_world=T(*pos,rz=rz)@Matrix.Scale(sc_,4); return o
only(sunl); cam.data.type='ORTHO'; cs=[clone('hedge',(x*2.4,400+y,-.0),1.18) for x in range(-2,3) for y in(0,.35)]; cam.data.ortho_scale=6; cam.location=(0,390,.92); cam.rotation_euler=(A(90),0,0); shoot('hedge',1024,336,24); [bpy.data.objects.remove(c) for c in cs]
cs=[clone('bush',(0,400,0),1.3)]; cam.data.ortho_scale=1.5; cam.location=(0,390,.52); shoot('shrub',320,256,32); [bpy.data.objects.remove(c) for c in cs]
# lawn from above
tf=[o for o in all_ if is_(o,'t')][:40]; g=[]
for i in range(-9,10):
    for j in range(-9,10): s=random.choice(tf); o=link(bpy.data.objects.new('c',s.data)); o.matrix_world=T(i*.2+random.uniform(-.05,.05),400+j*.2+random.uniform(-.05,.05),0,rz=random.random()*6); g.append(o)
gp=mesh('gp',[(-5,395,0),(5,395,0),(5,405,0),(-5,405,0)],[(0,1,2,3)],next(o for o in all_ if is_(o,'ground')).data.materials[0]); cam.data.ortho_scale=2; cam.location=(0,400,5); cam.rotation_euler=(0,0,0); shoot('lawn',512,512,32); bpy.data.objects.remove(gp); [bpy.data.objects.remove(c) for c in g]
# reflections: the kitchen-diner seen all round, as light values
r.film_transparent=False
for o in all_: o.hide_render=False
for q,o in LAMPS: q.hide_render=True
daylight(A(112),A(33),5,.6); cam.data.type='PANO'; cam.data.latitude_min=A(-90); cam.data.latitude_max=A(90); cam.location=(.2,2.0,1.45); cam.rotation_euler=(A(90),0,0)
r.resolution_x,r.resolution_y=512,256; cy.samples=96; r.image_settings.file_format='HDR'; r.image_settings.color_mode='RGB'; r.filepath=f'{S}/app/room.hdr'; bpy.ops.render.render(write_still=True); print('ALLDONE')
