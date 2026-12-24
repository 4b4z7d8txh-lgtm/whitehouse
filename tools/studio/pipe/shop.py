"""shop.py <outdir> <px> <samples> <threads> key ...   product photo of each catalogue style, assembled as the app does; transparent, with a soft floor or wall shadow"""
import bpy, sys, math, os, time, json
from mathutils import Vector, Matrix
from bpy_extras.object_utils import world_to_camera_view as W2C
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/'; TEX=R+'tex/'
a=sys.argv[1:]; out,px,spp,th=a[0],int(a[1]),int(a[2]),int(a[3]); os.makedirs(out,exist_ok=True)
SPEC=json.load(open(R+'pipe/spec.json'))   # key: {files:[[path,z]],tint,mount,flip,extra}
def lin(h): h=h.lstrip('#'); f=lambda c:c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4; return tuple(f(int(h[i:i+2],16)/255) for i in(0,2,4))
def shade(h,k):
    c=[int(h.lstrip('#')[i:i+2],16) for i in(0,2,4)]; c=[x+(255-x)*k if k>0 else x*(1+k) for x in c]; return '#%02x%02x%02x'%tuple(int(round(x)) for x in c)
def recolour(m,tint,glow,painted):
    t=m.node_tree; N=t.nodes; L=t.links; p=next(n for n in N if n.type=='BSDF_PRINCIPLED')
    def tex(sock):
        s=sock; seen=0
        while s.is_linked and seen<8:
            n=s.links[0].from_node
            if n.type=='TEX_IMAGE': return n
            s=next(i for i in n.inputs if i.is_linked); seen+=1
    bt=tex(p.inputs['Base Color']); rt=tex(p.inputs['Roughness'])
    if not bt or not rt: return
    sep=N.new('ShaderNodeSeparateColor'); L.new(rt.outputs[0],sep.inputs[0]); src=bt.outputs[0]
    mr=N.new('ShaderNodeMapRange'); mr.inputs[1].default_value=.2; mr.inputs[2].default_value=.4; L.new(sep.outputs[0],mr.inputs[0])
    if painted:
        bw=N.new('ShaderNodeRGBToBW'); L.new(src,bw.inputs[0]); r=N.new('ShaderNodeMapRange'); r.inputs[1].default_value=.27; r.inputs[2].default_value=.5; r.inputs[3].default_value=.27; r.inputs[4].default_value=.5; L.new(bw.outputs[0],r.inputs[0]); src=r.outputs[0]
    mul=N.new('ShaderNodeMix'); mul.data_type='RGBA'; mul.blend_type='MULTIPLY'; mul.inputs[0].default_value=1; mul.clamp_result=False; L.new(src,mul.inputs[6]); c=lin(tint); mul.inputs[7].default_value=(c[0]*2,c[1]*2,c[2]*2,1)
    mx=N.new('ShaderNodeMix'); mx.data_type='RGBA'; L.new(mr.outputs[0],mx.inputs[0]); L.new(bt.outputs[0],mx.inputs[6]); L.new(mul.outputs[2],mx.inputs[7]); L.new(mx.outputs[2],p.inputs['Base Color'])
    if glow:
        g=N.new('ShaderNodeMapRange'); g.inputs[1].default_value=.7; g.inputs[2].default_value=.9; L.new(sep.outputs[0],g.inputs[0]); mm=N.new('ShaderNodeMath'); mm.operation='MULTIPLY'; mm.inputs[1].default_value=.4; L.new(g.outputs[0],mm.inputs[0]); L.new(mm.outputs[0],p.inputs['Emission Strength']); p.inputs['Emission Color'].default_value=(1,.8,.55,1)
KIND={'paint':(.42,0),'stone':(.2,0),'metal':(.2,1),'black':(.42,0),'gloss':(.06,0),'glass':(.02,0),'ceramic':(.1,0),'wood':(.5,0),'fabric':(.95,0),'body':(.3,0),'mirror':(.02,1),'book':(.75,0),'leaf':(.42,0),'soil':(1,0),'ember':(.9,0),'screen':(.3,0),'mount':(.95,0),'pottery':(.6,0),'shade':(.5,0)}
TONE={'quartz':'#f1eee8','trav':'#d8cbb4','slate':'#3c3d3f','chrome':'#e6e9eb','brass':'#c69c5c','steel':'#c3c6c8','iron':'#2a2928','opal':'#f7f1e6'}
PIC={'wood':('wood',(2,1),2),'quartz':('quartz',(1/2.4,1/2.4),2),'trav':('quartz',(1/2.4,1/2.4),2),'slate':('concrete',(1/3.2,1/3.2),2),'fabric':('linen',(1/.96,1/.96),2),'fig':('fig',(1,1),1),'snake':('snake',(1,1),1)}
imgs={}
def pic(n,srgb=True):
    im=bpy.data.images.load(TEX+n,check_existing=True); im.colorspace_settings.name='sRGB' if srgb else 'Non-Color'; return im
