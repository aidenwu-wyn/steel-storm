# Turns the downloaded trees, rocks, and buildings into js/models/scenery.js. Run from the game folder:
#   Blender -b --factory-startup --python tools/make-scenery.py
# Each model is trimmed, and all its colors are painted onto one small picture. Every shape stands on the ground (y = 0), and is made to fit in the game (js/render.js).
import bpy, bmesh, math, os, base64, json
from array import array
from mathutils import Matrix, Vector
HERE = os.getcwd(); FROM = HERE + "/assets/models/scenery/"; TMP = bpy.app.tempdir
pics, parts = {}, {}

def load(name, skip=()): # every part, moved to its real place
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=FROM + name + ".glb"); out = {}
    for o in [o for o in bpy.context.scene.objects if o.type == "MESH"]:
        m = o.data.copy(); m.transform(o.matrix_world)
        if o.matrix_world.determinant() < 0: m.flip_normals()
        if any(s in o.name for s in skip): continue
        size = max(max(v.co[i] for v in m.vertices) - min(v.co[i] for v in m.vertices) for i in range(3)); out[o.name] = edit(m, lambda b: bmesh.ops.remove_doubles(b, verts=b.verts, dist=size * 1e-4))
    for o in list(bpy.context.scene.objects): bpy.data.objects.remove(o)
    return out
def edit(m, work): b = bmesh.new(); b.from_mesh(m); work(b); b.to_mesh(m); b.free(); return m
def cut(m, at, away): # cuts straight through, and removes the side that away points to
    return edit(m, lambda b: bmesh.ops.bisect_plane(b, geom=[*b.verts, *b.edges, *b.faces], plane_co=at, plane_no=away, dist=1e-4, clear_outer=True))
def join(meshes, name): # one object out of many
    for o in bpy.context.selected_objects: o.select_set(False)
    objs = []
    for m in meshes: o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o); o.select_set(True); objs.append(o)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    return bpy.context.view_layer.objects.active
def slim(o, ratio=None, flat=None):
    d = o.modifiers.new("slim", "DECIMATE")
    if flat: d.decimate_type = "DISSOLVE"; d.angle_limit = math.radians(flat); d.delimit = {"MATERIAL", "UV"}
    else: d.ratio = ratio
    bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier=d.name); return o
def picture(img, file, kind="JPEG", quality=82):
    s = bpy.context.scene.render.image_settings; s.file_format = kind; s.quality = quality; s.color_mode = "RGB"
    bpy.context.scene.view_settings.view_transform = "Standard"; img.save_render(TMP + file, scene=bpy.context.scene); return "data:image/jpeg;base64," + base64.b64encode(open(TMP + file, "rb").read()).decode()
def leafy(name, img, size): # a color picture and a separate see-through picture, so the edges of the leaves stay clean
    img = img.copy(); img.scale(size, size); n = size * size * 4; px = array("f", bytes(n * 4)); img.pixels.foreach_get(px); a = array("f", px)
    for i in range(0, n, 4): a[i] = a[i + 1] = a[i + 2] = px[i + 3]; a[i + 3] = px[i + 3] = 1
    for kind, data in (("", px), ("_see", a)): j = bpy.data.images.new(name + kind, size, size); j.pixels.foreach_set(data); pics[name + kind] = picture(j, name + kind + ".jpg")
def color_of(mat): # the picture a material gets its color from
    n = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"]
    while n.links and n.links[0].from_node.type != "TEX_IMAGE": n = next(i for i in n.links[0].from_node.inputs if i.links)
    return n.links[0].from_node.image if n.links else None
