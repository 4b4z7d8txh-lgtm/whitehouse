"""panorama.py <out.npy> <width> <samples> <threads> [lat0 lat1]   the view from the garden, all the way round, lit by the afternoon sun"""
import bpy, sys, math, time, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import trees
a = sys.argv[1:]; out, W, spp, th = a[0], int(a[1]), int(a[2]), int(a[3]); LO, HI = (float(a[4]), float(a[5])) if len(a) > 5 else (-18, 50)
t0 = time.time(); bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; rng = np.random.default_rng(11)

def nodes_of(m): m.use_nodes = True; T = m.node_tree; T.nodes.clear(); return T.nodes, T.links
def leaf_mat(name, dark, light, glow, vary=.09):
    m = bpy.data.materials.new(name); N, L = nodes_of(m); o = N.new('ShaderNodeOutputMaterial')
    at = N.new('ShaderNodeAttribute'); at.attribute_name = 'rnd'; oi = N.new('ShaderNodeObjectInfo')
    mix = N.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.inputs[6].default_value = (*dark, 1); mix.inputs[7].default_value = (*light, 1); L.new(at.outputs['Fac'], mix.inputs[0])
    hsv = N.new('ShaderNodeHueSaturation'); L.new(mix.outputs[2], hsv.inputs['Color'])
    for sock, lo, hi in (('Hue', .5 - vary * .22, .5 + vary * .28), ('Saturation', .78, 1.02), ('Value', .72, 1.22)):
        w = N.new('ShaderNodeTexWhiteNoise'); w.noise_dimensions = '1D'; ad = N.new('ShaderNodeMath'); ad.operation = 'ADD'; ad.inputs[1].default_value = sum(map(ord, sock)) % 97 * .37; L.new(oi.outputs['Random'], ad.inputs[0]); L.new(ad.outputs[0], w.inputs['W'])
        r = N.new('ShaderNodeMapRange'); r.inputs[3].default_value = lo; r.inputs[4].default_value = hi; L.new(w.outputs['Value'], r.inputs[0]); L.new(r.outputs[0], hsv.inputs[sock])
    df = N.new('ShaderNodeBsdfDiffuse'); tr = N.new('ShaderNodeBsdfTranslucent'); gl = N.new('ShaderNodeBsdfGlossy'); gl.inputs['Roughness'].default_value = .5; gl.inputs['Color'].default_value = (1, 1, 1, 1)
    L.new(hsv.outputs[0], df.inputs['Color']); mu = N.new('ShaderNodeMix'); mu.data_type = 'RGBA'; mu.blend_type = 'MULTIPLY'; mu.inputs[0].default_value = 1; mu.clamp_result = False; mu.inputs[7].default_value = (*glow, 1); L.new(hsv.outputs[0], mu.inputs[6]); L.new(mu.outputs[2], tr.inputs['Color'])
    m1 = N.new('ShaderNodeAddShader'); L.new(df.outputs[0], m1.inputs[0]); L.new(tr.outputs[0], m1.inputs[1])
    m2 = N.new('ShaderNodeMixShader'); m2.inputs[0].default_value = .035; L.new(m1.outputs[0], m2.inputs[1]); L.new(gl.outputs[0], m2.inputs[2])
    haze(N, L, m2.outputs[0], o); return m
def haze(N, L, shader, o, far=1500):
    """Air between here and there: paler and bluer with distance, for the camera only."""
    c = N.new('ShaderNodeCameraData'); d = N.new('ShaderNodeMath'); d.operation = 'DIVIDE'; d.inputs[1].default_value = -far; L.new(c.outputs['View Distance'], d.inputs[0]); e = N.new('ShaderNodeMath'); e.operation = 'EXPONENT'; L.new(d.outputs[0], e.inputs[0])
    lp = N.new('ShaderNodeLightPath'); inv = N.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1; L.new(e.outputs[0], inv.inputs[1]); k = N.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; L.new(inv.outputs[0], k.inputs[0]); L.new(lp.outputs['Is Camera Ray'], k.inputs[1])
    em = N.new('ShaderNodeEmission'); em.inputs['Color'].default_value = (.62, .78, 1, 1); em.inputs['Strength'].default_value = HAZE; m = N.new('ShaderNodeMixShader'); L.new(k.outputs[0], m.inputs[0]); L.new(shader, m.inputs[1]); L.new(em.outputs[0], m.inputs[2]); L.new(m.outputs[0], o.inputs[0])
