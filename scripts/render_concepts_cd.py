"""Render cinema-grade Cycles ray-traced concept previews for Proposal C (Blue-Hour Chiaroscuro Lantern Garden)
and Proposal D (58mm f/1.4 Parting 3D Flower Curtain + Creamy Botanical Bokeh) using Blender 5.3
with the real 480k-poly bouquet.glb and 15-species garden_flora.glb.
"""
from __future__ import annotations

import math
import random
from pathlib import Path
import bpy
from mathutils import Euler, Vector

BOUQUET_GLB = Path(r"D:\love-100-days\public\models\bouquet.glb")
FLORA_GLB = Path(r"D:\love-100-days\public\models\garden_flora.glb")
OUT_DIR = Path(r"D:\love-100-days\design_concepts")
OUT_C = OUT_DIR / "plan_c_bluehour_lanterns.png"
OUT_D = OUT_DIR / "plan_d_hdri_parting_curtain.png"


def reset_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 40
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.025
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 2
    scene.cycles.transparent_max_bounces = 4
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.image_settings.file_format = "PNG"
    try:
        scene.view_settings.view_transform = "AgX"
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        scene.view_settings.view_transform = "Filmic"


def make_mat(
    name: str,
    color: tuple[float, float, float],
    roughness: float = 0.7,
    metallic: float = 0.0,
    emission: tuple[float, float, float] | None = None,
    emission_strength: float = 0.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def import_bouquet(target_height: float = 1.62, base_pos: tuple[float, float, float] = (0.0, 0.0, 0.94)) -> bpy.types.Object:
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(BOUQUET_GLB))
    new_objs = [o for o in bpy.data.objects if o not in before]
    roots = [o for o in new_objs if o.parent is None or o.parent not in new_objs]

    holder = bpy.data.objects.new("HeroBouquet", None)
    bpy.context.scene.collection.objects.link(holder)
    for r in roots:
        r.parent = holder

    bpy.context.view_layer.update()
    min_v = Vector((1e9, 1e9, 1e9))
    max_v = Vector((-1e9, -1e9, -1e9))
    for o in new_objs:
        if o.type != "MESH":
            continue
        for corner in o.bound_box:
            wc = o.matrix_world @ Vector(corner)
            min_v.x = min(min_v.x, wc.x)
            min_v.y = min(min_v.y, wc.y)
            min_v.z = min(min_v.z, wc.z)
            max_v.x = max(max_v.x, wc.x)
            max_v.y = max(max_v.y, wc.y)
            max_v.z = max(max_v.z, wc.z)

    raw_h = max(0.01, max_v.z - min_v.z)
    sc = target_height / raw_h
    cx = 0.5 * (min_v.x + max_v.x)
    cy = 0.5 * (min_v.y + max_v.y)
    holder.scale = Vector((sc, sc, sc))
    holder.location = Vector((base_pos[0] - cx * sc, base_pos[1] - cy * sc, base_pos[2] - min_v.z * sc))
    return holder


def import_flora_templates() -> dict[str, bpy.types.Object]:
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(FLORA_GLB))
    new_objs = [o for o in bpy.data.objects if o not in before]
    templates: dict[str, bpy.types.Object] = {}
    for o in new_objs:
        if o.type == "MESH":
            raw = o.name if o.name.startswith("garden__") else (o.parent.name if o.parent and o.parent.name.startswith("garden__") else o.name)
            key = raw.replace("garden__", "").split(".")[0]
            mw = o.matrix_world.copy()
            o.parent = None
            o.matrix_world = mw
            templates[key] = o
            o.hide_render = True
            o.hide_viewport = True
    return templates


def place_flora(
    templates: dict[str, bpy.types.Object],
    key: str,
    loc: tuple[float, float, float],
    rot_deg: tuple[float, float, float] = (0, 0, 0),
    scale: float | tuple[float, float, float] = 1.0,
) -> bpy.types.Object | None:
    src = templates.get(key)
    if src is None:
        return None
    dup = bpy.data.objects.new(f"inst_{key}", src.data)
    bpy.context.scene.collection.objects.link(dup)
    dup.location = Vector(loc)
    dup.rotation_euler = Euler(tuple(math.radians(a) for a in rot_deg), "XYZ")
    if isinstance(scale, (int, float)):
        dup.scale = Vector((scale, scale, scale))
    else:
        dup.scale = Vector(scale)
    return dup


