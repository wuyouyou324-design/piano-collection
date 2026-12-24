"""
Build a museum-grade flagship Bösendorfer 290 Imperial Concert Grand Piano (97 keys)
in Blender 4.2 and export it as an optimized GLB to public/models/bosendorfer-imperial-290.glb.

Official Bösendorfer 290 Imperial proportions & visual hallmarks:
  - Length: 290 cm (Y: -1.325 -> +1.575) — imposing full Viennese concert grand
  - Width: 168 cm (X: -0.840 -> +0.840) — broad frame for the 97-key keyboard & resonance case
  - Height (closed lid): 102 cm (Z_RIM_TOP = 0.990, LID_THICK = 0.030)
  - Full 97-key keyboard (8 complete octaves, C0 to C8):
      * `Keys_White_52`: standard 52 ivory natural keys (A0–C8)
      * `Keys_Black_36`: standard 36 ebony sharp keys (A#0–A#7)
      * `Keys_BassNatural_5`: 5 extra black-finished sub-bass natural keys (C0, D0, E0, F0, G0)
      * `Keys_BassSharp_4`: 4 extra raised matte-ebony sub-bass sharp keys (C#0, D#0, F#0, G#0)
  - Iconic hinged black bass-key cover flap folded upright/open on the far-left bass cheek
  - Classic Viennese pierced geometric fretwork concert music desk
  - Signature warm Austrian spruce Resonance Case interior + glowing champagne-gold
    sand-cast iron harp plate with 5 circular Viennese sound openings
  - Overstrung deep copper sub-bass strings (extra long for C0–G#0!) + steel treble strings
  - 57 natural + 40 sharp = 97 wool felt hammers & aligned dampers with crimson felt rail
  - Gold Bösendorfer serif italic logos on fallboard, treble rim, bass spine & harp plate
  - 3 classic octagonal spade-tapered concert legs with antique-brass casters
  - Traditional Viennese pedal lyre with 3 sculpted brass pedals
  - Matching diamond-tufted black leather Viennese concert artist bench

Run with:
  LD_LIBRARY_PATH=/tmp/blender/lib /tmp/blender/blender --background --python scripts/build_bosendorfer_imperial_290.py
"""

import math
import os
import struct
import zlib
import bpy
import bmesh
from mathutils import Vector, Matrix

# ---------------------------------------------------------------------------
# Official Bösendorfer 290 Imperial dimensions (meters)
# ---------------------------------------------------------------------------
HALF_W = 0.840           # Total width = 1.68 m (5 ft 6 in)
Y_KEYBED_FRONT = -1.325  # Front lip of keybed
Y_RIM_FRONT = -0.990     # Front wall of main case rim
Y_TAIL = 1.575           # Rear tail apex (1.575 - (-1.325) = 2.900 m exact!)
RIM_THICK = 0.068        # Thick solid Austrian spruce Resonance Case rim

Z_FLOOR = 0.0
Z_CASTER_R = 0.046       # Heavy antique-brass concert caster radius
Z_RIM_BOT = 0.625        # Under-rim clearance
Z_WHITE_TOP = 0.725      # Concert-standard natural key top height
Z_BLACK_TOP = 0.739      # Sharp key top height
Z_RIM_TOP = 0.990        # Closed top ≈ 0.990 + 0.030 = 1.020 m (102 cm exact!)
Z_SOUNDBOARD = 0.806     # Warm Austrian mountain spruce soundboard
Z_PLATE_BASE = 0.836     # Viennese sand-cast gold iron harp deck
Z_STRINGS = 0.882        # Treble steel string plane
Z_BASS_STRINGS = 0.903   # Overstrung heavy copper sub-bass string plane
LID_THICK = 0.030        # Concert lid thickness
LID_OPEN_DEG = 34.0      # Grand full-stick stage opening angle

# Exact 97-key concert keyboard layout (standard 23.5 mm pitch!)
STD_WHITE_COUNT = 52
EXTRA_BASS_NATURAL_COUNT = 5   # C0, D0, E0, F0, G0
TOTAL_NATURAL_COUNT = STD_WHITE_COUNT + EXTRA_BASS_NATURAL_COUNT  # 57
PITCH = 1.224 / STD_WHITE_COUNT  # ~0.0235385 m per natural key
TOTAL_KEY_WIDTH = TOTAL_NATURAL_COUNT * PITCH  # ~1.3417 m
X_KEYS_LEFT = -TOTAL_KEY_WIDTH * 0.5           # -0.6708 m (C0 left edge)
X_STD_88_LEFT = X_KEYS_LEFT + EXTRA_BASS_NATURAL_COUNT * PITCH  # -0.5532 m (A0 left edge)
X_KEYS_RIGHT = TOTAL_KEY_WIDTH * 0.5           # +0.6708 m (C8 right edge)

OUT_DIR = os.path.abspath("public/models")
OUT_GLB = os.path.join(OUT_DIR, "bosendorfer-imperial-290.glb")
TEX_DIR = "/tmp/bosendorfer_290_textures"
FONT_SERIF_ITALIC = "/usr/share/fonts/truetype/liberation/LiberationSerif-BoldItalic.ttf"
FONT_SERIF_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"
FONT_SANS = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"

