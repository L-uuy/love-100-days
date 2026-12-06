"""Export 15 rich, multi-stem Monet garden plant clusters (9 from BouquetForge + 6 newly sculpted Giverny species).

Run headless via:
  blender.exe --background --factory-startup --python scripts/build_garden_flora.py
"""
from __future__ import annotations

import json
import math
import random
from pathlib import Path
import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

SOURCE_DIR = Path(r"D:\bouquet-forge\output\birthday_bouquet\colored_models")
OUT_GLB = Path(r"D:\love-100-days\public\models\garden_flora.glb")
OUT_META = Path(r"D:\love-100-days\public\models\garden_flora_meta.json")
OUT_QA_IMG = Path(r"D:\love-100-days\scripts\garden_flora_qa.png")

BASE_SPECIES: dict[str, tuple[str, int]] = {
    "hydrangea_blue": ("hydrangea_blue_cluster_colored.blend", 480),
    "delphinium_blue": ("delphinium_spire_colored.blend", 560),
    "delphinium_white": ("delphinium_white_spire_colored.blend", 560),
    "tulip_cream": ("open_tulip_cream_colored.blend", 460),
    "tulip_blue": ("open_tulip_blue_colored.blend", 460),
    "scabiosa_mint": ("scabiosa_mint_colored.blend", 520),
    "rose_mint": ("rose_mint_green_colored.blend", 540),
    "rose_blue": ("rose_ice_blue_colored.blend", 540),
    "wax_sprig": ("faux_wax_sprig_colored.blend", 480),
    "tweedia_aqua": ("tweedia_aqua_blossom_colored.blend", 380),
    "ruscus_foliage": ("ruscus_dark_sprig_colored.blend", 380),
}


def srgb_to_lin(rgb: tuple[float, float, float]) -> tuple[float, float, float, float]:
    return (
        rgb[0] / 12.92 if rgb[0] <= 0.04045 else ((rgb[0] + 0.055) / 1.055) ** 2.4,
        rgb[1] / 12.92 if rgb[1] <= 0.04045 else ((rgb[1] + 0.055) / 1.055) ** 2.4,
        rgb[2] / 12.92 if rgb[2] <= 0.04045 else ((rgb[2] + 0.055) / 1.055) ** 2.4,
        1.0,
    )


def reset_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = "METRIC"


def tri_count(mesh: bpy.types.Mesh) -> int:
    return sum(max(1, len(p.vertices) - 2) for p in mesh.polygons)


def make_shared_garden_material() -> bpy.types.Material:
    mat = bpy.data.materials.new(name="MonetGardenFloraMat")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    vcol = nt.nodes.new("ShaderNodeVertexColor")
    vcol.layer_name = "Col"
    bsdf.inputs["Roughness"].default_value = 0.58
    bsdf.inputs["Metallic"].default_value = 0.0
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.28
    nt.links.new(vcol.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def load_base_species(sid: str, filename: str, target_tris: int, shared_mat: bpy.types.Material) -> bpy.types.Object:
    blend_path = SOURCE_DIR / filename
    with bpy.data.libraries.load(str(blend_path), link=False) as (data_from, data_to):
        data_to.objects = [name for name in data_from.objects]

    imported: list[bpy.types.Object] = []
    for obj in data_to.objects:
        if obj is None:
            continue
        if obj.type == "MESH":
            bpy.context.scene.collection.objects.link(obj)
            imported.append(obj)
        else:
            bpy.data.objects.remove(obj, do_unlink=True)

    bpy.ops.object.select_all(action="DESELECT")
    for obj in imported:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = imported[0]
    if len(imported) > 1:
        bpy.ops.object.join()

    obj = bpy.context.view_layer.objects.active
    obj.name = f"_base_{sid}"
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    if obj.data.color_attributes:
        ca = obj.data.color_attributes.get("Col") or obj.data.color_attributes[0]
        if ca.name != "Col":
            ca.name = "Col"
        obj.data.color_attributes.active_color = ca
        obj.data.color_attributes.render_color_index = list(obj.data.color_attributes).index(ca)

    raw_tris = tri_count(obj.data)
    if raw_tris > target_tris:
        ratio = max(0.03, min(1.0, float(target_tris) / float(raw_tris)))
        mod = obj.modifiers.new(name="LOD", type="DECIMATE")
        mod.decimate_type = "COLLAPSE"
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=mod.name)

    bpy.ops.object.shade_smooth()
    obj.data.validate(clean_customdata=False)

    verts = [v.co for v in obj.data.vertices]
    cx = 0.5 * (min(v.x for v in verts) + max(v.x for v in verts))
    cy = 0.5 * (min(v.y for v in verts) + max(v.y for v in verts))
    min_z = min(v.z for v in verts)
    for v in obj.data.vertices:
        v.co.x -= cx
        v.co.y -= cy
        v.co.z -= min_z
    obj.data.update()

    obj.data.materials.clear()
    obj.data.materials.append(shared_mat)
    for p in obj.data.polygons:
        p.material_index = 0
    return obj


