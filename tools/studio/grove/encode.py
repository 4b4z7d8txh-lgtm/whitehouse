"""python encode.py in.npy out.webp gain [quality]: the garden picture as the app reads it (compressed range, turned to match the sphere)."""
import sys, numpy as np; from PIL import Image
a = np.load(sys.argv[1]).astype('f'); k = float(sys.argv[3]); q = int(sys.argv[4]) if len(sys.argv) > 4 else 82; H, W = a.shape[:2]
a = np.roll(a[:, ::-1], round(W * .25), 1)  # u = 0.25 - s
e = (np.clip(a * k, 0, 8) / 8) ** (1 / 2.2); Image.fromarray((np.clip(e, 0, 1) * 255 + .5).astype('u1')).save(sys.argv[2], quality=q, method=6)
L = a @ np.array([.25, .65, .1]) * k
for lat in (40, 30, 20, 12, 8, 5, 2, -2, -6): y = round((48 - lat) / 66 * H); print(lat, 'median', np.median(a[y] * k, 0).round(2), 'p10', np.percentile(L[y], 10).round(2), 'p90', np.percentile(L[y], 90).round(2))