def bark_mat(name, c1, c2, scale):
    m = bpy.data.materials.new(name); N, L = nodes_of(m); o = N.new('ShaderNodeOutputMaterial'); n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = 6
    tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1, 1, .25 if 'birch' not in name else 3); L.new(tc.outputs['Object'], mp.inputs[0]); L.new(mp.outputs[0], n.inputs['Vector'])
    r = N.new('ShaderNodeMapRange'); r.inputs[1].default_value = .4; r.inputs[2].default_value = .62; L.new(n.outputs[0], r.inputs[0]); mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs[6].default_value = (*c1, 1); mx.inputs[7].default_value = (*c2, 1); L.new(r.outputs[0], mx.inputs[0])
    d = N.new('ShaderNodeBsdfDiffuse'); L.new(mx.outputs[2], d.inputs['Color']); haze(N, L, d.outputs[0], o); return m
SUN, SKY = 7.5, .1; HAZE = 1.15
bark = bark_mat('bark', (.05, .038, .028), (.13, .105, .08), 9); birch_bark = bark_mat('birch bark', (.5, .47, .43), (.07, .06, .055), 5)
GREEN = {
    'oak': leaf_mat('oak', (.036, .064, .011), (.078, .118, .02), (1.6, 1.6, .5)), 'lime': leaf_mat('lime', (.052, .09, .013), (.105, .16, .025), (1.55, 1.55, .45)),
    'birch': leaf_mat('birch', (.06, .092, .018), (.125, .165, .034), (1.5, 1.5, .5)), 'cherry': leaf_mat('cherry', (.042, .068, .014), (.09, .122, .024), (1.45, 1.45, .45)),
    'maple': leaf_mat('maple', (.05, .08, .012), (.1, .142, .022), (1.55, 1.55, .45)), 'copper': leaf_mat('copper', (.03, .014, .012), (.066, .029, .023), (1.45, .85, .65)),
    'shrub': leaf_mat('shrub', (.036, .06, .013), (.076, .11, .023), (1.35, 1.4, .45)), 'laurel': leaf_mat('laurel', (.028, .058, .011), (.062, .11, .019), (1.25, 1.35, .45)),
}
def mesh(name, parts):
    vs, fs, mats, rn = [], [], [], []; b = 0
    me = bpy.data.meshes.new(name); loops = []; starts = []; ls = 0
    for v, f, slot, r in parts:
        vs.append(v); k = f.shape[1]; loops.append((f + b).ravel()); starts.append(ls + np.arange(len(f)) * k); ls += f.size; mats.append(np.full(len(f), slot)); rn.append(r if r is not None else np.zeros(len(f))); b += len(v)
    v = np.concatenate(vs); lo = np.concatenate(loops); st = np.concatenate(starts)
    me.vertices.add(len(v)); me.vertices.foreach_set('co', v.astype('f').ravel()); me.loops.add(len(lo)); me.loops.foreach_set('vertex_index', lo.astype('i')); me.polygons.add(len(st)); me.polygons.foreach_set('loop_start', st.astype('i')); me.polygons.foreach_set('material_index', np.concatenate(mats).astype('i'))
    at = me.attributes.new('rnd', 'FLOAT', 'FACE'); at.data.foreach_set('value', np.concatenate(rn).astype('f')); me.update(calc_edges=True); return me
lib = {}
for kind, seed, tone in (('oak', 1, 0), ('oak', 2, 0), ('lime', 3, 0), ('lime', 4, 0), ('birch', 5, 0), ('birch', 6, 0), ('cherry', 7, 0), ('maple', 8, 0), ('maple', 9, 'copper'), ('shrub', 10, 0), ('shrub', 11, 0), ('laurel', 12, 0), ('laurel', 13, 0)):
    t = trees.make(kind, seed); me = mesh(f'{kind}{seed}', [(*t['wood'], 0, None), (t['leaf'][0], t['leaf'][1], 1, t['leaf'][2])]); me.materials.append(birch_bark if kind == 'birch' else bark); me.materials.append(GREEN[tone or kind]); lib.setdefault(tone or kind, []).append(me)
