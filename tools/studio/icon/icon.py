"""Renders the Atelier icon: an A joined from three walnut boards on a cream wall, with the sun coming from the top left.
   python icon.py <photo.jpg> <out.png> <pixels> <samples> <span> [key=value ...]      (needs bpy, numpy, scipy and Pillow)
   photo: a close-up of real wood with the grain running left to right. The icon uses picture A1SEEiWDcTL of Amazon Berkeley Objects:
          https://amazon-berkeley-objects.s3.amazonaws.com/images/original/32/32f6613b.jpg
   span:  width of the picture; the A is 2 high. 3.05 for most icons, 3.9 for the one Android may crop to a circle."""
import bpy, bmesh, math, sys, os, tempfile
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as blur
from mathutils import Vector

photo, out, px, spp, span = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), float(sys.argv[5])
opt = dict(
    left=(40, 660), right=(190, 1330), bar=(900, 1010), ppu=1040,              # where each board is cut from the photograph, and pixels per unit
    gain=1.4, contrast=1.3, sat=1.08, warm=.07, relief=.14, coat=.3,            # tone of the wood, depth of its pores, oil finish
    depth=.2, ease=.03, profile=.34,                                           # thickness of the boards, size and shape of their eased edges
    sun=3.1, sunsize=9., fill=.12, sky=.2, sheen=.06, lift=6., glow=.75,         # light; more lift = lighter shadow, more glow = brighter top left corner
    wall='#f5ecdb', cam=8.)
for a in sys.argv[6:]:
    k, v = a.split('='); opt[k] = v if v[0] == '#' else tuple(float(i) for i in v.split(',')) if ',' in v else float(v)
O = type('O', (), opt)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
lin = lambda h: [c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))]

# ---------------------------------------------------------------- the wood: colour from the photograph, relief and sheen from its pores
im = Image.open(photo).convert('RGB'); W, H = im.size
a = np.asarray(im).astype(np.float32) / 255; c = np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
lum = c @ np.array([.2126, .7152, .0722], np.float32); mean = float(np.median(lum))
k = (lum / mean) ** (O.contrast - 1) * O.gain
c = c * k[..., None]; l = c.mean(-1, keepdims=True); c = np.clip(l + (c - l) * O.sat, 0, 1) * np.array([1 + O.warm, 1, 1 - O.warm], np.float32)
g = np.log(np.maximum(lum, 1e-3)); d = np.clip(g - blur(g, 9), -.5, .18)      # pores are thin and dark
d = blur(d, .8)
tmp = tempfile.mkdtemp()
def image(name, x, colour):
    """A numpy picture as a Blender image, stored in 16 bits."""
    h, w = x.shape[:2]; i = bpy.data.images.new(name, w, h, float_buffer=True, is_data=not colour)
    if colour: i.colorspace_settings.name = 'Linear Rec.709'
    p = np.ones((h, w, 4), np.float32); p[..., :3] = x if x.ndim == 3 else x[..., None]; i.pixels.foreach_set(p[::-1].ravel()); i.update(); i.pack(); return i
WOOD, PORES = image('wood', c, True), image('pores', (d + .5) / .68, False)

wood = bpy.data.materials.new('wood'); wood.use_nodes = True; N, L = wood.node_tree.nodes, wood.node_tree.links; b = N['Principled BSDF']
t = N.new('ShaderNodeTexImage'); t.image = WOOD; t.interpolation = 'Cubic'; t.extension = 'MIRROR'
q = N.new('ShaderNodeTexImage'); q.image = PORES; q.interpolation = 'Cubic'; q.extension = 'MIRROR'
bump = N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = O.relief; bump.inputs['Distance'].default_value = .006
r = N.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = .3; r.inputs['From Max'].default_value = .8; r.inputs['To Min'].default_value = .72; r.inputs['To Max'].default_value = .4
end = N.new('ShaderNodeAttribute'); end.attribute_name = 'end'                                      # cut ends drink more oil, so they are darker
mix = N.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs[7].default_value = (.42, .36, .32, 1)
L.new(t.outputs['Color'], mix.inputs[6]); L.new(end.outputs['Fac'], mix.inputs[0]); L.new(mix.outputs[2], b.inputs['Base Color'])
L.new(q.outputs['Color'], bump.inputs['Height']); L.new(bump.outputs['Normal'], b.inputs['Normal'])
L.new(q.outputs['Color'], r.inputs['Value']); L.new(r.outputs['Result'], b.inputs['Roughness'])
b.inputs['Coat Weight'].default_value = O.coat; b.inputs['Coat Roughness'].default_value = .34