def add_pedestal(pos: tuple[float, float, float], stone_mat: bpy.types.Material, linen_mat: bpy.types.Material) -> None:
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.46, depth=0.14, location=(pos[0], pos[1], pos[2] + 0.07))
    bpy.context.active_object.data.materials.append(stone_mat)
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.22, depth=0.68, location=(pos[0], pos[1], pos[2] + 0.46))
    bpy.context.active_object.data.materials.append(stone_mat)
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.56, depth=0.10, location=(pos[0], pos[1], pos[2] + 0.87))
    bpy.context.active_object.data.materials.append(stone_mat)
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.59, depth=0.06, location=(pos[0], pos[1], pos[2] + 0.93))
    bpy.context.active_object.data.materials.append(linen_mat)
    for o in bpy.data.objects[-4:]:
        for p in o.data.polygons:
            p.use_smooth = True


def add_delicate_butterfly(pos: tuple[float, float, float], rot_deg: tuple[float, float, float], scale: float = 0.72) -> None:
    """Delicate iridescent cobalt-cerulean butterfly with rich blue wings (never blown-out white!)."""
    wing_mat = make_mat(
        "MorphoWing",
        (0.08, 0.36, 0.78),
        roughness=0.24,
        metallic=0.25,
        emission=(0.14, 0.56, 0.98),
        emission_strength=1.45,
    )
    edge_mat = make_mat("MorphoEdge", (0.04, 0.12, 0.26), roughness=0.4)
    parent = bpy.data.objects.new("Butterfly", None)
    bpy.context.scene.collection.objects.link(parent)
    parent.location = Vector(pos)
    parent.rotation_euler = Euler(tuple(math.radians(a) for a in rot_deg), "XYZ")
    parent.scale = Vector((scale, scale, scale))

    bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=8, radius=0.015, location=(0, 0, 0))
    body = bpy.context.active_object
    body.scale = Vector((0.55, 2.6, 0.55))
    body.data.materials.append(edge_mat)
    body.parent = parent

    for side in (-1, 1):
        bpy.ops.mesh.primitive_circle_add(vertices=20, radius=0.10, fill_type="NGON", location=(side * 0.088, 0.036, 0.025))
        fw = bpy.context.active_object
        fw.scale = Vector((1.22, 0.72, 1.0))
        fw.rotation_euler = Euler((math.radians(16), math.radians(-side * 38), math.radians(side * 16)), "XYZ")
        fw.data.materials.append(wing_mat)
        fw.parent = parent

        bpy.ops.mesh.primitive_circle_add(vertices=18, radius=0.068, fill_type="NGON", location=(side * 0.068, -0.048, 0.016))
        hw = bpy.context.active_object
        hw.scale = Vector((0.95, 0.85, 1.0))
        hw.rotation_euler = Euler((math.radians(-10), math.radians(-side * 30), math.radians(-side * 18)), "XYZ")
        hw.data.materials.append(wing_mat)
        hw.parent = parent

    ld = bpy.data.lights.new("BflyLight", type="POINT")
    ld.color = (0.35, 0.75, 1.0)
    ld.energy = 6.0
    ld.shadow_soft_size = 0.25
    lo = bpy.data.objects.new("BflyLight", ld)
    lo.parent = parent
    bpy.context.scene.collection.objects.link(lo)


def add_bokeh_orb(loc: tuple[float, float, float], radius: float, mat: bpy.types.Material) -> None:
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=radius, location=loc)
    o = bpy.context.active_object
    o.data.materials.append(mat)


def setup_camera_with_dof(
    loc: tuple[float, float, float],
    target: tuple[float, float, float],
    lens: float,
    fstop: float,
    focus_dist: float,
) -> bpy.types.Object:
    cam_data = bpy.data.cameras.new("CinemaCam")
    cam_data.lens = lens
    cam_data.dof.use_dof = True
    cam_data.dof.focus_distance = focus_dist
    cam_data.dof.aperture_fstop = fstop
    cam_data.dof.aperture_blades = 8
    cam_obj = bpy.data.objects.new("CinemaCam", cam_data)
    cam_obj.location = Vector(loc)
    direction = Vector(target) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(cam_obj)
    bpy.context.scene.camera = cam_obj
    return cam_obj