def bmesh_to_object(
    name: str,
    bm: bmesh.types.BMesh,
    face_colors: list[tuple[float, float, float]],
    shared_mat: bpy.types.Material,
    rest_at_zero: bool = True,
) -> tuple[bpy.types.Object, dict]:
    """Convert a procedural BMesh with per-face sRGB colors into a smooth vertex-colored Blender Object."""
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)

    ca = mesh.color_attributes.new(name="Col", type="BYTE_COLOR", domain="CORNER")
    for p_idx, poly in enumerate(mesh.polygons):
        col = srgb_to_lin(face_colors[min(p_idx, len(face_colors) - 1)])
        for loop_idx in poly.loop_indices:
            ca.data[loop_idx].color = col
    mesh.color_attributes.active_color = ca
    mesh.color_attributes.render_color_index = 0

    for poly in mesh.polygons:
        poly.use_smooth = True

    if rest_at_zero and len(mesh.vertices) > 0:
        min_z = min(v.co.z for v in mesh.vertices)
        for v in mesh.vertices:
            v.co.z -= min_z
    mesh.update()
    mesh.validate(clean_customdata=False)

    mesh.materials.clear()
    mesh.materials.append(shared_mat)

    verts = [v.co for v in mesh.vertices]
    info = {
        "id": name.replace("garden__", ""),
        "tris": tri_count(mesh),
        "width": round(max(v.x for v in verts) - min(v.x for v in verts), 4),
        "depth": round(max(v.y for v in verts) - min(v.y for v in verts), 4),
        "height": round(max(v.z for v in verts) - min(v.z for v in verts), 4),
    }
    return obj, info


def add_bm_tube(
    bm: bmesh.types.BMesh,
    face_colors: list[tuple[float, float, float]],
    pts: list[Vector],
    r0: float,
    r1: float,
    sides: int,
    col_start: tuple[float, float, float],
    col_end: tuple[float, float, float],
) -> None:
    rings: list[list[bmesh.types.BMVert]] = []
    n = len(pts)
    for i, p in enumerate(pts):
        t = i / max(1, n - 1)
        rad = r0 + (r1 - r0) * t
        if i == 0:
            tan = (pts[1] - pts[0]).normalized()
        elif i == n - 1:
            tan = (pts[-1] - pts[-2]).normalized()
        else:
            tan = (pts[i + 1] - pts[i - 1]).normalized()
        up = Vector((0, 0, 1)) if abs(tan.z) < 0.92 else Vector((1, 0, 0))
        side_a = tan.cross(up).normalized()
        side_b = tan.cross(side_a).normalized()
        ring = []
        for s in range(sides):
            ang = (s / sides) * math.tau
            offset = (side_a * math.cos(ang) + side_b * math.sin(ang)) * rad
            ring.append(bm.verts.new(p + offset))
        rings.append(ring)

    for i in range(n - 1):
        t = (i + 0.5) / max(1, n - 1)
        col = (
            col_start[0] + (col_end[0] - col_start[0]) * t,
            col_start[1] + (col_end[1] - col_start[1]) * t,
            col_start[2] + (col_end[2] - col_start[2]) * t,
        )
        r_a = rings[i]
        r_b = rings[i + 1]
        for s in range(sides):
            sn = (s + 1) % sides
            bm.faces.new((r_a[s], r_a[sn], r_b[sn], r_b[s]))
            face_colors.append(col)


def add_bm_petal(
    bm: bmesh.types.BMesh,
    face_colors: list[tuple[float, float, float]],
    origin: Vector,
    rot: Matrix,
    length: float,
    width: float,
    arch: float,
    cup: float,
    col_base: tuple[float, float, float],
    col_tip: tuple[float, float, float],
) -> None:
    """Create a 3-segment sculpted botanical petal or leaf blade with graceful longitudinal arch and cup."""
    profile = [
        (0.00, 0.14, 0.0),
        (0.32, 0.78, arch * 0.45),
        (0.72, 1.00, arch * 0.85),
        (1.00, 0.18, arch),
    ]
    rows: list[list[bmesh.types.BMVert]] = []
    for t, wf, z_off in profile:
        y = t * length
        hw = 0.5 * width * wf
        v_l = bm.verts.new(origin + rot @ Vector((-hw, y, z_off + cup * wf)))
        v_m = bm.verts.new(origin + rot @ Vector((0.0, y, z_off)))
        v_r = bm.verts.new(origin + rot @ Vector((hw, y, z_off + cup * wf)))
        rows.append([v_l, v_m, v_r])

    for i in range(len(rows) - 1):
        t = (i + 0.5) / (len(rows) - 1)
        col = (
            col_base[0] + (col_tip[0] - col_base[0]) * t,
            col_base[1] + (col_tip[1] - col_base[1]) * t,
            col_base[2] + (col_tip[2] - col_base[2]) * t,
        )
        a = rows[i]
        b = rows[i + 1]
        bm.faces.new((a[0], a[1], b[1], b[0]))
        face_colors.append(col)
        bm.faces.new((a[1], a[2], b[2], b[1]))
        face_colors.append(col)


def add_bm_floret_bud(
    bm: bmesh.types.BMesh,
    face_colors: list[tuple[float, float, float]],
    center: Vector,
    rx: float,
    rz: float,
    rot: Matrix,
    col: tuple[float, float, float],
) -> None:
    """Create a sculpted faceted teardrop bud/floret (8 tris) for lavender & wisteria racemes."""
    top = bm.verts.new(center + rot @ Vector((0, 0, rz)))
    bot = bm.verts.new(center + rot @ Vector((0, 0, -rz * 0.65)))
    mid = []
    for k in range(5):
        a = (k / 5) * math.tau
        mid.append(bm.verts.new(center + rot @ Vector((math.cos(a) * rx, math.sin(a) * rx, 0.0))))
    for k in range(5):
        kn = (k + 1) % 5
        bm.faces.new((mid[k], mid[kn], top))
        face_colors.append(col)
        bm.faces.new((mid[kn], mid[k], bot))
        face_colors.append((col[0] * 0.82, col[1] * 0.82, col[2] * 0.88))


