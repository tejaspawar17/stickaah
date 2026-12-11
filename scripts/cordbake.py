"""
Bakes the knitted-cord border strip for the Knit finish (Tejas, 11 Dec:
"stitch pattern runs along the border", reference = a knitted folder icon).

Real yarn geometry, not a painted texture: a rounded cord core with a single
column of knit stitches (V legs) running along it. Each leg is two twisted
plies. Rendered top-down with an orthographic camera in Cycles:
  public/textures/bakes/cord_shade.png   lit grey, soft studio light + AO
  public/textures/bakes/cord_height.png  height, 16-bit
The strip is STITCHES stitches long (tiles seamlessly along its length) and
one cord wide. Run:  blender -b -P scripts/cordbake.py -- <out dir>
"""
import bpy, math, sys, os

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "."
STITCHES = 8          # stitches along the strip
PITCH = 0.5           # stitch length along the cord
W = 1.0               # cord width (the strip's height in the image)
PX = 256              # pixels per unit

bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
s.render.engine = "CYCLES"
s.cycles.device = "CPU"
s.render.resolution_x = int(STITCHES * PITCH * PX)
s.render.resolution_y = int(W * PX)
s.cycles.samples = 64
s.cycles.use_denoising = False
w = bpy.data.worlds.new("W"); s.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
w.node_tree.nodes["Background"].inputs[1].default_value = 0.3

cam = bpy.data.cameras.new("C"); cam.type = "ORTHO"; cam.ortho_scale = STITCHES * PITCH
co = bpy.data.objects.new("C", cam); s.collection.objects.link(co)
co.location = (STITCHES * PITCH / 2, 0, 3); s.camera = co

R_CORE = 0.44
def core_z(y):
    """Top of the cord core: a squashed half-round."""
    t = max(0.0, 1 - (y / R_CORE) ** 2)
    return 0.62 * R_CORE * math.sqrt(t)

def curve(name, pts, radius):
    cd = bpy.data.curves.new(name, "CURVE"); cd.dimensions = "3D"
    cd.bevel_depth = radius; cd.bevel_resolution = 4; cd.use_fill_caps = True
    sp = cd.splines.new("POLY"); sp.points.add(len(pts) - 1)
    for p, (x, y, z, r) in zip(sp.points, pts):
        p.co = (x, y, z, 1); p.radius = r
    ob = bpy.data.objects.new(name, cd); s.collection.objects.link(ob)
    return ob

# Core: a long half-buried tube, longer than the frame so the ends never show
core_pts = [(x * 0.25 - PITCH * 2, 0, 0, 1) for x in range(int((STITCHES + 4) * PITCH / 0.25) + 1)]
curve("core", core_pts, R_CORE * 0.9)
bpy.data.objects["core"].scale = (1, 1, 0.55)

LEG_R = 0.13
PLY_R = 0.088
TURNS = 1.3
N = 40
for i in range(-2, STITCHES + 2):
    x0 = i * PITCH
    for side in (-1, 1):
        # top outer corner -> bottom middle; the V points along +x
        ax, ay = x0, side * 0.4
        bx, by = x0 + PITCH * 1.15, side * 0.03
        for ply in range(2):
            pts = []
            for k in range(N + 1):
                t = k / N
                cx = ax + (bx - ax) * t
                cy = ay + (by - ay) * t
                # sits on the core, swells in the middle, tucks in at both ends
                lift = math.sin(math.pi * t)
                cz = core_z(cy) + LEG_R * (-0.7 + 1.6 * lift)
                th = t * TURNS * 2 * math.pi + ply * math.pi + side * 0.7
                # twist around the leg's own axis (across + up)
                oy = math.cos(th) * PLY_R * 0.7
                oz = math.sin(th) * PLY_R * 0.7
                rad = 0.8 + 0.25 * lift
                pts.append((cx, cy + oy, cz + oz, rad))
            curve(f"leg{i}_{side}_{ply}", pts, PLY_R)


def emit_height(zmin, zmax):
    m = bpy.data.materials.new("h"); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial"); em = nt.nodes.new("ShaderNodeEmission")
    geo = nt.nodes.new("ShaderNodeNewGeometry"); sep = nt.nodes.new("ShaderNodeSeparateXYZ"); mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs[1].default_value = zmin; mr.inputs[2].default_value = zmax
    nt.links.new(geo.outputs["Position"], sep.inputs[0]); nt.links.new(sep.outputs[2], mr.inputs[0])
    nt.links.new(mr.outputs[0], em.inputs[0]); nt.links.new(em.outputs[0], out.inputs[0])
    return m

def yarn():
    m = bpy.data.materials.new("yarn"); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (0.75, 0.75, 0.75, 1)
    b.inputs["Roughness"].default_value = 0.85
    b.inputs["Sheen Weight"].default_value = 0.6
    return m

def set_all(mat):
    for ob in s.objects:
        if ob.type == "CURVE":
            ob.data.materials.clear(); ob.data.materials.append(mat)

def render(path, data):
    s.view_settings.view_transform = "Raw" if data else "Standard"
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_mode = "RGB"
    s.render.image_settings.color_depth = "16" if data else "8"
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)

# Light: soft key from the top left plus the white sky, so gaps fall into shadow
ld = bpy.data.lights.new("key", "AREA"); ld.energy = 120; ld.size = 3
lo = bpy.data.objects.new("key", ld); s.collection.objects.link(lo)
lo.location = (-1, 2.5, 4); lo.rotation_euler = (math.radians(-30), math.radians(-15), 0)

# Sky light only: the strip must shade the same at every stitch so it tiles
# without visible light patches; the app adds its own 3D light on top
lo.hide_render = True
w.node_tree.nodes["Background"].inputs[1].default_value = 1.0
set_all(yarn())
s.cycles.samples = 96
render(os.path.join(OUT, "cord_shade.png"), False)
lo.hide_render = True
set_all(emit_height(0, 0.62 * R_CORE + 2 * LEG_R + PLY_R))
s.cycles.samples = 8
render(os.path.join(OUT, "cord_height.png"), True)
