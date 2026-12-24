"""
Build a realistic Steinway & Sons Model D (D-274) concert grand piano in Blender 4.2
and export it as an optimized GLB to public/models/steinway-model-d.glb.

Coordinate system inside Blender (Z-up, 1 unit = 1 meter):
  - X: Bass (left) = -X, Treble (right) = +X
  - Y: Keyboard front = -Y, Tail rear = +Y
  - Z: Floor = 0.0, Up = +Z
When exported with glTF export_yup=True:
  - Three.js (X, Y, Z) = Blender (X, Z, -Y)
  - So keyboard faces +Z, bass straight side is -X, treble bentside curve is +X.

Run with:
  LD_LIBRARY_PATH=/tmp/blender/lib /tmp/blender/blender --background --python scripts/build_steinway_model_d.py
"""

import math
import os
import struct
import zlib
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

# ---------------------------------------------------------------------------
# Real Steinway & Sons Model D (D-274) dimensions (meters)
# ---------------------------------------------------------------------------
HALF_W = 0.780          # Total width = 1.56 m (61.75 in)
Y_KEYBED_FRONT = -1.240 # Front tip of keybed
Y_RIM_FRONT = -0.920    # Front edge of curved outer rim
Y_TAIL = 1.500          # Rear apex of tail (1.50 - (-1.24) = 2.74 m exact!)
RIM_THICK = 0.068       # Continuous bent maple rim thickness

Z_FLOOR = 0.0
Z_CASTER_R = 0.044      # Double-wheel brass concert caster (~88 mm dia)
Z_LEG_BOT = 0.128       # Top of caster fork socket
Z_RIM_BOT = 0.615       # Bottom edge of rim / under-rim clearance
Z_KEYBED_TOP = 0.684    # Flat keybed shelf beneath keys
Z_WHITE_TOP = 0.725     # Concert-standard floor to top of white keys
Z_BLACK_TOP = 0.738     # Raised ebony sharp keys
Z_RIM_TOP = 0.960       # Top edge of outer rim (closed lid = 0.988 m)
Z_SOUNDBOARD = 0.790    # Sitka spruce soundboard crown level
Z_PLATE_BASE = 0.818    # Gold cast-iron plate deck
Z_STRINGS = 0.862       # Treble steel string plane
Z_BASS_STRINGS = 0.880  # Overstrung copper bass string plane
LID_THICK = 0.026       # Concert lid thickness
LID_OPEN_DEG = 31.0     # Full-stick concert lid angle (hinged on bass -X side)

OUT_DIR = os.path.abspath("public/models")
OUT_GLB = os.path.join(OUT_DIR, "steinway-model-d.glb")
TEX_DIR = "/tmp/steinway_textures"
FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"
FONT_REG = "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf"

os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(TEX_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# Pure Python PNG texture generator (zero external Pillow dependency)
# ---------------------------------------------------------------------------
def write_png_rgb(path, width, height, pixels_rgb):
    """pixels_rgb: bytes of length width * height * 3 (top-to-bottom)."""
    def chunk(ctype, data):
        c = ctype + data
        return struct.pack(">I", len(data)) + c + struct.pack(">I", zlib.crc32(c) & 0xFFFFFFFF)

    raw = bytearray()
    stride = width * 3
    for y in range(height):
        raw.append(0)  # filter byte None
        raw.extend(pixels_rgb[y * stride:(y + 1) * stride])

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 6)) + chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)


def make_spruce_texture(path, size=512):
    """Generate a warm varnished Sitka spruce soundboard grain texture."""
    buf = bytearray(size * size * 3)
    for y in range(size):
        fy = y / size
        for x in range(size):
            fx = x / size
            # Fine vertical quartersawn spruce grain lines + subtle plank bands
            plank = math.floor(fx * 10.0)
            plank_shift = (math.sin(plank * 12.7) * 0.5 + 0.5) * 0.06
            fine = math.sin(fx * 260.0 + math.sin(fy * 6.0 + plank) * 2.2) * 0.5 + 0.5
            micro = math.sin(fx * 720.0 + math.cos(fy * 11.0) * 1.4) * 0.5 + 0.5
            medullary = math.sin(fy * 90.0 + plank * 3.1) * 0.5 + 0.5
            v = 0.65 * fine + 0.22 * micro + 0.13 * medullary
            # Rich warm amber Sitka spruce varnish
            r = int(max(0, min(255, (0.64 + 0.14 * v - plank_shift) * 255)))
            g = int(max(0, min(255, (0.44 + 0.11 * v - plank_shift * 0.8) * 255)))
            b = int(max(0, min(255, (0.20 + 0.06 * v - plank_shift * 0.5) * 255)))
            idx = (y * size + x) * 3
            buf[idx] = r
            buf[idx + 1] = g
            buf[idx + 2] = b
    write_png_rgb(path, size, size, buf)


def make_gold_cast_texture(path, size=512):
    """Rich Steinway antique bronze-gold metallic sand-cast micro-grain texture."""
    buf = bytearray(size * size * 3)
    for y in range(size):
        for x in range(size):
            # Deterministic hash noise for cast-iron grain
            n = math.sin(x * 12.9898 + y * 78.233) * 43758.5453
            h = n - math.floor(n)
            n2 = math.sin(x * 3.1 + y * 2.7) * 0.5 + 0.5
            v = 0.84 + 0.10 * h + 0.06 * n2
            r = int(max(0, min(255, 0.68 * v * 255)))
            g = int(max(0, min(255, 0.49 * v * 255)))
            b = int(max(0, min(255, 0.18 * v * 255)))
            idx = (y * size + x) * 3
            buf[idx] = r
            buf[idx + 1] = g
            buf[idx + 2] = b
    write_png_rgb(path, size, size, buf)


def make_leather_texture(path, size=512):
    """Subtle fine-grain black aniline leather texture for the tufted artist bench."""
    buf = bytearray(size * size * 3)
    for y in range(size):
        for x in range(size):
            n1 = math.sin(x * 0.72 + math.sin(y * 0.31) * 1.4) * math.cos(y * 0.68 + math.cos(x * 0.27) * 1.3)
            n2 = math.sin(x * 12.9898 + y * 78.233) * 43758.5453
            h = n2 - math.floor(n2)
            v = 0.052 + 0.015 * (n1 * 0.5 + 0.5) + 0.008 * h
            r = int(max(0, min(255, v * 255)))
            g = int(max(0, min(255, (v * 0.96) * 255)))
            b = int(max(0, min(255, (v * 0.93) * 255)))
            idx = (y * size + x) * 3
            buf[idx] = r
            buf[idx + 1] = g
            buf[idx + 2] = b
    write_png_rgb(path, size, size, buf)


# ---------------------------------------------------------------------------
# Mathematical Steinway Model D outer & inner rim contour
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


def get_outer_rim_points():
    """
    Returns counter-clockwise closed 2D polygon [(x, y), ...] matching the exact
    Steinway & Sons Model D concert grand silhouette:
      - Straight bass spine on -X (x = -0.780)
      - Wide rounded tail sweeping from (-0.78, +0.96) around apex (-0.30, +1.50)
      - Iconic concave-to-convex treble bentside S-curve on +X
      - Short straight treble cheek wall at x = +0.780
      - Flat front edge at y = -0.920
    """
    pts = []
    # Front edge: left-to-right (CCW order starts at front-left going right along front!)
    # Wait: verify winding! Front-left -> front-right -> treble up -> tail -> bass down = CCW!
    pts.append((-HALF_W, Y_RIM_FRONT))
    # Tiny rounded corner? Keep front clean and bevel 3D edges later
    pts.append((0.0, Y_RIM_FRONT))
    pts.append((HALF_W, Y_RIM_FRONT))

    # Straight treble cheek side
    pts.extend([
        (HALF_W, -0.76),
        (HALF_W, -0.58),
        (HALF_W, -0.44),
    ])

    # Convex treble shoulder -> curving smoothly inward to concave waist
    pts.extend(cubic_bezier(
        (HALF_W, -0.34),
        (HALF_W, -0.10),
        (0.68, 0.14),
        (0.45, 0.34),
        22,
    ))

    # Concave treble bentside sweeping toward tail
    pts.extend(cubic_bezier(
        (0.45, 0.34),
        (0.24, 0.52),
        (0.18, 0.78),
        (0.18, 1.02),
        24,
    ))

    # Rounded concert tail (right-tail -> rear apex at (-0.30, 1.50) -> straight bass side)
    pts.extend(cubic_bezier(
        (0.18, 1.02),
        (0.18, 1.33),
        (-0.04, Y_TAIL),
        (-0.30, Y_TAIL),
        24,
    ))
    pts.extend(cubic_bezier(
        (-0.30, Y_TAIL),
        (-0.56, Y_TAIL),
        (-HALF_W, 1.31),
        (-HALF_W, 1.00),
        24,
    ))

    # Straight bass spine returning down to front-left
    for i in range(1, 16):
        t = i / 16.0
        y = 1.00 * (1.0 - t) + Y_RIM_FRONT * t
        pts.append((-HALF_W, y))

    # Clean duplicate consecutive points
    cleaned = []
    for p in pts:
        if not cleaned or (math.hypot(p[0] - cleaned[-1][0], p[1] - cleaned[-1][1]) > 1e-4):
            cleaned.append(p)
    if math.hypot(cleaned[0][0] - cleaned[-1][0], cleaned[0][1] - cleaned[-1][1]) < 1e-4:
        cleaned.pop()
    return cleaned


