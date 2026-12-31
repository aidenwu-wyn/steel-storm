# Makes the smooth planes, tanks, and battleship as .glb files for tools/convert-model.js. Run from the game folder:
#   Blender -b --factory-startup --python tools/make-planes.py
# The B-17 comes from a downloaded model: cleaned up, made the same on both sides, and slimmed down. The MiG-29 and Typhoon are built here from scratch.
# Everything below uses the game's directions: x to the side, y up, z forward, in meters.
import bpy, bmesh, math, os, re
from array import array
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
HERE = os.getcwd(); HEAVY = HERE + "/assets/models/vehicles/"; LIGHT = HERE + "/assets/models/light/vehicles/"
KINDS = ["body", "glass", "steel", "track", "mark", "decal", "wood"] # mark: the team color. decal: only shown with the original colors

def fresh(): bpy.ops.wm.read_factory_settings(use_empty=True)
def load(name): # the model as one mesh, in the game's directions
    fresh(); bpy.ops.import_scene.gltf(filepath=HEAVY + name + ".glb"); b = bmesh.new()
    for o in [o for o in bpy.context.scene.objects if o.type == "MESH"]:
        o.data.transform(o.matrix_world); b.from_mesh(o.data)
    bmesh.ops.transform(b, matrix=Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1))), verts=b.verts)
    bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-4)
    for l in list(b.loops.layers.uv): b.loops.layers.uv.remove(l)
    return b
def slice_(b, at, facing, where=lambda c: True): # a clean cut through the faces picked by where, without removing anything
    f = [f for f in b.faces if where(f.calc_center_median())]; e = {e for x in f for e in x.edges}; v = {v for x in f for v in x.verts}
    bmesh.ops.bisect_plane(b, geom=[*v, *e, *f], plane_co=at, plane_no=facing, dist=1e-5)
def remove(b, where): bmesh.ops.delete(b, geom=[f for f in b.faces if where(f.calc_center_median())], context="FACES")
def fill(b, most=400): bmesh.ops.holes_fill(b, edges=[e for e in b.edges if e.is_boundary], sides=most)
def pieces(b):
    left = set(b.faces); out = []
    while left:
        todo = [left.pop()]; one = []
        while todo:
            f = todo.pop(); one.append(f)
            for e in f.edges:
                for g in e.link_faces:
                    if g in left: left.remove(g); todo.append(g)
        out.append(one)
    return out
def mirror(b): # keep the +x side, and copy it to the other
    slice_(b, (0, 0, 0), (1, 0, 0)); remove(b, lambda c: c.x < 0)
    for v in b.verts:
        if abs(v.co.x) < 1e-3: v.co.x = 0
    g = bmesh.ops.duplicate(b, geom=[*b.verts, *b.edges, *b.faces])["geom"]
    for v in g:
        if isinstance(v, bmesh.types.BMVert): v.co.x *= -1
    bmesh.ops.reverse_faces(b, faces=[f for f in g if isinstance(f, bmesh.types.BMFace)]); bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-4)
def slim(b, most):
    m = bpy.data.meshes.new("slim"); b.to_mesh(m); o = bpy.data.objects.new("slim", m); bpy.context.scene.collection.objects.link(o); n = sum(len(f.verts) - 2 for f in b.faces)
    d = o.modifiers.new("d", "DECIMATE"); d.ratio = min(1, most / n); d.use_symmetry = True; d.symmetry_axis = "X"
    out = bmesh.new(); out.from_mesh(o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()); bpy.data.objects.remove(o); return out
def save(b, name, sharp=38, outward=True, look=None):
    if outward: bmesh.ops.recalc_face_normals(b, faces=b.faces)
    back = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1))); bmesh.ops.transform(b, matrix=back, verts=b.verts)
    bmesh.ops.triangulate(b, faces=b.faces); m = bpy.data.meshes.new(name); b.to_mesh(m)
    for o in list(bpy.context.scene.objects): bpy.data.objects.remove(o)
    for k in KINDS: m.materials.append(bpy.data.materials.new(k))
    m.shade_smooth(); m.set_sharp_from_angle(angle=math.radians(sharp)); o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o)
    if look:
        if not m.uv_layers: m.uv_layers.new(name="UVMap")
        weathered([o], name, plane=True, **look)
    bpy.ops.export_scene.gltf(filepath=LIGHT + name + ".glb", export_format="GLB", export_animations=False)
    print("MADE", name, len(m.polygons), "triangles", [round(f(v.co[i] for v in m.vertices), 2) for f in (min, max) for i in range(3)])
def paint(b, kind, where):
    for f in b.faces:
        if where(f.calc_center_median()): f.material_index = KINDS.index(kind)

def marks(b, wing, fin): # team colors painted right on the wings (from how far out to how far out) and the tail (from how high to how high)
    for x in wing:
        for s in (1, -1): slice_(b, (s * x, 0, 0), (1, 0, 0), lambda c: c.x * s > 1)
    for y in fin: slice_(b, (0, y, 0), (0, 1, 0), lambda c: c.z < -1)
    paint(b, "mark", lambda c: wing[0] < abs(c.x) < wing[1] or (c.z < -1 and fin[0] < c.y < fin[1]))

def b17():
    b = load("vintage-four-engine-bomber"); p = sorted(pieces(b), key=len); bmesh.ops.delete(b, geom=[f for x in p[:-1] for f in x], context="FACES") # loose wheel and mast
    under = lambda c: c.y < -0.09
    slice_(b, (0, -0.127, 0), (0, 1, 0), under); remove(b, lambda c: c.y < -0.127) # wheels and their doors
    wide = lambda c: abs(c.x) > 0.12 and c.z > 0.3
    slice_(b, (0, 0, 0.392), (0, 0, 1), wide); remove(b, lambda c: wide(c) and c.z > 0.392) # propellers, because the game adds ones that spin
    end = lambda c: abs(c.x) > 0.25 and c.z < -0.3
    slice_(b, (0.305, 0, 0), (1, 0, 0), end); slice_(b, (-0.305, 0, 0), (1, 0, 0), end); remove(b, lambda c: abs(c.x) > 0.305 and c.z < -0.3) # the two extra tail fins, which a B-17 doesn't have
    mirror(b); fill(b); b = slim(b, 7000)
    bmesh.ops.scale(b, vec=(6.7, 6.7, 6.7), verts=b.verts); bmesh.ops.translate(b, vec=(0, 0.35, 0), verts=b.verts)
    mid = lambda c: abs(c.x) < 0.6
    slice_(b, (0, 0, 4.0), (0, 0, 1), mid) # nose window
    for z in (3.5, 2.75): slice_(b, (0, 0, z), (0, 0, 1), lambda c: mid(c) and c.y > 0.3)
    slice_(b, (0, 0.42, 0), (0, 1, 0), lambda c: mid(c) and 2.7 < c.z < 3.55)
    paint(b, "glass", lambda c: mid(c) and (c.z > 4.0 or (2.75 < c.z < 3.5 and c.y > 0.42)))
    marks(b, (4.6, 5.5), (1.4, 1.9)); save(b, "bomber-b17")

def drawing(): # tools for building a plane from smooth shapes
    fresh(); b = bmesh.new()
    def loft(rings, kind="body", caps=(True, True)):
        k = KINDS.index(kind); R = [[b.verts.new(p) for p in r] for r in rings]; n = len(R[0])
        for r, q in zip(R, R[1:]):
            for i in range(n): b.faces.new((r[i], r[(i + 1) % n], q[(i + 1) % n], q[i])).material_index = k
        for r, on in ((R[0], caps[0]), (R[-1], caps[1])):
            if on: b.faces.new(r).material_index = k
    def ease(rows, steps): # a smooth curve through the rows
        out = []
        for i in range(len(rows) - 1):
            p0, p1, p2, p3 = rows[max(0, i - 1)], rows[i], rows[i + 1], rows[min(len(rows) - 1, i + 2)]; h = p2[0] - p1[0]
            a, c = [(y - x) / (p2[0] - p0[0]) * h for x, y in zip(p0, p2)], [(y - x) / (p3[0] - p1[0]) * h for x, y in zip(p1, p3)]
            for k in range(steps):
                t = k / steps; out.append([(2*t**3 - 3*t*t + 1) * p1[j] + (t**3 - 2*t*t + t) * a[j] + (3*t*t - 2*t**3) * p2[j] + (t**3 - t*t) * c[j] for j in range(len(p1))]); out[-1][0] = p1[0] + h * t
        return out + [list(rows[-1])]
    def hull(rows, n=28, steps=3, x=0, **k): # rows: how far forward, half width, bottom, top, squareness (2 is round)
        rings = []
        for z, w, lo, hi, e in ease(rows, steps):
            r = []
            for i in range(n):
                t = 2 * math.pi * i / n; c, s = math.cos(t), math.sin(t); r.append((x + w * math.copysign(abs(c) ** (2 / e), c), (lo + hi) / 2 + (hi - lo) / 2 * math.copysign(abs(s) ** (2 / e), s), z))
            rings.append(r)
        loft(rings, **k)
    def wing(root, tip, thick, place, n=9, spans=5): # root and tip: (out, front, back)
        rings = []
        for j in range(spans + 1):
            t = j / spans; out, front, back = [p + (q - p) * t for p, q in zip(root, tip)]; h = (thick[0] + (thick[1] - thick[0]) * t) / 2; r = []
            shape = [(1 - math.cos(math.pi * i / n)) / 2 for i in range(n + 1)]
            for c, s in [(c, 1) for c in shape] + [(c, -1) for c in shape[-2:0:-1]]: r.append(place(out, s * h * (2.6 * math.sqrt(c) * (1 - c) if 0 < c < 1 else 0), front + (back - front) * c))
            rings.append(r)
        loft(rings)
    return b, hull, wing

def nozzle(hull, x, y, r): # an engine's back end, with a dark hole
    hull([(-4.2, r, y - r, y + r, 2), (-4.6, r * .98, y - r * .98, y + r * .98, 2), (-5.2, r * .76, y - r * .76, y + r * .76, 2)], n=20, x=x, kind="steel", caps=(True, False))
    hull([(-5.2, r * .76, y - r * .76, y + r * .76, 2), (-5.19, r * .64, y - r * .64, y + r * .64, 2), (-4.75, r * .68, y - r * .68, y + r * .68, 2)], n=20, x=x, kind="track", steps=1, caps=(False, True))

def mig29():
    b, hull, wing = drawing()
    hull([(5.75, .02, -.03, .01, 2), (5.45, .13, -.13, .13, 2), (4.9, .27, -.25, .29, 2), (4.1, .41, -.36, .45, 2), (3.2, .5, -.38, .56, 2.1), (2.2, .56, -.34, .62, 2.2), (1, .74, -.28, .62, 2.3), (-.5, .98, -.24, .54, 2.4), (-2.2, 1.12, -.2, .44, 2.5), (-3.8, 1.0, -.12, .32, 2.5), (-5.0, .42, .0, .16, 2.3), (-5.5, .2, .03, .13, 2)])
    hull([(3.95, .06, .42, .47, 2), (3.65, .26, .3, .78, 2), (3.15, .37, .3, 1.02, 2), (2.6, .4, .3, 1.1, 2), (2.0, .37, .3, 1.04, 2), (1.6, .33, .3, .95, 2)], kind="glass") # canopy
    hull([(1.8, .34, .3, .99, 2), (1.2, .35, .3, .9, 2), (0, .36, .25, .76, 2), (-1.5, .32, .2, .6, 2), (-3.2, .2, .15, .42, 2)]) # spine
    for s in (1, -1):
        x = s * .86 # the engines sit apart, each with its own intake
        hull([(1.75, .4, -.62, -.1, 4), (1.3, .43, -.86, -.08, 4), (.5, .45, -.92, -.04, 3.6), (-1, .47, -.8, .08, 3), (-2.6, .5, -.66, .26, 2.4), (-4.3, .47, -.5, .42, 2)], x=x)
        hull([(1.765, .34, -.57, -.16, 4), (1.76, .34, -.57, -.16, 4)], x=x, kind="track", steps=1)
        nozzle(hull, x, -.04, .47)
        wing((.3, 3.75, -.5), (1.75, .75, -.5), (.16, .08), lambda o, h, z: (s * o, .2 + h - (o - .3) * .06, z)) # where the wing runs forward along the nose
        wing((1.1, 1.35, -2.5), (4.75, -1.75, -2.75), (.3, .09), lambda o, h, z: (s * o, .1 + h - (o - 1.1) * .03, z))
        hull([(-1.9, .1, -.05, .35, 2.4), (-2.6, .2, -.1, .4, 2.6), (-4.2, .19, -.08, .34, 2.6), (-5.2, .1, .02, .24, 2.4)], n=16, x=s * 1.42)
        wing((1.35, -3.55, -5.15), (3.35, -5.05, -5.75), (.16, .06), lambda o, h, z: (s * o, .08 + h, z)) # tail
        wing((.15, -1.75, -4.75), (2.45, -4.1, -5.05), (.16, .06), lambda o, h, z: (s * (1.42 + (o - .15) * .11 + h), o, z)) # tail fins
    marks(b, (3.55, 4.3), (1.5, 2.15)); save(b, "jet-mig29")

def typhoon():
    b, hull, wing = drawing()
    hull([(5.75, .02, -.13, -.09, 2), (5.45, .12, -.23, .02, 2), (4.9, .25, -.35, .16, 2), (4.1, .39, -.47, .32, 2), (3.2, .5, -.54, .44, 2.1), (2.2, .6, -.55, .5, 2.3), (1, .78, -.56, .55, 2.6), (-.5, .95, -.58, .56, 2.9), (-2.2, 1.02, -.56, .5, 3), (-3.6, .98, -.48, .42, 2.8), (-4.5, .88, -.4, .36, 2.6)])
    hull([(4.0, .06, .3, .36, 2), (3.7, .25, .2, .66, 2), (3.2, .37, .2, .93, 2), (2.6, .41, .2, 1.03, 2), (2.0, .39, .2, 1.0, 2), (1.5, .35, .2, .92, 2)], kind="glass") # canopy
    hull([(1.75, .36, .2, .955, 2), (1.2, .36, .2, .9, 2), (0, .33, .2, .8, 2), (-1.5, .27, .2, .72, 2), (-3.2, .2, .2, .62, 2), (-4.6, .1, .2, .46, 2)]) # spine
    # The curved intake under the nose, and its dark opening
    hull([(2.55, .74, -1.0, -.6, 3.4), (2.3, .78, -1.05, -.5, 3.4), (1.4, .82, -1.04, -.4, 3.4), (.2, .86, -.95, -.3, 3.2), (-1.4, .85, -.78, -.2, 3), (-3.2, .7, -.55, -.1, 2.6)])
    hull([(2.565, .67, -.95, -.65, 3.4), (2.56, .67, -.95, -.65, 3.4)], kind="track", steps=1)
    for s in (1, -1):
        wing((.55, 2.0, -3.75), (4.55, -3.05, -3.95), (.34, .1), lambda o, h, z: (s * o, -.2 + h - (o - .55) * .02, z))
        wing((.35, 3.75, 2.7), (1.85, 2.45, 2.1), (.12, .05), lambda o, h, z: (s * o, .1 + h - (o - .35) * .14, z), spans=3) # small front wing
        hull([(-1.9, .02, -.3, -.26, 2), (-2.3, .1, -.38, -.18, 2), (-3.6, .11, -.39, -.17, 2), (-4.2, .03, -.31, -.25, 2)], n=12, x=s * 4.58) # pod on the wing tip
        nozzle(hull, s * .46, -.02, .44)
    wing((.35, -1.7, -4.55), (2.75, -4.05, -4.85), (.2, .07), lambda o, h, z: (h, o, z)) # tail fin
    marks(b, (3.35, 4.05), (1.7, 2.4)); save(b, "jet-typhoon")

def rafale():
    fresh(); bpy.ops.import_scene.gltf(filepath=HEAVY + "low_poly_dassault_rafale.glb"); sc = bpy.context.scene; b = bmesh.new()
    doors = [o for o in sc.objects if o.type == "MESH" and o.parent.parent and o.parent.parent.name.split("_")[0] in ("bone8", "bone9", "bone10", "bone11", "bone12", "bone13")]
    def low(frame): sc.frame_set(frame); return min((o.matrix_world @ v.co).z for o in doors for v in o.data.vertices)
    sc.frame_set(max((0, 33), key=low)) # when its wheels are up and the doors are closed
    kinds = {"material_12": "body", "material_1": "body", "material_16": "body", "material_6": "body", "material_20": "body", "material_4": "glass", "material_3": "steel", "material_17": "decal", "material_0": "decal", "material_2": "decal", "material_7": "decal"} # the rest is left out: wheels, missiles, and the inside of the cockpit
    # Its own colors: put all the small pictures side by side in one big one
    W, H, sheet, spot, x, y = 1536, 1024, None, {}, 1024, 512; sheet = array("f", bytes(W * H * 16))
    pictures = {o.data.materials[0].name: next(n.image for n in o.data.materials[0].node_tree.nodes if n.type == "TEX_IMAGE") for o in sc.objects if o.type == "MESH" and o.data.materials[0].name in kinds}
    for name, i in sorted(pictures.items(), key=lambda p: -p[1].size[0]):
        w, h = i.size
        if w == 1024: at = (0, 0)
        elif w == 512: at = (1024, 0)
        else:
            if x + w > W: x, y = 1024, y + 136
            at = (x, y); x += w + 8
        spot[name] = (*at, w, h); px = array("f", bytes(w * h * 16)); i.pixels.foreach_get(px)
        for r in range(h): k = ((at[1] + r) * W + at[0]) * 4; sheet[k:k + w * 4] = px[r * w * 4:(r + 1) * w * 4]
    out = bpy.data.images.new("sheet", W, H, alpha=True); out.pixels.foreach_set(sheet); out.filepath_raw = LIGHT + "jet-rafale.png"; out.file_format = "PNG"; out.save()
    dg = bpy.context.evaluated_depsgraph_get()
    for o in [o for o in sc.objects if o.type == "MESH"]:
        kind = kinds.get(o.data.materials[0].name)
        if not kind: continue
        n = len(b.faces); m = o.data.copy(); m.transform(o.evaluated_get(dg).matrix_world); b.from_mesh(m); b.faces.ensure_lookup_table()
        X, Y, w, h = spot[o.data.materials[0].name]; uv = b.loops.layers.uv.active
        for f in b.faces[n:]:
            f.material_index = KINDS.index(kind)
            for l in f.loops: u = l[uv].uv; l[uv].uv = ((X + u.x * w) / W, (Y + u.y * h) / H)
    for v in b.verts: x, y, z = v.co; v.co = ((y - .897) * .59, (z - 2.9) * .59, (x + 1.6) * .59)
    bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-3); b.normal_update(); tree = BVHTree.FromBMesh(b)
    def blocked(f, way): return tree.ray_cast(f.calc_center_median() + f.normal * way * 2e-3, f.normal * way)[0] is not None
    wrong = [f for f in b.faces if blocked(f, 1) and not blocked(f, -1)]; bmesh.ops.reverse_faces(b, faces=wrong); print("turned", len(wrong), "inside-out faces around")
    marks(b, (3.5, 4.2), (1.3, 1.9)); save(b, "jet-rafale", outward=False)

def f22():
    fresh(); bpy.ops.import_scene.gltf(filepath=HEAVY + "low_poly_f22_raptor.glb"); sc = bpy.context.scene; b = bmesh.new()
    parts = [o for o in sc.objects if o.type == "MESH"]; kind = lambda o: int(o.data.materials[0].name.split("_")[1]); wheels = [o for o in parts if kind(o) == 2]
    def low(frame): sc.frame_set(frame); return min((o.matrix_world @ v.co).z for o in wheels for v in o.data.vertices)
    up = max((0, 30), key=low); print("wheels up at", up)
    # Kept: 0 is the plane, 1 the glass, 6 the doors underneath. Left out: wheels, pilot, seat, and missiles.
    W, H, sheet, spot = 384, 256, array("f", bytes(384 * 256 * 16)), {0: (0, 0), 1: (260, 0), 6: (260, 100)}
    for k, at in spot.items():
        i = next(n.image for n in next(o for o in parts if kind(o) == k).data.materials[0].node_tree.nodes if n.type == "TEX_IMAGE"); w, h = i.size; px = array("f", bytes(w * h * 16)); i.pixels.foreach_get(px); spot[k] = (*at, w, h)
        for r in range(h): q = ((at[1] + r) * W + at[0]) * 4; sheet[q:q + w * 4] = px[r * w * 4:(r + 1) * w * 4]
    out = bpy.data.images.new("sheet", W, H, alpha=True); out.pixels.foreach_set(sheet); out.filepath_raw = LIGHT + "jet-f22.png"; out.file_format = "PNG"; out.save()
    for o in parts:
        k = kind(o)
        if k not in spot or o.name == "Object_120": continue # Object_120 is a small screen in the cockpit
        sc.frame_set(0 if k == 6 else up); n = len(b.faces); m = o.data.copy(); m.transform(o.evaluated_get(bpy.context.evaluated_depsgraph_get()).matrix_world); b.from_mesh(m); b.faces.ensure_lookup_table(); X, Y, w, h = spot[k]; uv = b.loops.layers.uv.active
        for f in b.faces[n:]:
            f.material_index = KINDS.index("glass" if k == 1 else "body")
            for l in f.loops: u = l[uv].uv; l[uv].uv = ((X + u.x % 1.0001 * w) / W, (Y + u.y % 1.0001 * h) / H)
    for v in b.verts: x, y, z = v.co; v.co = (-x * 2.28, (z - .2) * 2.28, (y + 1.5) * 2.28)
    bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-3); b.normal_update(); tree = BVHTree.FromBMesh(b)
    def blocked(f, way): return tree.ray_cast(f.calc_center_median() + f.normal * way * 2e-3, f.normal * way)[0] is not None
    wrong = [f for f in b.faces if blocked(f, 1) and not blocked(f, -1)]; bmesh.ops.reverse_faces(b, faces=wrong); print("turned", len(wrong), "inside-out faces around")
    marks(b, (3.2, 3.9), (.97, 1.35)); save(b, "jet-f22", sharp=45, outward=False)

def mig29b(): # the MiG-29 with its own colors
    fresh(); bpy.ops.import_scene.gltf(filepath=HEAVY + "low_poly_mig_29.glb"); sc = bpy.context.scene; b = bmesh.new()
    parts = [o for o in sc.objects if o.type == "MESH"]; kind = lambda o: int(o.data.materials[0].name.split("_")[1]); wheels = [o for o in parts if kind(o) == 5]
    def low(frame): sc.frame_set(frame); return min((o.matrix_world @ v.co).z for o in wheels for v in o.data.vertices)
    sc.frame_set(max((0, 26), key=low)); kinds = {0: "body", 1: "steel", 2: "decal", 3: "glass"} # left out: 4 missiles, 5 wheels, 6 the inside of the cockpit
    W, H, sheet, spot = 512, 256, array("f", bytes(512 * 256 * 16)), {0: (0, 0), 1: (136, 0), 3: (176, 0), 2: (256, 0)}
    for k, at in spot.items(): i = next(n.image for n in next(o for o in parts if kind(o) == k).data.materials[0].node_tree.nodes if n.type == "TEX_IMAGE"); spot[k] = put_picture(sheet, W, i, at)
    keep_picture(sheet, W, H, "jet-mig29-own.png")
    for o in parts:
        k = kind(o)
        if k not in spot or o.name == "Object_138": continue # a small screen in the cockpit
        n = len(b.faces); m = o.data.copy(); m.transform(o.evaluated_get(bpy.context.evaluated_depsgraph_get()).matrix_world); b.from_mesh(m); b.faces.ensure_lookup_table(); fit_uv(b, b.faces[n:], spot[k], W, H)
        for f in b.faces[n:]: f.material_index = KINDS.index(kinds[k])
    for v in b.verts: x, y, z = v.co; v.co = (-x * 3.1, (z - .8) * 3.1, (y + .95) * 3.1)
    bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-3); b.normal_update(); tree = BVHTree.FromBMesh(b)
    def blocked(f, way): return tree.ray_cast(f.calc_center_median() + f.normal * way * 2e-3, f.normal * way)[0] is not None
    bmesh.ops.reverse_faces(b, faces=[f for f in b.faces if KINDS[f.material_index] != "decal" and blocked(f, 1) and not blocked(f, -1)])
    marks(b, (2.35, 2.85), (.75, 1.05)); save(b, "jet-mig29-own", sharp=40, outward=False)

# ---------------- Pictures ----------------
def put_picture(sheet, W, i, at, size=None): # copies a picture onto the big one, and tells where it is
    if size: i = i.copy(); i.scale(*size)
    w, h = i.size; px = array("f", bytes(w * h * 16)); i.pixels.foreach_get(px)
    for r in range(h): k = ((at[1] + r) * W + at[0]) * 4; sheet[k:k + w * 4] = px[r * w * 4:(r + 1) * w * 4]
    return (*at, w, h)
def keep_picture(sheet, W, H, name, size=None):
    out = bpy.data.images.new("sheet", W, H, alpha=name.endswith("png")); out.pixels.foreach_set(sheet)
    if size: out.scale(*size)
    out.filepath_raw = LIGHT + name; out.file_format = "PNG" if name.endswith("png") else "JPEG"; out.save(quality=82)
def fit_uv(b, faces, spot, W, H): # moves each face's piece of picture to its new place
    X, Y, w, h = spot; uv = b.loops.layers.uv.active
    for f in faces:
        c = [sum(l[uv].uv[a] for l in f.loops) / len(f.loops) // 1 for a in (0, 1)]
        for l in f.loops: u = [min(.999, max(.001, l[uv].uv[a] - c[a])) for a in (0, 1)]; l[uv].uv = ((X + u[0] * w) / W, (Y + u[1] * h) / H)

# ---------------- Tanks and ships ----------------
# These are saved in parts: hull, turret, gun, and one wheel. turret and gun are measured from where they turn.
def sorted_parts(turn, sort, spots=None, W=1, H=1): # turn: the model's directions to the game's. sort(name, paint, lowest corner, highest corner): which part and kind each loose piece is, or None to leave it out
    out = {}
    for o in [o for o in bpy.context.scene.objects if o.type == "MESH"]:
        b = bmesh.new(); m = o.data.copy(); m.transform(o.matrix_world); b.from_mesh(m); name, paint_ = o.name, o.data.materials[0].name
        if not b.loops.layers.uv.active: b.loops.layers.uv.new("UVMap")
        for v in b.verts: v.co = turn(*v.co)
        bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-3); uv = b.loops.layers.uv.active
        if spots and paint_ in spots: fit_uv(b, b.faces, spots[paint_], W, H)
        for one in pieces(b):
            vs = {v for f in one for v in f.verts}; lo, hi = [Vector([g(v.co[a] for v in vs) for a in range(3)]) for g in (min, max)]; to = sort(name, paint_, lo, hi)
            if not to: continue
            q = out.get(to[0])
            if not q: q = out[to[0]] = bmesh.new(); q.loops.layers.uv.new("UVMap")
            new = {v: q.verts.new(v.co) for v in vs}; w = q.loops.layers.uv.active
            for f in one:
                try: g = q.faces.new([new[v] for v in f.verts])
                except ValueError: continue
                g.material_index = KINDS.index(to[1])
                for a, c in zip(g.loops, f.loops): a[w].uv = c[uv].uv
    return out
