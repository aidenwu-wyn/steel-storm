# Saves the meshes in a Blender file as a .glb for tools/convert-model.js. Parts without a material get one named after themselves, so the converter can tell them apart.
# Run: Blender -b --factory-startup --disable-autoexec IN.blend --python tools/blend-to-glb.py -- OUT.glb
import bpy, bmesh, sys
for o in list(bpy.context.scene.objects):
    if o.type != "MESH": bpy.data.objects.remove(o); continue
    # Copy the shape into a new mesh (a part may still be open for editing), and make every side face outward, or it can look inside out.
    m = bpy.data.meshes.new(o.name); b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(m); b.free()
    old = [x for x in o.data.materials if x]
    for x in old or [bpy.data.materials.new(o.name)]: m.materials.append(x)
    n = bpy.data.objects.new(o.name + " copy", m); n.matrix_world = o.matrix_world.copy(); bpy.context.scene.collection.objects.link(n); bpy.data.objects.remove(o)
bpy.ops.export_scene.gltf(filepath=sys.argv[sys.argv.index("--") + 1], export_format="GLB", export_apply=True, export_animations=False)