# =========================================================================
# PROPOSAL C: Blue-Hour Chiaroscuro Secret Firefly & Lantern Flower Garden
# =========================================================================
def render_proposal_c() -> None:
    reset_scene()
    scene = bpy.context.scene
    scene.view_settings.exposure = 0.15

    # Velvety Prussian-blue & misty twilight gradient sky
    world = bpy.data.worlds.new("BlueHourWorld")
    scene.world = world
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.018, 0.052, 0.088, 1.0)
    el_mid = ramp.color_ramp.elements.new(0.28)
    el_mid.color = (0.024, 0.068, 0.125, 1.0)
    ramp.color_ramp.elements[2].position = 0.72
    ramp.color_ramp.elements[2].color = (0.008, 0.022, 0.056, 1.0)
    bg.inputs["Strength"].default_value = 1.05
    nt.links.new(tex_coord.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    import_bouquet(target_height=1.62, base_pos=(0.25, 0.0, 0.94))
    templates = import_flora_templates()

    dark_stone = make_mat("DarkStone", (0.14, 0.18, 0.19), roughness=0.58)
    slate_ground = make_mat("DewGround", (0.026, 0.058, 0.054), roughness=0.28)
    linen_dim = make_mat("LinenNight", (0.58, 0.63, 0.66), roughness=0.85)
    lantern_glass = make_mat("LanternGlass", (1.0, 0.82, 0.50), roughness=0.22, emission=(1.0, 0.68, 0.28), emission_strength=11.0)
    iron_dark = make_mat("IronDark", (0.07, 0.10, 0.11), roughness=0.42, metallic=0.55)
    firefly_gold = make_mat("FireflyGold", (1.0, 0.84, 0.44), emission=(1.0, 0.74, 0.28), emission_strength=9.5)
    firefly_cyan = make_mat("FireflyCyan", (0.42, 0.86, 1.0), emission=(0.35, 0.80, 1.0), emission_strength=8.5)

    bpy.ops.mesh.primitive_plane_add(size=45, location=(0, 0, 0))
    bpy.context.active_object.data.materials.append(slate_ground)

    add_pedestal((0.25, 0.0, 0.0), dark_stone, linen_dim)

    # Graceful slender dark-iron sanctuary pavilion arches framing the hero bouquet in silhouette!
    for deg in (-52, 52, -115, 115):
        rad = math.radians(deg)
        cx = 0.25 + math.sin(rad) * 2.1
        cy = math.cos(rad) * 2.1
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.026, depth=3.6, location=(cx, cy, 1.8))
        bpy.context.active_object.data.materials.append(iron_dark)
    bpy.ops.mesh.primitive_torus_add(major_radius=2.1, minor_radius=0.032, location=(0.25, 0.0, 3.55))
    bpy.context.active_object.data.materials.append(iron_dark)

    # Winding dew-glistening dark flagstone stepping stones clearly visible in lower frame!
    rng = random.Random(303)
    path_pts = [
        (-1.45, -5.6), (-1.22, -4.75), (-0.92, -3.95), (-0.58, -3.20),
        (-0.24, -2.45), (0.02, -1.75), (0.18, -1.08),
    ]
    for px, py in path_pts:
        bpy.ops.mesh.primitive_cylinder_add(vertices=18, radius=0.35 + rng.uniform(-0.04, 0.05), depth=0.06, location=(px, py, 0.025))
        st = bpy.context.active_object
        st.scale = Vector((1.22, 0.80, 1.0))
        st.rotation_euler = Euler((0, 0, rng.uniform(0, 3.14)), "XYZ")
        st.data.materials.append(dark_stone)

    # 4 Warm frosted-glass low garden lanterns guiding the eye step-by-step along the curving path!
    for lx, ly, lz in [(-1.82, -4.65, 0.0), (0.48, -3.45, 0.0), (-1.15, -2.15, 0.0), (1.35, -1.35, 0.0)]:
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.055, depth=0.36, location=(lx, ly, lz + 0.18))
        bpy.context.active_object.data.materials.append(iron_dark)
        bpy.ops.mesh.primitive_cylinder_add(vertices=18, radius=0.085, depth=0.22, location=(lx, ly, lz + 0.44))
        bpy.context.active_object.data.materials.append(lantern_glass)
        bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=0.13, depth=0.08, location=(lx, ly, lz + 0.59))
        bpy.context.active_object.data.materials.append(iron_dark)

        ld = bpy.data.lights.new("LanternPt", type="POINT")
        ld.color = (1.0, 0.68, 0.30)
        ld.energy = 68.0
        ld.shadow_soft_size = 0.25
        lo = bpy.data.objects.new("LanternPt", ld)
        lo.location = Vector((lx, ly, lz + 0.48))
        bpy.context.scene.collection.objects.link(lo)

    # Dense twilight flower sea flanking the curving lane + rich misty tall floral backdrop
    species_ring = [
        "hydrangea_bush", "delphinium_blue_clump", "bellflower_spire",
        "lavender_bush", "fern_frond_clump", "rose_shrub",
        "delphinium_white_clump", "wax_mist", "tulip_blue_tuft", "cosmos_pastel",
    ]
    for i in range(88):
        side = -1 if i % 2 == 0 else 1
        y = rng.uniform(-6.2, 5.2)
        path_x = -0.25 * max(0.0, -y) + 0.15
        base_x = path_x + side * rng.uniform(0.95, 4.6)
        if math.hypot(base_x - 0.25, y) < 1.38:
            continue
        sp = species_ring[i % len(species_ring)]
        sc = rng.uniform(1.55, 2.65) if ("delphinium" in sp or "bellflower" in sp) else rng.uniform(1.38, 2.25)
        place_flora(templates, sp, (base_x, y, -0.02), (rng.uniform(-6, 6), rng.uniform(-6, 6), rng.uniform(0, 360)), sc)

    for i in range(52):
        x = rng.uniform(-5.8, 6.2)
        y = rng.uniform(1.5, 6.8)
        sp = species_ring[i % len(species_ring)]
        place_flora(templates, sp, (x, y, rng.uniform(-0.02, 0.45)), (0, 0, rng.uniform(0, 360)), rng.uniform(2.0, 3.2))

    # Lush overhanging twilight wisteria curtain framing the entire top arch of the shot!
    for wx, wy, wz, sc in [
        (-2.35, -4.2, 3.45, 2.05), (-1.55, -4.5, 3.55, 1.85), (-0.75, -4.6, 3.65, 1.60),
        (0.15, -4.6, 3.72, 1.50), (0.95, -4.5, 3.62, 1.75), (1.75, -4.3, 3.50, 2.00), (2.45, -4.0, 3.40, 2.10),
        (-1.65, -1.6, 3.55, 1.85), (1.95, -1.5, 3.50, 1.85), (0.25, 1.6, 3.65, 1.80),
    ]:
        place_flora(templates, "wisteria_drape", (wx, wy, wz), (0, 0, rng.uniform(0, 360)), sc)

    # Delicate cobalt-blue guiding butterfly positioned cleanly to left-midground (NOT blocking the bouquet!)
    add_delicate_butterfly((-0.78, -2.45, 1.68), (12, -20, -34), scale=0.88)

    # Subtle trailing golden firefly sparks curving from foreground lantern past the butterfly toward the bouquet!
    for t_i in range(18):
        u = t_i / 17.0
        mx = -1.35 + u * 1.45 + math.sin(u * 5.2) * 0.22
        my = -4.2 + u * 3.1
        mz = 0.85 + u * 1.05 + math.sin(u * 4.0) * 0.14
        add_bokeh_orb((mx, my, mz), rng.uniform(0.011, 0.022), firefly_gold if t_i % 2 == 0 else firefly_cyan)

    # Dreamy distant warm-gold & moonlit-cyan bokeh fireflies floating across the background flower sea!
    for i in range(65):
        fx = rng.uniform(-5.5, 5.8)
        fy = rng.uniform(1.8, 7.6)
        fz = rng.uniform(0.55, 3.9)
        add_bokeh_orb((fx, fy, fz), rng.uniform(0.020, 0.048), firefly_gold if i % 3 != 0 else firefly_cyan)

    # === CHIAROSCURO MUSEUM-GRADE LIGHTING ===
    spot_d = bpy.data.lights.new("HeroSpot", type="SPOT")
    spot_d.color = (1.0, 0.93, 0.82)
    spot_d.energy = 340.0
    spot_d.spot_size = math.radians(34)
    spot_d.spot_blend = 0.72
    spot_d.shadow_soft_size = 0.65
    spot_o = bpy.data.objects.new("HeroSpot", spot_d)
    spot_o.location = Vector((1.65, -2.35, 4.45))
    spot_o.rotation_euler = (Vector((0.25, 0.0, 1.76)) - spot_o.location).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(spot_o)

    moon_d = bpy.data.lights.new("MoonRim", type="AREA")
    moon_d.color = (0.38, 0.68, 1.0)
    moon_d.energy = 520.0
    moon_d.size = 7.0
    moon_o = bpy.data.objects.new("MoonRim", moon_d)
    moon_o.location = Vector((-2.8, 5.6, 4.8))
    moon_o.rotation_euler = (Vector((0.0, 0.0, 1.4)) - moon_o.location).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(moon_o)

    fill_d = bpy.data.lights.new("SoftBlueFill", type="AREA")
    fill_d.color = (0.48, 0.72, 0.98)
    fill_d.energy = 55.0
    fill_d.size = 5.0
    fill_o = bpy.data.objects.new("SoftBlueFill", fill_d)
    fill_o.location = Vector((-1.8, -6.5, 2.4))
    fill_o.rotation_euler = (Vector((0.1, 0.0, 1.5)) - fill_o.location).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(fill_o)

    cam_loc = (-1.18, -6.75, 1.98)
    cam_tgt = (0.12, 0.0, 1.52)
    focus_d = (Vector((0.25, 0.0, 1.72)) - Vector(cam_loc)).length
    setup_camera_with_dof(cam_loc, cam_tgt, lens=38, fstop=1.6, focus_dist=focus_d)

    scene.render.filepath = str(OUT_C)
    bpy.ops.render.render(write_still=True)
    print(f"[Concept C] Saved {OUT_C}")