# =========================================================================
# 6 BRAND-NEW MONET / GIVERNY GARDEN SPECIES SCULPTED PROCEDURALLY IN BLENDER
# =========================================================================

def build_lavender_bush(shared_mat: bpy.types.Material) -> tuple[bpy.types.Object, dict]:
    """French Provence lavender bush: 11 slender silvery-sage stems topped with fragrant violet-lilac flower spikes."""
    bm = bmesh.new()
    fcols: list[tuple[float, float, float]] = []
    rng = random.Random(101)

    # Silvery-sage basal foliage needles fanning out
    for i in range(16):
        ang = (i / 16) * math.tau + rng.uniform(-0.15, 0.15)
        tilt = rng.uniform(0.55, 1.02)
        rot = Euler((tilt, 0.0, ang), "XYZ").to_matrix()
        add_bm_petal(
            bm, fcols, Vector((0, 0, 0.01)), rot,
            length=rng.uniform(0.15, 0.23), width=0.024, arch=-0.03, cup=0.005,
            col_base=(0.24, 0.36, 0.28), col_tip=(0.44, 0.56, 0.48),
        )

    # 11 graceful arching lavender flower spikes
    for s in range(11):
        ang = (s / 11) * math.tau + rng.uniform(-0.2, 0.2)
        reach = rng.uniform(0.06, 0.18) if s > 0 else 0.02
        h = rng.uniform(0.36, 0.52)
        pts = [
            Vector((0, 0, 0.0)),
            Vector((math.cos(ang) * reach * 0.45, math.sin(ang) * reach * 0.45, h * 0.45)),
            Vector((math.cos(ang) * reach, math.sin(ang) * reach, h * 0.85)),
            Vector((math.cos(ang) * reach * 1.18, math.sin(ang) * reach * 1.18, h)),
        ]
        add_bm_tube(bm, fcols, pts, 0.0045, 0.0026, 5, (0.28, 0.40, 0.31), (0.42, 0.52, 0.43))

        # Stacked whorls of fragrant lilac-lavender florets along upper 32% of each stem
        top_dir = (pts[-1] - pts[-2]).normalized()
        q = Vector((0, 0, 1)).rotation_difference(top_dir).to_matrix()
        for w in range(6):
            wt = w / 5.0
            base_pt = pts[2].lerp(pts[3], wt) + top_dir * (wt * 0.045)
            for k in range(3):
                fa = k * 2.094 + w * 0.9
                rad = 0.015 * (1.0 - wt * 0.42)
                off = q @ Vector((math.cos(fa) * rad, math.sin(fa) * rad, 0.0))
                frot = q @ Euler((0.45, 0.0, fa), "XYZ").to_matrix()
                lilac = (
                    0.48 + wt * 0.14 + rng.uniform(-0.03, 0.03),
                    0.41 + wt * 0.12,
                    0.76 + wt * 0.10,
                )
                add_bm_floret_bud(bm, fcols, base_pt + off, 0.010 * (1.05 - wt * 0.35), 0.019 * (1.0 - wt * 0.25), frot, lilac)

    return bmesh_to_object("garden__lavender_bush", bm, fcols, shared_mat)


def build_daisy_clump(shared_mat: bpy.types.Material) -> tuple[bpy.types.Object, dict]:
    """Luminous Monet meadow chamomile / oxeye daisies: crisp ivory petals + warm honey-gold button centers."""
    bm = bmesh.new()
    fcols: list[tuple[float, float, float]] = []
    rng = random.Random(202)

    # Low leafy rosette
    for i in range(10):
        ang = (i / 10) * math.tau + rng.uniform(-0.2, 0.2)
        rot = Euler((rng.uniform(0.65, 1.08), 0, ang), "XYZ").to_matrix()
        add_bm_petal(
            bm, fcols, Vector((0, 0, 0.01)), rot,
            length=rng.uniform(0.14, 0.21), width=0.042, arch=-0.025, cup=0.008,
            col_base=(0.20, 0.38, 0.20), col_tip=(0.35, 0.54, 0.30),
        )

    # 7 cheerful daisies at staggered heights & gentle angles
    blooms = [
        (0.0, 0.0, 0.34, 1.08),
        (0.11, 0.06, 0.28, 0.96),
        (-0.10, 0.08, 0.30, 1.00),
        (0.08, -0.10, 0.25, 0.90),
        (-0.09, -0.09, 0.26, 0.94),
        (0.16, -0.02, 0.22, 0.84),
        (-0.15, 0.01, 0.23, 0.86),
    ]
    for bx, by, bz, sc in blooms:
        pts = [
            Vector((bx * 0.15, by * 0.15, 0.0)),
            Vector((bx * 0.62, by * 0.62, bz * 0.55)),
            Vector((bx, by, bz)),
        ]
        add_bm_tube(bm, fcols, pts, 0.0045, 0.0032, 5, (0.23, 0.42, 0.22), (0.36, 0.56, 0.29))
        head_rot = Euler((rng.uniform(-0.26, 0.26), rng.uniform(-0.26, 0.26), rng.uniform(0, math.tau)), "XYZ").to_matrix()
        head_pos = Vector((bx, by, bz))

        # Warm honey-gold domed disc center
        add_bm_floret_bud(bm, fcols, head_pos + head_rot @ Vector((0, 0, 0.006)), 0.022 * sc, 0.014 * sc, head_rot, (0.94, 0.76, 0.28))

        # 12 delicate ray petals radiating around the sunny center
        for p in range(12):
            pa = (p / 12) * math.tau
            prot = head_rot @ Euler((0.12 + rng.uniform(-0.06, 0.08), 0, pa), "XYZ").to_matrix()
            add_bm_petal(
                bm, fcols, head_pos + head_rot @ Vector((math.cos(pa) * 0.014 * sc, math.sin(pa) * 0.014 * sc, 0.0)),
                prot,
                length=0.062 * sc, width=0.019 * sc, arch=-0.010 * sc, cup=0.004 * sc,
                col_base=(0.95, 0.95, 0.88), col_tip=(0.98, 0.98, 0.96),
            )

    return bmesh_to_object("garden__daisy_clump", bm, fcols, shared_mat)


