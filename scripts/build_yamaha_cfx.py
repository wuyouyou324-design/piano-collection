"""
Build a realistic flagship Yamaha CFX Concert Grand Piano in Blender 4.2
and export it as an optimized GLB to public/models/yamaha-cfx.glb.

Key official Yamaha CFX proportions & visual hallmarks (distinct from Steinway Model D):
  - Length: 275 cm (Y: -1.245 -> +1.505)
  - Width: 160 cm (HALF_W = 0.800)
  - Height (closed lid): 103 cm (Z_RIM_TOP = 0.996, lid thick = 0.030)
  - Signature perforated rectangular concert music desk with precision sound-holes
  - Matte non-reflective inner lid underside & matte prop stick (stage anti-glare finish)
  - Flat, crisp modern player-side cheek edges (architectural focus aesthetic)
  - Unadorned square-tapered modern legs with brass locking casters
  - Bronze/gold YAMAHA logos on fallboard, treble rim, bass rim & CFX gold plate
  - Visible 88 white felt hammer heads, overstrung copper bass + steel treble strings,
    modern angular V-Pro cast-iron harp plate, dampers & crimson felt
  - Sleek smooth (non-tufted) Yamaha padded concert artist bench

Exports exact `Keys_White_52` and `Keys_Black_36` meshes so the existing
Three.js `keyboardBuilder.ts` splits all 88 rear-hinged playable keys automatically.

Run with:
  LD_LIBRARY_PATH=/tmp/blender/lib /tmp/blender/blender --background --python scripts/build_yamaha_cfx.py
"""

import math
import os
import struct
import zlib
import bpy
import bmesh
from mathutils import Vector, Matrix

# ---------------------------------------------------------------------------
# Official Yamaha CFX Concert Grand dimensions (meters)
# ---------------------------------------------------------------------------
HALF_W = 0.800           # Total width = 1.60 m (63 in)
Y_KEYBED_FRONT = -1.245  # Front tip of keybed
Y_RIM_FRONT = -0.920     # Front face of rim
Y_TAIL = 1.505           # Rear apex (1.505 - (-1.245) = 2.75 m exact!)
RIM_THICK = 0.066        # Crisp bent rim shell thickness

Z_FLOOR = 0.0
Z_CASTER_R = 0.045       # Heavy brass concert caster wheel radius
Z_RIM_BOT = 0.625        # Under-rim clearance
Z_WHITE_TOP = 0.725      # Concert-standard white key surface height
Z_BLACK_TOP = 0.738      # Ebony sharp keys
Z_RIM_TOP = 0.996        # Taller CFX cabinet (closed top ≈ 1.026 m / 103 cm)
Z_SOUNDBOARD = 0.804     # Bright Sitka/Ezo spruce soundboard level
Z_PLATE_BASE = 0.834     # Yamaha V-Pro gold cast-iron plate deck
Z_STRINGS = 0.880        # Treble steel string plane
Z_BASS_STRINGS = 0.899   # Overstrung copper bass string plane
LID_THICK = 0.030        # Concert lid thickness
LID_OPEN_DEG = 33.0      # Full-stick stage opening angle

OUT_DIR = os.path.abspath("public/models")
OUT_GLB = os.path.join(OUT_DIR, "yamaha-cfx.glb")
TEX_DIR = "/tmp/yamaha_cfx_textures"
FONT_SANS_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FONT_SANS = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"

os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(TEX_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# Pure Python PNG texture generators (zero Pillow dependency)
# ---------------------------------------------------------------------------
def write_png_rgb(path, width, height, pixels_rgb):
    def chunk(ctype, data):
        c = ctype + data
        return struct.pack(">I", len(data)) + c + struct.pack(">I", zlib.crc32(c) & 0xFFFFFFFF)

    raw = bytearray()
    stride = width * 3
    for y in range(height):
        raw.append(0)
        raw.extend(pixels_rgb[y * stride:(y + 1) * stride])

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 6)) + chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)


def make_cfx_spruce_texture(path, size=512):
    """Bright golden-honey quartersawn European/Hokkaido spruce soundboard texture."""
    buf = bytearray(size * size * 3)
    for y in range(size):
        fy = y / size
        for x in range(size):
            fx = x / size
            plank = math.floor(fx * 12.0)
            plank_shift = (math.sin(plank * 9.3) * 0.5 + 0.5) * 0.045
            fine = math.sin(fx * 300.0 + math.sin(fy * 5.0 + plank) * 1.6) * 0.5 + 0.5
            micro = math.sin(fx * 800.0 + math.cos(fy * 12.0) * 1.2) * 0.5 + 0.5
            ray = math.sin(fy * 110.0 + plank * 2.4) * 0.5 + 0.5
            v = 0.68 * fine + 0.20 * micro + 0.12 * ray
            r = int(max(0, min(255, (0.72 + 0.13 * v - plank_shift) * 255)))
            g = int(max(0, min(255, (0.53 + 0.11 * v - plank_shift * 0.8) * 255)))
            b = int(max(0, min(255, (0.28 + 0.07 * v - plank_shift * 0.5) * 255)))
            idx = (y * size + x) * 3
            buf[idx] = r
            buf[idx + 1] = g
            buf[idx + 2] = b
    write_png_rgb(path, size, size, buf)


def make_cfx_plate_texture(path, size=512):
    """Warm champagne-bronze V-Pro sand-cast metallic micro-grain texture."""
    buf = bytearray(size * size * 3)
    for y in range(size):
        for x in range(size):
            n = math.sin(x * 12.9898 + y * 78.233) * 43758.5453
            h = n - math.floor(n)
            n2 = math.sin(x * 2.6 + y * 3.2) * 0.5 + 0.5
            v = 0.86 + 0.09 * h + 0.05 * n2
            r = int(max(0, min(255, 0.72 * v * 255)))
            g = int(max(0, min(255, 0.56 * v * 255)))
            b = int(max(0, min(255, 0.24 * v * 255)))
            idx = (y * size + x) * 3
            buf[idx] = r
            buf[idx + 1] = g
            buf[idx + 2] = b
    write_png_rgb(path, size, size, buf)


def make_smooth_leather_texture(path, size=512):
    """Smooth matte-satin black calfskin texture for the modern Yamaha CFX bench."""
    buf = bytearray(size * size * 3)
    for y in range(size):
        for x in range(size):
            n1 = math.sin(x * 0.45 + math.sin(y * 0.25) * 0.9) * math.cos(y * 0.42 + math.cos(x * 0.21) * 0.9)
            n2 = math.sin(x * 12.9898 + y * 78.233) * 43758.5453
            h = n2 - math.floor(n2)
            v = 0.048 + 0.008 * (n1 * 0.5 + 0.5) + 0.005 * h
            r = int(max(0, min(255, v * 255)))
            g = int(max(0, min(255, (v * 0.99) * 255)))
            b = int(max(0, min(255, (v * 1.02) * 255)))
            idx = (y * size + x) * 3
            buf[idx] = r
            buf[idx + 1] = g
            buf[idx + 2] = b
    write_png_rgb(path, size, size, buf)


# ---------------------------------------------------------------------------
# Mathematical Yamaha CFX outer & inner rim contour (distinct wider tail & crisp waist)
# ---------------------------------------------------------------------------
def cubic_bezier(p0, p1, p2, p3, n):
    pts = []
    for i in range(n):
        t = i / n
        mt = 1.0 - t
        x = mt**3 * p0[0] + 3 * mt**2 * t * p1[0] + 3 * mt * t**2 * p2[0] + t**3 * p3[0]
        y = mt**3 * p0[1] + 3 * mt**2 * t * p1[1] + 3 * mt * t**2 * p2[1] + t**3 * p3[1]
        pts.append((x, y))
    return pts