def weathered(objects, name, base, spots, size=1024, zimmerit=False, seed=0, plane=False, under=None): # paints a picture for a model made here: camo, shadows, dirt, scratches, and rain streaks. base, spots: colors like "b09a62"
    sc = bpy.context.scene; sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = 12; sc.render.threads_mode = "FIXED"; sc.render.threads = 3; sc.render.bake.margin = 6; sc.render.bake.use_clear = False
    for o in objects: o.data.uv_layers.active = o.data.uv_layers[0]; o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]; bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.003, area_weight=.3, correct_aspect=False); bpy.ops.object.mode_set(mode="OBJECT")
    im = bpy.data.images.new("weathered", size, size, alpha=False); rgb = lambda h: (*[(int(h[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)], 1); wheel, tall = [], []
    plain = {"glass": "18242a", "steel": "3b3a36", "track": "3a3029", "mark": base, "decal": base, "wood": "6b4f35"}
    for k in bpy.data.materials:
        kind = k.name.replace("kind_", "")
        if kind not in KINDS: continue
        k.use_nodes = True; t = k.node_tree; t.nodes.clear(); N = t.nodes.new; link = t.links.new
        def node(what, inputs={}, **set_):
            n = N(what)
            for a, v in set_.items(): setattr(n, a, v)
            for a, v in inputs.items():
                if hasattr(v, "is_output"): link(v, n.inputs[a])
                else: n.inputs[a].default_value = v
            return n
        math_ = lambda op, a, b=0.0, c=False: node("ShaderNodeMath", {0: a, 1: b}, operation=op, use_clamp=c).outputs[0]
        between = lambda v, a, b: node("ShaderNodeMapRange", {0: v, 1: a, 2: b, 3: 0.0, 4: 1.0}).outputs[0]
        def mix(f, a, b, how="MIX"):
            n = N("ShaderNodeMix"); n.data_type = "RGBA"; n.blend_type = how; s = [i for i in n.inputs if i.type == "RGBA"]
            for i, v in ((n.inputs[0], f), (s[0], a), (s[1], b)):
                if hasattr(v, "is_output"): link(v, i)
                else: i.default_value = v
            return next(q for q in n.outputs if q.type == "RGBA")
        spot = N("ShaderNodeTexCoord").outputs["Object"]; xyz = node("ShaderNodeSeparateXYZ", {0: spot}).outputs; geo = N("ShaderNodeNewGeometry").outputs["Normal"]
        def noise(scale, detail=3, stretch=(1, 1, 1), move=0): return node("ShaderNodeTexNoise", {"Vector": node("ShaderNodeMapping", {0: spot, 1: (move, move, move), 3: stretch}).outputs[0], "Scale": scale, "Detail": detail}).outputs[0]
        on = N("ShaderNodeValue"); on.outputs[0].default_value = 1; wheel.append(on); on = on.outputs[0]; up = N("ShaderNodeValue"); up.label = "up"; tall.append(up); high_ = math_("ADD", xyz[2], up.outputs[0]) # 0 for the wheels, which turn and have no up or down
        c = rgb(plain.get(kind, base))
        if kind == "body":
            for i, h in enumerate(spots): c = mix(math_("MULTIPLY", between(noise(.62, 1.5, (1, .8, .8), 7 + 13 * i + seed), .535, .55), on), c, rgb(h))
            if under: c = mix(between(node("ShaderNodeSeparateXYZ", {0: geo}).outputs[2], -.12, -.3), c, rgb(under)) # another color below
            c = mix(between(noise(2.2, 4, move=3), .35, .75), c, mix(.07 if plane else .22, c, rgb("d8cba4"))) # faded by the sun
            rim = node("ShaderNodeVectorMath", {0: node("ShaderNodeVectorMath", {0: spot, 1: (0, 1, 1)}, operation="MULTIPLY").outputs[0]}, operation="LENGTH").outputs["Value"]; c = mix(math_("MULTIPLY", between(rim, .8, .83), math_("SUBTRACT", 1, on)), c, rgb("2b2927")) # rubber around the wheels
            if zimmerit: # the rough paste that was put on German tanks, in small ridges
                w = node("ShaderNodeTexWave", {"Vector": spot, "Scale": 3.6, "Distortion": 1.6, "Detail": 2.0, "Detail Scale": 3.0}, bands_direction="Z").outputs[1]; steep = between(math_("ABSOLUTE", node("ShaderNodeSeparateXYZ", {0: geo}).outputs[2]), .75, .6)
                c = mix(math_("MULTIPLY", math_("MULTIPLY", w, steep), math_("MULTIPLY", on, .3)), c, (.0, .0, .0, 1))
        rough = between(noise(9, 5), .3, .7); c = mix(.14 if plane else .6, c, mix(rough, (.4, .4, .4, 1), (1, 1, 1, 1)), "MULTIPLY") # uneven paint
        if plane and kind == "body": # lines between the metal sheets, seen from above on the wings and from the side on the body
            flat = between(math_("ABSOLUTE", node("ShaderNodeSeparateXYZ", {0: geo}).outputs[2]), .45, .55)
            for across, on_ in ((xyz[0], flat), (xyz[2], math_("SUBTRACT", 1, flat))):
                for wide, high, far, k_ in ((1.5, .75, .013, .75), (.5, .31, .006, .35)):
                    lines = node("ShaderNodeTexBrick", {"Vector": node("ShaderNodeCombineXYZ", {0: xyz[1], 1: across}).outputs[0], "Scale": 1.0, "Mortar Size": far, "Mortar Smooth": .3, "Brick Width": wide, "Row Height": high}).outputs[1]; c = mix(math_("MULTIPLY", math_("MULTIPLY", lines, on_), k_), c, rgb("23262a"))
            c = mix(math_("MULTIPLY", between(xyz[1], 2.5, 6), math_("ADD", .05, math_("MULTIPLY", noise(2.5, 4, (3, .5, 3)), .4))), c, rgb("24221f")) # soot at the back
        streak = math_("MULTIPLY", between(noise(1, 3, (9, 9, .7), 2), .54, .72), math_("MULTIPLY", on, .06 if plane else .75)); c = mix(streak, c, rgb("4a3a28")) # rain and rust
        if kind != "glass":
            bent = node("ShaderNodeVectorMath", {0: node("ShaderNodeBevel", {"Radius": .035}, samples=8).outputs[0], 1: geo}, operation="DOT_PRODUCT").outputs["Value"]; edge = between(bent, .985, .9)
            shut = node("ShaderNodeAmbientOcclusion", {"Distance": .12}, samples=8, only_local=True).outputs["AO"]; edge = math_("MULTIPLY", edge, between(shut, .6, .9)) # edges that stick out, not corners
            c = mix(math_("MULTIPLY", edge, math_("MULTIPLY", between(noise(6, 4, move=5), .42, .6), .15 if plane else .7)), c, rgb("8d8878" if kind != "body" else "d2c49a")) # worn edges
            chips = math_("MULTIPLY", between(noise(16, 6, move=9), .66, .69), between(noise(1.7, 2, move=4), .5, .6)); c = mix(math_("MULTIPLY", chips, .12 if plane else .8), c, rgb("41372d")) # chipped paint
        low = math_("ADD", 0.0 if plane else between(high_, 1.35, .35), math_("MULTIPLY", math_("SUBTRACT", noise(3, 5, move=1), .5), 1.6), True); c = mix(math_("MULTIPLY", low, 0.0 if plane else math_("MULTIPLY", on, .75)), c, rgb("75634a")) # mud
        mud = math_("MULTIPLY", between(noise(4, 5, move=6), .45, .7), math_("SUBTRACT", 1, on)); c = mix(math_("MULTIPLY", mud, .6), c, rgb("75634a"))
        ao = node("ShaderNodeAmbientOcclusion", {"Distance": .45}, samples=16, only_local=True).outputs["AO"]; c = mix(1.0, c, mix(math_("POWER", ao, 1.3), rgb("4b443c"), (1, 1, 1, 1)), "MULTIPLY") # shadows in the corners
        link(node("ShaderNodeEmission", {0: c}).outputs[0], N("ShaderNodeOutputMaterial").inputs[0]); n = N("ShaderNodeTexImage"); n.image = im; t.nodes.active = n
    for o in objects:
        for w in tall: w.outputs[0].default_value = 2 if o.name.startswith(("turret", "gun")) else 0 # these are measured from where they turn, high up
        for w in wheel: w.outputs[0].default_value = 0 if o.name.startswith("wheel") else 1
        for q in objects: q.select_set(q == o); q.hide_render = q != o
        bpy.context.view_layer.objects.active = o; bpy.ops.object.bake(type="EMIT", margin=6, use_clear=False)
    im.filepath_raw = LIGHT + name + ".jpg"; im.file_format = "JPEG"; im.save(quality=85)
    for k in bpy.data.materials: k.use_nodes = False

def save_parts(parts, name, sharp=35, look=None, swap={}): # look: settings for weathered(). swap: {part: kind} for metal that gets the body's colors in the picture
    for o in list(bpy.context.scene.objects): bpy.data.objects.remove(o)
    mats = [bpy.data.materials.new("kind_" + k) for k in KINDS]; n = 0
    for part, b in parts.items():
        b.normal_update(); bmesh.ops.transform(b, matrix=Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1))), verts=b.verts); bmesh.ops.triangulate(b, faces=b.faces); m = bpy.data.meshes.new(part); b.to_mesh(m)
        for k in mats: m.materials.append(k)
        m.shade_smooth(); m.set_sharp_from_angle(angle=math.radians(sharp)); o = bpy.data.objects.new(part, m); bpy.context.scene.collection.objects.link(o); n += len(m.polygons)
        print("PART", name, part, len(m.polygons), [round(f(v.co[i] for v in m.vertices), 2) for f in (min, max) for i in (0, 2, 1)])
    if look:
        odd = [(o, q.index, q.material_index) for o in bpy.context.scene.objects if o.name in swap for q in o.data.polygons if KINDS[q.material_index] == swap[o.name]]
        for o, q, i in odd: o.data.polygons[q].material_index = 0
        weathered([o for o in bpy.context.scene.objects if o.type == "MESH"], name, **look)
        for o, q, i in odd: o.data.polygons[q].material_index = i
    bpy.ops.export_scene.gltf(filepath=LIGHT + name + ".glb", export_format="GLB", export_animations=False); print("MADE", name, n, "triangles")
def shape_tank(p, side, size, mid, wheel_top, up, axis, pivot, seat, reach, tilt=0, gun_at=0):
    # side, size: how much bigger, across and along. mid: the middle of the hull. Above the wheels (wheel_top) everything is stretched a little, so the gun (at height axis) ends up at height up, where the game shoots from.
    # pivot: how far forward the turret turns. tilt: how much the gun points up in the model, turned around gun_at.
    k = (up - wheel_top * size) / (axis - wheel_top); tall = lambda y: y * size if y < wheel_top else wheel_top * size + (y - wheel_top) * k
    for part, b in p.items():
        if part == "wheel": continue
        if part == "gun" and tilt:
            for v in b.verts: y, z = v.co.y - axis, v.co.z - gun_at; v.co.y = axis + y * math.cos(tilt) - z * math.sin(tilt); v.co.z = gun_at + z * math.cos(tilt) + y * math.sin(tilt)
        for v in b.verts:
            x, y, z = v.co
            v.co = (x * side, tall(y), (z - mid) * size) if part == "hull" else (x * side, tall(y) - up, (z - pivot) * size) if part == "turret" else (x * size, (y - axis) * size, (z - pivot) * size)
        if part == "gun":
            end = max(v.co.z for v in b.verts)
            for v in b.verts:
                if v.co.z > 1.5: v.co.z = 1.5 + (v.co.z - 1.5) * (reach - 1.5) / (end - 1.5)
    print("turret goes", round((pivot - mid) * size, 2), "forward")
    if "wheel" in p:
        b = p["wheel"]; lo, hi = [Vector([g(v.co[a] for v in b.verts) for a in range(3)]) for g in (min, max)]; c = (lo + hi) / 2; r = (hi.y - lo.y) / 2
        for v in b.verts: v.co = ((v.co.x - c.x) * side, (v.co.y - c.y) / r, (v.co.z - c.z) / r) # one meter in radius, so the game can make it any size
def rolls(name, at, side, size, mid): # tells where the wheels go, for READY in js/render.js
    print("ROLL", name, [[round((z - mid) * size, 2), round(y * size, 2), round(r * size, 2)] for z, y, r in at])
def picture(mat): return next(n.image for n in bpy.data.materials[mat].node_tree.nodes if n.type == "TEX_IMAGE" and any(l.to_socket.name == "Base Color" for l in n.outputs[0].links))