os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(TEX_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# Pure Python PNG texture generators (zero external dependency)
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


def make_austrian_spruce_texture(path, size=512):
    """Rich amber-honey slow-grown Austrian alpine spruce soundboard grain."""
    buf = bytearray(size * size * 3)
    for y in range(size):
        fy = y / size
        for x in range(size):
            fx = x / size
            plank = math.floor(fx * 14.0)
            plank_shift = (math.sin(plank * 7.7) * 0.5 + 0.5) * 0.055
            fine = math.sin(fx * 360.0 + math.sin(fy * 4.5 + plank * 1.1) * 1.4) * 0.5 + 0.5
            micro = math.sin(fx * 860.0 + math.cos(fy * 10.0) * 1.1) * 0.5 + 0.5
            ray = math.sin(fy * 128.0 + plank * 2.1) * 0.5 + 0.5
            v = 0.64 * fine + 0.22 * micro + 0.14 * ray
            r = int(max(0, min(255, (0.68 + 0.15 * v - plank_shift) * 255)))
            g = int(max(0, min(255, (0.43 + 0.12 * v - plank_shift * 0.85) * 255)))
            b = int(max(0, min(255, (0.19 + 0.06 * v - plank_shift * 0.6) * 255)))
            idx = (y * size + x) * 3
            buf[idx] = r
            buf[idx + 1] = g
            buf[idx + 2] = b
    write_png_rgb(path, size, size, buf)


def make_viennese_gold_plate_texture(path, size=512):
    """Luminous Viennese sand-cast champagne-gold metallic micro-speckle."""
    buf = bytearray(size * size * 3)
    for y in range(size):
        for x in range(size):
            n = math.sin(x * 12.9898 + y * 78.233) * 43758.5453
            h = n - math.floor(n)
            n2 = math.sin(x * 2.4 + y * 3.1) * 0.5 + 0.5
            v = 0.84 + 0.11 * h + 0.05 * n2
            r = int(max(0, min(255, 0.78 * v * 255)))
            g = int(max(0, min(255, 0.59 * v * 255)))
            b = int(max(0, min(255, 0.24 * v * 255)))
            idx = (y * size + x) * 3
            buf[idx] = r
            buf[idx + 1] = g
            buf[idx + 2] = b
    write_png_rgb(path, size, size, buf)


def make_tufted_leather_texture(path, size=512):
    """Supple fine-grain Viennese black calfskin leather texture for the artist bench."""
    buf = bytearray(size * size * 3)
    for y in range(size):
        for x in range(size):
            n1 = math.sin(x * 0.52 + math.sin(y * 0.28) * 1.1) * math.cos(y * 0.48 + math.cos(x * 0.24) * 1.1)
            n2 = math.sin(x * 12.9898 + y * 78.233) * 43758.5453
            h = n2 - math.floor(n2)
            v = 0.044 + 0.010 * (n1 * 0.5 + 0.5) + 0.006 * h
            idx = (y * size + x) * 3
            buf[idx] = int(max(0, min(255, v * 255)))
            buf[idx + 1] = int(max(0, min(255, v * 0.97 * 255)))
            buf[idx + 2] = int(max(0, min(255, v * 0.96 * 255)))
    write_png_rgb(path, size, size, buf)


# ---------------------------------------------------------------------------
# Mathematical Bösendorfer 290 Imperial rim contour (extra long & wide Viennese tail)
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


def get_imperial_290_outer_rim_points():
    """
    CCW closed 2D polygon [(x, y), ...] matching the monumental Bösendorfer 290 Imperial:
      - Wide 1.68 m front span (-0.840 .. +0.840)
      - Long straight bass spine along x = -0.840 accommodating massive C0 sub-bass strings
      - Sweeping Viennese S-curve treble bentside tapering gracefully past the waist
      - Deep, broad rounded concert tail peaking at (-0.25, +1.575) (total length = 2.90 m!)
    """
    pts = [
        (-HALF_W, Y_RIM_FRONT),
        (0.0, Y_RIM_FRONT),
        (HALF_W, Y_RIM_FRONT),
        (HALF_W, -0.78),
        (HALF_W, -0.56),
        (HALF_W, -0.34),
    ]

    # Treble shoulder curving gracefully inward toward elongated Viennese waist
    pts.extend(cubic_bezier(
        (HALF_W, -0.22),
        (HALF_W, 0.04),
        (0.70, 0.28),
        (0.45, 0.50),
        24,
    ))

    # Sweeping concave bentside carrying deep back toward the 290 cm concert tail
    pts.extend(cubic_bezier(
        (0.45, 0.50),
        (0.28, 0.66),
        (0.27, 0.96),
        (0.27, 1.16),
        26,
    ))

    # Grand rounded Imperial tail (massive volume for C0–G#0 sub-bass chamber!)
    pts.extend(cubic_bezier(
        (0.27, 1.16),
        (0.27, 1.44),
        (0.00, Y_TAIL),
        (-0.25, Y_TAIL),
        24,
    ))
    pts.extend(cubic_bezier(
        (-0.25, Y_TAIL),
        (-0.56, Y_TAIL),
        (-HALF_W, 1.42),
        (-HALF_W, 1.12),
        24,
    ))

    # Long straight bass spine returning cleanly to front-left
    for i in range(1, 18):
        t = i / 18.0
        y = 1.12 * (1.0 - t) + Y_RIM_FRONT * t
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


def apply_crisp_normals(obj, split_angle_deg=26.0):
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


def build_extruded_ring(name, outer_pts, inner_pts, z_bot, z_top, bevel_w=0.005, mat=None, parent=None):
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


def build_extruded_plate(name, poly_pts, z_bot, z_top, bevel_w=0.004, holes_poly=None, mat=None, parent=None, smooth=True):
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


def circle_hole(cx, cy, r, segs=22):
    # Clockwise order cuts clean hole inside CCW outer contour
    return [(cx + r * math.cos(2.0 * math.pi * i / segs), cy - r * math.sin(2.0 * math.pi * i / segs)) for i in range(segs)]


def rounded_rect_hole(cx, cy, w, h, r, segs_corner=3):
    hw, hh = w * 0.5, h * 0.5
    r = min(r, hw * 0.9, hh * 0.9)
    corners = [
        (cx + hw - r, cy + hh - r, 0.0, math.pi * 0.5),
        (cx - hw + r, cy + hh - r, math.pi * 0.5, math.pi),
        (cx - hw + r, cy - hh + r, math.pi, math.pi * 1.5),
        (cx + hw - r, cy - hh + r, math.pi * 1.5, math.pi * 2.0),
    ]
    pts = []
    for (ox, oy, a0, a1) in reversed(corners):
        for s in range(segs_corner + 1):
            a = a1 + (a0 - a1) * (s / segs_corner)
            pts.append((ox + r * math.cos(a), oy + r * math.sin(a)))
    return pts


def arch_hole(cx, y_bot, w, h, segs=12):
    """Graceful Viennese lancet/gothic-inspired fretwork cutout (CW winding)."""
    hw = w * 0.5
    pts = [(cx - hw, y_bot)]
    # Left rising side up into pointed/rounded arch
    for i in range(segs + 1):
        t = i / segs
        a = math.pi * (1.0 - t)
        px = cx + hw * math.cos(a)
        py = y_bot + h * 0.62 + h * 0.38 * math.sin(a)
        pts.append((px, py))
    pts.append((cx + hw, y_bot))
    return pts


def add_box(name, center, size, mat, parent=None, rot=(0, 0, 0), bevel_w=0.0014):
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


def add_3d_text(name, body, font_path, size, extrude, location, rotation, mat, parent=None, space_char=1.08):
    curve = bpy.data.curves.new(name + "_txt", type='FONT')
    curve.body = body
    curve.size = size
    curve.extrude = extrude
    curve.bevel_depth = 0.0
    curve.bevel_resolution = 0
    curve.resolution_u = 4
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
# Sub-assemblies crafted specifically for the Bösendorfer 290 Imperial
# ---------------------------------------------------------------------------
def build_bosendorfer_leg_with_caster(name, x, y, mat_ebony, mat_brass, mat_dark_iron, parent):
    """Heavy classic Viennese octagonal spade-tapered leg with stepped collar & brass caster."""
    leg = bpy.data.objects.new(name, None)
    leg.location = (x, y, 0.0)
    link_obj(leg, parent=parent)

    # Substantial stepped mounting capital supporting the 552 kg Imperial
    add_box(name + "_mount_top", (0, 0, Z_RIM_BOT - 0.024), (0.168, 0.168, 0.048), mat_ebony, parent=leg, bevel_w=0.004)
    add_box(name + "_mount_molding", (0, 0, Z_RIM_BOT - 0.056), (0.150, 0.150, 0.022), mat_ebony, parent=leg, bevel_w=0.004)
    add_box(name + "_mount_brass_trim", (0, 0, Z_RIM_BOT - 0.068), (0.142, 0.142, 0.007), mat_brass, parent=leg, bevel_w=0.001)

    # Classic octagonal tapered spade shaft
    mesh = bpy.data.meshes.new(name + "_shaft")
    bm = bmesh.new()
    rings = [
        (Z_RIM_BOT - 0.072, 0.066, 0.012),
        (Z_RIM_BOT - 0.130, 0.063, 0.011),
        (0.240, 0.044, 0.009),
        (0.185, 0.041, 0.008),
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
    bmesh.ops.bevel(bm, geom=[e for e in bm.edges if e.calc_face_angle(0.0) > 0.65], offset=0.0022, segments=1, affect='EDGES', clamp_overlap=True)
    bm.to_mesh(mesh)
    bm.free()
    set_box_uvs(mesh, 1.5)
    link_obj(bpy.data.objects.new(name + "_shaft", mesh), parent=leg, mat=mat_ebony, smooth=False)

    # Signature tall brushed antique-brass cuff sleeve (distinct Bösendorfer hallmark!)
    add_box(name + "_brass_cuff", (0, 0, 0.156), (0.088, 0.088, 0.056), mat_brass, parent=leg, bevel_w=0.003)
    add_cylinder(name + "_socket", (0, 0, 0.120), (0, 0, 0.132), 0.046, 0.044, segs=24, mat=mat_brass, parent=leg)

    # Double-wheel heavy concert brass caster flush on Z = 0
    add_cylinder(name + "_swivel", (0, 0, 0.104), (0, 0, 0.122), 0.033, 0.036, segs=20, mat=mat_brass, parent=leg)
    add_box(name + "_fork_top", (0, 0.011, 0.098), (0.072, 0.050, 0.016), mat_brass, parent=leg, bevel_w=0.003)
    for sx in (-0.031, 0.0, 0.031):
        add_box(name + f"_fork_{sx:.2f}", (sx, 0.015, 0.068), (0.009, 0.040, 0.058), mat_brass, parent=leg, bevel_w=0.002)
    for sx in (-0.0165, 0.0165):
        add_cylinder(name + f"_wheel_{sx:.2f}", (sx - 0.0095, 0.022, Z_CASTER_R), (sx + 0.0095, 0.022, Z_CASTER_R), Z_CASTER_R, Z_CASTER_R, segs=28, mat=mat_brass, parent=leg)
        add_cylinder(name + f"_tire_{sx:.2f}", (sx - 0.010, 0.022, Z_CASTER_R), (sx + 0.010, 0.022, Z_CASTER_R), Z_CASTER_R * 0.72, Z_CASTER_R * 0.72, segs=20, mat=mat_dark_iron, parent=leg)
    add_cylinder(name + "_axle", (-0.038, 0.022, Z_CASTER_R), (0.038, 0.022, Z_CASTER_R), 0.006, 0.006, segs=12, mat=mat_dark_iron, parent=leg)


def build_bosendorfer_lyre_and_pedals(mat_ebony, mat_brass, mat_felt_red, parent):
    """Traditional Viennese pedal lyre with carved brass trim & 3 concert pedals."""
    lyre = bpy.data.objects.new("PedalLyre", None)
    # Centered cleanly beneath Middle C of the 97-key keyboard (x ≈ +0.059)
    lyre.location = (0.059, -0.845, 0.0)
    link_obj(lyre, parent=parent)

    add_box("Lyre_TopBlock", (0, 0, Z_RIM_BOT - 0.030), (0.350, 0.126, 0.060), mat_ebony, parent=lyre, bevel_w=0.004)
    for side in (-1, 1):
        px = side * 0.132
        add_box(f"Lyre_Post_{side}", (px, 0, (0.124 + Z_RIM_BOT - 0.054) * 0.5), (0.038, 0.042, Z_RIM_BOT - 0.178), mat_ebony, parent=lyre, bevel_w=0.005)
        add_box(f"Lyre_CollarTop_{side}", (px, 0, Z_RIM_BOT - 0.072), (0.045, 0.048, 0.012), mat_brass, parent=lyre, bevel_w=0.002)
        add_box(f"Lyre_CollarBot_{side}", (px, 0, 0.142), (0.045, 0.048, 0.012), mat_brass, parent=lyre, bevel_w=0.002)

    add_box("Lyre_PedalBox", (0, 0, 0.088), (0.336, 0.120, 0.092), mat_ebony, parent=lyre, bevel_w=0.005)
    add_box("Lyre_PedalTrim", (0, -0.061, 0.088), (0.270, 0.005, 0.056), mat_brass, parent=lyre, bevel_w=0.001)
    add_cylinder("Lyre_FloorFoot", (0, 0.01, 0.002), (0, 0.01, 0.046), 0.030, 0.025, segs=16, mat=mat_ebony, parent=lyre)
    add_cylinder("Lyre_FloorPad", (0, 0.01, 0.000), (0, 0.01, 0.006), 0.032, 0.032, segs=16, mat=mat_felt_red, parent=lyre)

    for idx, px in enumerate((-0.086, 0.0, 0.086)):
        add_cylinder(f"Lyre_Rod_{idx}", (px, 0.0, 0.132), (px, 0.0, Z_RIM_BOT - 0.058), 0.006, 0.006, segs=12, mat=mat_brass, parent=lyre)

    for side in (-1, 1):
        p_bot = (side * 0.102, 0.056, 0.104)
        p_top = (side * 0.150, 0.560, Z_RIM_BOT - 0.012)
        add_cylinder(f"Lyre_Stay_{side}", p_bot, p_top, 0.0105, 0.0105, segs=12, mat=mat_ebony, parent=lyre)
        add_cylinder(f"Lyre_StayFerrule_{side}", p_bot, (side * 0.106, 0.100, 0.148), 0.013, 0.013, segs=12, mat=mat_brass, parent=lyre)

    for idx, px in enumerate((-0.088, 0.0, 0.088)):
        add_box(f"Pedal_Arm_{idx}", (px, -0.100, 0.075), (0.020, 0.102, 0.013), mat_brass, parent=lyre, rot=(0.14, 0, 0), bevel_w=0.003)
        add_cylinder(f"Pedal_Tip_{idx}", (px, -0.164, 0.064), (px, -0.164, 0.078), 0.027, 0.024, segs=20, mat=mat_brass, parent=lyre)
        add_box(f"Pedal_Neck_{idx}", (px, -0.144, 0.070), (0.026, 0.036, 0.012), mat_brass, parent=lyre, rot=(0.08, 0, 0), bevel_w=0.003)
        add_box(f"Pedal_Felt_{idx}", (px, -0.060, 0.082), (0.034, 0.008, 0.040), mat_felt_red, parent=lyre, bevel_w=0.001)


def build_imperial_keyboard_97(
    mat_ivory,
    mat_ebony_sharp,
    mat_bass_natural,
    mat_bass_sharp,
    mat_ebony_gloss,
    mat_ebony_satin,
    mat_felt_red,
    mat_brass,
    parent,
):
    """
    Build the authentic 97-key Bösendorfer 290 Imperial keyboard (8 full octaves, C0–C8):
      - `Keys_White_52`: 52 ivory natural keys (A0–C8)
      - `Keys_Black_36`: 36 raised ebony sharp keys (A#0–A#7)
      - `Keys_BassNatural_5`: 5 black-finished extra sub-bass natural keys (C0, D0, E0, F0, G0)
      - `Keys_BassSharp_4`: 4 raised extra matte-ebony sub-bass sharp keys (C#0, D#0, F#0, G#0)
    Plus the iconic hinged black wooden bass-key cover flap folded open on the far-left bass cheek!
    """
    kb = bpy.data.objects.new("Keyboard_97", None)
    link_obj(kb, parent=parent)

    # Wide 1.68 m Imperial keybed slab + crisp front slip with subtle brass separator at A0
    add_box("Keybed_Slab", (0, -1.150, 0.654), (1.662, 0.352, 0.068), mat_ebony_gloss, parent=kb, bevel_w=0.0018)
    add_box("Keybed_FrontSlip", (0, -1.310, 0.700), (1.376, 0.024, 0.030), mat_ebony_gloss, parent=kb, bevel_w=0.0012)
    add_cylinder("Keybed_LockPlate", (0.059, -1.323, 0.702), (0.059, -1.318, 0.702), 0.008, 0.008, segs=20, mat=mat_brass, parent=kb)

    # Subtle inlaid champagne-gold hairline divider on the keyslip separating extra bass C0–G#0 from standard A0–C8
    add_box("Keyslip_BassDivider_Brass", (X_STD_88_LEFT - 0.0005, -1.322, 0.706), (0.0022, 0.003, 0.022), mat_brass, parent=kb, bevel_w=0.0004)
    # Also a delicate rear crimson felt accent running across all 97 keys
    add_box("Keybed_CrimsonFelt", (0, -1.116, 0.729), (TOTAL_KEY_WIDTH + 0.014, 0.013, 0.010), mat_felt_red, parent=kb, bevel_w=0.001)

    # Classic sweeping rounded Bösendorfer cheek blocks flanking the full 97-key opening
    for side in (-1, 1):
        cx = side * 0.760
        half_t = 0.080
        arm_profile = [
            (-1.318, 0.625),
            (-1.318, 0.758),
            (-1.250, 0.764),
            (-1.175, 0.786),
            (-1.080, 0.855),
            (-1.022, 0.935),
            (-0.992, 0.980),
            (-0.992, 0.625),
        ]
        mesh_arm = bpy.data.meshes.new(f"CheekArm_{side}")
        bm_arm = bmesh.new()
        lv = [bm_arm.verts.new((cx - half_t, py, pz)) for (py, pz) in arm_profile]
        rv = [bm_arm.verts.new((cx + half_t, py, pz)) for (py, pz) in arm_profile]
        m = len(arm_profile)
        for k in range(m):
            kn = (k + 1) % m
            bm_arm.faces.new((lv[k], lv[kn], rv[kn], rv[k]))
        bm_arm.faces.new(list(reversed(lv)))
        bm_arm.faces.new(rv)
        bmesh.ops.recalc_face_normals(bm_arm, faces=bm_arm.faces)
        bmesh.ops.bevel(bm_arm, geom=[e for e in bm_arm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0.0) > 0.35], offset=0.0022, segments=1, affect='EDGES', clamp_overlap=True)
        bm_arm.to_mesh(mesh_arm)
        bm_arm.free()
        set_box_uvs(mesh_arm, 1.0)
        link_obj(bpy.data.objects.new(f"CheekArm_{side}", mesh_arm), parent=kb, mat=mat_ebony_gloss, smooth=False)
        add_box(f"CheekFelt_{side}", (side * 0.676, -1.192, 0.718), (0.004, 0.160, 0.016), mat_felt_red, parent=kb, bevel_w=0.0)

    # Signature Bösendorfer Imperial hinged bass-key cover flap folded open upright on the left bass cheek!
    # When closed, this flap covers the extra 9 bass keys (C0–G#0) so the piano resembles an 88-key instrument.
    flap_w = EXTRA_BASS_NATURAL_COUNT * PITCH + 0.002  # exact span of extra 5 bass naturals (~0.1197 m)
    flap_depth = 0.172
    flap_thick = 0.012
    flap_pivot = bpy.data.objects.new("BassKey_CoverFlap_Pivot", None)
    # Hinged directly along the outer-left edge above the bass cheek (x = X_KEYS_LEFT - 0.002), swung open ~106 deg
    flap_pivot.location = (X_KEYS_LEFT - 0.002, -1.198, 0.766)
    flap_pivot.rotation_euler = (0.0, math.radians(-98.0), 0.0)
    link_obj(flap_pivot, parent=kb)
    add_box("BassKey_CoverFlap_Panel", (flap_w * 0.5, 0.0, flap_thick * 0.5), (flap_w, flap_depth, flap_thick), mat_ebony_gloss, parent=flap_pivot, bevel_w=0.0014)
    add_box("BassKey_CoverFlap_UndersideFelt", (flap_w * 0.5, 0.0, -0.0005), (flap_w - 0.012, flap_depth - 0.016, 0.0024), mat_ebony_satin, parent=flap_pivot, bevel_w=0.0)
    # Tiny polished brass piano hinge knuckles connecting flap to the left cheek edge
    for hy in (-0.056, 0.0, 0.056):
        add_cylinder(f"BassKey_FlapHinge_{hy:.2f}", (0.0, hy - 0.014, 0.002), (0.0, hy + 0.014, 0.002), 0.0042, 0.0042, segs=12, mat=mat_brass, parent=flap_pivot)

    # --- Key geometry helpers ---
    wk_w = PITCH - 0.0018
    wk_len = 0.152
    wk_h = 0.022
    wk_y = -1.210
    wk_z = Z_WHITE_TOP - wk_h * 0.5

    def add_sharp_key(bm, bx):
        bk_w = 0.0128
        bk_len = 0.096
        bk_h = Z_BLACK_TOP - Z_WHITE_TOP + 0.006
        by = -1.180
        bz = Z_BLACK_TOP - bk_h * 0.5
        res = bmesh.ops.create_cube(
            bm,
            size=1.0,
            matrix=Matrix.Translation((bx, by, bz)) @ Matrix.Diagonal((bk_w, bk_len, bk_h, 1.0)),
        )
        for v in res["verts"]:
            if v.co.z > bz:
                v.co.x = bx + (v.co.x - bx) * 0.84
                if v.co.y < by:
                    v.co.y += 0.008

    # 1) EXTRA 9 SUB-BASS KEYS (C0, C#0, D0, D#0, E0, F0, F#0, G0, G#0 -> MIDI 12..20)
    bm_bass_nat = bmesh.new()
    bm_bass_shp = bmesh.new()
    extra_notes = ["C", "D", "E", "F", "G"]
    extra_has_sharp = {"C": True, "D": True, "E": False, "F": True, "G": True}
    for i, note in enumerate(extra_notes):
        wx = X_KEYS_LEFT + (i + 0.5) * PITCH
        bmesh.ops.create_cube(
            bm_bass_nat,
            size=1.0,
            matrix=Matrix.Translation((wx, wk_y, wk_z)) @ Matrix.Diagonal((wk_w, wk_len, wk_h, 1.0)),
        )
        if extra_has_sharp[note]:
            bx = X_KEYS_LEFT + (i + 1) * PITCH
            if note == "C":
                bx -= 0.0016
            elif note == "D":
                bx += 0.0016
            elif note == "F":
                bx -= 0.0018
            elif note == "G":
                bx += 0.0004
            add_sharp_key(bm_bass_shp, bx)

    bmesh.ops.bevel(bm_bass_nat, geom=list(bm_bass_nat.edges), offset=0.0011, segments=1, affect='EDGES', clamp_overlap=True)
    bmesh.ops.bevel(bm_bass_shp, geom=list(bm_bass_shp.edges), offset=0.0011, segments=1, affect='EDGES', clamp_overlap=True)

    m_bass_nat = bpy.data.meshes.new("Keys_BassNatural_5")
    bm_bass_nat.to_mesh(m_bass_nat)
    bm_bass_nat.free()
    set_box_uvs(m_bass_nat, 2.0)
    link_obj(bpy.data.objects.new("Keys_BassNatural_5", m_bass_nat), parent=kb, mat=mat_bass_natural, smooth=False)

    m_bass_shp = bpy.data.meshes.new("Keys_BassSharp_4")
    bm_bass_shp.to_mesh(m_bass_shp)
    bm_bass_shp.free()
    set_box_uvs(m_bass_shp, 2.0)
    link_obj(bpy.data.objects.new("Keys_BassSharp_4", m_bass_shp), parent=kb, mat=mat_bass_sharp, smooth=False)

    # 2) STANDARD 88 KEYS (A0..C8 -> MIDI 21..108, exact separation for keyboardBuilder.ts)
    bm_white = bmesh.new()
    bm_black = bmesh.new()
    note_names = ["A", "B", "C", "D", "E", "F", "G"]
    has_sharp = {"A": True, "B": False, "C": True, "D": True, "E": False, "F": True, "G": True}

    for i in range(STD_WHITE_COUNT):
        wx = X_STD_88_LEFT + (i + 0.5) * PITCH
        bmesh.ops.create_cube(
            bm_white,
            size=1.0,
            matrix=Matrix.Translation((wx, wk_y, wk_z)) @ Matrix.Diagonal((wk_w, wk_len, wk_h, 1.0)),
        )
        note = note_names[i % 7]
        if i < STD_WHITE_COUNT - 1 and has_sharp[note]:
            bx = X_STD_88_LEFT + (i + 1) * PITCH
            if note == "C":
                bx -= 0.0016
            elif note == "D":
                bx += 0.0016
            elif note == "F":
                bx -= 0.0018
            elif note == "A":
                bx += 0.0018
            add_sharp_key(bm_black, bx)

    bmesh.ops.bevel(bm_white, geom=list(bm_white.edges), offset=0.0010, segments=1, affect='EDGES', clamp_overlap=True)
    bmesh.ops.bevel(bm_black, geom=list(bm_black.edges), offset=0.0011, segments=1, affect='EDGES', clamp_overlap=True)

    m_white = bpy.data.meshes.new("Keys_White_52")
    bm_white.to_mesh(m_white)
    bm_white.free()
    set_box_uvs(m_white, 2.0)
    link_obj(bpy.data.objects.new("Keys_White_52", m_white), parent=kb, mat=mat_ivory, smooth=False)

    m_black = bpy.data.meshes.new("Keys_Black_36")
    bm_black.to_mesh(m_black)
    bm_black.free()
    set_box_uvs(m_black, 2.0)
    link_obj(bpy.data.objects.new("Keys_Black_36", m_black), parent=kb, mat=mat_ebony_sharp, smooth=False)

    # Wide full-span glossy fallboard with Viennese gold Bösendorfer script-serif wordmark
    add_box("Fallboard_Panel", (0, -1.084, 0.818), (TOTAL_KEY_WIDTH + 0.022, 0.030, 0.160), mat_ebony_gloss, parent=kb, rot=(-0.18, 0, 0), bevel_w=0.0018)
    add_box("Fallboard_TopLip", (0, -1.064, 0.896), (TOTAL_KEY_WIDTH + 0.028, 0.040, 0.018), mat_ebony_gloss, parent=kb, bevel_w=0.0014)
    # Subtle brass filigree pinstripe along lower edge of fallboard
    add_box("Fallboard_GoldTrim", (0, -1.099, 0.742), (TOTAL_KEY_WIDTH + 0.006, 0.004, 0.004), mat_brass, parent=kb, bevel_w=0.0005)

    add_3d_text(
        "Fallboard_Logo_Bosendorfer",
        "Bösendorfer",
        FONT_SERIF_ITALIC,
        size=0.056,
        extrude=0.0010,
        location=(0.055, -1.102, 0.816),
        rotation=(math.radians(90 - 10.3), 0.0, 0.0),
        mat=mat_brass,
        parent=kb,
        space_char=1.06,
    )


def build_viennese_music_desk(mat_ebony_gloss, mat_ebony_satin, mat_brass, parent):
    """
    Classic Viennese pierced geometric fretwork concert music desk — sturdy enough for
    multi-volume orchestral scores and Busoni/Bach transcriptions.
    """
    desk = bpy.data.objects.new("MusicDesk", None)
    link_obj(desk, parent=parent)

    for side in (-1, 1):
        add_box(f"Desk_Rail_{side}", (side * 0.560, -0.825, 0.932), (0.026, 0.250, 0.018), mat_ebony_gloss, parent=desk, bevel_w=0.003)

    add_box("Desk_Ledge", (0.02, -0.915, 0.946), (1.130, 0.076, 0.016), mat_ebony_gloss, parent=desk, bevel_w=0.003)
    add_box("Desk_LedgeBrass", (0.02, -0.950, 0.956), (1.070, 0.006, 0.008), mat_brass, parent=desk, bevel_w=0.001)

    frame_pivot = bpy.data.objects.new("Desk_Frame", None)
    frame_pivot.location = (0.02, -0.895, 0.954)
    frame_pivot.rotation_euler = (-0.28, 0, 0)
    link_obj(frame_pivot, parent=desk)

    fw = 1.090
    fh = 0.285
    # Gently arched crown crest reminiscent of Viennese concert halls
    outer_rect = [
        (-fw * 0.5, 0.0),
        (fw * 0.5, 0.0),
        (fw * 0.5, fh * 0.86),
        (fw * 0.26, fh),
        (0.0, fh + 0.014),
        (-fw * 0.26, fh),
        (-fw * 0.5, fh * 0.86),
    ]

    # Symmetric Viennese gothic-arch & rosette fretwork openings
    holes = []
    for cx in (-0.39, -0.24, -0.09, 0.09, 0.24, 0.39):
        holes.append(arch_hole(cx, 0.048, 0.088, 0.168, segs=10))
    # Central medallion rosette window
    holes.append(circle_hole(0.0, 0.145, 0.042, segs=18))
    holes.append(rounded_rect_hole(0.0, 0.058, 0.052, 0.024, 0.008, segs_corner=3))
    holes.append(rounded_rect_hole(0.0, 0.228, 0.052, 0.024, 0.008, segs_corner=3))

    panel = build_extruded_plate(
        "Desk_FretworkPanel",
        outer_rect,
        -0.007,
        0.007,
        bevel_w=0.0010,
        holes_poly=holes,
        mat=mat_ebony_satin,
        parent=frame_pivot,
        smooth=False,
    )
    panel.rotation_euler = (math.pi * 0.5, 0.0, 0.0)

    for side in (-1, 1):
        add_cylinder(
            f"Desk_Hinge_{side}",
            (side * 0.38 - 0.026, -0.008, 0.002),
            (side * 0.38 + 0.026, -0.008, 0.002),
            0.006,
            0.006,
            segs=12,
            mat=mat_brass,
            parent=frame_pivot,
        )
    add_cylinder("Desk_RearStrut_L", (-0.32, -0.84, 0.944), (-0.32, -0.85, 1.110), 0.006, 0.006, segs=10, mat=mat_brass, parent=desk)
    add_cylinder("Desk_RearStrut_R", (0.36, -0.84, 0.944), (0.36, -0.85, 1.110), 0.006, 0.006, segs=10, mat=mat_brass, parent=desk)


def build_imperial_interior_harp(
    outer_pts,
    inner_pts,
    mat_spruce,
    mat_gold_plate,
    mat_ebony_satin,
    mat_steel,
    mat_copper,
    mat_nickel,
    mat_felt_red,
    mat_felt_white,
    mat_brass,
    parent,
):
    """
    Signature Bösendorfer Resonance Case interior:
      - Rich amber Austrian mountain spruce soundboard
      - Luminous sand-cast gold harp plate with 5 circular Viennese sound openings
      - Extended deep copper sub-bass strings (for C0–G#0!) + steel treble strings
      - Full 57-row felt hammers aligned across the entire 97-key strike line!
    """
    interior = bpy.data.objects.new("Interior_Harp", None)
    link_obj(interior, parent=parent)

    sb_pts = inset_polygon(outer_pts, RIM_THICK - 0.004)
    build_extruded_plate("Soundboard_Spruce", sb_pts, Z_SOUNDBOARD - 0.016, Z_SOUNDBOARD, bevel_w=0.002, mat=mat_spruce, parent=interior, smooth=False)

    # Classic Viennese cast-iron plate with 5 rounded acoustic sound-windows
    plate_pts = inset_polygon(outer_pts, RIM_THICK + 0.022)
    viennese_holes = [
        circle_hole(-0.56, 1.10, 0.095, segs=22),
        circle_hole(-0.22, 1.24, 0.105, segs=22),
        circle_hole(0.06, 0.92, 0.082, segs=20),
        circle_hole(-0.34, 0.68, 0.084, segs=20),
        circle_hole(-0.62, 0.56, 0.068, segs=18),
    ]
    build_extruded_plate("CastIronPlate_Base", plate_pts, Z_PLATE_BASE - 0.012, Z_PLATE_BASE + 0.012, bevel_w=0.004, holes_poly=viennese_holes, mat=mat_gold_plate, parent=interior)

    # Massive radiating imperial struts anchored inside the 2.90 m frame
    strut_defs = [
        ((-0.68, -0.46), (-0.72, 1.22), 0.030),
        ((-0.34, -0.46), (-0.38, 1.44), 0.032),
        ((0.02, -0.46), (0.08, 1.22), 0.030),
        ((0.36, -0.46), (0.34, 0.48), 0.026),
        ((0.60, -0.46), (0.56, 0.02), 0.022),
    ]
    for i, (p0, p1, w) in enumerate(strut_defs):
        add_cylinder(f"Plate_Strut_{i}", (p0[0], p0[1], Z_PLATE_BASE + 0.026), (p1[0], p1[1], Z_PLATE_BASE + 0.026), w * 0.64, w * 0.52, segs=8, mat=mat_gold_plate, parent=interior)

    add_box("Plate_Crossbar", (-0.04, -0.35, Z_PLATE_BASE + 0.027), (1.36, 0.070, 0.030), mat_gold_plate, parent=interior, bevel_w=0.004)
    add_3d_text(
        "Plate_Logo_Imperial",
        "BÖSENDORFER · 290 IMPERIAL",
        FONT_SERIF_BOLD,
        size=0.034,
        extrude=0.0012,
        location=(-0.18, 0.24, Z_PLATE_BASE + 0.032),
        rotation=(0.0, 0.0, math.radians(-10)),
        mat=mat_ebony_satin,
        parent=interior,
        space_char=1.10,
    )

    # Extra-wide pinblock + 6 staggered rows of nickel tuning pins
    add_box("Pinblock_Deck", (0.0, -0.60, Z_PLATE_BASE + 0.019), (1.44, 0.25, 0.022), mat_gold_plate, parent=interior, bevel_w=0.004)
    bm_pins = bmesh.new()
    for row in range(6):
        py = -0.690 + row * 0.026
        for col in range(34):
            px = -0.66 + col * 0.040 + (row % 2) * 0.014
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
                matrix=Matrix.Translation((px, py, Z_PLATE_BASE + 0.043)),
            )
    m_pins = bpy.data.meshes.new("TuningPins")
    bm_pins.to_mesh(m_pins)
    bm_pins.free()
    link_obj(bpy.data.objects.new("TuningPins", m_pins), parent=interior, mat=mat_nickel, smooth=True)

    # Curved Austrian spruce/ebony bridges + deep crimson rear hitch-pin felt
    bridge_treble = [(-0.48, 1.24), (-0.28, 0.84), (-0.04, 0.44), (0.20, 0.10), (0.44, -0.16), (0.64, -0.34)]
    for i in range(len(bridge_treble) - 1):
        p0, p1 = bridge_treble[i], bridge_treble[i + 1]
        add_cylinder(f"Bridge_Treble_{i}", (p0[0], p0[1], Z_PLATE_BASE + 0.025), (p1[0], p1[1], Z_PLATE_BASE + 0.025), 0.019, 0.019, segs=8, mat=mat_ebony_satin, parent=interior)
        add_cylinder(f"Felt_Tail_{i}", (p0[0] - 0.03, p0[1] + 0.14, Z_STRINGS - 0.005), (p1[0] - 0.03, p1[1] + 0.14, Z_STRINGS - 0.005), 0.0075, 0.0075, segs=8, mat=mat_felt_red, parent=interior)

    # Treble steel strings
    safe_string_poly = inset_polygon(outer_pts, RIM_THICK + 0.050)
    bm_steel = bmesh.new()
    for i in range(60):
        t = i / 59.0
        sx0 = -0.34 + t * 0.99
        sy0 = -0.52
        sx1 = -0.38 + t * 1.00
        max_safe_y = max_y_at_x(safe_string_poly, sx1)
        if not max_safe_y or max_safe_y <= sy0 + 0.16:
            continue
        if sx1 < -0.16:
            sy1 = min(1.37, max_safe_y - 0.026)
        elif sx1 < 0.20:
            sy1 = min(1.30, max_safe_y - 0.036)
        else:
            sy1 = min(max_safe_y - 0.045, 1.16 - (sx1 - 0.20) * 2.35)
        if sy1 <= sy0 + 0.16 or not point_in_poly(sx1, sy1, safe_string_poly):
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

    # Extra-long overstrung copper sub-bass strings (including deep C0–G#0 choir!)
    bm_copper = bmesh.new()
    for i in range(35):
        t = i / 34.0
        bx0 = -0.71 + t * 0.38
        by0 = -0.52
        bx1 = -0.22 + t * 0.42
        max_safe_y = max_y_at_x(safe_string_poly, bx1)
        by1 = min(1.36 - t * 0.44, (max_safe_y - 0.035) if max_safe_y else 0.65)
        if by1 <= by0 + 0.18 or not point_in_poly(bx1, by1, safe_string_poly):
            continue
        v0 = Vector((bx0, by0, Z_BASS_STRINGS))
        v1 = Vector((bx1, by1, Z_BASS_STRINGS))
        d = v1 - v0
        q = Vector((0, 0, 1)).rotation_difference(d.normalized())
        mat_b = Matrix.Translation((v0 + v1) * 0.5) @ q.to_matrix().to_4x4()
        # Extra thick wound copper on the deepest sub-contra C0 strings!
        r = 0.0033 - t * 0.0012
        bmesh.ops.create_cone(bm_copper, cap_ends=False, segments=5, radius1=r, radius2=r, depth=d.length, matrix=mat_b)
    m_copper = bpy.data.meshes.new("Strings_Bass_Copper")
    bm_copper.to_mesh(m_copper)
    bm_copper.free()
    link_obj(bpy.data.objects.new("Strings_Bass_Copper", m_copper), parent=interior, mat=mat_copper, smooth=True)

    # 57 wool felt hammer heads aligned across the FULL 97-key strike span!
    bm_ham = bmesh.new()
    for i in range(TOTAL_NATURAL_COUNT):
        t = i / (TOTAL_NATURAL_COUNT - 1)
        hx = X_KEYS_LEFT + t * TOTAL_KEY_WIDTH
        hy = -0.45 + t * 0.03
        bmesh.ops.create_cube(
            bm_ham,
            size=1.0,
            matrix=Matrix.Translation((hx, hy, Z_STRINGS - 0.022)) @ Matrix.Diagonal((0.014, 0.031, 0.024, 1.0)),
        )
    m_ham = bpy.data.meshes.new("Hammers_Felt_White")
    bm_ham.to_mesh(m_ham)
    bm_ham.free()
    link_obj(bpy.data.objects.new("Hammers_Felt_White", m_ham), parent=interior, mat=mat_felt_white, smooth=True)

    # Extended dampers covering the 9 extra sub-bass notes + standard dampers
    bm_damp = bmesh.new()
    for i in range(49):
        t = i / 48.0
        dx = -0.66 + t * 1.12
        dy = -0.39 + t * 0.04
        bmesh.ops.create_cube(
            bm_damp,
            size=1.0,
            matrix=Matrix.Translation((dx, dy, Z_STRINGS + 0.022)) @ Matrix.Diagonal((0.015, 0.074, 0.020, 1.0)),
        )
    m_damp = bpy.data.meshes.new("Dampers")
    bm_damp.to_mesh(m_damp)
    bm_damp.free()
    link_obj(bpy.data.objects.new("Dampers", m_damp), parent=interior, mat=mat_ebony_satin, smooth=False)

    add_box("Damper_FeltRail", (-0.10, -0.43, Z_STRINGS + 0.012), (1.18, 0.017, 0.012), mat_felt_red, parent=interior, rot=(0, 0, 0.036), bevel_w=0.002)
    add_cylinder("Lid_Socket_Brass", (0.740, -0.310, Z_RIM_TOP - 0.006), (0.740, -0.310, Z_RIM_TOP + 0.009), 0.023, 0.021, segs=20, mat=mat_brass, parent=interior)