def get_cfx_outer_rim_points():
    """
    CCW closed 2D polygon [(x, y), ...] sculpted after the Yamaha CFX silhouette:
      - Broader 1.60m front width (x = -0.800 .. +0.800)
      - Slightly deeper straight treble cheek sweeping firmly inward to a taut architectural waist
      - Generous, wide rounded concert tail sweeping around apex (-0.28, +1.505)
      - Clean straight bass spine along x = -0.800
    """
    pts = [
        (-HALF_W, Y_RIM_FRONT),
        (0.0, Y_RIM_FRONT),
        (HALF_W, Y_RIM_FRONT),
        (HALF_W, -0.74),
        (HALF_W, -0.54),
        (HALF_W, -0.36),
    ]

    # Treble shoulder sweeping inward smoothly toward tighter CFX waist
    pts.extend(cubic_bezier(
        (HALF_W, -0.26),
        (HALF_W, -0.02),
        (0.69, 0.22),
        (0.46, 0.42),
        22,
    ))

    # Crisp concave bentside curving backward to wider concert tail
    pts.extend(cubic_bezier(
        (0.46, 0.42),
        (0.28, 0.58),
        (0.25, 0.84),
        (0.25, 1.06),
        24,
    ))

    # Generous rounded CFX tail (noticeably fuller rear bass volume than narrow tails!)
    pts.extend(cubic_bezier(
        (0.25, 1.06),
        (0.25, 1.35),
        (-0.02, Y_TAIL),
        (-0.28, Y_TAIL),
        24,
    ))
    pts.extend(cubic_bezier(
        (-0.28, Y_TAIL),
        (-0.57, Y_TAIL),
        (-HALF_W, 1.34),
        (-HALF_W, 1.04),
        24,
    ))

    # Straight bass spine returning to front-left
    for i in range(1, 16):
        t = i / 16.0
        y = 1.04 * (1.0 - t) + Y_RIM_FRONT * t
        pts.append((-HALF_W, y))

    cleaned = []
    for p in pts:
        if not cleaned or (math.hypot(p[0] - cleaned[-1][0], p[1] - cleaned[-1][1]) > 1e-4):
            cleaned.append(p)
    if math.hypot(cleaned[0][0] - cleaned[-1][0], cleaned[0][1] - cleaned[-1][1]) < 1e-4:
        cleaned.pop()
    return cleaned


def inset_polygon(pts, dist):
    n = len(pts)
    out = []
    for i in range(n):
        p_prev = pts[(i - 1) % n]
        p_curr = pts[i]
        p_next = pts[(i + 1) % n]

        e1x, e1y = p_curr[0] - p_prev[0], p_curr[1] - p_prev[1]
        l1 = math.hypot(e1x, e1y) or 1.0
        n1x, n1y = -e1y / l1, e1x / l1

        e2x, e2y = p_next[0] - p_curr[0], p_next[1] - p_curr[1]
        l2 = math.hypot(e2x, e2y) or 1.0
        n2x, n2y = -e2y / l2, e2x / l2

        bx, by = n1x + n2x, n1y + n2y
        bl = math.hypot(bx, by)
        if bl < 1e-5:
            nx, ny = n2x, n2y
            scale = 1.0
        else:
            nx, ny = bx / bl, by / bl
            dot = nx * n2x + ny * n2y
            scale = 1.0 / max(dot, 0.55)
        out.append((p_curr[0] + nx * dist * scale, p_curr[1] + ny * dist * scale))
    return out


def point_in_poly(x, y, poly):
    inside = False
    n = len(poly)
    j = n - 1
    for i in range(n):
        xi, yi = poly[i]
        xj, yj = poly[j]
        if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / ((yj - yi) or 1e-12) + xi):
            inside = not inside
        j = i
    return inside


def max_y_at_x(poly, x):
    ys = []
    n = len(poly)
    for i in range(n):
        x1, y1 = poly[i]
        x2, y2 = poly[(i + 1) % n]
        if (x1 <= x <= x2) or (x2 <= x <= x1):
            if abs(x2 - x1) > 1e-7:
                t = (x - x1) / (x2 - x1)
                ys.append(y1 + t * (y2 - y1))
    return max(ys) if ys else 0.0


# ---------------------------------------------------------------------------
# Blender helpers & Material Factory
# ---------------------------------------------------------------------------
def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_pbr_mat(name, base_color, metallic=0.0, roughness=0.5, clearcoat=0.0, clearcoat_rough=0.05, tex_path=None):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bsdf = nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = clearcoat
        bsdf.inputs["Coat Roughness"].default_value = clearcoat_rough
    if tex_path and os.path.exists(tex_path):
        tex = nodes.new("ShaderNodeTexImage")
        img = bpy.data.images.load(tex_path)
        img.pack()
        tex.image = img
        links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def apply_crisp_normals(obj, split_angle_deg=28.0):
    """Split vertex normals across sharp/beveled edges so flat panels stay optically flat while curves stay smooth."""
    if obj.type != "MESH" or not obj.data.polygons:
        return
    mod = obj.modifiers.new(name="EdgeSplit_Crisp", type='EDGE_SPLIT')
    mod.use_edge_angle = True
    mod.split_angle = math.radians(split_angle_deg)
    mod.use_edge_sharp = False


def link_obj(obj, parent=None, mat=None, smooth=True, crisp_edges=False, split_angle_deg=28.0):
    bpy.context.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    if mat is not None and hasattr(obj.data, "materials"):
        if len(obj.data.materials) == 0:
            obj.data.materials.append(mat)
        else:
            obj.data.materials[0] = mat
    if obj.type == "MESH":
        for p in obj.data.polygons:
            p.use_smooth = bool(smooth)
        if smooth and crisp_edges:
            apply_crisp_normals(obj, split_angle_deg)
    return obj


def set_box_uvs(mesh, scale=1.0):
    bm = bmesh.new()
    bm.from_mesh(mesh)
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in f.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                loop[uv_layer].uv = (co.x * scale, co.y * scale)
            elif ax >= ay:
                loop[uv_layer].uv = (co.y * scale, co.z * scale)
            else:
                loop[uv_layer].uv = (co.x * scale, co.z * scale)
    bm.to_mesh(mesh)
    bm.free()


def build_extruded_ring(name, outer_pts, inner_pts, z_bot, z_top, bevel_w=0.006, mat=None, parent=None):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    n = len(outer_pts)
    ob = [bm.verts.new((x, y, z_bot)) for (x, y) in outer_pts]
    ot = [bm.verts.new((x, y, z_top)) for (x, y) in outer_pts]
    ib = [bm.verts.new((x, y, z_bot)) for (x, y) in inner_pts]
    it = [bm.verts.new((x, y, z_top)) for (x, y) in inner_pts]
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((ob[i], ob[j], ot[j], ot[i]))
        bm.faces.new((ib[j], ib[i], it[i], it[j]))
        bm.faces.new((ot[i], ot[j], it[j], it[i]))
        bm.faces.new((ib[i], ib[j], ob[j], ob[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel_w > 0:
        sharp = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0.0) > 0.55]
        if sharp:
            bmesh.ops.bevel(bm, geom=sharp, offset=bevel_w, segments=1, affect='EDGES', clamp_overlap=True)
    bm.to_mesh(mesh)
    bm.free()
    set_box_uvs(mesh, 0.8)
    return link_obj(bpy.data.objects.new(name, mesh), parent=parent, mat=mat, smooth=True, crisp_edges=True, split_angle_deg=26.0)


def build_extruded_plate(name, poly_pts, z_bot, z_top, bevel_w=0.005, holes_poly=None, mat=None, parent=None, smooth=True):
    curve = bpy.data.curves.new(name + "_curve", type='CURVE')
    curve.dimensions = '2D'
    curve.fill_mode = 'BOTH'
    curve.extrude = (z_top - z_bot) * 0.5
    curve.bevel_depth = bevel_w
    curve.bevel_resolution = 1 if bevel_w > 0 else 0
    curve.resolution_u = 8

    spline = curve.splines.new('POLY')
    spline.points.add(len(poly_pts) - 1)
    for i, (x, y) in enumerate(poly_pts):
        spline.points[i].co = (x, y, 0.0, 1.0)
    spline.use_cyclic_u = True

    if holes_poly:
        for hp in holes_poly:
            hs = curve.splines.new('POLY')
            hs.points.add(len(hp) - 1)
            for i, (hx, hy) in enumerate(hp):
                hs.points[i].co = (hx, hy, 0.0, 1.0)
            hs.use_cyclic_u = True

    temp = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(temp)
    depsgraph = bpy.context.evaluated_depsgraph_get()
    mesh = bpy.data.meshes.new_from_object(temp.evaluated_get(depsgraph))
    mesh.name = name + "_mesh"
    bpy.context.collection.objects.unlink(temp)
    bpy.data.objects.remove(temp)
    bpy.data.curves.remove(curve)

    z_mid = (z_bot + z_top) * 0.5
    for v in mesh.vertices:
        v.co.z += z_mid
    set_box_uvs(mesh, 0.65)
    return link_obj(bpy.data.objects.new(name, mesh), parent=parent, mat=mat, smooth=smooth, crisp_edges=smooth, split_angle_deg=26.0)


def oval_hole(cx, cy, rx, ry, segs=24):
    # Clockwise order so 2D curve cuts clean hole inside CCW outer contour
    return [(cx + rx * math.cos(2.0 * math.pi * i / segs), cy - ry * math.sin(2.0 * math.pi * i / segs)) for i in range(segs)]


def rounded_rect_hole(cx, cy, w, h, r, segs_corner=4):
    hw, hh = w * 0.5, h * 0.5
    r = min(r, hw * 0.9, hh * 0.9)
    corners = [
        (cx + hw - r, cy + hh - r, 0.0, math.pi * 0.5),
        (cx - hw + r, cy + hh - r, math.pi * 0.5, math.pi),
        (cx - hw + r, cy - hh + r, math.pi, math.pi * 1.5),
        (cx + hw - r, cy - hh + r, math.pi * 1.5, math.pi * 2.0),
    ]
    pts = []
    # CW order for clean hole cutting
    for (ox, oy, a0, a1) in reversed(corners):
        for s in range(segs_corner + 1):
            a = a1 + (a0 - a1) * (s / segs_corner)
            pts.append((ox + r * math.cos(a), oy + r * math.sin(a)))
    return pts


def add_box(name, center, size, mat, parent=None, rot=(0, 0, 0), bevel_w=0.0012):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((size[0], size[1], size[2], 1.0)))
    if bevel_w > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel_w, segments=1, affect='EDGES', clamp_overlap=True)
    bm.to_mesh(mesh)
    bm.free()
    set_box_uvs(mesh, 1.0)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = center
    obj.rotation_euler = rot
    return link_obj(obj, parent=parent, mat=mat, smooth=False)