def build_cosmos_pastel(shared_mat: bpy.types.Material) -> tuple[bpy.types.Object, dict]:
    """Airy Monet pastel blush-cream & pale-buttercup cosmos swaying high on graceful slender stems."""
    bm = bmesh.new()
    fcols: list[tuple[float, float, float]] = []
    rng = random.Random(303)

    # Feathery slender stems + leaves
    for i in range(8):
        ang = (i / 8) * math.tau + rng.uniform(-0.2, 0.2)
        rot = Euler((rng.uniform(0.55, 0.95), 0, ang), "XYZ").to_matrix()
        add_bm_petal(
            bm, fcols, Vector((0, 0, 0.02)), rot,
            length=rng.uniform(0.18, 0.25), width=0.026, arch=-0.03, cup=0.004,
            col_base=(0.24, 0.42, 0.25), col_tip=(0.40, 0.58, 0.36),
        )

    blooms = [
        (0.02, 0.02, 0.56, 1.12, (0.95, 0.83, 0.85), (0.99, 0.92, 0.93)),   # whisper blush pearl
        (-0.13, 0.08, 0.48, 1.02, (0.97, 0.92, 0.78), (0.99, 0.97, 0.88)),  # pale champagne buttercream
        (0.14, -0.06, 0.45, 0.98, (0.92, 0.84, 0.94), (0.97, 0.92, 0.98)),  # dreamy pastel lilac-pink
        (-0.06, -0.13, 0.41, 0.92, (0.97, 0.87, 0.84), (0.99, 0.94, 0.91)), # warm peach-ivory
        (0.10, 0.12, 0.39, 0.88, (0.95, 0.93, 0.80), (0.99, 0.98, 0.90)),   # cream-gold
    ]
    for bx, by, bz, sc, col_b, col_t in blooms:
        pts = [
            Vector((0, 0, 0.0)),
            Vector((bx * 0.42, by * 0.42, bz * 0.45)),
            Vector((bx * 0.85, by * 0.85, bz * 0.82)),
            Vector((bx, by, bz)),
        ]
        add_bm_tube(bm, fcols, pts, 0.0042, 0.0028, 5, (0.25, 0.43, 0.24), (0.39, 0.56, 0.32))
        head_rot = Euler((rng.uniform(-0.34, 0.34), rng.uniform(-0.34, 0.34), rng.uniform(0, math.tau)), "XYZ").to_matrix()
        head_pos = Vector((bx, by, bz))

        add_bm_floret_bud(bm, fcols, head_pos + head_rot @ Vector((0, 0, 0.008)), 0.020 * sc, 0.015 * sc, head_rot, (0.93, 0.77, 0.30))

        # 8 wide velvety cupped cosmos petals
        for p in range(8):
            pa = (p / 8) * math.tau
            prot = head_rot @ Euler((0.26 + rng.uniform(-0.07, 0.07), 0, pa), "XYZ").to_matrix()
            add_bm_petal(
                bm, fcols, head_pos + head_rot @ Vector((math.cos(pa) * 0.012 * sc, math.sin(pa) * 0.012 * sc, 0.0)),
                prot,
                length=0.088 * sc, width=0.052 * sc, arch=0.014 * sc, cup=0.010 * sc,
                col_base=col_b, col_tip=col_t,
            )

    return bmesh_to_object("garden__cosmos_pastel", bm, fcols, shared_mat)