def inset_polygon(pts, dist):
    """Offset a CCW 2D closed polygon inward by `dist` along averaged vertex normals."""
    n = len(pts)
    out = []
    for i in range(n):
        p_prev = pts[(i - 1) % n]
        p_curr = pts[i]
        p_next = pts[(i + 1) % n]

        e1x, e1y = p_curr[0] - p_prev[0], p_curr[1] - p_prev[1]
        l1 = math.hypot(e1x, e1y) or 1.0
        n1x, n1y = -e1y / l1, e1x / l1  # inward normal for CCW edge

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


def max_x_at_y(poly, y):
    """Find rightmost intersection X of polygon edges with horizontal line y."""
    xs = []
    n = len(poly)
    for i in range(n):
        x1, y1 = poly[i]
        x2, y2 = poly[(i + 1) % n]
        if (y1 <= y <= y2) or (y2 <= y <= y1):
            if abs(y2 - y1) > 1e-7:
                t = (y - y1) / (y2 - y1)
                xs.append(x1 + t * (x2 - x1))
    return max(xs) if xs else 0.0


def max_y_at_x(poly, x):
    """Find rearmost (largest Y) intersection of polygon edges with vertical line x."""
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
# Scene cleanup & Material Library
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


def apply_crisp_normals(obj, split_angle_deg=26.0):
    """Split vertex normals across sharp/beveled edges so flat lacquer panels stay optically flat while curves stay smooth."""
    if obj.type != "MESH" or not obj.data.polygons:
        return
    mod = obj.modifiers.new(name="EdgeSplit_Crisp", type='EDGE_SPLIT')
    mod.use_edge_angle = True
    mod.split_angle = math.radians(split_angle_deg)
    mod.use_edge_sharp = False


