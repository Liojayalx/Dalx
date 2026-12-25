"""Renders the PC on the dashboard: one transparent layer per part, plus accent masks and fan rotors.

Run with Blender 5.3's Python module:  pip install bpy pillow numpy && python art/pc.py [--draft]
The camera has no perspective, so moving a part in 3D is the same as sliding its layer in the app.
"""
import json
import math
import sys
import tempfile
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from PIL import Image

DRAFT = "--draft" in sys.argv
OUT = Path(__file__).parent.parent / "src/renderer/src/assets/pc"
TMP = Path(tempfile.mkdtemp())
SIZE = 1200  # pixels of the square camera view
VIEW = 7.4  # how much of the scene it shows
CENTER = Vector((0, 0, 2.3))
CAMERA = Vector((0.62, -1, 0.42)).normalized()

# how far each part moves in the exploded view
EXPLODE = {  # drawn in this order, back to front
    "case": (0, 0, 0),
    "motherboard": (-0.1, -0.9, 0.35),
    "storage": (0.55, -1.2, 0.25),
    "cpu": (-1.7, -2.2, 1.05),
    "ram": (0.5, -1.7, 0.75),
    "cooler": (-2.5, -3.2, 1.3),
    "gpu": (0.1, -3.3, -0.35),
    "roof": (0, 0, 1.5),
    "front": (1.7, 0, 0),
    "glass": (-1.5, -5.4, -0.3),
}

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