def build_bellflower_spire(shared_mat: bpy.types.Material) -> tuple[bpy.types.Object, dict]:
    """Tall arching Monet periwinkle-violet & powder-blue campanula spires with sculpted 5-petal nodding bell cups."""
    bm = bmesh.new()
    fcols: list[tuple[float, float, float]] = []
    rng = random.Random(404)

    for i in range(7):
        ang = (i / 7) * math.tau + 0.3
        rot = Euler((0.76, 0, ang), "XYZ").to_matrix()
        add_bm_petal(
            bm, fcols, Vector((0, 0, 0.01)), rot,
            length=0.22, width=0.056, arch=-0.055, cup=0.012,
            col_base=(0.18, 0.35, 0.21), col_tip=(0.31, 0.51, 0.30),
        )

    spires = [
        (0.0, 0.0, 0.74, 0.11, 0.4),
        (0.08, -0.05, 0.62, 0.15, 2.4),
        (-0.07, 0.07, 0.56, 0.14, 4.5),
    ]
    for sx, sy, sh, bend, az in spires:
        pts = [
            Vector((sx * 0.2, sy * 0.2, 0.0)),
            Vector((sx + math.cos(az) * bend * 0.2, sy + math.sin(az) * bend * 0.2, sh * 0.36)),
            Vector((sx + math.cos(az) * bend * 0.65, sy + math.sin(az) * bend * 0.65, sh * 0.72)),
            Vector((sx + math.cos(az) * bend, sy + math.sin(az) * bend, sh)),
        ]
        add_bm_tube(bm, fcols, pts, 0.0075, 0.0032, 6, (0.22, 0.40, 0.23), (0.34, 0.52, 0.32))

        for b in range(9):
            bt = b / 8.0
            pos = pts[1].lerp(pts[3], 0.20 + bt * 0.76)
            fa = az + (b % 2) * 1.65 - 0.82 + rng.uniform(-0.28, 0.28)
            sc = 1.08 - bt * 0.44
            stem_out = Vector((math.cos(fa) * 0.032 * sc, math.sin(fa) * 0.032 * sc, -0.006))
            bell_origin = pos + stem_out
            bell_tilt = Euler((1.95 + rng.uniform(-0.18, 0.18), 0.0, fa + math.pi * 0.5), "XYZ").to_matrix()
            c_base = (0.44 + bt * 0.14, 0.45 + bt * 0.16, 0.82 + bt * 0.08)
            c_tip = (0.72 + bt * 0.18, 0.74 + bt * 0.16, 0.96)
            # 5 curved overlapping petals forming a delicate nodding bellflower trumpet!
            for p in range(5):
                pa = (p / 5) * math.tau
                prot = bell_tilt @ Euler((0.48, 0.0, pa), "XYZ").to_matrix()
                add_bm_petal(
                    bm, fcols, bell_origin, prot,
                    length=0.056 * sc, width=0.028 * sc, arch=-0.018 * sc, cup=0.008 * sc,
                    col_base=c_base, col_tip=c_tip,
                )

    return bmesh_to_object("garden__bellflower_spire", bm, fcols, shared_mat)


def build_fern_frond_clump(shared_mat: bpy.types.Material) -> tuple[bpy.types.Object, dict]:
    """Graceful arching feathery woodland fern clump (curved stems + paired leaflets) for rich dark-emerald contrast."""
    bm = bmesh.new()
    fcols: list[tuple[float, float, float]] = []
    rng = random.Random(505)

    for layer in range(2):
        fronds = 7 if layer == 0 else 5
        for i in range(fronds):
            ang = (i / fronds) * math.tau + layer * 0.42 + rng.uniform(-0.14, 0.14)
            reach = rng.uniform(0.36, 0.48) if layer == 0 else rng.uniform(0.24, 0.34)
            peak_h = rng.uniform(0.24, 0.34) if layer == 0 else rng.uniform(0.32, 0.42)
            tip_h = peak_h * (0.42 if layer == 0 else 0.72)

            dx = math.cos(ang)
            dy = math.sin(ang)
            pts = [
                Vector((0, 0, 0.0)),
                Vector((dx * reach * 0.32, dy * reach * 0.32, peak_h * 0.72)),
                Vector((dx * reach * 0.68, dy * reach * 0.68, peak_h)),
                Vector((dx * reach, dy * reach, tip_h)),
            ]
            add_bm_tube(bm, fcols, pts, 0.005, 0.002, 4, (0.16, 0.32, 0.18), (0.28, 0.48, 0.27))

            # 8 pairs of delicate feather-like pinnae fanning along each arching fern frond
            for k in range(8):
                kt = (k + 1) / 8.8
                if kt < 0.33:
                    p = pts[0].lerp(pts[1], kt / 0.33)
                    tan = (pts[1] - pts[0]).normalized()
                elif kt < 0.66:
                    p = pts[1].lerp(pts[2], (kt - 0.33) / 0.33)
                    tan = (pts[2] - pts[1]).normalized()
                else:
                    p = pts[2].lerp(pts[3], (kt - 0.66) / 0.34)
                    tan = (pts[3] - pts[2]).normalized()

                env = math.sin(kt * math.pi)
                plen = (0.042 + env * 0.068) * (1.0 if layer == 0 else 0.82)
                pwid = 0.018 + env * 0.016
                c_b = (0.15, 0.32, 0.18) if layer == 0 else (0.21, 0.42, 0.23)
                c_t = (0.30, 0.52, 0.29) if layer == 0 else (0.42, 0.64, 0.36)
                frond_rot = Vector((0, 1, 0)).rotation_difference(tan).to_matrix()
                for side in (-1, 1):
                    lrot = frond_rot @ Euler((0.12, side * 0.18, side * 1.05), "XYZ").to_matrix()
                    add_bm_petal(bm, fcols, p, lrot, length=plen, width=pwid, arch=-0.012, cup=0.004, col_base=c_b, col_tip=c_t)

    return bmesh_to_object("garden__fern_frond_clump", bm, fcols, shared_mat)