def build_imperial_lid_and_prop(outer_pts, mat_ebony_gloss, mat_brass, mat_felt_red, parent):
    """High-polish Bösendorfer concert lid with crisp solid brass hinges & full-stick prop."""
    lid_outer = inset_polygon(outer_pts, -0.012)
    lid_pivot = bpy.data.objects.new("Lid_Pivot", None)
    lid_pivot.location = (-HALF_W, 0.0, Z_RIM_TOP)
    lid_pivot.rotation_euler = (0.0, -math.radians(LID_OPEN_DEG), 0.0)
    link_obj(lid_pivot, parent=parent)

    lid_local = [(x + HALF_W, y) for (x, y) in lid_outer]
    main_pts = [(x, y) for (x, y) in lid_local if y >= -0.62]

    build_extruded_plate("Lid_Main_Gloss", main_pts, 0.0, LID_THICK, bevel_w=0.0018, mat=mat_ebony_gloss, parent=lid_pivot, smooth=True)

    # Folded front flap spanning full 1.68 m width
    flap_pts = [(0.02, -0.61), (1.655, -0.61), (1.655, -0.35), (1.622, -0.25), (0.02, -0.25)]
    build_extruded_plate("Lid_FrontFlap_Folded", flap_pts, LID_THICK + 0.002, LID_THICK * 1.9, bevel_w=0.0015, mat=mat_ebony_gloss, parent=lid_pivot, smooth=True)

    for hx in (0.32, 0.84, 1.36):
        add_cylinder(f"Lid_FlapHinge_{hx:.2f}", (hx - 0.048, -0.615, LID_THICK + 0.001), (hx + 0.048, -0.615, LID_THICK + 0.001), 0.007, 0.007, segs=12, mat=mat_brass, parent=lid_pivot)
    for hy in (-0.54, -0.04, 0.48, 0.98):
        add_cylinder(f"Lid_BassHinge_{hy:.2f}", (-HALF_W - 0.012, hy - 0.050, Z_RIM_TOP), (-HALF_W - 0.012, hy + 0.050, Z_RIM_TOP), 0.009, 0.009, segs=16, mat=mat_brass, parent=parent)

    socket_world = Vector((0.740, -0.310, Z_RIM_TOP + 0.004))
    dx_local = 1.54
    rad = math.radians(LID_OPEN_DEG)
    contact_world = Vector((
        -HALF_W + dx_local * math.cos(rad),
        -0.310,
        Z_RIM_TOP + dx_local * math.sin(rad) + 0.002,
    ))
    add_cylinder("Lid_PropStick", socket_world, contact_world, 0.012, 0.0145, segs=16, mat=mat_ebony_gloss, parent=parent)
    stick_dir = (contact_world - socket_world).normalized()
    add_cylinder("Lid_PropStick_TipBot", socket_world, socket_world + stick_dir * 0.034, 0.0132, 0.0132, segs=16, mat=mat_brass, parent=parent)
    add_cylinder("Lid_PropStick_TipTop", contact_world - stick_dir * 0.034, contact_world, 0.0155, 0.0155, segs=16, mat=mat_brass, parent=parent)
    add_cylinder("Lid_UnderCup", (dx_local, -0.310, -0.010), (dx_local, -0.310, 0.002), 0.023, 0.021, segs=16, mat=mat_brass, parent=lid_pivot)
    add_cylinder("Lid_UnderFelt", (dx_local, -0.310, -0.012), (dx_local, -0.310, -0.009), 0.019, 0.019, segs=16, mat=mat_felt_red, parent=lid_pivot)