print('meshes', round(time.time() - t0, 1), 's', sum(len(m.polygons) for v in lib.values() for m in v), 'faces')
col = sc.collection; placed = []
def put(kind, ang, dist, scale, z=0):
    me = lib[kind][rng.integers(len(lib[kind]))]; o = bpy.data.objects.new(kind, me); o.location = (dist * math.cos(ang), dist * math.sin(ang), z); o.rotation_euler = (rng.normal() * .03, rng.normal() * .03, rng.uniform(0, 6.283)); s = scale * rng.uniform(.88, 1.14); o.scale = (s * rng.uniform(.93, 1.07), s * rng.uniform(.93, 1.07), s); col.objects.link(o)
# nearest first: shrubs just beyond the hedge, garden trees with gaps between them, taller trees behind, then a distant wood
for i in range(64): put(('shrub', 'laurel')[rng.random() < .45], (i + rng.uniform(-.3, .3)) / 64 * 6.283, rng.uniform(16.5, 20), rng.uniform(.85, 1.35))
mix1 = ['cherry', 'birch', 'maple', 'birch', 'oak', 'cherry', 'copper', 'lime', 'maple', 'birch', 'oak', 'cherry', 'lime', 'maple', 'birch', 'oak']
for i, k in enumerate(mix1): put(k, (i + rng.uniform(-.28, .28)) / len(mix1) * 6.283 + .1, rng.uniform(20, 26), rng.uniform(.86, 1.1))
for i in range(34): put(rng.choice(['oak', 'lime', 'maple', 'oak', 'birch']), (i + rng.uniform(-.4, .4)) / 34 * 6.283, rng.uniform(32, 46), rng.uniform(1.0, 1.35))
for i in range(190): put(rng.choice(['oak', 'lime', 'maple', 'oak']), (i + rng.uniform(-.8, .8)) / 190 * 6.283, rng.uniform(62, 120), rng.uniform(.9, 1.5))
for i in range(150): put('shrub', rng.uniform(0, 6.283), rng.uniform(55, 100), rng.uniform(1.4, 2.2))
for i in range(60): put('shrub', rng.uniform(0, 6.283), rng.uniform(30, 60), rng.uniform(.9, 1.5))
# rough grass
g = bpy.data.meshes.new('ground'); g.from_pydata([(-400, -400, 0), (400, -400, 0), (400, 400, 0), (-400, 400, 0)], [], [(0, 1, 2, 3)]); go = bpy.data.objects.new('ground', g); col.objects.link(go)
m = bpy.data.materials.new('grass'); N, L = nodes_of(m); o = N.new('ShaderNodeOutputMaterial'); tc = N.new('ShaderNodeTexCoord'); n1 = N.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value = .35; n1.inputs['Detail'].default_value = 5; n2 = N.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = 22; n2.inputs['Detail'].default_value = 4
for n in (n1, n2): L.new(tc.outputs['Object'], n.inputs['Vector'])
mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs[6].default_value = (.045, .085, .018, 1); mx.inputs[7].default_value = (.11, .14, .035, 1); L.new(n1.outputs[0], mx.inputs[0]); mu = N.new('ShaderNodeMix'); mu.data_type = 'RGBA'; mu.blend_type = 'MULTIPLY'; mu.inputs[0].default_value = .8; L.new(mx.outputs[2], mu.inputs[6]); L.new(n2.outputs[0], mu.inputs[7]); mu.clamp_result = False
d = N.new('ShaderNodeBsdfDiffuse'); L.new(mu.outputs[2], d.inputs['Color']); haze(N, L, d.outputs[0], o); g.materials.append(m)
# the app's afternoon sun, and a clear sky with thin high cloud
sx, sy, sz = -1.5, 8, 11; ln = math.sqrt(sx * sx + sy * sy + sz * sz); el = math.asin(sz / ln); az = math.atan2(sx, sy)
w = bpy.data.worlds.new('sky'); sc.world = w; w.use_nodes = True; N, L = w.node_tree.nodes, w.node_tree.links; N.clear(); o = N.new('ShaderNodeOutputWorld'); bg = N.new('ShaderNodeBackground'); sky = N.new('ShaderNodeTexSky'); sky.sky_type = 'MULTIPLE_SCATTERING'; sky.sun_disc = False; sky.sun_elevation = el; sky.sun_rotation = az; sky.altitude = 60; sky.air_density = 1; sky.aerosol_density = 1.6; bg.inputs['Strength'].default_value = SKY
tc = N.new('ShaderNodeTexCoord'); sep = N.new('ShaderNodeSeparateXYZ'); L.new(tc.outputs['Generated'], sep.inputs[0])
# project the view up on to a flat layer so clouds recede towards the horizon
zc = N.new('ShaderNodeMath'); zc.operation = 'MAXIMUM'; zc.inputs[1].default_value = .06; L.new(sep.outputs[2], zc.inputs[0]); cmb = N.new('ShaderNodeCombineXYZ')
for i in (0, 1): dv = N.new('ShaderNodeMath'); dv.operation = 'DIVIDE'; L.new(sep.outputs[i], dv.inputs[0]); L.new(zc.outputs[0], dv.inputs[1]); L.new(dv.outputs[0], cmb.inputs[i])
cn = N.new('ShaderNodeTexNoise'); cn.inputs['Scale'].default_value = .55; cn.inputs['Detail'].default_value = 9; cn.inputs['Roughness'].default_value = .58; cn.inputs['Distortion'].default_value = .5; L.new(cmb.outputs[0], cn.inputs['Vector']); cr = N.new('ShaderNodeMapRange'); cr.interpolation_type = 'SMOOTHSTEP'; cr.inputs[1].default_value = .47; cr.inputs[2].default_value = .74; cr.inputs[4].default_value = .8; L.new(cn.outputs[0], cr.inputs[0])
cm = N.new('ShaderNodeMix'); cm.data_type = 'RGBA'; cm.clamp_result = False; L.new(cr.outputs[0], cm.inputs[0]); L.new(sky.outputs[0], cm.inputs[6]); cm.inputs[7].default_value = (15, 15.4, 16, 1); L.new(cm.outputs[2], bg.inputs[0]); L.new(bg.outputs[0], o.inputs[0])
s = bpy.data.lights.new('sun', 'SUN'); s.energy = SUN; s.angle = math.radians(.8); s.color = (1, .94, .84); so = bpy.data.objects.new('sun', s); from mathutils import Vector; so.rotation_euler = Vector((-sx, -sy, -sz)).to_track_quat('-Z', 'Y').to_euler(); col.objects.link(so)
c = bpy.data.cameras.new('c'); c.type = 'PANO'; c.panorama_type = 'EQUIRECTANGULAR'; c.latitude_min = math.radians(LO); c.latitude_max = math.radians(HI); co = bpy.data.objects.new('c', c); co.location = (0, 0, 2.9); co.rotation_euler = (math.pi / 2, 0, 0); col.objects.link(co); sc.camera = co
sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.device = 'CPU'; cy.samples = spp; cy.use_adaptive_sampling = True; cy.adaptive_threshold = .03; cy.max_bounces = 6; cy.diffuse_bounces = 3; cy.glossy_bounces = 1; cy.transmission_bounces = 4; cy.sample_clamp_indirect = 6; cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.denoising_prefilter = 'ACCURATE'; cy.caustics_reflective = cy.caustics_refractive = False
sc.render.threads_mode = 'FIXED'; sc.render.threads = th; sc.render.resolution_x = W; sc.render.resolution_y = round(W * (HI - LO) / 360); sc.render.resolution_percentage = 100; sc.render.use_persistent_data = False
sc.view_settings.view_transform = 'Raw'; sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_depth = '16'; sc.render.filepath = out.replace('.npy', '.exr'); bpy.ops.render.render(write_still=True)
im = bpy.data.images.load(sc.render.filepath); px = np.empty(im.size[0] * im.size[1] * 4, 'f'); im.pixels.foreach_get(px); px = px.reshape(im.size[1], im.size[0], 4)[::-1, :, :3]; np.save(out, px.astype('f'))
L_ = px @ [.2126, .7152, .0722]; print('size', px.shape, 'median', np.median(L_).round(3), 'p95', np.percentile(L_, 95).round(3), 'top row', px[2].mean(0).round(2), 'time', round(time.time() - t0))