def together(mats, name, most=512): # puts the pictures (or plain colors) of these materials side by side in one, and tells where each is
    ims, same = {}, {}
    for m in mats:
        shown = [n for n in bpy.data.materials[m].node_tree.nodes if n.type == "TEX_IMAGE" and any(l.to_socket.name in ("Base Color", "A") for l in n.outputs[0].links)]
        if shown and shown[0].image.name in same: same[shown[0].image.name].append(m); continue # the same picture again
        if shown: same[shown[0].image.name] = [m]; i = shown[0].image.copy(); w, h = i.size
        else:
            c = next(n for n in bpy.data.materials[m].node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"].default_value; i = bpy.data.images.new("plain", 16, 16); w = h = 16; i.pixels.foreach_set(array("f", [*[x ** (1 / 2.2) for x in c[:3]], 1] * 256))
        if max(w, h) > most: i.scale(w * most // max(w, h), h * most // max(w, h))
        ims[m] = i
    W, x, y, row, at = 1024 if len(ims) > 1 or most > 512 else most, 0, 0, 0, {}
    for m, i in sorted(ims.items(), key=lambda q: -q[1].size[1]):
        w, h = i.size
        if x + w > W: x, y, row = 0, y + row + 8, 0
        at[m] = (x, y); x += w + 8; row = max(row, h)
    H = -(-(y + row) // 64) * 64; sheet = array("f", bytes(W * H * 16)); spots = {m: put_picture(sheet, W, i, at[m]) for m, i in ims.items()}; spots.update({m: spots[ms[0]] for ms in same.values() for m in ms})
    if name.endswith("jpg"):
        for k in range(3, len(sheet), 4): sheet[k] = 1
    keep_picture(sheet, W, H, name); return spots, W, H
def jet(file, name, front, size, mid, kind, wing, fin, frames=(), gear=lambda o: False, sharp=40, most=512, ext="png", side=False, drop=None, dark=0):
    # A downloaded jet. front: 1 or -1, which way it points. mid: its middle, along and up. kind: what each part is, or None to leave it out. frames: when its wheels could be up.
    fresh(); bpy.ops.import_scene.gltf(filepath=HEAVY + file + ".glb"); sc = bpy.context.scene; b = bmesh.new(); parts = [o for o in sc.objects if o.type == "MESH"]
    if frames:
        def low(f): sc.frame_set(f); return min((o.matrix_world @ v.co).z for o in parts if gear(o) for v in o.data.vertices)
        f = max(frames, key=low); sc.frame_set(f); print("wheels up at", f)
    use = [(o, kind(o)) for o in parts if kind(o)]; spots, W, H = together(sorted({o.data.materials[0].name for o, _ in use}), name + "." + ext, most)
    for o, k in use:
        n = len(b.faces); m = o.data.copy(); m.transform(o.evaluated_get(bpy.context.evaluated_depsgraph_get()).matrix_world); m.name = "x"
        if m.uv_layers: m.uv_layers.active.name = "UVMap"
        else: m.uv_layers.new(name="UVMap")
        b.from_mesh(m); b.faces.ensure_lookup_table(); fit_uv(b, b.faces[n:], spots[o.data.materials[0].name], W, H)
        for f in b.faces[n:]: f.material_index = KINDS.index(k)
    if dark: # windows and other dark parts, by the color in the picture
        i = bpy.data.images.load(LIGHT + name + "." + ext); px = i.pixels[:]; uv = b.loops.layers.uv.active
        for f in b.faces:
            u = [sum(l[uv].uv[a] for l in f.loops) / len(f.loops) for a in (0, 1)]; q = (int(u[1] * (H - 1)) * W + int(u[0] * (W - 1))) * 4
            if max(px[q:q + 3]) < dark: f.material_index = KINDS.index("glass")
    for v in b.verts: x, y, z = v.co if not side else (-v.co.y, v.co.x, v.co.z); v.co = (-front * x * size, (z - mid[1]) * size, front * (y - mid[0]) * size)
    bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-3)
    if drop: bmesh.ops.delete(b, geom=[f for one in pieces(b) if drop(len(one), sum((f.calc_center_median() for f in one), Vector()) / len(one)) for f in one], context="FACES") # its own missiles
    b.normal_update(); tree = BVHTree.FromBMesh(b)
    def blocked(f, way): return tree.ray_cast(f.calc_center_median() + f.normal * way * 2e-3, f.normal * way)[0] is not None
    bmesh.ops.reverse_faces(b, faces=[f for f in b.faces if KINDS[f.material_index] != "decal" and blocked(f, 1) and not blocked(f, -1)])
    marks(b, wing, fin); save(b, name, sharp=sharp, outward=False)
number = lambda o: int(o.data.materials[0].name.split("_")[1])
def f35(): jet("low_poly_f-35_lightning_ii", "jet-f35", 1, 1.18, (-1.365, 1.25), lambda o: "steel" if o.name == "Object_104" else None if o.name in ("Object_57", "Object_60", "Object_63") else {0: "body", 8: "body", 6: "glass"}.get(number(o)), (3.5, 4.3), (1.25, 1.65), (0, 12, 36, 44), lambda o: number(o) == 10)
def f2(): jet("low-poly_mitsubishi_f2", "jet-f2", 1, 3.25, (-.645, .8), lambda o: "steel" if o.name == "Object_24" else None if len(o.data.polygons) > 340 else {0: "body", 2: "glass", 7: "decal"}.get(number(o)), (3, 3.7), (1.4, 1.85))
def typhoon2(): jet("lowpoly_eurofighter_typhoon_f2", "jet-typhoon-own", 1, .92, (-1.1, 1.4), lambda o: {"Object_83": "steel", "Object_91": "track"}.get(o.name) or {0: "body", 3: "body", 9: "body", 8: "body", 7: "steel", 13: "glass"}.get(number(o)), (3, 3.7), (1.5, 2), (0, 32), lambda o: o.name in ("Object_14", "Object_20"), ext="jpg", most=1024)
def fa50(): jet("t_50_golden_eagle", "jet-fa50", -1, 3.6, (0, .12), lambda o: None if "Wheel" in o.name else {"Glass": "glass", "Glass_Border": "steel"}.get(o.data.materials[0].name, "body"), (2.6, 3.2), (1.55, 2.0), ext="jpg", most=1024)
def a10(): jet("a-10_thunderbolt_ii", "jet-a10", 1, 185, (0, .036), lambda o: None if any(n in o.name for n in ("e355_", "e357_", "e358_", "e239_", "e240_", "e241_")) else {"blinn2": "body", "blinn1": "glass", "pasted__blinn1": "glass", "lambert1": "steel", "lambert3": "steel", "lambert5": "steel"}.get(o.data.materials[0].name), (4, 4.7), (1.3, 1.7), ext="jpg")
def su57(): jet("low_poly_su-57", "jet-su57", 1, 2.28, (-1.08, 1.95), lambda o: None if 42 <= int(o.name.split("_")[1]) <= 73 else {0: "body", 1: "steel", 2: "glass", 4: "decal"}.get(number(o)), (3, 3.6), (.6, .95))
def f15(): jet("mcdonnell_douglas_f-15_eagle", "jet-f15", 1, 2.06, (.725, .15), lambda o: {"Realistic": "body", "Cockpit": "glass"}.get(o.data.materials[0].name, "steel"), (2.7, 3.2), (1.05, 1.45), ext="jpg", most=1024, side=True, drop=lambda n, c: n < 140 and -3.8 < c.z < 1.3 and c.y < 0)
def h6(): jet("xian_h-6_strategic_bomber", "bomber-h6", -1, .0034, (0, 45), lambda o: "body", (4.3, 5.1), (1.5, 1.95), ext="jpg", most=1024, dark=.2)

def leclerc():
    fresh(); bpy.ops.import_scene.gltf(filepath=HEAVY + "amx-56_low_poly.glb"); spots, W, H = together(["amx56"], "tank-leclerc.jpg", 1024)
    p = sorted_parts(lambda x, y, z: (x, z, -y), lambda name, mat, lo, hi: ({"Object_4": "hull", "Object_6": "turret", "Object_8": "gun"}[name], "body"), spots, W, H)
    b = p["hull"]; side = lambda c: abs(c.x) > 1.02 # its tracks can't move, so they make room for the game's
    slice_(b, (0, .8, 0), (0, 1, 0)); [slice_(b, (s * 1.02, 0, 0), (1, 0, 0), lambda c: c.y < .8) for s in (1, -1)]; remove(b, lambda c: side(c) and c.y < .8)
    shape_tank(p, 1.07, .97, -.27, .9, 2.1, 1.92, -.15, 0, 5.3); save_parts(p, "tank-leclerc")
def thin(b, limit): # makes every loose piece with more than this many triangles simpler. limit: a number, or a function that gets how many the piece has
    for one in [q for q in pieces(b) if len(q) > (limit(len(q)) if callable(limit) else limit)]:
        most = limit(len(one)) if callable(limit) else limit
        q = bmesh.new(); q.loops.layers.uv.new("UVMap"); w, uv = q.loops.layers.uv.active, b.loops.layers.uv.active; new = {v: q.verts.new(v.co) for v in {v for f in one for v in f.verts}}
        for f in one:
            g = q.faces.new([new[v] for v in f.verts]); g.material_index = f.material_index
            for a, c in zip(g.loops, f.loops): a[w].uv = c[uv].uv
        m = bpy.data.meshes.new("thin"); q.to_mesh(m); o = bpy.data.objects.new("thin", m); bpy.context.scene.collection.objects.link(o)
        for k in KINDS: m.materials.append(None)
        d = o.modifiers.new("d", "DECIMATE"); d.ratio = most / len(one); m = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        kinds = {f.material_index for f in one}; at = len(b.faces); bmesh.ops.delete(b, geom=one, context="FACES"); before = set(b.faces); b.from_mesh(m)
        if len(kinds) == 1:
            for f in b.faces:
                if f not in before: f.material_index = next(iter(kinds))
        bpy.data.objects.remove(o)
def small(lo, hi, most): return max(hi - lo) < most
def challenger2():
    fresh(); bpy.ops.import_scene.gltf(filepath=HEAVY + "challenger_2_low-poly.glb"); spots, W, H = together([m.name for m in bpy.data.materials if m.name.startswith("Material")], "tank-challenger2.png")
    def sort(name, mat, lo, hi):
        n = int(name.split("_")[1]); c = (lo + hi) / 2
        if n == 8 or small(lo, hi, .055) or hi.y > 1.2: return None # its tracks, tiny parts, and antennas
        if abs(c.x) > .35 and hi.y > 1.0 or n == 21 and lo.y > .9: return None # poles on its roof
        if n < 16:
            if lo.x > .3 and hi.y < .27 and abs(c.z + .24) < .012 and abs(c.y - .145) < .012: return ("wheel", "body")
            if abs(c.x) > .36 and hi.y < .4: return None
            return ("hull", "steel" if n == 15 else "track" if n == 11 else "body")
        return ("gun" if lo.x > -.2 and hi.x < .2 and hi.z > .79 else "turret", "glass" if n == 20 else "steel" if n in (19, 22) else "body")
    p = sorted_parts(lambda x, y, z: (x, z, -y), sort, spots, W, H); thin(p["wheel"], 90)
    shape_tank(p, 3.03, 2.5, -.1, .4, 2.05, .73, .09, 0, 5.4)
    rolls("challenger2", [(z, .145, .115) for z in (.675, .385, .095, -.24, -.545, -.865)] + [(1.0, .255, .105), (-1.13, .26, .09)], 3.03, 2.5, -.1); save_parts(p, "tank-challenger2")
def hellcat():
    fresh(); bpy.ops.import_scene.gltf(filepath=HEAVY + "low_poly_m18_hellcat.glb"); spots, W, H = together(["material_%d" % i for i in range(7)], "tank-hellcat.png")
    def sort(name, mat, lo, hi):
        n = int(name.split("_")[1].split(".")[0])
        if n in (59, 69): return ("wheel", "body")
        if n < 78 or n == 213: return None # its tracks, its other wheels, and its antenna
        kind = "decal" if n > 223 else "steel" if mat in ("material_2", "material_3") else "body"
        return ("gun" if n in (82, 84, 86, 88) else "turret" if 90 <= n <= 121 or 143 <= n < 146 or 155 <= n < 192 or n > 227 else "hull", kind)
    p = sorted_parts(lambda x, y, z: (-(x + .155), z, y), sort, spots, W, H)
    shape_tank(p, 1.53, 1.62, -.25, .63, 2.1, 1.22, -.4, 0, 5.2)
    rolls("hellcat", [(z, .25, .25) for z in (.88, .31, -.25, -.83, -1.38)] + [(1.275, .31, .21), (-1.775, .315, .21)], 1.53, 1.62, -.25); save_parts(p, "tank-hellcat")
def type90():
    fresh(); bpy.ops.import_scene.gltf(filepath=HEAVY + "low_poly_type-90_kyu-maru.glb"); spots, W, H = together(["Main_Armour", "material_0", "Engine", "Tracks"], "tank-type90.jpg")
    def sort(name, mat, lo, hi):
        n = int(name.split("_")[1])
        if n in (28, 30): return None # its tracks
        if n == 27: return ("wheel", "body") if lo.x > .4 and hi.y < .3 and lo.z > .97 else None
        return ("hull" if n > 20 else "gun" if n in (11, 13) else "turret", {"Material.001": "glass", "Optics": "glass", "Tracks": "track"}.get(mat, "body"))
    p = sorted_parts(lambda x, y, z: (x, z - .2, -y), sort, spots, W, H)
    shape_tank(p, 2.92, 2.4, .27, .45, 1.95, .72, .35, 0, 5.2)
    rolls("type90", [(z, .155, .135) for z in (1.105, .75, .4, .115, -.27, -.605)] + [(1.485, .295, .13), (-.875, .295, .125)], 2.92, 2.4, .27); save_parts(p, "tank-type90")
def vickers():
    fresh(); bpy.ops.import_scene.gltf(filepath=HEAVY + "low_poly_vickers_mbt_mk7.glb"); spots, W, H = together(["material_%d" % i for i in range(7)], "tank-vickers.png"); a = math.atan(.785 / 3.54)
    def sort(name, mat, lo, hi):
        n = int(name.split("_")[1].split(".")[0])
        if n in (50, 56): return ("wheel", "body")
        if n < 88 or n in (115, 117): return None # its tracks, its other wheels, and its antennas
        kind = "track" if n in (198, 200) else "glass" if n in (170, 172, 181, 183) else "steel" if mat in ("material_2", "material_0") else "body"
        return ("gun" if 135 <= n <= 149 else "turret" if 89 <= n < 152 or n in (192, 219) else "hull", kind)
    p = sorted_parts(lambda x, y, z: (-(x + 1.19), z + .06, y), sort, spots, W, H)
    for part in ("turret", "gun"): # its turret is turned a little to the side
        for v in p[part].verts: x, z = v.co.x, v.co.z - .715; v.co.x = x * math.cos(a) - z * math.sin(a); v.co.z = z * math.cos(a) + x * math.sin(a) + .715
    shape_tank(p, .743, .8, .7, 1.06, 1.95, 2.13, .715, 0, 5.3)
    rolls("medium", [(z, .455, .375) for z in (3.63, 2.75, 1.88, 1.0, .13, -.75, -1.62)] + [(4.46, .635, .28), (-2.6, .585, .31)], .743, .8, .7); save_parts(p, "tank-vickers")
def su100():
    fresh(); bpy.ops.import_scene.gltf(filepath=HEAVY + "su-100.glb"); sheet = array("f", bytes(1024 * 1024 * 16)); spots = {"DefaultMaterial": put_picture(sheet, 1024, picture("DefaultMaterial"), (0, 0))}
    for k in range(3, len(sheet), 4): sheet[k] = 1
    keep_picture(sheet, 1024, 1024, "tank-su100.jpg")
    def sort(name, mat, lo, hi):
        n = int(name.split("_")[1]); c = (lo + hi) / 2
        if n == 3 or n == 2 and small(lo, hi, .12): return None # its tracks and tiny parts
        if n == 5: return ("wheel", "body") if lo.x > .7 and abs(c.z + 3.255) < .02 and hi.y - lo.y > .7 else None
        return ("gun" if n == 4 else "hull", "body")
    p = sorted_parts(lambda x, y, z: (-y, z + .06, -x), sort, spots, 1024, 1024); thin(p["wheel"], 150); thin(p["hull"], 330); thin(p["gun"], 400)
    shape_tank(p, 1.21, 1.15, -3.31, 1.05, 2.05, 1.553, -3.31, 0, 6.7) # no turret, so the gun swings around the middle of the tank
    rolls("su100", [(z, .505, .415) for z in (-1.51, -2.38, -3.255, -4.145, -5.005)] + [(-.76, .7, .24), (-5.78, .65, .32)], 1.21, 1.15, -3.31); save_parts(p, "tank-su100")
def type99():
    fresh(); bpy.ops.import_scene.gltf(filepath=HEAVY + "type_99_mbt.glb"); BODY = next(m.name for m in bpy.data.materials if m.name.startswith("mat_0")); sheet = array("f", bytes(1024 * 1024 * 16)); spots = {BODY: put_picture(sheet, 1024, bpy.data.images["Image_0"], (0, 0))}
    for k in range(3, len(sheet), 4): sheet[k] = 1
    keep_picture(sheet, 1024, 1024, "tank-type99.jpg")
    def sort(name, mat, lo, hi):
        c = (lo + hi) / 2
        if mat != BODY: return None # its tracks
        if hi.y < .24 and abs(c.x) > .29:
            return ("wheel", "body") if lo.x > .25 and lo.z > -.14 and lo.z < -.1 and hi.y - lo.y > .1 else None
        return ("turret" if lo.y > .322 and lo.z > -.75 or hi.z > 1 else "hull", "body")
    p = sorted_parts(lambda x, y, z: (-x, z + .31, y), sort, spots, 1024, 1024); b = p["turret"]; gun = p["gun"] = b.copy(); is_gun = lambda c: c.z > .2 and abs(c.x) < .06
    remove(b, is_gun); remove(gun, lambda c: not is_gun(c)); thin(p["wheel"], 200)
    shape_tank(p, 4.48, 4.1, -.2, .25, 1.75, .364, -.15, 0, 5.4)
    rolls("type99", [(z, .095, .085) for z in (.4, .215, -.04, -.295, -.55, -.75)] + [(.56, .16, .06), (-.96, .16, .07)], 4.48, 4.1, -.2); save_parts(p, "tank-type99")
def panzer():
    fresh(); bpy.ops.import_scene.gltf(filepath=HEAVY + "panzer_iv_medium_tank_-_toshueyi.glb"); W, H = 1024, 512; sheet = array("f", bytes(W * H * 16)); spot = put_picture(sheet, W, picture("Material_63"), (0, 0)); at = [0]
    for k in range(3, len(sheet), 4): sheet[k] = 1
    keep_picture(sheet, W, H, "tank-panzer.jpg"); one = Matrix.Identity(4)
    for o in [o for o in bpy.context.scene.objects if o.type == "MESH"]: o.parent = None; o.matrix_world = one # the file stretches the tank to the side, but its own shape is straight
    bpy.context.view_layer.update()
    def sort(name, mat, lo, hi):
        if name in ("Object_4", "Object_7"): return None # its tracks and end wheels, which the game makes and turns
        if name == "Object_10" and hi.y < 1.1: return ("wheel", "body") if lo.x > .9 and lo.y < .1 and 1.4 < lo.z < 1.5 else None
        return ({"Object_13": "gun", "Object_16": "gun", "Object_22": "hull"}.get(name, "turret"), "body")
    p = sorted_parts(lambda x, y, z: ((x + 890.65) / 50, (117.9 - y) / 50, (927 - z) / 50), sort, {m.name: spot for m in bpy.data.materials}, W, H)
    shape_tank(p, 1.41, 1.22, 0, 1.08, 2.4, 1.925, .1, 0, 5.3)
    rolls("panzer", [(1.665 - .4615 * i, .29, .22) for i in range(8)] + [(2.155, .69, .3), (-2.17, .63, .27)], 1.41, 1.22, 0); save_parts(p, "tank-panzer")
def type10():
    fresh(); bpy.ops.import_scene.gltf(filepath=HEAVY + "low_poly_type_10.glb"); mats = ["material_%d" % i for i in (1, 2, 3, 4, 5, 6, 7, 8, 9, 10)]; spots, W, H = together(mats, "tank-type10.jpg"); a = math.atan(1.55 / 9.5); wheel = [o for o in bpy.context.scene.objects if o.name == "Object_55"]
    def sort(name, mat, lo, hi):
        n = int(name.split("_")[1].split(".")[0]); k = int(mat.split("_")[1])
        if k == 1: return ("wheel", "body") if n == 121 else None
        if k == 0 or n in (180, 184): return None # its tracks and antennas
        if k in (4, 9, 10) or n in (132, 136): return ("hull", "glass" if k == 9 else "body")
        return ("gun", "body") if k == 8 else ("turret", "steel" if k in (3, 7) else "body")
    p = sorted_parts(lambda x, y, z: (-(x + 2.03), z + .5, y), sort, spots, W, H)
    for part in ("turret", "gun"): # its turret is turned a little to the side
        for v in p[part].verts: x, z = v.co.x, v.co.z + 4.8; v.co.x = x * math.cos(a) + z * math.sin(a); v.co.z = z * math.cos(a) - x * math.sin(a) - 4.8
    shape_tank(p, .415, .36, -4.05, 1.65, 1.9, 3.95, -4.8, 0, 5.2)
    rolls("type10", [(z, .845, .785) for z in (1.375, -1.375, -3.81, -5.94, -8.25)] + [(3.48, 1.05, .65), (-10.28, 1.285, .9)], .415, .36, -4.05); save_parts(p, "tank-type10")

def t90():
    fresh(); bpy.ops.import_scene.gltf(filepath=HEAVY + "t90_low_poly.glb"); W, H = 2048, 1024; sheet = array("f", bytes(W * H * 16)); B = "TC01_T90_body_D_2022"
    i = picture(B); px = array("f", bytes(1024 * 1024 * 16)); i.pixels.foreach_get(px) # paint over the white letters on its sides and front, with the paint next to them
    for x0, y0, x1, y1, dx, dy in ((560, 4, 656, 62, -112, 0), (560, 254, 656, 312, -112, 0), (812, 832, 914, 900, 0, 78)):
        for y in range(y0, y1):
            for x in range(x0, x1): a, c = ((1023 - y) * 1024 + x) * 4, ((1023 - y - dy) * 1024 + x + dx) * 4; px[a:a + 4] = px[c:c + 4]
    clean = bpy.data.images.new("clean", 1024, 1024); clean.pixels.foreach_set(px)
    spots = {B: put_picture(sheet, W, clean, (0, 0)), "TC01_T90_Turret_d_2022": put_picture(sheet, W, picture("TC01_T90_Turret_d_2022"), (1024, 0)), "TC01_T90_caterpillar_D": put_picture(sheet, W, picture("TC01_T90_caterpillar_D"), (1024, 512)), "TC01_T90_Turret_D": put_picture(sheet, W, picture("TC01_T90_Turret_D"), (1536, 512), (512, 256))}
    for k in range(3, len(sheet), 4): sheet[k] = 1
    keep_picture(sheet, W, H, "tank-t90.jpg")
    def sort(name, mat, lo, hi):
        if mat == "armorcage_d": return None # the cage on its roof
        if mat == "TC01_T90_caterpillar_D": return ("wheel", "body") if lo.x > 1.2 and abs(lo.z - 0.01) < .05 and hi.y - lo.y > .9 and hi.z - lo.z < 1.1 else None
        if mat == B: return ("hull", "body")
        if mat == "TC01_T90_Turret_D": return ("turret", "steel") # roof machine gun
        c = (lo + hi) / 2
        if hi.y > 3.6 or (lo.y > 2.95): return None # thin antennas and wires, which the game adds itself
        return ("gun", "body") if hi.z > 1.9 and abs(c.x) < .3 and lo.y > 1.7 else ("turret", "body")
    p = sorted_parts(lambda x, y, z: (x, z, -y), sort, spots, W, H)
    shape_tank(p, .86, .9, -.13, 1.04, 2.1, 1.96, -.1, 0, 5.4, tilt=math.atan(.13), gun_at=1.2)
    rolls("t90", [(z, .555, .485) for z in (2.5, 1.5, .5, -.5, -1.5, -2.5)] + [(3.31, .92, .34), (-3.3, .96, .37)], .86, .9, -.13); save_parts(p, "tank-t90")

def abrams():
    fresh()
    bpy.ops.import_scene.gltf(filepath=HEAVY + "m1_abrams.glb")
    mat = next(m.name for m in bpy.data.materials if m.name.startswith("Material_001"))
    sheet = array("f", bytes(512 * 512 * 16))
    image = picture(mat).copy()
    image.scale(512, 512)
    spots = {mat: put_picture(sheet, 512, image, (0, 0))}
    keep_picture(sheet, 512, 512, "tank-abrams.jpg")

    def sort(name, paint, lo, hi):
        if paint != mat: return None # the game builds moving tracks
        c, d = (lo + hi) / 2, hi - lo
        if abs(c.x) > 1.1 and hi.y < 1.31:
            # Keep one complete road wheel for all fourteen positions.
            return ("wheel", "body") if c.x > 0 and abs(c.z + .44) < .12 and d.y > .6 else None
        if d.y > 1.9 or max(d) < .035: return None # antennas and tiny fasteners
        if hi.z > 4 or (hi.z > 2.25 and lo.y > 1.7 and abs(c.x) < .4): return ("gun", "body")
        if hi.y < 1.8 or d.z > 6 or (lo.y < 1.5 and abs(c.x) > 1.5): return ("hull", "body")
        return ("turret", "steel" if small(lo, hi, .25) else "body")

    p = sorted_parts(lambda x, y, z: (-10 * y, 10 * (z + .241), -10 * x), sort, spots, 512, 512)
    for name, part in p.items():
        thin(part, 90 if name == "wheel" else lambda n: max(8, int(n * .4)))
    shape_tank(p, 1, .91, -1.05, .85, 2.05, 2.01, -.7, 0, 5.3)
    rolls("abrams", [(z, .435, .34) for z in (1.39, .67, -.12, -.87, -1.65, -2.43, -3.24)] + [(2.3, .91, .3), (-4.3, .81, .37)], 1, .91, -1.05)
    save_parts(p, "tank-abrams")

def sherman():
    fresh(); bpy.ops.import_scene.gltf(filepath=HEAVY + "m4_sherman_tank_low_poly.glb"); found = [0]
    def sort(name, mat, lo, hi):
        kind = {"white_glass": "glass", "metal_black_gun": "steel", "lighter_dark": "steel", "darker": "track"}.get(mat, "body")
        if name.startswith(("Plane", "Cylinder")): return None # its tracks and end wheels, which the game makes and turns
        if name.startswith("suspention"):
            if mat != "darker": return ("hull", "steel")
            if lo.x < 0 or found[0]: return None
            found[0] = 1; return ("wheel", "track")
        if name.startswith(("hull", "30 cal hull", "Cube", "hatch", "360 periscope .0")): return ("hull", kind)
        return ("gun" if name.startswith(("manlet", "cannon", "30 cal turrent")) else "turret", kind)
    p = sorted_parts(lambda x, y, z: (x, z, -y), sort)
    shape_tank(p, 1.42, 1.13, -.015, 1.0, 2.4, 2.105, -.06, 0, 5)
    rolls("sherman", [(z, .33, .24) for z in (1.945, 1.115, .57, -.26, -.86, -1.685)] + [(2.395, .725, .265), (-2.35, .685, .265)], 1.42, 1.13, -.015); save_parts(p, "tank-sherman")

def battleship():
    fresh(); bpy.ops.import_scene.gltf(filepath=HEAVY + "../naval/dunkerque_fast_battleship.glb"); M = "Dunkerque_Mat"; i = picture(M); sheet = array("f", bytes(1024 * 1024 * 16)); spots = {M: put_picture(sheet, 1024, i, (0, 0))}
    for k in range(3, len(sheet), 4): sheet[k] = 1
    keep_picture(sheet, 1024, 1024, "ship-dunkerque.jpg")
    def sort(name, mat, lo, hi):
        if name.startswith("Dunkerque_Turret_"): return ("turret", "body")
        if name.startswith("Dunkerque_Main_13in_") and lo.z > 2: return ("gun", "steel")
        if name.startswith(("Dunkerque_Turret1", "Dunkerque_Main")): return None # the game puts the same turret in every place
        if lo.z < -2.7 and abs((lo.x + hi.x) / 2) < .25 and hi.z > -3.5 and "Secondary" in name: return None # makes room for a big turret at the back
        return ("hull", "body")
    p = sorted_parts(lambda x, y, z: (x, z, -y), sort, spots, 1024, 1024)
    for part, b in p.items():
        uv = b.loops.layers.uv.active
        for f in b.faces: # wooden decks and dark parts, by the color in the picture
            u = [sum(l[uv].uv[a] for l in f.loops) / len(f.loops) for a in (0, 1)]; k = (int(u[1] * 1023) * 1024 + int(u[0] * 1023)) * 4; r, g, c = sheet[k:k + 3]
            if part == "hull": f.material_index = KINDS.index("wood" if r > c * 1.25 and r > .2 else "track" if max(r, g, c) < .1 else "body")
        for v in b.verts:
            x, y, z = v.co; v.co = (x * 11, y * 14, z * 10) if part == "hull" else (x * 11, (y - .505) * 14, (z - 2.615) * 10) if part == "turret" else ((x - .145) * 11, (y - .485) * 11, (z - 2.85) * 14)
    save_parts(p, "ship-dunkerque")

import sys
# ---------------- Built from scratch: no download ----------------
def kit(): # tools for building a tank from sloped plates with rounded edges. Everything is in the game's meters, and the turret and gun are measured from where the turret turns.
    fresh(); P = {k: bmesh.new() for k in ("hull", "turret", "gun", "wheel")}
    for b in P.values(): b.loops.layers.uv.new("UVMap")
    def add(part, rings, kind="body", bevel=0.0, caps=(True, True), move=None):
        q = bmesh.new(); R = [[q.verts.new(p) for p in r] for r in rings]; n = len(R[0])
        for r, s in zip(R, R[1:]):
            for i in range(n):
                try: q.faces.new((r[i], r[(i + 1) % n], s[(i + 1) % n], s[i]))
                except ValueError: pass
        for r, on in ((R[0], caps[0]), (R[-1], caps[1])):
            if on: q.faces.new(r)
        bmesh.ops.recalc_face_normals(q, faces=q.faces)
        if bevel:
            e = [e for e in q.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > .3]; bmesh.ops.bevel(q, geom=e, offset=bevel, segments=1, profile=.5, affect="EDGES", clamp_overlap=True)
        if move: bmesh.ops.transform(q, matrix=move, verts=q.verts)
        for f in q.faces: f.material_index = KINDS.index(kind)
        m = bpy.data.meshes.new("t"); q.to_mesh(m); old = set(P[part].faces); P[part].from_mesh(m)
        for f in P[part].faces:
            if f not in old: f.material_index = KINDS.index(kind)
    both = lambda pts: [(x, a) for x, a in pts] + [(-x, a) for x, a in reversed(pts)]
    def side(part, x0, x1, pts, kind="body", bevel=.03, inn=0): add(part, [[(x0, y, z) for z, y in pts], [(x1, y, z) for z, y in pts]], kind, bevel) # a shape seen from the side
    def along(part, rows, kind="body", bevel=.03): add(part, [[(x, y, z) for x, y in both(h)] for z, h in rows], kind, bevel) # shapes seen from the front, one after another. rows: (forward, half of the points)
    def stack(part, rows, kind="body", bevel=.03): add(part, [[(x, y, z) for x, z in both(h)] for y, h in rows], kind, bevel) # shapes seen from above, on top of each other
    def tube(part, path, at=(0, 0, 0), way="z", kind="body", n=16, caps=(True, True)): # path: (how far, how thick)
        turn = {"z": lambda a, b, t: (a, b, t), "y": lambda a, b, t: (a, t, b), "x": lambda a, b, t: (t, a, b)}[way]
        add(part, [[tuple(p + q for p, q in zip(at, turn(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), t))) for i in range(n)] for t, r in path], kind, 0, caps)
    def box(part, size, at, kind="body", bevel=.02, turn=(0, 0, 0)):
        w, h, l = [s / 2 for s in size]; m = Matrix.Translation(at) @ Matrix.Rotation(turn[1], 4, "Y") @ Matrix.Rotation(turn[0], 4, "X") @ Matrix.Rotation(turn[2], 4, "Z")
        add(part, [[(-w, -h, z), (w, -h, z), (w, h, z), (-w, h, z)] for z in (-l, l)], kind, bevel, move=m)
    def pair(f): f(1); f(-1)
    def barrel(path, end, hole=.075): # a gun with a real hole in the end
        tube("gun", path + [(end, path[-1][1])], n=16, caps=(True, False)); r = path[-1][1]; tube("gun", [(end, r), (end, hole), (end - .3, hole)], kind="track", n=16, caps=(False, True))
    def hatch(part, x, y, z, r=.3): tube(part, [(0, r), (.05, r), (.08, r * .85)], (x, y, z), "y", n=16); box(part, (.1, .05, .1), (x, y + .09, z - r * .6), bevel=0)
    def smg(part, x, y, z): # the roof machine gun
        box(part, (.1, .12, .5), (x, y + .16, z), "steel", 0); tube(part, [(.2, .03), (1.0, .03)], (x, y + .18, z), kind="steel", n=6); tube(part, [(0, .05), (.12, .04)], (x, y, z), "y", "steel", 8); box(part, (.12, .14, .2), (x + .12, y + .15, z), "steel", 0)
    def smoke(part, x, y, z, s, n=4): # smoke launchers
        for i in range(n): tube(part, [(0, .055), (.26, .055)], (x + s * (i % 2) * .13, y + (i // 2) * .14, z - (i % 2) * .05), kind="steel", n=8)
    def grille(z0, z1, half, y, n):
        box("hull", (half * 2 + .08, .03, abs(z1 - z0) + .08), (0, y, (z0 + z1) / 2), "track", 0)
        for i in range(n): box("hull", (half * 2, .045, .05), (0, y + .015, z0 + (z1 - z0) * (i + .5) / n), "body", 0)
        box("hull", (.06, .06, abs(z1 - z0) + .08), (0, y + .015, (z0 + z1) / 2), "body", 0)
    def wheel(holes=6): # one meter in radius, the game makes it any size
        w = .15; tube("wheel", [(-w, .0001), (-w, .3), (-w * .5, .42), (-w * .5, .72), (-w, .8), (-w, .98), (-w * .8, 1), (w * .8, 1), (w, .98), (w, .8), (w * .5, .72), (w * .5, .42), (w, .3), (w * 1.25, .26), (w * 1.25, .0001)], way="x", n=20, caps=(False, False))
        for i in range(holes): a = 2 * math.pi * i / holes; box("wheel", (w * 2.1, .1, .3), (0, math.sin(a) * .56, math.cos(a) * .56), "body", 0, (-a, 0, 0))
    def modern(f, r, deck, slope, skirt=True, low=.44): # a modern tank's hull. f, r: how far it goes to the front and back. slope: how long the front plate is
        side("hull", -1.86, 1.86, [(f, 1.2), (f - .06, 1.27), (f - slope, deck), (r + .1, deck), (r, deck - .06), (r + .06, 1.18), (f - .3, 1.18)])
        side("hull", -1.08, 1.08, [(f - .03, 1.22), (f - .12, 1.05), (f - .75, .5), (f - 1.1, low), (r + .9, low), (r + .15, .8), (r + .02, 1.3)])
        for s in (1, -1):
            if skirt:
                n = 6; a, z = f - .62, r + .42; step = (a - z) / n
                for i in range(n): side("hull", s * 1.83, s * 1.89, [(a - i * step - .015, .74 + (.18 if i == 0 else 0)), (a - i * step - .015, 1.36), (a - (i + 1) * step + .015, 1.36), (a - (i + 1) * step + .015, .74 + (.12 if i == n - 1 else 0))], bevel=.012)
            box("hull", (.7, .03, .34), (s * 1.5, 1.12, f + .02), "track", 0, (.9, 0, 0)); box("hull", (.7, .4, .03), (s * 1.5, 1.0, r - .02), "track", 0) # mud flaps
            box("hull", (.26, .15, .1), (s * 1.28, 1.37, f - .3), "steel", .01); box("hull", (.2, .1, .02), (s * 1.28, 1.37, f - .245), "glass", 0) # lights
            tube("hull", [(0, .05), (.14, .05)], (s * .7, .98, f - .14), kind="steel", n=8); tube("hull", [(-.1, .05), (0, .05)], (s * .7, .95, r + .08), kind="steel", n=8)
            box("hull", (.34, .13, .9), (s * 1.62, deck + .06, r + 1.3)) # boxes for tools
        hatch("hull", .0, deck - .12 * (slope > 1.7), f - slope + .12, .27)
    return P, add, side, along, stack, tube, box, pair, barrel, hatch, smg, smoke, grille, wheel, modern
def dress(K, front, back, turret=True, skirt=True, roll=(-.7, .7), cans=-1.3, cable=(1.9, -1.5), tools=1.2): # real parts that make a tank look used: bolts, cables, tools, handles, bags. Each one is set down on the surface. front, back: how far the hull goes
    P, add, side, along, stack, tube, box, *_ = K; tree = {k: BVHTree.FromBMesh(b) for k, b in P.items() if b.faces}; top = "turret" if turret else "hull"
    def drop(part, x, z): h = tree[part].ray_cast(Vector((x, 6, z)), Vector((0, -1, 0))); return (h[0].y, h[1]) if h[0] else (None, None)
    def beside(part, s, y, z): h = tree[part].ray_cast(Vector((s * 6, y, z)), Vector((-s, 0, 0))); return s * h[0].x if h[0] else None
    def rod(part, pts, r, kind="steel", n=5):
        for a, b in zip(pts, pts[1:]):
            a, b = Vector(a), Vector(b); d = (b - a).normalized(); u = d.orthogonal().normalized(); v = d.cross(u); ring = lambda c: [tuple(c + (u * math.cos(t) + v * math.sin(t)) * r) for t in [2 * math.pi * i / n for i in range(n)]]
            add(part, [ring(a - d * r * .4), ring(b + d * r * .4)], kind, 0, (a == Vector(pts[0]), b == Vector(pts[-1])))
    def bolt(part, x, z, r=.028):
        y, n = drop(part, x, z)
        if y is not None and n.y > .3: tube(part, [(0, r), (.028, r * .8)], (x, y, z), "y", "body", 6, (False, True))
    for s in (1, -1):
        for i in range(13): bolt("hull", s * 1.78, front - .9 - i * (front - back - 1.6) / 12) # along the edges of the hull
        for i in range(5): bolt("hull", s * (.2 + i * .3), front - .35); bolt("hull", s * (.2 + i * .3), back + .16)
        if skirt: # bolts and a strip on the side armor
            for i in range(18):
                z = front - .85 - i * (front - back - 1.4) / 17
                for y in (.86, 1.28):
                    x = beside("hull", s, y, z)
                    if x and x > 1.7: tube("hull", [(0, .024), (s * .022, .018)], (s * x, y, z), "x", "body", 6, (False, True))
        pts = [] # a steel cable for towing, along the top
        for i in range(11):
            z = cable[0] + (cable[1] - cable[0]) * i / 10; x = s * (1.66 + .035 * math.sin(i * 1.7)); y, n = drop("hull", x, z); pts.append((x, (y if y is not None else 1.4) + .03, z))
        rod("hull", pts, .024)
        for q in (pts[0], pts[-1]): tube("hull", [(-.03, .075), (.03, .075)], q, "y", "steel", 10)
        for z, w in ((front - .02, .13), (back - .02, .13)): rod("hull", [(s * .95 - .07, .86, z), (s * .95 - .07, .82, z + (.16 if z > 0 else -.16)), (s * .95 + .07, .82, z + (.16 if z > 0 else -.16)), (s * .95 + .07, .86, z)], .026) # hooks
        box("hull", (.2, .1, .06), (s * 1.45, 1.26, back - .02), "steel", .01); rod("hull", [(s * 1.12, 1.3, front - .28), (s * 1.12, 1.5, front - .22), (s * 1.44, 1.5, front - .22), (s * 1.44, 1.3, front - .28)], .014) # back lights, and guards for the front ones
    # Tools: a shovel, an axe, and a crowbar
    for x, z, long, what in ((-1.42, tools, 1.0, "shovel"), (-1.27, tools - .1, .8, "axe"), (1.42, tools, 1.2, "bar")):
        y = max([q for q in (drop("hull", x, z + d)[0] for d in (-long / 2, 0, long / 2)) if q is not None] or [1.45]) + .035
        rod("hull", [(x, y, z - long / 2), (x, y, z + long / 2)], .02, "steel" if what == "bar" else "wood", 6)
        if what == "shovel": box("hull", (.19, .025, .27), (x, y, z + long / 2 + .1), "steel", .01); rod("hull", [(x - .06, y, z - long / 2), (x + .06, y, z - long / 2)], .018, "wood")
        if what == "axe": box("hull", (.2, .03, .1), (x + .04, y, z + long / 2 - .04), "steel", .008)
        for d in (-.28, .28): box("hull", (.09, .05, .04), (x, y, z + d * long), "steel", 0)
    if turret:
        for s in (1, -1):
            for z in (.35, -1.25): # hooks for lifting the turret, and handles on its sides
                y, n = drop("turret", s * .95, z)
                if y is not None and n.y > .3: rod("turret", [(s * .95, y - .01, z - .07), (s * .95, y + .09, z - .05), (s * .95, y + .09, z + .05), (s * .95, y - .01, z + .07)], .017)
            q = [(z, beside("turret", s, .16, z)) for z in (-.35, -1.05)]
            if all(x for _, x in q): (z0, x0), (z1, x1) = q; rod("turret", [(s * (x0 - .02), .16, z0), (s * (x0 + .07), .16, z0), (s * (x1 + .07), .16, z1), (s * (x1 - .02), .16, z1)], .015)
            for i in range(2): # cans for water and fuel
                z = cans - i * .22; x = beside("turret", s, -.06, z)
                if x: box("turret", (.17, .42, .19), (s * (x + .08), -.06, z), "body", .025); rod("turret", [(s * (x + .08), .14, z - .05), (s * (x + .08), .19, z - .04), (s * (x + .08), .19, z + .04), (s * (x + .08), .14, z + .05)], .012)
        for i in range(12): # bolts around the roof
            a = 2 * math.pi * i / 12; bolt("turret", math.sin(a) * .82, -.45 + math.cos(a) * .8)
        for x in (-.25, .28): y, n = drop("turret", x, .3); y is not None and n.y > .3 and box("turret", (.17, .1, .13), (x, y + .04, .3), "body", .015)
        x = .95; y, n = drop("turret", x, -.55) # box of bullets
        if y is not None: box("turret", (.16, .2, .32), (x, y + .1, -.55), "steel", .015)
    # Rolled-up covers with straps at the back
    zs = [h[0].z for x in roll for h in [tree[top].ray_cast(Vector((x, .05 if turret else 1.95, -8)), Vector((0, 0, 1)))] if h[0]]
    if zs:
        z, y = min(zs) - .13, (.17 if turret else 1.86); a, b = roll; m = (a + b) / 2; g = .05
        for lo, hi, dy, r in ((a, m - g, 0, .15), (m + g, b, .02, .135)):
            tube(top, [(lo, r * .7), (lo + .03, r), (hi - .03, r), (hi, r * .7)], (0, y + dy, z), "x", "wood", 12)
            for f in (.25, .75): c = lo + (hi - lo) * f; tube(top, [(c - .02, r + .01), (c + .02, r + .01)], (0, y + dy, z), "x", "track", 12, (False, False))
    if "gun" in tree: # straps on the gun, and the small mirror at its end
        end = max(v.co.z for v in P["gun"].verts)
        for z in [2.0 + i * .42 for i in range(int((end - 2.6) / .42))]:
            h = tree["gun"].ray_cast(Vector((0, 3, z)), Vector((0, -1, 0)))
            if h[0]: r = h[0].y; tube("gun", [(z - .014, r + .001), (z - .012, r + .009), (z + .012, r + .009), (z + .014, r + .001)], n=12, caps=(False, False))
        h = tree["gun"].ray_cast(Vector((0, 3, end - .16)), Vector((0, -1, 0)))
        if h[0] and turret: box("gun", (.07, .06, .1), (0, h[0].y + .025, end - .16), "steel", .01)

def done(P, name, look=None): thin(P["wheel"], 220); save_parts({k: b for k, b in P.items() if b.faces}, name, 32, look)

def k2():
    K = P, add, side, along, stack, tube, box, pair, barrel, hatch, smg, smoke, grille, wheel, modern = kit(); wheel(); modern(3.65, -3.5, 1.5, 2.3)
    grille(-1.75, -2.35, .95, 1.51, 6); grille(-2.55, -3.25, .95, 1.51, 7)
    # An arrow-shaped turret with a long back
    stack("turret", [(-.52, [(.3, 1.35), (1.0, .95), (1.36, .1), (1.36, -1.5), (1.15, -1.95)]), (-.1, [(.34, 2.05), (1.12, 1.35), (1.56, .3), (1.56, -1.9), (1.3, -2.55)]), (.1, [(.34, 1.95), (1.1, 1.3), (1.52, .25), (1.52, -1.9), (1.28, -2.55)]), (.45, [(.36, .95), (.98, .75), (1.26, .05), (1.28, -1.85), (1.15, -2.45)])], bevel=.035)
    for s in (1, -1):
        box("turret", (.07, .44, 1.95), (s * 1.53, -.02, -.9), bevel=.02) # armor on its sides
        smoke("turret", s * 1.4, .12, .3, -s, 4); box("turret", (.4, .28, .5), (s * .95, .0, -2.6), bevel=.03)
    hatch("turret", -.55, .45, -.35, .32); hatch("turret", .6, .45, -.35, .3); smg("turret", .6, .5, -.1)
    box("turret", (.5, .32, .55), (.62, .55, .45)); box("turret", (.36, .2, .02), (.62, .57, .735), "glass", 0) # gunner's sight
    tube("turret", [(.42, .2), (.55, .2), (.58, .16), (.72, .16), (.74, .2), (1.0, .2), (1.03, .15)], (-.6, 0, .35), "y"); box("turret", (.2, .14, .02), (-.6, .87, .55), "glass", 0)
    tube("turret", [(.44, .03), (.95, .03)], (.0, 0, -2.0), "y", "steel", 8); box("turret", (.16, .1, .16), (0, 1.0, -2.0), "steel", 0)
    box("gun", (.66, .46, .75), (0, 0, 1.6), bevel=.07)
    barrel([(1.8, .19), (2.05, .19), (2.12, .135), (3.1, .135), (3.13, .175), (3.75, .175), (3.78, .125), (5.0, .115), (5.02, .135)], 5.4); dress(K, 3.65, -3.5, cans=-2.1); done(P, "tank-k2", dict(base="4c5738", spots=("594330", "22241e"), seed=21))
def type96():
    K = P, add, side, along, stack, tube, box, pair, barrel, hatch, smg, smoke, grille, wheel, modern = kit(); wheel(5); modern(3.4, -3.25, 1.48, 1.9)
    grille(-1.6, -2.3, .9, 1.49, 7); grille(-2.45, -3.05, .9, 1.49, 6)
    for i in range(4): # armor blocks on the front plate
        for x in (-.9, -.3, .3, .9): box("hull", (.55, .06, .34), (x, 1.33 + i * .042, 3.02 - i * .37), bevel=.012, turn=(.11, 0, 0))
    # A low turret, with wedges of extra armor on each side of the gun
    stack("turret", [(-.5, [(.35, 1.05), (.95, .7), (1.2, 0), (1.1, -.85), (.65, -1.3)]), (-.1, [(.4, 1.3), (1.1, .85), (1.38, 0), (1.25, -1.0), (.75, -1.5)]), (.22, [(.4, 1.0), (.98, .65), (1.2, -.05), (1.08, -.92), (.68, -1.38)]), (.4, [(.35, .55), (.75, .38), (.9, -.1), (.8, -.75), (.5, -1.1)])], bevel=.045)
    for s in (1, -1):
        add("turret", [[(s * .3, y, z) for y, z in ((-.36, 1.3), (-.05, 1.95), (.2, 1.3), (.0, 1.0))], [(s * 1.28, y, z) for y, z in ((-.36, .75), (-.05, 1.2), (.2, .68), (.0, .4))]], bevel=.03)
        for i in range(3): box("turret", (.07, .32, .42), (s * (1.4 - i * .05), .0, .1 - i * .45), bevel=.015, turn=(0, -s * .12, 0))
        smoke("turret", s * 1.2, -.02, .42, -s, 4)
        for y in (-.25, -.08, .09): tube("turret", [(-1.95, .022), (-.75, .022)], (s * 1.3, y, 0), kind="steel", n=6) # the rack around the back
        for z in (-1.0, -1.5, -1.95): tube("turret", [(-.27, .022), (.11, .022)], (s * 1.3, 0, z), "y", "steel", 6)
    for y in (-.25, -.08, .09): tube("turret", [(-1.3, .022), (1.3, .022)], (0, y, -1.95), "x", "steel", 6)
    box("turret", (1.7, .26, .36), (0, -.1, -1.68), bevel=.03)
    hatch("turret", -.45, .38, -.25, .3); tube("turret", [(.3, .36), (.5, .34), (.56, .28)], (.45, 0, -.3), "y"); smg("turret", .45, .54, -.1); box("turret", (.36, .24, .4), (-.5, .42, .35)); box("turret", (.26, .14, .02), (-.5, .44, .56), "glass", 0)
    for x in (-.78, .78): # fuel barrels on the back
        tube("hull", [(-.62, .24), (-.6, .28), (-.22, .28), (-.2, .295), (-.16, .295), (-.14, .28), (.14, .28), (.16, .295), (.2, .295), (.22, .28), (.6, .28), (.62, .24)], (x, 1.62, -3.42), "x")
    box("gun", (.46, .4, .6), (0, 0, 1.35), bevel=.08)
    barrel([(1.5, .16), (1.7, .16), (1.72, .12), (2.9, .12), (2.94, .18), (3.55, .18), (3.6, .115), (5.0, .105)], 5.3); dress(K, 3.4, -3.25, cans=-.75, tools=.6); done(P, "tank-type96", dict(base="5f6b42", spots=("8b7c50", "2c3426"), seed=34))
def challenger1():
    fresh(); bpy.ops.import_scene.gltf(filepath=HEAVY + "challenger_1_main_battle_tank.glb"); size = lambda lo, hi: max(hi - lo)
    kinds = {"Hull_84": ("hull", "body"), "ERA_14": ("hull", "body"), "SideSkirts_294": ("hull", "body"), "Turret_615": ("turret", "body"), "Gear_535": ("turret", "body"), "Glass_536": ("turret", "steel"), "Glass_616": ("hull", "glass"), "Cannon_715": ("gun", "body"), "Wheels_37": ("wheel", "body")}
    spots, W, H = together(sorted(kinds), "tank-challenger1.jpg", 508); least = {"Hull_84": 11, "ERA_14": 6, "Turret_615": 9, "SideSkirts_294": 5, "Gear_535": 5, "Glass_536": 5}
    def sort(name, mat, lo, hi): # leaves out its tracks, antennas, and tiny parts
        if mat not in kinds or lo.y < -3 or size(lo, hi) < least.get(mat, 0): return None
        if mat == "Wheels_37": return ("wheel", "body") if lo.x > 41 and 1.9 < lo.z < 2.1 and hi.y - lo.y > 30 else None
        if mat == "Glass_616" and lo.y > 60: return ("turret", "glass")
        return kinds[mat]
    p = sorted_parts(lambda x, y, z: (x, z, -y), sort, spots, W, H); thin(p["hull"], 80); thin(p["turret"], 90); thin(p["gun"], 320); thin(p["wheel"], 220)
    shape_tank(p, .0245, .0235, -43, 45, 2.05, 73.4, -30, 0, 5.4)
    rolls("challenger1", [(z, 19, 16) for z in (53.4, 17.95, -15.35, -55.35, -88.9, -128.6)] + [(88, 29.5, 11.5), (-158, 29.5, 13.5)], .0245, .0235, -43); save_parts(p, "tank-challenger1")
def amx30():
    K = P, add, side, along, stack, tube, box, pair, barrel, hatch, smg, smoke, grille, wheel, modern = kit(); wheel(5); modern(3.35, -3.3, 1.5, 1.55, skirt=False)
    grille(-1.55, -2.2, 1.0, 1.51, 7); grille(-2.35, -3.1, 1.0, 1.51, 8)
    for s in (1, -1):
        box("hull", (.05, .16, 5.8), (s * 1.85, 1.24, 0), bevel=.012)
        for z in (1.6, .5, -.6): box("hull", (.4, .2, .8), (s * 1.6, 1.58, z - .4), bevel=.04)
    # A round, smooth turret like a turtle shell
    def egg(y, w, front, back, n=28): # a smooth shape seen from above
        r = []
        for i in range(n):
            a = 2 * math.pi * (i + .5) / n; c, s = math.sin(a), math.cos(a); l = front if s > 0 else back; r.append((w * math.copysign(abs(c) ** .92, c), y, math.copysign(abs(s) ** .92, s) * l))
        return r
    add("turret", [egg(*q) for q in ((-.52, 1.08, 1.12, 1.3), (-.35, 1.3, 1.42, 1.62), (-.12, 1.38, 1.6, 1.78), (.1, 1.28, 1.38, 1.66), (.28, 1.05, .98, 1.38), (.4, .74, .55, .95), (.44, .5, .3, .6))])
    tube("turret", [(.32, .44), (.52, .44), (.6, .38), (.78, .34), (.84, .22)], (.42, 0, -.25), "y", n=20); smg("turret", .42, .82, -.05); hatch("turret", -.45, .4, -.3, .28)
    for i in range(7): a = -1.4 + i * .47; box("turret", (.13, .1, .04), (.42 + math.sin(a) * .41, .57, -.25 + math.cos(a) * .41), "glass", 0, (0, a, 0))
    box("turret", (.46, .4, .3), (-.86, .12, 1.12), bevel=.04); box("turret", (.36, .3, .02), (-.86, .12, 1.28), "glass", 0) # searchlight
    box("turret", (1.8, .34, .4), (0, -.1, -1.75), bevel=.05)
    for s in (1, -1): smoke("turret", s * 1.25, -.05, .55, -s, 2); box("turret", (.24, .3, .9), (s * 1.32, -.12, -.75), bevel=.04)
    tube("gun", [(1.1, .34), (1.45, .33), (1.75, .24), (1.85, .16)], n=20)
    barrel([(1.8, .13), (2.6, .13), (2.62, .118), (4.0, .11), (4.02, .125), (4.08, .125), (4.1, .105)], 5.3); dress(K, 3.35, -3.3, skirt=False, cans=-1.2, tools=-1.0); done(P, "tank-amx30", dict(base="525d3c", spots=("4e3c2b", "232420"), seed=47))
def jagdpanther():
    K = P, add, side, along, stack, tube, box, pair, barrel, hatch, smg, smoke, grille, wheel, modern = kit(); wheel(8)
    side("hull", -1.12, 1.12, [(3.25, 1.2), (2.65, .55), (2.3, .46), (-2.7, .46), (-3.1, .9), (-3.25, 1.4), (2.9, 1.4)])
    # The front plate goes up to the roof in one long slope
    along("hull", [(3.3, [(1.66, 1.12), (1.68, 1.18), (1.62, 1.24)]), (1.0, [(1.74, 1.18), (1.8, 1.32), (1.22, 2.68)]), (-1.25, [(1.74, 1.18), (1.8, 1.32), (1.22, 2.68)]), (-1.75, [(1.74, 1.18), (1.8, 1.32), (1.62, 1.78)]), (-3.15, [(1.74, 1.18), (1.78, 1.3), (1.6, 1.7)]), (-3.35, [(1.6, 1.2), (1.62, 1.28), (1.5, 1.4)])], bevel=.07)
    grille(-2.0, -3.0, .55, 1.76, 9)
    for s in (1, -1):
        tube("hull", [(0, .3), (.05, .3), (.07, .24)], (s * 1.05, 1.73, -2.45), "y"); tube("hull", [(0, .1), (.95, .09)], (s * .35, 1.25, -3.42), "y", "steel", 12)
        for i in range(5): side("hull", s * 1.86, s * 1.9, [(2.35 - i * .95, .92), (2.35 - i * .95, 1.34), (1.43 - i * .95, 1.34), (1.43 - i * .95, .92)], bevel=.01) # thin side armor
        box("hull", (.62, .04, 5.9), (s * 1.55, 1.2, 0), bevel=0); box("hull", (.6, .03, .5), (s * 1.52, 1.12, 3.2), bevel=0, turn=(.5, 0, 0))
        box("hull", (.35, .34, .5), (s * .95, 1.25, -3.5), bevel=.04)
        for i in range(4): tube("hull", [(-.05, .12), (-.05, .4), (0, .43), (.05, .43)], (s * 1.2, .5, 1.45 - i * 1.17), "x", "steel", 16) # the inner row of wheels
    tube("hull", [(0, .62), (.1, .6)], (0, 1.98, 1.95), n=20); tube("hull", [(0, .2), (.16, .16)], (.95, 1.72, 2.4), n=14); tube("hull", [(.1, .035), (.5, .03)], (.95, 1.74, 2.4), kind="steel", n=8) # ring around the gun, and the front machine gun
    box("hull", (.36, .1, .06), (-.85, 2.02, 2.06), "glass", 0, (-.6, 0, 0)); hatch("hull", .55, 2.68, -.7, .32); hatch("hull", -.55, 2.68, -.2, .3); box("hull", (.2, .16, .2), (-.6, 2.74, .55)); tube("hull", [(0, .06), (.35, .05)], (.5, 2.66, .45), "y", "steel", 10)
    box("hull", (.5, .5, .06), (0, 2.25, -1.55), bevel=.03, turn=(-.5, 0, 0)); tube("hull", [(-2.6, .06), (.2, .06)], (1.86, 1.52, -.2), kind="steel", n=8)
    for i in range(8): a = 2 * math.pi * i / 8; tube("hull", [(.08, .05), (.15, .045)], (math.cos(a) * .53, 1.98 + math.sin(a) * .53, 1.95), n=8) # bolts around the gun
    slope = lambda z: 2.68 - (z - 1.0) * .626 # how high the front plate is
    for x in (-1.0, -.72, .72): box("hull", (.24, .06, .3), (x, slope(2.75) + .03, 2.75), "track", .015, (.56, 0, 0)) # spare track pieces
    for s in (1, -1):
        for i in range(4): box("hull", (.07, .3, .3), (s * 1.6, 1.95, -.05 - i * .33), "track", .015, (0, 0, s * .4)) # more of them on the sides
        tube("hull", [(-1.5, .09), (.55, .09)], (s * 1.74, 1.42, -1.5), n=10); box("hull", (.3, .2, .75), (s * 1.6, 1.44, 1.45), bevel=.04); tube("hull", [(-2.9, .025), (2.2, .025)], (s * 1.84, 1.36, 0), kind="steel", n=6)
        tube("hull", [(0, .07), (.12, .1), (.13, .08)], (s * 1.45, 1.36, 2.55), kind="steel", n=12); tube("hull", [(2.75, .035), (2.8, .04)], (s * .9, 0, -1.0), "y", "steel", 8)
        box("hull", (.1, .16, .2), (s * 1.25, .95, 3.12), "steel", .02); tube("hull", [(-.04, .3), (.1, .3), (.14, .2)], (s * 1.05, 1.76, -2.45), "y", "track", 18)
    tube("hull", [(2.66, .2), (2.76, .2), (2.82, .12)], (.05, 0, -.95), "y", n=16); tube("hull", [(2.66, .13), (2.8, .13)], (.62, 0, .3), "y", n=14)
    box("hull", (2.2, .035, .05), (0, 2.72, .93), bevel=.01); box("hull", (.5, .05, .7), (0, 1.79, -2.45), bevel=.02); box("hull", (.7, .1, .1), (0, 1.5, -3.4), "steel", .02)
    tube("gun", [(1.7, .5), (2.0, .52), (2.25, .46), (2.55, .34), (2.75, .24), (2.8, .16)], n=22)
    barrel([(2.7, .135), (4.2, .125), (4.22, .11), (5.75, .1), (5.78, .15), (5.95, .16), (5.97, .11), (6.05, .11), (6.07, .16), (6.24, .15)], 6.28, .07); dress(K, 3.3, -3.3, turret=False, skirt=False, tools=-2.4); done(P, "tank-jagdpanther", dict(base="96814f", spots=("475032", "5a3a28"), zimmerit=True))

# ---------------- Two heavy tanks and two more anti-tank vehicles ----------------
def challenger3():
    K = P, add, side, along, stack, tube, box, pair, barrel, hatch, smg, smoke, grille, wheel, modern = kit(); wheel(6); modern(3.6, -3.5, 1.48, 2.0)
    grille(-1.75, -2.35, .95, 1.49, 6); grille(-2.55, -3.25, .95, 1.49, 7)
    for s in (1, -1):
        for i in range(5): box("hull", (.09, .52, .92), (s * 1.9, 1.0, 2.2 - i * .96), bevel=.025) # thick armor blocks on the sides
    # A new, wide turret with flat, angled plates and a long box at the back
    stack("turret", [(-.52, [(.36, 1.3), (1.2, .75), (1.5, .0), (1.5, -1.6), (1.3, -2.3)]), (-.12, [(.4, 1.95), (1.38, 1.15), (1.7, .2), (1.7, -1.75), (1.45, -2.65)]), (.12, [(.4, 1.8), (1.34, 1.05), (1.66, .15), (1.66, -1.75), (1.42, -2.65)]), (.46, [(.38, .75), (1.08, .5), (1.36, -.05), (1.4, -1.7), (1.26, -2.5)])], bevel=.035)
    for s in (1, -1):
        for i in range(3): box("turret", (.08, .4, .6), (s * 1.7, -.02, -.15 - i * .66), bevel=.02)
        smoke("turret", s * 1.3, .28, .55, -s, 4); box("turret", (.62, .3, .4), (s * .75, .0, -2.75), bevel=.03)
        box("turret", (.16, .2, .16), (s * 1.12, .52, -2.0), bevel=.02); box("turret", (.1, .1, .02), (s * 1.12, .53, -1.91), "glass", 0) # sensors that watch for missiles
    hatch("turret", -.5, .46, -.6, .31); hatch("turret", .55, .46, -.55, .32); smg("turret", -.5, .52, -.35)
    box("turret", (.52, .3, .5), (-.68, .56, .2), bevel=.03); box("turret", (.38, .18, .02), (-.68, .58, .46), "glass", 0) # gunner's sight
    tube("turret", [(.42, .22), (.56, .22), (.6, .17), (.74, .17), (.76, .22), (1.04, .22), (1.08, .16)], (.55, 0, .1), "y"); box("turret", (.22, .15, .02), (.55, .91, .325), "glass", 0) # commander's sight
    box("gun", (.7, .5, .8), (0, 0, 1.5), bevel=.09)
    barrel([(1.8, .18), (2.0, .18), (2.05, .135), (3.2, .135), (3.24, .19), (3.95, .19), (4.0, .125), (5.5, .11), (5.52, .13)], 5.85); dress(K, 3.6, -3.5, cans=-2.2); done(P, "tank-challenger3", dict(base="5b6344", spots=("33382a", "7a6f4f"), seed=59))
def egg(y, w, front, back, z=0, n=28): # a smooth shape seen from above
    r = []
    for i in range(n):
        a = 2 * math.pi * (i + .5) / n; c, s = math.sin(a), math.cos(a); r.append((w * math.copysign(abs(c) ** .9, c), y, z + math.copysign(abs(s) ** .9, s) * (front if s > 0 else back)))
    return r
def challenger3b(): # the downloaded Challenger 3. challenger3() is the one that was made for this game
    fresh(); bpy.ops.import_scene.gltf(filepath=HEAVY + "challenger_3_mbt__british_army_warno_mod.glb"); W, H = 1024, 1536; sheet = array("f", bytes(W * H * 16)); spots = {}
    for m in bpy.data.materials:
        for start, at, size in (("Chally_Hull", (0, 0), (768, 768)), ("CR31", (0, 768), (768, 768)), ("SideSkirts", (768, 0), (256, 256)), ("CR32", (768, 256), (256, 512)), ("Chally_Wheels", (768, 768), (256, 256)), ("Chally_Lights", (768, 1024), (256, 256)), ("material", (768, 1280), (256, 256))):
            if m.name.startswith(start): i = picture(m.name).copy(); i.scale(*size); spots[m.name] = put_picture(sheet, W, i, at)
    for k in range(len(sheet)): sheet[k] = 1 if k % 4 == 3 else min(1, sheet[k] * 1.4 + .02) # its picture is very dark
    keep_picture(sheet, W, H, "tank-challenger3-low.jpg")
    def sort(name, mat, lo, hi):
        n = int(name.split("_")[1].split(".")[0]); c = (lo + hi) / 2
        if n == 58: return ("wheel", "body")
        if n in (8, 10, 78, 80, 82) or mat.startswith("Chally_Wheels") and n not in (70, 73, 76, 37, 40, 43): return None # its tracks, its other wheels, what holds the wheels, and its antennas
        if small(lo, hi, .11): return None
        return ("hull" if n < 80 else "gun" if n in (86, 88, 93) else "turret", "glass" if mat.startswith("Chally_Lights") else "body")
    p = sorted_parts(lambda x, y, z: (y, z, x), sort, spots, W, H)
    for part, most in (("hull", lambda n: 10 + n * .22), ("turret", lambda n: 10 + n * .3), ("gun", lambda n: 20 + n * .38), ("wheel", 150)): thin(p[part], most)
    shape_tank(p, 1.09, .9, -.2, 1.0, 1.92, 1.86, -.2, 0, 6.0) # its turret is far forward, so the hull is moved back to put the turret in the middle
    rolls("challenger3", [(z, .465, .39) for z in (2.05, 1.14, .27, -.705, -1.6, -2.59)] + [(2.965, .8, .3), (-3.37, .755, .36)], 1.09, .9, -.2); save_parts(p, "tank-challenger3-low")
def tiger():
    K = P, add, side, along, stack, tube, box, pair, barrel, hatch, smg, smoke, grille, wheel, modern = kit(); wheel(8)
    # A big box: a straight plate for the driver, and a step down to the nose
    side("hull", -1.15, 1.15, [(3.2, 1.12), (2.75, .58), (2.45, .48), (-2.8, .48), (-3.3, 1.0), (-3.3, 1.5), (2.2, 1.5), (3.12, 1.3)], bevel=.025)
    side("hull", -1.8, 1.8, [(2.15, 1.2), (2.1, 1.64), (-3.25, 1.64), (-3.38, 1.2)], bevel=.025)
    grille(-1.75, -2.35, .5, 1.65, 6); grille(-2.5, -3.1, .5, 1.65, 6)
    for s in (1, -1):
        side("hull", s * 1.12, s * 1.84, [(3.3, 1.08), (3.32, 1.13), (2.9, 1.27), (2.1, 1.27), (2.1, 1.21), (2.88, 1.21)], bevel=0) # mudguards
        for i in range(5): side("hull", s * 1.8, s * 1.86, [(2.05 - i * 1.06, 1.02), (2.05 - i * 1.06, 1.24), (1.02 - i * 1.06, 1.24), (1.02 - i * 1.06, 1.02)], bevel=.01)
        for i in range(4): tube("hull", [(-.05, .12), (-.05, .4), (0, .43), (.05, .43)], (s * 1.2, .5, 1.45 - i * 1.17), "x", "steel", 16) # the inner row of wheels
        for z in (-1.75, -2.5): tube("hull", [(0, .33), (.04, .33), (.05, .27)], (s * 1.12, 1.63, z - .3), "y", n=18); tube("hull", [(.051, .26), (.055, .25)], (s * 1.12, 1.63, z - .3), "y", "track", 18)
        tube("hull", [(1.25, .13), (2.05, .13), (2.1, .1)], (s * .55, 0, -3.5), "y", "steel", 14); side("hull", s * .55 - .24, s * .55 + .24, [(-3.38, 1.1), (-3.38, 1.6), (-3.68, 1.6), (-3.68, 1.1)], bevel=.03) # exhausts
        tube("hull", [(0, .09), (.14, .11), (.15, .09)], (s * 1.35, 1.74, 1.95), kind="steel", n=14) # lights
        hatch("hull", s * .85, 1.64, 1.62, .27)
    box("hull", (.62, .2, .08), (-.62, 1.47, 2.17), bevel=.03); box("hull", (.4, .06, .03), (-.62, 1.48, 2.22), "glass", 0) # the driver looks out here
    tube("hull", [(0, .22), (.1, .2), (.18, .1)], (.65, 1.45, 2.12), n=18); tube("hull", [(.12, .035), (.5, .03)], (.65, 1.45, 2.12), kind="steel", n=8)
    for x in (-.9, -.6, -.3, .3, .6, .9): box("hull", (.26, .3, .06), (x, .87, 3.06), "track", .012, (.7, 0, 0)) # spare track on the nose
    # The turret: straight sides that bend around the back like a horseshoe
    def shoe(y, w, f): return [(x, y, z) for x, z in [(w * .93, f), (w, f - .5)] + [(w * math.cos(math.pi * i / 12), -.35 - 1.2 * w / 1.2 * math.sin(math.pi * i / 12)) for i in range(13)] + [(-w, f - .5), (-w * .93, f)]]
    add("turret", [shoe(-.5, 1.2, 1.12), shoe(.4, 1.18, 1.1), shoe(.45, 1.12, 1.04)], bevel=0)
    box("turret", (1.7, .5, .42), (0, -.04, -1.72), bevel=.05); box("turret", (.03, .4, .44), (0, -.04, -1.73), "track", 0) # a box for bags
    tube("turret", [(.44, .37), (.74, .37), (.78, .32)], (-.52, 0, -.5), "y", n=20); tube("turret", [(.78, .29), (.81, .27)], (-.52, 0, -.5), "y", n=16)
    for i in range(6): a = i * math.pi / 3; box("turret", (.17, .07, .03), (-.52 + math.sin(a) * .37, .64, -.5 + math.cos(a) * .37), "glass", 0, (0, a, 0))
    hatch("turret", .5, .45, .0, .26); tube("turret", [(.44, .16), (.54, .16), (.57, .1)], (.1, 0, -.75), "y")
    for s in (1, -1):
        smoke("turret", s * 1.24, .12, .72, s, 3)
    box("gun", (1.95, .74, .26), (0, 0, 1.22), bevel=.05); tube("gun", [(1.3, .36), (1.55, .34), (1.62, .26)], n=20); tube("gun", [(1.33, .05), (1.37, .05)], (.62, .06, 0), kind="track", n=8)
    barrel([(1.6, .2), (2.35, .19), (2.4, .145), (4.65, .115), (4.67, .17), (4.88, .18), (4.9, .125), (4.98, .125), (5.0, .18), (5.2, .165)], 5.25, .08)
    dress(K, 3.2, -3.3, skirt=False, cans=-.65, cable=(1.7, -1.2), tools=-.1); done(P, "tank-tiger", dict(base="8f7d55", spots=("5a5a3a", "5f4330"), seed=61, zimmerit=True))
def tiger2(): # the downloaded Tiger. tiger() is the one that was made for this game
    fresh(); bpy.ops.import_scene.gltf(filepath=HEAVY + "tiger_i.glb"); W, H = 1024, 1536; sheet = array("f", bytes(W * H * 16)); spots = {}
    for mat, at, size in (("Material", (0, 0), (1024, 1024)), ("Material.003", (0, 1024), (512, 512)), ("Material.004", (512, 1024), (512, 256)), ("Material.001", (512, 1280), (256, 256))): i = picture(mat).copy(); i.scale(*size); spots[mat] = put_picture(sheet, W, i, at)
    for k in range(3, len(sheet), 4): sheet[k] = 1
    keep_picture(sheet, W, H, "tank-tiger-i.jpg")
    def sort(name, mat, lo, hi):
        c = (lo + hi) / 2
        if mat == "Material.002": return None # its tracks
        if mat == "Material.001": # one of the outer wheels turns. The inner ones stay still behind them
            if lo.x > 1.6 and -.6 < c.z + .18 < .6 and abs(c.z + .18) < .06 : return ("wheel", "body")
            return ("hull", "body") if 1.4 < abs(c.x) < 1.5 and hi.y - lo.y > .7 and hi.z - lo.z < .85 else None
        if small(lo, hi, .09): return None # tiny parts
        return ({"Material": "hull", "Material.003": "turret", "Material.004": "gun"}[mat], "body")
    p = sorted_parts(lambda x, y, z: (x, z, -y), sort, spots, W, H)
    for v in p["gun"].verts:
        if v.co.z > 1.335: v.co.x += .05 # the barrel sits a little to the side
    for part, most in (("hull", lambda n: 14 + n * .33), ("turret", lambda n: 24 + n * .5), ("gun", 380), ("wheel", 95)): print("BEFORE", part, sum(len(f.verts) - 2 for f in p[part].faces)); thin(p[part], most)
    shape_tank(p, 1.03, 1.06, -.1, .9, 2.25, 2.15, -.1, 0, 5.35)
    rolls("tiger", [(z, .48, .4) for z in (1.89, .86, -.18, -1.22)] + [(2.51, .77, .37), (-2.36, .52, .29)], 1.03, 1.06, -.1); save_parts(p, "tank-tiger-i")
def is2():
    K = P, add, side, along, stack, tube, box, pair, barrel, hatch, smg, smoke, grille, wheel, modern = kit(); wheel(6)
    side("hull", -1.15, 1.15, [(3.3, 1.12), (2.7, .52), (2.3, .44), (-2.8, .44), (-3.3, .95), (-3.35, 1.3), (-2.8, 1.52), (1.9, 1.52)], bevel=.035)
    # The sides lean in over the tracks, and the front comes to a blunt nose
    along("hull", [(3.05, [(.8, 1.1), (.8, 1.2), (.6, 1.3)]), (1.85, [(1.3, 1.1), (1.42, 1.25), (1.0, 1.56)]), (1.1, [(1.72, 1.1), (1.76, 1.24), (1.42, 1.57)]), (-2.75, [(1.72, 1.1), (1.76, 1.24), (1.42, 1.57)]), (-3.3, [(1.6, 1.1), (1.6, 1.2), (1.3, 1.3)])], bevel=.05)
    grille(-1.7, -2.6, .85, 1.58, 8)
    for s in (1, -1):
        box("hull", (.68, .04, 6.0), (s * 1.52, 1.15, 0), bevel=0); box("hull", (.68, .03, .55), (s * 1.52, 1.05, 3.2), bevel=0, turn=(.45, 0, 0)); box("hull", (.68, .03, .45), (s * 1.52, 1.07, -3.18), bevel=0, turn=(-.4, 0, 0))
        for z in (-1.25, -2.3): # round fuel barrels
            tube("hull", [(-.48, .2), (-.46, .23), (-.2, .23), (-.18, .245), (-.14, .245), (-.12, .23), (.12, .23), (.14, .245), (.18, .245), (.2, .23), (.46, .23), (.48, .2)], (s * 1.62, 1.55, z), n=18)
        box("hull", (.32, .2, .85), (s * 1.62, 1.28, 1.35), bevel=.03); box("hull", (.32, .2, .7), (s * 1.62, 1.28, .35), bevel=.03)
        tube("hull", [(-3.5, .1), (-3.1, .1)], (s * .45, 1.42, 0), kind="steel", n=12)
        for i in range(3): tube("hull", [(-.06, .11), (.06, .11)], (s * 1.3, .98, 1.5 - i * 1.5), "x", "steel", 12) # small wheels that carry the track
    box("hull", (.42, .16, .08), (0, 1.42, 2.42), bevel=.02, turn=(-.95, 0, 0)); box("hull", (.3, .06, .03), (0, 1.47, 2.44), "glass", 0, (-.95, 0, 0)); tube("hull", [(0, .09), (.13, .11), (.14, .09)], (-.65, 1.42, 2.35), kind="steel", n=14)
    # A long, round turret, wider at the back than at the gun
    add("turret", [egg(*q) for q in ((-.5, 1.12, 1.1, 1.5), (-.36, 1.28, 1.3, 1.8), (-.1, 1.3, 1.34, 1.88), (.18, 1.18, 1.16, 1.76), (.36, 1.0, .9, 1.55), (.44, .84, .68, 1.32), (.46, .6, .4, 1.0))])
    tube("turret", [(.36, .38), (.7, .37), (.75, .31)], (-.48, 0, -.5), "y", n=20); tube("turret", [(.75, .28), (.79, .25)], (-.48, 0, -.5), "y", n=16)
    for i in range(6): a = i * math.pi / 3 + .3; box("turret", (.16, .06, .03), (-.48 + math.sin(a) * .375, .63, -.5 + math.cos(a) * .375), "glass", 0, (0, a, 0))
    hatch("turret", .45, .45, -.25, .28); smg("turret", -.48, .76, -.75); tube("turret", [(.4, .13), (.56, .13), (.6, .08)], (.35, 0, .32), "y"); tube("turret", [(.4, .13), (.56, .13), (.6, .08)], (-.3, 0, .32), "y")
    for y in (.02, .2): # rails for soldiers to hold on to
        for s in (1, -1): tube("turret", [(-1.3, .02), (-.6, .02)], (s * (1.34 - y * .35), y, 0), kind="steel", n=6)
    tube("turret", [(-1.98, .12), (-1.7, .16)], (.35, .0, 0), n=12); tube("turret", [(-2.3, .03), (-1.95, .03)], (.35, .0, 0), kind="steel", n=8) # the machine gun at the back
    box("gun", (1.25, .72, .34), (0, 0, 1.28), bevel=.12); tube("gun", [(1.35, .34), (1.7, .31), (1.8, .22)], n=20)
    barrel([(1.75, .19), (2.7, .18), (2.75, .15), (4.85, .13), (4.87, .2), (5.03, .22), (5.05, .14), (5.14, .14), (5.16, .22), (5.38, .19)], 5.42, .095)
    dress(K, 3.25, -3.25, skirt=False, cans=-1.0, cable=(.9, -.8), tools=.4); done(P, "tank-is2", dict(base="4a5632", spots=("56603c", "39402a"), seed=73))
def achilles():
    K = P, add, side, along, stack, tube, box, pair, barrel, hatch, smg, smoke, grille, wheel, modern = kit(); wheel(6)
    side("hull", -1.12, 1.12, [(2.95, 1.35), (3.2, 1.05), (3.12, .7), (2.75, .48), (-2.75, .48), (-3.15, .8), (-3.15, 1.4)], bevel=.05)
    # Thin plates that lean in on every side
    along("hull", [(3.0, [(1.72, 1.1), (1.74, 1.18), (1.7, 1.26)]), (1.55, [(1.82, 1.1), (1.86, 1.22), (1.4, 1.62)]), (-2.7, [(1.82, 1.1), (1.86, 1.22), (1.4, 1.62)]), (-3.3, [(1.76, 1.1), (1.78, 1.2), (1.6, 1.3)])], bevel=.03)
    grille(-1.75, -2.6, .95, 1.63, 9)
    for s in (1, -1):
        for i in range(5):
            for y, x in ((1.31, 1.77), (1.51, 1.54)): tube("hull", [(-.03, .05), (.05, .04)], (s * x, y, 1.1 - i * .85), "x", n=8) # round studs on the sides
        for i in range(3): box("hull", (.3, .34, .5), (s * 1.25, .72, 1.6 - i * 1.6), "steel", .05) # what holds the wheels
        hatch("hull", s * .6, 1.6, 1.3, .27); tube("hull", [(0, .09), (.13, .11), (.14, .09)], (s * 1.35, 1.42, 2.55), kind="steel", n=14)
        box("hull", (.6, .3, .32), (s * .75, 1.42, -3.32), bevel=.03)
    for x in (-.75, -.45, -.15, .15, .45, .75): box("hull", (.26, .06, .3), (x, 1.485, 2.32), "track", .012, (.245, 0, 0)) # spare track
    # An open turret: slanted sides, no roof, and heavy blocks at the back to balance the gun
    low, mid, top = [(.55, 1.2), (.98, .85), (1.08, -.9), (.8, -1.45)], [(.6, 1.5), (1.2, .95), (1.34, -.95), (.95, -1.75)], [(.5, 1.05), (.98, .72), (1.08, -.95), (.8, -1.6)]
    stack("turret", [(-.5, low), (-.12, mid), (.44, top)], bevel=.025)
    inside = lambda k: [(x * k, -.25 + (z + .25) * k) for x, z in top]
    stack("turret", [(.435, inside(.86)), (.452, inside(.86))], "track", 0)
    for s in (1, -1):
        box("turret", (.1, .1, 1.5), (s * .93, .49, -.2), bevel=.02, turn=(0, s * -.05, 0)); box("turret", (.62, .5, .42), (s * .42, .06, -1.85), bevel=.05)
        box("turret", (.3, .08, .34), (s * .5, .47, -.35), "steel", .03); box("turret", (.3, .28, .08), (s * .5, .55, -.56), "steel", .03) # seats
        for z in (.15, -.35): tube("turret", [(-.04, .06), (.05, .05)], (s * 1.24, .08, z), "x", n=8)
    box("turret", (.3, .16, .75), (0, .5, -.35), "steel", .03); box("turret", (1.4, .07, .1), (0, .48, .78), bevel=.02); smg("turret", .55, .46, -1.35) # the back of the gun, seen from above
    box("gun", (1.05, .66, .5), (0, 0, 1.42), bevel=.1); tube("gun", [(1.6, .25), (1.95, .22), (2.0, .15)], n=20)
    barrel([(1.95, .13), (3.0, .125), (3.02, .11), (4.75, .095), (4.77, .15), (4.9, .165), (5.2, .165), (5.32, .14)], 5.36, .065)
    dress(K, 3.05, -3.15, skirt=False, cans=-1.05, cable=(1.2, -1.4), tools=.2); done(P, "tank-achilles", dict(base="565a38", spots=("4a4a30", "2c2e22"), seed=82))
def type89():
    K = P, add, side, along, stack, tube, box, pair, barrel, hatch, smg, smoke, grille, wheel, modern = kit(); wheel(5); modern(3.35, -3.3, 1.5, 2.1, skirt=False)
    grille(1.95, 1.3, .55, 1.44, 6) # its engine is in the front
    for s in (1, -1):
        side("hull", s * 1.83, s * 1.88, [(3.0, 1.06), (2.8, 1.36), (-3.15, 1.36), (-3.15, 1.06)], bevel=.01)
        for z in (-1.7, -2.6): box("hull", (.36, .22, .75), (s * 1.6, 1.58, z), bevel=.04)
        for i in range(3): tube("hull", [(-.06, .11), (.06, .11)], (s * 1.3, .98, 1.5 - i * 1.5), "x", "steel", 12)
    box("hull", (1.1, .8, .06), (0, 1.02, -3.32), bevel=.03); box("hull", (.12, .1, .06), (.38, 1.05, -3.37), "steel", 0) # the back door
    # A tall, boxy turret with a wedge at the front and room for shells at the back
    stack("turret", [(-.5, [(.42, 1.1), (1.0, .7), (1.18, 0), (1.18, -1.4), (1.05, -1.65)]), (-.2, [(.46, 1.5), (1.14, .95), (1.38, .1), (1.38, -1.9), (1.2, -2.15)]), (.12, [(.46, 1.38), (1.1, .85), (1.32, .05), (1.32, -1.9), (1.16, -2.15)]), (.5, [(.4, .72), (.86, .5), (1.08, -.1), (1.1, -1.8), (1.0, -2.02)])], bevel=.03)
    for s in (1, -1):
        smoke("turret", s * 1.34, -.02, .5, -s, 4); box("turret", (.16, .36, .85), (s * 1.42, -.04, -1.35), bevel=.03)
        for y in (-.28, -.08, .12): tube("turret", [(-2.5, .02), (-2.1, .02)], (s * 1.1, y, 0), kind="steel", n=6)
    for y in (-.28, -.08, .12): tube("turret", [(-1.1, .02), (1.1, .02)], (0, y, -2.5), "x", "steel", 6) # a rack around the back
    box("turret", (1.5, .24, .26), (0, -.12, -2.32), "wood", .05)
    hatch("turret", -.5, .5, -.55, .3); tube("turret", [(.48, .36), (.66, .34), (.7, .28)], (.5, 0, -.6), "y", n=20); smg("turret", .5, .68, -.35)
    box("turret", (.44, .3, .45), (-.55, .56, .2), bevel=.04); box("turret", (.3, .17, .02), (-.55, .58, .435), "glass", 0); tube("turret", [(.48, .03), (1.0, .03)], (0, 0, -1.7), "y", "steel", 8)
    box("gun", (.72, .5, .6), (0, 0, 1.42), bevel=.09); tube("gun", [(1.65, .23), (1.85, .22), (1.9, .16)], n=18)
    barrel([(1.85, .14), (3.0, .135), (3.03, .2), (3.7, .2), (3.74, .125), (5.35, .11), (5.37, .13), (5.55, .13)], 5.6, .075)
    dress(K, 3.35, -3.3, skirt=False, cans=-.75, tools=-.3); done(P, "tank-type89", dict(base="5a6840", spots=("8a7a4c", "2b3324"), seed=95))

def amx10(): # the AMX-10 RC: six big wheels instead of tracks, and a wide turret with a 105 mm gun
    K = P, add, side, along, stack, tube, box, pair, barrel, hatch, smg, smoke, grille, wheel, modern = kit(); w = .23
    tube("wheel", [(-w * .5, .0001), (-w * .5, .2), (-w * .7, .26), (-w * .25, .34), (-w * .25, .52), (-w * .8, .58), (-w, .66), (-w, .9), (-w * .75, 1), (w * .75, 1), (w, .9), (w, .66), (w * .8, .58), (w * .25, .52), (w * .25, .34), (w * .7, .26), (w * .5, .2), (w * .5, .0001)], way="x", n=22, caps=(False, False))
    for i in range(8): a = 2 * math.pi * i / 8; tube("wheel", [(.02, .035), (w * .55, .03)], (0, math.sin(a) * .43, math.cos(a) * .43), "x", "steel", 5)
    side("hull", -1.16, 1.16, [(3.3, 1.22), (2.75, .72), (2.3, .58), (-2.9, .58), (-3.25, .9), (-3.32, 1.42), (2.9, 1.42)], bevel=.05)
    # A boat's shape: a long sloped nose, and sides that go out over the wheels
    along("hull", [(3.42, [(1.2, 1.18), (1.22, 1.24), (1.12, 1.3)]), (1.55, [(1.78, 1.3), (1.82, 1.42), (1.5, 1.76)]), (-2.85, [(1.78, 1.3), (1.82, 1.42), (1.5, 1.76)]), (-3.4, [(1.68, 1.3), (1.7, 1.38), (1.45, 1.6)])], bevel=.035)
    box("hull", (1.9, .05, 1.05), (0, 1.56, 2.45), bevel=.02, turn=(.245, 0, 0)); grille(-1.95, -2.95, 1.1, 1.77, 10)
    for s in (1, -1):
        for z in (2.1, 0, -2.1): box("hull", (.36, .2, .3), (s * 1.22, .62, z), "steel", .04); box("hull", (.14, .62, .16), (s * 1.2, .98, z - .3), "steel", .03) # the arms that hold the wheels
        for z in (1.05, -1.05): side("hull", s * 1.2, s * 1.7, [(z + .3, 1.36), (z + .2, .98), (z - .2, .98), (z - .3, 1.36)], bevel=.02) # boxes between the wheels
        tube("hull", [(0, .1), (.14, .12), (.15, .09)], (s * 1.2, 1.5, 2.72), kind="steel", n=14); box("hull", (.6, .22, .8), (s * 1.42, 1.72, -2.35), bevel=.04)
        tube("hull", [(-.12, .2), (.1, .24)], (s * .85, 1.0, -3.42), kind="steel", n=14); box("hull", (.22, .1, .05), (s * 1.4, 1.42, -3.42), "steel", .01) # water jets at the back
    hatch("hull", -.62, 1.68, 1.75, .28)
    for x in (-.8, -.62, -.44): box("hull", (.15, .08, .06), (x, 1.75, 2.12), "glass", 0)
    stack("turret", [(-.44, [(.4, 1.0), (1.0, .7), (1.2, 0), (1.15, -1.3), (.9, -1.5)]), (-.16, [(.5, 1.5), (1.15, 1.05), (1.45, .1), (1.4, -1.6), (1.05, -1.95)]), (.14, [(.48, 1.32), (1.08, .92), (1.36, .05), (1.32, -1.6), (1.0, -1.92)]), (.46, [(.4, .6), (.8, .42), (1.06, -.15), (1.05, -1.5), (.85, -1.75)])], bevel=.035)
    for s in (1, -1):
        smoke("turret", s * 1.36, -.05, -.95, s, 2); box("turret", (.3, .3, .62), (s * 1.16, .1, -1.75), bevel=.04)
    box("turret", (.52, .36, .55), (.58, .6, .1), bevel=.05); box("turret", (.36, .2, .02), (.58, .62, .385), "glass", 0) # the big sight
    tube("turret", [(.44, .36), (.58, .34), (.66, .24)], (-.48, 0, -.55), "y", n=20); hatch("turret", .5, .46, -.8, .3); smg("turret", -.48, .62, -.35)
    for a in range(6): q = a * math.pi / 3; box("turret", (.15, .08, .05), (-.48 + math.sin(q) * .32, .6, -.55 + math.cos(q) * .32), "glass", 0, (0, q, 0))
    box("turret", (1.7, .26, .34), (0, .02, -2.1), "wood", .06)
    box("gun", (.86, .56, .55), (0, 0, 1.45), bevel=.11); tube("gun", [(1.65, .24), (1.95, .21), (2.0, .15)], n=20)
    barrel([(1.95, .13), (3.1, .125), (3.13, .165), (3.65, .165), (3.68, .115), (5.0, .1), (5.02, .15), (5.12, .17), (5.2, .17), (5.22, .11), (5.3, .11), (5.32, .165), (5.45, .15)], 5.5, .068)
    dress(K, 3.3, -3.38, skirt=False, cans=-1.0, cable=(1.1, -1.6), tools=.3); done(P, "tank-amx10", dict(base="5b6544", spots=("4a3a2a", "23261f"), seed=133))
def asu85(): # small and low, with a sloped front and no turret, made to be dropped from planes
    K = P, add, side, along, stack, tube, box, pair, barrel, hatch, smg, smoke, grille, wheel, modern = kit(); wheel(6)
    side("hull", -1.12, 1.12, [(3.1, 1.25), (2.75, .72), (2.4, .5), (-2.75, .5), (-3.15, .85), (-3.2, 1.35), (2.9, 1.35)], bevel=.05)
    along("hull", [(3.28, [(1.66, 1.12), (1.68, 1.18), (1.6, 1.25)]), (1.15, [(1.74, 1.16), (1.8, 1.32), (1.24, 2.42)]), (-1.15, [(1.74, 1.16), (1.8, 1.32), (1.24, 2.42)]), (-1.5, [(1.74, 1.16), (1.8, 1.3), (1.6, 1.72)]), (-3.05, [(1.74, 1.16), (1.78, 1.28), (1.58, 1.64)]), (-3.3, [(1.62, 1.16), (1.64, 1.24), (1.5, 1.38)])], bevel=.05)
    slope = lambda z: 2.42 - (z - 1.15) * .549 # how high the front plate is
    grille(-1.8, -2.75, .85, 1.72, 9)
    for s in (1, -1):
        box("hull", (.62, .04, 6.0), (s * 1.5, 1.14, 0), bevel=0); box("hull", (.6, .03, .42), (s * 1.5, 1.07, 3.18), bevel=0, turn=(.5, 0, 0))
        tube("hull", [(-.6, .19), (-.56, .22), (.56, .22), (.6, .19)], (s * .78, 1.6, -3.32), "x", n=16) # fuel drums at the back
        for x in (.45, 1.1): tube("hull", [(x - .02, .235), (x + .02, .235)], (0, 1.6, -3.32) if s > 0 else (-2 * x, 1.6, -3.32), "x", "steel", 16)
        tube("hull", [(0, .1), (.12, .12), (.13, .09)], (s * 1.3, slope(2.75) + .12, 2.72), kind="steel", n=14); box("hull", (.3, .2, .8), (s * 1.6, 1.42, 1.55), bevel=.04)
        for i in range(3): tube("hull", [(-.06, .1), (.06, .1)], (s * 1.22, 1.0, 1.55 - i * 1.5), "x", "steel", 12)
        tube("hull", [(-2.4, .025), (.9, .025)], (s * 1.72, 1.56, 0), kind="steel", n=6); box("hull", (.26, .16, .7), (s * 1.62, 1.44, -.6), bevel=.03)
    tube("hull", [(0, .06), (.35, .05)], (.95, 2.4, -.8), "y", "steel", 10)
    tube("hull", [(1.35, .62), (1.72, .6), (1.82, .5)], (0, 1.98, 0), n=22) # ring around the gun
    for i in range(10): a = 2 * math.pi * i / 10; tube("hull", [(1.7, .045), (1.86, .04)], (math.cos(a) * .53, 1.98 + math.sin(a) * .53, 0), n=7)
    box("hull", (.34, .1, .06), (-.82, slope(1.75) + .06, 1.75), "glass", 0, (-.5, 0, 0)); hatch("hull", .62, 2.42, -.55, .3); hatch("hull", -.6, 2.42, -.55, .33); smg("hull", -.6, 2.52, -.1)
    box("hull", (.3, .26, .34), (.62, 2.53, .45), bevel=.04); box("hull", (.2, .13, .02), (.62, 2.55, .63), "glass", 0); tube("hull", [(0, .14), (.12, .17), (.14, .13)], (-.72, 2.6, .75), kind="steel", n=16); box("hull", (.08, .16, .08), (-.72, 2.47, .78), "steel", 0) # sight and searchlight
    for x in (-.35, 0, .35): box("hull", (.28, .06, .34), (x, slope(2.7) + .03, 2.7), "track", .012, (.5, 0, 0)) # spare track
    tube("gun", [(1.5, .42), (1.9, .44), (2.15, .38), (2.45, .26), (2.55, .16)], n=22)
    barrel([(2.45, .12), (3.7, .115), (3.72, .16), (4.15, .16), (4.18, .105), (5.2, .095), (5.22, .15), (5.36, .16), (5.38, .1), (5.46, .1), (5.48, .16), (5.62, .15)], 5.66, .06)
    dress(K, 3.25, -3.28, turret=False, skirt=False, tools=-2.2, cable=(.9, -1.4)); done(P, "tank-asu85", dict(base="4c5a38", spots=("5d5538",), seed=141))
def m56(): # the M56 Scorpion: a big gun on a small open carrier. Only a shield protects the crew
    K = P, add, side, along, stack, tube, box, pair, barrel, hatch, smg, smoke, grille, wheel, modern = kit(); wheel(8)
    side("hull", -1.1, 1.1, [(3.0, 1.2), (2.7, .75), (2.3, .52), (-2.7, .52), (-3.0, .8), (-3.05, 1.36), (2.7, 1.36)], bevel=.05)
    along("hull", [(3.15, [(1.7, 1.12), (1.72, 1.18), (1.62, 1.26)]), (2.1, [(1.76, 1.14), (1.8, 1.3), (1.66, 1.56)]), (-2.9, [(1.76, 1.14), (1.8, 1.3), (1.66, 1.56)]), (-3.15, [(1.72, 1.14), (1.74, 1.22), (1.62, 1.36)])], bevel=.04)
    grille(1.95, 1.2, .9, 1.57, 8) # the engine is in the front
    for s in (1, -1):
        box("hull", (.6, .03, .4), (s * 1.48, 1.06, 3.1), bevel=0, turn=(.5, 0, 0)); tube("hull", [(0, .1), (.13, .12), (.14, .09)], (s * 1.25, 1.52, 2.72), kind="steel", n=14)
        box("hull", (.06, .34, 1.7), (s * 1.6, 1.72, -1.95), bevel=.02); box("hull", (.34, .2, .7), (s * 1.42, 1.66, .55), bevel=.04)
        for i in range(3): tube("hull", [(-.06, .1), (.06, .1)], (s * 1.2, 1.02, 1.3 - i * 1.3), "x", "steel", 12)
    # Shells lie in a rack at the back, with their ends showing
    box("hull", (2.3, .62, 1.0), (0, 1.84, -2.45), bevel=.03)
    for r in range(2):
        for i in range(8): x = -.98 + i * .28; tube("hull", [(0, .115), (-.05, .115), (-.07, .07)], (x, 1.7 + r * .28, -2.94), kind="steel", n=12)
    tube("turret", [(-.72, .62), (-.6, .6), (-.52, .42), (-.2, .34)], way="y", n=20) # the stand the gun turns on
    for s in (1, -1):
        side("turret", s * .3, s * .4, [(.75, -.32), (.6, .2), (-.5, .2), (-.7, -.32)], "steel", .02)
        # The shield: two plates that lean back, with a window for the gunner
        add("turret", [[(s * .34, -.5, 1.3), (s * 1.3, -.5, 1.02), (s * 1.42, .1, .92), (s * 1.15, .78, .72), (s * .34, .78, .92)], [(s * .34, -.5, 1.25), (s * 1.3, -.5, .97), (s * 1.42, .1, .87), (s * 1.15, .78, .67), (s * .34, .78, .87)]], "body", .012)
        box("turret", (.05, .06, 1.1), (s * 1.0, -.35, .4), "steel", .01, (.3, 0, 0))
        box("turret", (.42, .09, .42), (s * .85, -.18, -.55), "wood", .03); box("turret", (.42, .42, .08), (s * .85, .08, -.8), "wood", .03, (-.15, 0, 0)); tube("turret", [(-.62, .05), (-.2, .05)], (s * .85, 0, -.55), "y", "steel", 8) # seats
    box("turret", (.68, .2, .05), (0, .68, .9), bevel=.012); box("turret", (.3, .16, .06), (-.78, .32, .93), "glass", 0, (-.28, .28, 0)); tube("turret", [(0, .05), (.3, .05)], (-.5, .3, .1), kind="steel", n=8)
    tube("turret", [(-.04, .2), (.04, .2)], (-.62, .02, .05), "x", "steel", 16)
    box("gun", (.42, .42, .75), (0, 0, -.55), "steel", .04); box("gun", (.3, .3, .3), (0, 0, -1.0), "steel", .03); tube("gun", [(-.3, .2), (1.5, .19), (1.55, .15)], n=18) # back of the gun
    tube("gun", [(-.2, .09), (2.1, .09)], (0, .25, 0), n=12); tube("gun", [(-.2, .07), (1.9, .07)], (0, -.23, 0), kind="steel", n=10)
    barrel([(1.5, .135), (3.0, .12), (3.03, .165), (3.5, .165), (3.53, .11), (5.1, .1), (5.12, .13), (5.36, .13)], 5.4, .065)
    tube("gun", [(-.32, .1), (-.3, .13), (.3, .13), (.32, .1)], (0, 0, 5.24), "x", n=14) # the T at the end of the gun
    dress(K, 3.05, -3.1, turret=False, skirt=False, tools=.2, cable=(1.5, -1.0)); done(P, "tank-m56", dict(base="5a5c38", spots=(), seed=149))
def leopardc1():
    K = P, add, side, along, stack, tube, box, pair, barrel, hatch, smg, smoke, grille, wheel, modern = kit(); wheel(5); modern(3.5, -3.4, 1.55, 1.55, skirt=False)
    grille(-1.5, -2.1, 1.0, 1.51, 6); grille(-2.3, -3.15, 1.0, 1.51, 8)
    for s in (1, -1):
        for i in range(5): box("hull", (.04, .34, 1.13), (s * 1.87, 1.2, 2.3 - i * 1.16), bevel=.012) # thin rubber skirts, high up so the wheels show
        box("hull", (.06, .26, 1.15), (s * 1.8, 1.42, -2.55), "track", 0) # the exhaust slats on both sides of the engine
        for i in range(8): box("hull", (.1, .24, .05), (s * 1.8, 1.42, -2.04 - i * .146), "body", 0)
        box("hull", (.34, .17, .8), (s * 1.62, 1.58, .5), bevel=.03); box("hull", (.34, .17, .7), (s * 1.62, 1.58, -.6), bevel=.03)
        for i in range(4): tube("hull", [(-.06, .1), (.06, .1)], (s * 1.3, .98, 1.75 - i * 1.15), "x", "steel", 12) # small wheels that carry the track
    # The flat-sided turret, with a wedge around the gun and a long box at the back
    stack("turret", [(-.52, [(.45, 1.0), (1.05, .6), (1.22, .0), (1.2, -1.1), (.95, -1.6)]), (-.16, [(.5, 1.5), (1.22, .85), (1.42, .05), (1.4, -1.35), (1.12, -2.05)]), (.08, [(.5, 1.4), (1.17, .78), (1.36, .02), (1.34, -1.35), (1.08, -2.05)]), (.4, [(.42, .7), (.88, .42), (1.04, -.1), (1.04, -1.2), (.86, -1.85)])], bevel=.035)
    box("turret", (1.75, .36, .42), (0, -.06, -2.2), bevel=.05)
    for s in (1, -1): smoke("turret", s * 1.38, -.12, -.1, s, 4); box("turret", (.2, .3, .8), (s * 1.38, -.06, -.95), bevel=.03)
    hatch("turret", -.45, .4, -.75, .29); smg("turret", -.45, .47, -.5)
    tube("turret", [(.38, .36), (.5, .36), (.56, .29)], (.45, 0, -.55), "y", n=20)
    for i in range(8): a = i * math.pi / 4; box("turret", (.13, .08, .04), (.45 + math.sin(a) * .35, .47, -.55 + math.cos(a) * .35), "glass", 0, (0, a, 0))
    tube("turret", [(.38, .13), (.66, .13), (.7, .17), (.9, .17), (.94, .11)], (.45, 0, .02), "y"); box("turret", (.18, .12, .02), (.45, .79, .175), "glass", 0) # commander's sight
    box("turret", (.36, .18, .34), (-.5, .42, .15), bevel=.03); box("turret", (.25, .1, .02), (-.5, .44, .325), "glass", 0) # gunner's sight
    side("gun", -.5, .5, [(1.15, -.28), (1.15, .3), (1.5, .27), (2.0, .13), (2.0, -.13), (1.5, -.26)], bevel=.04) # the wedge
    box("gun", (.6, .44, .3), (0, .5, 1.3), bevel=.05); box("gun", (.48, .32, .02), (0, .5, 1.46), "glass", 0); box("gun", (.12, .2, .16), (0, .28, 1.3), "steel", 0) # searchlight
    barrel([(1.9, .125), (3.45, .115), (3.5, .175), (4.15, .175), (4.2, .11), (5.3, .1)], 5.5, .07); dress(K, 3.5, -3.4, skirt=False, cans=-1.15, tools=-1.0); done(P, "tank-leopardc1", dict(base="4f5a3a", spots=("262822", "5c4630"), seed=139))
def leopardc1b(): # the downloaded Leopard C1. leopardc1() is the one that was made for this game
    fresh(); bpy.ops.import_scene.gltf(filepath=HEAVY + "leopard_c1_low_poly.glb"); T = next(m.name for m in bpy.data.materials if "Tex_0102" in m.name); W = H = 1024; sheet = array("f", bytes(W * H * 16)); i = picture(T).copy(); i.scale(W, H); spots = {T: put_picture(sheet, W, i, (0, 0))}
    for k in range(len(sheet)): sheet[k] = 1 if k % 4 == 3 else min(1, sheet[k] * 1.5 + .03) # its picture is very dark
    keep_picture(sheet, W, H, "tank-leopardc1-low.jpg")
    def sort(name, mat, lo, hi):
        c = (lo + hi) / 2; d = hi - lo
        if mat != T or hi.y > 3.5: return None # the ground, its tracks, and the antenna
        if abs(c.x) > 1.2 and .7 < d.y < .8 and .7 < d.z < .8 and hi.y < 1.4: return ("wheel", "track") if c.x > 0 and abs(c.z + .34) < .1 else None
        return ("hull" if c.y < 2 else "gun" if c.z > 1.55 else "turret", "steel" if small(lo, hi, .35) else "body")
    p = sorted_parts(lambda x, y, z: (x - .556, z, -y), sort, spots, W, H); shape_tank(p, .965, .92, -.36, .84, 2.05, 2.18, -.3, 0, 5.6)
    rolls("leopardc1", [(z, .46, .38) for z in (2.09, 1.28, .47, -.34, -1.15, -1.965, -2.775)] + [(3.035, .975, .34), (-3.76, .94, .35)], .965, .92, -.36); save_parts(p, "tank-leopardc1-low")
def centurion(): # the Mk 5/2, with the 105 mm gun
    K = P, add, side, along, stack, tube, box, pair, barrel, hatch, smg, smoke, grille, wheel, modern = kit(); wheel(6); modern(3.45, -3.45, 1.55, 1.35)
    grille(-1.5, -2.2, .95, 1.51, 7); grille(-2.4, -3.2, .95, 1.51, 8)
    for s in (1, -1):
        for z, l in ((1.35, .95), (.3, .95), (-.75, .95)): box("hull", (.44, .26, l), (s * 1.6, 1.62, z), bevel=.035); box("hull", (.06, .05, .1), (s * 1.83, 1.66, z), "steel", 0) # long rows of tool boxes over the tracks
        tube("hull", [(-3.35, .11), (-3.3, .13), (-2.0, .13), (-1.95, .09)], (s * 1.7, 1.64, 0), kind="steel", n=14) # exhausts
    for i in range(5): box("hull", (.3, .07, .24), (-.72 + i * .36, 1.03, 3.42), "track", .015, (.6, 0, 0)) # spare track pieces on the nose
    box("hull", (.4, .14, .4), (-.6, 1.55, 1.72), bevel=.03); box("hull", (.28, .07, .02), (-.6, 1.57, 1.93), "glass", 0) # driver's window
    # A tall, rounded steel turret with a wide, flat front, and boxes hung on its sides
    add("turret", [egg(*q) for q in ((-.52, 1.12, 1.05, 1.35), (-.36, 1.28, 1.28, 1.6), (-.05, 1.3, 1.32, 1.66), (.25, 1.2, 1.18, 1.56), (.42, 1.05, .98, 1.4), (.5, .85, .75, 1.15), (.52, .6, .5, .85))])
    for s in (1, -1):
        side("turret", s * 1.12, s * 1.52, [(.42, -.28), (.42, .24), (.36, .3), (-.52, .3), (-.52, -.28)], bevel=.035); side("turret", s * 1.05, s * 1.5, [(-.56, -.28), (-.56, .3), (-1.4, .3), (-1.4, -.28)], bevel=.035) # boxes
        for z in (.0, -.95): box("turret", (.03, .08, .1), (s * 1.53, .16, z), "steel", 0)
        smoke("turret", s * 1.18, -.06, .72, -s, 6)
    box("turret", (1.6, .44, .5), (0, .02, -1.78), bevel=.06)
    tube("turret", [(.46, .42), (.64, .41), (.76, .34), (.8, .25)], (-.42, 0, -.4), "y", n=22); smg("turret", -.42, .78, -.2) # commander's cupola
    for i in range(7): a = -1.35 + i * .45; box("turret", (.14, .09, .04), (-.42 + math.sin(a) * .4, .64, -.4 + math.cos(a) * .4), "glass", 0, (0, a, 0))
    hatch("turret", .45, .5, -.5, .3); box("turret", (.24, .16, .24), (.45, .52, .25), bevel=.03); box("turret", (.16, .08, .02), (.45, .54, .38), "glass", 0)
    box("gun", (1.3, .74, .36), (0, 0, 1.3), bevel=.09); box("gun", (1.1, .6, .12), (0, 0, 1.52), "wood", .04) # the canvas cover over the front of the turret
    tube("gun", [(1.5, .27), (1.8, .22), (1.95, .15)], n=20); tube("gun", [(1.5, .05), (1.8, .04)], (.42, .08, 0), kind="steel", n=8)
    barrel([(1.9, .14), (3.5, .125), (3.55, .185), (4.15, .185), (4.2, .115), (5.25, .105)], 5.5, .07); dress(K, 3.45, -3.45, cans=-9, tools=-2.6); done(P, "tank-centurion", dict(base="4d5634", spots=("414a2d",), seed=151))
def centurion2(): # the downloaded Olifant, South Africa's Centurion, which came without a picture. centurion() is the one that was made for this game
    fresh(); bpy.ops.import_scene.gltf(filepath=HEAVY + "olifant_main_battle_tank.glb")
    def sort(name, mat, lo, hi):
        c = (lo + hi) / 2; d = hi - lo
        if name.startswith("Box"): # tracks and wheels. One big wheel turns, and the small ones that carry the track stay still
            if name.startswith("Box01") and abs(c.z + .135) < .05 and c.y < .6 and d.y > .6: return ("wheel", "body")
            return ("hull", "steel") if .25 < d.y < .4 and .25 < d.z < .4 and abs(c.x) > 1.6 else None
        if small(lo, hi, .06): return None
        if "cannon" in name: return ("gun", "body")
        if "tow" in name: return ("turret", "body")
        return ("hull", "steel" if d.z > .9 and .28 < d.y < .32 and 1.1 < abs(c.x) < 1.4 and c.z < -3 else "body") # exhausts
    p = sorted_parts(lambda x, y, z: (-x * 4.2, z * 4.2 + .73, y * 4.2), sort); thin(p["wheel"], 100)
    shape_tank(p, 1.02, .9, -.15, .9, 2.08, 2.19, -.15, 0, 5.5) # its turret is far forward, so the hull is moved back to put the turret in the middle
    rolls("centurion", [(z, .445, .385) for z in (1.705, .785, -.135, -1.055, -1.975, -2.895)] + [(2.575, .87, .3), (-3.805, .815, .36)], 1.02, .9, -.15); save_parts(p, "tank-centurion-olifant", 35, dict(base="4d5634", spots=("414a2d",), seed=151))
def kf21():
    b, hull, wing = drawing()
    hull([(5.75, .02, -.06, -.02, 2), (5.4, .13, -.2, .08, 2.1), (4.7, .29, -.33, .24, 2.2), (3.8, .43, -.42, .38, 2.2), (2.7, .56, -.46, .48, 2.3), (1.4, .78, -.5, .54, 2.6), (0, 1.02, -.5, .56, 3), (-1.6, 1.12, -.46, .52, 3.2), (-3.2, 1.06, -.42, .46, 3), (-4.4, .92, -.34, .38, 2.6)])
    hull([(3.75, .05, .32, .38, 2), (3.45, .24, .24, .64, 2), (2.9, .37, .24, .94, 2), (2.3, .41, .24, 1.05, 2), (1.6, .37, .24, 1.0, 2), (1.1, .3, .24, .88, 2)], kind="glass")
    hull([(1.35, .31, .24, .93, 2), (.7, .36, .24, .86, 2), (-.8, .4, .2, .72, 2), (-2.6, .3, .2, .58, 2), (-4.0, .12, .2, .42, 2)])
    for s in (1, -1):
        hull([(2.1, .24, -.44, .2, 5), (1.7, .28, -.52, .24, 4.6), (.6, .36, -.54, .3, 4), (-1.2, .3, -.44, .3, 3)], x=s * .82); hull([(2.115, .19, -.39, .15, 5), (2.11, .19, -.39, .15, 5)], x=s * .82, kind="track", steps=1) # intakes
        wing((.35, 3.1, .6), (1.15, 1.45, .4), (.1, .07), lambda o, h, z: (s * o, .25 + h, z), spans=2)
        wing((.95, 1.45, -2.95), (4.75, -1.55, -2.5), (.3, .08), lambda o, h, z: (s * o, .16 + h - (o - .95) * .03, z))
        hull([(-2.4, .06, -.06, .2, 2.4), (-3.2, .16, -.12, .28, 2.6), (-4.6, .15, -.1, .26, 2.6), (-5.3, .08, 0, .18, 2.4)], n=16, x=s * 1.12)
        wing((1.1, -3.3, -5.25), (3.05, -4.85, -5.7), (.15, .06), lambda o, h, z: (s * o, .08 + h, z))
        wing((.2, -2.0, -4.5), (2.15, -3.95, -4.9), (.16, .06), lambda o, h, z: (s * (1.0 + (o - .2) * .5 + h), o, z)) # leaning tail fins
        nozzle(hull, s * .47, .0, .43)
    marks(b, (3.35, 4.1), (1.3, 1.8)); save(b, "jet-kf21", look=dict(base="878f95", spots=("6d757c",), seed=5))
def cf188(): # the Canadian Hornet: long wing roots, two leaning fins far forward, and a fake cockpit painted on its belly
    b, hull, wing = drawing()
    hull([(5.8, .02, -.1, -.05, 2), (5.4, .15, -.23, .06, 2), (4.7, .3, -.35, .21, 2), (3.8, .43, -.45, .35, 2.1), (2.7, .51, -.48, .46, 2.2), (1.4, .56, -.48, .5, 2.4), (0, .72, -.48, .5, 2.7), (-1.6, .92, -.45, .46, 3), (-3.2, .92, -.4, .41, 3), (-4.3, .84, -.35, .35, 2.7)])
    hull([(4.0, .05, .28, .35, 2), (3.7, .23, .2, .62, 2), (3.1, .35, .2, .92, 2), (2.4, .37, .2, 1.03, 2), (1.7, .33, .2, .97, 2), (1.1, .25, .2, .82, 2)], kind="glass")
    hull([(1.4, .27, .2, .88, 2), (.6, .34, .2, .82, 2), (-.9, .36, .2, .68, 2), (-2.6, .28, .2, .54, 2), (-4.0, .12, .2, .4, 2)])
    for s in (1, -1):
        flat = lambda y, drop=0: lambda o, h, z: (s * o, y + h - (o - .9) * drop, z)
        hull([(1.15, .22, -.42, .1, 3.4), (.8, .27, -.47, .14, 3.4), (-.4, .32, -.48, .2, 3.4), (-2.2, .24, -.4, .22, 3)], x=s * .84); hull([(1.165, .175, -.37, .06, 3.4), (1.16, .175, -.37, .06, 3.4)], x=s * .84, kind="track", steps=1) # round intakes under the wing roots
        wing((.35, 3.75, -.4), (.8, 3.0, -.4), (.12, .1), flat(.2), spans=1); wing((.8, 3.0, -.4), (1.12, 1.75, -.4), (.1, .1), flat(.2), spans=2); wing((1.12, 1.75, -.4), (1.4, .72, -.4), (.1, .12), flat(.2), spans=1) # long wing roots
        wing((.85, .95, -2.3), (4.6, -.62, -1.95), (.27, .09), flat(.19, .03))
        hull([(.35, .02, .04, .08, 2), (.1, .07, -.01, .13, 2), (-2.0, .07, -.01, .13, 2), (-2.35, .03, .03, .09, 2)], n=10, steps=1, x=s * 4.65) # rails on the wing tips
        hull([(-2.0, .06, -.1, .16, 2.4), (-2.8, .16, -.16, .22, 2.6), (-4.4, .15, -.14, .18, 2.6), (-5.0, .07, -.06, .1, 2.4)], n=16, x=s * .98)
        wing((1.0, -3.35, -4.75), (2.85, -4.55, -5.4), (.14, .05), lambda o, h, z: (s * o, -.02 + h - (o - 1) * .04, z))
        wing((.2, -1.25, -3.35), (2.05, -2.75, -3.75), (.17, .06), lambda o, h, z: (s * (.72 + (o - .2) * .36 + h), o, z)) # leaning fins
        nozzle(hull, s * .43, .0, .41)
    slice_(b, (0, -.3, 0), (0, 1, 0), lambda c: 1.6 < c.z < 4 and abs(c.x) < .6)
    for z in (3.55, 1.95): slice_(b, (0, 0, z), (0, 0, 1), lambda c: c.y < -.2)
    for x in (.27, -.27): slice_(b, (x, 0, 0), (1, 0, 0), lambda c: 1.9 < c.z < 3.6 and c.y < -.2)
    paint(b, "glass", lambda c: 1.95 < c.z < 3.55 and c.y < -.3 and abs(c.x) < .27 * math.sqrt(max(0, 1 - ((c.z - 2.75) / .85) ** 2)) + .02) # the fake cockpit
    marks(b, (3.3, 4.0), (1.25, 1.7)); save(b, "jet-cf188", look=dict(base="7f898f", spots=("6a747b",), seed=21))

def p51(): # the Mustang: a long nose, square wings, a round clear canopy, and a big air scoop underneath
    b, hull, wing = drawing()
    hull([(4.5, .015, -.015, .015, 2), (4.4, .1, -.1, .1, 2), (4.15, .21, -.21, .21, 2), (3.85, .29, -.29, .29, 2)], n=24, kind="mark") # the pointed cap in front of the propeller
    hull([(3.83, .3, -.32, .3, 2), (3.3, .36, -.45, .37, 2.3), (2.4, .41, -.55, .42, 2.6), (1.5, .44, -.6, .45, 2.6), (.6, .46, -.62, .46, 2.4), (-.6, .44, -.6, .46, 2.2), (-1.8, .36, -.5, .41, 2.1), (-3.0, .23, -.26, .35, 2), (-4.2, .11, -.02, .28, 2), (-4.75, .03, .1, .2, 2)])
    hull([(1.45, .04, .36, .43, 2), (1.2, .21, .3, .64, 2), (.7, .3, .3, .88, 2), (.1, .32, .3, .95, 2), (-.6, .28, .3, .84, 2), (-1.2, .18, .3, .63, 2), (-1.7, .05, .3, .44, 2)], n=32, kind="glass")
    hull([(.25, .2, -.88, -.55, 3), (-.2, .26, -.99, -.5, 2.8), (-1.2, .27, -.98, -.42, 2.6), (-2.1, .2, -.74, -.34, 2.4), (-2.7, .09, -.5, -.28, 2)]); hull([(.265, .16, -.84, -.6, 3), (.26, .16, -.84, -.6, 3)], kind="track", steps=1) # air scoop
    for s in (1, -1):
        low = lambda o, h, z: (s * o, -.42 + h + (o - .3) * .085, z)
        wing((.3, 1.45, -1.25), (4.85, .62, -.58), (.36, .12), low, n=10, spans=6); wing((4.85, .62, -.58), (5.05, .45, -.48), (.12, .05), low, n=10, spans=1)
        wing((.3, 2.0, .2), (1.05, 1.28, .2), (.2, .2), low, spans=1) # the corner where the wing meets the body
        wing((.05, -3.35, -4.45), (1.95, -3.72, -4.42), (.15, .06), lambda o, h, z: (s * o, .24 + h, z))
        for i in range(6): hull([(3.12 - i * .2, .035, .1, .19, 3), (2.98 - i * .2, .05, .09, .2, 3)], n=8, steps=1, x=s * (.375 + .011 * i), kind="steel") # exhaust pipes
        for i in range(3): hull([(1.36 - i * .04, .028, -.325 + .017 * i, -.27 + .017 * i, 2), (.95, .028, -.325 + .017 * i, -.27 + .017 * i, 2)], n=8, steps=1, x=s * (1.75 + .2 * i), kind="steel") # six machine guns
    fin = lambda o, h, z: (h, o, z)
    wing((.2, -3.2, -4.75), (1.5, -3.98, -4.82), (.15, .07), fin, spans=5); wing((1.5, -3.98, -4.82), (1.62, -4.15, -4.75), (.07, .04), fin, spans=1); wing((.25, -1.9, -3.7), (.72, -3.5, -3.8), (.08, .07), fin, spans=2)
    marks(b, (3.1, 3.8), (.95, 1.3)); save(b, "jet-p51", look=dict(base="9aa1a5", spots=(), seed=23))

def j10():
    bring("chengdu_j10_vigorous_dragon"); k = .805; kinds = {19: "glass", 20: "body", 22: "body", 24: "body", 25: "decal", 31: "body", 33: "body", 34: "body", 35: "steel", 36: "steel", 37: "steel", 38: "decal", 40: "decal"}
    air("jet-j10", lambda x, y, z: Vector(((y - .7065) * k, (z - .2) * k, (x + 1.1) * k)), numbered(kinds), (2.3, 2.8), (1.5, 1.95), drop=lambda n, lo, hi: size_of(lo, hi) < .4 or hung(lo, hi) or (hi.y < -.45 and hi.y - lo.y > .3), simple=2600, most=508, ext="png")

def leo451():
    bring("liore_et_olivier_leo_451"); k = .0132; kinds = {"Texture_Lior": "body", "Verre_translucide": "glass", "Noir_mat": "steel", "Gris_Fonc": "steel"} # left out: its inside, wheels, and propellers
    air("bomber-leo451", lambda x, y, z: Vector(((x - 26.1) * k, (z - 102) * k, (140 - y) * k)), lambda n, m: next((v for a, v in kinds.items() if m.startswith(a)), None), (4.3, 5.0), (.6, .95), drop=lambda n, lo, hi: size_of(lo, hi) < .3 or hi.y < -.75 or (hi.y < -.3 and min(abs(lo.x), abs(hi.x)) > .9), simple=1500, most=1024)

def haneul():
    b, hull, wing = drawing()
    hull([(5.0, .03, -.08, -.03, 2), (4.7, .3, -.2, .08, 2), (4.1, .62, -.32, .28, 2), (3.2, .92, -.42, .56, 2), (2.2, 1.14, -.48, .74, 2), (.6, 1.3, -.5, .72, 2.1), (-1.4, 1.24, -.42, .58, 2.2), (-3.2, .9, -.22, .36, 2.3), (-4.6, .45, -.02, .16, 2.2), (-5.2, .08, .05, .09, 2)], n=36)
    front = lambda c: 2.5 < c.z < 3.65 and c.y > .1
    for z in (3.5, 2.75): slice_(b, (0, 0, z), (0, 0, 1), lambda c: c.y > .1)
    slice_(b, (0, .38, 0), (0, 1, 0), front); [slice_(b, (x, 0, 0), (1, 0, 0), front) for x in (-.045, .045)]
    paint(b, "glass", lambda c: 2.75 < c.z < 3.5 and c.y > .38 and abs(c.x) > .045) # wide windows
    for s in (1, -1):
        wing((.55, 3.55, -2.6), (5.85, -2.35, -3.15), (.62, .07), lambda o, h, z: (s * o, .06 + h * (1 if h > 0 else .7), z), spans=8, n=10)
        wing((.2, -1.6, -5.0), (2.9, -2.45, -3.35), (.24, .06), lambda o, h, z: (s * o, .07 + h, z), spans=4) # its jagged back edge
        hull([(1.7, .32, .42, .66, 3), (1.4, .38, .4, .78, 3), (.2, .4, .34, .82, 2.8), (-1.4, .36, .24, .68, 2.8), (-2.7, .3, .18, .42, 3)], x=s * .82, n=20); hull([(1.715, .27, .47, .63, 3), (1.71, .27, .47, .63, 3)], n=20, x=s * .82, kind="track", steps=1); hull([(-2.71, .27, .21, .38, 3), (-2.72, .27, .21, .38, 3)], n=20, x=s * .82, kind="track", steps=1) # engines on top, hidden from below
        wing((.15, -3.1, -4.75), (1.5, -4.4, -5.15), (.13, .05), lambda o, h, z: (s * (.62 + (o - .15) * .75 + h), o, z)) # leaning tail
    marks(b, (4.2, 5.0), (.85, 1.2)); save(b, "bomber-haneul", look=dict(base="4a5057", spots=("3b4046",), seed=9))

def f22own(): # built from scratch with the real plane's proportions: flat, slanted sides that meet in a sharp edge
    b, hull, wing = drawing()
    def shell(rings, kind="body", caps=(True, True)): # joins rings of points, all with the same number of points
        k = KINDS.index(kind); R = [[b.verts.new(p) for p in r] for r in rings]; n = len(R[0])
        for r, q in zip(R, R[1:]):
            for i in range(n): b.faces.new((r[i], r[(i + 1) % n], q[(i + 1) % n], q[i])).material_index = k
        for r, on in ((R[0], caps[0]), (R[-1], caps[1])):
            if on: b.faces.new(r).material_index = k
    def ring(z, flat, w, lo, mid, hi, n=14): # a flat bottom, slanted sides, a sharp edge, and a round top
        return [(w * math.copysign(abs(math.cos(math.pi * i / n)) ** 1.12, math.cos(math.pi * i / n)), mid + (hi - mid) * math.sin(math.pi * i / n), z) for i in range(n + 1)] + [(-flat, lo, z), (0, lo, z), (flat, lo, z)]
    rows = [(5.75, .008, .015, -.13, -.115, -.1), (5.5, .05, .11, -.2, -.11, -.01), (5.0, .13, .25, -.31, -.09, .13), (4.3, .22, .41, -.41, -.05, .27), (3.4, .3, .56, -.48, .01, .36), (2.5, .36, .68, -.5, .07, .42), (1.7, .4, .74, -.5, .11, .46), (1.3, .46, .82, -.5, .12, .475), (.7, .7, 1.1, -.5, .14, .49), (-.6, .84, 1.2, -.5, .14, .48), (-2.2, .84, 1.2, -.47, .12, .41), (-3.5, .8, 1.12, -.38, .07, .33), (-4.35, .76, 1.0, -.3, .03, .27)]
    shell([ring(*[p + (q - p) * t / 2 for p, q in zip(r, s)]) for r, s in zip(rows, rows[1:]) for t in range(2)] + [ring(*rows[-1])])
    hull([(4.2, .03, .2, .29, 2), (3.95, .17, .15, .5, 2), (3.45, .3, .15, .77, 2), (2.85, .36, .15, .9, 2), (2.25, .35, .15, .88, 2), (1.75, .29, .15, .77, 2), (1.35, .2, .15, .62, 2)], n=32, kind="glass") # canopy: one piece of glass
    hull([(1.95, .27, .1, .76, 2), (1.3, .37, .1, .71, 2.1), (.2, .45, .1, .63, 2.2), (-1.6, .42, .1, .52, 2.2), (-3.4, .2, .1, .36, 2.2)], n=24) # behind the canopy
    for s in (1, -1):
        # Slanted intakes, held a little away from the nose, with a deep dark opening. Corners: top outside, top inside, bottom inside, bottom outside
        def box(zs, points, shrink=0):
            cx, cy = [sum(p[i] for p in points) / 4 for i in (0, 1)]; return [(s * (x + (cx - x) * shrink), y + (cy - y) * shrink, z) for (x, y), z in zip(points, zs)]
        lip = ((1.2, .17), (.78, .17), (.64, -.45), (.95, -.5)); mouth = (1.95, 2.45, 2.2, 1.75); deep = [z - .5 for z in mouth]
        shell([box(deep, lip, .3), box(mouth, lip, .12)], "track", (True, False)); shell([box(mouth, lip, .12), box(mouth, lip), box((.7,) * 4, ((1.3, .17), (.66, .2), (.55, -.5), (.98, -.515))), box((-.8,) * 4, ((1.32, .15), (.6, .2), (.5, -.5), (.98, -.505))), box((-2.9,) * 4, ((1.15, .09), (.6, .15), (.5, -.35), (.9, -.38)))], caps=(False, True))
        side = lambda y: lambda o, h, z: (s * o, y + h, z)
        wing((.95, 1.62, -3.28), (3.82, -1.17, -2.42), (.27, .08), side(.13), n=10, spans=6); wing((3.82, -1.17, -2.42), (4.14, -1.72, -2.33), (.08, .04), side(.13), n=10, spans=1) # the clipped tip
        hull([(-2.3, .05, -.04, .1, 2.6), (-3.0, .17, -.12, .2, 3), (-4.4, .17, -.1, .17, 3), (-5.05, .1, -.03, .1, 2.6)], n=16, x=s * 1.05) # holds the tail
        wing((1.0, -3.0, -4.95), (1.95, -3.92, -5.62), (.15, .1), side(.04), spans=2); wing((1.95, -3.92, -5.62), (2.78, -4.72, -5.2), (.1, .05), side(.04), spans=2)
        lean = lambda o, h, z: (s * (.93 + (o - .15) * .53 + h), o, z)
        wing((.15, -1.7, -4.2), (1.72, -3.12, -4.38), (.2, .08), lean, spans=4); wing((1.72, -3.12, -4.38), (1.86, -3.42, -4.36), (.08, .04), lean, spans=1)
        def flat(z, w, h, point=0): return [(s * (.42 + x * w), y * h, z - (point if x == 0 else 0)) for x, y in ((-1, 1), (0, 1), (1, 1), (1, -1), (0, -1), (-1, -1))] # flat engine ends, with pointed flaps
        shell([flat(-4.1, .36, .25), flat(-4.55, .36, .245), flat(-5.0, .34, .19, .22)], "steel", (True, False)); shell([flat(-5.0, .34, .19, .22), flat(-5.0, .3, .155, .2), flat(-4.5, .3, .18)], "track", (False, True))
    def seam(points, y, wide=.011): # a thin dark line on the flat belly
        for (x, z), (u, w) in zip(points, points[1:]):
            d = Vector((u - x, w - z)).normalized() * wide; f = b.faces.new([b.verts.new((a, y, c)) for a, c in ((x - d.y, z + d.x), (u - d.y, w + d.x), (u + d.y, w - d.x), (x + d.y, z - d.x))]); f.material_index = KINDS.index("track")
    for s in (1, -1): # the doors where it hides its missiles, with zigzag ends
        seam([(0, 1.5), (s * .1, 1.32), (s * .2, 1.5), (s * .3, 1.32), (s * .38, 1.42), (s * .38, -.55), (s * .28, -.4), (s * .19, -.58), (s * .1, -.4), (0, -.58)], -.506)
    seam([(0, 1.5), (0, -.58)], -.506)
    marks(b, (3.05, 3.65), (1.1, 1.45)); save(b, "jet-f22-own", sharp=32, look=dict(base="7d858b", spots=("636b72",), seed=11))

# ---------------- More downloaded planes, and the destroyer ----------------
def faces(way, up, size, mid): # for models that were saved at an angle. way: where the nose points. mid: what ends up in the middle (side, up, forward)
    f, u = Vector(way).normalized(), Vector(up).normalized(); s = u.cross(f)
    return lambda *v: Vector(((Vector(v).dot(s) - mid[0]) * size, (Vector(v).dot(u) - mid[1]) * size, (Vector(v).dot(f) - mid[2]) * size))
def bring(file, one=False, frame=0): # one: joins everything with the same paint first
    fresh(); bpy.ops.import_scene.gltf(filepath=HEAVY + file + ".glb"); bpy.context.scene.frame_set(frame)
    if one:
        by = {}
        for o in bpy.context.scene.objects:
            if o.type == "MESH" and o.data.polygons: by.setdefault(o.data.materials[0].name, []).append(o)
        for same in by.values():
            with bpy.context.temp_override(active_object=same[0], object=same[0], selected_objects=same, selected_editable_objects=same): bpy.ops.object.join()
def no_symbols(image, spots, r): # paints over the symbols in a picture with the colors around them. spots: where, from the top left, 0 to 1
    import numpy as np
    i = next(i for i in bpy.data.images if i.name.startswith(image)); w, h = i.size; p = np.array(i.pixels[:], dtype=np.float32).reshape(h, w, 4)
    for x, y in spots:
        x0, x1, y0, y1 = [int(q) for q in ((x - r) * w, (x + r) * w, (1 - y - r) * h, (1 - y + r) * h)]; a = p[y0:y1, x0:x1, :3]; bad = a.max(2) < .2
        for _ in range(max(3, w // 110)): bad |= np.roll(bad, 1, 0) | np.roll(bad, -1, 0) | np.roll(bad, 1, 1) | np.roll(bad, -1, 1)
        a[bad] = a[~bad].mean(0)
        for _ in range(600): a[bad] = ((np.roll(a, 1, 0) + np.roll(a, -1, 0) + np.roll(a, 1, 1) + np.roll(a, -1, 1)) / 4)[bad]
        p[y0:y1, x0:x1, :3] = a
    i.pixels.foreach_set(p.ravel()); i.update(); i.pack()
def air(name, turn, kind, wing, fin, drop=lambda n, lo, hi: False, most=512, ext="jpg", simple=9999, sharp=40, tint=None, after=None):
    # kind(object name, paint): what each part is, or None to leave it out. simple: the most triangles for one piece. tint: (color test, kind) for parts told apart by the color in the picture
    use = [o for o in bpy.context.scene.objects if o.type == "MESH" and o.data.polygons and kind(o.name, o.data.materials[0].name)]; spots, W, H = together(sorted({o.data.materials[0].name for o in use}), name + "." + ext, most)
    def sort(n, m, lo, hi): k = kind(n, m); return None if not k or drop(n, lo, hi) else ("hull", k)
    b = sorted_parts(turn, sort, spots, W, H)["hull"]; thin(b, simple); uv = b.loops.layers.uv.active
    if after: after(b, uv, spots, W, H)
    if tint:
        i = bpy.data.images.load(LIGHT + name + "." + ext); px = i.pixels[:]
        for f in b.faces:
            u = [sum(l[uv].uv[a] for l in f.loops) / len(f.loops) for a in (0, 1)]; q = (int(u[1] * (H - 1)) * W + int(u[0] * (W - 1))) * 4
            if f.material_index == 0 and tint[0](*px[q:q + 3], f.calc_center_median()): f.material_index = KINDS.index(tint[1])
    bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-3); b.normal_update(); tree = BVHTree.FromBMesh(b)
    def blocked(f, way): return tree.ray_cast(f.calc_center_median() + f.normal * way * 2e-3, f.normal * way)[0] is not None
    bmesh.ops.reverse_faces(b, faces=[f for f in b.faces if blocked(f, 1) and not blocked(f, -1)]); marks(b, wing, fin); save(b, name, sharp=sharp, outward=False)
def begins(table): return lambda n, m: next((k for a, k in table.items() if n.startswith(a)), None)
size_of = lambda lo, hi: max(hi - lo)

def numbered(kinds): return lambda n, m: kinds.get(int(re.search(r"Object_(\d+)", n).group(1))) # tells what each part is by its number
def hung(lo, hi): return min(abs(lo.x), abs(hi.x)) > 1 and lo.x * hi.x > 0 and hi.x - lo.x < .6 # missiles and tanks under the wings, because the game adds its own

def me262():
    bring("me262"); no_symbols("Image_2", ((.365, .2), (.365, .775)), .115); part = begins({"Line___07": "body", "Line30": "body", "Line10": "body", "Line29": "body", "Line16": "body", "Line23": "body", "Cylinder22": "body", "Cylinder03": "body", "kabina": "glass", "Tube0": "steel", "Line31": "body", "Line04": "body"})
    air("jet-me262", faces((-.7525, -.6586, 0), (0, 0, 1), .966, (.615, 1.995, .489)), lambda n, m: None if ".003" in n and "kabina" not in n else part(n, m), (4.4, 5.1), (1.05, 1.4), simple=2400, most=508)
def tornado():
    bring("tornado"); part = begins({"Line06": "body", "FUZEL": "body", "NGon01": "steel", "KRILO": "body", "GOR": "body", "Box06": "body", "Box02": "body", "KABIN": "glass"})
    air("jet-tornado", faces((-.7341, -.679, 0), (0, 0, 1), .691, (-4.105, 1.79, -3.702)), part, (3.6, 4.2), (1.7, 2.15), simple=2200, most=508)
def mirage2000():
    bring("mirage2000"); part = begins({"Line63-FACES.001": "body", "Line63-FACES.003": "steel", "krilo": "body", "eleron": "body", "Line34-FACES.001": "body", "Cylinder01": "body", "Line67": "body", "Object02": "body", "Line31-FACES.001": "glass", "Line31-FACES.003": "glass", "Cone0": "body", "ChamferBox02": "body", "Tube0": "steel"})
    air("jet-mirage2000", faces((-.7762, -.6305, 0), (0, 0, 1), .7918, (.089, .097, .073)), part, (2.6, 3.1), (1.75, 2.2), simple=1900, after=lambda b, *_: [setattr(f, "material_index", 0) for f in b.faces if f.material_index == 1 and f.calc_center_median().z < 1.55]) # the glass part goes on along its back
def j20():
    bring("j-20_stealth_fighter_aircraft"); part = begins({"Object_49": "glass", "Object_21": None, "Object_25": None, "Object_53": None, "Object_": "body"})
    air("jet-j20", faces((-.863, -.445, -.239), (0, -.4733, .8809), .1104, (-92.29, -56.24, -53.36)), part, (2.75, 3.3), (.85, 1.15), most=1024)
def harrier():
    bring("low_poly_av-8b_harrier_ii"); own = ("Object_29", "Object_40", "Object_35", "Object_37") # its nozzles: the game adds ones that turn
    air("jet-harrier", lambda x, y, z: Vector((-x * 2, (z - .873) * 2, (y + 1.947) * 2)), lambda n, m: None if n in own else {"material_0": "body", "material_1": "glass", "material_2": "steel"}.get(m), (2.6, 3.15), (1.05, 1.45), ext="png")
def g4m():
    bring("mitsubishi_g4m")
    air("bomber-g4m", lambda x, y, z: Vector((x * 251, (z - .0065) * 251 + .0, -(y + .00006) * 251)), lambda n, m: {"Base": "body", "material_2": "body"}.get(m), (4.7, 5.5), (.95, 1.35), ext="png", tint=(lambda r, g, c, at: c > g * 1.04 and c > r * 1.15, "glass"))
def lancaster():
    bring("avro_lancaster_12", True); k = .01337 * .85; i = picture("Stone_Sandstone_Natural"); px = array("f", i.pixels[:])
    for q in range(len(px)): px[q] = 1 if q % 4 == 3 else px[q] * .5 + .02 # darker, like the real one
    i.pixels.foreach_set(px); i.update(); i.pack()
    def camo(b, uv, spots, W, H): # one big camouflage picture over the whole plane, instead of many small ones
        X, Y, w, h = spots["Stone_Sandstone_Natural"]
        for f in b.faces:
            u = [sum(l[uv].uv[a] for l in f.loops) / len(f.loops) * s for a, s in ((0, W), (1, H))]
            if not (X <= u[0] <= X + w and Y <= u[1] <= Y + h): continue
            side = abs(f.normal.x) > .75
            for l in f.loops: p = l.vert.co; l[uv].uv = ((X + (p.z / 14.4 + .5) * w) / W, (Y + ((p.y if side else p.x) / 14.4 + .5) * h) / H)
    kinds = {"0059_DarkOliveGreen": "body", "Metal_Aluminum_Anodized": "body", "Stone_Sandstone_Natural": "body", "0136_Charcoal": "steel", "Translucent_Glass_Gray": "glass"}
    air("bomber-lancaster", lambda x, y, z: Vector(((x - 292.96) * k, (z - 30.57) * k + .3, (-y + 239.84) * k)), lambda n, m: kinds.get(m), (4.8, 5.7), (.75, 1.1), simple=700, after=camo, tint=(lambda r, g, c, at: False, "body"))
def he111():
    bring("heinkel-he-111", True); k = .64878 * .9
    out = lambda n, lo, hi: (hi.y < -.8 and lo.y < -.95) or size_of(lo, hi) < .3 or (lo.z > 4.2 and abs(lo.x) > .9 and size_of(lo, hi) < 1.1 and hi.z - lo.z < .12) or (abs((lo.x + hi.x) / 2) > 1 and size_of(lo, hi) < .95 and hi.y - lo.y < .3 and lo.z > 3.2) or (abs((lo.x + hi.x) / 2) > 1 and hi.y - lo.y > .7 * (hi.z - lo.z) and hi.y < -.35 and size_of(lo, hi) < 1.1)
    air("bomber-he111", lambda x, y, z: Vector((y * k, z * k, -(x + .277) * k)), lambda n, m: {"DefaultWhite": "body", "transparentExt": "glass"}.get(m), (4.7, 5.5), (.95, 1.3), drop=lambda n, lo, hi: out(n, lo, hi) and not (abs(lo.x) < .6 and hi.z > 0 and hi.y > -.35), most=1024, simple=3000)
def tu95():
    bring("tupolev_tu-95_bear", True); k = .23814
    air("bomber-tu95", lambda x, y, z: Vector((y * k, z * k + .553, -x * k)), lambda n, m: {"DefaultWhite": "body", "transparentExt": "glass"}.get(m), (4.4, 5.2), (1.35, 1.8), drop=lambda n, lo, hi: abs(lo.x) > .45 and size_of(lo, hi) < .75 or (hi.y < -.2 and size_of(lo, hi) < 1.1), most=1024, simple=1200)
def destroyer():
    bring("../naval/fletcher" if os.path.exists(HEAVY + "../naval/fletcher.glb") else "fletcher")
    kinds = dict(hullgrey="body", hullred="track", hulldark="track", deck="wood", gunbody1="body", gunbody2="body", gunbase="body", gunbarrel="steel", littlegun="steel", engine="steel", rowboat="body", rowboat2="wood", decor1="body", decor2="body", decor_3="body", door="body", window="glass", vent="steel", lamp="glass", depthcharge="steel")
    moving = {"Plane.015": "turret", "Plane.017": "turret", "Cylinder.016": "gun", "Cylinder.017": "gun"}; gone = ("Plane.027", "Plane.029", "Cylinder.029", "Cylinder.030", "Plane.006", "Cylinder.001", "Cylinder.003") # the back turret that turns is a copy of the front one
    spots, W, H = together(sorted({o.data.materials[0].name for o in bpy.context.scene.objects if o.type == "MESH" and o.data.materials[0].name in kinds}), "ship-fletcher.png", 256)
    p = sorted_parts(lambda x, y, z: (y * 10, z * 10, x * 10), lambda n, m, lo, hi: None if m not in kinds or n in gone or size_of(lo, hi) < .45 else (moving.get(n, "hull"), kinds[m]), spots, W, H)
    thin(p["hull"], 44); at, up = 25.76, 8.455
    for part, b in p.items():
        for v in b.verts:
            x, y, z = v.co; v.co = (x * .733, y * .73, z * .597) if part == "hull" else (x, (y - up) * .85, (z - at) * .95) if part == "turret" else (x + .05, y - up, (z - at) * .95 - 1.4)
    end = max(v.co.z for v in p["gun"].verts)
    for v in p["gun"].verts:
        if v.co.z > .6: v.co.z = .6 + (v.co.z - .6) * 5 / (end - .6)
    save_parts(p, "ship-fletcher")

def leopard2():
    fresh()
    bpy.ops.import_scene.gltf(filepath=HEAVY + "leopard_2a4.glb")
    sheet = array("f", bytes(2048 * 1536 * 16))
    spots = {}
    for m in bpy.data.materials:
        if "interior" in m.name: continue
        i = picture(m.name).copy()
        i.scale(512, 512)
        n = len(spots)
        spots[m.name] = put_picture(sheet, 2048, i, (512 * (n % 4), 512 * (n // 4)))
    keep_picture(sheet, 2048, 1536, "tank-leopard2a4.jpg")
    def sort(name, mat, lo, hi):
        key = name.split("_")[0]
        if key in ("wheel9", "tire9"): return ("wheel", "body")
        if key.startswith(("track", "tire", "interior", "inteior")): return None
        if key.startswith("wheel") and (hi.y - lo.y > .5 or abs(lo.z) > 2.6): return None
        if key in ("mount", "weapon", "weapon3"): return ("gun", "body")
        part = "hull" if mat.startswith(("leopard-2a4-hull", "leopard-2a4-wheels")) else "turret"
        return (part, "glass" if "lens" in key else "steel" if key.startswith(("weapon", "wheel", "antennas")) else "body")
    p = sorted_parts(lambda x, y, z: (y, z, x), sort, spots, 2048, 1536)
    shape_tank(p, 1, .96, -.214, .76, 2.05, 1.99, 0, 0, 5.7)
    rolls("leopard2", [(z, .407, .345) for z in (2.233, 1.369, .587, -.185, -1.017, -1.844, -2.706)] + [(3.104, .843, .29), (-3.267, .84, .319)], 1, .96, -.214)
    save_parts(p, "tank-leopard2a4")

def k1():
    K = P, add, side, along, stack, tube, box, pair, barrel, hatch, smg, smoke, grille, wheel, modern = kit(); wheel(6); modern(3.4, -3.4, 1.46, 2.0)
    grille(-1.7, -2.3, 1.15, 1.47, 6); grille(-2.45, -3.2, .6, 1.47, 7)
    for i in range(6): box("hull", (2.3, .05, .04), (0, .98 + i * .07, -3.38), "steel", 0)
    # A wide, low turret with sloped cheeks
    stack("turret", [(-.5, [(.4, 1.25), (1.05, 1.0), (1.3, .2), (1.3, -1.2), (1.0, -1.75)]), (-.16, [(.42, 1.75), (1.2, 1.35), (1.52, .35), (1.52, -1.45), (1.2, -2.1)]), (.24, [(.42, 1.15), (1.08, .85), (1.36, .1), (1.38, -1.4), (1.1, -2.0)]), (.42, [(.4, .55), (.88, .4), (1.14, -.1), (1.16, -1.3), (.95, -1.85)])], bevel=.05)
    for s in (1, -1):
        smoke("turret", s * 1.42, -.04, .5, -s, 6); box("turret", (.26, .32, 1.0), (s * 1.52, -.04, -1.05), bevel=.05)
        for y in (-.22, -.02, .18): tube("turret", [(-2.5, .022), (-1.6, .022)], (s * 1.25, y, 0), kind="steel", n=6) # racks
    for y in (-.22, -.02, .18): tube("turret", [(-1.25, .022), (1.25, .022)], (0, y, -2.5), "x", "steel", 6)
    for x in (-1.25, -.6, 0, .6, 1.25): tube("turret", [(-.22, .022), (.18, .022)], (x, 0, -2.5), "y", "steel", 6)
    for x, w in ((-.55, .8), (.5, .7)): tube("turret", [(-w / 2, .15), (-w / 2 + .04, .19), (w / 2 - .04, .19), (w / 2, .15)], (x, -.02, -2.28), "x", n=14) # rolled-up covers
    tube("turret", [(.36, .4), (.52, .4), (.6, .32)], (.58, 0, -.45), "y", n=20); smg("turret", .58, .56, -.2); hatch("turret", -.55, .41, -.5, .33); smg("turret", -.55, .48, -.25)
    for i in range(7): a = -1.35 + i * .45; box("turret", (.13, .09, .04), (.58 + math.sin(a) * .38, .5, -.45 + math.cos(a) * .38), "glass", 0, (0, a, 0))
    box("turret", (.5, .3, .55), (.5, .46, .32), bevel=.06); box("turret", (.34, .15, .02), (.5, .48, .605), "glass", 0); tube("turret", [(.38, .16), (.62, .16), (.68, .1)], (-.1, 0, .2), "y", n=14)
    tube("turret", [(.38, .03), (.8, .025)], (0, 0, -1.6), "y", "steel", 8)
    box("gun", (.7, .46, .65), (0, 0, 1.35), bevel=.1); tube("gun", [(1.6, .24), (1.85, .16)], n=16)
    barrel([(1.8, .13), (2.7, .13), (2.74, .175), (3.35, .175), (3.4, .115), (4.6, .1), (4.62, .115)], 5.0); dress(K, 3.4, -3.4, roll=(-1.1, 1.1), cans=-1.75); done(P, "tank-k1", dict(base="4f5a3a", spots=("5b4531", "23251f"), seed=3))

def zero():
    bring("mitsubishi_zero"); k = 3.05; kinds = {4: "steel", 5: "glass", 7: "steel", 8: "glass", 10: "steel", 22: "steel", 24: "steel", 26: "body", 28: "steel", 42: "body", 44: "body", 46: "body"}
    air("jet-zero", lambda x, y, z: Vector((x * k, (z - .355) * k, (.2 - y) * k)), numbered(kinds), (2.6, 3.1), (.85, 1.15), simple=4200, most=1024)

def j35():
    bring("shenyang_j31_gyrfalcon"); k = 3.85; kinds = {**dict.fromkeys((4, 5, 6, 7, 8, 9, 10, 15, 16), "body"), 11: "glass", 14: "steel"}
    air("jet-j35", lambda x, y, z: Vector((x * k, z * k, (.57 - y) * k)), numbered(kinds), (2.7, 3.2), (1.05, 1.45), drop=lambda n, lo, hi: size_of(lo, hi) < .3 or (n == "Object_14" and hi.z > -3.7), simple=2600, most=508)

def kf16():
    bring("lockheed_martin_f-16ef_fighting_falcon"); k = .4175; kinds = {4: "body", 5: "body", 6: "body", 10: "steel", 16: "body", 19: "body", 20: "body", 21: "steel", 22: "glass", 23: "glass", 24: "body", 25: "body", 27: "steel", 31: "steel", 32: "steel"}
    air("jet-kf16", lambda x, y, z: Vector((y * k, (z - .75) * k, (x + 3.83) * k)), numbered(kinds), (2.5, 3.0), (1.55, 2.0), drop=lambda n, lo, hi: size_of(lo, hi) < .4 or hung(lo, hi), simple=1700, most=508)

def alphajet():
    bring("alpha-jet"); k = 1.05; part = numbered({2: "body", 3: "body", 4: "body", 5: "body", 6: "glass", 7: "body", 8: "body", 9: "body"})
    air("jet-alphajet", lambda x, y, z: Vector((x * k, (z - 1.4) * k, (.77 - y) * k)), part, (3.2, 3.8), (1.5, 1.95), drop=lambda n, lo, hi: size_of(lo, hi) < .15, most=508)

# ---------------- Original paint for models that came without a picture ----------------
def repainted(id, name, look, sharp=35, swap={}, turned=()): # takes the model that's in the game now, keeps its shape, and paints a picture for it
    import json, base64
    fresh(); data = json.loads(re.search(r"\)\.\w+ = (\{.*\});", open(HERE + "/js/models/" + id + ".js").read(), re.S).group(1)); unit = data["unit"]; parts = {}
    for part, kinds in data.items():
        if not isinstance(kinds, dict) or not kinds: continue
        b = parts[part] = bmesh.new(); b.loops.layers.uv.new("UVMap")
        for kind, g in kinds.items():
            p = array("h", base64.b64decode(g[0])); v = [b.verts.new([c / unit for c in p[i:i + 3]]) for i in range(0, len(p), 3)]
            for i in range(0, len(v), 3): b.faces.new(v[i:i + 3]).material_index = KINDS.index(kind)
        bmesh.ops.remove_doubles(b, verts=b.verts, dist=6e-4)
        if part in turned: bmesh.ops.recalc_face_normals(b, faces=b.faces) # it was inside out
    save_parts(parts, name, sharp, look, swap)
def sherman2(): repainted("sherman", "tank-sherman-own", dict(base="5c5a38", spots=("34362a",), seed=103), swap={"wheel": "track"})
def t34b(): repainted("t34", "tank-t34-own", dict(base="4c5c36", spots=("6e5d3c", "2d3425"), seed=117), swap={"gun": "steel"}, turned=("gun",))
def b17b(): repainted("b17", "bomber-b17-own", dict(base="5d5c3e", spots=("4c4d35",), seed=125, plane=True, under="868c8e"), 38)

# ---------------- Helicopters ----------------
# The rotors, the gun, and the missiles are made in js/render.js, because they move. The wheels stand 1.6 m below the middle, like on the jets.
def heli(): # the smooth shapes of the jets together with the plates and tubes of the tanks
    b, hull, wing = drawing(); P, add, side, along, stack, tube, box, pair, *_ = kit(); t = lambda *a, **k: tube("hull", *a, **k); q = lambda *a, **k: box("hull", *a, **k)
    def rod(a, c, r, kind="steel", n=8): # a straight bar between two points
        a, c = Vector(a), Vector(c); d = (c - a).normalized(); u = d.orthogonal().normalized(); v = d.cross(u)
        add("hull", [[tuple(p + (u * math.cos(2 * math.pi * i / n) + v * math.sin(2 * math.pi * i / n)) * r) for i in range(n)] for p in (a, c)], kind, 0)
    def leg(x, z, top, r=.3, wide=.2, inn=.45): # a wheel on a strut that never folds up
        for s in (1, -1): rod((s * inn, top, z + .25), (s * x, -1.6 + r, z), .07); rod((s * inn, top, z - .35), (s * x, -1.6 + r, z), .045); wheel(s * x, z, r, wide)
    def wheel(x, z, r, wide): t([(-wide / 2, r * .8), (-wide / 2 + .03, r), (wide / 2 - .03, r), (wide / 2, r * .8)], (x, -1.6 + r, z), "x", "track", 16); t([(-wide / 2 - .02, r * .5), (wide / 2 + .02, r * .5)], (x, -1.6 + r, z), "x", "steel", 12)
    def tailwheel(z, top, r=.2): rod((0, top, z + .3), (0, -1.6 + r, z), .055); rod((0, top, z - .15), (0, -1.6 + r, z), .035); wheel(0, z, r, .14)
    def engine(x, y, front, back, r, out=0): # an engine at the side, with a dark intake and exhaust
        for s in (1, -1):
            hull([(front, r * .8, y - r * .85, y + r * .85, 2.6), (front - .35, r, y - r, y + r, 2.7), (back + .6, r, y - r, y + r, 2.7), (back, r * .75, y - r * .6, y + r * .85, 2.4)], n=18, x=s * x)
            hull([(front + .015, r * .62, y - r * .66, y + r * .66, 2.6), (front + .01, r * .62, y - r * .66, y + r * .66, 2.6)], n=18, x=s * x, kind="track", steps=1)
            t([(0, r * .55), (.32, r * .62), (.33, r * .5), (.05, r * .4)], (s * (x + .02), y + .06, back - .28 if not out else back + .1), "z", "steel", 12)
    def stub(y, span, front, back, drop=0, tip=True): # the short wings that carry the weapons
        for s in (1, -1):
            wing((.3, front, back), (span, front - .15, back + .05), (.2, .12), lambda o, h, z: (s * o, y + h - drop * (o - .3), z), spans=2)
            if tip: q((.1, .2, (front - back) * 1.05), (s * span, y - drop * (span - .3), (front + back) / 2 - .05), "mark", .03)
    def pod(x, y, z, r=.2, long=1.35, up=.3): # a tube full of rockets
        for s in (1, -1):
            t([(-long / 2, r * .7), (-long / 2 + .12, r), (long / 2 - .05, r), (long / 2, r * .94)], (s * x, y, z), "z", "body", 14); q((.07, up, .5), (s * x, y + r + up / 2 - .03, z), "steel", 0)
            for i in range(7): a = i * math.pi / 3; k = r * .58 * (i < 6); t([(0, r * .22), (.012, r * .22)], (s * x + math.cos(a) * k, y + math.sin(a) * k, z + long / 2), "z", "track", 8)
    def rack(x, y, up): # what the missiles hang on
        for s in (1, -1): q((.09, up, .55), (s * x, y + up / 2, 0), "steel", 0); q((.5, .07, .8), (s * x, y, 0), "steel", .01)
    def frame(z, w, lo, hi, e, d=.05): hull([(z + d / 2, w, lo, hi, e), (z - d / 2, w, lo, hi, e)], steps=1) # a bar over the glass
    def ball(x, y, z, r, kind="steel", tall=1): hull([(z + r * math.cos(a), max(.004, r * math.sin(a)), y - max(.004, r * math.sin(a)) * tall, y + max(.004, r * math.sin(a)) * tall, 2) for a in [math.pi * i / 8 for i in range(9)]], n=16, x=x, kind=kind, steps=1)
    def band(z, w, lo, hi, e=2.5, d=.42): hull([(z + d / 2, w, lo, hi, e), (z - d / 2, w, lo, hi, e)], steps=1, kind="mark") # the team's color around the tail
    def finish(name, base, spots=(), under=None, seed=0):
        bmesh.ops.recalc_face_normals(b, faces=b.faces); m = bpy.data.meshes.new("smooth"); b.to_mesh(m); P["hull"].from_mesh(m)
        save_parts({"hull": P["hull"]}, "heli-" + name, 35, dict(base=base, spots=spots, under=under, seed=seed, plane=True))
    return hull, wing, t, q, rod, leg, tailwheel, engine, stub, pod, rack, frame, ball, band, finish
def apache(): # AH-64: two seats in steps, boxes along the cheeks, and the round radar on top of the rotor
    hull, wing, t, q, rod, leg, tailwheel, engine, stub, pod, rack, frame, ball, band, finish = heli()
    hull([(4.0, .16, -.45, -.02, 3), (3.7, .32, -.6, .16, 3.4), (3.0, .43, -.78, .32, 4), (1.6, .5, -.86, .5, 4.5), (.2, .55, -.86, .95, 4.5), (-1.3, .5, -.72, .95, 4), (-2.4, .34, -.28, .74, 3.5), (-4.4, .22, .02, .5, 3), (-6.0, .15, .16, .48, 3)])
    for s in (1, -1): hull([(3.2, .06, -.66, -.34, 4), (2.8, .22, -.86, -.16, 5), (.5, .24, -.86, -.12, 5), (-.7, .08, -.7, -.24, 4)], x=s * .58)
    hull([(3.3, .1, .22, .32, 4), (2.95, .34, .2, .72, 5), (2.05, .4, .3, .98, 5)], kind="glass", steps=2); hull([(2.05, .38, .4, .98, 5), (1.72, .4, .4, 1.34, 5), (.95, .42, .4, 1.42, 5), (.5, .38, .4, 1.36, 4)], kind="glass", steps=2)
    frame(2.93, .36, .2, .74, 5); frame(2.05, .42, .2, 1.0, 5, .08); frame(1.68, .42, .3, 1.36, 5); frame(1.0, .44, .3, 1.44, 5); q((.05, .05, .9), (0, .87, 2.5)); q((.05, .05, .75), (0, 1.4, 1.35))
    hull([(.55, .38, .8, 1.4, 4), (-.2, .44, .8, 1.52, 4), (-1.5, .36, .7, 1.32, 3.5), (-2.5, .1, .55, .82, 2.6)]); engine(.78, .92, .35, -1.7, .32)
    t([(1.4, .24), (1.65, .13), (2.35, .11)], (0, 0, .1), "y", "steel", 14); t([(2.28, .1), (2.33, .4), (2.42, .46), (2.6, .42), (2.7, .2)], (0, 0, .1), "y", "body", 20) # the radar
    ball(0, -.22, 4.0, .26); q((.2, .18, .06), (-.02, -.18, 4.24), "glass", .01); ball(0, .1, 3.86, .17)
    stub(-.02, 2.35, .5, -.5); pod(1.2, -.55, 0); rack(1.85, -.42, .4)
    leg(.98, 1.35, -.55, .34, .24); tailwheel(-5.5, .15)
    wing((.3, -4.9, -6.2), (2.05, -5.75, -6.5), (.2, .12), lambda o, h, z: (h, o, z), spans=2); band(-4.1, .26, .02, .56)
    for s in (1, -1): wing((.05, -5.75, -6.45), (1.35, -5.85, -6.4), (.12, .08), lambda o, h, z: (s * o, .22 + h, z), spans=2)
    q((.34, .24, .3), (.12, 1.72, -6.05), "steel", .04); finish("apache", "4d5140", seed=2)
def viper(): # AH-1Z: very narrow, on skids, with its two engines side by side on top
    hull, wing, t, q, rod, leg, tailwheel, engine, stub, pod, rack, frame, ball, band, finish = heli()
    hull([(4.0, .1, -.36, -.08, 2.4), (3.75, .24, -.48, .1, 2.6), (3.1, .36, -.6, .3, 3), (1.8, .42, -.68, .45, 3.2), (.4, .46, -.7, .7, 3.4), (-1.0, .42, -.6, .72, 3.2), (-2.2, .28, -.18, .62, 2.8), (-4.4, .17, .12, .48, 2.5), (-6.1, .11, .26, .46, 2.4)])
    hull([(3.35, .08, .2, .3, 2.4), (2.9, .27, .18, .74, 2.6), (2.2, .34, .24, 1.0, 2.8), (1.5, .36, .3, 1.24, 2.8), (.8, .36, .3, 1.3, 2.8), (.35, .3, .3, 1.16, 2.8)], kind="glass"); frame(2.75, .33, .2, .83, 2.7); frame(2.02, .37, .25, 1.08, 2.8, .08); frame(1.2, .38, .25, 1.3, 2.8); frame(.55, .37, .25, 1.27, 2.8)
    hull([(.4, .28, .6, 1.2, 3), (-.2, .38, .6, 1.36, 3), (-1.4, .32, .55, 1.16, 3), (-2.6, .08, .5, .66, 2.4)]); engine(.55, .82, .2, -1.6, .3)
    t([(1.3, .2), (1.5, .11), (2.05, .1)], (0, 0, 0), "y", "steel", 14); ball(0, -.22, 3.98, .27); q((.22, .2, .06), (0, -.2, 4.23), "glass", .01)
    stub(-.1, 2.3, .4, -.45); pod(1.1, -.62, -.02); rack(1.75, -.5, .4)
    for s in (1, -1): t([(-1.7, .055), (2.2, .055)], (s * .95, -1.54, 0), "z", "steel", 8); rod((s * .95, -1.54, 2.2), (s * .95, -1.38, 2.5), .05); rod((s * .3, -.6, 1.4), (s * .95, -1.52, 1.4), .06); rod((s * .3, -.6, -.9), (s * .95, -1.52, -.9), .06)
    wing((.3, -5.1, -6.1), (1.9, -6.0, -6.6), (.18, .1), lambda o, h, z: (h, o, z), spans=2); band(-4.9, .18, .13, .5)
    for s in (1, -1): wing((.05, -3.7, -4.35), (1.2, -3.85, -4.35), (.1, .07), lambda o, h, z: (s * o, .3 + h, z), spans=2); q((.05, .55, .6), (s * 1.2, .34, -4.1))
    q((.3, .2, .26), (.1, 1.62, -6.15), "steel", .04); finish("viper", "76818a", ("5b656d",), seed=4)
def havoc(): # Mi-28: big and boxy, with flat windows, a round nose, and wide wings
    hull, wing, t, q, rod, leg, tailwheel, engine, stub, pod, rack, frame, ball, band, finish = heli()
    hull([(4.1, .16, -.3, .02, 2.2), (3.85, .36, -.56, .16, 2.8), (3.2, .5, -.8, .34, 4), (1.6, .58, -.95, .5, 5), (0, .62, -.95, .95, 5), (-1.5, .56, -.8, .95, 4.5), (-2.7, .36, -.24, .74, 3.4), (-4.6, .24, .04, .52, 3), (-6.2, .17, .2, .5, 3)])
    hull([(3.3, .14, .22, .32, 5), (2.95, .36, .2, .86, 7), (2.15, .4, .3, .96, 7)], kind="glass", steps=2); hull([(2.15, .34, .4, .98, 7), (1.8, .4, .4, 1.4, 7), (.9, .42, .4, 1.46, 7), (.6, .4, .4, 1.4, 6)], kind="glass", steps=2)
    for z, w, hi in ((2.93, .385, .885), (2.12, .43, 1.0), (1.78, .425, 1.42), (1.35, .43, 1.46), (.9, .445, 1.485)): frame(z, w, .2, hi, 7, .08)
    hull([(.65, .4, .8, 1.42, 5), (-.2, .46, .8, 1.56, 5), (-1.6, .4, .7, 1.4, 4), (-2.7, .12, .55, .84, 2.6)]); engine(.86, 1.02, .55, -1.7, .36)
    t([(1.45, .26), (1.7, .14), (2.35, .12)], (0, 0, 0), "y", "steel", 14); ball(0, 2.5, 0, .27, "body")
    ball(0, -.1, 4.05, .22, "body"); q((.36, .26, .3), (0, -.62, 3.65), "steel", .05); q((.26, .15, .03), (0, -.6, 3.81), "glass", 0)
    stub(0, 2.65, .55, -.55, .09); pod(1.35, -.66, 0, .24, 1.4, .4); rack(2.05, -.5, .38)
    leg(1.12, 1.55, -.7, .38, .28); tailwheel(-5.0, .1, .23)
    wing((.3, -5.0, -6.3), (2.15, -5.95, -6.75), (.24, .14), lambda o, h, z: (h, o, z), spans=2); wing((.05, -6.0, -6.6), (1.45, -6.15, -6.6), (.12, .08), lambda o, h, z: (o, 1.75 + h, z), spans=2); band(-4.1, .29, .02, .6)
    q((.32, .24, .3), (-.16, 1.62, -6.15), "steel", .04); finish("havoc", "586548", ("3a4632", "857a58"), "8aa9b8", 6)
def alligator(): # Ka-52: two pilots next to each other, two big rotors on one mast, and no small rotor on the tail
    hull, wing, t, q, rod, leg, tailwheel, engine, stub, pod, rack, frame, ball, band, finish = heli()
    hull([(4.3, .14, -.42, -.1, 2.2), (4.0, .42, -.62, .12, 2.4), (3.3, .68, -.8, .36, 2.8), (2.0, .8, -.9, .56, 3.2), (.4, .72, -.9, .95, 3.4), (-1.2, .58, -.76, .95, 3.2), (-2.8, .38, -.3, .72, 2.8), (-4.6, .24, .02, .5, 2.5), (-6.0, .15, .16, .44, 2.4)])
    hull([(3.4, .22, .24, .36, 3), (2.9, .6, .24, .92, 3.4), (2.2, .7, .3, 1.28, 3.4), (1.4, .7, .36, 1.36, 3.4), (.8, .6, .4, 1.24, 3.2)], kind="glass"); frame(2.62, .68, .3, 1.12, 3.4, .07); frame(1.95, .73, .3, 1.35, 3.4, .1); frame(1.2, .7, .3, 1.36, 3.4, .1); q((.07, .06, 1.6), (0, 1.3, 1.9)); rod((0, .5, 3.32), (0, 1.14, 2.55), .04, "body")
    hull([(1.15, .5, .8, 1.3, 3.4), (.2, .56, .8, 1.5, 3.4), (-1.4, .46, .7, 1.36, 3.2), (-2.8, .12, .5, .8, 2.6)]); engine(.92, .98, .7, -1.5, .33)
    t([(1.4, .3), (1.75, .16), (3.05, .11)], (0, 0, 0), "y", "steel", 14)
    ball(0, -.6, 3.7, .27); q((.24, .2, .06), (0, -.62, 3.95), "glass", .01); ball(0, 1.42, 1.0, .16)
    stub(-.08, 2.85, .5, -.5, .04); pod(1.45, -.66, 0, .22, 1.4, .36); rack(2.15, -.56, .36)
    q((.3, .34, 1.5), (-.86, -.55, .75), "steel", .05); leg(1.0, -.85, -.6, .36, .26, .4)
    for s in (1, -1): t([(-.06, .24), (.06, .24)], (s * .12, -1.36, 3.0), "x", "track", 14)
    rod((0, -.7, 2.8), (0, -1.36, 3.0), .06); wing((.2, -4.6, -6.1), (2.0, -5.6, -6.5), (.22, .12), lambda o, h, z: (h, o, z), spans=2); band(-3.9, .32, -.08, .64)
    for s in (1, -1):
        wing((.05, -4.5, -5.3), (1.55, -4.65, -5.3), (.13, .1), lambda o, h, z: (s * o, .34 + h, z), spans=2); wing((-.35, -4.55, -5.4), (1.15, -4.85, -5.5), (.1, .07), lambda o, h, z: (s * 1.55 + h, o, z), spans=2)
    finish("alligator", "414b48", ("2f3836",), "6f95a6", 8)
def ectiger(): # Eurocopter Tiger: slim, with the pilot in front, three fins at the back, and a round sight on the roof
    hull, wing, t, q, rod, leg, tailwheel, engine, stub, pod, rack, frame, ball, band, finish = heli()
    hull([(4.0, .06, -.34, -.2, 2), (3.8, .2, -.48, -.02, 2.4), (3.2, .36, -.64, .22, 3), (2.0, .43, -.78, .46, 3.4), (.4, .47, -.8, .8, 3.6), (-1.0, .44, -.66, .85, 3.4), (-2.3, .28, -.12, .72, 3), (-4.2, .18, .14, .56, 2.6), (-5.9, .12, .3, .56, 2.4)])
    hull([(3.5, .06, .08, .16, 2.6), (3.0, .28, .12, .68, 3), (2.3, .36, .2, .96, 3.2)], kind="glass", steps=2); hull([(2.3, .33, .3, .97, 3.2), (1.9, .38, .3, 1.28, 3.2), (1.1, .4, .3, 1.36, 3.2), (.55, .34, .3, 1.24, 3)], kind="glass", steps=2)
    frame(2.95, .3, .1, .72, 3); frame(2.28, .39, .2, .99, 3.2, .08); frame(1.85, .4, .3, 1.31, 3.2); frame(1.1, .42, .3, 1.38, 3.2)
    hull([(.6, .3, .7, 1.26, 3.2), (-.2, .4, .7, 1.4, 3.2), (-1.4, .34, .65, 1.22, 3), (-2.6, .09, .56, .78, 2.4)]); engine(.62, .92, .2, -1.6, .29)
    t([(1.35, .2), (1.55, .11), (2.1, .1)], (0, 0, 0), "y", "steel", 14); t([(1.3, .12), (1.42, .12)], (0, 0, .85), "y", "steel", 12); ball(0, 1.6, .85, .23, "body"); q((.2, .16, .04), (0, 1.6, 1.07), "glass", 0)
    stub(-.06, 2.2, .4, -.4, .1); pod(1.1, -.62, 0, .19); rack(1.72, -.52, .36)
    leg(.9, 1.2, -.55, .32, .22); tailwheel(-4.9, .22, .19)
    wing((-.35, -5.2, -5.9), (.45, -4.9, -6.0), (.12, .16), lambda o, h, z: (h, o, z), spans=2); wing((.45, -4.9, -6.0), (1.95, -5.9, -6.5), (.16, .1), lambda o, h, z: (h, o, z), spans=2); band(-3.9, .23, .1, .63)
    for s in (1, -1): wing((.05, -5.0, -5.6), (1.35, -5.05, -5.6), (.1, .08), lambda o, h, z: (s * o, .45 + h, z), spans=2); wing((-.1, -5.0, -5.65), (1.05, -5.3, -5.8), (.09, .06), lambda o, h, z: (s * 1.35 + h, o, z), spans=2)
    q((.3, .2, .26), (-.1, 1.6, -6.05), "steel", .04); finish("ectiger", "55603f", ("2c3128", "5e4c36"), seed=9)
def z10(): # CAIC Z-10: a slim body with sharp edges, and exhausts that point up
    hull, wing, t, q, rod, leg, tailwheel, engine, stub, pod, rack, frame, ball, band, finish = heli()
    def wedge(rows, kind="body", x=0): hull(rows, n=6, steps=1, x=x, kind=kind) # six flat sides, widest in the middle
    wedge([(4.0, .12, -.38, -.1, 2), (3.7, .34, -.62, .08, 2), (3.0, .5, -.8, .36, 2), (1.6, .6, -.9, .56, 2), (.2, .66, -.9, 1.0, 2), (-1.2, .6, -.74, 1.0, 2), (-2.5, .38, -.22, .78, 2), (-4.4, .24, .06, .56, 2), (-6.0, .16, .2, .52, 2)])
    hull([(3.35, .08, .14, .24, 4), (2.9, .3, .16, .78, 4), (2.15, .37, .26, 1.04, 4)], kind="glass", steps=2); hull([(2.15, .34, .4, 1.05, 4), (1.75, .39, .4, 1.36, 4), (1.0, .4, .4, 1.42, 4), (.5, .35, .4, 1.32, 4)], kind="glass", steps=2)
    frame(2.88, .32, .15, .81, 4); frame(2.13, .4, .2, 1.07, 4, .08); frame(1.72, .41, .3, 1.38, 4); frame(1.0, .42, .3, 1.44, 4)
    hull([(.55, .32, .8, 1.34, 4), (-.2, .4, .8, 1.48, 4), (-1.5, .34, .7, 1.28, 4), (-2.6, .1, .56, .8, 2.6)]); engine(.72, .98, .3, -1.5, .29, 1)
    for s in (1, -1): rod((s * .72, 1.1, -1.25), (s * .86, 1.42, -1.6), .16, "steel", 12); rod((s * .853, 1.405, -1.585), (s * .866, 1.435, -1.615), .12, "track", 12)
    t([(1.4, .22), (1.6, .12), (2.15, .1)], (0, 0, 0), "y", "steel", 14); ball(0, -.25, 3.95, .26); q((.2, .18, .06), (0, -.22, 4.19), "glass", .01); ball(0, .1, 3.75, .15)
    stub(-.05, 2.25, .45, -.45, .06); pod(1.15, -.62, 0); rack(1.78, -.5, .38)
    leg(.95, 1.3, -.6, .33, .24); tailwheel(-5.1, .16)
    wing((.3, -4.9, -6.2), (2.0, -5.8, -6.5), (.2, .12), lambda o, h, z: (h, o, z), spans=2); band(-3.9, .32, .0, .66, 2.2)
    for s in (1, -1): wing((.05, -5.0, -5.6), (1.3, -5.15, -5.6), (.1, .07), lambda o, h, z: (s * o, .4 + h, z), spans=2)
    q((.3, .2, .26), (-.12, 1.66, -6.08), "steel", .04); finish("z10", "4b5546", seed=11)
def z19(): # Harbin Z-19: small and light, with its tail rotor inside a ring
    hull, wing, t, q, rod, leg, tailwheel, engine, stub, pod, rack, frame, ball, band, finish = heli()
    hull([(3.8, .1, -.36, -.12, 2.2), (3.55, .28, -.54, .06, 2.6), (2.9, .42, -.7, .32, 3), (1.6, .5, -.8, .5, 3.2), (.3, .52, -.8, .85, 3.2), (-1.0, .48, -.64, .86, 3), (-2.3, .3, -.12, .7, 2.8), (-4.0, .2, .14, .54, 2.5), (-5.3, .15, .2, .54, 2.4)])
    hull([(3.1, .1, .2, .3, 3), (2.7, .32, .18, .78, 3), (2.0, .38, .26, 1.04, 3)], kind="glass", steps=2); hull([(2.0, .35, .4, 1.05, 3), (1.65, .4, .4, 1.3, 3), (.95, .41, .4, 1.36, 3), (.45, .34, .4, 1.24, 3)], kind="glass", steps=2)
    frame(2.65, .35, .2, .83, 3); frame(1.98, .41, .2, 1.07, 3, .08); frame(1.6, .42, .3, 1.33, 3); frame(.95, .43, .3, 1.38, 3)
    hull([(.5, .32, .7, 1.26, 3), (-.2, .42, .7, 1.38, 3), (-1.3, .36, .65, 1.2, 3), (-2.4, .1, .54, .76, 2.4)]); engine(.58, .9, .2, -1.4, .27)
    t([(1.3, .2), (1.5, .11), (2.05, .1)], (0, 0, 0), "y", "steel", 14); ball(0, -.2, 3.75, .25); q((.2, .16, .06), (0, -.18, 3.98), "glass", .01)
    stub(-.02, 2.05, .4, -.4); pod(1.05, -.55, 0, .19); rack(1.6, -.42, .36)
    leg(.9, 1.1, -.55, .3, .22); tailwheel(-5.0, .2, .19)
    t([(-.14, .62), (-.17, .7), (-.14, .86), (.14, .86), (.17, .7), (.14, .62), (-.14, .62)], (0, .62, -5.85), "x", "body", 28, (False, False)); t([(-.03, .16), (.03, .16)], (0, .62, -5.85), "x", "steel", 12) # the ring
    for i in range(3): a = i * 2.094; rod((.06, .62, -5.85), (.06, .62 + math.cos(a) * .66, -5.85 + math.sin(a) * .66), .035)
    wing((1.35, -5.3, -6.45), (2.5, -6.2, -6.8), (.2, .1), lambda o, h, z: (h, o, z), spans=2); band(-3.7, .25, .08, .62)
    for s in (1, -1): wing((.05, -4.4, -5.0), (1.3, -4.5, -5.0), (.1, .08), lambda o, h, z: (s * o, .36 + h, z), spans=2); wing((-.1, -4.4, -5.05), (.95, -4.7, -5.15), (.09, .06), lambda o, h, z: (s * 1.3 + h, o, z), spans=2)
    finish("z19", "5a6555", ("3e483b",), seed=13)

MAKE = dict(sherman2=sherman2, t34b=t34b, b17b=b17b, f22own=f22own, zero=zero, j35=j35, kf16=kf16, alphajet=alphajet, leopard2=leopard2, k1=k1, me262=me262, tornado=tornado, mirage2000=mirage2000, j20=j20, harrier=harrier, g4m=g4m, lancaster=lancaster, he111=he111, tu95=tu95, destroyer=destroyer, k2=k2, type96=type96, challenger1=challenger1, amx30=amx30, jagdpanther=jagdpanther, kf21=kf21, cf188=cf188, p51=p51, j10=j10, leo451=leo451, haneul=haneul, challenger2=challenger2, hellcat=hellcat, type90=type90, vickers=vickers, su100=su100, type99=type99, panzer=panzer, su57=su57, f15=f15, h6=h6, f35=f35, f2=f2, typhoon2=typhoon2, fa50=fa50, a10=a10, leclerc=leclerc, type10=type10, t90=t90, abrams=abrams, sherman=sherman, battleship=battleship, mig29b=mig29b, b17=b17, mig29=mig29, typhoon=typhoon, rafale=rafale, f22=f22) # add "-- f22" to the command to make only that one
MAKE.update(challenger3=challenger3, challenger3b=challenger3b, tiger=tiger, tiger2=tiger2, is2=is2, achilles=achilles, type89=type89, amx10=amx10, asu85=asu85, m56=m56, leopardc1=leopardc1, leopardc1b=leopardc1b, centurion=centurion, centurion2=centurion2)
MAKE.update(apache=apache, viper=viper, havoc=havoc, alligator=alligator, ectiger=ectiger, z10=z10, z19=z19)
for name in ([a for a in sys.argv[sys.argv.index("--") + 1:]] if "--" in sys.argv else MAKE): MAKE[name]()
