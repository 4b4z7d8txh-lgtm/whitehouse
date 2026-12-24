"""Cuts every icon from the two renders.   python sizes.py <full.png> <wide.png> <public/icons> <src/assets>
   full.png: icon.py ... 1024 64 3.05      wide.png: icon.py ... 768 64 3.9"""
import sys
from PIL import Image, ImageDraw
full, wide = (Image.open(f).convert('RGB') for f in sys.argv[1:3]); icons, assets = sys.argv[3:5]
size = lambda im, n: im.resize((n, n), Image.LANCZOS)
def rounded(im, n):
    m = Image.new('L', (n * 4, n * 4), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, n * 4 - 1, n * 4 - 1), n * .9, fill=255)
    i = size(im, n).convert('RGBA'); i.putalpha(size(m, n)); return i
close = full.crop((75, 82, 935, 942))                                            # less wall round the letter, for very small sizes
size(full, 180).save(f'{icons}/atelier-180.png', optimize=True)                  # iPhone and iPad round the corners themselves
for n in (192, 512): rounded(full, n).save(f'{icons}/atelier-{n}.png', optimize=True)
size(wide, 512).save(f'{icons}/atelier-maskable.png', optimize=True)             # Android may crop this one to a circle
rounded(close, 64).save(f'{icons}/atelier-tab.png', optimize=True)               # browser tab
size(close, 96).save(f'{assets}/mark.webp', quality=92, method=6)                # beside the name, in the app