# ---------------------------------------------------------------- the letter, drawn from the front
TOP, FOOT, FLAT, T, B0, B1 = 2., 1.03, .235, .40, .47, .765     # height, half width at the feet and at the top, thickness of the legs, crossbar
s = (FOOT - FLAT) / TOP; hz = T * math.sqrt(1 + s * s); outer = lambda z: FOOT - s * z; inner = lambda z: outer(z) - hz
PEAK = (FOOT - hz) / s; GAP = .0014
along = Vector((s, 1)).normalized()
def board(name, pts, axis, start, at, seams, depth):
    """A board cut to the outline pts (x, z). axis: which way the grain runs.
    at: the pixel of the photograph that lands on the point start; the photograph lies with its right along the axis. seams: edges that meet another board."""
    bm = bmesh.new(); vs = [bm.verts.new((x, -depth, z)) for x, z in pts]; f = bm.faces.new(vs)
    ex = bmesh.ops.extrude_face_region(bm, geom=[f]); [setattr(v.co, 'y', 0.) for v in ex['geom'] if isinstance(v, bmesh.types.BMVert)]
    bm.normal_update(); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); w = bm.edges.layers.float.new('bevel_weight_edge'); n = len(pts)
    P = [Vector((x, z)) for x, z in pts]
    for e in bm.edges:
        m = [Vector((v.co.x, v.co.z)) for v in e.verts]; front = all(v.co.y < -depth * .5 for v in e.verts)
        onseam = any(all((p - P[i]).length < 1e-5 or (p - P[(i + 1) % n]).length < 1e-5 or abs((p - P[i]).cross(P[(i + 1) % n] - P[i])) < 1e-6 for p in m) for i in seams)
        side = (m[0] - m[1]).length < 1e-6
        e[w] = .13 if front and onseam else 0. if side and onseam else 1. if front else .6 if side else 0.
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o)
    for p in me.polygons: p.use_smooth = True
    v = o.modifiers.new('ease', 'BEVEL'); v.limit_method = 'WEIGHT'; v.width = O.ease; v.segments = 5; v.harden_normals = True; v.profile = O.profile
    ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); new = bpy.data.meshes.new_from_object(ev); o.modifiers.clear(); o.data = new; me = new
    e = Vector(axis).normalized(); f = Vector((-e.y, e.x)); uv = me.uv_layers.new(name='UVMap'); at_end = me.attributes.new('end', 'FLOAT', 'POINT'); c0 = Vector(start)
    where = []
    for v in me.vertices:
        p = Vector((v.co.x, v.co.z)); nn = Vector((v.normal.x, v.normal.z)); d = v.co.y + depth; k = nn.length
        u, w_ = (p - c0).dot(e), (p - c0).dot(f)
        if k > 1e-3: u += d * nn.dot(e) / k; w_ += d * nn.dot(f) / k                                # the grain wraps round the edge
        where.append(((at[0] + u * O.ppu) / W, 1 - (at[1] - w_ * O.ppu) / H)); at_end.data[v.index].value = min(1., max(0., abs(nn.dot(e)) * 1.6 - .45))
    for lp in me.loops: uv.data[lp.index].uv = where[lp.vertex_index]
    me.materials.append(wood); return o
D = O.depth
board('left', [(-FOOT, 0), (-inner(0), 0), (-GAP, PEAK - GAP / s), (-GAP, TOP), (-FLAT, TOP)], along, (-FOOT, 0), O.left, [2], D)
board('right', [(GAP, TOP), (GAP, PEAK - GAP / s), (inner(0), 0), (FOOT, 0), (FLAT, TOP)], (-along.x, along.y), (inner(0), 0), O.right, [0], D)
g = GAP * 1.5
board('bar', [(-inner(B0) + g, B0), (inner(B0) - g, B0), (inner(B1) - g, B1), (-inner(B1) + g, B1)], (1, 0), (-inner(B1), B1), O.bar, [1, 3], D - .012)
# something dark at the bottom of the joints, so no light comes through
dark = bpy.data.materials.new('dark'); dark.use_nodes = True; dark.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.02, .012, .008, 1)
def packing(x0, x1, z0, z1, lean=0):
    me = bpy.data.meshes.new('packing'); y0, y1 = -D + .05, -.02
    me.from_pydata([(x + lean * z, y, z) for y in (y0, y1) for x, z in ((x0, z0), (x1, z0), (x1, z1), (x0, z1))], [], [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])
    me.materials.append(dark); sc.collection.objects.link(bpy.data.objects.new('packing', me))
packing(-.02, .02, PEAK + .02, TOP - .001)
for k in (-1, 1): packing(k * (FOOT - hz) - .03, k * (FOOT - hz) + .03, B0 + .04, B1 - .04, -k * s)

