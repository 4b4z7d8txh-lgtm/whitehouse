"""Bake how much daylight reaches every wall, floor, ceiling and door (greyscale, in the app's own paint atlas layout)."""
import sys; sys.argv=['x']
from lib import *; from PIL import Image
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; D=json.load(open(S+'/house.json')); os.makedirs(S+'/app/raw',exist_ok=True)
f32=lambda s:np.frombuffer(base64.b64decode(s),np.float32)
def mat(c):
    m=bpy.data.materials.new('m'); m.use_nodes=True; p=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED'); p.inputs['Base Color'].default_value=(*c,1); p.inputs['Roughness'].default_value=1; p.inputs['Specular IOR Level'].default_value=0; i=m.node_tree.nodes.new('ShaderNodeTexImage'); m.node_tree.nodes.active=i; return m,i
todo=[]
for e in D['meshes']:
    m=D['mats'][e['m']]
    if e['pid'] or m['type'] in('MeshBasicMaterial','ShaderMaterial') or (m['tr'] and m['op']<.9): continue
    g=D['geos'][e['g']]
    if g['type']=='CircleGeometry': continue
    p=f32(g['p']).reshape(-1,3); i=np.frombuffer(base64.b64decode(g['i']),np.uint32).reshape(-1,3) if g['i'] else np.arange(len(p)).reshape(-1,3); uv=f32(g['u']).reshape(-1,2)
    me=bpy.data.meshes.new('b'); me.from_pydata(p.tolist(),[],i.tolist()); l=me.uv_layers.new(); l.data.foreach_set('uv',uv[i.ravel()].astype(np.float32).ravel())
    o=link(bpy.data.objects.new('b',me)); o.matrix_world=R@Matrix(np.array(e['w']).reshape(4,4).T.tolist()); sid=e['sid']
    col=(.42,.33,.24) if sid and sid.endswith('floor') else (.78,.75,.70); mm,img=mat(col); me.materials.append(mm)
    if sid and (sid.endswith(('-walls','-floor','-ceiling')) or sid in('doors','stairs')):
        # atlas size in metres from the UV density
        a=p[i]; b=uv[i]; A3=np.linalg.norm(np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0]),axis=1).sum(); du=b[:,1]-b[:,0]; dv=b[:,2]-b[:,0]
        # solve width/height separately: |e|^2 = (du*W)^2+(dv*H)^2
        E=np.concatenate([a[:,1]-a[:,0],a[:,2]-a[:,0],a[:,2]-a[:,1]]); Q=np.concatenate([b[:,1]-b[:,0],b[:,2]-b[:,0],b[:,2]-b[:,1]])**2; WH=np.sqrt(np.abs(np.linalg.lstsq(Q,(E**2).sum(1),rcond=None)[0])); todo.append((sid,o,img,WH))
grd=mesh('g',[(-90,-90,-.05),(90,-90,-.05),(90,90,-.05),(-90,90,-.05)],[(0,1,2,3)],mat((.22,.26,.14))[0])
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; next(n for n in w.node_tree.nodes if n.type=='BACKGROUND').inputs[0].default_value=(1,1,1,1)
sc.render.engine='CYCLES'; c=sc.cycles; c.samples=200; c.max_bounces=10; c.diffuse_bounces=9; c.use_adaptive_sampling=False; c.sample_clamp_indirect=4
b=sc.render.bake; b.use_pass_color=False; b.use_pass_direct=True; b.use_pass_indirect=True; b.margin=3; b.margin_type='EXTEND'
import time
for sid,o,node,WH in todo:
    t=time.time(); W_,H_=[max(8,int(round(x*28))) for x in WH]; im=bpy.data.images.new(sid,W_,H_,float_buffer=True,alpha=True); im.colorspace_settings.name='Non-Color'; node.image=im
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o; bpy.ops.object.bake(type='DIFFUSE',use_clear=True)
    a=np.array(im.pixels[:],np.float32).reshape(H_,W_,4)[::-1]; np.save(f'{S}/app/raw/{sid}.npy',a); print(sid,W_,H_,round(float(a[...,0][a[...,3]>.5].mean()),4),round(time.time()-t,1),flush=True)
print('BAKED')
