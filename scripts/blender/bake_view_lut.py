"""Bake a .blend scene's view transform + look (e.g. AgX - High Contrast) into a 48^3 LUT strip
(log2 shaper, 0.18 * 2^[-12..+12]) for the browser.  python bake_view_lut.py scene.blend out.png"""
# Bake Blender's AgX High Contrast view as a 3D LUT over a log2 shaper
import bpy,sys,numpy as np
src,out=sys.argv[1],sys.argv[2]
bpy.ops.wm.open_mainfile(filepath=src)
s=bpy.context.scene
N=48; MINEV,MAXEV=-12.0,12.0   # stops around mid grey 0.18
x=np.linspace(0,1,N)
lin=0.18*np.power(2.0, MINEV+x*(MAXEV-MINEV)); lin[0]=0.0
W,H=N*N,N
img=bpy.data.images.new("lut",W,H,float_buffer=True,alpha=False)
img.colorspace_settings.name='Linear Rec.709'
px=np.zeros((H,W,4),np.float32)
for b in range(N):
  for g in range(N):
    for r in range(N):
      px[g, b*N+r]=(lin[r],lin[g],lin[b],1)
img.pixels.foreach_set(px.ravel())
s.render.image_settings.file_format='PNG'; s.render.image_settings.color_depth='16'; s.render.image_settings.color_mode='RGB'
img.save_render(out,scene=s)
print("view",s.view_settings.view_transform,s.view_settings.look)
