#!/usr/bin/env python3
"""Fast targeted Blender 5.2 Cycles polish:
1. Horizontal stratified terracotta canyon cliff (4:1 stretched strata, zero cobblestone!)
2. Vibrant high-saturation Standard-gamut Sakura, Foliage, Wildflower Strip, and Meadow Grass
   matching the bright sunlit palette of the reference video.
"""
import math
import random
import subprocess
from pathlib import Path

import bpy
import bmesh
from mathutils import Euler, Vector

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets"
RAW = ASSETS / "_raw"
ASSETS.mkdir(parents=True, exist_ok=True)
RAW.mkdir(parents=True, exist_ok=True)


def clear_scene(exposure=-0.55):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "METAL"
        prefs.refresh_devices()
        for d in prefs.devices:
            d.use = d.type == "METAL"
        scene.cycles.device = "GPU"
    except Exception:
        scene.cycles.device = "CPU"
    scene.cycles.use_denoising = True
    scene.cycles.samples = 36
    scene.cycles.max_bounces = 4
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = exposure
    return scene


def to_webp(png_path: Path, webp_path: Path, quality: int = 88):
    subprocess.run(["cwebp", "-quiet", "-m", "6", "-q", str(quality), str(png_path), "-o", str(webp_path)], check=True)
    print(f"[baked] {webp_path.name}: {webp_path.stat().st_size:,} B")


def add_ortho_cam(scene, scale=4.0, z=6.0):
    cam_data = bpy.data.cameras.new("OrthoCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = scale
    cam_obj = bpy.data.objects.new("OrthoCam", cam_data)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = (0.0, 0.0, z)
    scene.camera = cam_obj


def add_lights(scene, sun_energy=2.3, sun_rot=(0.50, -0.28, -0.42), fill_color=(0.45, 0.55, 0.92), fill_strength=0.65):
    sun_data = bpy.data.lights.new("Sun", type="SUN")
    sun_data.energy = sun_energy
    sun_data.color = (1.0, 0.96, 0.90)
    sun_data.angle = math.radians(6.0)
    sun_obj = bpy.data.objects.new("Sun", sun_data)
    scene.collection.objects.link(sun_obj)
    sun_obj.rotation_euler = sun_rot

    world = bpy.data.worlds.new("W")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (*fill_color, 1.0)
    bg.inputs["Strength"].default_value = fill_strength


def build_torus_coord(nt, scale_u=1.0, scale_v=1.0):
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["UV"], sep.inputs["Vector"])
    tau_u = nt.nodes.new("ShaderNodeMath"); tau_u.operation = "MULTIPLY"; tau_u.inputs[1].default_value = math.tau * scale_u
    tau_v = nt.nodes.new("ShaderNodeMath"); tau_v.operation = "MULTIPLY"; tau_v.inputs[1].default_value = math.tau * scale_v
    nt.links.new(sep.outputs["X"], tau_u.inputs[0]); nt.links.new(sep.outputs["Y"], tau_v.inputs[0])
    cu = nt.nodes.new("ShaderNodeMath"); cu.operation = "COSINE"
    su = nt.nodes.new("ShaderNodeMath"); su.operation = "SINE"
    cv = nt.nodes.new("ShaderNodeMath"); cv.operation = "COSINE"
    sv = nt.nodes.new("ShaderNodeMath"); sv.operation = "SINE"
    nt.links.new(tau_u.outputs["Value"], cu.inputs[0]); nt.links.new(tau_u.outputs["Value"], su.inputs[0])
    nt.links.new(tau_v.outputs["Value"], cv.inputs[0]); nt.links.new(tau_v.outputs["Value"], sv.inputs[0])
    comb = nt.nodes.new("ShaderNodeCombineXYZ")
    nt.links.new(cu.outputs["Value"], comb.inputs["X"])
    nt.links.new(su.outputs["Value"], comb.inputs["Y"])
    nt.links.new(cv.outputs["Value"], comb.inputs["Z"])
    return comb.outputs["Vector"], sv.outputs["Value"]


