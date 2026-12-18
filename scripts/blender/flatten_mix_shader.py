"""Flatten a material whose output is a Mix Shader of two Principled BSDFs (e.g. the jerrycan:
paint 57% + Light iron 43%) into one colour / roughness+metal / normal texture set, then rewire it as
one plain Principled BSDF so glTF can carry it. Used by export_bomb_model.py."""
import bpy, numpy as np
def px(img):
    a=np.empty(img.size[0]*img.size[1]*4,np.float32); img.pixels.foreach_get(a); return a.reshape(img.size[1],img.size[0],4)
def lin(c): return np.where(c<=0.04045,c/12.92,((c+0.055)/1.055)**2.4)
def srgb(c): c=np.clip(c,0,1); return np.where(c<=0.0031308,c*12.92,1.055*c**(1/2.4)-0.055)
def newimg(name,arr,noncolor):
    h,w=arr.shape[:2]; im=bpy.data.images.new(name,w,h,alpha=False)
    if noncolor: im.colorspace_settings.name='Non-Color'
    im.pixels.foreach_set(arr.astype(np.float32).ravel()); im.pack(); return im
def flatten(m):
    nt=m.node_tree; N=nt.nodes
    mix=[n for n in N if n.type=='MIX_SHADER'][0]; f=mix.inputs[0].default_value
    A=mix.inputs[1].links[0].from_node; B=mix.inputs[2].links[0].from_node   # A weight (1-f), B weight f
    def src(bsdf,name):
        s=bsdf.inputs[name]
        if not s.is_linked: return None, s.default_value
        return s.links[0].from_node, None
    def tex(node):  # walk back to the image texture
        while node.type!='TEX_IMAGE': node=[i for i in node.inputs if i.is_linked][0].links[0].from_node
        return node.image
    def chan(bsdf,name):
        n,v=src(bsdf,name)
        if n is None: return float(v) if not hasattr(v,'__len__') else np.array(v[:3])
        a=px(tex(n))
        if n.type=='GAMMA': a[...,:3]=a[...,:3]**n.inputs['Gamma'].default_value
        return a[...,0]
    # base colour (mix in linear light)
    ca=lin(px(tex(src(A,'Base Color')[0]))[...,:3]); cb=lin(px(tex(src(B,'Base Color')[0]))[...,:3])
    col=srgb((1-f)*ca+f*cb)
    rough=(1-f)*chan(A,'Roughness')+f*chan(B,'Roughness')
    met=(1-f)*chan(A,'Metallic')+f*chan(B,'Metallic')
    def nrm(bsdf):
        nm=bsdf.inputs['Normal'].links[0].from_node; s=nm.inputs['Strength'].default_value
        n=px(tex(nm))[...,:3]*2-1; n[...,:2]*=s; return n/np.linalg.norm(n,axis=-1,keepdims=True)
    n=(1-f)*nrm(A)+f*nrm(B); n/=np.linalg.norm(n,axis=-1,keepdims=True); n=n*0.5+0.5
    h,w=col.shape[:2]; one=np.ones((h,w,1))
    def rs(a): return a if np.ndim(a)==2 else np.full((h,w),a)
    ic=newimg('jc_color',np.concatenate([col,one],-1),False)
    orm=np.stack([one[...,0],rs(rough),rs(met),one[...,0]],-1); io=newimg('jc_orm',orm,True)
    inn=newimg('jc_normal',np.concatenate([n,one],-1),True)
    for x in list(N): N.remove(x)
    out=N.new('ShaderNodeOutputMaterial'); p=N.new('ShaderNodeBsdfPrincipled'); nt.links.new(p.outputs[0],out.inputs[0])
    t1=N.new('ShaderNodeTexImage'); t1.image=ic; nt.links.new(t1.outputs[0],p.inputs['Base Color'])
    t2=N.new('ShaderNodeTexImage'); t2.image=io; sp=N.new('ShaderNodeSeparateColor'); nt.links.new(t2.outputs[0],sp.inputs[0])
    nt.links.new(sp.outputs[1],p.inputs['Roughness']); nt.links.new(sp.outputs[2],p.inputs['Metallic'])
    t3=N.new('ShaderNodeTexImage'); t3.image=inn; nm=N.new('ShaderNodeNormalMap'); nt.links.new(t3.outputs[0],nm.inputs['Color']); nt.links.new(nm.outputs[0],p.inputs['Normal'])
    print('flattened',m.name,'f=',f)