def build_wisteria_drape(shared_mat: bpy.types.Material) -> tuple[bpy.types.Object, dict]:
    """Cascading Giverny wisteria floral raceme curtain (pivot at TOP Z=0, hanging downward!) for trees, archway & pavilion."""
    bm = bmesh.new()
    fcols: list[tuple[float, float, float]] = []
    rng = random.Random(606)

    # 3 hanging tapered floral racemes per curtain cluster (pivot at top so they drape cleanly off branches & arches!)
    racemes = [
        (0.0, 0.0, 0.64),
        (0.09, 0.05, 0.48),
        (-0.08, -0.05, 0.54),
    ]
    for rx, ry, rlen in racemes:
        pts = [
            Vector((rx * 0.4, ry * 0.4, 0.0)),
            Vector((rx * 0.85, ry * 0.85, -rlen * 0.45)),
            Vector((rx, ry, -rlen)),
        ]
        add_bm_tube(bm, fcols, pts, 0.005, 0.0022, 4, (0.26, 0.42, 0.26), (0.44, 0.56, 0.42))

        steps = 11
        for k in range(steps):
            t = k / (steps - 1)
            z = -0.04 - t * (rlen - 0.04)
            cx = rx * (0.45 + t * 0.55)
            cy = ry * (0.45 + t * 0.55)
            ring_n = 4 if t < 0.65 else 3
            spread = 0.048 * (1.0 - t * 0.62)
            for j in range(ring_n):
                fa = (j / ring_n) * math.tau + k * 0.78
                px = cx + math.cos(fa) * spread
                py = cy + math.sin(fa) * spread
                frot = Euler((2.65, 0, fa), "XYZ").to_matrix()
                # Soft cascading ombre: periwinkle-wisteria at top -> ethereal ice-lavender-white at tips!
                col = (
                    0.62 + t * 0.30,
                    0.64 + t * 0.28,
                    0.94 + t * 0.04,
                )
                sz = (0.022 - t * 0.009) * rng.uniform(0.88, 1.14)
                add_bm_floret_bud(bm, fcols, Vector((px, py, z)), sz, sz * 1.65, frot, col)

    # Small cluster of glossy foliage leaves right at the top attachment point
    for i in range(5):
        ang = (i / 5) * math.tau
        rot = Euler((1.15, 0, ang), "XYZ").to_matrix()
        add_bm_petal(
            bm, fcols, Vector((0, 0, 0.0)), rot,
            length=0.14, width=0.045, arch=-0.03, cup=0.008,
            col_base=(0.20, 0.38, 0.22), col_tip=(0.35, 0.54, 0.32),
        )

    # Keep pivot at top Z = 0 so hanging curtains attach naturally to arches & tree boughs!
    return bmesh_to_object("garden__wisteria_drape", bm, fcols, shared_mat, rest_at_zero=False)


def add_curved_stem_mesh(
    name: str,
    p0: Vector,
    p1: Vector,
    r0: float,
    r1: float,
    shared_mat: bpy.types.Material,
    color_srgb: tuple[float, float, float] = (0.26, 0.42, 0.24),
) -> bpy.types.Object:
    vec = p1 - p0
    length = max(0.02, vec.length)
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=1.0, depth=length, end_fill_type="NOTHING")
    stem = bpy.context.active_object
    stem.name = name

    for v in stem.data.vertices:
        t = (v.co.z + length * 0.5) / length
        rad = r0 + (r1 - r0) * t
        v.co.x *= rad
        v.co.y *= rad
        v.co.z = t * length
    stem.data.update()

    q = Vector((0, 0, 1)).rotation_difference(vec.normalized())
    stem.matrix_world = Matrix.Translation(p0) @ q.to_matrix().to_4x4()
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    ca = stem.data.color_attributes.new(name="Col", type="BYTE_COLOR", domain="CORNER")
    lin = srgb_to_lin(color_srgb)
    for loop_idx in range(len(stem.data.loops)):
        ca.data[loop_idx].color = lin
    stem.data.color_attributes.active_color = ca
    stem.data.materials.clear()
    stem.data.materials.append(shared_mat)
    return stem


def clone_part(
    base: bpy.types.Object,
    loc: tuple[float, float, float],
    rot_deg: tuple[float, float, float],
    scale: float | tuple[float, float, float] = 1.0,
) -> bpy.types.Object:
    dup = base.copy()
    dup.data = base.data.copy()
    bpy.context.scene.collection.objects.link(dup)
    dup.location = Vector(loc)
    dup.rotation_euler = Euler(tuple(math.radians(a) for a in rot_deg), "XYZ")
    if isinstance(scale, (int, float)):
        dup.scale = Vector((scale, scale, scale))
    else:
        dup.scale = Vector(scale)
    return dup


def join_cluster(name: str, parts: list[bpy.types.Object], shared_mat: bpy.types.Material) -> tuple[bpy.types.Object, dict]:
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1:
        bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.shade_smooth()
    obj.data.validate(clean_customdata=False)

    verts = [v.co for v in obj.data.vertices]
    min_z = min(v.z for v in verts)
    max_z = max(v.z for v in verts)
    min_x = min(v.x for v in verts)
    max_x = max(v.x for v in verts)
    min_y = min(v.y for v in verts)
    max_y = max(v.y for v in verts)
    for v in obj.data.vertices:
        v.co.z -= min_z
    obj.data.update()

    if obj.data.color_attributes:
        ca = obj.data.color_attributes.get("Col") or obj.data.color_attributes[0]
        obj.data.color_attributes.active_color = ca
        obj.data.color_attributes.render_color_index = list(obj.data.color_attributes).index(ca)

    obj.data.materials.clear()
    obj.data.materials.append(shared_mat)
    for p in obj.data.polygons:
        p.material_index = 0

    info = {
        "id": name.replace("garden__", ""),
        "tris": tri_count(obj.data),
        "width": round(max_x - min_x, 4),
        "depth": round(max_y - min_y, 4),
        "height": round(max_z - min_z, 4),
    }
    return obj, info


