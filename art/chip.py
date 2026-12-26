"""Renders the chip on the dashboard. Run it like pc.py; it writes src/renderer/src/assets/chip.webp."""
import math
import random
import sys
import tempfile
from pathlib import Path

import bpy
from mathutils import Vector
from PIL import Image, ImageChops

DRAFT = "--draft" in sys.argv
OUT = Path(__file__).parent.parent / "src/renderer/src/assets/chip.webp"
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
random.seed(4)


def material(name, color, metal, rough, glow=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = b.inputs["Emission Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    b.inputs["Emission Strength"].default_value = glow
    return m


def plate(outline, depth, z, mat, bevel=0.0):
    n = len(outline)
    verts = [(x, y, z) for x, y in outline] + [(x, y, z + depth) for x, y in outline]
    faces = [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    mesh = bpy.data.meshes.new("plate")
    mesh.from_pydata(verts, [], faces)
    o = bpy.data.objects.new("plate", mesh)
    scene.collection.objects.link(o)
    mesh.materials.append(mat)
    if bevel:
        mod = o.modifiers.new("bevel", "BEVEL")
        mod.width, mod.segments = bevel, 4


def rect(x, y, w, h):
    return [(x - w / 2, y - h / 2), (x + w / 2, y - h / 2), (x + w / 2, y + h / 2), (x - w / 2, y + h / 2)]


def cut(half, corner):
    """A square with cut corners."""
    a, b = half, half - corner
    return [(a, -b), (a, b), (b, a), (-b, a), (-a, b), (-a, -b), (-b, -a), (b, -a)]


titanium = material("titanium", (0.68, 0.73, 0.8), 1, 0.3)
dark = material("dark", (0.018, 0.025, 0.034), 0.7, 0.34)
board = material("board", (0.004, 0.008, 0.014), 0.2, 0.6)
part = material("part", (0.03, 0.036, 0.045), 0.6, 0.4)
glow = material("glow", (0.0, 0.2, 1), 0, 0.4, 3.2)
blue = material("blue", (0.0, 0.22, 1), 0, 0.4, 1.6)

plate(cut(2.75, 0.5), 0.1, -0.1, board, 0.03)
plate(cut(1.62, 0.3), 0.16, 0, dark, 0.03)
plate(cut(1.5, 0.27), 0.05, 0.15, glow)
plate(cut(1.42, 0.25), 0.3, 0.12, titanium, 0.07)
plate(cut(1.24, 0.2), 0.1, 0.36, dark, 0.03)

# the X of the icon
top, w = 0.45, 0.13
plate([(-0.56 - w, 0.58), (-0.56 + w * 1.3, 0.58), (0.56 + w, -0.58), (0.56 - w * 1.3, -0.58)], 0.07, top, titanium, 0.015)
for s in (1, -1):
    plate([(s * (0.56 - w * 1.3), s * 0.58), (s * (0.56 + w), s * 0.58), (s * 0.23, s * 0.06), (s * 0.055, s * 0.25)], 0.06, top, blue, 0.01)

# traces, small parts and pins on each side
for side in range(4):
    turn = lambda pts: [(x * math.cos(side * math.pi / 2) - y * math.sin(side * math.pi / 2), x * math.sin(side * math.pi / 2) + y * math.cos(side * math.pi / 2)) for x, y in pts]
    for i in range(11):
        at = -1.15 + i * 0.23
        plate(turn(rect(1.69, at, 0.18, 0.09)), 0.07, 0, titanium, 0.01)
        if i % 2 == 0:
            end = random.uniform(2.05, 2.62)
            plate(turn(rect((1.8 + end) / 2, at, end - 1.8, 0.022)), 0.012, 0, glow)
            plate(turn(rect(end, at, 0.07, 0.07)), 0.014, 0, glow)
        elif random.random() < 0.8:
            plate(turn(rect(random.uniform(2.0, 2.45), at, 0.24, 0.13)), 0.13, 0, part, 0.02)

camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
camera.data.type, camera.data.ortho_scale = "ORTHO", 7.7
direction = Vector((-0.8, -1, 1.05)).normalized()
camera.location = direction * 10
camera.rotation_euler = direction.to_track_quat("Z", "Y").to_euler()
scene.collection.objects.link(camera)
scene.camera = camera
for position, size, power in (((-3, 4, 5), 3, 420), ((4, -1, 4), 1.5, 160), ((-2, -5, 2.5), 3, 120)):
    data = bpy.data.lights.new("light", "AREA")
    data.size, data.energy, data.color = size, power, (0.8, 0.9, 1)
    o = bpy.data.objects.new("light", data)
    o.location = position
    o.rotation_euler = Vector(position).to_track_quat("Z", "Y").to_euler()
    scene.collection.objects.link(o)
scene.world = bpy.data.worlds.new("world")
scene.world.use_nodes = True
next(n for n in scene.world.node_tree.nodes if n.type == "BACKGROUND").inputs[0].default_value = (0.1, 0.15, 0.22, 1)

scene.render.engine = "CYCLES"
scene.cycles.samples = 24 if DRAFT else 96
scene.cycles.use_denoising = True
scene.view_settings.view_transform = "Standard"
scene.render.film_transparent = True
scene.render.resolution_x, scene.render.resolution_y = (480, 330) if DRAFT else (960, 660)
scene.render.image_settings.color_mode = "RGBA"
scene.render.filepath = tempfile.mktemp(".png")
bpy.ops.render.render(write_still=True)

# the board fades out, so it has no hard edge on the page
image = Image.open(scene.render.filepath)
w, h = image.size
fade = Image.new("L", image.size)
fade.putdata([int(255 * min(1, max(0, (1 - math.hypot((x / w - 0.5) / 0.5, (y / h - 0.5) / 0.5)) / 0.34))) for y in range(h) for x in range(w)])
image.putalpha(ImageChops.multiply(image.getchannel("A"), fade))
image.save(OUT, quality=88)