# =========================================================================
# PROPOSAL D: 56mm f/1.4 Parting 3D Flower Curtain + Dreamy Photographic Garden Bokeh
# =========================================================================
def render_proposal_d() -> None:
    reset_scene()
    scene = bpy.context.scene
    scene.view_settings.exposure = 0.0

    world = bpy.data.worlds.new("GardenHDRIWorld")
    scene.world = world
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.14, 0.28, 0.20, 1.0)
    el_mid = ramp.color_ramp.elements.new(0.45)
    el_mid.color = (0.58, 0.72, 0.64, 1.0)
    ramp.color_ramp.elements[2].position = 0.80
    ramp.color_ramp.elements[2].color = (0.42, 0.64, 0.78, 1.0)
    bg.inputs["Strength"].default_value = 0.95
    nt.links.new(tex_coord.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    import_bouquet(target_height=1.64, base_pos=(0.0, 0.0, 0.94))
    templates = import_flora_templates()

    stone_mat = make_mat("WarmTravertine", (0.82, 0.79, 0.72), roughness=0.76)
    linen_mat = make_mat("IvoryLinen", (0.94, 0.92, 0.86), roughness=0.88)
    meadow_mat = make_mat("SunlitMeadow", (0.14, 0.28, 0.16), roughness=0.92)
    bokeh_sun = make_mat("SunBokeh", (1.0, 0.94, 0.72), emission=(1.0, 0.88, 0.58), emission_strength=7.5)
    bokeh_sky = make_mat("SkyBokeh", (0.76, 0.92, 1.0), emission=(0.64, 0.86, 1.0), emission_strength=5.5)

    bpy.ops.mesh.primitive_plane_add(size=45, location=(0, 0, 0))
    bpy.context.active_object.data.materials.append(meadow_mat)

    add_pedestal((0.0, 0.0, 0.0), stone_mat, linen_mat)

    rng = random.Random(404)

    # Lush Parting 3D Foreground Flower Curtain framing Left, Right & Top edges with dreamy optical f/1.4 blur!
    curtain = [
        ("hydrangea_bush", (-1.52, -3.15, 1.15), (12, 34, 20), 2.35),
        ("hydrangea_bush", (-1.38, -3.55, 1.92), (-8, 42, -15), 2.05),
        ("rose_shrub", (-1.45, -2.85, 0.65), (10, 22, 40), 2.25),
        ("fern_frond_clump", (-1.62, -3.45, 0.55), (14, 38, 12), 2.55),
        ("wax_mist", (-1.22, -3.32, 1.55), (0, 32, 30), 2.25),
        ("wisteria_drape", (-1.35, -3.55, 3.05), (0, 14, 15), 1.85),
        ("wisteria_drape", (-0.68, -3.65, 3.18), (0, 8, -20), 1.55),
        ("wisteria_drape", (0.05, -3.70, 3.28), (0, 0, 45), 1.32),
        ("hydrangea_bush", (1.54, -3.10, 1.18), (10, -34, 160), 2.35),
        ("hydrangea_bush", (1.42, -3.52, 1.95), (-10, -40, 195), 2.08),
        ("cosmos_pastel", (1.38, -2.95, 0.68), (8, -22, 120), 2.35),
        ("fern_frond_clump", (1.66, -3.42, 0.52), (12, -36, 170), 2.55),
        ("delphinium_white_clump", (1.42, -2.65, 0.80), (-8, -24, 90), 2.15),
        ("wisteria_drape", (1.34, -3.52, 3.04), (0, -14, 160), 1.85),
        ("wisteria_drape", (0.68, -3.64, 3.18), (0, -6, 205), 1.55),
        ("daisy_clump", (-0.82, -3.55, 0.50), (18, 0, 25), 1.75),
        ("tulip_cream_tuft", (0.85, -3.55, 0.50), (18, 0, 145), 1.75),
        ("lavender_bush", (-1.10, -3.35, 0.52), (12, 18, 55), 1.85),
        ("lavender_bush", (1.12, -3.35, 0.52), (12, -18, 215), 1.85),
    ]
    for sp, loc, rot, sc in curtain:
        place_flora(templates, sp, loc, rot, sc)

    bg_species = [
        "hydrangea_bush", "delphinium_blue_clump", "delphinium_white_clump",
        "cosmos_pastel", "lavender_bush", "rose_shrub",
        "bellflower_spire", "tulip_cream_tuft", "fern_frond_clump", "wax_mist",
    ]
    for i in range(110):
        x = rng.uniform(-6.8, 6.8)
        y = rng.uniform(1.6, 8.2)
        z = rng.uniform(-0.05, 2.2) * (0.28 + (y - 1.6) / 6.6)
        sp = bg_species[i % len(bg_species)]
        place_flora(templates, sp, (x, y, z), (rng.uniform(-8, 8), rng.uniform(-8, 8), rng.uniform(0, 360)), rng.uniform(2.0, 3.5))

    # Creamy optical golden-afternoon sunlight bokeh dots shimmering behind the garden canopy!
    for i in range(62):
        bx = rng.uniform(-5.8, 5.8)
        by = rng.uniform(4.5, 9.2)
        bz = rng.uniform(1.2, 4.9)
        add_bokeh_orb((bx, by, bz), rng.uniform(0.06, 0.16), bokeh_sun if i % 3 != 0 else bokeh_sky)

    # Graceful iridescent cerulean butterfly poised just inside the parted floral frame!
    add_delicate_butterfly((-0.82, -1.05, 2.02), (10, -18, -28), scale=0.86)

    sun_d = bpy.data.lights.new("GoldenAfternoonSun", type="SUN")
    sun_d.color = (1.0, 0.90, 0.74)
    sun_d.energy = 2.6
    sun_d.angle = math.radians(14)
    sun_o = bpy.data.objects.new("GoldenAfternoonSun", sun_d)
    sun_o.rotation_euler = Euler((math.radians(64), math.radians(-12), math.radians(128)), "XYZ")
    bpy.context.scene.collection.objects.link(sun_o)

    key_d = bpy.data.lights.new("GardenSoftKey", type="AREA")
    key_d.color = (0.98, 0.96, 0.91)
    key_d.energy = 130.0
    key_d.size = 4.5
    key_o = bpy.data.objects.new("GardenSoftKey", key_d)
    key_o.location = Vector((-2.8, -3.8, 2.6))
    key_o.rotation_euler = (Vector((0.0, 0.0, 1.72)) - key_o.location).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(key_o)

    rim_d = bpy.data.lights.new("BackGoldenRim", type="AREA")
    rim_d.color = (1.0, 0.88, 0.68)
    rim_d.energy = 320.0
    rim_d.size = 5.5
    rim_o = bpy.data.objects.new("BackGoldenRim", rim_d)
    rim_o.location = Vector((1.8, 4.5, 3.6))
    rim_o.rotation_euler = (Vector((0.0, 0.0, 1.65)) - rim_o.location).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(rim_o)

    cam_loc = (0.0, -5.35, 1.78)
    cam_tgt = (0.0, 0.0, 1.68)
    focus_d = (Vector((0.0, 0.0, 1.72)) - Vector(cam_loc)).length
    setup_camera_with_dof(cam_loc, cam_tgt, lens=54, fstop=1.4, focus_dist=focus_d)

    scene.render.filepath = str(OUT_D)
    bpy.ops.render.render(write_still=True)
    print(f"[Concept D] Saved {OUT_D}")


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    render_proposal_c()
    render_proposal_d()


if __name__ == "__main__":
    main()