def link_obj(obj, parent=None, mat=None, smooth=True, crisp_edges=False, split_angle_deg=26.0):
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
    """Create a watertight hollow curved rim shell with crisp top/bottom bevel."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    n = len(outer_pts)

    # Outer & inner bottom/top vertex rings
    ob = [bm.verts.new((x, y, z_bot)) for (x, y) in outer_pts]
    ot = [bm.verts.new((x, y, z_top)) for (x, y) in outer_pts]
    ib = [bm.verts.new((x, y, z_bot)) for (x, y) in inner_pts]
    it = [bm.verts.new((x, y, z_top)) for (x, y) in inner_pts]

    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((ob[i], ob[j], ot[j], ot[i]))  # outer wall
        bm.faces.new((ib[j], ib[i], it[i], it[j]))  # inner wall
        bm.faces.new((ot[i], ot[j], it[j], it[i]))  # top rim face
        bm.faces.new((ib[i], ib[j], ob[j], ob[i]))  # bottom rim face

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel_w > 0:
        sharp_edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0.0) > 0.55]
        if sharp_edges:
            bmesh.ops.bevel(bm, geom=sharp_edges, offset=bevel_w, segments=1, affect='EDGES', clamp_overlap=True)
    bm.to_mesh(mesh)
    bm.free()
    set_box_uvs(mesh, 0.8)

    obj = bpy.data.objects.new(name, mesh)
    return link_obj(obj, parent=parent, mat=mat, smooth=True, crisp_edges=True, split_angle_deg=26.0)


def build_extruded_plate(name, poly_pts, z_bot, z_top, bevel_w=0.005, holes=None, mat=None, parent=None, smooth=True):
    """Build a solid extruded 2D polygon slab (optionally with circular acoustic holes)."""
    # Use a 2D curve fill so concave polygons + holes triangulate cleanly in Blender!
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

    if holes:
        for (hx, hy, hr) in holes:
            hs = curve.splines.new('POLY')
            segs = 24
            hs.points.add(segs - 1)
            for i in range(segs):
                a = 2.0 * math.pi * i / segs
                hs.points[i].co = (hx + hr * math.cos(a), hy - hr * math.sin(a), 0.0, 1.0)
            hs.use_cyclic_u = True

    temp = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(temp)
    depsgraph = bpy.context.evaluated_depsgraph_get()
    eval_obj = temp.evaluated_get(depsgraph)
    mesh = bpy.data.meshes.new_from_object(eval_obj)
    mesh.name = name + "_mesh"
    bpy.context.collection.objects.unlink(temp)
    bpy.data.objects.remove(temp)
    bpy.data.curves.remove(curve)

    # Shift vertices vertically to sit at [z_bot, z_top]
    # Curve extrude goes [-extrude-bevel, +extrude+bevel] -> center at (z_bot + z_top)/2
    z_mid = (z_bot + z_top) * 0.5
    for v in mesh.vertices:
        v.co.z += z_mid

    set_box_uvs(mesh, 0.65)
    obj = bpy.data.objects.new(name, mesh)
    return link_obj(obj, parent=parent, mat=mat, smooth=smooth, crisp_edges=smooth, split_angle_deg=26.0)


def add_box(name, center, size, mat, parent=None, rot=(0, 0, 0), bevel_w=0.0016):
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
    """Create a cylinder or tapered cone cleanly connecting exact 3D points p0 -> p1."""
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
    return link_obj(obj, parent=parent, mat=mat, smooth=True, crisp_edges=(segs >= 16), split_angle_deg=38.0)


def add_3d_text(name, body, font_path, size, extrude, location, rotation, mat, parent=None, space_char=1.08):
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
# Sub-assemblies
# ---------------------------------------------------------------------------
def build_leg_with_caster(name, x, y, mat_ebony, mat_brass, mat_dark_iron, parent):
    """Build a realistic tapered octagonal Steinway concert spade leg + brass double-wheel caster."""
    leg_group = bpy.data.objects.new(name, None)
    leg_group.location = (x, y, 0.0)
    link_obj(leg_group, parent=parent)

    # Top mounting pocket block flush under rim bottom (Z_RIM_BOT = 0.615)
    add_box(name + "_mount", (0, 0, Z_RIM_BOT - 0.032), (0.146, 0.146, 0.064), mat_ebony, parent=leg_group, bevel_w=0.0025)
    # Subtle brass trim collar right under mounting block
    add_box(name + "_top_trim", (0, 0, Z_RIM_BOT - 0.068), (0.130, 0.130, 0.010), mat_brass, parent=leg_group, bevel_w=0.0014)

    # Sculpted tapered octagonal spade shaft (Z = 0.180 to 0.545)
    mesh = bpy.data.meshes.new(name + "_shaft")
    bm = bmesh.new()
    rings = [
        (Z_RIM_BOT - 0.072, 0.066, 0.018),
        (Z_RIM_BOT - 0.115, 0.064, 0.016),
        (0.240, 0.042, 0.012),
        (0.205, 0.038, 0.010),
    ]
    ring_verts = []
    for z, hw, ch in rings:
        # Chamfered octagonal cross-section (distinct Steinway concert leg facet feel!)
        c = hw - ch
        pts = [
            (-c, -hw), (c, -hw), (hw, -c), (hw, c),
            (c, hw), (-c, hw), (-hw, c), (-hw, -c),
        ]
        ring_verts.append([bm.verts.new((px, py, z)) for (px, py) in pts])

    for ri in range(len(ring_verts) - 1):
        r0, r1 = ring_verts[ri], ring_verts[ri + 1]
        for i in range(8):
            j = (i + 1) % 8
            bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
    bm.faces.new(ring_verts[0])
    bm.faces.new(list(reversed(ring_verts[-1])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.bevel(bm, geom=[e for e in bm.edges if e.calc_face_angle(0.0) > 0.7], offset=0.003, segments=1, affect='EDGES', clamp_overlap=True)
    bm.to_mesh(mesh)
    bm.free()
    set_box_uvs(mesh, 1.5)
    shaft = bpy.data.objects.new(name + "_shaft", mesh)
    link_obj(shaft, parent=leg_group, mat=mat_ebony, smooth=False)

    # Turned brass neck & lower ferrule cap
    add_cylinder(name + "_neck_brass", (0, 0, 0.184), (0, 0, 0.206), 0.036, 0.034, segs=24, mat=mat_brass, parent=leg_group)
    add_cylinder(name + "_foot_ebony", (0, 0, 0.138), (0, 0, 0.184), 0.044, 0.038, segs=24, mat=mat_ebony, parent=leg_group)
    add_cylinder(name + "_ferrule_brass", (0, 0, 0.124), (0, 0, 0.142), 0.046, 0.046, segs=24, mat=mat_brass, parent=leg_group)

    # Heavy concert brass caster swivel plate & twin forks
    add_cylinder(name + "_swivel", (0, 0, 0.106), (0, 0, 0.124), 0.032, 0.036, segs=20, mat=mat_brass, parent=leg_group)
    add_box(name + "_fork_top", (0, 0.012, 0.098), (0.068, 0.048, 0.016), mat_brass, parent=leg_group, bevel_w=0.003)
    for sx in (-0.029, 0.0, 0.029):
        add_box(name + f"_fork_{sx:.2f}", (sx, 0.016, 0.068), (0.009, 0.038, 0.058), mat_brass, parent=leg_group, bevel_w=0.002)

    # Double brass concert wheels sitting flush on Z_FLOOR = 0.0!
    for sx in (-0.016, 0.016):
        add_cylinder(name + f"_wheel_{sx:.2f}", (sx - 0.009, 0.022, Z_CASTER_R), (sx + 0.009, 0.022, Z_CASTER_R), Z_CASTER_R, Z_CASTER_R, segs=28, mat=mat_brass, parent=leg_group)
        add_cylinder(name + f"_tire_{sx:.2f}", (sx - 0.0095, 0.022, Z_CASTER_R), (sx + 0.0095, 0.022, Z_CASTER_R), Z_CASTER_R * 0.72, Z_CASTER_R * 0.72, segs=20, mat=mat_dark_iron, parent=leg_group)

    # Steel axle pin
    add_cylinder(name + "_axle", (-0.036, 0.022, Z_CASTER_R), (0.036, 0.022, Z_CASTER_R), 0.006, 0.006, segs=12, mat=mat_dark_iron, parent=leg_group)


def build_lyre_and_pedals(mat_ebony, mat_brass, mat_felt_red, parent):
    """Build the iconic Steinway floor-standing brass-rod pedal lyre with 3 brass pedals."""
    lyre = bpy.data.objects.new("PedalLyre", None)
    lyre.location = (0.0, -0.78, 0.0)
    link_obj(lyre, parent=parent)

    # Top mounting block bolted beneath keybed
    add_box("Lyre_TopBlock", (0, 0, Z_RIM_BOT - 0.030), (0.310, 0.115, 0.060), mat_ebony, parent=lyre, bevel_w=0.0022)
    add_box("Lyre_TopBrass", (0, 0, Z_RIM_BOT - 0.062), (0.296, 0.102, 0.008), mat_brass, parent=lyre, bevel_w=0.0012)

    # Twin tapered ebonized pillars
    for side in (-1, 1):
        px = side * 0.115
        add_cylinder(f"Lyre_Pillar_{side}", (px, 0, 0.128), (px, 0, Z_RIM_BOT - 0.060), 0.017, 0.024, segs=12, mat=mat_ebony, parent=lyre)
        add_cylinder(f"Lyre_CollarTop_{side}", (px, 0, Z_RIM_BOT - 0.078), (px, 0, Z_RIM_BOT - 0.062), 0.026, 0.026, segs=16, mat=mat_brass, parent=lyre)
        add_cylinder(f"Lyre_CollarBot_{side}", (px, 0, 0.126), (px, 0, 0.146), 0.021, 0.020, segs=16, mat=mat_brass, parent=lyre)

    # Bottom pedal box housing + subtle felt foot buffer flush to floor
    add_box("Lyre_PedalBox", (0, 0, 0.088), (0.298, 0.108, 0.088), mat_ebony, parent=lyre, bevel_w=0.0022)
    add_box("Lyre_PedalBoxTrim", (0, -0.055, 0.088), (0.240, 0.006, 0.056), mat_brass, parent=lyre, bevel_w=0.001)
    # Center support foot touching floor
    add_cylinder("Lyre_FloorFoot", (0, 0.01, 0.002), (0, 0.01, 0.044), 0.026, 0.022, segs=16, mat=mat_ebony, parent=lyre)
    add_cylinder("Lyre_FloorPad", (0, 0.01, 0.000), (0, 0.01, 0.006), 0.028, 0.028, segs=16, mat=mat_felt_red, parent=lyre)

    # 3 vertical gleaming brass push-rods inside the lyre frame
    for idx, px in enumerate((-0.072, 0.0, 0.072)):
        add_cylinder(f"Lyre_Rod_{idx}", (px, 0.0, 0.128), (px, 0.0, Z_RIM_BOT - 0.058), 0.0055, 0.0055, segs=12, mat=mat_brass, parent=lyre)

    # Twin diagonal brace stays sloping cleanly up to the under-rim spruce beams
    for side in (-1, 1):
        p_bot = (side * 0.088, 0.050, 0.102)
        p_top = (side * 0.130, 0.520, Z_RIM_BOT - 0.010)
        add_cylinder(f"Lyre_Stay_{side}", p_bot, p_top, 0.009, 0.009, segs=12, mat=mat_ebony, parent=lyre)
        add_cylinder(f"Lyre_StayFerruleB_{side}", p_bot, (side * 0.092, 0.095, 0.148), 0.0115, 0.0115, segs=12, mat=mat_brass, parent=lyre)

    # 3 sculpted curved solid brass pedals (Una Corda, Sostenuto, Damper)
    for idx, px in enumerate((-0.078, 0.0, 0.078)):
        # Pedal stem projecting forward (-Y)
        add_box(f"Pedal_Arm_{idx}", (px, -0.095, 0.074), (0.018, 0.095, 0.013), mat_brass, parent=lyre, rot=(0.14, 0, 0), bevel_w=0.003)
        # Flared curved concert pedal tip
        add_cylinder(f"Pedal_Tip_{idx}", (px, -0.156, 0.064), (px, -0.156, 0.077), 0.025, 0.022, segs=20, mat=mat_brass, parent=lyre)
        add_box(f"Pedal_Neck_{idx}", (px, -0.138, 0.069), (0.024, 0.036, 0.012), mat_brass, parent=lyre, rot=(0.08, 0, 0), bevel_w=0.003)
        # Crimson felt bushing around pedal slot
        add_box(f"Pedal_Felt_{idx}", (px, -0.056, 0.082), (0.030, 0.008, 0.038), mat_felt_red, parent=lyre, bevel_w=0.001)


def build_keyboard_88(mat_ivory, mat_ebony_satin, mat_ebony_gloss, mat_felt_red, mat_brass, parent):
    """Build all 88 beveled concert keys (52 white + 36 black) merged into two clean meshes."""
    kb_group = bpy.data.objects.new("Keyboard_88", None)
    link_obj(kb_group, parent=parent)

    # Keybed base & keyslip (crisp architectural planes with precision lacquer bevels)
    add_box("Keybed_Slab", (0, -1.075, 0.652), (1.500, 0.340, 0.068), mat_ebony_gloss, parent=kb_group, bevel_w=0.0020)
    add_box("Keybed_FrontSlip", (0, -1.228, 0.700), (1.260, 0.022, 0.032), mat_ebony_gloss, parent=kb_group, bevel_w=0.0014)
    # Tiny brass keyhole escutcheon centered on keyslip
    add_cylinder("Keybed_LockPlate", (0, -1.240, 0.702), (0, -1.236, 0.702), 0.0085, 0.0085, segs=20, mat=mat_brass, parent=kb_group)

    # Authentic sculpted Steinway Model D cheek blocks:
    # flat vertical inner/outer side walls meeting a fluid compound-curved top sweep along a crisp lacquer bevel
    arm_sweep = cubic_bezier(
        (-1.235, 0.748),
        (-1.140, 0.768),
        (-1.028, 0.805),
        (-0.923, 0.948),
        14,
    )
    arm_profile = [(-1.235, 0.620)] + arm_sweep + [(-0.923, 0.948), (-0.923, 0.620)]
    for side in (-1, 1):
        cx = side * 0.698
        mesh_arm = bpy.data.meshes.new(f"CheekArm_{side}")
        bm_arm = bmesh.new()
        half_t = 0.082
        l_verts = [bm_arm.verts.new((cx - half_t, py, pz)) for (py, pz) in arm_profile]
        r_verts = [bm_arm.verts.new((cx + half_t, py, pz)) for (py, pz) in arm_profile]
        m = len(arm_profile)
        for k in range(m):
            kn = (k + 1) % m
            bm_arm.faces.new((l_verts[k], l_verts[kn], r_verts[kn], r_verts[k]))
        bm_arm.faces.new(list(reversed(l_verts)))
        bm_arm.faces.new(r_verts)
        bmesh.ops.recalc_face_normals(bm_arm, faces=bm_arm.faces)
        bmesh.ops.bevel(
            bm_arm,
            geom=[e for e in bm_arm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0.0) > 0.45],
            offset=0.0024,
            segments=1,
            affect='EDGES',
            clamp_overlap=True,
        )
        bm_arm.to_mesh(mesh_arm)
        bm_arm.free()
        set_box_uvs(mesh_arm, 1.0)
        link_obj(bpy.data.objects.new(f"CheekArm_{side}", mesh_arm), parent=kb_group, mat=mat_ebony_gloss, smooth=True, crisp_edges=True, split_angle_deg=26.0)
        # Inner crimson felt side cushion
        add_box(f"CheekFelt_{side}", (side * 0.616, -1.115, 0.718), (0.004, 0.160, 0.016), mat_felt_red, parent=kb_group, bevel_w=0.0)

    # Famous Steinway crimson wool keybed felt strip right under the fallboard
    add_box("Keybed_CrimsonFelt", (0, -1.046, 0.729), (1.230, 0.014, 0.010), mat_felt_red, parent=kb_group, bevel_w=0.001)

    # 88 keys: 52 white keys spanning X = [-0.612, +0.612]
    num_white = 52
    total_w = 1.224
    pitch = total_w / num_white
    wk_w = pitch - 0.0016
    wk_len = 0.150
    wk_h = 0.022
    wk_y = -1.135
    wk_z = Z_WHITE_TOP - wk_h * 0.5

    bm_white = bmesh.new()
    bm_black = bmesh.new()

    # Standard 88-key piano pattern starting on A0:
    # A0(0), B0(1), C1(2), D1(3), E1(4), F1(5), G1(6), A1(7), ...
    # Black key sits to the RIGHT of white index w if note in {A, C, D, F, G} and w < 51
    note_names = ["A", "B", "C", "D", "E", "F", "G"]
    has_sharp = {"A": True, "B": False, "C": True, "D": True, "E": False, "F": True, "G": True}

    for i in range(num_white):
        wx = -total_w * 0.5 + (i + 0.5) * pitch
        mat_xform = Matrix.Translation((wx, wk_y, wk_z)) @ Matrix.Diagonal((wk_w, wk_len, wk_h, 1.0))
        bmesh.ops.create_cube(bm_white, size=1.0, matrix=mat_xform)

        note = note_names[i % 7]
        if i < num_white - 1 and has_sharp[note]:
            bx = -total_w * 0.5 + (i + 1) * pitch
            # Slightly offset black keys inside groups for realism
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
            by = -1.106
            bz = Z_BLACK_TOP - bk_h * 0.5
            # Create slightly tapered ebony sharp key
            res = bmesh.ops.create_cube(
                bm_black,
                size=1.0,
                matrix=Matrix.Translation((bx, by, bz)) @ Matrix.Diagonal((bk_w, bk_len, bk_h, 1.0)),
            )
            for v in res["verts"]:
                if v.co.z > bz:
                    # Slight crown taper on top of black keys
                    v.co.x = bx + (v.co.x - bx) * 0.84
                    if v.co.y < by:
                        v.co.y += 0.009

    bmesh.ops.bevel(bm_white, geom=list(bm_white.edges), offset=0.0010, segments=1, affect='EDGES', clamp_overlap=True)
    bmesh.ops.bevel(bm_black, geom=list(bm_black.edges), offset=0.0011, segments=1, affect='EDGES', clamp_overlap=True)

    m_white = bpy.data.meshes.new("Keys_White_52")
    bm_white.to_mesh(m_white)
    bm_white.free()
    set_box_uvs(m_white, 2.0)
    link_obj(bpy.data.objects.new("Keys_White_52", m_white), parent=kb_group, mat=mat_ivory, smooth=False)

    m_black = bpy.data.meshes.new("Keys_Black_36")
    bm_black.to_mesh(m_black)
    bm_black.free()
    set_box_uvs(m_black, 2.0)
    link_obj(bpy.data.objects.new("Keys_Black_36", m_black), parent=kb_group, mat=mat_ebony_satin, smooth=False)

    # Open flat-faceted fallboard standing behind the keys with crisp gold STEINWAY & SONS lettering
    add_box("Fallboard_Panel", (0, -1.015, 0.808), (1.236, 0.028, 0.140), mat_ebony_gloss, parent=kb_group, rot=(-0.22, 0, 0), bevel_w=0.0020)
    add_box("Fallboard_TopLip", (0, -0.996, 0.878), (1.242, 0.036, 0.018), mat_ebony_gloss, parent=kb_group, bevel_w=0.0016)
    # Raised metallic gold serif wordmark on the front face of the fallboard!
    add_3d_text(
        "Fallboard_Logo_Steinway",
        "STEINWAY & SONS",
        FONT_BOLD,
        size=0.044,
        extrude=0.0008,
        location=(0.0, -1.031, 0.806),
        rotation=(math.radians(90 - 12.6), 0.0, 0.0),
        mat=mat_brass,
        parent=kb_group,
        space_char=1.18,
    )


def build_music_desk(mat_ebony_gloss, mat_brass, parent):
    """Build the refined open-frame Steinway Model D concert music desk."""
    desk = bpy.data.objects.new("MusicDesk", None)
    link_obj(desk, parent=parent)

    # Slide rail tracks inside front rim
    for side in (-1, 1):
        add_box(f"Desk_Rail_{side}", (side * 0.505, -0.77, 0.905), (0.024, 0.240, 0.018), mat_ebony_gloss, parent=desk, bevel_w=0.003)

    # Bottom music shelf ledge
    add_box("Desk_Ledge", (0, -0.855, 0.918), (1.030, 0.068, 0.016), mat_ebony_gloss, parent=desk, bevel_w=0.003)
    # Thin brass page-lip strip along front edge of shelf
    add_box("Desk_LedgeBrass", (0, -0.887, 0.927), (0.980, 0.006, 0.008), mat_brass, parent=desk, bevel_w=0.001)

    # Hinged angled filigree frame (tilted backward ~17 degrees)
    frame_pivot = bpy.data.objects.new("Desk_Frame", None)
    frame_pivot.location = (0, -0.835, 0.926)
    frame_pivot.rotation_euler = (-0.29, 0, 0)
    link_obj(frame_pivot, parent=desk)

    fw = 0.980
    fh = 0.275
    t = 0.014
    # Outer frame rails
    add_box("Desk_BottomBar", (0, 0, 0.016), (fw, t, 0.032), mat_ebony_gloss, parent=frame_pivot, bevel_w=0.003)
    add_box("Desk_TopBar", (0, 0, fh - 0.014), (fw - 0.04, t, 0.028), mat_ebony_gloss, parent=frame_pivot, bevel_w=0.003)
    for side in (-1, 1):
        add_box(f"Desk_SideBar_{side}", (side * (fw * 0.5 - 0.016), 0, fh * 0.5), (0.032, t, fh), mat_ebony_gloss, parent=frame_pivot, bevel_w=0.003)
        # Brass hinge knuckle connecting bottom rail to ledge
        add_cylinder(f"Desk_Hinge_{side}", (side * 0.34 - 0.022, -0.008, 0.002), (side * 0.34 + 0.022, -0.008, 0.002), 0.0055, 0.0055, segs=12, mat=mat_brass, parent=frame_pivot)

    # Refined vertical lattice bars (classic concert Steinway lyre motif!)
    for idx, bx in enumerate((-0.34, -0.22, -0.11, 0.0, 0.11, 0.22, 0.34)):
        add_box(f"Desk_Lattice_{idx}", (bx, 0, fh * 0.5), (0.020 if idx in (0, 3, 6) else 0.012, t * 0.78, fh - 0.05), mat_ebony_gloss, parent=frame_pivot, bevel_w=0.002)
    # Subtle brass filigree center medallion bar
    add_box("Desk_CenterCross", (0, 0, fh * 0.54), (fw - 0.08, t * 0.65, 0.014), mat_ebony_gloss, parent=frame_pivot, bevel_w=0.002)
    add_box("Desk_GoldRule", (0, -0.007, fh * 0.54), (0.24, 0.003, 0.005), mat_brass, parent=frame_pivot, bevel_w=0.001)

    # Rear prop strut holding the tilted desk frame solidly to the rear track bar
    add_cylinder("Desk_RearStrut_L", (-0.28, -0.78, 0.916), (-0.28, -0.79, 1.070), 0.0055, 0.0055, segs=10, mat=mat_brass, parent=desk)
    add_cylinder("Desk_RearStrut_R", (0.28, -0.78, 0.916), (0.28, -0.79, 1.070), 0.0055, 0.0055, segs=10, mat=mat_brass, parent=desk)


def build_interior_harp(outer_pts, inner_pts, mat_spruce, mat_gold_plate, mat_ebony_satin, mat_steel, mat_copper, mat_nickel, mat_felt_red, mat_brass, parent):
    """Build the iconic Steinway Model D interior: soundboard, gold cast-iron harp, strings, pins, bridges, dampers."""
    interior = bpy.data.objects.new("Interior_Harp", None)
    link_obj(interior, parent=parent)

    # 1. Sitka spruce soundboard (inset flush inside the rim!)
    sb_pts = inset_polygon(outer_pts, RIM_THICK - 0.004)
    build_extruded_plate("Soundboard_Spruce", sb_pts, Z_SOUNDBOARD - 0.016, Z_SOUNDBOARD, bevel_w=0.002, mat=mat_spruce, parent=interior, smooth=False)

    # 2. Gold cast-iron plate deck with 5 authentic acoustic porthole windows!
    plate_pts = inset_polygon(outer_pts, RIM_THICK + 0.022)
    acoustic_holes = [
        (-0.52, 0.94, 0.092),
        (-0.24, 1.18, 0.088),
        (-0.08, 0.84, 0.078),
        (-0.38, 0.56, 0.072),
        (0.08, 0.36, 0.068),
    ]
    build_extruded_plate("CastIronPlate_Base", plate_pts, Z_PLATE_BASE - 0.012, Z_PLATE_BASE + 0.012, bevel_w=0.004, holes=acoustic_holes, mat=mat_gold_plate, parent=interior)

    # Sculpted raised rings framing the 5 acoustic portholes
    for idx, (hx, hy, hr) in enumerate(acoustic_holes):
        mesh = bpy.data.meshes.new(f"Plate_HoleRing_{idx}")
        bm = bmesh.new()
        segs = 28
        for s in range(segs):
            a0 = 2.0 * math.pi * s / segs
            a1 = 2.0 * math.pi * (s + 1) / segs
            ri, ro = hr - 0.002, hr + 0.020
            z0, z1 = Z_PLATE_BASE + 0.008, Z_PLATE_BASE + 0.028
            v0 = bm.verts.new((hx + ri * math.cos(a0), hy + ri * math.sin(a0), z0))
            v1 = bm.verts.new((hx + ro * math.cos(a0), hy + ro * math.sin(a0), z0))
            v2 = bm.verts.new((hx + ro * math.cos(a1), hy + ro * math.sin(a1), z0))
            v3 = bm.verts.new((hx + ri * math.cos(a1), hy + ri * math.sin(a1), z0))
            v4 = bm.verts.new((hx + ri * math.cos(a0), hy + ri * math.sin(a0), z1))
            v5 = bm.verts.new((hx + ro * math.cos(a0), hy + ro * math.sin(a0), z1))
            v6 = bm.verts.new((hx + ro * math.cos(a1), hy + ro * math.sin(a1), z1))
            v7 = bm.verts.new((hx + ri * math.cos(a1), hy + ri * math.sin(a1), z1))
            bm.faces.new((v4, v5, v6, v7))
            bm.faces.new((v0, v1, v5, v4))
            bm.faces.new((v2, v3, v7, v6))
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(mesh)
        bm.free()
        link_obj(bpy.data.objects.new(f"Plate_HoleRing_{idx}", mesh), parent=interior, mat=mat_gold_plate, smooth=True, crisp_edges=True, split_angle_deg=26.0)

    # 3. Four signature raised radial structural struts across the gold harp
    strut_defs = [
        ((-0.56, -0.44), (-0.64, 1.05), 0.026),
        ((-0.24, -0.44), (-0.36, 1.34), 0.028),
        ((0.12, -0.44), (0.04, 1.06), 0.026),
        ((0.40, -0.44), (0.28, 0.34), 0.024),
    ]
    for i, (p0, p1, w) in enumerate(strut_defs):
        add_cylinder(
            f"Plate_Strut_{i}",
            (p0[0], p0[1], Z_PLATE_BASE + 0.022),
            (p1[0], p1[1], Z_PLATE_BASE + 0.022),
            w * 0.65,
            w * 0.55,
            segs=10,
            mat=mat_gold_plate,
            parent=interior,
        )

    # Crossbar beam + dark charcoal embossed MODEL D nameplate
    add_box("Plate_Crossbar", (-0.08, -0.34, Z_PLATE_BASE + 0.024), (1.16, 0.072, 0.032), mat_gold_plate, parent=interior, bevel_w=0.005)
    add_3d_text(
        "Plate_Logo_ModelD",
        "STEINWAY & SONS  ·  MODEL D",
        FONT_REG,
        size=0.036,
        extrude=0.001,
        location=(-0.18, 0.24, Z_PLATE_BASE + 0.030),
        rotation=(0.0, 0.0, math.radians(-14)),
        mat=mat_ebony_satin,
        parent=interior,
        space_char=1.10,
    )

    # 4. Pinblock (wrestplank) + ~180 gleaming nickel tuning pins (merged mesh)
    add_box("Pinblock_Deck", (0.0, -0.58, Z_PLATE_BASE + 0.018), (1.28, 0.24, 0.022), mat_gold_plate, parent=interior, bevel_w=0.004)
    bm_pins = bmesh.new()
    for row in range(6):
        py = -0.665 + row * 0.026
        for col in range(30):
            px = -0.58 + col * 0.040 + (row % 2) * 0.014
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

    # 5. Curved wooden bridges (treble + bass) sitting cleanly across soundboard
    bridge_treble = [(-0.46, 1.08), (-0.28, 0.72), (-0.08, 0.36), (0.14, 0.04), (0.38, -0.18), (0.56, -0.32)]
    for i in range(len(bridge_treble) - 1):
        p0, p1 = bridge_treble[i], bridge_treble[i + 1]
        add_cylinder(f"Bridge_Treble_{i}", (p0[0], p0[1], Z_PLATE_BASE + 0.024), (p1[0], p1[1], Z_PLATE_BASE + 0.024), 0.018, 0.018, segs=8, mat=mat_ebony_satin, parent=interior)

    # Crimson wool felt braid along rear hitch-pin rail & treble damper rail!
    for i in range(len(bridge_treble) - 1):
        p0, p1 = bridge_treble[i], bridge_treble[i + 1]
        add_cylinder(f"Felt_Tail_{i}", (p0[0] - 0.03, p0[1] + 0.14, Z_STRINGS - 0.005), (p1[0] - 0.03, p1[1] + 0.14, Z_STRINGS - 0.005), 0.007, 0.007, segs=8, mat=mat_felt_red, parent=interior)

    # 6. Bright steel treble strings fanning from pinblock back to hitch pins strictly inside rim!
    safe_string_poly = inset_polygon(outer_pts, RIM_THICK + 0.048)
    bm_steel = bmesh.new()
    for i in range(56):
        t = i / 55.0
        sx0 = -0.34 + t * 0.94
        sy0 = -0.50
        # Target strictly inside the curved rear/bentside rim perimeter (never poking through!)
        sx1 = -0.38 + t * 0.94
        max_safe_y = max_y_at_x(safe_string_poly, sx1)
        if not max_safe_y or max_safe_y <= sy0 + 0.14:
            continue
        if sx1 < -0.18:
            sy1 = min(1.26, max_safe_y - 0.025)
        elif sx1 < 0.12:
            sy1 = min(1.18, max_safe_y - 0.035)
        else:
            sy1 = min(max_safe_y - 0.045, 1.05 - (sx1 - 0.12) * 2.45)
        if sy1 <= sy0 + 0.14 or not point_in_poly(sx1, sy1, safe_string_poly):
            continue
        v0 = Vector((sx0, sy0, Z_STRINGS))
        v1 = Vector((sx1, sy1, Z_STRINGS))
        d = v1 - v0
        if d.length < 0.14:
            continue
        q = Vector((0, 0, 1)).rotation_difference(d.normalized())
        mat_s = Matrix.Translation((v0 + v1) * 0.5) @ q.to_matrix().to_4x4()
        bmesh.ops.create_cone(bm_steel, cap_ends=False, segments=4, radius1=0.0014, radius2=0.0014, depth=d.length, matrix=mat_s)

    m_steel = bpy.data.meshes.new("Strings_Treble_Steel")
    bm_steel.to_mesh(m_steel)
    bm_steel.free()
    link_obj(bpy.data.objects.new("Strings_Treble_Steel", m_steel), parent=interior, mat=mat_steel, smooth=True)

    # 7. Overstrung copper-wound bass strings crossing diagonally strictly inside rim!
    bm_copper = bmesh.new()
    for i in range(26):
        t = i / 25.0
        bx0 = -0.64 + t * 0.28
        by0 = -0.49
        bx1 = -0.22 + t * 0.32
        max_safe_y = max_y_at_x(safe_string_poly, bx1)
        by1 = min(1.22 - t * 0.38, (max_safe_y - 0.035) if max_safe_y else 0.6)
        if by1 <= by0 + 0.16 or not point_in_poly(bx1, by1, safe_string_poly):
            continue
        v0 = Vector((bx0, by0, Z_BASS_STRINGS))
        v1 = Vector((bx1, by1, Z_BASS_STRINGS))
        d = v1 - v0
        q = Vector((0, 0, 1)).rotation_difference(d.normalized())
        mat_b = Matrix.Translation((v0 + v1) * 0.5) @ q.to_matrix().to_4x4()
        r = 0.0028 - t * 0.0010
        bmesh.ops.create_cone(bm_copper, cap_ends=False, segments=5, radius1=r, radius2=r, depth=d.length, matrix=mat_b)

    m_copper = bpy.data.meshes.new("Strings_Bass_Copper")
    bm_copper.to_mesh(m_copper)
    bm_copper.free()
    link_obj(bpy.data.objects.new("Strings_Bass_Copper", m_copper), parent=interior, mat=mat_copper, smooth=True)

    # 8. Row of satin black felt dampers hovering just above the strike zone
    bm_damp = bmesh.new()
    for i in range(44):
        t = i / 43.0
        dx = -0.58 + t * 0.96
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

    # Subtle crimson felt strip running under damper rail
    add_box("Damper_FeltRail", (-0.10, -0.41, Z_STRINGS + 0.012), (1.02, 0.016, 0.012), mat_felt_red, parent=interior, rot=(0, 0, 0.04), bevel_w=0.002)

    # Brass rim bolts / inner lid prop socket cup on the treble rim shelf
    add_cylinder("Lid_Socket_Brass", (0.680, -0.320, Z_RIM_TOP - 0.006), (0.680, -0.320, Z_RIM_TOP + 0.009), 0.022, 0.020, segs=20, mat=mat_brass, parent=interior)


def build_lid_and_prop_stick(outer_pts, mat_ebony_gloss, mat_brass, mat_felt_red, parent):
    """
    Build the two-piece concert grand lid hinged on the bass straight edge (-HALF_W, Z_RIM_TOP)
    and propped cleanly at LID_OPEN_DEG by an angled wooden stick anchored EXACTLY between
    the treble rim brass socket cup and the underside contact cup on the raised lid!
    """
    # Split lid contour slightly overhanging outer rim (+14mm lip)
    lid_outer = inset_polygon(outer_pts, -0.014)

    # Hinge pivot right on the outer top edge of the straight bass spine
    lid_pivot = bpy.data.objects.new("Lid_Pivot", None)
    lid_pivot.location = (-HALF_W, 0.0, Z_RIM_TOP)
    lid_pivot.rotation_euler = (0.0, -math.radians(LID_OPEN_DEG), 0.0)
    link_obj(lid_pivot, parent=parent)

    # Shift polygon into pivot-local X coords (x + HALF_W)
    lid_local = [(x + HALF_W, y) for (x, y) in lid_outer]

    # Main lid panel (from front flap hinge line y = -0.58 back to tail y = +1.50)
    main_pts = []
    for (x, y) in lid_local:
        if y >= -0.58:
            main_pts.append((x, y))
    # Insert straight front fold seam endpoints cleanly
    build_extruded_plate("Lid_Main", main_pts, 0.0, LID_THICK, bevel_w=0.0022, mat=mat_ebony_gloss, parent=lid_pivot)

    # Folded-back concert front flap matching rim shoulder width cleanly (y = -0.57..-0.24)
    flap_pts = [(0.02, -0.57), (1.535, -0.57), (1.535, -0.34), (1.505, -0.25), (0.02, -0.25)]
    build_extruded_plate("Lid_FrontFlap_Folded", flap_pts, LID_THICK + 0.002, LID_THICK * 2.0, bevel_w=0.0020, mat=mat_ebony_gloss, parent=lid_pivot)

    # 3 slim brass piano hinges connecting front flap seam along y = -0.575
    for hx in (0.28, 0.78, 1.28):
        add_cylinder(f"Lid_FlapHinge_{hx:.2f}", (hx - 0.045, -0.575, LID_THICK + 0.001), (hx + 0.045, -0.575, LID_THICK + 0.001), 0.0065, 0.0065, segs=12, mat=mat_brass, parent=lid_pivot)

    # 4 heavy cylindrical brass bass-side cabinet hinges along the straight spine (world coords!)
    for hy in (-0.52, -0.02, 0.46, 0.90):
        add_cylinder(f"Lid_BassHinge_{hy:.2f}", (-HALF_W - 0.012, hy - 0.048, Z_RIM_TOP), (-HALF_W - 0.012, hy + 0.048, Z_RIM_TOP), 0.0085, 0.0085, segs=16, mat=mat_brass, parent=parent)

    # Compute exact world-space endpoint of the prop stick touching lid underside!
    socket_world = Vector((0.680, -0.320, Z_RIM_TOP + 0.004))
    # Contact point on lid underside in pivot-local coords (x ≈ 1.46, y = -0.32, z = 0)
    # Use slightly shorter dx so the stick leans elegantly outward toward the treble rim curve
    dx_local = 1.42
    rad = math.radians(LID_OPEN_DEG)
    # Remember Blender Ry(-rad): (x, y, 0) -> (x*cos, y, x*sin)
    contact_world = Vector((
        -HALF_W + dx_local * math.cos(rad),
        -0.320,
        Z_RIM_TOP + dx_local * math.sin(rad) + 0.002,
    ))

    # Tapered solid ebonized concert prop stick spanning EXACTLY socket -> lid underside
    add_cylinder("Lid_PropStick", socket_world, contact_world, 0.0115, 0.014, segs=16, mat=mat_ebony_gloss, parent=parent)
    # Brass ferrule tips at both ends of the prop stick
    stick_dir = (contact_world - socket_world).normalized()
    add_cylinder("Lid_PropStick_TipBot", socket_world, socket_world + stick_dir * 0.032, 0.0128, 0.0128, segs=16, mat=mat_brass, parent=parent)
    add_cylinder("Lid_PropStick_TipTop", contact_world - stick_dir * 0.032, contact_world, 0.015, 0.015, segs=16, mat=mat_brass, parent=parent)
    # Small brass cup mounted under the lid right at contact point
    add_cylinder("Lid_UnderCup", (dx_local, -0.320, -0.010), (dx_local, -0.320, 0.002), 0.022, 0.020, segs=16, mat=mat_brass, parent=lid_pivot)
    # Tiny crimson felt pad at lid contact cup
    add_cylinder("Lid_UnderFelt", (dx_local, -0.320, -0.012), (dx_local, -0.320, -0.009), 0.018, 0.018, segs=16, mat=mat_felt_red, parent=lid_pivot)


def build_under_bracing(outer_pts, mat_spruce, mat_ebony_satin, parent):
    """Add bottom solid-spruce beam shell visible underneath when looking up from low angles."""
    bottom_pts = inset_polygon(outer_pts, RIM_THICK - 0.010)
    build_extruded_plate("UnderCase_Bottom", bottom_pts, Z_RIM_BOT + 0.012, Z_RIM_BOT + 0.048, bevel_w=0.002, mat=mat_ebony_satin, parent=parent, smooth=False)

    # 5 iconic radiating solid Sitka spruce bottom braces underneath the belly!
    braces = [
        ((-0.50, -0.45), (-0.54, 1.15)),
        ((-0.26, -0.45), (-0.28, 1.32)),
        ((0.02, -0.45), (-0.02, 1.05)),
        ((0.28, -0.45), (0.14, 0.56)),
        ((0.52, -0.45), (0.36, 0.14)),
    ]
    for i, (p0, p1) in enumerate(braces):
        add_cylinder(f"UnderBrace_{i}", (p0[0], p0[1], Z_RIM_BOT + 0.014), (p1[0], p1[1], Z_RIM_BOT + 0.014), 0.036, 0.032, segs=4, mat=mat_spruce, parent=parent)


def build_artist_bench(center_x, center_y, mat_ebony_gloss, mat_leather, mat_brass, mat_steel, parent):
    """
    Build the official Steinway & Sons (Jansen-made) Concert Artist Bench:
      - Standard single artist bench dimensions: 54.6 cm (W) x 41.9 cm (D) x 49.5 cm (H, mid-range of 18"-21")
      - 4 tapered spade legs matching the Model D with subtle brass bottom glides (flush at Z = 0.0)
      - Beveled ebony hardwood apron box with recessed brushed-steel Micro-A-Just scissor lift hint
      - Twin side turned adjustment knobs with polished brass collars & end medallions
      - Crowned plush black leather cushion with sculpted 3D diamond tufting creases, 8 buttons & piping welt
    """
    bench = bpy.data.objects.new("Steinway_Artist_Bench", None)
    bench.location = (center_x, center_y, 0.0)
    link_obj(bench, parent=parent)

    bw = 0.546   # 21.5 in
    bd = 0.419   # 16.5 in
    z_apron_bot = 0.312
    z_apron_top = 0.398
    z_skirt_bot = 0.408
    z_cush_base = 0.422
    z_cush_top = 0.495  # exact 19.5 in ergonomic concert seat height (mid of 18"-21")

    # 1. Four tapered spade legs matching the piano's concert spade legs
    lx = bw * 0.5 - 0.034
    ly = bd * 0.5 - 0.034
    for idx, (sx, sy) in enumerate(((-1, -1), (1, -1), (-1, 1), (1, 1))):
        leg_name = f"Bench_Leg_{idx}"
        px, py = sx * lx, sy * ly
        mesh = bpy.data.meshes.new(leg_name)
        bm = bmesh.new()
        # Smoothly tapered square-chamfered spade leg from Z = 0.016 up to apron top
        rings = [
            (0.018, 0.0165, 0.004),
            (0.045, 0.0185, 0.005),
            (0.265, 0.0285, 0.007),
            (z_apron_bot + 0.022, 0.0310, 0.007),
        ]
        ring_verts = []
        for z, hw, ch in rings:
            c = hw - ch
            pts = [(-c, -hw), (c, -hw), (hw, -c), (hw, c), (c, hw), (-c, hw), (-hw, c), (-hw, -c)]
            ring_verts.append([bm.verts.new((px + qx, py + qy, z)) for (qx, qy) in pts])
        for ri in range(len(ring_verts) - 1):
            r0, r1 = ring_verts[ri], ring_verts[ri + 1]
            for i in range(8):
                j = (i + 1) % 8
                bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
        bm.faces.new(ring_verts[0])
        bm.faces.new(list(reversed(ring_verts[-1])))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bmesh.ops.bevel(bm, geom=[e for e in bm.edges if e.calc_face_angle(0.0) > 0.7], offset=0.0018, segments=1, affect='EDGES', clamp_overlap=True)
        bm.to_mesh(mesh)
        bm.free()
        set_box_uvs(mesh, 2.0)
        link_obj(bpy.data.objects.new(leg_name, mesh), parent=bench, mat=mat_ebony_gloss, smooth=False)

        # Subtle brass protective ferrule / floor glide sitting flush at Z = 0.0
        add_cylinder(f"Bench_Ferrule_{idx}", (px, py, 0.004), (px, py, 0.024), 0.0175, 0.0185, segs=16, mat=mat_brass, parent=bench)
        add_cylinder(f"Bench_Glide_{idx}", (px, py, 0.000), (px, py, 0.005), 0.0165, 0.0175, segs=16, mat=mat_brass, parent=bench)

    # 2. Lower ebony hardwood apron frame
    apron_h = z_apron_top - z_apron_bot
    add_box("Bench_Apron", (0, 0, (z_apron_bot + z_apron_top) * 0.5), (bw, bd, apron_h), mat_ebony_gloss, parent=bench, bevel_w=0.0020)
    # Recessed lower decorative step trim
    add_box("Bench_ApronLip", (0, 0, z_apron_bot + 0.006), (bw + 0.006, bd + 0.006, 0.012), mat_ebony_gloss, parent=bench, bevel_w=0.0014)

    # 3. Concealed recessed steel Micro-A-Just scissor lift hint inside the tiny gap
    add_box("Bench_LiftCore", (0, 0, (z_apron_top + z_skirt_bot) * 0.5), (bw - 0.070, bd - 0.070, 0.022), mat_steel, parent=bench, bevel_w=0.001)
    for side in (-1, 1):
        add_cylinder(f"Bench_ScissorA_{side}", (-0.11, side * 0.145, z_apron_top - 0.002), (0.11, side * 0.145, z_skirt_bot + 0.006), 0.0045, 0.0045, segs=8, mat=mat_steel, parent=bench)
        add_cylinder(f"Bench_ScissorB_{side}", (0.11, side * 0.145, z_apron_top - 0.002), (-0.11, side * 0.145, z_skirt_bot + 0.006), 0.0045, 0.0045, segs=8, mat=mat_steel, parent=bench)

    # 4. Twin side turned adjustment knobs (Jansen / Steinway classic style)
    z_knob = (z_apron_bot + z_apron_top) * 0.5 + 0.002
    for side in (-1, 1):
        x_face = side * (bw * 0.5)
        # Polished brass collar escutcheon flush against apron side
        add_cylinder(f"Bench_KnobCollar_{side}", (x_face - side * 0.002, 0, z_knob), (x_face + side * 0.008, 0, z_knob), 0.019, 0.017, segs=24, mat=mat_brass, parent=bench)
        # Steel shaft
        add_cylinder(f"Bench_KnobShaft_{side}", (x_face + side * 0.007, 0, z_knob), (x_face + side * 0.022, 0, z_knob), 0.0085, 0.0085, segs=16, mat=mat_steel, parent=bench)
        # Flared turned ebony wooden grip knob
        add_cylinder(f"Bench_KnobBody_{side}", (x_face + side * 0.020, 0, z_knob), (x_face + side * 0.044, 0, z_knob), 0.019, 0.027, segs=28, mat=mat_ebony_gloss, parent=bench)
        # Brass dome center endcap accent
        add_cylinder(f"Bench_KnobCap_{side}", (x_face + side * 0.043, 0, z_knob), (x_face + side * 0.047, 0, z_knob), 0.012, 0.009, segs=20, mat=mat_brass, parent=bench)

    # 5. Upper wooden seat base frame directly underneath cushion
    add_box("Bench_SeatFrame", (0, 0, (z_skirt_bot + z_cush_base) * 0.5), (bw + 0.002, bd + 0.002, z_cush_base - z_skirt_bot + 0.006), mat_ebony_gloss, parent=bench, bevel_w=0.0016)

    # 6. Sculpted plush diamond-tufted leather cushion (high-res grid with real 3D dimples & creases!)
    cw = bw + 0.014
    cd = bd + 0.014
    nx, ny = 44, 34
    # Classic 3 - 2 - 3 staggered diamond tufting button layout (8 leather buttons)
    buttons = [
        (-0.162, -0.090), (0.000, -0.090), (0.162, -0.090),
        (-0.081,  0.000), (0.081,  0.000),
        (-0.162,  0.090), (0.000,  0.090), (0.162,  0.090),
    ]

    def cushion_height_at(x, y):
        # Soft pillowed edge drop-off
        ux = min(1.0, abs(x) / (cw * 0.5))
        uy = min(1.0, abs(y) / (cd * 0.5))
        edge_x = 1.0 - ux**5.0
        edge_y = 1.0 - uy**5.0
        dome = 0.018 * (1.0 - 0.55 * (ux**2 + uy**2) * 0.5)
        h = (z_cush_top - z_cush_base - 0.014) * (edge_x * edge_y) + dome * max(0.0, edge_x * edge_y)

        # Real diamond tufting dimple dips at each button position
        for (bx, by) in buttons:
            d = math.hypot((x - bx) * 0.95, (y - by) * 1.05)
            h -= 0.0155 * math.exp(-(d * d) / (0.028 * 0.028))

        # Subtle diagonal diamond fold crease lines connecting buttons
        dx_d = abs(((x + y * 0.90) + 0.324) % 0.162 - 0.081)
        dy_d = abs(((x - y * 0.90) + 0.324) % 0.162 - 0.081)
        crease = math.exp(-(dx_d * dx_d) / (0.008 * 0.008)) + math.exp(-(dy_d * dy_d) / (0.008 * 0.008))
        mask = max(0.0, (1.0 - ux**3.0) * (1.0 - uy**3.0))
        h -= 0.0032 * min(1.2, crease) * mask
        return z_cush_base + max(0.008, h)

    mesh_c = bpy.data.meshes.new("Bench_Leather_Cushion")
    bm_c = bmesh.new()

    top_grid = []
    for iy in range(ny + 1):
        vy = -cd * 0.5 + cd * (iy / ny)
        row = []
        for ix in range(nx + 1):
            vx = -cw * 0.5 + cw * (ix / nx)
            # Softly round horizontal corners of the leather cushion
            rx = max(0.0, abs(vx) - (cw * 0.5 - 0.032))
            ry = max(0.0, abs(vy) - (cd * 0.5 - 0.032))
            if rx > 0 and ry > 0:
                ang = math.atan2(ry, rx)
                vx = math.copysign(cw * 0.5 - 0.032 + 0.032 * math.cos(ang), vx)
                vy = math.copysign(cd * 0.5 - 0.032 + 0.032 * math.sin(ang), vy)
            vz = cushion_height_at(vx, vy)
            row.append(bm_c.verts.new((vx, vy, vz)))
        top_grid.append(row)

    for iy in range(ny):
        for ix in range(nx):
            bm_c.faces.new((
                top_grid[iy][ix],
                top_grid[iy][ix + 1],
                top_grid[iy + 1][ix + 1],
                top_grid[iy + 1][ix],
            ))

    # Build clean skirt wall down to z_cush_base so cushion is completely watertight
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
    set_box_uvs(mesh_c, 2.2)
    link_obj(bpy.data.objects.new("Bench_Leather_Cushion", mesh_c), parent=bench, mat=mat_leather, smooth=True)

    # 7. Subtle leather welt piping rim right around bottom edge of cushion skirt
    for i, (px, py, sx, sy) in enumerate((
        (0, -cd * 0.5, cw - 0.036, 0.009),
        (0,  cd * 0.5, cw - 0.036, 0.009),
        (-cw * 0.5, 0, 0.009, cd - 0.036),
        ( cw * 0.5, 0, 0.009, cd - 0.036),
    )):
        add_box(f"Bench_Piping_{i}", (px, py, z_cush_base + 0.003), (sx, sy, 0.009), mat_leather, parent=bench, bevel_w=0.003)

    # 8. Eight domed leather-covered tuft buttons nestled cleanly in the sculpted dimples
    for idx, (bx, by) in enumerate(buttons):
        bz = cushion_height_at(bx, by)
        mesh_b = bpy.data.meshes.new(f"Bench_Button_{idx}")
        bm_b = bmesh.new()
        bmesh.ops.create_uvsphere(bm_b, u_segments=14, v_segments=8, radius=0.0095)
        for v in bm_b.verts:
            v.co.z *= 0.48
        bm_b.to_mesh(mesh_b)
        bm_b.free()
        btn = bpy.data.objects.new(f"Bench_Button_{idx}", mesh_b)
        btn.location = (bx, by, bz + 0.003)
        link_obj(btn, parent=bench, mat=mat_leather, smooth=True)


# ---------------------------------------------------------------------------
# Main build & GLB export
# ---------------------------------------------------------------------------
def main():
    clear_scene()

    spruce_tex = os.path.join(TEX_DIR, "spruce_soundboard.png")
    gold_tex = os.path.join(TEX_DIR, "gold_plate.png")
    leather_tex = os.path.join(TEX_DIR, "bench_leather.png")
    make_spruce_texture(spruce_tex, 512)
    make_gold_cast_texture(gold_tex, 512)
    make_leather_texture(leather_tex, 512)

    # Curated Steinway & Sons Concert Grand PBR materials
    mat_ebony_gloss = make_pbr_mat("Piano_Ebony_Gloss", (0.014, 0.014, 0.016), metallic=0.04, roughness=0.075, clearcoat=1.0, clearcoat_rough=0.035)
    mat_ebony_satin = make_pbr_mat("Piano_Ebony_Satin", (0.028, 0.026, 0.026), metallic=0.0, roughness=0.44)
    mat_leather = make_pbr_mat("Bench_Leather_Black", (0.045, 0.042, 0.040), metallic=0.0, roughness=0.46, clearcoat=0.18, clearcoat_rough=0.38, tex_path=leather_tex)
    mat_ivory = make_pbr_mat("Piano_Key_Ivory", (0.93, 0.90, 0.84), metallic=0.0, roughness=0.20, clearcoat=0.45, clearcoat_rough=0.14)
    mat_brass = make_pbr_mat("Piano_Brass_Polished", (0.83, 0.65, 0.30), metallic=0.96, roughness=0.17)
    mat_gold_plate = make_pbr_mat("Piano_Plate_GoldBronze", (0.76, 0.60, 0.32), metallic=0.82, roughness=0.34, tex_path=gold_tex)
    mat_spruce = make_pbr_mat("Piano_Soundboard_Spruce", (0.82, 0.64, 0.36), metallic=0.0, roughness=0.42, clearcoat=0.30, clearcoat_rough=0.22, tex_path=spruce_tex)
    mat_steel = make_pbr_mat("Piano_Strings_Steel", (0.82, 0.83, 0.86), metallic=0.98, roughness=0.18)
    mat_copper = make_pbr_mat("Piano_Strings_Copper", (0.78, 0.45, 0.28), metallic=0.96, roughness=0.26)
    mat_nickel = make_pbr_mat("Piano_TuningPins_Nickel", (0.76, 0.77, 0.80), metallic=0.95, roughness=0.24)
    mat_felt_red = make_pbr_mat("Piano_Felt_Crimson", (0.48, 0.035, 0.045), metallic=0.0, roughness=0.94)
    mat_dark_iron = make_pbr_mat("Piano_Iron_Matte", (0.10, 0.10, 0.11), metallic=0.65, roughness=0.58)

    root = bpy.data.objects.new("Steinway_Model_D", None)
    link_obj(root)

    outer_pts = get_outer_rim_points()
    inner_pts = inset_polygon(outer_pts, RIM_THICK)

    # 1. Outer bent maple rim case (hollow beveled shell with crisp vertical walls)
    build_extruded_ring("Case_Rim_Shell", outer_pts, inner_pts, Z_RIM_BOT, Z_RIM_TOP, bevel_w=0.0032, mat=mat_ebony_gloss, parent=root)

    # Subtle bottom stepped molding bead tucked cleanly inside rim wall (zero coplanar overlap!)
    bead_outer = inset_polygon(outer_pts, -0.007)
    bead_inner = inset_polygon(outer_pts, 0.008)
    build_extruded_ring("Case_Rim_BottomBead", bead_outer, bead_inner, Z_RIM_BOT - 0.001, Z_RIM_BOT + 0.022, bevel_w=0.0016, mat=mat_ebony_gloss, parent=root)

    # 2. Under-case spruce braces
    build_under_bracing(outer_pts, mat_spruce, mat_ebony_satin, parent=root)

    # 3. Interior spruce soundboard, gold cast-iron harp, strings, pins, bridges & dampers
    build_interior_harp(outer_pts, inner_pts, mat_spruce, mat_gold_plate, mat_ebony_satin, mat_steel, mat_copper, mat_nickel, mat_felt_red, mat_brass, parent=root)

    # 4. 88-key keyboard, cheek blocks, fallboard & gold Steinway logo
    build_keyboard_88(mat_ivory, mat_ebony_satin, mat_ebony_gloss, mat_felt_red, mat_brass, parent=root)

    # 5. Open filigree concert music desk
    build_music_desk(mat_ebony_gloss, mat_brass, parent=root)

    # 6. Concert lid propped open at 31° on the exact-fit prop stick
    build_lid_and_prop_stick(outer_pts, mat_ebony_gloss, mat_brass, mat_felt_red, parent=root)

    # 7. Three structural concert spade legs + brass double-wheel casters (flush at Z = 0)
    build_leg_with_caster("Leg_Bass_Front", -0.620, -0.840, mat_ebony_gloss, mat_brass, mat_dark_iron, parent=root)
    build_leg_with_caster("Leg_Treble_Front", 0.620, -0.840, mat_ebony_gloss, mat_brass, mat_dark_iron, parent=root)
    build_leg_with_caster("Leg_Tail_Rear", -0.300, 1.240, mat_ebony_gloss, mat_brass, mat_dark_iron, parent=root)

    # 8. Floor-standing pedal lyre with 3 brass pedals & diagonal stays
    build_lyre_and_pedals(mat_ebony_gloss, mat_brass, mat_felt_red, parent=root)

    # 9. Official Steinway / Jansen Concert Artist Bench aligned to Middle C,
    #    positioned 24 cm clear in front of the keybed lip so pedals & legs stay showcased
    build_artist_bench(-0.045, -1.690, mat_ebony_gloss, mat_leather, mat_brass, mat_steel, parent=root)

    # Anchor piano center near world origin so floor plinth ring & camera orbits frame the whole ensemble cleanly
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

    # Shift root so bottom rests exactly at Z=0.0 and piano body stays balanced near origin
    root.location.z = -min_co.z
    root.location.y = 0.08
    bpy.context.view_layer.update()

    print(f"=== Steinway & Sons Model D Built ===")
    print(f"Meshes: {len(mesh_objs)} | Vertices: {total_verts} | Triangles: {total_tris}")
    print(f"Bounds (m): W={max_co.x - min_co.x:.3f}, L={max_co.y - min_co.y:.3f}, H={max_co.z - min_co.z:.3f}")
    print(f"Raw Z range: [{min_co.z:.4f}, {max_co.z:.4f}] -> shifted to floor Z=0.0")

    # Export clean GLB with Y-up for Three.js / React Three Fiber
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
