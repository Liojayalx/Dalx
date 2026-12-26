"""Renders the NEXUS X icon. Run it like pc.py; it writes resources/nexus-x.png and .ico."""
import math
from pathlib import Path

import bpy
from mathutils import Vector
from PIL import Image

OUT = Path(__file__).parent.parent / "resources"
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def material(name, color, metal, rough, glow=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = b.inputs["Emission Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    b.inputs["Emission Strength"].default_value = glow
    return m


def plate(outline, depth, z, mat, bevel):
    n = len(outline)
    verts = [(x, y, z) for x, y in outline] + [(x, y, z + depth) for x, y in outline]
    faces = [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    mesh = bpy.data.meshes.new("plate")
    mesh.from_pydata(verts, [], faces)
    o = bpy.data.objects.new("plate", mesh)
    scene.collection.objects.link(o)
    mesh.materials.append(mat)
    mod = o.modifiers.new("bevel", "BEVEL")
    mod.width, mod.segments = bevel, 4


def rounded(half, radius):
    return [
        (cx * (half - radius) + radius * math.cos(a), cy * (half - radius) + radius * math.sin(a))
        for cx, cy, start in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270))
        for a in (math.radians(start + 90 * i / 12) for i in range(13))
    ]


titanium = material("titanium", (0.55, 0.6, 0.65), 1, 0.26)
dark = material("dark", (0.02, 0.028, 0.036), 0.6, 0.38)
blue = material("blue", (0.1, 0.55, 1), 0, 0.4, 1.1)
plate(rounded(1, 0.3), 0.2, -0.2, titanium, 0.05)
plate(rounded(0.9, 0.23), 0.1, -0.04, dark, 0.02)
w = 0.17  # half the width of a stroke along x
plate([(-0.62 - w, 0.64), (-0.62 + w * 1.3, 0.64), (0.62 + w, -0.64), (0.62 - w * 1.3, -0.64)], 0.2, 0.06, titanium, 0.03)
for s in (1, -1):  # the other stroke is split where the first one crosses it
    plate([(s * (0.62 - w * 1.3), s * 0.64), (s * (0.62 + w), s * 0.64), (s * 0.26, s * 0.07), (s * 0.065, s * 0.28)], 0.16, 0.06, blue, 0.02)

camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
camera.data.type, camera.data.ortho_scale = "ORTHO", 2.06
camera.location = (0, 0, 5)
scene.collection.objects.link(camera)
scene.camera = camera
for position, size, power in (((-2, 3, 4), 2, 190), ((3, -1, 3), 1, 50), ((0, 4, 1.5), 3, 80)):
    data = bpy.data.lights.new("light", "AREA")
    data.size, data.energy = size, power
    o = bpy.data.objects.new("light", data)
    o.location = position
    o.rotation_euler = Vector(position).to_track_quat("Z", "Y").to_euler()
    scene.collection.objects.link(o)
scene.world = bpy.data.worlds.new("world")
scene.world.use_nodes = True
next(n for n in scene.world.node_tree.nodes if n.type == "BACKGROUND").inputs[0].default_value = (0.25, 0.3, 0.36, 1)

scene.render.engine = "CYCLES"
scene.cycles.samples = 64
scene.cycles.use_denoising = True
scene.view_settings.view_transform = "Standard"
scene.render.film_transparent = True
scene.render.resolution_x = scene.render.resolution_y = 512
scene.render.image_settings.color_mode = "RGBA"
scene.render.filepath = str(OUT / "nexus-x.png")
bpy.ops.render.render(write_still=True)
Image.open(OUT / "nexus-x.png").save(OUT / "nexus-x.ico", sizes=[(s, s) for s in (16, 24, 32, 48, 64, 128, 256)])