def slot(m,tint,spec):
    n=m.name; k,_,t=n.partition('|'); t=t[:7] if t.startswith('#') else t.split('.')[0]; k=k.split('.')[0]; r,me=KIND.get(k,(.5,0))
    if k=='metal': r={'brass':.24,'chrome':.07,'steel':.3,'iron':.5}.get(t,.2); me=.55 if t=='iron' else 1
    if k=='gloss': r={'soft':.22,'tv':.1}.get(t,.05)
    c=tint if t=='tint' else shade(tint,.42) if t=='soft' else shade(tint,-.55) if t=='dark' else t if t.startswith('#') else TONE.get(t) or {'black':'#1f1e1c','gloss':'#0d0e0f','soil':'#33281f','ember':'#1b1613','mirror':'#e9eef0','mount':'#f3efe7','screen':'#0b0d0d'}.get(k,'#ffffff')
    if k=='body': c,r,me=spec.get('body')
    m.use_nodes=True; T=m.node_tree; T.nodes.clear(); N=T.nodes; L=T.links; o=N.new('ShaderNodeOutputMaterial'); p=N.new('ShaderNodeBsdfPrincipled'); L.new(p.outputs[0],o.inputs[0]); p.inputs['Roughness'].default_value=r; p.inputs['Metallic'].default_value=me; m.use_backface_culling=False
    q=PIC.get(t) or PIC.get(k); base=None
    if q and os.path.exists(TEX+q[0]+'_c.png'):
        uv=N.new('ShaderNodeUVMap'); mp=N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(*q[1],1); L.new(uv.outputs[0],mp.inputs[0]); im=N.new('ShaderNodeTexImage'); im.image=pic(q[0]+'_c.png'); L.new(mp.outputs[0],im.inputs[0]); base=im.outputs[0]; mu=N.new('ShaderNodeMix'); mu.data_type='RGBA'; mu.blend_type='MULTIPLY'; mu.inputs[0].default_value=1; mu.clamp_result=False; col=lin(c) if q[2]==2 else (1,1,1); mu.inputs[7].default_value=(*[x*q[2] for x in col],1); L.new(base,mu.inputs[6]); base=mu.outputs[2]
        if os.path.exists(TEX+q[0]+'_n.png'):
            ni=N.new('ShaderNodeTexImage'); ni.image=pic(q[0]+'_n.png',False); L.new(mp.outputs[0],ni.inputs[0]); s=N.new('ShaderNodeSeparateColor'); L.new(ni.outputs[0],s.inputs[0]); cb=N.new('ShaderNodeCombineColor'); L.new(s.outputs[0],cb.inputs[0]); L.new(s.outputs[1],cb.inputs[1]); cb.inputs[2].default_value=1; nm=N.new('ShaderNodeNormalMap'); nm.inputs[0].default_value=.6; L.new(cb.outputs[0],nm.inputs[1]); L.new(nm.outputs[0],p.inputs['Normal'])
    v=N.new('ShaderNodeVertexColor'); v.layer_name='Color'; mx=N.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=1; mx.inputs[6].default_value=(*lin(c),1); base and L.new(base,mx.inputs[6]); L.new(v.outputs[0],mx.inputs[7]); L.new(mx.outputs[2],p.inputs['Base Color'])
    if k=='glass': p.inputs['Transmission Weight'].default_value=1; p.inputs['IOR'].default_value=1.12; p.inputs['Base Color'].default_value=(.95,.97,.96,1); [L.remove(l) for l in p.inputs['Base Color'].links]
    if k=='shade': p.inputs['Emission Color'].default_value=(1,.88,.7,1); p.inputs['Emission Strength'].default_value=.25
    if k=='ember': # charred on top, glowing underneath and in a few cracks
        g=N.new('ShaderNodeNewGeometry'); xyz=N.new('ShaderNodeSeparateXYZ'); L.new(g.outputs['Normal'],xyz.inputs[0]); un=N.new('ShaderNodeMapRange'); un.interpolation_type='SMOOTHSTEP'; un.inputs[1].default_value=.35; un.inputs[2].default_value=-.6; L.new(xyz.outputs[2],un.inputs[0])
        f1=N.new('ShaderNodeTexNoise'); f1.inputs['Scale'].default_value=38; f1.inputs['Detail'].default_value=3; ab=N.new('ShaderNodeMath'); ab.operation='COMPARE'; ab.inputs[1].default_value=.5; ab.inputs[2].default_value=.022; L.new(f1.outputs[0],ab.inputs[0]); f2=N.new('ShaderNodeTexNoise'); f2.inputs['Scale'].default_value=11; ar=N.new('ShaderNodeMapRange'); ar.interpolation_type='SMOOTHSTEP'; ar.inputs[1].default_value=.42; ar.inputs[2].default_value=.62; L.new(f2.outputs[0],ar.inputs[0])
        cr=N.new('ShaderNodeMath'); cr.operation='MULTIPLY'; L.new(ab.outputs[0],cr.inputs[0]); L.new(ar.outputs[0],cr.inputs[1]); s1=N.new('ShaderNodeMath'); s1.operation='ADD'; L.new(cr.outputs[0],s1.inputs[0]); L.new(un.outputs[0],s1.inputs[1]); s2=N.new('ShaderNodeMath'); s2.operation='MULTIPLY'; s2.inputs[1].default_value=2.2; L.new(s1.outputs[0],s2.inputs[0]); L.new(s2.outputs[0],p.inputs['Emission Strength']); p.inputs['Emission Color'].default_value=(1,.2,.025,1)
    if k=='screen': p.inputs['Emission Color'].default_value=(.75,.93,.9,1); p.inputs['Emission Strength'].default_value=.4
