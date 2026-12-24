"""Grows trees and shrubs as meshes: a crown is filled with points, branches reach for them, and leaves sit on the thin twigs."""
import numpy as np
from scipy.spatial import cKDTree

unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)

def crown_points(rng, n, h, trunk, width, lobes, shell, taper):
    """Points in a lumpy crown between `trunk` and `h` metres up."""
    c = np.array([0, 0, (h + trunk) / 2]); r = np.array([width / 2, width / 2, (h - trunk) / 2])
    lobes = int(lobes * 1.7); d = unit(rng.normal(size=(lobes, 3))); centres = d * (rng.uniform(.3, .86, (lobes, 1))); size = rng.uniform(.16, .45, lobes) * (1.15 - .35 * np.linalg.norm(centres, axis=1))
    f = rng.uniform(3, 6, (4, 3)); ph = rng.uniform(0, 6.283, 4)   # hollows, so sky shows through and the outline is uneven
    out = []
    while sum(map(len, out)) < n:
        p = rng.uniform(-1.15, 1.15, (n * 4, 3)); k = rng.integers(0, lobes, len(p))
        q = np.linalg.norm(p[:, None] - centres[None], axis=-1) / size[None]
        near = q.min(1); keep = (near < 1) & (rng.random(len(p)) < np.clip((near - shell) / (1 - shell), .06, 1) ** 1.2)
        keep &= np.sin(p @ f.T + ph).sum(1) > rng.normal(-1.0, .5, len(p)); core = np.linalg.norm(p, axis=1) < .45; keep |= core & (rng.random(len(p)) < .05)
        p = p[keep]; z = (p[:, 2] + 1) / 2; p[:, :2] *= (1 - taper * z[:, None]); out.append(p)
    p = np.concatenate(out)[:n]
    return p * r + c

def grow(rng, pts, trunk, step, reach, kill, lean=(0, 0), wobble=.12, up=.12, stems=1, spread=.0):
    nodes, parent = [], []
    for s in range(stems):
        a = rng.uniform(0, 6.283); base = np.array([np.cos(a), np.sin(a), 0]) * spread * (stems > 1); p = base; last = -1
        d = unit(np.array([lean[0], lean[1], 1.0]) + np.array([np.cos(a), np.sin(a), 0]) * .5 * (stems > 1))
        for _ in range(max(2, int(trunk / step))):
            nodes.append(p); parent.append(last); last = len(nodes) - 1
            d = unit(d + rng.normal(size=3) * wobble * .35 + np.array([0, 0, .05])); p = p + d * step
        nodes.append(p); parent.append(last)
    nodes = np.array(nodes); parent = np.array(parent); alive = pts.copy()
    for it in range(260):
        if not len(alive): break
        dist, i = cKDTree(nodes).query(alive); m = dist < reach
        if not m.any(): reach *= 1.6; 
        if not m.any(): continue
        pull = np.zeros_like(nodes); np.add.at(pull, i[m], unit(alive[m] - nodes[i[m]])); g = np.unique(i[m])
        d = unit(unit(pull[g]) + rng.normal(size=(len(g), 3)) * wobble + np.array([0, 0, up])); new = nodes[g] + d * step
        nodes = np.concatenate([nodes, new]); parent = np.concatenate([parent, g])
        dist, _ = cKDTree(new).query(alive); before = len(alive); alive = alive[dist > kill]
        if len(alive) == before and it > 60: break
    return nodes, parent

def radii(parent, tip, power):
    n = len(parent); acc = np.zeros(n); kids = np.zeros(n, int); np.add.at(kids, parent[parent >= 0], 1)
    for i in range(n - 1, -1, -1):
        if not kids[i]: acc[i] = tip ** power
        if parent[i] >= 0: acc[parent[i]] += acc[i]
    return acc ** (1 / power), kids

def wood_mesh(nodes, parent, r, sides=6, least=.0045):
    k = np.where((parent >= 0) & (r > least))[0]; a, b = nodes[parent[k]], nodes[k]; ra, rb = np.minimum(r[parent[k]], r[k] * 1.5), r[k]
    d = unit(b - a); s = unit(np.cross(d, np.where(np.abs(d[:, 2:]) > .9, [[1., 0, 0]], [[0, 0, 1.]]))); t = np.cross(d, s)
    ang = np.arange(sides) / sides * 2 * np.pi; ring = np.cos(ang)[None, :, None] * s[:, None] + np.sin(ang)[None, :, None] * t[:, None]
    v = np.stack([a[:, None] + ring * ra[:, None, None], b[:, None] + ring * rb[:, None, None]], 1).reshape(-1, 3)
    o = np.arange(len(k))[:, None] * sides * 2; j = np.arange(sides); n = (j + 1) % sides
    f = np.stack([o + j, o + n, o + n + sides, o + j + sides], -1).reshape(-1, 4)
    return v, f

def leaves(rng, nodes, parent, r, thin, per, size, droop=.0, aspect=.62, jitter=.12, centre=None):
    """Folded diamonds, facing up and outwards as leaves do."""
    k = np.where(r < thin)[0]; k = np.repeat(k, per); n = len(k)
    c = nodes[k] + rng.normal(size=(n, 3)) * jitter; mid = nodes.mean(0) if centre is None else centre
    out = unit(c - mid); nrm = unit(np.array([0, 0, .75]) + out * .55 + rng.normal(size=(n, 3)) * .55)
    ax = rng.normal(size=(n, 3)) + out * .6 + np.array([0, 0, -droop]); ax = unit(ax - (ax * nrm).sum(1, keepdims=True) * nrm); side = np.cross(nrm, ax)
    L = size * rng.uniform(.65, 1.25, (n, 1)); W = L * aspect * .5; fold = nrm * W * .35
    v = np.stack([c, c + ax * L * .45 + side * W + fold, c + ax * L, c + ax * L * .45 - side * W + fold], 1).reshape(-1, 3)
    o = np.arange(n)[:, None] * 4; f = np.concatenate([o + [0, 1, 2], o + [0, 2, 3]], 1).reshape(-1, 3)
    return v, f, np.repeat(rng.random(n), 2)