def render_qa_new(new_objs: list[bpy.types.Object], out_img: Path) -> None:
    """Render just the 6 brand-new Monet species in a crisp close-up QA showcase."""
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 600
    scene.render.image_settings.file_format = "PNG"

    world = bpy.data.worlds.new("QAWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.10, 0.15, 0.14, 1.0)
        bg.inputs[1].default_value = 0.7

    # Hide other objects during QA render
    new_set = set(new_objs)
    for o in bpy.data.objects:
        if o.type == "MESH" and o not in new_set:
            o.hide_render = True

    spacing = 0.68
    offset = -0.5 * (len(new_objs) - 1) * spacing
    for i, obj in enumerate(new_objs):
        z_lift = 0.66 if "wisteria" in obj.name else 0.0
        obj.location = Vector((offset + i * spacing, 0.0, z_lift))

    sun_data = bpy.data.lights.new("Sun", type="SUN")
    sun_data.energy = 2.6
    sun_obj = bpy.data.objects.new("Sun", sun_data)
    sun_obj.rotation_euler = (math.radians(58), math.radians(-26), math.radians(32))
    scene.collection.objects.link(sun_obj)

    fill_data = bpy.data.lights.new("Fill", type="AREA")
    fill_data.energy = 30.0
    fill_data.size = 4.0
    fill_obj = bpy.data.objects.new("Fill", fill_data)
    fill_obj.location = Vector((-2.0, -3.2, 1.8))
    fill_obj.rotation_euler = (math.radians(68), 0.0, math.radians(-26))
    scene.collection.objects.link(fill_obj)

    cam_data = bpy.data.cameras.new("QACam")
    cam_data.lens = 48
    cam_obj = bpy.data.objects.new("QACam", cam_data)
    cam_obj.location = Vector((0.0, -4.6, 1.15))
    direction = Vector((0.0, 0.0, 0.34)) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    scene.render.filepath = str(out_img)
    bpy.ops.render.render(write_still=True)

    for o in bpy.data.objects:
        if o.type == "MESH":
            o.hide_render = False
            o.location = Vector((0.0, 0.0, 0.0))
    bpy.data.objects.remove(sun_obj, do_unlink=True)
    bpy.data.objects.remove(fill_obj, do_unlink=True)
    bpy.data.objects.remove(cam_obj, do_unlink=True)


def main() -> None:
    reset_scene()
    shared_mat = make_shared_garden_material()

    bases: dict[str, bpy.types.Object] = {}
    for sid, (fname, t_tris) in BASE_SPECIES.items():
        bases[sid] = load_base_species(sid, fname, t_tris, shared_mat)

    clusters: list[bpy.types.Object] = []
    meta: list[dict] = []

    # --- Original 9 BouquetForge-Matched Botanical Clusters ---
    # 1. Hydrangea Bush
    parts = []
    for k in range(6):
        ang = k * 60.0 + 15.0
        parts.append(clone_part(bases["ruscus_foliage"], (math.cos(math.radians(ang)) * 0.06, math.sin(math.radians(ang)) * 0.06, 0.0), (38.0, 0.0, ang + 90.0), 1.55))
    for loc, rot, sc in [
        ((0.0, 0.0, 0.29), (4, 6, 10), 1.75),
        ((0.14, 0.07, 0.24), (24, -18, 72), 1.55),
        ((-0.14, 0.09, 0.23), (22, 20, 148), 1.52),
        ((0.09, -0.14, 0.21), (-24, -16, 220), 1.48),
        ((-0.12, -0.12, 0.22), (-20, 22, 305), 1.50),
    ]:
        parts.append(clone_part(bases["hydrangea_blue"], loc, rot, sc))
        parts.append(add_curved_stem_mesh("hstem", Vector((0, 0, 0.0)), Vector(loc), 0.009, 0.006, shared_mat))
    c, info = join_cluster("garden__hydrangea_bush", parts, shared_mat)
    clusters.append(c); meta.append(info)

    # 2. Blue Delphinium Clump
    parts = []
    for loc, rot, sc in [
        ((0.0, 0.0, 0.05), (4, -3, 18), 1.78),
        ((0.10, -0.05, 0.03), (-11, 9, 138), 1.56),
        ((-0.09, 0.06, 0.03), (9, 10, 255), 1.46),
    ]:
        parts.append(clone_part(bases["delphinium_blue"], loc, rot, sc))
    for k in range(4):
        parts.append(clone_part(bases["ruscus_foliage"], (0, 0, 0.0), (42, 0, k * 90.0 + 25.0), 1.2))
    c, info = join_cluster("garden__delphinium_blue_clump", parts, shared_mat)
    clusters.append(c); meta.append(info)

    # 3. White Delphinium Clump
    parts = []
    for loc, rot, sc in [
        ((0.0, 0.0, 0.05), (-5, 4, 42), 1.75),
        ((-0.10, -0.05, 0.03), (10, -9, 172), 1.52),
        ((0.09, 0.07, 0.03), (-8, -11, 290), 1.44),
    ]:
        parts.append(clone_part(bases["delphinium_white"], loc, rot, sc))
    for k in range(4):
        parts.append(clone_part(bases["ruscus_foliage"], (0, 0, 0.0), (44, 0, k * 90.0 + 10.0), 1.15))
    c, info = join_cluster("garden__delphinium_white_clump", parts, shared_mat)
    clusters.append(c); meta.append(info)

    # 4 & 5. Cream & Blue Tulip Tufts
    tulip_layout = [
        ((0.0, 0.0, 0.16), (6, -4, 15), 1.38),
        ((0.11, 0.05, 0.12), (16, -12, 128), 1.24),
        ((-0.10, -0.06, 0.13), (-14, 14, 245), 1.28),
    ]
    for tid, bkey in [("garden__tulip_cream_tuft", "tulip_cream"), ("garden__tulip_blue_tuft", "tulip_blue")]:
        parts = []
        for loc, rot, sc in tulip_layout:
            parts.append(clone_part(bases[bkey], loc, rot, sc))
            parts.append(add_curved_stem_mesh("tstem", Vector((loc[0] * 0.3, loc[1] * 0.3, 0.0)), Vector((loc[0], loc[1], loc[2] + 0.06)), 0.008, 0.006, shared_mat))
        for k in range(3):
            parts.append(clone_part(bases["ruscus_foliage"], (0, 0, 0), (34, 0, k * 120 + 25), 1.05))
        c, info = join_cluster(tid, parts, shared_mat)
        clusters.append(c); meta.append(info)

    # 6. Dual-Tone Garden Rose Shrub
    parts = []
    for kind, loc, rot, sc in [
        ("rose_blue", (0.04, 0.03, 0.22), (8, -6, 20), 1.50),
        ("rose_mint", (-0.09, 0.07, 0.19), (16, 14, 140), 1.46),
        ("rose_blue", (-0.06, -0.10, 0.16), (-18, 12, 240), 1.38),
        ("rose_mint", (0.11, -0.07, 0.17), (-15, -16, 320), 1.42),
    ]:
        parts.append(clone_part(bases[kind], loc, rot, sc))
        parts.append(add_curved_stem_mesh("rstem", Vector((0, 0, 0.0)), Vector((loc[0], loc[1], loc[2] + 0.05)), 0.008, 0.006, shared_mat))
    for k in range(5):
        parts.append(clone_part(bases["ruscus_foliage"], (0, 0, 0.0), (42, 0, k * 72 + 12), 1.35))
    c, info = join_cluster("garden__rose_shrub", parts, shared_mat)
    clusters.append(c); meta.append(info)

    # 7. Mint Scabiosa & Tweedia Cloud
    parts = []
    for loc, rot, sc in [
        ((0.0, 0.0, 0.20), (6, -5, 10), 1.35),
        ((0.12, -0.06, 0.15), (-14, -12, 130), 1.20),
        ((-0.11, 0.08, 0.17), (12, 14, 250), 1.24),
    ]:
        parts.append(clone_part(bases["scabiosa_mint"], loc, rot, sc))
        parts.append(add_curved_stem_mesh("sstem", Vector((0, 0, 0.0)), Vector((loc[0], loc[1], loc[2] + 0.04)), 0.006, 0.0045, shared_mat))
    for loc, rot, sc in [((0.07, 0.10, 0.24), (18, -10, 40), 1.35), ((-0.09, -0.08, 0.22), (-16, 12, 200), 1.30)]:
        parts.append(clone_part(bases["tweedia_aqua"], loc, rot, sc))
        parts.append(add_curved_stem_mesh("twstem", Vector((0, 0, 0.0)), Vector(loc), 0.005, 0.0035, shared_mat))
    for k in range(3):
        parts.append(clone_part(bases["ruscus_foliage"], (0, 0, 0.0), (44, 0, k * 120), 1.0))
    c, info = join_cluster("garden__scabiosa_cloud", parts, shared_mat)
    clusters.append(c); meta.append(info)

    # 8. White Waxflower Mist
    parts = [clone_part(bases["wax_sprig"], (0, 0, 0.04), (24, 0, k * 120.0 + 18.0), 1.65) for k in range(3)]
    c, info = join_cluster("garden__wax_mist", parts, shared_mat)
    clusters.append(c); meta.append(info)

    # 9. Deep Ruscus Foliage Bush
    parts = [clone_part(bases["ruscus_foliage"], (0, 0, 0.0), (32.0 + (k % 2) * 18.0, 0, k * 60.0 + (k % 2) * 14.0), 1.55) for k in range(6)]
    c, info = join_cluster("garden__foliage_bush", parts, shared_mat)
    clusters.append(c); meta.append(info)

    # Clean up temporary bases
    for b in bases.values():
        bpy.data.objects.remove(b, do_unlink=True)

    # --- 6 BRAND-NEW MONET / GIVERNY BOTANICAL SPECIES ---
    new_objs: list[bpy.types.Object] = []
    for builder in (
        build_lavender_bush,
        build_daisy_clump,
        build_cosmos_pastel,
        build_bellflower_spire,
        build_fern_frond_clump,
        build_wisteria_drape,
    ):
        obj, info = builder(shared_mat)
        clusters.append(obj)
        new_objs.append(obj)
        meta.append(info)

    render_qa_new(new_objs, OUT_QA_IMG)

    bpy.ops.object.select_all(action="DESELECT")
    for obj in clusters:
        obj.location = Vector((0.0, 0.0, 0.0))
        obj.select_set(True)

    OUT_GLB.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(OUT_GLB),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_texcoords=False,
        export_normals=True,
        export_materials="EXPORT",
        export_vertex_color="MATERIAL",
    )

    OUT_META.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    for info in meta:
        print(f"[MonetFlora15] {info['id']:24s} | {info['tris']:5d} tris | h={info['height']:.3f}m w={info['width']:.3f}m")
    print(f"[MonetFlora15] Exported {OUT_GLB} ({OUT_GLB.stat().st_size / 1024:.1f} KB, {len(clusters)} species)")


if __name__ == "__main__":
    main()