def bake(o, name, size=1024, calm=0): # paints all the colors of a model onto one picture
    sc = bpy.context.scene; sc.render.engine = "CYCLES"; sc.cycles.samples = 1; sc.cycles.device = "CPU"; m = o.data
    old = m.uv_layers.active.name; new = m.uv_layers.new(name="sheet"); m.uv_layers.active = new
    bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.uv.smart_project(angle_limit=math.radians(50), island_margin=0.004); bpy.ops.object.mode_set(mode="OBJECT")
    img = bpy.data.images.new(name, size, size)
    for mat in m.materials:
        t = mat.node_tree; p = next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED"); src = p.inputs["Base Color"].links[0].from_socket if p.inputs["Base Color"].links else None; e = t.nodes.new("ShaderNodeEmission")
        if src: t.links.new(src, e.inputs[0])
        else: e.inputs[0].default_value = p.inputs["Base Color"].default_value
        u = t.nodes.new("ShaderNodeUVMap"); u.uv_map = old
        for n in t.nodes:
            if n.type == "TEX_IMAGE" and not n.inputs[0].links: t.links.new(u.outputs[0], n.inputs[0])
        t.links.new(e.outputs[0], next(n for n in t.nodes if n.type == "OUTPUT_MATERIAL").inputs[0]); s = t.nodes.new("ShaderNodeTexImage"); s.image = img; t.nodes.active = s
    bpy.ops.object.bake(type="EMIT", margin=6)
    if calm: # less bright colors
        px = array("f", bytes(size * size * 16)); img.pixels.foreach_get(px)
        for i in range(0, len(px), 4):
            g = px[i] * 0.3 + px[i + 1] * 0.6 + px[i + 2] * 0.1
            for k in range(3): px[i + k] += (g - px[i + k]) * calm
        img.pixels.foreach_set(px)
    pics[name] = picture(img, name + ".jpg"); return o
