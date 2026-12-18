"""
Export one of Tejas's "Step-up" Blender scenes for the sticker-bomb Object view.

    blender -b Step-up-lime.blend -P export_bomb_model.py -- public/models/lime
    (or, with the bpy pip module:  python export_bomb_model.py Step-up-lime.blend public/models/lime)

Writes <out>.glb (model + the hidden backdrop, modifiers applied) and <out>.json
(camera, lights, world colour, spin pivot and axis), all in Blender's Z-up
coordinates. The app converts to three.js Y-up.

Then compress the textures (the meshes stay exact, no simplifying):
    npx @gltf-transform/cli optimize in.glb out.glb --compress false --simplify false \
        --texture-compress webp --texture-size 2048
"""
import bpy, sys, os, json, mathutils

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
if bpy.data.filepath == "" or len(argv) == 2:
    bpy.ops.wm.open_mainfile(filepath=argv[0])
out = argv[-1]
s = bpy.context.scene
s.frame_set(1)
dg = bpy.context.evaluated_depsgraph_get()

info = {"camera": {}, "lights": [], "world": list(s.world.node_tree.nodes["Background"].inputs[0].default_value)[:3]}
c = s.camera
info["camera"] = {"matrix": [list(r) for r in c.matrix_world], "lens": c.data.lens, "sensor": c.data.sensor_width,
                  "res": [s.render.resolution_x, s.render.resolution_y]}
for o in s.objects:
    if o.type != 'LIGHT' or o.hide_render:
        continue
    loc, rot, sc = o.evaluated_get(dg).matrix_world.decompose()
    L = o.data
    info["lights"].append({
        "name": o.name, "type": L.type, "energy": L.energy, "color": list(L.color),
        "pos": list(loc), "quat": [rot.x, rot.y, rot.z, rot.w],
        "size": [L.size * sc.x, (L.size_y if L.shape in ('RECTANGLE', 'ELLIPSE') else L.size) * sc.y] if L.type == 'AREA' else None,
    })

models = [o for o in s.objects if o.type == 'MESH' and not o.hide_render and o.name != 'Plane']
pts = []
for o in models:
    oe = o.evaluated_get(dg)
    pts += [oe.matrix_world @ mathutils.Vector(b) for b in oe.bound_box]
mn = mathutils.Vector([min(p[i] for p in pts) for i in range(3)])
mx = mathutils.Vector([max(p[i] for p in pts) for i in range(3)])
centre = (mn + mx) / 2

# Spin on the model's own axis: the local Z (its modelled "up") of its biggest part.
# The origin of its top-level parent (the empty Tejas places) anchors the axis.
main = max(models, key=lambda o: len(o.data.vertices))
root = main
while root.parent:
    root = root.parent
axis = (main.matrix_world.to_3x3() @ mathutils.Vector((0, 0, 1))).normalized()
origin = root.matrix_world.translation
# Pivot = the point on that axis closest to the model's centre, so it turns in place.
pivot = origin + axis * (centre - origin).dot(axis)
# If the parent sits well off to the side (not on the model's axis), turn around the model's centre instead.
if (pivot - centre).length > 0.03:
    pivot = centre
info.update({"axis": list(axis), "pivot": list(pivot), "centre": list(centre), "size": list(mx - mn), "axisFrom": root.name})

# glTF can't carry a Mix Shader: flatten it into one set of textures first
here = os.path.dirname(os.path.abspath(__file__))
for m in bpy.data.materials:
    if m.users and m.node_tree and any(n.type == 'MIX_SHADER' for n in m.node_tree.nodes) and any(o.active_material == m for o in models):
        sys.path.insert(0, here)
        from flatten_mix_shader import flatten
        flatten(m)

# glTF can't carry a Bump node: wire the normal map straight through (the app re-adds the bump)
for m in bpy.data.materials:
    if not m.node_tree:
        continue
    nt = m.node_tree
    for n in list(nt.nodes):
        if n.type == 'BUMP' and n.inputs['Normal'].is_linked and n.outputs['Normal'].is_linked:
            src = n.inputs['Normal'].links[0].from_socket
            for l in list(n.outputs['Normal'].links):
                nt.links.new(src, l.to_socket)
            nt.nodes.remove(n)

for o in s.objects:
    o.hide_set(False)
bpy.ops.object.select_all(action='DESELECT')
backdrop = s.objects.get('Plane')
for o in s.objects:
    if o.type == 'EMPTY' or o in models:
        o.select_set(True)
# The backdrop goes in too (hidden in the app) when it renders in Blender: it bounces light onto the model.
if backdrop and not backdrop.hide_render:
    backdrop.select_set(True)
info["backdrop"] = bool(backdrop and not backdrop.hide_render)
bpy.ops.export_scene.gltf(filepath=out + ".glb", export_format='GLB', use_selection=True, export_apply=True,
                          export_animations=False, export_yup=True, export_image_format='AUTO',
                          export_lights=False, export_cameras=False)
json.dump(info, open(out + ".json", "w"), indent=1)
print("exported", out)
