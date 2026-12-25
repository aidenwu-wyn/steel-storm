# Makes the smooth MiG-29, B-17, and Typhoon as .glb files for tools/convert-model.js. Run from the game folder:
#   Blender -b --factory-startup --python tools/make-planes.py
# The B-17 comes from a downloaded model: cleaned up, made the same on both sides, and slimmed down. The MiG-29 and Typhoon are built here from scratch.
# Everything below uses the game's directions: x to the side, y up, z forward, in meters.
import bpy, bmesh, math, os
from array import array
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
HERE = os.getcwd(); HEAVY = HERE + "/assets/models/vehicles/"; LIGHT = HERE + "/assets/models/light/vehicles/"
KINDS = ["body", "glass", "steel", "track", "mark", "decal"] # mark: the team color. decal: only shown with the original colors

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
def save(b, name, sharp=38, outward=True):
    if outward: bmesh.ops.recalc_face_normals(b, faces=b.faces)
    back = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1))); bmesh.ops.transform(b, matrix=back, verts=b.verts)
    bmesh.ops.triangulate(b, faces=b.faces); m = bpy.data.meshes.new(name); b.to_mesh(m)
    for o in list(bpy.context.scene.objects): bpy.data.objects.remove(o)
    for k in KINDS: m.materials.append(bpy.data.materials.new(k))
    m.shade_smooth(); m.set_sharp_from_angle(angle=math.radians(sharp)); o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o)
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

b17(); mig29(); typhoon(); rafale()