def sheet(name,w,h,img,uv=(0,0,1,1),tint=None,flat=False,round_=False,relief=None):
    """A picture on a flat sheet: a print facing -y, or a rug lying on the floor."""
    if round_:
        n=96; vs=[(w/2*math.cos(2*math.pi*i/n),w/2*math.sin(2*math.pi*i/n),0) for i in range(n)]; fs=[tuple(range(n))]
    else: vs=[(-w/2,-h/2,0),(w/2,-h/2,0),(w/2,h/2,0),(-w/2,h/2,0)]; fs=[(0,1,2,3)]
    me=bpy.data.meshes.new(name); me.from_pydata(vs,[],fs); ul=me.uv_layers.new(name='UVMap')
    for l in me.loops: x,y,_=vs[l.vertex_index]; ul.data[l.index].uv=(uv[0]+(x/w+.5)*(uv[2]-uv[0]),uv[1]+(y/h+.5)*(uv[3]-uv[1]))
    o=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(o); m=bpy.data.materials.new('zz'); m.use_nodes=True; T=m.node_tree; p=T.nodes['Principled BSDF']; p.inputs['Roughness'].default_value=.95; im=T.nodes.new('ShaderNodeTexImage'); im.image=pic(img); s=im.outputs[0]
    if tint: mu=T.nodes.new('ShaderNodeMix'); mu.data_type='RGBA'; mu.blend_type='MULTIPLY'; mu.inputs[0].default_value=1; mu.clamp_result=False; mu.inputs[7].default_value=(*[x*2 for x in lin(tint)],1); T.links.new(s,mu.inputs[6]); s=mu.outputs[2]
    T.links.new(s,p.inputs['Base Color']); me.materials.append(m); return o
