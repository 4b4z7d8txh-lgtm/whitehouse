import sys; sys.argv=['x']
import bpy, numpy as np, os
S=os.path.dirname(os.path.abspath(__file__)); i=bpy.data.images.load(S+'/app/room.hdr'); w,h=i.size; a=np.array(i.pixels[:],np.float32).reshape(h,w,4); wt=np.cos((np.arange(h)+.5)/h*np.pi-np.pi/2)[:,None,None]; c=a[...,:3]
m=(c*wt).sum((0,1))/(wt.sum()*w); print('mean',m,'max',c.max()); l=c@np.array([.21,.72,.07]); l=l[...,None]
c=(c/m*np.array([1.03,1.,.93])); c=np.minimum(c*.6+c.mean(-1,keepdims=True)*.4,14); c/=(c*wt).sum()/(wt.sum()*w*3)
a[...,:3]=c; i2=bpy.data.images.new('o',w,h,float_buffer=True); i2.pixels=a.ravel(); i2.scale(256,128); i2.file_format='HDR'; i2.filepath_raw='/home/user/whitehouse/src/assets/real/room.hdr'; i2.save()