def add_cylinder(name, p0, p1, r0, r1=None, segs=16, mat=None, parent=None):
    if r1 is None:
        r1 = r0
    v0 = Vector(p0)
    v1 = Vector(p1)
    diff = v1 - v0
    length = diff.length
    if length < 1e-6:
        return None
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r0, radius2=r1, depth=length)
    bm.to_mesh(mesh)
    bm.free()
    set_box_uvs(mesh, 2.0)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = (v0 + v1) * 0.5
    obj.rotation_mode = 'QUATERNION'
    obj.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(diff.normalized())
    return link_obj(obj, parent=parent, mat=mat, smooth=True)


def add_3d_text(name, body, font_path, size, extrude, location, rotation, mat, parent=None, space_char=1.12):
    curve = bpy.data.curves.new(name + "_txt", type='FONT')
    curve.body = body
    curve.size = size
    curve.extrude = extrude
    curve.bevel_depth = 0.0003
    curve.bevel_resolution = 1
    curve.align_x = 'CENTER'
    curve.align_y = 'CENTER'
    curve.space_character = space_char
    if os.path.exists(font_path):
        curve.font = bpy.data.fonts.load(font_path)
    temp = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(temp)
    depsgraph = bpy.context.evaluated_depsgraph_get()
    mesh = bpy.data.meshes.new_from_object(temp.evaluated_get(depsgraph))
    bpy.context.collection.objects.unlink(temp)
    bpy.data.objects.remove(temp)
    bpy.data.curves.remove(curve)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    obj.rotation_euler = rotation
    return link_obj(obj, parent=parent, mat=mat, smooth=True)


