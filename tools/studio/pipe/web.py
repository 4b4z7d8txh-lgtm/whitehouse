"""web.py <in dir> <out dir> <px>   trim nothing, resize the studio photos and save them as small transparent WebP"""
import sys, glob, os; from PIL import Image
a,b,px=sys.argv[1],sys.argv[2],int(sys.argv[3]); os.makedirs(b,exist_ok=True); n=0
for f in sorted(glob.glob(a+'/*.png')):
    im=Image.open(f).convert('RGBA'); im=im.resize((px,px),Image.LANCZOS); o=f'{b}/{os.path.basename(f)[:-4]}.webp'; im.save(o,quality=80,alpha_quality=80,method=6); n+=os.path.getsize(o)
print(len(glob.glob(b+'/*.webp')),'photos',n//1024,'KB')