# ---------------------------------------------------------------- the wall: cream, with the faintest trowel marks
cream = bpy.data.materials.new('cream'); cream.use_nodes = True; N, L = cream.node_tree.nodes, cream.node_tree.links; b = N['Principled BSDF']
b.inputs['Base Color'].default_value = [.3, .3, .3, 1]; b.inputs['Roughness'].default_value = .9; b.inputs['Specular IOR Level'].default_value = .2
co = N.new('ShaderNodeTexCoord'); n1 = N.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value = 2.6; n1.inputs['Detail'].default_value = 9; n1.inputs['Roughness'].default_value = .62
bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .16; bp.inputs['Distance'].default_value = .05
L.new(co.outputs['Object'], n1.inputs['Vector']); L.new(n1.outputs['Fac'], bp.inputs['Height']); L.new(bp.outputs['Normal'], b.inputs['Normal'])
me = bpy.data.meshes.new('wall'); me.from_pydata([(-30, 0, -30), (30, 0, -30), (30, 0, 30), (-30, 0, 30)], [], [(0, 1, 2, 3)]); wall = bpy.data.objects.new('wall', me); me.materials.append(cream); sc.collection.objects.link(wall)

# ---------------------------------------------------------------- light: a sun from the top left, a soft window on the same side, open sky
def lamp(kind, loc, at, power, colour, size):
    l = bpy.data.lights.new(kind, kind); l.energy = power; l.color = lin(colour)
    if kind == 'SUN': l.angle = math.radians(size)
    else: l.shape = 'DISK'; l.size = size
    o = bpy.data.objects.new(kind, l); sc.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o
C = Vector((0, 0, 1.0))
lamp('SUN', C + Vector((-.66, -1.0, .66)) * 10, C, O.sun, '#fff9ee', O.sunsize)
lamp('AREA', C + Vector((-4.6, -4.2, 4.8)), C + Vector((-.5, 0, .4)), O.fill * 1000, '#fffaf2', 4.5)
bounce = lamp('SUN', C + Vector((0, -10, 0)), C, O.lift, '#fff4e4', 0)         # light bounced round the room lifts the shadow; it only falls on the wall
bounce.data.use_shadow = False; only = bpy.data.collections.new('only the wall'); only.objects.link(wall); bounce.light_linking.receiver_collection = only
glow = lamp('AREA', C + Vector((-5.2, -5.5, 5.2)), C + Vector((-1, 0, 1)), O.glow * 1000, '#fff6e6', 3.); glow.data.use_shadow = False; glow.light_linking.receiver_collection = only   # and a glow in the corner the sun shines from
l = lamp('AREA', C + Vector((-2.6, -6, 3.2)), C, O.sheen * 1000, '#fffaf0', 3.); only = bpy.data.collections.new('only the wood'); l.light_linking.receiver_collection = only   # a soft reflection on the oiled wood
for x in sc.collection.objects:
    if x.type == 'MESH' and x is not wall: only.objects.link(x)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = lin('#fff5e8') + [1]; bg.inputs[1].default_value = O.sky

cam = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', cam); sc.collection.objects.link(o); sc.camera = o
aim = C + Vector((.02, 0, -.02)); o.location = aim + Vector((0, -O.cam, 0)); o.rotation_euler = (math.pi / 2, 0, 0); cam.angle = 2 * math.atan(span / 2 / O.cam)
sc.render.engine = 'CYCLES'; sc.cycles.use_denoising = True; sc.cycles.denoising_prefilter = 'ACCURATE'; sc.cycles.max_bounces = 6; sc.cycles.pixel_filter_type = 'BLACKMAN_HARRIS'; sc.cycles.filter_width = 1.2
sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.color_depth = '16'
# first the bare wall in mid grey, small: that shows how much light of each colour reaches it, so it can be painted to come out as exactly the cream asked for
def shoot(size, samples, path):
    sc.render.resolution_x = sc.render.resolution_y = size; sc.cycles.samples = samples; sc.render.filepath = path; bpy.ops.render.render(write_still=True)
    return np.asarray(Image.open(path).convert('RGB')).astype(np.float32) / 255
things = [x for x in sc.collection.objects if x.type == 'MESH' and x is not wall]
for x in things: x.hide_render = True
paint = cream.node_tree.nodes['Principled BSDF'].inputs['Base Color']; sc.view_settings.exposure = -1
x = shoot(64, 32, os.path.join(tmp, 'wall.png')); x = np.where(x <= .04045, x / 12.92, ((x + .055) / 1.055) ** 2.4)[24:40, 24:40].mean((0, 1)) * 2
sc.view_settings.exposure = 0; paint.default_value = [float(.3 * t / m) for t, m in zip(lin(O.wall), x)] + [1]; print('wall paint', [round(v, 3) for v in paint.default_value])
for x in things: x.hide_render = False
shoot(px, spp, out)