# ---------------------------------------------------------------------------
# Sub-assemblies crafted specifically for the Yamaha CFX
# ---------------------------------------------------------------------------
def build_cfx_leg_with_locking_caster(name, x, y, mat_ebony, mat_ebony_matte, mat_brass, mat_dark_iron, parent):
    """Unadorned, sleek modern square-tapered Yamaha CFX leg with heavy locking brass caster."""
    leg = bpy.data.objects.new(name, None)
    leg.location = (x, y, 0.0)
    link_obj(leg, parent=parent)

    # Clean architectural rectangular mount block (no ornate molding bead)
    add_box(name + "_mount", (0, 0, Z_RIM_BOT - 0.030), (0.148, 0.148, 0.060), mat_ebony, parent=leg, bevel_w=0.004)

    # Crisp square-tapered modern leg shaft
    mesh = bpy.data.meshes.new(name + "_shaft")
    bm = bmesh.new()
    rings = [
        (Z_RIM_BOT - 0.060, 0.063, 0.006),
        (Z_RIM_BOT - 0.110, 0.061, 0.006),
        (0.195, 0.041, 0.005),
        (0.155, 0.038, 0.005),
    ]
    rv = []
    for z, hw, ch in rings:
        c = hw - ch
        pts = [(-c, -hw), (c, -hw), (hw, -c), (hw, c), (c, hw), (-c, hw), (-hw, c), (-hw, -c)]
        rv.append([bm.verts.new((px, py, z)) for (px, py) in pts])
    for ri in range(len(rv) - 1):
        r0, r1 = rv[ri], rv[ri + 1]
        for i in range(8):
            j = (i + 1) % 8
            bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
    bm.faces.new(rv[0])
    bm.faces.new(list(reversed(rv[-1])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.bevel(bm, geom=[e for e in bm.edges if e.calc_face_angle(0.0) > 0.7], offset=0.0025, segments=1, affect='EDGES', clamp_overlap=True)
    bm.to_mesh(mesh)
    bm.free()
    set_box_uvs(mesh, 1.5)
    link_obj(bpy.data.objects.new(name + "_shaft", mesh), parent=leg, mat=mat_ebony, smooth=False)

    # Sleek satin-black bottom collar + subtle bronze sleeve
    add_box(name + "_collar", (0, 0, 0.145), (0.082, 0.082, 0.022), mat_ebony_matte, parent=leg, bevel_w=0.003)
    add_cylinder(name + "_socket", (0, 0, 0.122), (0, 0, 0.136), 0.044, 0.044, segs=24, mat=mat_brass, parent=leg)

    # Heavy double-wheel concert caster + locking brake lever tab
    add_cylinder(name + "_swivel", (0, 0, 0.106), (0, 0, 0.122), 0.032, 0.035, segs=20, mat=mat_brass, parent=leg)
    add_box(name + "_fork_top", (0, 0.010, 0.098), (0.070, 0.048, 0.016), mat_brass, parent=leg, bevel_w=0.003)
    for sx in (-0.030, 0.0, 0.030):
        add_box(name + f"_fork_{sx:.2f}", (sx, 0.014, 0.068), (0.009, 0.038, 0.058), mat_brass, parent=leg, bevel_w=0.002)
    # Minimal locking caster brake pedal tab
    add_box(name + "_brake", (0.0, -0.022, 0.076), (0.026, 0.018, 0.007), mat_dark_iron, parent=leg, rot=(0.35, 0, 0), bevel_w=0.001)

    for sx in (-0.016, 0.016):
        add_cylinder(name + f"_wheel_{sx:.2f}", (sx - 0.009, 0.022, Z_CASTER_R), (sx + 0.009, 0.022, Z_CASTER_R), Z_CASTER_R, Z_CASTER_R, segs=28, mat=mat_brass, parent=leg)
        add_cylinder(name + f"_tire_{sx:.2f}", (sx - 0.0095, 0.022, Z_CASTER_R), (sx + 0.0095, 0.022, Z_CASTER_R), Z_CASTER_R * 0.72, Z_CASTER_R * 0.72, segs=20, mat=mat_dark_iron, parent=leg)
    add_cylinder(name + "_axle", (-0.037, 0.022, Z_CASTER_R), (0.037, 0.022, Z_CASTER_R), 0.006, 0.006, segs=12, mat=mat_dark_iron, parent=leg)


def build_cfx_lyre_and_pedals(mat_ebony, mat_brass, mat_felt_red, parent):
    """Reinforced modern Yamaha CFX pedal lyre with crisp squared pillars & 3 sculpted brass pedals."""
    lyre = bpy.data.objects.new("PedalLyre", None)
    lyre.location = (0.0, -0.785, 0.0)
    link_obj(lyre, parent=parent)

    add_box("Lyre_TopBlock", (0, 0, Z_RIM_BOT - 0.028), (0.330, 0.120, 0.056), mat_ebony, parent=lyre, bevel_w=0.004)
    # Clean squared tapered ebony posts (distinct from Steinway's round columns)
    for side in (-1, 1):
        px = side * 0.124
        add_box(f"Lyre_Post_{side}", (px, 0, (0.124 + Z_RIM_BOT - 0.050) * 0.5), (0.036, 0.038, Z_RIM_BOT - 0.174), mat_ebony, parent=lyre, bevel_w=0.004)
        add_box(f"Lyre_PostCollar_{side}", (px, 0, 0.138), (0.041, 0.043, 0.012), mat_brass, parent=lyre, bevel_w=0.002)

    add_box("Lyre_PedalBox", (0, 0, 0.088), (0.318, 0.114, 0.088), mat_ebony, parent=lyre, bevel_w=0.005)
    add_box("Lyre_PedalTrim", (0, -0.058, 0.088), (0.256, 0.005, 0.054), mat_brass, parent=lyre, bevel_w=0.001)
    add_cylinder("Lyre_FloorFoot", (0, 0.01, 0.002), (0, 0.01, 0.044), 0.028, 0.024, segs=16, mat=mat_ebony, parent=lyre)
    add_cylinder("Lyre_FloorPad", (0, 0.01, 0.000), (0, 0.01, 0.006), 0.030, 0.030, segs=16, mat=mat_felt_red, parent=lyre)

    # 3 gleaming brass push-rods
    for idx, px in enumerate((-0.078, 0.0, 0.078)):
        add_cylinder(f"Lyre_Rod_{idx}", (px, 0.0, 0.130), (px, 0.0, Z_RIM_BOT - 0.054), 0.0058, 0.0058, segs=12, mat=mat_brass, parent=lyre)

    # Twin reinforced rear diagonal brace rods
    for side in (-1, 1):
        p_bot = (side * 0.095, 0.052, 0.104)
        p_top = (side * 0.140, 0.540, Z_RIM_BOT - 0.010)
        add_cylinder(f"Lyre_Stay_{side}", p_bot, p_top, 0.010, 0.010, segs=12, mat=mat_ebony, parent=lyre)
        add_cylinder(f"Lyre_StayFerrule_{side}", p_bot, (side * 0.099, 0.096, 0.148), 0.0125, 0.0125, segs=12, mat=mat_brass, parent=lyre)

    # 3 wide heavy-duty sculpted brass pedals
    for idx, px in enumerate((-0.084, 0.0, 0.084)):
        add_box(f"Pedal_Arm_{idx}", (px, -0.098, 0.074), (0.019, 0.098, 0.013), mat_brass, parent=lyre, rot=(0.14, 0, 0), bevel_w=0.003)
        add_cylinder(f"Pedal_Tip_{idx}", (px, -0.160, 0.064), (px, -0.160, 0.077), 0.026, 0.023, segs=20, mat=mat_brass, parent=lyre)
        add_box(f"Pedal_Neck_{idx}", (px, -0.141, 0.069), (0.025, 0.036, 0.012), mat_brass, parent=lyre, rot=(0.08, 0, 0), bevel_w=0.003)
        add_box(f"Pedal_Felt_{idx}", (px, -0.058, 0.082), (0.032, 0.008, 0.038), mat_felt_red, parent=lyre, bevel_w=0.001)


def build_cfx_keyboard_88(mat_ivorite, mat_ebony_wood, mat_ebony_gloss, mat_felt_red, mat_bronze, parent):
    """
    Build all 88 playable Yamaha CFX keys (`Keys_White_52` + `Keys_Black_36` matching keyboardBuilder.ts)
    flanked by the CFX's signature flat, architectural side cheek blocks and bronze YAMAHA fallboard logo.
    """
    kb = bpy.data.objects.new("Keyboard_88", None)
    link_obj(kb, parent=parent)

    # Keybed slab (wider 1.60m frame) & crisp architectural keyslip
    add_box("Keybed_Slab", (0, -1.078, 0.654), (1.580, 0.344, 0.068), mat_ebony_gloss, parent=kb, bevel_w=0.0016)
    add_box("Keybed_FrontSlip", (0, -1.233, 0.700), (1.270, 0.022, 0.030), mat_ebony_gloss, parent=kb, bevel_w=0.0012)
    add_cylinder("Keybed_LockPlate", (0, -1.245, 0.702), (0, -1.241, 0.702), 0.008, 0.008, segs=20, mat=mat_bronze, parent=kb)

    # Signature Yamaha CFX flat-edged architectural cheek blocks (crisp horizontal top edge!)
    for side in (-1, 1):
        cx = side * 0.712
        arm_profile = [
            (-1.240, 0.625),
            (-1.240, 0.766),
            (-1.050, 0.766),   # flat crisp player-side edge for focus
            (-0.960, 0.870),
            (-0.922, 0.980),
            (-0.922, 0.625),
        ]
        mesh_arm = bpy.data.meshes.new(f"CheekArm_{side}")
        bm_arm = bmesh.new()
        half_t = 0.088
        lv = [bm_arm.verts.new((cx - half_t, py, pz)) for (py, pz) in arm_profile]
        rv = [bm_arm.verts.new((cx + half_t, py, pz)) for (py, pz) in arm_profile]
        m = len(arm_profile)
        for k in range(m):
            kn = (k + 1) % m
            bm_arm.faces.new((lv[k], lv[kn], rv[kn], rv[k]))
        bm_arm.faces.new(list(reversed(lv)))
        bm_arm.faces.new(rv)
        bmesh.ops.recalc_face_normals(bm_arm, faces=bm_arm.faces)
        bmesh.ops.bevel(bm_arm, geom=[e for e in bm_arm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0.0) > 0.35], offset=0.0018, segments=1, affect='EDGES', clamp_overlap=True)
        bm_arm.to_mesh(mesh_arm)
        bm_arm.free()
        set_box_uvs(mesh_arm, 1.0)
        link_obj(bpy.data.objects.new(f"CheekArm_{side}", mesh_arm), parent=kb, mat=mat_ebony_gloss, smooth=False)
        add_box(f"CheekFelt_{side}", (side * 0.620, -1.118, 0.718), (0.004, 0.160, 0.016), mat_felt_red, parent=kb, bevel_w=0.0)

    # Classic deep crimson felt strip right under fallboard
    add_box("Keybed_CrimsonFelt", (0, -1.048, 0.729), (1.236, 0.013, 0.010), mat_felt_red, parent=kb, bevel_w=0.001)

    # 88 keys: 52 Ivorite white keys + 36 natural ebony black keys (exact same separation for keyboardBuilder.ts)
    num_white = 52
    total_w = 1.224
    pitch = total_w / num_white
    wk_w = pitch - 0.0016
    wk_len = 0.150
    wk_h = 0.022
    wk_y = -1.137
    wk_z = Z_WHITE_TOP - wk_h * 0.5

    bm_white = bmesh.new()
    bm_black = bmesh.new()
    note_names = ["A", "B", "C", "D", "E", "F", "G"]
    has_sharp = {"A": True, "B": False, "C": True, "D": True, "E": False, "F": True, "G": True}

    for i in range(num_white):
        wx = -total_w * 0.5 + (i + 0.5) * pitch
        mat_xform = Matrix.Translation((wx, wk_y, wk_z)) @ Matrix.Diagonal((wk_w, wk_len, wk_h, 1.0))
        bmesh.ops.create_cube(bm_white, size=1.0, matrix=mat_xform)

        note = note_names[i % 7]
        if i < num_white - 1 and has_sharp[note]:
            bx = -total_w * 0.5 + (i + 1) * pitch
            if note == "C":
                bx -= 0.0016
            elif note == "D":
                bx += 0.0016
            elif note == "F":
                bx -= 0.0018
            elif note == "A":
                bx += 0.0018
            bk_w = 0.0128
            bk_len = 0.095
            bk_h = Z_BLACK_TOP - Z_WHITE_TOP + 0.006
            by = -1.108
            bz = Z_BLACK_TOP - bk_h * 0.5
            res = bmesh.ops.create_cube(
                bm_black,
                size=1.0,
                matrix=Matrix.Translation((bx, by, bz)) @ Matrix.Diagonal((bk_w, bk_len, bk_h, 1.0)),
            )
            for v in res["verts"]:
                if v.co.z > bz:
                    v.co.x = bx + (v.co.x - bx) * 0.85
                    if v.co.y < by:
                        v.co.y += 0.008

    bmesh.ops.bevel(bm_white, geom=list(bm_white.edges), offset=0.0010, segments=1, affect='EDGES', clamp_overlap=True)
    bmesh.ops.bevel(bm_black, geom=list(bm_black.edges), offset=0.0011, segments=1, affect='EDGES', clamp_overlap=True)

    m_white = bpy.data.meshes.new("Keys_White_52")
    bm_white.to_mesh(m_white)
    bm_white.free()
    set_box_uvs(m_white, 2.0)
    link_obj(bpy.data.objects.new("Keys_White_52", m_white), parent=kb, mat=mat_ivorite, smooth=False)

    m_black = bpy.data.meshes.new("Keys_Black_36")
    bm_black.to_mesh(m_black)
    bm_black.free()
    set_box_uvs(m_black, 2.0)
    link_obj(bpy.data.objects.new("Keys_Black_36", m_black), parent=kb, mat=mat_ebony_wood, smooth=False)

    # Tall clean vertical CFX fallboard with crisp bronze-gold YAMAHA sans-serif wordmark
    add_box("Fallboard_Panel", (0, -1.016, 0.818), (1.246, 0.028, 0.160), mat_ebony_gloss, parent=kb, rot=(-0.18, 0, 0), bevel_w=0.0016)
    add_box("Fallboard_TopLip", (0, -0.996, 0.896), (1.252, 0.038, 0.018), mat_ebony_gloss, parent=kb, bevel_w=0.0012)
    add_3d_text(
        "Fallboard_Logo_Yamaha",
        "YAMAHA",
        FONT_SANS_BOLD,
        size=0.044,
        extrude=0.0010,
        location=(0.0, -1.033, 0.816),
        rotation=(math.radians(90 - 10.3), 0.0, 0.0),
        mat=mat_bronze,
        parent=kb,
        space_char=1.32,
    )


def build_cfx_perforated_music_desk(mat_ebony_gloss, mat_ebony_matte, mat_bronze, parent):
    """
    Signature Yamaha CFX perforated concert music rack:
    Solid sleek rectangular panel featuring 3 columns x 5 rows of precision-cut
    horizontal rounded sound-projection apertures (unmistakably CFX!).
    """
    desk = bpy.data.objects.new("MusicDesk", None)
    link_obj(desk, parent=parent)

    # Slide rail tracks inside front rim
    for side in (-1, 1):
        add_box(f"Desk_Rail_{side}", (side * 0.535, -0.77, 0.935), (0.024, 0.240, 0.018), mat_ebony_gloss, parent=desk, bevel_w=0.003)

    # Bottom music shelf ledge + subtle bronze page-lip
    add_box("Desk_Ledge", (0, -0.855, 0.948), (1.080, 0.072, 0.016), mat_ebony_gloss, parent=desk, bevel_w=0.003)
    add_box("Desk_LedgeBrass", (0, -0.889, 0.958), (1.020, 0.006, 0.008), mat_bronze, parent=desk, bevel_w=0.001)

    # Angled perforated panel built via 2D curve with real cut-out sound slots!
    frame_pivot = bpy.data.objects.new("Desk_Frame", None)
    frame_pivot.location = (0, -0.835, 0.956)
    frame_pivot.rotation_euler = (-0.28, 0, 0)
    link_obj(frame_pivot, parent=desk)

    fw = 1.040
    fh = 0.275
    outer_rect = [
        (-fw * 0.5, 0.0),
        (fw * 0.5, 0.0),
        (fw * 0.5, fh),
        (-fw * 0.5, fh),
    ]
    slots = []
    # 3 crisp horizontal sound-slot columns across the CFX rack (matching real CFX!)
    col_centers = (-0.310, 0.0, 0.310)
    row_centers = (0.068, 0.112, 0.156, 0.200, 0.240)
    for cx in col_centers:
        for ry in row_centers:
            slot_w = 0.235 if cx != 0.0 else 0.220
            slots.append(rounded_rect_hole(cx, ry, slot_w, 0.020, 0.009, segs_corner=3))

    # Build panel in XY then rotate +90° X so panel stands upright facing -Y (toward player)
    panel = build_extruded_plate(
        "Desk_PerforatedPanel",
        outer_rect,
        -0.006,
        0.006,
        bevel_w=0.0008,
        holes_poly=slots,
        mat=mat_ebony_matte,
        parent=frame_pivot,
        smooth=False,
    )
    panel.rotation_euler = (math.pi * 0.5, 0.0, 0.0)

    # Crisp bronze hinges connecting panel bottom to ledge
    for side in (-1, 1):
        add_cylinder(
            f"Desk_Hinge_{side}",
            (side * 0.36 - 0.024, -0.008, 0.002),
            (side * 0.36 + 0.024, -0.008, 0.002),
            0.0055,
            0.0055,
            segs=12,
            mat=mat_bronze,
            parent=frame_pivot,
        )
    # Rear twin bronze support struts
    add_cylinder("Desk_RearStrut_L", (-0.30, -0.78, 0.946), (-0.30, -0.79, 1.105), 0.0055, 0.0055, segs=10, mat=mat_bronze, parent=desk)
    add_cylinder("Desk_RearStrut_R", (0.30, -0.78, 0.946), (0.30, -0.79, 1.105), 0.0055, 0.0055, segs=10, mat=mat_bronze, parent=desk)


def build_cfx_interior_harp(outer_pts, inner_pts, mat_spruce, mat_gold_plate, mat_ebony_satin, mat_steel, mat_copper, mat_nickel, mat_felt_red, mat_felt_white, mat_bronze, parent):
    """Build Yamaha CFX interior: spruce soundboard, V-Pro gold harp, strings, dampers, and 88 white felt hammers."""
    interior = bpy.data.objects.new("Interior_Harp", None)
    link_obj(interior, parent=parent)

    sb_pts = inset_polygon(outer_pts, RIM_THICK - 0.004)
    build_extruded_plate("Soundboard_Spruce", sb_pts, Z_SOUNDBOARD - 0.016, Z_SOUNDBOARD, bevel_w=0.002, mat=mat_spruce, parent=interior, smooth=False)

    # Yamaha V-Pro gold cast-iron plate with 4 sleek modern elongated oval sound-windows (distinct from Steinway's 5 circles!)
    plate_pts = inset_polygon(outer_pts, RIM_THICK + 0.022)
    cfx_holes = [
        oval_hole(-0.53, 0.96, 0.082, 0.135),
        oval_hole(-0.20, 1.16, 0.095, 0.120),
        oval_hole(0.06, 0.78, 0.068, 0.115),
        oval_hole(-0.34, 0.56, 0.072, 0.110),
    ]
    build_extruded_plate("CastIronPlate_Base", plate_pts, Z_PLATE_BASE - 0.012, Z_PLATE_BASE + 0.012, bevel_w=0.004, holes_poly=cfx_holes, mat=mat_gold_plate, parent=interior)

    # Crisp angular radial struts (Yamaha V-Pro fan geometry)
    strut_defs = [
        ((-0.58, -0.44), (-0.66, 1.08), 0.028),
        ((-0.25, -0.44), (-0.34, 1.38), 0.030),
        ((0.10, -0.44), (0.14, 1.08), 0.028),
        ((0.40, -0.44), (0.34, 0.42), 0.024),
    ]
    for i, (p0, p1, w) in enumerate(strut_defs):
        add_cylinder(f"Plate_Strut_{i}", (p0[0], p0[1], Z_PLATE_BASE + 0.024), (p1[0], p1[1], Z_PLATE_BASE + 0.024), w * 0.62, w * 0.50, segs=8, mat=mat_gold_plate, parent=interior)

    add_box("Plate_Crossbar", (-0.06, -0.34, Z_PLATE_BASE + 0.025), (1.20, 0.068, 0.030), mat_gold_plate, parent=interior, bevel_w=0.004)
    add_3d_text(
        "Plate_Logo_CFX",
        "YAMAHA  ·  CFX",
        FONT_SANS_BOLD,
        size=0.042,
        extrude=0.0012,
        location=(-0.18, 0.25, Z_PLATE_BASE + 0.030),
        rotation=(0.0, 0.0, math.radians(-12)),
        mat=mat_ebony_satin,
        parent=interior,
        space_char=1.18,
    )

    # Pinblock + tuning pins
    add_box("Pinblock_Deck", (0.0, -0.58, Z_PLATE_BASE + 0.018), (1.32, 0.24, 0.022), mat_gold_plate, parent=interior, bevel_w=0.004)
    bm_pins = bmesh.new()
    for row in range(6):
        py = -0.665 + row * 0.026
        for col in range(31):
            px = -0.60 + col * 0.040 + (row % 2) * 0.014
            if not point_in_poly(px, py, inner_pts):
                continue
            bmesh.ops.create_cone(
                bm_pins,
                cap_ends=True,
                cap_tris=False,
                segments=8,
                radius1=0.0036,
                radius2=0.0036,
                depth=0.030,
                matrix=Matrix.Translation((px, py, Z_PLATE_BASE + 0.042)),
            )
    m_pins = bpy.data.meshes.new("TuningPins")
    bm_pins.to_mesh(m_pins)
    bm_pins.free()
    link_obj(bpy.data.objects.new("TuningPins", m_pins), parent=interior, mat=mat_nickel, smooth=True)

    # Curved wooden bridges + crimson rear hitch-pin felt
    bridge_treble = [(-0.46, 1.12), (-0.28, 0.76), (-0.06, 0.40), (0.16, 0.08), (0.40, -0.16), (0.58, -0.32)]
    for i in range(len(bridge_treble) - 1):
        p0, p1 = bridge_treble[i], bridge_treble[i + 1]
        add_cylinder(f"Bridge_Treble_{i}", (p0[0], p0[1], Z_PLATE_BASE + 0.024), (p1[0], p1[1], Z_PLATE_BASE + 0.024), 0.018, 0.018, segs=8, mat=mat_ebony_satin, parent=interior)
        add_cylinder(f"Felt_Tail_{i}", (p0[0] - 0.03, p0[1] + 0.14, Z_STRINGS - 0.005), (p1[0] - 0.03, p1[1] + 0.14, Z_STRINGS - 0.005), 0.007, 0.007, segs=8, mat=mat_felt_red, parent=interior)

    # Treble steel strings fanning safely inside rim perimeter
    safe_string_poly = inset_polygon(outer_pts, RIM_THICK + 0.048)
    bm_steel = bmesh.new()
    for i in range(58):
        t = i / 57.0
        sx0 = -0.36 + t * 0.96
        sy0 = -0.50
        sx1 = -0.40 + t * 0.98
        max_safe_y = max_y_at_x(safe_string_poly, sx1)
        if not max_safe_y or max_safe_y <= sy0 + 0.14:
            continue
        if sx1 < -0.16:
            sy1 = min(1.29, max_safe_y - 0.025)
        elif sx1 < 0.18:
            sy1 = min(1.22, max_safe_y - 0.035)
        else:
            sy1 = min(max_safe_y - 0.045, 1.10 - (sx1 - 0.18) * 2.40)
        if sy1 <= sy0 + 0.14 or not point_in_poly(sx1, sy1, safe_string_poly):
            continue
        v0 = Vector((sx0, sy0, Z_STRINGS))
        v1 = Vector((sx1, sy1, Z_STRINGS))
        d = v1 - v0
        q = Vector((0, 0, 1)).rotation_difference(d.normalized())
        mat_s = Matrix.Translation((v0 + v1) * 0.5) @ q.to_matrix().to_4x4()
        bmesh.ops.create_cone(bm_steel, cap_ends=False, segments=4, radius1=0.0014, radius2=0.0014, depth=d.length, matrix=mat_s)
    m_steel = bpy.data.meshes.new("Strings_Treble_Steel")
    bm_steel.to_mesh(m_steel)
    bm_steel.free()
    link_obj(bpy.data.objects.new("Strings_Treble_Steel", m_steel), parent=interior, mat=mat_steel, smooth=True)

    # Overstrung copper bass strings
    bm_copper = bmesh.new()
    for i in range(28):
        t = i / 27.0
        bx0 = -0.66 + t * 0.30
        by0 = -0.49
        bx1 = -0.20 + t * 0.36
        max_safe_y = max_y_at_x(safe_string_poly, bx1)
        by1 = min(1.24 - t * 0.38, (max_safe_y - 0.035) if max_safe_y else 0.6)
        if by1 <= by0 + 0.16 or not point_in_poly(bx1, by1, safe_string_poly):
            continue
        v0 = Vector((bx0, by0, Z_BASS_STRINGS))
        v1 = Vector((bx1, by1, Z_BASS_STRINGS))
        d = v1 - v0
        q = Vector((0, 0, 1)).rotation_difference(d.normalized())
        mat_b = Matrix.Translation((v0 + v1) * 0.5) @ q.to_matrix().to_4x4()
        r = 0.0029 - t * 0.0010
        bmesh.ops.create_cone(bm_copper, cap_ends=False, segments=5, radius1=r, radius2=r, depth=d.length, matrix=mat_b)
    m_copper = bpy.data.meshes.new("Strings_Bass_Copper")
    bm_copper.to_mesh(m_copper)
    bm_copper.free()
    link_obj(bpy.data.objects.new("Strings_Bass_Copper", m_copper), parent=interior, mat=mat_copper, smooth=True)

    # Visible white wool felt hammer heads aligned cleanly under the strike line!
    bm_ham = bmesh.new()
    for i in range(52):
        t = i / 51.0
        hx = -0.58 + t * 1.16
        hy = -0.43 + t * 0.03
        bmesh.ops.create_cube(
            bm_ham,
            size=1.0,
            matrix=Matrix.Translation((hx, hy, Z_STRINGS - 0.022)) @ Matrix.Diagonal((0.014, 0.030, 0.024, 1.0)),
        )
    m_ham = bpy.data.meshes.new("Hammers_Felt_White")
    bm_ham.to_mesh(m_ham)
    bm_ham.free()
    link_obj(bpy.data.objects.new("Hammers_Felt_White", m_ham), parent=interior, mat=mat_felt_white, smooth=True)

    # Satin ebony dampers + crimson felt rail
    bm_damp = bmesh.new()
    for i in range(44):
        t = i / 43.0
        dx = -0.58 + t * 0.98
        dy = -0.37 + t * 0.04
        bmesh.ops.create_cube(
            bm_damp,
            size=1.0,
            matrix=Matrix.Translation((dx, dy, Z_STRINGS + 0.022)) @ Matrix.Diagonal((0.015, 0.072, 0.020, 1.0)),
        )
    m_damp = bpy.data.meshes.new("Dampers")
    bm_damp.to_mesh(m_damp)
    bm_damp.free()
    link_obj(bpy.data.objects.new("Dampers", m_damp), parent=interior, mat=mat_ebony_satin, smooth=False)

    add_box("Damper_FeltRail", (-0.09, -0.41, Z_STRINGS + 0.012), (1.04, 0.016, 0.012), mat_felt_red, parent=interior, rot=(0, 0, 0.04), bevel_w=0.002)
    add_cylinder("Lid_Socket_Brass", (0.700, -0.300, Z_RIM_TOP - 0.006), (0.700, -0.300, Z_RIM_TOP + 0.009), 0.022, 0.020, segs=20, mat=mat_bronze, parent=interior)


def build_cfx_lid_and_matte_prop(outer_pts, mat_ebony_gloss, mat_ebony_matte, mat_bronze, mat_felt_red, parent):
    """
    Signature Yamaha CFX concert lid: high-gloss ebony top panel paired with
    non-reflective matte-satin inner underside plate & matte stage prop stick!
    """
    lid_outer = inset_polygon(outer_pts, -0.012)
    lid_pivot = bpy.data.objects.new("Lid_Pivot", None)
    lid_pivot.location = (-HALF_W, 0.0, Z_RIM_TOP)
    lid_pivot.rotation_euler = (0.0, -math.radians(LID_OPEN_DEG), 0.0)
    link_obj(lid_pivot, parent=parent)

    lid_local = [(x + HALF_W, y) for (x, y) in lid_outer]
    main_pts = [(x, y) for (x, y) in lid_local if y >= -0.58]

    # Matte anti-glare inner underside layer (facing downward into strings/stage lights!)
    build_extruded_plate("Lid_Inner_Matte", main_pts, 0.0, LID_THICK * 0.40, bevel_w=0.0012, mat=mat_ebony_matte, parent=lid_pivot, smooth=True)
    # High-gloss ebony exterior upper lid layer (crisp sharp architectural edge!)
    build_extruded_plate("Lid_Main_Gloss", main_pts, LID_THICK * 0.38, LID_THICK, bevel_w=0.0014, mat=mat_ebony_gloss, parent=lid_pivot, smooth=True)

    # Folded front flap
    flap_pts = [(0.02, -0.57), (1.575, -0.57), (1.575, -0.32), (1.545, -0.23), (0.02, -0.23)]
    build_extruded_plate("Lid_FrontFlap_Folded", flap_pts, LID_THICK + 0.002, LID_THICK * 1.9, bevel_w=0.0014, mat=mat_ebony_gloss, parent=lid_pivot, smooth=True)

    for hx in (0.30, 0.80, 1.32):
        add_cylinder(f"Lid_FlapHinge_{hx:.2f}", (hx - 0.045, -0.575, LID_THICK + 0.001), (hx + 0.045, -0.575, LID_THICK + 0.001), 0.0065, 0.0065, segs=12, mat=mat_bronze, parent=lid_pivot)
    for hy in (-0.52, -0.02, 0.48, 0.94):
        add_cylinder(f"Lid_BassHinge_{hy:.2f}", (-HALF_W - 0.012, hy - 0.048, Z_RIM_TOP), (-HALF_W - 0.012, hy + 0.048, Z_RIM_TOP), 0.0085, 0.0085, segs=16, mat=mat_bronze, parent=parent)

    # Exact-fit matte anti-glare concert prop stick
    socket_world = Vector((0.700, -0.300, Z_RIM_TOP + 0.004))
    dx_local = 1.46
    rad = math.radians(LID_OPEN_DEG)
    contact_world = Vector((
        -HALF_W + dx_local * math.cos(rad),
        -0.300,
        Z_RIM_TOP + dx_local * math.sin(rad) + 0.002,
    ))
    add_cylinder("Lid_PropStick_Matte", socket_world, contact_world, 0.0115, 0.014, segs=16, mat=mat_ebony_matte, parent=parent)
    stick_dir = (contact_world - socket_world).normalized()
    add_cylinder("Lid_PropStick_TipBot", socket_world, socket_world + stick_dir * 0.032, 0.0128, 0.0128, segs=16, mat=mat_bronze, parent=parent)
    add_cylinder("Lid_PropStick_TipTop", contact_world - stick_dir * 0.032, contact_world, 0.015, 0.015, segs=16, mat=mat_bronze, parent=parent)
    add_cylinder("Lid_UnderCup", (dx_local, -0.300, -0.010), (dx_local, -0.300, 0.002), 0.022, 0.020, segs=16, mat=mat_bronze, parent=lid_pivot)
    add_cylinder("Lid_UnderFelt", (dx_local, -0.300, -0.012), (dx_local, -0.300, -0.009), 0.018, 0.018, segs=16, mat=mat_felt_red, parent=lid_pivot)


def build_cfx_side_logos(mat_bronze, parent):
    """Add authentic bronze-gold YAMAHA logos on BOTH treble & bass sides of the CFX rim."""
    # Bass straight spine (-X side, facing -X outward!)
    add_3d_text(
        "Rim_Logo_Yamaha_Bass",
        "YAMAHA",
        FONT_SANS_BOLD,
        size=0.072,
        extrude=0.0012,
        location=(-HALF_W - 0.003, 0.24, (Z_RIM_BOT + Z_RIM_TOP) * 0.5 + 0.02),
        rotation=(math.pi * 0.5, 0.0, -math.pi * 0.5),
        mat=mat_bronze,
        parent=parent,
        space_char=1.34,
    )
    # Treble straight cheek (+X side, facing +X outward!)
    add_3d_text(
        "Rim_Logo_Yamaha_Treble",
        "YAMAHA",
        FONT_SANS_BOLD,
        size=0.064,
        extrude=0.0012,
        location=(HALF_W + 0.003, -0.60, (Z_RIM_BOT + Z_RIM_TOP) * 0.5 + 0.02),
        rotation=(math.pi * 0.5, 0.0, math.pi * 0.5),
        mat=mat_bronze,
        parent=parent,
        space_char=1.30,
    )


def build_cfx_under_bracing(outer_pts, mat_spruce, mat_ebony_satin, parent):
    bottom_pts = inset_polygon(outer_pts, RIM_THICK - 0.010)
    build_extruded_plate("UnderCase_Bottom", bottom_pts, Z_RIM_BOT + 0.012, Z_RIM_BOT + 0.048, bevel_w=0.002, mat=mat_ebony_satin, parent=parent, smooth=False)
    braces = [
        ((-0.52, -0.45), (-0.56, 1.18)),
        ((-0.26, -0.45), (-0.28, 1.34)),
        ((0.04, -0.45), (0.02, 1.08)),
        ((0.30, -0.45), (0.18, 0.58)),
        ((0.54, -0.45), (0.38, 0.16)),
    ]
    for i, (p0, p1) in enumerate(braces):
        add_cylinder(f"UnderBrace_{i}", (p0[0], p0[1], Z_RIM_BOT + 0.014), (p1[0], p1[1], Z_RIM_BOT + 0.014), 0.036, 0.032, segs=4, mat=mat_spruce, parent=parent)


def build_yamaha_concert_bench(center_x, center_y, mat_ebony_gloss, mat_smooth_leather, mat_bronze, mat_steel, parent):
    """
    Modern sleek Yamaha Concert Artist Bench:
      - Smooth non-tufted crowned black calfskin cushion (distinct from Steinway diamond tufting!)
      - Crisp straight tapered square ebony legs with subtle brushed bronze bottom ferrules
      - Slim architectural apron & modern cylindrical height-adjustment side dials
    """
    bench = bpy.data.objects.new("Yamaha_Concert_Bench", None)
    bench.location = (center_x, center_y, 0.0)
    link_obj(bench, parent=parent)

    bw = 0.580   # slightly wider modern concert seat
    bd = 0.405
    z_apron_bot = 0.320
    z_apron_top = 0.398
    z_cush_base = 0.415
    z_cush_top = 0.495

    lx = bw * 0.5 - 0.034
    ly = bd * 0.5 - 0.034
    for idx, (sx, sy) in enumerate(((-1, -1), (1, -1), (-1, 1), (1, 1))):
        px, py = sx * lx, sy * ly
        mesh = bpy.data.meshes.new(f"Bench_Leg_{idx}")
        bm = bmesh.new()
        rings = [
            (0.016, 0.016, 0.003),
            (0.045, 0.0175, 0.003),
            (0.260, 0.026, 0.004),
            (z_apron_bot + 0.020, 0.0285, 0.004),
        ]
        rv = []
        for z, hw, ch in rings:
            c = hw - ch
            pts = [(-c, -hw), (c, -hw), (hw, -c), (hw, c), (c, hw), (-c, hw), (-hw, c), (-hw, -c)]
            rv.append([bm.verts.new((px + qx, py + qy, z)) for (qx, qy) in pts])
        for ri in range(len(rv) - 1):
            r0, r1 = rv[ri], rv[ri + 1]
            for i in range(8):
                j = (i + 1) % 8
                bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
        bm.faces.new(rv[0])
        bm.faces.new(list(reversed(rv[-1])))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bmesh.ops.bevel(bm, geom=[e for e in bm.edges if e.calc_face_angle(0.0) > 0.7], offset=0.0018, segments=1, affect='EDGES', clamp_overlap=True)
        bm.to_mesh(mesh)
        bm.free()
        set_box_uvs(mesh, 2.0)
        link_obj(bpy.data.objects.new(f"Bench_Leg_{idx}", mesh), parent=bench, mat=mat_ebony_gloss, smooth=False)
        add_box(f"Bench_Glide_{idx}", (px, py, 0.008), (0.032, 0.032, 0.016), mat_bronze, parent=bench, bevel_w=0.002)

    # Clean architectural apron box + recessed steel lift mechanism
    add_box("Bench_Apron", (0, 0, (z_apron_bot + z_apron_top) * 0.5), (bw, bd, z_apron_top - z_apron_bot), mat_ebony_gloss, parent=bench, bevel_w=0.0014)
    add_box("Bench_LiftCore", (0, 0, (z_apron_top + z_cush_base) * 0.5), (bw - 0.075, bd - 0.075, 0.020), mat_steel, parent=bench, bevel_w=0.0008)
    add_box("Bench_SeatFrame", (0, 0, (z_cush_base - 0.008)), (bw + 0.004, bd + 0.004, 0.020), mat_ebony_gloss, parent=bench, bevel_w=0.0012)

    # Modern low-profile cylindrical adjustment dials with bronze ring accent
    z_knob = (z_apron_bot + z_apron_top) * 0.5
    for side in (-1, 1):
        xf = side * (bw * 0.5)
        add_cylinder(f"Bench_DialCollar_{side}", (xf, 0, z_knob), (xf + side * 0.008, 0, z_knob), 0.020, 0.019, segs=24, mat=mat_bronze, parent=bench)
        add_cylinder(f"Bench_DialBody_{side}", (xf + side * 0.008, 0, z_knob), (xf + side * 0.030, 0, z_knob), 0.026, 0.025, segs=28, mat=mat_ebony_gloss, parent=bench)
        add_cylinder(f"Bench_DialCap_{side}", (xf + side * 0.029, 0, z_knob), (xf + side * 0.032, 0, z_knob), 0.018, 0.018, segs=24, mat=mat_bronze, parent=bench)

    # Smooth gently crowned modern padded leather seat (zero button tufting!)
    cw = bw + 0.012
    cd = bd + 0.012
    nx, ny = 28, 22
    mesh_c = bpy.data.meshes.new("Bench_Leather_Smooth")
    bm_c = bmesh.new()
    top_grid = []
    for iy in range(ny + 1):
        vy = -cd * 0.5 + cd * (iy / ny)
        row = []
        for ix in range(nx + 1):
            vx = -cw * 0.5 + cw * (ix / nx)
            rx = max(0.0, abs(vx) - (cw * 0.5 - 0.028))
            ry = max(0.0, abs(vy) - (cd * 0.5 - 0.028))
            if rx > 0 and ry > 0:
                ang = math.atan2(ry, rx)
                vx = math.copysign(cw * 0.5 - 0.028 + 0.028 * math.cos(ang), vx)
                vy = math.copysign(cd * 0.5 - 0.028 + 0.028 * math.sin(ang), vy)
            ux = min(1.0, abs(vx) / (cw * 0.5))
            uy = min(1.0, abs(vy) / (cd * 0.5))
            edge = (1.0 - ux**4.5) * (1.0 - uy**4.5)
            dome = 0.016 * (1.0 - 0.45 * (ux**2 + uy**2) * 0.5)
            vz = z_cush_base + max(0.008, (z_cush_top - z_cush_base - 0.012) * edge + dome * max(0.0, edge))
            row.append(bm_c.verts.new((vx, vy, vz)))
        top_grid.append(row)
    for iy in range(ny):
        for ix in range(nx):
            bm_c.faces.new((top_grid[iy][ix], top_grid[iy][ix + 1], top_grid[iy + 1][ix + 1], top_grid[iy + 1][ix]))
    perim_top = (
        [top_grid[0][ix] for ix in range(nx)]
        + [top_grid[iy][nx] for iy in range(ny)]
        + [top_grid[ny][ix] for ix in range(nx, 0, -1)]
        + [top_grid[iy][0] for iy in range(ny, 0, -1)]
    )
    perim_bot = [bm_c.verts.new((v.co.x, v.co.y, z_cush_base)) for v in perim_top]
    m_p = len(perim_top)
    for i in range(m_p):
        j = (i + 1) % m_p
        bm_c.faces.new((perim_bot[i], perim_bot[j], perim_top[j], perim_top[i]))
    bm_c.faces.new(list(reversed(perim_bot)))
    bmesh.ops.recalc_face_normals(bm_c, faces=bm_c.faces)
    bm_c.to_mesh(mesh_c)
    bm_c.free()
    set_box_uvs(mesh_c, 2.0)
    link_obj(bpy.data.objects.new("Bench_Leather_Smooth", mesh_c), parent=bench, mat=mat_smooth_leather, smooth=True)


# ---------------------------------------------------------------------------
# Main build & GLB export
# ---------------------------------------------------------------------------
def main():
    clear_scene()

    spruce_tex = os.path.join(TEX_DIR, "cfx_spruce.png")
    plate_tex = os.path.join(TEX_DIR, "cfx_plate.png")
    leather_tex = os.path.join(TEX_DIR, "cfx_bench_leather.png")
    make_cfx_spruce_texture(spruce_tex, 512)
    make_cfx_plate_texture(plate_tex, 512)
    make_smooth_leather_texture(leather_tex, 512)

    # Curated Yamaha CFX PBR materials (names aligned with PianoModel.tsx tuning!)
    mat_ebony_gloss = make_pbr_mat("Piano_Ebony_Gloss", (0.012, 0.012, 0.015), metallic=0.04, roughness=0.075, clearcoat=1.0, clearcoat_rough=0.035)
    mat_ebony_matte = make_pbr_mat("Piano_Ebony_MatteLid", (0.024, 0.024, 0.027), metallic=0.0, roughness=0.68)
    mat_ebony_satin = make_pbr_mat("Piano_Ebony_Satin", (0.026, 0.025, 0.027), metallic=0.0, roughness=0.46)
    mat_smooth_leather = make_pbr_mat("Bench_Leather_Black", (0.044, 0.044, 0.048), metallic=0.0, roughness=0.42, clearcoat=0.14, clearcoat_rough=0.40, tex_path=leather_tex)
    mat_ivorite = make_pbr_mat("Piano_Key_Ivory", (0.94, 0.92, 0.87), metallic=0.0, roughness=0.22, clearcoat=0.38, clearcoat_rough=0.16)
    mat_bronze = make_pbr_mat("Piano_Brass_Bronze", (0.76, 0.58, 0.30), metallic=0.95, roughness=0.21)
    mat_gold_plate = make_pbr_mat("Piano_Plate_GoldBronze", (0.79, 0.63, 0.34), metallic=0.82, roughness=0.32, tex_path=plate_tex)
    mat_spruce = make_pbr_mat("Piano_Soundboard_Spruce", (0.86, 0.68, 0.40), metallic=0.0, roughness=0.44, clearcoat=0.24, clearcoat_rough=0.26, tex_path=spruce_tex)
    mat_steel = make_pbr_mat("Piano_Strings_Steel", (0.84, 0.85, 0.88), metallic=0.98, roughness=0.18)
    mat_copper = make_pbr_mat("Piano_Strings_Copper", (0.80, 0.47, 0.29), metallic=0.96, roughness=0.25)
    mat_nickel = make_pbr_mat("Piano_TuningPins_Nickel", (0.78, 0.79, 0.82), metallic=0.95, roughness=0.24)
    mat_felt_red = make_pbr_mat("Piano_Felt_Crimson", (0.46, 0.035, 0.048), metallic=0.0, roughness=0.94)
    mat_felt_white = make_pbr_mat("Piano_Hammer_Felt", (0.90, 0.87, 0.81), metallic=0.0, roughness=0.92)
    mat_dark_iron = make_pbr_mat("Piano_Iron_Matte", (0.10, 0.10, 0.11), metallic=0.65, roughness=0.58)

    root = bpy.data.objects.new("Yamaha_CFX", None)
    link_obj(root)

    outer_pts = get_cfx_outer_rim_points()
    inner_pts = inset_polygon(outer_pts, RIM_THICK)

    # 1. Outer bent rim case (razor-crisp architectural edge profile)
    build_extruded_ring("Case_Rim_Shell", outer_pts, inner_pts, Z_RIM_BOT, Z_RIM_TOP, bevel_w=0.0020, mat=mat_ebony_gloss, parent=root)

    # 2. Under-case spruce bracing
    build_cfx_under_bracing(outer_pts, mat_spruce, mat_ebony_satin, parent=root)

    # 3. Interior spruce soundboard, V-Pro gold harp, strings, pins, hammers & dampers
    build_cfx_interior_harp(outer_pts, inner_pts, mat_spruce, mat_gold_plate, mat_ebony_satin, mat_steel, mat_copper, mat_nickel, mat_felt_red, mat_felt_white, mat_bronze, parent=root)

    # 4. 88-key Ivorite/ebony keyboard, flat cheek arms & bronze YAMAHA fallboard logo
    build_cfx_keyboard_88(mat_ivorite, mat_ebony_satin, mat_ebony_gloss, mat_felt_red, mat_bronze, parent=root)

    # 5. Signature Yamaha CFX perforated rectangular concert music desk
    build_cfx_perforated_music_desk(mat_ebony_gloss, mat_ebony_matte, mat_bronze, parent=root)

    # 6. Gloss exterior lid + matte anti-glare inner lid & matte prop stick
    build_cfx_lid_and_matte_prop(outer_pts, mat_ebony_gloss, mat_ebony_matte, mat_bronze, mat_felt_red, parent=root)

    # 7. Bronze YAMAHA logos on both bass and treble sides of the rim
    build_cfx_side_logos(mat_bronze, parent=root)

    # 8. Three modern unadorned square-tapered legs + locking brass casters (flush Z = 0)
    build_cfx_leg_with_locking_caster("Leg_Bass_Front", -0.635, -0.840, mat_ebony_gloss, mat_ebony_matte, mat_bronze, mat_dark_iron, parent=root)
    build_cfx_leg_with_locking_caster("Leg_Treble_Front", 0.635, -0.840, mat_ebony_gloss, mat_ebony_matte, mat_bronze, mat_dark_iron, parent=root)
    build_cfx_leg_with_locking_caster("Leg_Tail_Rear", -0.280, 1.250, mat_ebony_gloss, mat_ebony_matte, mat_bronze, mat_dark_iron, parent=root)

    # 9. Reinforced modern pedal lyre & 3 sculpted brass pedals
    build_cfx_lyre_and_pedals(mat_ebony_gloss, mat_bronze, mat_felt_red, parent=root)

    # 10. Sleek modern smooth-cushion Yamaha concert bench aligned cleanly to Middle C
    build_yamaha_concert_bench(-0.040, -1.695, mat_ebony_gloss, mat_smooth_leather, mat_bronze, mat_steel, parent=root)

    bpy.context.view_layer.update()
    total_verts = 0
    total_tris = 0
    min_co = Vector((1e9, 1e9, 1e9))
    max_co = Vector((-1e9, -1e9, -1e9))
    mesh_objs = [o for o in bpy.data.objects if o.type == "MESH"]
    for o in mesh_objs:
        total_verts += len(o.data.vertices)
        for p in o.data.polygons:
            total_tris += max(1, len(p.vertices) - 2)
        for corner in o.bound_box:
            wc = o.matrix_world @ Vector(corner)
            min_co.x = min(min_co.x, wc.x)
            min_co.y = min(min_co.y, wc.y)
            min_co.z = min(min_co.z, wc.z)
            max_co.x = max(max_co.x, wc.x)
            max_co.y = max(max_co.y, wc.y)
            max_co.z = max(max_co.z, wc.z)

    root.location.z = -min_co.z
    root.location.y = 0.08
    bpy.context.view_layer.update()

    print("=== Yamaha CFX Concert Grand Built ===")
    print(f"Meshes: {len(mesh_objs)} | Vertices: {total_verts} | Triangles: {total_tris}")
    print(f"Bounds (m): W={max_co.x - min_co.x:.3f}, L={max_co.y - min_co.y:.3f}, H={max_co.z - min_co.z:.3f}")
    print(f"Raw Z range: [{min_co.z:.4f}, {max_co.z:.4f}] -> shifted to floor Z=0.0")

    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format='GLB',
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
    )
    size_mb = os.path.getsize(OUT_GLB) / (1024 * 1024)
    print(f"Exported: {OUT_GLB} ({size_mb:.2f} MB)")


if __name__ == "__main__":
    main()