# ---------- materials ----------
def material(name, color, metal=0.0, rough=0.5, alpha=1.0, brushed=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    b = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    b.inputs["Alpha"].default_value = alpha
    if brushed:
        coord = nodes.new("ShaderNodeTexCoord")
        stretch = nodes.new("ShaderNodeMapping")
        stretch.inputs["Scale"].default_value = (2, 60, 60)
        noise = nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 3
        ramp = nodes.new("ShaderNodeMapRange")
        ramp.inputs["To Min"].default_value = rough - 0.1
        ramp.inputs["To Max"].default_value = rough + 0.14
        links.new(coord.outputs["Object"], stretch.inputs["Vector"])
        links.new(stretch.outputs["Vector"], noise.inputs["Vector"])
        links.new(noise.outputs[0], ramp.inputs["Value"])
        links.new(ramp.outputs[0], b.inputs["Roughness"])
    return m


TITANIUM = material("titanium", (0.42, 0.46, 0.5), 1, 0.34, brushed=True)
STEEL = material("steel", (0.62, 0.66, 0.7), 1, 0.24)
GUNMETAL = material("gunmetal", (0.1, 0.115, 0.135), 0.9, 0.42, brushed=True)
PLASTIC = material("plastic", (0.016, 0.019, 0.024), 0, 0.42)
PCB = material("pcb", (0.012, 0.022, 0.032), 0.1, 0.5)
COPPER = material("copper", (0.72, 0.33, 0.17), 1, 0.26)
GOLD = material("gold", (0.8, 0.56, 0.22), 1, 0.3)
GLASS = material("glass", (0.3, 0.42, 0.5), 0, 0.06, alpha=0.07)
ACCENT = bpy.data.materials.new("accent")
ACCENT.use_nodes = True
ACCENT.node_tree.nodes.clear()
_e = ACCENT.node_tree.nodes.new("ShaderNodeEmission")
_e.inputs["Strength"].default_value = 1
_o = ACCENT.node_tree.nodes.new("ShaderNodeOutputMaterial")
ACCENT.node_tree.links.new(_e.outputs[0], _o.inputs[0])


# ---------- shapes ----------
def finish(o, part, mat, bevel):
    o.data.materials.append(mat)
    o["part"] = part
    if bevel:
        mod = o.modifiers.new("bevel", "BEVEL")
        mod.width, mod.segments, mod.limit_method = bevel, 3, "ANGLE"
        for p in o.data.polygons:
            p.use_smooth = True
        o.modifiers.new("normals", "WEIGHTED_NORMAL")
    return o


def box(part, mat, x, y, z, bevel=0.02):
    """x, y and z are (from, to)."""
    corners = [(a, b, c) for a in x for b in y for c in z]
    faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    mesh = bpy.data.meshes.new(part)
    mesh.from_pydata(corners, [], faces)
    o = bpy.data.objects.new(part, mesh)
    scene.collection.objects.link(o)
    smallest = min(abs(a[1] - a[0]) for a in (x, y, z))
    return finish(o, part, mat, min(bevel, smallest * 0.3))


def tube(part, mat, center, axis, radius, depth, inner=0.0, sides=72, bevel=0.01):
    """A disc, or a ring when inner is set."""
    axis = Vector(axis)
    side = axis.orthogonal().normalized()
    up = axis.cross(side)
    ring = lambda r, d: [
        Vector(center) + axis * d + (side * math.cos(a) + up * math.sin(a)) * r
        for a in (2 * math.pi * i / sides for i in range(sides))
    ]
    h = depth / 2
    if inner:
        verts = ring(radius, -h) + ring(radius, h) + ring(inner, h) + ring(inner, -h)
        faces = [
            (k * sides + i, k * sides + (i + 1) % sides, ((k + 1) % 4) * sides + (i + 1) % sides, ((k + 1) % 4) * sides + i)
            for k in range(4)
            for i in range(sides)
        ]
    else:
        verts = ring(radius, -h) + ring(radius, h)
        faces = [(i, (i + 1) % sides, sides + (i + 1) % sides, sides + i) for i in range(sides)]
        faces += [tuple(range(sides))[::-1], tuple(range(sides, 2 * sides))]
    mesh = bpy.data.meshes.new(part)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    o = bpy.data.objects.new(part, mesh)
    scene.collection.objects.link(o)
    return finish(o, part, mat, bevel)


def pipe(part, mat, points, radius):
    curve = bpy.data.curves.new(part, "CURVE")
    curve.dimensions, curve.bevel_depth, curve.bevel_resolution = "3D", radius, 6
    s = curve.splines.new("POLY")
    s.points.add(len(points) - 1)
    for p, c in zip(s.points, points):
        p.co = (*c, 1)
    o = bpy.data.objects.new(part, curve)
    scene.collection.objects.link(o)
    o.data.materials.append(mat)
    o["part"] = part


fans = []


def fan(part, center, axis, radius):
    """Housing only. The blades are a separate picture that the app spins."""
    tube(part, PLASTIC, Vector(center) - Vector(axis) * 0.005, axis, radius * 1.02, 0.02)
    tube(part, GUNMETAL, center, axis, radius * 1.08, 0.1, inner=radius)
    tube(part, ACCENT, Vector(center) + Vector(axis) * 0.052, axis, radius * 1.045, 0.008, inner=radius * 1.01, bevel=0)
    fans.append((part, Vector(center) + Vector(axis) * 0.05, Vector(axis), radius * 0.95))


# ---------- the PC: open side faces -Y, its front faces +X ----------
def build():
    # case
    box("case", GUNMETAL, (-2.2, 2.2), (0.98, 1.06), (0.12, 4.6))  # tray behind the motherboard
    box("case", GUNMETAL, (-2.2, -2.12), (-1.1, 1.0), (0.12, 4.6))
    box("roof", TITANIUM, (-2.25, 2.25), (-1.12, 1.1), (4.52, 4.66), 0.04)
    box("case", TITANIUM, (-2.25, 2.25), (-1.12, 1.1), (0.1, 0.24), 0.04)
    box("case", GUNMETAL, (-2.1, 1.9), (-1.02, 0.96), (0.24, 0.95), 0.03)  # power supply cover
    for i in range(16):
        box("case", PLASTIC, (-1.85 + i * 0.09, -1.81 + i * 0.09), (-1.026, -1.0), (0.4, 0.78), 0)
    box("case", ACCENT, (-0.1, 1.7), (-1.03, -1.0), (0.56, 0.585), 0)
    for part, x in (("case", -2.2), ("front", 2.08)):
        box(part, TITANIUM, (x, x + 0.12), (-1.12, -1.0), (0.2, 4.56), 0.03)
    for x in (-1.9, 1.5):
        for y in (-0.95, 0.65):
            box("case", PLASTIC, (x, x + 0.4), (y, y + 0.3), (0, 0.12))
    # front panel: vertical blades with a light strip
    box("front", PLASTIC, (2.1, 2.16), (-1.0, 1.0), (0.24, 4.52), 0)
    for i in range(15):
        y = -0.98 + i * 0.136
        if i == 7:
            box("front", ACCENT, (2.17, 2.225), (y + 0.02, y + 0.05), (0.3, 4.46), 0)
        else:
            box("front", TITANIUM, (2.14, 2.26), (y, y + 0.07), (0.24, 4.52), 0.015)
    for i in range(20):  # top vents
        box("roof", PLASTIC, (-1.6 + i * 0.13, -1.54 + i * 0.13), (-0.75, 0.75), (4.655, 4.664), 0)
    box("roof", PLASTIC, (1.4, 1.95), (-0.62, -0.46), (4.655, 4.67), 0)
    tube("roof", STEEL, (1.68, -0.8, 4.67), (0, 0, 1), 0.075, 0.03)
    tube("roof", ACCENT, (1.68, -0.8, 4.672), (0, 0, 1), 0.1, 0.012, inner=0.085, bevel=0)

    # motherboard
    y = 0.9
    box("motherboard", PCB, (-2.0, 0.75), (y, y + 0.05), (1.1, 4.35), 0.01)
    box("motherboard", TITANIUM, (-1.98, -1.6), (y - 0.34, y), (2.75, 4.3), 0.04)
    box("motherboard", ACCENT, (-1.83, -1.79), (y - 0.347, y - 0.33), (2.95, 4.1), 0)
    for i in range(9):
        box("motherboard", TITANIUM, (-1.42 + i * 0.115, -1.36 + i * 0.115), (y - 0.26, y), (4.0, 4.28), 0.01)
    box("motherboard", GUNMETAL, (-1.3, -0.5), (y - 0.05, y), (2.75, 3.6), 0.02)
    box("motherboard", STEEL, (-1.2, -0.6), (y - 0.075, y - 0.03), (2.85, 3.5), 0.02)
    box("motherboard", PLASTIC, (-1.12, -0.68), (y - 0.08, y - 0.03), (2.95, 3.4), 0.01)
    for i in range(4):
        box("motherboard", PLASTIC, (-0.3 + i * 0.15, -0.22 + i * 0.15), (y - 0.08, y), (2.65, 4.05), 0.01)
    for z in (2.35, 1.75, 1.3):
        box("motherboard", STEEL, (-1.75, -0.3), (y - 0.1, y), (z, z + 0.11), 0.015)
        box("motherboard", PLASTIC, (-1.72, -0.33), (y - 0.105, y - 0.05), (z + 0.035, z + 0.075), 0)
    box("motherboard", TITANIUM, (-0.1, 0.62), (y - 0.13, y), (1.3, 2.0), 0.04)
    box("motherboard", ACCENT, (0.0, 0.52), (y - 0.137, y - 0.1), (1.62, 1.65), 0)
    box("motherboard", TITANIUM, (-1.6, -0.35), (y - 0.09, y), (1.98, 2.24), 0.03)
    for i in range(14):
        tube("motherboard", STEEL, (-1.45 + (i % 7) * 0.13, y - 0.07, 3.72 + (i // 7) * 0.13), (0, -1, 0), 0.042, 0.13, sides=24)
    box("motherboard", PLASTIC, (0.6, 0.72), (y - 0.16, y), (2.6, 3.5), 0.01)
    for i in range(9):  # traces
        x = -0.28 + i * 0.05
        box("motherboard", GOLD, (x, x + 0.012), (y - 0.004, y), (2.1, 2.55), 0)
        box("motherboard", GOLD, (0.33, 0.58), (y - 0.004, y), (2.72 + i * 0.05, 2.732 + i * 0.05), 0)

    # SSD
    box("storage", GUNMETAL, (0.95, 1.85), (0.84, 0.96), (2.7, 3.95), 0.04)
    box("storage", TITANIUM, (1.03, 1.77), (0.825, 0.86), (2.78, 3.87), 0.02)
    box("storage", ACCENT, (1.12, 1.2), (0.818, 0.84), (2.9, 3.75), 0)
    for i in range(4):
        box("storage", GUNMETAL, (1.32, 1.66), (0.82, 0.84), (3.1 + i * 0.13, 3.15 + i * 0.13), 0)

    # CPU
    box("cpu", PCB, (-1.18, -0.62), (0.79, 0.82), (2.9, 3.46), 0.005)
    box("cpu", STEEL, (-1.12, -0.68), (0.73, 0.8), (2.96, 3.4), 0.03)
    box("cpu", TITANIUM, (-1.05, -0.75), (0.722, 0.74), (3.03, 3.33), 0.01)
    box("cpu", ACCENT, (-1.0, -0.8), (0.716, 0.73), (3.17, 3.19), 0)
    for i in range(8):
        box("cpu", GOLD, (-1.165 + i * 0.068, -1.135 + i * 0.068), (0.786, 0.8), (2.91, 2.94), 0)

    # RAM
    for i in range(4):
        x = -0.3 + i * 0.15
        box("ram", PCB, (x + 0.025, x + 0.055), (0.4, 0.86), (2.7, 4.0), 0)
        box("ram", TITANIUM, (x, x + 0.08), (0.42, 0.78), (2.72, 3.98), 0.02)
        box("ram", ACCENT, (x + 0.01, x + 0.07), (0.37, 0.42), (2.76, 3.94), 0.01)

    # CPU cooler: fins, heat pipes and one fan facing the front of the case
    box("cooler", COPPER, (-1.15, -0.65), (0.6, 0.71), (2.93, 3.43), 0.02)
    for i in range(24):
        box("cooler", STEEL if i % 2 else TITANIUM, (-1.32, -0.62), (-0.78 + i * 0.053, -0.755 + i * 0.053), (2.55, 3.85), 0.004)
    box("cooler", TITANIUM, (-1.36, -0.58), (-0.86, -0.79), (2.5, 3.9), 0.03)
    box("cooler", ACCENT, (-1.2, -0.74), (-0.868, -0.85), (3.19, 3.215), 0)
    for i in range(4):
        x = -1.2 + i * 0.15
        for top, end in ((2.7, 2.98), (3.7, 3.38)):
            pipe("cooler", COPPER, [(x, -0.9, top), (x, 0.5, top), (x, 0.66, end)], 0.035)
    box("cooler", PLASTIC, (-0.6, -0.42), (-0.86, 0.5), (2.5, 3.9), 0.05)
    fan("cooler", (-0.4, -0.18, 3.2), (1, 0, 0), 0.58)

    # graphics card, mounted upright so its fans face the glass
    box("gpu", GUNMETAL, (-1.95, 1.35), (-0.42, -0.36), (1.02, 2.4), 0.02)
    for i in range(44):
        box("gpu", STEEL, (-1.85 + i * 0.071, -1.83 + i * 0.071), (-0.7, -0.42), (1.08, 2.34), 0)
    box("gpu", TITANIUM, (-1.95, 1.35), (-0.84, -0.7), (1.0, 2.42), 0.05)
    box("gpu", TITANIUM, (-1.95, 1.35), (-0.78, -0.38), (2.36, 2.44), 0.03)
    box("gpu", ACCENT, (-0.6, 0.9), (-0.6, -0.54), (2.438, 2.446), 0)
    box("gpu", STEEL, (-2.02, -1.95), (-0.85, -0.3), (0.98, 2.44), 0.01)
    for x in (-1.36, -0.3, 0.76):
        fan("gpu", (x, -0.86, 1.71), (0, -1, 0), 0.46)
    for x in (-0.83, 0.23):
        box("gpu", GUNMETAL, (x - 0.09, x + 0.09), (-0.855, -0.83), (1.06, 1.34), 0.01)
        box("gpu", GUNMETAL, (x - 0.09, x + 0.09), (-0.855, -0.83), (2.08, 2.36), 0.01)

    # side panel
    box("glass", GLASS, (-2.12, 2.12), (-1.17, -1.13), (0.26, 4.5), 0.01)
    for z in (0.22, 4.46):
        box("glass", TITANIUM, (-2.2, 2.2), (-1.19, -1.12), (z, z + 0.08), 0.02)
    for x in (-2.2, 2.12):
        box("glass", TITANIUM, (x, x + 0.08), (-1.19, -1.12), (0.22, 4.54), 0.02)


def build_rotor():
    """Seen from the front, at the origin."""
    verts, faces = [], []
    for blade in range(9):
        start = len(verts)
        for i in range(13):
            r = 0.24 + 0.74 * i / 12
            sweep = 2 * math.pi * blade / 9 + 0.55 * (i / 12) ** 1.5
            for j in range(7):
                a = sweep + (j / 6 - 0.5) * (0.62 - 0.14 * i / 12)
                verts.append((r * math.cos(a), -0.16 * (j / 6 - 0.5) - 0.02 * math.sin(j / 6 * math.pi), r * math.sin(a)))
        for i in range(12):
            for j in range(6):
                k = start + i * 7 + j
                faces.append((k, k + 1, k + 8, k + 7))
    mesh = bpy.data.meshes.new("rotor")
    mesh.from_pydata(verts, [], faces)
    for p in mesh.polygons:
        p.use_smooth = True
    o = bpy.data.objects.new("rotor", mesh)
    scene.collection.objects.link(o)
    finish(o, "rotor", GUNMETAL, 0)
    o.modifiers.new("thickness", "SOLIDIFY").thickness = 0.02
    tube("rotor", GUNMETAL, (0, -0.08, 0), (0, -1, 0), 0.27, 0.16, bevel=0.03)
    tube("rotor", STEEL, (0, -0.17, 0), (0, -1, 0), 0.15, 0.02)


# ---------- camera, light, output ----------
def aim(o, direction):
    o.rotation_euler = direction.to_track_quat("Z", "Y").to_euler()


def light(position, size, power, color=(1, 1, 1)):
    data = bpy.data.lights.new("area", "AREA")
    data.shape, data.size, data.size_y, data.energy, data.color = "RECTANGLE", *size, power, color
    o = bpy.data.objects.new("area", data)
    o.location = position
    aim(o, Vector(position) - CENTER)
    scene.collection.objects.link(o)


camera_data = bpy.data.cameras.new("camera")
camera_data.type = "ORTHO"
camera = bpy.data.objects.new("camera", camera_data)
scene.collection.objects.link(camera)
scene.camera = camera


def look(center, direction, view, size):
    camera_data.ortho_scale = view
    camera.location = center + direction * 20
    aim(camera, direction)
    scene.render.resolution_x = scene.render.resolution_y = size
    bpy.context.view_layer.update()


world = bpy.data.worlds.new("world")
world.use_nodes = True
background = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
background.inputs[0].default_value = (0.3, 0.36, 0.45, 1)
background.inputs[1].default_value = 0.38
scene.world = world
light((7, -5, 9), (4, 6), 1150, (1, 0.97, 0.93))
light((-7, -8, 5), (2, 8), 700, (0.75, 0.87, 1))
light((3, -11, 1), (8, 1.5), 260)

scene.render.engine = "CYCLES"
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"


def render(name, part, accents_only=False):
    for o in scene.objects:
        if o.type not in ("MESH", "CURVE"):
            continue
        accent = o.data.materials[0] == ACCENT
        o.hide_render = o["part"] != part or (accent and not accents_only)
        o.is_holdout = accents_only and not accent
    scene.cycles.samples = 12 if DRAFT or accents_only else 72
    scene.view_settings.view_transform = "Standard" if accents_only else "AgX"
    scene.view_settings.look = "None" if accents_only else "AgX - Medium High Contrast"
    scene.render.filepath = str(TMP / f"{name}.png")
    bpy.ops.render.render(write_still=True)
    return Image.open(scene.render.filepath).convert("RGBA")


def screen(point):
    """3D position to pixels in the camera view."""
    local = camera.matrix_world.inverted() @ Vector(point)
    return [SIZE / 2 + local.x / VIEW * SIZE, SIZE / 2 - local.y / VIEW * SIZE]


def hull(alpha):
    """Outline of the picture, used as the clickable area."""
    ys, xs = np.nonzero(alpha > 40)
    pts = sorted({(int(x), int(y)) for x, y in zip(xs, ys) if x % 6 == 0 or y % 6 == 0})
    def half(points):
        out = []
        for p in points:
            while len(out) > 1 and (out[-1][0] - out[-2][0]) * (p[1] - out[-2][1]) - (out[-1][1] - out[-2][1]) * (p[0] - out[-2][0]) <= 0:
                out.pop()
            out.append(p)
        return out[:-1]
    return half(pts) + half(pts[::-1])


build()
build_rotor()
OUT.mkdir(parents=True, exist_ok=True)
look(CENTER, CAMERA, VIEW, SIZE)
quality = dict(quality=86, method=6)
layers = []
for part, move in EXPLODE.items():
    picture = render(part, part)
    left, top, right, bottom = box_ = picture.getchannel("A").point(lambda a: 255 * (a > 4)).getbbox()
    picture = picture.crop(box_)
    picture.save(OUT / f"{part}.webp", **quality)
    mask = render(f"{part}-accent", part, True).crop(box_)
    mask.save(OUT / f"{part}-accent.webp", **quality)
    w, h = picture.size
    origin, moved = screen((0, 0, 0)), screen(move)
    layers.append({
        "part": part, "x": left, "y": top, "width": w, "height": h,
        "move": [round(b - a) for a, b in zip(origin, moved)],
        "outline": [[round(100 * x / w, 1), round(100 * y / h, 1)] for x, y in hull(np.array(picture.getchannel("A")))],
        "fans": [],
    })
for part, center, axis, radius in fans:
    layer = next(l for l in layers if l["part"] == part)
    right = Vector((0, 0, 1)).cross(axis)  # the fan's own right and up, as seen from its front
    c, r, u = (screen(p) for p in (center, center + right * radius, center + Vector((0, 0, radius))))
    # CSS matrix(a, b, c, d, x, y) for a 1x1 picture centred on the fan
    layer["fans"].append([round(v, 2) for v in (r[0] - c[0], r[1] - c[1], c[0] - u[0], c[1] - u[1], c[0] - layer["x"], c[1] - layer["y"])])
look(Vector((0, 0, 0)), Vector((0, -1, 0)), 2, 320)
render("rotor", "rotor").save(OUT / "rotor.webp", **quality)
(OUT / "layers.json").write_text(json.dumps({"size": SIZE, "layers": layers}) + "\n")

# contact sheet to check the result by eye
for name, t in (("assembled", 0), ("exploded", 1)):
    sheet = Image.new("RGBA", (SIZE * 2, SIZE * 2), (10, 14, 18, 255))
    for l in layers:
        at = [SIZE // 2 + l["x"] + round(l["move"][0] * t), SIZE // 2 + l["y"] + round(l["move"][1] * t)]
        sheet.alpha_composite(Image.open(OUT / f"{l['part']}.webp").convert("RGBA"), tuple(at))
        accent = Image.open(OUT / f"{l['part']}-accent.webp").convert("RGBA").getchannel("A")
        sheet.paste((88, 202, 255, 255), tuple(at), accent)
        for a, b, c, d, x, y in l["fans"]:
            m = np.linalg.inv(np.array([[a / 160, c / 160, x + at[0]], [b / 160, d / 160, y + at[1]], [0, 0, 1]]))
            m = np.array([[1, 0, 160], [0, 1, 160], [0, 0, 1]]) @ m
            sheet.alpha_composite(Image.open(OUT / "rotor.webp").convert("RGBA").transform(sheet.size, Image.AFFINE, m[:2].flatten(), Image.BICUBIC))
    sheet.save(TMP / f"{name}.png")
print("check", TMP)