def setup_normal_aov(mat, bump_output):
    nt = mat.node_tree
    vs = nt.nodes.new("ShaderNodeVectorMath"); vs.operation = "SCALE"; vs.inputs["Scale"].default_value = 0.5
    va = nt.nodes.new("ShaderNodeVectorMath"); va.operation = "ADD"; va.inputs[1].default_value = (0.5, 0.5, 0.5)
    em = nt.nodes.new("ShaderNodeEmission")
    nt.links.new(bump_output, vs.inputs[0])
    nt.links.new(vs.outputs["Vector"], va.inputs[0])
    nt.links.new(va.outputs["Vector"], em.inputs["Color"])
    return em


def bake_stratified_cliff():
    scene = clear_scene(exposure=-0.35)
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 1024
    scene.cycles.samples = 24
    add_ortho_cam(scene, scale=4.0, z=5.0)
    add_lights(scene, sun_energy=2.2, sun_rot=(0.45, 0.25, -0.45), fill_color=(0.35, 0.22, 0.55), fill_strength=0.65)

    bpy.ops.mesh.primitive_plane_add(size=4.0)
    plane = bpy.context.active_object
    mat = bpy.data.materials.new("StrataCliff")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.85

    # Horizontal sedimentary strata: 1 cycle across X, 4 cycles along Y!
    vec_h, w_h = build_torus_coord(nt, scale_u=1.0, scale_v=4.0)
    n1 = nt.nodes.new("ShaderNodeTexNoise")
    n1.noise_dimensions = "4D"
    n1.inputs["Scale"].default_value = 1.45
    n1.inputs["Detail"].default_value = 9.0
    n1.inputs["Roughness"].default_value = 0.58
    nt.links.new(vec_h, n1.inputs["Vector"]); nt.links.new(w_h, n1.inputs["W"])

    # Horizontal rock bands using Wave texture warped by noise
    tc = nt.nodes.new("ShaderNodeTexCoord")
    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.wave_type = "BANDS"
    wave.bands_direction = "Y"
    wave.wave_profile = "SAW"
    wave.inputs["Scale"].default_value = 4.0
    wave.inputs["Distortion"].default_value = 4.2
    wave.inputs["Detail"].default_value = 5.0
    wave.inputs["Detail Scale"].default_value = 1.6
    nt.links.new(tc.outputs["UV"], wave.inputs["Vector"])

    # Vertical crevice lines (sparse)
    vec_c, w_c = build_torus_coord(nt, scale_u=2.0, scale_v=1.0)
    n2 = nt.nodes.new("ShaderNodeTexNoise")
    n2.noise_dimensions = "4D"
    n2.inputs["Scale"].default_value = 2.6
    n2.inputs["Detail"].default_value = 6.0
    nt.links.new(vec_c, n2.inputs["Vector"]); nt.links.new(w_c, n2.inputs["W"])

    mix1 = nt.nodes.new("ShaderNodeMath"); mix1.operation = "MULTIPLY_ADD"; mix1.inputs[1].default_value = 0.62
    nt.links.new(wave.outputs["Fac"], mix1.inputs[0])
    nt.links.new(n1.outputs["Fac"], mix1.inputs[2])

    mix2 = nt.nodes.new("ShaderNodeMath"); mix2.operation = "MULTIPLY"
    nt.links.new(mix1.outputs["Value"], mix2.inputs[0])
    nt.links.new(n2.outputs["Fac"], mix2.inputs[1])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    e = ramp.color_ramp.elements
    e[0].position = 0.16; e[0].color = (0.24, 0.05, 0.16, 1.0)    # deep magenta-plum fissure
    e[1].position = 0.40; e[1].color = (0.58, 0.13, 0.17, 1.0)    # crimson canyon wall
    e2 = ramp.color_ramp.elements.new(0.66); e2.color = (0.82, 0.28, 0.16, 1.0)  # vibrant terracotta
    e3 = ramp.color_ramp.elements.new(0.90); e3.color = (0.95, 0.46, 0.22, 1.0)  # warm sunlit ochre ledge
    nt.links.new(mix2.outputs["Value"], ramp.inputs["Fac"])

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.92
    bump.inputs["Distance"].default_value = 0.28
    nt.links.new(mix2.outputs["Value"], bump.inputs["Height"])

    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    plane.data.materials.append(mat)

    png_a = RAW / "cliff_albedo.png"
    scene.render.filepath = str(png_a)
    scene.render.image_settings.color_mode = "RGB"
    bpy.ops.render.render(write_still=True)
    to_webp(png_a, ASSETS / "cliff_albedo.webp", quality=86)

    scene.view_settings.exposure = 0.0
    em = setup_normal_aov(mat, bump.outputs["Normal"])
    nt.links.new(em.outputs["Emission"], nt.nodes["Material Output"].inputs["Surface"])
    png_n = RAW / "cliff_normal.png"
    scene.render.filepath = str(png_n)
    bpy.ops.render.render(write_still=True)
    to_webp(png_n, ASSETS / "cliff_normal.webp", quality=86)