for key in a[4:]:
    t0=time.time(); S=SPEC[key]; tint=S.get('tint') or '#ffffff'; mount=S['mount']; kind=key.split('_')[0]
    bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.device='CPU'; s.cycles.samples=spp; s.cycles.use_denoising=True; s.cycles.max_bounces=7; s.render.threads_mode='FIXED'; s.render.threads=th
    s.render.resolution_x=s.render.resolution_y=px; s.view_settings.view_transform='Khronos PBR Neutral'; s.view_settings.exposure=-.2; s.render.film_transparent=True; s.render.image_settings.color_mode='RGBA'
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.96,.96,.95,1); w.node_tree.nodes['Background'].inputs[1].default_value=.75
    for path,z in S['files']:
        before=set(s.objects); bpy.ops.import_scene.gltf(filepath=path); new=[o for o in s.objects if o not in before]
        for o in new:
            if o.parent is None: o.matrix_world=Matrix.Translation((0,0,z))@o.matrix_world
        for m in {m for o in new if o.type=='MESH' for m in o.data.materials if m}:
            if m.name.startswith('real'): recolour(m,S.get('fixed') or tint,S.get('glow'),S.get('painted') and 'bookcase' in path)
            elif '|' in m.name: slot(m,tint,S)
    x=S.get('extra')
    if x=='print':
        v=int(key.split('_')[1]); o=sheet('print',.436,.576,'art_c.png',((v%3)/3+.002,1-(v//3+1)/2+.002,(v%3+1)/3-.002,1-(v//3)/2-.002)); o.rotation_euler=(math.pi/2,0,0); o.location=(0,-.0146,0)
    elif x=='rug':
        v=int(key.split('_')[1]); W,H=[(1.9,1.9),(2.3,1.6),(.8,2.6)][v]; o=sheet('rug',W,H,f'rug{v}_c.png',tint=tint,round_=v==0); o.location=(0,0,.014); so=o.modifiers.new('s','SOLIDIFY'); so.thickness=.014
    elif x in('glass0','glass1'):
        if x=='glass0': bpy.ops.mesh.primitive_circle_add(vertices=96,radius=.39,fill_type='NGON')
        else: bpy.ops.mesh.primitive_plane_add(size=1); bpy.context.object.scale=(.54,1.24,1)
        o=bpy.context.object; o.rotation_euler=(math.pi/2,0,0); o.location=(0,-.012 if x=='glass0' else -.022,0); m=bpy.data.materials.new('g'); m.use_nodes=True; p=m.node_tree.nodes['Principled BSDF']; p.inputs['Metallic'].default_value=1; p.inputs['Roughness'].default_value=.03; p.inputs['Base Color'].default_value=(.8,.83,.84,1); o.data.materials.append(m)
    elif x=='hands':
        m=bpy.data.materials.new('h'); m.use_nodes=True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.012,.012,.012,1)
        for wd,ln,ang,y in((.009,.115,-math.pi*2*(10+9/60)/12,-.027),(.006,.165,-math.pi*2*9/60,-.0305)): bpy.ops.mesh.primitive_cube_add(size=1); o=bpy.context.object; o.scale=(wd,.002,ln); o.data.transform(Matrix.Translation((0,0,.5-.02/ln))); o.rotation_euler=(0,-ang,0); o.location=(0,y,0); o.data.materials.append(m)
    bpy.context.view_layer.update()
    if S.get('flip'):
        for o in s.objects:
            if o.parent is None: o.matrix_world=Matrix.Scale(-1,4,(1,0,0))@o.matrix_world
        bpy.context.view_layer.update()
    ms=[o for o in s.objects if o.type=='MESH']; pts=[o.matrix_world@v.co for o in ms for v in o.data.vertices]
    lo=Vector([min(p[i] for p in pts) for i in range(3)]); hi=Vector([max(p[i] for p in pts) for i in range(3)]); c=(lo+hi)/2; r=(hi-lo).length/2
    if mount!='ceiling':
        wall=mount=='wall'; bpy.ops.mesh.primitive_plane_add(size=60,location=(0,.002,0) if wall else (0,0,lo.z-.001),rotation=(math.pi/2,0,0) if wall else (0,0,0)); f=bpy.context.object; m=bpy.data.materials.new('f'); m.use_nodes=True; pr=m.node_tree.nodes['Principled BSDF']; pr.inputs['Base Color'].default_value=(.86,.85,.83,1); f.data.materials.append(m); f.is_shadow_catcher=True
    K=bpy.data.lights.new('k','AREA'); K.energy=190*r*r; K.size=3.4*r; ko=bpy.data.objects.new('k',K); s.collection.objects.link(ko); ko.location=c+Vector((-2.5,-2.2,3.2))*r; ko.rotation_euler=(c-ko.location).to_track_quat('-Z','Y').to_euler()
    F=bpy.data.lights.new('f','AREA'); F.energy=70*r*r; F.size=3.4*r; fo=bpy.data.objects.new('f',F); s.collection.objects.link(fo); fo.location=c+Vector((3,-2.4,1))*r; fo.rotation_euler=(c-fo.location).to_track_quat('-Z','Y').to_euler()
    cam=bpy.data.cameras.new('c'); cam.lens=70; co=bpy.data.objects.new('c',cam); s.collection.objects.link(co); s.camera=co
    d=Vector((.0,-1,1.5) if kind=='rug' else (.42,-1,.12) if mount=='wall' else (.4,-1,-.22) if mount=='ceiling' else (.62,-1,.42)).normalized(); co.location=c+d*r*4.4; co.rotation_euler=(c-co.location).to_track_quat('-Z','Y').to_euler(); bpy.context.view_layer.update()
    uv=[W2C(s,co,p) for p in pts[::max(1,len(pts)//4000)]]; x0,x1=min(u.x for u in uv),max(u.x for u in uv); y0,y1=min(u.y for u in uv),max(u.y for u in uv); k=max(x1-x0,y1-y0)*1.18; cam.shift_x=((x0+x1)/2-.5)/k; cam.shift_y=((y0+y1)/2-.5)/k; cam.lens=70/k
    s.render.filepath=f'{out}/{key}.png'; bpy.ops.render.render(write_still=True); print('DONE',key,f'{time.time()-t0:.1f}s',flush=True)