def build_bosendorfer_side_logos(mat_brass, parent):
    """Refined gold Bösendorfer serif italic lettering on BOTH bass spine & treble cheek."""
    add_3d_text(
        "Rim_Logo_Bosendorfer_Bass",
        "Bösendorfer",
        FONT_SERIF_ITALIC,
        size=0.078,
        extrude=0.0012,
        location=(-HALF_W - 0.003, 0.24, (Z_RIM_BOT + Z_RIM_TOP) * 0.5 + 0.02),
        rotation=(math.pi * 0.5, 0.0, -math.pi * 0.5),
        mat=mat_brass,
        parent=parent,
        space_char=1.06,
    )
    add_3d_text(
        "Rim_Logo_Bosendorfer_Treble",
        "Bösendorfer",
        FONT_SERIF_ITALIC,
        size=0.064,
        extrude=0.0012,
        location=(HALF_W + 0.003, -0.62, (Z_RIM_BOT + Z_RIM_TOP) * 0.5 + 0.02),
        rotation=(math.pi * 0.5, 0.0, math.pi * 0.5),
        mat=mat_brass,
        parent=parent,
        space_char=1.05,
    )


def build_imperial_under_bracing(outer_pts, mat_spruce, mat_ebony_satin, parent):
    bottom_pts = inset_polygon(outer_pts, RIM_THICK - 0.010)
    build_extruded_plate("UnderCase_Bottom", bottom_pts, Z_RIM_BOT + 0.012, Z_RIM_BOT + 0.048, bevel_w=0.002, mat=mat_ebony_satin, parent=parent, smooth=False)
    braces = [
        ((-0.58, -0.48), (-0.62, 1.24)),
        ((-0.30, -0.48), (-0.32, 1.42)),
        ((0.02, -0.48), (0.00, 1.18)),
        ((0.30, -0.48), (0.20, 0.62)),
        ((0.56, -0.48), (0.40, 0.16)),
    ]
    for i, (p0, p1) in enumerate(braces):
        add_cylinder(f"UnderBrace_{i}", (p0[0], p0[1], Z_RIM_BOT + 0.014), (p1[0], p1[1], Z_RIM_BOT + 0.014), 0.038, 0.034, segs=4, mat=mat_spruce, parent=parent)


