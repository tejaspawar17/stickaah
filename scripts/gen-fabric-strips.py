import numpy as np
from PIL import Image
from scipy import ndimage as nd
rng=np.random.default_rng(7)
# ---- merrow strip: rows = depth from the outer edge, cols = along the edge
H=72; L=4096
P=12                          # wrap spacing (px along edge); 4096/12 not int -> use 4092
L=P*341
v=np.arange(H)[:,None]/H; u=np.arange(L)[None,:].astype(float)
tubeW=0.76
# per-wrap jitter
k=np.floor(u/P).astype(int)%341
jit=rng.normal(0,1,341)
# slanted wraps: phase shifts with depth
ph=(u + v*H*0.3)/P
f=ph-np.floor(ph)
wrap=np.exp(-((f-0.5)**2)/0.06)        # one thread ridge per wrap
# scalloped outer edge: each wrap bulges a little
edge=0.035+0.03*np.sin(np.pi*f)**2*0+0.025*(1-np.cos(2*np.pi*(u/P)))/2
t=np.clip((v-edge)/(tubeW-edge),0,1)
inside=(v>edge)&(v<tubeW)
tube=np.sqrt(np.clip(1-(2*t-1)**2,0,1))
fib=nd.gaussian_filter(rng.normal(0,1,(H,L)),(0.6,3))
fib=fib/fib.std()
merrow=tube*(0.72+0.28*wrap+0.06*fib)*inside
# rope/chain line just inside the tube
cw=0.2; c0=tubeW+0.01
tc=np.clip((v-c0)/cw,0,1)
inr=(v>=c0)&(v<c0+cw)
Pc=P*2
pc=(u - (v-c0)*H*1.2)/Pc
fc=pc-np.floor(pc)
bead=np.exp(-((fc-0.5)**2)/0.05)
rope=np.sqrt(np.clip(1-(2*tc-1)**2,0,1))*(0.55+0.45*bead)*0.75*inr
s=np.maximum(merrow,rope)
s=nd.gaussian_filter(s,0.5)
Image.fromarray((np.clip(s,0,1)*255).astype(np.uint8)).save('merrow_strip.png',optimize=True)
Image.fromarray((np.clip(s,0,1)*255).astype(np.uint8)[:, :400]).resize((1200,216)).save('mv.png')
# ---- twill fill tile, 45 deg ridges, seamless 512
N=512; Pr=16
y,x=np.mgrid[0:N,0:N].astype(float)
d=((x-y)%Pr)/Pr
ridge=np.sin(np.pi*d)**1.5
# fibres running along the ridge (x-y direction): blur noise along that diagonal
n=rng.normal(0,1,(N,N))
def diag_blur(a,steps=6):
    out=a.copy()
    for s_ in range(1,steps): out+=np.roll(np.roll(a,s_,0),s_,1)+np.roll(np.roll(a,-s_,0),-s_,1)
    return out/(2*steps-1)
fn=diag_blur(n); fn/=fn.std()
# twill float breaks: every ridge broken into floats
q=((x+y)%(Pr*4))/(Pr*4)
brk=1-0.25*np.exp(-((q-0.5)**2)/0.004)
tw=ridge*brk*(0.82+0.12*fn)
tw=(tw-tw.min())/(tw.max()-tw.min())
Image.fromarray((tw*255).astype(np.uint8)).save('twill_fill.png',optimize=True)
Image.fromarray((tw*255).astype(np.uint8)[:200,:300]).resize((900,600)).save('tv.png')