KINDS = {
    # h, trunk, width, lobes, shell, taper, points, step, reach, kill, leaf size, per twig, thin, droop
    'oak': dict(h=11, trunk=2.6, width=11, lobes=22, shell=.45, taper=.18, n=11000, step=.26, reach=2.4, kill=.33, leaf=.15, per=17, thin=.021, droop=.2),
    'lime': dict(h=13, trunk=2.4, width=8.5, lobes=20, shell=.4, taper=.42, n=11000, step=.26, reach=2.4, kill=.33, leaf=.13, per=20, thin=.021, droop=.5),
    'birch': dict(h=12, trunk=2.0, width=5.2, lobes=18, shell=.2, taper=.5, n=7000, step=.22, reach=2.2, kill=.28, leaf=.085, per=24, thin=.017, droop=1.1),
    'cherry': dict(h=6.4, trunk=1.4, width=6.4, lobes=16, shell=.4, taper=.12, n=8000, step=.19, reach=1.9, kill=.24, leaf=.1, per=17, thin=.017, droop=.5),
    'maple': dict(h=9, trunk=2.0, width=7.6, lobes=18, shell=.45, taper=.2, n=9500, step=.23, reach=2.2, kill=.29, leaf=.13, per=18, thin=.02, droop=.3),
    'shrub': dict(h=2.9, trunk=.25, width=3.7, lobes=14, shell=.5, taper=.06, n=6000, step=.1, reach=1.1, kill=.13, leaf=.075, per=15, thin=.013, droop=.2, stems=5, spread=.25),
    'laurel': dict(h=2.4, trunk=.2, width=3.0, lobes=12, shell=.55, taper=.05, n=5000, step=.1, reach=1.0, kill=.13, leaf=.11, per=11, thin=.013, droop=.1, stems=5, spread=.22),
}

def conifer(rng, h, width):
    """A spruce: whorls of drooping branches with short needles held close."""
    segs_a, segs_b, rad = [], [], []; twig = []; z = .5
    nz = int(h / .25); zs = np.linspace(0, h, nz); trunk = np.stack([np.zeros(nz), np.zeros(nz), zs], 1)
    nodes = [trunk]; parents = [np.arange(-1, nz - 1)]; r = [np.linspace(.17, .012, nz)]; base = nz
    while z < h - .12:
        k = 1 - z / h; L = width / 2 * k ** .82 * rng.uniform(.8, 1.12); m = rng.integers(5, 8); a0 = rng.uniform(0, 6.283); root = int(z / h * (nz - 1))
        for j in range(m):
            a = a0 + j / m * 6.283 + rng.normal() * .2; n = max(3, int(L / .16)); t = np.linspace(0, 1, n)[1:]; l = L * rng.uniform(.75, 1.1)
            p = np.stack([np.cos(a) * l * t, np.sin(a) * l * t, zs[root] + l * (.12 * t - .5 * t ** 1.7 + .16 * t ** 4)], 1)
            nodes.append(p); parents.append(np.concatenate([[root], base + np.arange(n - 2)])); r.append(np.linspace(.02, .004, n - 1)); base += n - 1
            for q in range(1, n - 1):
                for s in (-1, 1):
                    w = l * .42 * (1 - t[q]) ** .7 + .1; b = a + s * rng.uniform(.75, 1.1); e = max(2, int(w / .13)); u = np.linspace(0, 1, e + 1)[1:]
                    p2 = p[q] + np.stack([np.cos(b) * w * u, np.sin(b) * w * u, -w * .28 * u ** 1.5], 1); nodes.append(p2); par = base - (n - 1) + q
                    parents.append(np.concatenate([[par], base + np.arange(e - 1)])); r.append(np.linspace(.006, .003, e)); base += e
        z += rng.uniform(.2, .3) * (.6 + .7 * k)
    # rebuild the offsets, since side twigs were numbered as they came
    return np.concatenate(nodes), None, np.concatenate(r)

def make(kind, seed):
    rng = np.random.default_rng(seed); K = KINDS[kind]
    pts = crown_points(rng, K['n'], K['h'], K['trunk'] * .75, K['width'], K['lobes'], K['shell'], K['taper'])
    nodes, parent = grow(rng, pts, K['trunk'], K['step'], K['reach'], K['kill'], lean=rng.normal(size=2) * .06, stems=K.get('stems', 1), spread=K.get('spread', 0))
    r, _ = radii(parent, .006, 2.25); wv, wf = wood_mesh(nodes, parent, r)
    lv, lf, lr = leaves(rng, nodes, parent, r, K['thin'], K['per'], K['leaf'], K['droop'], centre=np.array([0, 0, K['h'] * .45]), jitter=K['step'] * .55)
    return dict(wood=(wv, wf), leaf=(lv, lf, lr), nodes=len(nodes))

if __name__ == '__main__':
    import sys, time
    for k in KINDS:
        t = time.time(); m = make(k, 1); print(k, 'nodes', m['nodes'], 'wood quads', len(m['wood'][1]), 'leaves', len(m['leaf'][1]) // 2, round(time.time() - t, 1), 's', 'top', m['leaf'][0][:, 2].max().round(1))