def build_viennese_artist_bench(center_x, center_y, mat_ebony_gloss, mat_leather, mat_brass, mat_steel, parent):
    """Classic Viennese diamond-tufted black leather concert artist bench."""
    bench = bpy.data.objects.new("Viennese_Artist_Bench", None)
    bench.location = (center_x, center_y, 0.0)
    link_obj(bench, parent=parent)

    bw = 0.600
    bd = 0.415
    z_apron_bot = 0.322
    z_apron_top = 0.400
    z_cush_base = 0.418
    z_cush_top = 0.500

    lx = bw * 0.5 - 0.036
    ly = bd * 0.5 - 0.036
    for idx, (sx, sy) in enumerate(((-1, -1), (1, -1), (-1, 1), (1, 1))):
        px, py = sx * lx, sy * ly
        mesh = bpy.data.meshes.new(f"Bench_Leg_{idx}")
        bm = bmesh.new()
        rings = [
            (0.016, 0.017, 0.004),
            (0.055, 0.019, 0.004),
            (0.255, 0.027, 0.005),
            (z_apron_bot + 0.022, 0.030, 0.005),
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
        add_box(f"Bench_Foot_{idx}", (px, py, 0.009), (0.034, 0.034, 0.018), mat_brass, parent=bench, bevel_w=0.002)

    add_box("Bench_Apron", (0, 0, (z_apron_bot + z_apron_top) * 0.5), (bw, bd, z_apron_top - z_apron_bot), mat_ebony_gloss, parent=bench, bevel_w=0.0016)
    add_box("Bench_LiftCore", (0, 0, (z_apron_top + z_cush_base) * 0.5), (bw - 0.080, bd - 0.080, 0.020), mat_steel, parent=bench, bevel_w=0.0008)
    add_box("Bench_SeatFrame", (0, 0, z_cush_base - 0.008), (bw + 0.004, bd + 0.004, 0.020), mat_ebony_gloss, parent=bench, bevel_w=0.0012)

    z_knob = (z_apron_bot + z_apron_top) * 0.5
    for side in (-1, 1):
        xf = side * (bw * 0.5)
        add_cylinder(f"Bench_KnobStem_{side}", (xf, 0, z_knob), (xf + side * 0.010, 0, z_knob), 0.018, 0.017, segs=20, mat=mat_brass, parent=bench)
        add_cylinder(f"Bench_KnobBody_{side}", (xf + side * 0.010, 0, z_knob), (xf + side * 0.032, 0, z_knob), 0.027, 0.025, segs=24, mat=mat_ebony_gloss, parent=bench)
        add_cylinder(f"Bench_KnobCap_{side}", (xf + side * 0.031, 0, z_knob), (xf + side * 0.035, 0, z_knob), 0.017, 0.017, segs=20, mat=mat_brass, parent=bench)

    # Diamond-tufted leather cushion (authentic classic Viennese style)
    cw = bw + 0.014
    cd = bd + 0.014
    nx, ny = 30, 22
    tuft_pts = [
        (-0.18, -0.078), (0.0, -0.078), (0.18, -0.078),
        (-0.09, 0.0), (0.09, 0.0),
        (-0.18, 0.078), (0.0, 0.078), (0.18, 0.078),
    ]
    mesh_c = bpy.data.meshes.new("Bench_Leather_Tufted")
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
            dome = 0.018 * (1.0 - 0.35 * (ux**2 + uy**2) * 0.5)
            dimple = 0.0
            for (tx, ty) in tuft_pts:
                d2 = (vx - tx)**2 + (vy - ty)**2
                dimple += 0.015 * math.exp(-d2 / 0.0011)
            vz = z_cush_base + max(0.009, (z_cush_top - z_cush_base - 0.014) * edge + dome * max(0.0, edge) - dimple * edge)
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
    link_obj(bpy.data.objects.new("Bench_Leather_Tufted", mesh_c), parent=bench, mat=mat_leather, smooth=True)

    # Leather buttons seated inside each tuft dimple
    for ti, (tx, ty) in enumerate(tuft_pts):
        add_cylinder(f"Bench_Button_{ti}", (tx, ty, z_cush_top - 0.017), (tx, ty, z_cush_top - 0.011), 0.008, 0.007, segs=12, mat=mat_ebony_gloss, parent=bench)


# ---------------------------------------------------------------------------
# Main build & GLB export
# ---------------------------------------------------------------------------
def main():
    clear_scene()

    spruce_tex = os.path.join(TEX_DIR, "imperial_spruce.png")
    plate_tex = os.path.join(TEX_DIR, "imperial_plate.png")
    leather_tex = os.path.join(TEX_DIR, "imperial_bench_leather.png")
    make_austrian_spruce_texture(spruce_tex, 512)
    make_viennese_gold_plate_texture(plate_tex, 512)
    make_tufted_leather_texture(leather_tex, 512)

    # Curated Bösendorfer 290 Imperial PBR materials (aligned with PianoModel.tsx tuning!)
    mat_ebony_gloss = make_pbr_mat("Piano_Ebony_Gloss", (0.010, 0.010, 0.012), metallic=0.03, roughness=0.075, clearcoat=1.0, clearcoat_rough=0.035)
    mat_ebony_satin = make_pbr_mat("Piano_Ebony_Satin", (0.025, 0.023, 0.024), metallic=0.0, roughness=0.46)
    mat_ebony_sharp = make_pbr_mat("Piano_Ebony_Sharp", (0.018, 0.017, 0.019), metallic=0.0, roughness=0.52)
    # Slightly lighter warm satin charcoal-ebony for the 5 extra bass natural keys (C0–G0)
    # so every extra key stays unmistakably distinct from the 4 raised matte-black sharps (C#0–G#0)
    mat_bass_natural = make_pbr_mat("Piano_Key_BassNatural", (0.056, 0.052, 0.050), metallic=0.0, roughness=0.28, clearcoat=0.42, clearcoat_rough=0.18)
    mat_bass_sharp = make_pbr_mat("Piano_Key_BassSharp", (0.012, 0.012, 0.014), metallic=0.0, roughness=0.60)
    mat_leather = make_pbr_mat("Bench_Leather_Black", (0.042, 0.039, 0.038), metallic=0.0, roughness=0.44, clearcoat=0.12, clearcoat_rough=0.38, tex_path=leather_tex)
    mat_ivory = make_pbr_mat("Piano_Key_Ivory", (0.94, 0.91, 0.85), metallic=0.0, roughness=0.22, clearcoat=0.36, clearcoat_rough=0.16)
    mat_brass = make_pbr_mat("Piano_Brass_Gold", (0.81, 0.64, 0.30), metallic=0.96, roughness=0.20)
    mat_gold_plate = make_pbr_mat("Piano_Plate_GoldBronze", (0.84, 0.66, 0.30), metallic=0.84, roughness=0.30, tex_path=plate_tex)
    mat_spruce = make_pbr_mat("Piano_Soundboard_Spruce", (0.82, 0.56, 0.28), metallic=0.0, roughness=0.46, clearcoat=0.22, clearcoat_rough=0.28, tex_path=spruce_tex)
    mat_steel = make_pbr_mat("Piano_Strings_Steel", (0.84, 0.85, 0.88), metallic=0.98, roughness=0.18)
    mat_copper = make_pbr_mat("Piano_Strings_Copper", (0.82, 0.45, 0.26), metallic=0.96, roughness=0.24)
    mat_nickel = make_pbr_mat("Piano_TuningPins_Nickel", (0.78, 0.79, 0.82), metallic=0.95, roughness=0.24)
    mat_felt_red = make_pbr_mat("Piano_Felt_Crimson", (0.44, 0.028, 0.042), metallic=0.0, roughness=0.95)
    mat_felt_white = make_pbr_mat("Piano_Hammer_Felt", (0.91, 0.88, 0.82), metallic=0.0, roughness=0.93)
    mat_dark_iron = make_pbr_mat("Piano_Iron_Matte", (0.10, 0.10, 0.11), metallic=0.65, roughness=0.58)

    root = bpy.data.objects.new("Bosendorfer_Imperial_290", None)
    link_obj(root)

    outer_pts = get_imperial_290_outer_rim_points()
    inner_pts = inset_polygon(outer_pts, RIM_THICK)

    # 1. Outer bent Resonance Case rim (2.90 m x 1.68 m)
    build_extruded_ring("Case_Rim_Shell", outer_pts, inner_pts, Z_RIM_BOT, Z_RIM_TOP, bevel_w=0.0024, mat=mat_ebony_gloss, parent=root)

    # 2. Under-case spruce bracing
    build_imperial_under_bracing(outer_pts, mat_spruce, mat_ebony_satin, parent=root)

    # 3. Austrian spruce soundboard, sand-cast Viennese gold harp, extended copper strings, 57 hammers
    build_imperial_interior_harp(
        outer_pts, inner_pts, mat_spruce, mat_gold_plate, mat_ebony_satin,
        mat_steel, mat_copper, mat_nickel, mat_felt_red, mat_felt_white, mat_brass, parent=root,
    )

    # 4. Authentic 97-key keyboard (52 ivory + 36 sharp + 5 extra bass natural + 4 extra bass sharp)
    #    + signature hinged bass-key cover flap folded upright on the far-left cheek!
    build_imperial_keyboard_97(
        mat_ivory, mat_ebony_sharp, mat_bass_natural, mat_bass_sharp,
        mat_ebony_gloss, mat_ebony_satin, mat_felt_red, mat_brass, parent=root,
    )

    # 5. Classic Viennese pierced fretwork music desk
    build_viennese_music_desk(mat_ebony_gloss, mat_ebony_satin, mat_brass, parent=root)

    # 6. High-gloss Bösendorfer concert lid + full-stick prop & brass hinges
    build_imperial_lid_and_prop(outer_pts, mat_ebony_gloss, mat_brass, mat_felt_red, parent=root)

    # 7. Antique-gold Bösendorfer serif italic side logos
    build_bosendorfer_side_logos(mat_brass, parent=root)

    # 8. Three octagonal spade-tapered legs with signature tall brass cuffs & double-wheel casters
    build_bosendorfer_leg_with_caster("Leg_Bass_Front", -0.680, -0.905, mat_ebony_gloss, mat_brass, mat_dark_iron, parent=root)
    build_bosendorfer_leg_with_caster("Leg_Treble_Front", 0.680, -0.905, mat_ebony_gloss, mat_brass, mat_dark_iron, parent=root)
    build_bosendorfer_leg_with_caster("Leg_Tail_Rear", -0.255, 1.320, mat_ebony_gloss, mat_brass, mat_dark_iron, parent=root)

    # 9. Traditional Viennese pedal lyre & 3 sculpted brass pedals
    build_bosendorfer_lyre_and_pedals(mat_ebony_gloss, mat_brass, mat_felt_red, parent=root)

    # 10. Classic Viennese diamond-tufted black leather artist bench aligned to Middle C
    build_viennese_artist_bench(0.059, -1.775, mat_ebony_gloss, mat_leather, mat_brass, mat_steel, parent=root)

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

    print("=== Bösendorfer 290 Imperial (97 Keys) Built ===")
    print(f"Meshes: {len(mesh_objs)} | Vertices: {total_verts} | Triangles: {total_tris}")
    print(f"Bounds (m): W={max_co.x - min_co.x:.3f}, L={max_co.y - min_co.y:.3f}, H={max_co.z - min_co.z:.3f}")
    print(f"Key meshes: White_52 + Black_36 + BassNatural_5 + BassSharp_4 = 97 keys")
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