def bake_vivid_grass():
    scene = clear_scene(exposure=-0.35)
    scene.render.resolution_x = 512
    scene.render.resolution_y = 512
    scene.cycles.samples = 24
    add_ortho_cam(scene, scale=4.0, z=5.0)
    add_lights(scene, sun_energy=2.2, sun_rot=(0.45, 0.25, -0.5), fill_color=(0.38, 0.72, 0.22), fill_strength=0.75)

    bpy.ops.mesh.primitive_plane_add(size=4.0)
    plane = bpy.context.active_object
    mat = bpy.data.materials.new("VividGrass")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.72

    vec1, w1 = build_torus_coord(nt, scale_u=2.0, scale_v=2.0)
    n1 = nt.nodes.new("ShaderNodeTexNoise"); n1.noise_dimensions = "4D"
    n1.inputs["Scale"].default_value = 2.6; n1.inputs["Detail"].default_value = 8.0
    nt.links.new(vec1, n1.inputs["Vector"]); nt.links.new(w1, n1.inputs["W"])

    vec2, w2 = build_torus_coord(nt, scale_u=5.0, scale_v=8.0)
    n2 = nt.nodes.new("ShaderNodeTexNoise"); n2.noise_dimensions = "4D"
    n2.inputs["Scale"].default_value = 5.5; n2.inputs["Detail"].default_value = 10.0
    nt.links.new(vec2, n2.inputs["Vector"]); nt.links.new(w2, n2.inputs["W"])

    mix = nt.nodes.new("ShaderNodeMath"); mix.operation = "MULTIPLY_ADD"; mix.inputs[1].default_value = 0.45
    nt.links.new(n2.outputs["Fac"], mix.inputs[0]); nt.links.new(n1.outputs["Fac"], mix.inputs[2])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    e = ramp.color_ramp.elements
    e[0].position = 0.30; e[0].color = (0.14, 0.56, 0.04, 1.0)
    e[1].position = 0.65; e[1].color = (0.44, 0.88, 0.06, 1.0)
    e2 = ramp.color_ramp.elements.new(0.92); e2.color = (0.72, 0.98, 0.14, 1.0)
    nt.links.new(mix.outputs["Value"], ramp.inputs["Fac"])

    bump = nt.nodes.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.45; bump.inputs["Distance"].default_value = 0.08
    nt.links.new(n2.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    plane.data.materials.append(mat)

    png_a = RAW / "grass_albedo.png"
    scene.render.filepath = str(png_a)
    bpy.ops.render.render(write_still=True)
    to_webp(png_a, ASSETS / "grass_albedo.webp", quality=86)


def bake_vivid_cluster(out_name, palette, seed, petal_mode=True):
    scene = clear_scene(exposure=-0.62)
    scene.render.resolution_x = 512
    scene.render.resolution_y = 512
    scene.render.film_transparent = True
    scene.cycles.samples = 40
    add_ortho_cam(scene, scale=3.35, z=6.0)
    add_lights(
        scene,
        sun_energy=2.0,
        sun_rot=(0.45, -0.35, -0.45),
        fill_color=(0.75, 0.35, 0.68) if petal_mode else (0.28, 0.68, 0.20),
        fill_strength=0.68,
    )
    rng = random.Random(seed)
    mats = []
    for i, col in enumerate(palette):
        m = bpy.data.materials.new(f"M_{i}")
        m.use_nodes = True
        bsdf = m.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Base Color"].default_value = (*col, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.72
        mats.append(m)

    bms = [bmesh.new() for _ in palette]

    def add_petal(bm, cx, cy, cz, rx, ry, rz, size):
        rot = Euler((rx, ry, rz)).to_matrix()
        pts = [
            Vector((0, 0, 0)),
            Vector((-size * 0.42, size * 0.50, size * 0.14)),
            Vector((0, size * 1.06, size * 0.05)),
            Vector((size * 0.42, size * 0.50, size * 0.14)),
        ]
        bm.faces.new([bm.verts.new(Vector((cx, cy, cz)) + rot @ p) for p in pts])

    sub_centers = [
        (0.0, 0.0, 0.32, 0.94), (-0.72, 0.24, 0.14, 0.66), (0.68, 0.20, 0.16, 0.66),
        (-0.46, -0.56, -0.05, 0.60), (0.50, -0.50, 0.02, 0.62), (0.04, 0.68, 0.26, 0.64),
        (0.0, -0.18, -0.28, 0.74),
    ]
    count = 175 if petal_mode else 195
    for scx, scy, scz, srad in sub_centers:
        for _ in range(int(count * (srad / 0.94))):
            u = rng.uniform(0, math.tau)
            v = math.acos(rng.uniform(-0.85, 1.0))
            rr = srad * (rng.uniform(0.18, 1.0) ** 0.55)
            px = scx + rr * math.sin(v) * math.cos(u)
            py = scy + rr * math.sin(v) * math.sin(u)
            pz = scz + rr * math.cos(v) * 0.72
            lit = max(0.0, min(0.999, (py * 0.45 + pz * 0.85 + px * 0.25 + 0.92) / 1.85 + rng.uniform(-0.20, 0.18)))
            bm = bms[int(lit * len(palette))]
            base_rz = rng.uniform(0, math.tau)
            if petal_mode:
                psize = rng.uniform(0.11, 0.185)
                for p_i in range(5):
                    add_petal(bm, px, py, pz, rng.uniform(-0.48, 0.48), rng.uniform(-0.48, 0.48), base_rz + p_i * (math.tau / 5.0), psize)
            else:
                psize = rng.uniform(0.16, 0.27)
                for p_i in range(3):
                    add_petal(bm, px, py, pz, rng.uniform(-0.5, 0.5), rng.uniform(-0.5, 0.5), base_rz + p_i * 2.1, psize)

    for i, bm in enumerate(bms):
        mesh = bpy.data.meshes.new(f"C_{i}")
        bm.to_mesh(mesh); bm.free()
        for p in mesh.polygons:
            p.use_smooth = True
        o = bpy.data.objects.new(f"C_{i}", mesh)
        o.data.materials.append(mats[i])
        scene.collection.objects.link(o)

    png = RAW / f"{out_name}.png"
    scene.render.filepath = str(png)
    scene.render.image_settings.color_mode = "RGBA"
    bpy.ops.render.render(write_still=True)
    to_webp(png, ASSETS / f"{out_name}.webp", quality=88)


def bake_vivid_flowers():
    scene = clear_scene(exposure=-0.52)
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 512
    scene.render.film_transparent = True
    scene.cycles.samples = 36

    cam_data = bpy.data.cameras.new("FlowerCam")
    cam_data.type = "ORTHO"; cam_data.ortho_scale = 4.2
    cam_obj = bpy.data.objects.new("FlowerCam", cam_data)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = (0.0, -5.0, 0.95)
    cam_obj.rotation_euler = (math.radians(90), 0.0, 0.0)
    scene.camera = cam_obj
    add_lights(scene, sun_energy=2.2, sun_rot=(0.82, 0.25, -0.45), fill_color=(0.35, 0.65, 0.90), fill_strength=0.72)

    def mk(name, col):
        m = bpy.data.materials.new(name); m.use_nodes = True
        bsdf = m.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Base Color"].default_value = (*col, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.65
        return m

    gm = [mk("GD", (0.08, 0.44, 0.04)), mk("GM", (0.28, 0.74, 0.07)), mk("GT", (0.58, 0.96, 0.12))]
    fm = [mk("FP", (1.0, 0.16, 0.56)), mk("FM", (0.94, 0.08, 0.50)), mk("FO", (1.0, 0.42, 0.05)), mk("FG", (1.0, 0.78, 0.06)), mk("FC", (1.0, 0.48, 0.72))]

    rng = random.Random(303)
    gbms = [bmesh.new() for _ in gm]
    fbms = [bmesh.new() for _ in fm]
    for _ in range(420):
        x, y = rng.uniform(-2.06, 2.06), rng.uniform(-0.35, 0.35)
        h, w, bend = rng.uniform(0.45, 1.42), rng.uniform(0.035, 0.072), rng.uniform(-0.32, 0.32)
        bm = gbms[rng.randint(0, 2)]
        vs = [
            bm.verts.new((x - w, y, 0.0)), bm.verts.new((x + w, y, 0.0)),
            bm.verts.new((x + bend * 0.45 + w * 0.6, y - 0.04, h * 0.55)),
            bm.verts.new((x + bend * 0.45 - w * 0.6, y - 0.04, h * 0.55)),
            bm.verts.new((x + bend, y - 0.09, h)),
        ]
        bm.faces.new((vs[0], vs[1], vs[2], vs[3])); bm.faces.new((vs[3], vs[2], vs[4]))

    for _ in range(120):
        x, y, z = rng.uniform(-1.98, 1.98), rng.uniform(-0.38, 0.15), rng.uniform(0.30, 1.38)
        bm = fbms[rng.randint(0, len(fm) - 1)]
        rad = rng.uniform(0.08, 0.16)
        rot = Euler((rng.uniform(-0.35, 0.35), rng.uniform(0, math.tau), rng.uniform(-0.4, 0.4))).to_matrix()
        c = Vector((x, y, z))
        for pi in range(5):
            a = pi * (math.tau / 5.0)
            pd, pp = Vector((math.cos(a), 0, math.sin(a))), Vector((-math.sin(a), 0, math.cos(a)))
            bm.faces.new([
                bm.verts.new(c),
                bm.verts.new(c + rot @ (pd * rad * 0.55 + pp * rad * 0.36 + Vector((0, -0.02, 0)))),
                bm.verts.new(c + rot @ (pd * rad + Vector((0, 0.01, 0)))),
                bm.verts.new(c + rot @ (pd * rad * 0.55 - pp * rad * 0.36 + Vector((0, -0.02, 0)))),
            ])

    for i, (bm, mat) in enumerate(zip(gbms + fbms, gm + fm)):
        mesh = bpy.data.meshes.new(f"F_{i}")
        bm.to_mesh(mesh); bm.free()
        o = bpy.data.objects.new(f"F_{i}", mesh)
        o.data.materials.append(mat)
        scene.collection.objects.link(o)

    png = RAW / "flowers_strip.png"
    scene.render.filepath = str(png)
    scene.render.image_settings.color_mode = "RGBA"
    bpy.ops.render.render(write_still=True)
    to_webp(png, ASSETS / "flowers_strip.webp", quality=88)


if __name__ == "__main__":
    bake_stratified_cliff()
    bake_vivid_grass()
    bake_vivid_cluster("sakura_cluster", [(0.58, 0.06, 0.34), (0.88, 0.16, 0.52), (1.0, 0.36, 0.68), (1.0, 0.64, 0.84)], 101, True)
    bake_vivid_cluster("foliage_cluster", [(0.08, 0.40, 0.04), (0.24, 0.68, 0.06), (0.50, 0.90, 0.08), (0.76, 0.98, 0.16)], 202, False)
    bake_vivid_flowers()
    print("=== V3 VIVID POLISH DONE ===")