def add(name, m, pic, size, mid=None, base=None, normals=None): # saves a shape. size: how big it is in the game for each unit in the file
    m.calc_loop_triangles(); P, N, U = [], [], []; uv = (m.uv_layers.get("sheet") or m.uv_layers.active).data; xs = [v.co for v in m.vertices]
    lo, hi = [min(v[i] for v in xs) for i in range(3)], [max(v[i] for v in xs) for i in range(3)]; mid = mid or ((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2); base = lo[2] if base is None else base
    size = size if isinstance(size, tuple) else (size,) * 3
    for t in m.loop_triangles:
        for k, l in enumerate(t.loops):
            v = m.vertices[m.loops[l].vertex_index].co; p = Vector(((v.x - mid[0]) * size[0], (v.z - base) * size[2], -(v.y - mid[1]) * size[1])); n = Vector(t.split_normals[k]); n = Vector((n.x / size[0], n.z / size[2], -n.y / size[1])).normalized()
            if normals: n = normals(p)
            P.extend(p); N.extend(n); U.extend(uv[l].uv)
    most = max(map(abs, P)); b = lambda kind, list_: base64.b64encode(array(kind, list_).tobytes()).decode(); ulo = [min(U[i::2]) for i in (0, 1)]; uhi = [max(U[i::2]) for i in (0, 1)]
    parts[name] = dict(pic=pic, most=most, p=b("h", [round(x / most * 32767) for x in P]), n=b("b", [round(x * 127) for x in N]), u=b("H", [round(min(1, max(0, x)) * 65535) for x in U]))
    print("MADE", name, len(P) // 9, "triangles", [round(min(P[i::3]), 2) for i in range(3)], [round(max(P[i::3]), 2) for i in range(3)], "uv", [round(x, 2) for x in ulo + uhi])

def forest():
    d = load("low_poly_forest_tree_pack"); d = {k: m for k, m in d.items() if k.startswith("Background")}; first = next(iter(d.values()))
    leafy("forest", color_of(first.materials[0]), 1024)
    for k, m in d.items():
        i = k.split("_Atlas")[1]; i = int(i[1:4]) if i.startswith(".") else 0; tall = max(v.co.z for v in m.vertices) - min(v.co.z for v in m.vertices)
        add("tree%d" % i if i < 8 else "bush%d" % (i - 8), m, "forest", 1 / tall, normals=lambda p: Vector((p.x * 3, 0.35 + p.y * 0.4, p.z * 3)).normalized())
def palm():
    d = load("realistic_palm_tree_4_free"); leaf = next(m for k, m in d.items() if "Leaf" in k); trunk = next(m for k, m in d.items() if "Trunk" in k)
    leafy("palm", color_of(leaf.materials[0]), 512); base = min(v.co.z for v in trunk.vertices); tall = max(v.co.z for v in leaf.vertices) - base
    def fewer(b): # keep some of the leaves
        left, one = set(b.faces), []
        while left:
            todo, g = [left.pop()], []
            while todo:
                f = todo.pop(); g.append(f)
                for v in f.verts:
                    for q in v.link_faces:
                        if q in left: left.remove(q); todo.append(q)
            one.append(g)
        one.sort(key=lambda g: (sum(f.calc_center_median().z for f in g) / len(g))); print("palm leaves", len(one), "triangles", len(one[0]), len(one[-1]))
        bmesh.ops.delete(b, geom=[f for i, g in enumerate(one) if PALM(i, len(one)) for f in g], context="FACES")
    edit(leaf, fewer); o = slim(join([leaf], "leaf"), min(1, 900 / max(1, len(leaf.polygons)))); add("palmLeaf", o.data, "palm", 1 / tall, (0, 0), base, lambda p: Vector((p.x * 2, 0.9, p.z * 2)).normalized())
    o = bake(slim(join([trunk], "trunk"), 0.2), "palmTrunk", 256); add("palmTrunk", o.data, "palmTrunk", 1 / tall, (0, 0), base)
PALM = lambda i, n: i % 3 != 0
def rocks():
    d = load("free_rock_assets_pack"); img = color_of(next(iter(d.values())).materials[0]).copy(); img.scale(1024, 1024); pics["rocks"] = picture(img, "rocks.jpg")
    big = sorted(d.values(), key=lambda m: -len(m.polygons)); n = 0
    for m in sorted(d.values(), key=lambda m: -min(max(v.co[i] for v in m.vertices) - min(v.co[i] for v in m.vertices) for i in range(3)))[:6]: # the six thickest ones
        size = [max(v.co[i] for v in m.vertices) - min(v.co[i] for v in m.vertices) for i in range(3)]; o = slim(join([m], "rock"), min(1, 260 / len(m.polygons)))
        add("rock%d" % n, o.data, "rocks", (2.1 / size[0], 2.1 / size[1], 1.75 / size[2])); n += 1 # about as big as the ball that stops shells and tanks
def house():
    d = load("house", ("ground", "drain", "lock")); M = 11.0 # the middle, front to back
    door = next(m for k, m in d.items() if k.startswith("door")); chimney = next(m for k, m in d.items() if k.startswith("chimney")); gone = {id(door), id(chimney)}
    # The front has an extra room that would stick out of its hit box, so use the back for both sides. Then make it shorter, because the game's houses are nearly square.
    A, B = -14.5, 20.0; walls, roof, doors = [], [], []
    for k, m in d.items():
        if id(m) in gone: continue
        if "small" in k: continue
        if "window" in k: m = slim(join([m], "window"), 0.3).data # frames don't need all their tiny edges
        ps = []
        for lo, hi, move in ((None, A, 0), (B, None, A - B)):
            q = m.copy(); cut(q, (0, M, 0), (0, -1, 0))
            if hi is not None: cut(q, (hi, 0, 0), (1, 0, 0))
            if lo is not None: cut(q, (lo, 0, 0), (-1, 0, 0))
            if not q.polygons: continue
            q.transform(Matrix.Translation((move, 0, 0))); ps.append(q); r = q.copy(); r.transform(Matrix.Translation((0, 2 * M, 0)) @ Matrix.Scale(-1, 4, (0, 1, 0))); r.flip_normals(); ps.append(r)
        (roof if k.startswith("roof") else walls).extend(ps)
    c = [sum((v.co[i] for v in door.vertices)) / len(door.vertices) for i in range(3)]
    for s in (1, -1): q = door.copy(); q.transform(Matrix.Translation((-8, M + s * 37.4, 0)) @ Matrix.Rotation(-s * math.pi / 2, 4, "Z") @ Matrix.Translation((-c[0], -c[1], 0))); doors.append(q)
    roof.append(chimney); w = join(walls, "walls"); r = join(roof, "roof"); slim(w, flat=8); slim(r, flat=8)
    print("house size", [(round(min(v.co[i] for v in x.data.vertices), 1), round(max(v.co[i] for v in x.data.vertices), 1)) for x in (w, r) for i in range(3)])
    e = join(doors, "doors"); kinds = [k for k, x in enumerate((w, r, e)) for _ in x.data.polygons]; all_ = join([w.data, r.data, e.data], "all"); all_.data.attributes.new("part", "INT", "FACE").data.foreach_set("value", kinds)
    o = bake(all_, "house"); keep = {}
    for name, want in (("houseWall", (0, 2)), ("houseRoof", (1,)), ("houseUpper", (0,))):
        q = o.data.copy(); keep[name] = edit(q, lambda b: bmesh.ops.delete(b, geom=[f for f in b.faces if f[b.faces.layers.int["part"]] not in want], context="FACES"))
    xs = [v.co.x for v in keep["houseWall"].vertices]; X0, X1 = -71.6, 71.0 - (B - A); mid = ((X0 + X1) / 2, M); k = (2 / (X1 - X0), 2 / 75, 1 / 38) # walls go from -1 to 1, and are 1 high
    add("houseWall", cut(keep["houseWall"], (0, 0, 0), (0, 0, -1)), "house", k, mid, 0)
    up = cut(keep["houseUpper"], (0, 0, 9.5), (0, 0, -1)); add("houseUpper", up, "house", (k[0], k[1], 1 / 28.5), mid, 9.5); add("houseRoof", keep["houseRoof"], "house", k, mid, 38)
def building(): d = load("building"); o = join([m for m in d.values()], "b"); bake(o, "building", calm=0.4); add("building", o.data, "building", (2 / 5.81, 2 / 5.9, 1 / 5.78))
def warehouse(): d = load("warehouse_building", ("Object001",)); o = bake(join(list(d.values()), "w"), "warehouse"); add("warehouse", o.data, "warehouse", (2 / 16.38, 2 / 22.58, 1 / 6.6), None, -0.1)
def tent():
    d = load("tent"); m = [m for k, m in d.items() if any(s in k for s in ("krisha", "osnova_osnova", "virezka"))]; o = join(m, "t"); slim(o, 0.45); bake(o, "tent", 512); add("tent", o.data, "tent", 1 / 100, (0, 0), 0)

forest(); palm(); rocks(); house(); building(); warehouse(); tent()
out = "\"use strict\";\n// Made by tools/make-scenery.py, so don't edit it by hand. These models are from Sketchfab, CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/), changed: resized, trimmed, and repainted onto one picture each.\n"
for t, by, u in (("Low Poly Forest Tree Pack", "99.Miles", "low-poly-forest-tree-pack-5ff5a51e74324845a4e4905f182dfb2b"), ("Realistic Palm Tree 4 Free", "Next Spring", "realistic-palm-tree-4-free-917c18d6b2d04d33950dea6e20bc074f"), ("Free Rock Assets Pack", "JonhGillessen", "free-rock-assets-pack-227f976b7675401e978858ddcb7fc0b1"), ("House", "Mateusz Woliński", "house-e70c4aebc911429ba9a894b38146892c"), ("Building", "altncaglar", "building-b3295edbc6ee4023978c2209df0d9a35"), ("Warehouse Building", "OmegaRedZA", "warehouse-building-0c37b0f92cb54e07a1e1c6c3df9f8439"), ("Tent", "VENIKAMEN", "tent-979c0784868b4fdeb2b4563f65e0b5b4")): out += f"// \"{t}\" by {by}: https://sketchfab.com/3d-models/{u}\n"
open(HERE + "/js/models/scenery.js", "w").write(out + "globalThis.SCENERY = " + json.dumps(dict(pics=pics, parts=parts), separators=(",", ":")) + ";\n")
print("MADE pictures", {k: len(v) // 1365 for k, v in pics.items()}, "KB, file", os.path.getsize(HERE + "/js/models/scenery.js") // 1024, "KB")
