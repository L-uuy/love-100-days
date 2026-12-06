"""Sculpt three Ghibli/Monet painterly blue-hour botanical trees (recessed AO core + dense shingled tangential foliage tufts) and render QA sheet."""
import math
import random
from math import cos, pi, sin
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
rng = random.Random(20261209)
TAU = 2.0 * pi


def srgb_to_linear(hex_str: str) -> Vector:
    vals = []
    for i in (0, 2, 4):
        c = int(hex_str[i : i + 2], 16) / 255.0
        vals.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return Vector(vals)


def lerp_vec(a: Vector, b: Vector, t: float) -> Vector:
    t = max(0.0, min(1.0, t))
    return a * (1.0 - t) + b * t


def create_material() -> bpy.types.Material:
    mat = bpy.data.materials.new("PaintedMoonlitWoodland")
    mat.use_nodes = True
    mat.use_backface_culling = False
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bsdf = nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = 0.89
    bsdf.inputs["Specular IOR Level"].default_value = 0.14
    vcol = nodes.new("ShaderNodeVertexColor")
    vcol.layer_name = "Woodland"
    links.new(vcol.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


class TreeBuilder:
    def __init__(self) -> None:
        self.verts: list[tuple[float, float, float]] = []
        self.faces: list[tuple[int, ...]] = []
        self.normals: list[tuple[float, float, float]] = []
        self.colors: list[tuple[float, float, float, float]] = []

    def add_vert(self, p: Vector, n: Vector, c: Vector) -> int:
        nn = n.normalized() if n.length > 1e-6 else Vector((0.0, 0.0, 1.0))
        self.verts.append((p.x, p.y, p.z))
        self.normals.append((nn.x, nn.y, nn.z))
        self.colors.append(
            (
                max(0.0, min(1.0, c.x)),
                max(0.0, min(1.0, c.y)),
                max(0.0, min(1.0, c.z)),
                1.0,
            )
        )
        return len(self.verts) - 1

    def add_limb(
        self,
        points: list[Vector],
        radii: list[float],
        bark_dark: Vector,
        bark_light: Vector,
        moss_col: Vector,
        sides: int = 10,
    ) -> None:
        rings: list[list[int]] = []
        n_pts = len(points)
        prev_u: Vector | None = None
        for k, p in enumerate(points):
            t_along = k / max(1, n_pts - 1)
            prev_p = points[max(0, k - 1)]
            next_p = points[min(n_pts - 1, k + 1)]
            tangent = (next_p - prev_p).normalized()
            if prev_u is None:
                ref = Vector((0.0, 1.0, 0.0)) if abs(tangent.y) < 0.92 else Vector((1.0, 0.0, 0.0))
                u = tangent.cross(ref).normalized()
            else:
                u = prev_u - tangent * prev_u.dot(tangent)
                if u.length < 1e-4:
                    ref = Vector((0.0, 1.0, 0.0)) if abs(tangent.y) < 0.92 else Vector((1.0, 0.0, 0.0))
                    u = tangent.cross(ref)
                u.normalize()
            prev_u = u
            v = tangent.cross(u).normalized()
            ring: list[int] = []
            for j in range(sides):
                ang = TAU * j / sides
                rad_dir = u * cos(ang) + v * sin(ang)
                flute = 1.0 + 0.08 * sin(j * 3.0 + k * 0.65)
                bark_c = lerp_vec(
                    bark_dark,
                    bark_light,
                    0.40 + 0.42 * max(0.0, rad_dir.z) + 0.16 * sin(ang * 2.0 + k * 0.3),
                )
                if p.z < 1.15:
                    moss_w = max(0.0, 1.0 - max(0.0, p.z) / 1.15) * 0.42
                    bark_c = lerp_vec(bark_c, moss_col, moss_w)
                bark_c *= 1.0 - 0.25 * t_along
                ring.append(self.add_vert(p + rad_dir * (radii[k] * flute), rad_dir, bark_c))
            if rings:
                prev_r = rings[-1]
                for j in range(sides):
                    jn = (j + 1) % sides
                    self.faces.append((prev_r[j], prev_r[jn], ring[jn], ring[j]))
            rings.append(ring)

    def add_shadow_core(
        self,
        center: Vector,
        rx: float,
        ry: float,
        rz: float,
        crown_center: Vector,
        col_deep: Vector,
        col_core: Vector,
        u_segs: int = 12,
        v_segs: int = 7,
        seed_offset: float = 0.0,
        cylindrical_axis: Vector | None = None,
    ) -> None:
        """Recessed dark ambient-occlusion foliage core tucked at ~0.74x inside the leaf shell (zero gaps, never exposed as clay!)."""
        up = Vector((0.0, 0.0, 1.0))

        def make_vert(theta: float, phi: float) -> int:
            st = sin(theta)
            ct = cos(theta)
            d_loc = Vector((st * cos(phi), st * sin(phi), ct))
            bump = 1.0 + 0.14 * sin(d_loc.x * 4.2 + seed_offset) * cos(d_loc.y * 3.8 - seed_offset)
            pt = center + Vector((d_loc.x * rx, d_loc.y * ry, d_loc.z * rz)) * bump
            if cylindrical_axis is not None:
                rad = Vector((pt.x - cylindrical_axis.x, pt.y - cylindrical_axis.y, 0.0))
                out_n = (rad.normalized() * 0.8 + up * 0.3).normalized() if rad.length > 1e-4 else up.copy()
            else:
                out = pt - crown_center
                out_n = (out.normalized() * 0.72 + d_loc * 0.28 + up * 0.15).normalized() if out.length > 1e-4 else up.copy()
            w = max(0.0, min(1.0, 0.35 + 0.65 * max(0.0, out_n.z)))
            return self.add_vert(pt, out_n, lerp_vec(col_deep, col_core, w))

        top_pole = make_vert(0.0, 0.0)
        bot_pole = make_vert(pi, 0.0)
        rings = [
            [make_vert(pi * iv / v_segs, TAU * iu / u_segs) for iu in range(u_segs)]
            for iv in range(1, v_segs)
        ]
        r0 = rings[0]
        for iu in range(u_segs):
            self.faces.append((top_pole, r0[iu], r0[(iu + 1) % u_segs]))
        for iv in range(len(rings) - 1):
            ru, rd = rings[iv], rings[iv + 1]
            for iu in range(u_segs):
                iun = (iu + 1) % u_segs
                self.faces.append((ru[iu], rd[iu], rd[iun], ru[iun]))
        rl = rings[-1]
        for iu in range(u_segs):
            self.faces.append((bot_pole, rl[(iu + 1) % u_segs], rl[iu]))

    def add_leaf_blade(
        self,
        origin: Vector,
        direction: Vector,
        outward_hint: Vector,
        length: float,
        width: float,
        arch: float,
        col_base: Vector,
        col_tip: Vector,
    ) -> None:
        """Compact 5-vertex curved ovate leaf with outward winding & Ghibli canopy normal."""
        fwd = direction.normalized()
        out = outward_hint.normalized()
        side = out.cross(fwd)
        if side.length < 1e-4:
            ref = Vector((0.0, 0.0, 1.0)) if abs(fwd.z) < 0.9 else Vector((1.0, 0.0, 0.0))
            side = ref.cross(fwd)
        side.normalize()
        face_n = fwd.cross(side).normalized()
        if face_n.dot(out) < 0:
            side = -side
            face_n = -face_n

        up = Vector((0.0, 0.0, 1.0))
        shading_n = (out * 0.76 + face_n * 0.16 + up * 0.16).normalized()

        # 5-vertex soft cupped ovate leaf (base, left-belly, spine-arch, right-belly, soft-tip)
        specs = [
            (0.00, 0.00, 0.00, 0.00),
            (0.48, -1.00, 0.20 * arch, 0.45),
            (0.50, 0.00, arch, 0.55),
            (0.48, 1.00, 0.20 * arch, 0.45),
            (1.00, 0.00, -0.15 * arch, 1.00),
        ]
        ids = []
        for fl, fw, fa, ct in specs:
            p = origin + fwd * (length * fl) + side * (width * fw) + face_n * fa
            n = (shading_n + side * (fw * 0.14)).normalized()
            ids.append(self.add_vert(p, n, lerp_vec(col_base, col_tip, ct)))
        b, l, c, r, tip = ids
        self.faces.extend([(b, l, c), (b, c, r), (l, tip, c), (c, tip, r)])

    def add_shingled_leaf_canopy(
        self,
        center: Vector,
        rx: float,
        ry: float,
        rz: float,
        spray_count: int,
        crown_center: Vector,
        col_deep: Vector,
        col_core: Vector,
        col_mid: Vector,
        col_tip: Vector,
        col_accent: Vector,
        leaf_len: float,
        leaf_w_ratio: float = 0.52,
        droop: float = 0.25,
        add_core: bool = True,
        seed_offset: float = 0.0,
    ) -> None:
        """Ghibli/Monet painterly foliage cloud: recessed dark AO core completely clad in shingled tangential 3-leaf sprays!"""
        if add_core:
            self.add_shadow_core(
                center=center,
                rx=rx * 0.72,
                ry=ry * 0.72,
                rz=rz * 0.70,
                crown_center=crown_center,
                col_deep=col_deep,
                col_core=col_core,
                u_segs=10,
                v_segs=6,
                seed_offset=seed_offset,
            )

        up = Vector((0.0, 0.0, 1.0))
        for i in range(spray_count):
            # Uniform Fibonacci sphere covering the entire lobe surface (slightly sparser underneath)
            u = (i + 0.5) / spray_count
            z_dir = 1.0 - 1.72 * u  # 1.0 down to -0.72
            r_xy = math.sqrt(max(0.005, 1.0 - z_dir * z_dir))
            phi = i * 2.39996 + rng.uniform(-0.16, 0.16)
            d_loc = Vector((r_xy * cos(phi), r_xy * sin(phi), z_dir))

            # Keep every spray firmly anchored into the foliage volume (zero floating leaves!)
            bump = 0.75 + 0.13 * sin(phi * 3.0 + z_dir * 4.0 + seed_offset) + rng.uniform(-0.04, 0.05)
            origin = center + Vector((d_loc.x * rx, d_loc.y * ry, d_loc.z * rz * (0.86 if z_dir < 0 else 1.00))) * bump

            # Outward spherical Ghibli canopy normal
            crown_out = origin - crown_center
            crown_out.z *= 0.82
            crown_out = crown_out.normalized() if crown_out.length > 1e-4 else up.copy()
            out_hint = (crown_out * 0.74 + d_loc * 0.26 + up * 0.18).normalized()

            # Compute TANGENTIAL shingle flow direction (leaves drape over the canopy dome instead of poking out like spikes!)
            horiz = Vector((d_loc.x, d_loc.y, 0.0))
            if horiz.length < 0.08:
                horiz = Vector((cos(phi), sin(phi), 0.0))
            else:
                horiz.normalize()
            tang_side = Vector((-horiz.y, horiz.x, 0.0))
            # Near apex: leaves fan horizontally outward; along sides: leaves drape gently downward along the slope!
            slope_tang = (horiz * (0.72 + 0.25 * max(0.0, z_dir)) + up * (-droop - 0.42 * (1.0 - max(0.0, z_dir)))).normalized()
            # Project onto tangent plane of the cloud surface with slight outward lift (15-22°) for feathery silhouette
            tang_fwd = slope_tang - d_loc * slope_tang.dot(d_loc)
            if tang_fwd.length < 1e-4:
                tang_fwd = horiz.copy()
            tang_fwd.normalize()
            base_dir = (tang_fwd * 0.90 + d_loc * 0.28 + tang_side * rng.uniform(-0.28, 0.28)).normalized()

            # Rich painterly shading gradient (deep shadow core under canopy -> emerald mid -> moonlit cool silver-sage upper rim)
            elev = max(0.0, min(1.0, 0.46 + 0.54 * out_hint.z))
            local_h = max(0.0, min(1.0, 0.50 + 0.50 * d_loc.z))
            shade = max(0.0, min(1.0, elev * 0.68 + local_h * 0.32 + rng.uniform(-0.08, 0.08)))
            # Occasional subtle cool blue-spruce vs muted sage brushstroke accent
            use_accent = rng.random() < 0.26
            top_col = col_accent if use_accent else col_tip
            if shade < 0.45:
                c_b = lerp_vec(col_deep, col_core, shade / 0.45)
                c_t = lerp_vec(col_core, col_mid, shade / 0.45)
            else:
                k = (shade - 0.45) / 0.55
                c_b = lerp_vec(col_core, col_mid, k * 0.85)
                c_t = lerp_vec(col_mid, top_col, k)

            # 3-leaf fan rosette hugging the tangent plane (creates lush Monet brushstroke foliage texture!)
            scale_j = rng.uniform(0.82, 1.22)
            l_len = leaf_len * scale_j
            for f_ang, len_m, offset_m in ((-0.46, 0.86, -0.14), (0.0, 1.0, 0.0), (0.46, 0.86, 0.14)):
                ca, sa = cos(f_ang), sin(f_ang)
                f_dir = (base_dir * ca + tang_side * sa + d_loc * 0.10).normalized()
                f_org = origin + tang_side * (l_len * offset_m) - base_dir * (l_len * 0.22)
                fl = l_len * len_m
                self.add_leaf_blade(
                    origin=f_org,
                    direction=f_dir,
                    outward_hint=out_hint,
                    length=fl,
                    width=fl * leaf_w_ratio,
                    arch=fl * 0.14,
                    col_base=c_b,
                    col_tip=c_t,
                )

    def build_object(self, name: str, mat: bpy.types.Material) -> bpy.types.Object:
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.verts, [], self.faces)
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        mesh.materials.append(mat)

        color_attr = mesh.color_attributes.new(name="Woodland", type="BYTE_COLOR", domain="POINT")
        color_attr.data.foreach_set("color", [v for rgba in self.colors for v in rgba])

        for poly in mesh.polygons:
            poly.use_smooth = True
        mesh.normals_split_custom_set_from_vertices(self.normals)
        return obj


def build_weeping_garden(mat: bpy.types.Material) -> bpy.types.Object:
    """Monet Giverny weeping garden willow/tree with lush shingled foliage umbrella & airy cascading willow tendrils."""
    tb = TreeBuilder()
    bark_dark = srgb_to_linear("1e1c1a")
    bark_light = srgb_to_linear("3b342e")
    moss_col = srgb_to_linear("1c3027")

    # Rich nocturnal Monet forest palette (deep spruce shadows -> velvety sage -> moonlit silver-teal rim)
    col_deep = srgb_to_linear("0c1d1a")
    col_core = srgb_to_linear("15302a")
    col_mid = srgb_to_linear("244d44")
    col_tip = srgb_to_linear("45796f")
    col_accent = srgb_to_linear("3b6d74")

    # Root-grounded curving trunk (-1.15m -> 2.65m)
    trunk_pts, trunk_rad = [], []
    for k in range(14):
        u = k / 13.0
        z = -1.65 + u * 4.30
        flare = 1.0 + max(0.0, (0.35 - max(0.0, z)) / 0.35) * 0.36 if z < 0.35 else 1.0
        sx = 0.26 * sin(max(0.0, z) * 0.96)
        sy = 0.14 * sin(max(0.0, z) * 1.32 + 0.5)
        trunk_pts.append(Vector((sx, sy, z)))
        trunk_rad.append((0.23 * (1.0 - 0.56 * u)) * flare)
    tb.add_limb(trunk_pts, trunk_rad, bark_dark, bark_light, moss_col, sides=10)

    crown_center = Vector((0.08, 0.05, 3.22))
    top_trunk = trunk_pts[-1]

    boughs = [
        (0.18, 1.82, 1.02, 1.00),
        (1.42, 1.62, 1.20, 0.95),
        (2.66, 1.88, 0.92, 1.04),
        (3.92, 1.66, 1.14, 0.96),
        (5.16, 1.52, 1.24, 0.92),
    ]
    for idx, (ang, reach, rise, sl) in enumerate(boughs):
        d = Vector((cos(ang), sin(ang), 0.0))
        side = Vector((-sin(ang), cos(ang), 0.0))
        b_pts, b_rad = [], []
        for j in range(6):
            q = j / 5.0
            p = top_trunk + d * (reach * q * 0.75) + side * (0.14 * sin(q * pi)) + Vector((0.0, 0.0, rise * sin(q * pi * 0.65)))
            b_pts.append(p)
            b_rad.append(0.105 * (1.0 - 0.72 * q))
        tb.add_limb(b_pts, b_rad, bark_dark, bark_light, moss_col, sides=7)

        c_mid = top_trunk + d * (reach * 0.56) + Vector((0.0, 0.0, rise * 0.86 + 0.22))
        c_out = top_trunk + d * (reach * 1.02) + Vector((0.0, 0.0, rise * 0.62 + 0.06))
        tb.add_shingled_leaf_canopy(
            c_mid, 0.88 * sl, 0.84 * sl, 0.60 * sl, 28, crown_center,
            col_deep, col_core, col_mid, col_tip, col_accent, leaf_len=0.34, leaf_w_ratio=0.46, droop=0.22, seed_offset=idx * 2.3,
        )
        tb.add_shingled_leaf_canopy(
            c_out, 0.84 * sl, 0.80 * sl, 0.54 * sl, 30, crown_center,
            col_deep, col_core, col_mid, col_tip, col_accent, leaf_len=0.34, leaf_w_ratio=0.44, droop=0.38, seed_offset=idx * 3.9 + 1.1,
        )

        # Airy, natural cascading willow tendrils with varied lengths & soft organic breeze sway
        for g in range(5):
            ga = ang + (g - 2.0) * 0.24 + rng.uniform(-0.08, 0.08)
            gd = Vector((cos(ga), sin(ga), 0.0))
            g_side = Vector((-gd.y, gd.x, 0.0))
            anchor = top_trunk + gd * (reach * rng.uniform(0.86, 1.24)) + Vector((0.0, 0.0, rise * 0.58 + rng.uniform(-0.14, 0.14)))
            drop_len = rng.uniform(0.75, 1.52)
            sway_dir = rng.uniform(-0.12, 0.12)
            twig_pts = [
                anchor + gd * (0.20 * sin(u * pi * 0.65)) + g_side * (sway_dir * u * u) + Vector((0.0, 0.0, -u * drop_len))
                for u in (0.0, 0.25, 0.5, 0.75, 1.0)
            ]
            tb.add_limb(twig_pts, [0.011, 0.009, 0.007, 0.005, 0.003], col_deep, col_core, col_deep, sides=4)
            leaf_steps = rng.randint(5, 8)
            for lp in range(leaf_steps):
                u = (lp + 0.3) / leaf_steps
                pos = anchor + gd * (0.20 * sin(u * pi * 0.65)) + g_side * (sway_dir * u * u) + Vector((0.0, 0.0, -u * drop_len))
                for lr in (-1.0, 1.0):
                    fwd = (gd * 0.22 + g_side * (lr * 0.24) + Vector((0.0, 0.0, -0.95))).normalized()
                    out_h = (gd * 0.78 + g_side * (lr * 0.26) + Vector((0.0, 0.0, 0.25))).normalized()
                    l_len = (0.24 + 0.06 * sin(u * pi)) * (1.0 - 0.25 * u)
                    cb = lerp_vec(col_core, col_mid, 0.45 - 0.12 * u)
                    ct = lerp_vec(col_mid, col_tip, 0.62 - 0.18 * u)
                    tb.add_leaf_blade(pos, fwd, out_h, l_len, l_len * 0.17, 0.018, cb, ct)

    apex = top_trunk + Vector((0.05, -0.04, 1.48))
    tb.add_shingled_leaf_canopy(
        apex, 1.24, 1.14, 0.76, 46, crown_center,
        col_deep, col_core, col_mid, col_tip, col_accent, leaf_len=0.35, leaf_w_ratio=0.48, droop=0.14, seed_offset=9.7,
    )

    return tb.build_object("tree__weeping_garden", mat)


def build_slender_cypress(mat: bpy.types.Material) -> bpy.types.Object:
    """Poetic nocturnal Mediterranean columnar cypress with irregular layered pine tufts & rich twilight depth."""
    tb = TreeBuilder()
    bark_dark = srgb_to_linear("1e1b18")
    bark_light = srgb_to_linear("352f29")
    moss_col = srgb_to_linear("172922")

    col_deep = srgb_to_linear("0a1a16")
    col_core = srgb_to_linear("122a23")
    col_mid = srgb_to_linear("1e4339")
    col_tip = srgb_to_linear("3c6e62")
    col_accent = srgb_to_linear("325c61")

    def spine_xy(z: float) -> Vector:
        return Vector((0.09 * sin(max(0.0, z) * 0.58), 0.06 * cos(max(0.0, z) * 0.48), z))

    trunk_pts, trunk_rad = [], []
    for k in range(11):
        u = k / 10.0
        z = -1.65 + u * 7.35
        trunk_pts.append(spine_xy(z))
        trunk_rad.append(0.17 * (1.0 - 0.84 * u) + 0.025)
    tb.add_limb(trunk_pts, trunk_rad, bark_dark, bark_light, moss_col, sides=8)

    crown_center = Vector((0.0, 0.0, 3.6))

    # Recessed dark inner cypress column (prevents any see-through gaps!)
    for i in range(15):
        t = i / 14.0
        z = 0.85 + t * 5.45
        profile = sin((0.15 + 0.83 * t) * pi) ** 0.72 * (1.0 - 0.40 * t)
        rad = max(0.09, 0.44 * profile)
        ax = spine_xy(z)
        tb.add_shadow_core(ax, rad, rad, 0.44, crown_center, col_deep, col_core, 10, 5, i * 1.9, cylindrical_axis=ax)

    # Organic layered upward-tufted cypress boughs (dense continuous coverage from base to flame tip!)
    cluster_count = 225
    for i in range(cluster_count):
        t = (i + 0.5) / cluster_count
        z = 0.70 + t * 5.98
        # Subtle organic waist undulation along the flame silhouette
        swell = 1.0 + 0.09 * sin(t * pi * 5.0 + 0.8)
        profile = sin((0.14 + 0.84 * t) * pi) ** 0.70 * (1.0 - 0.36 * t) * swell
        rad = max(0.08, 0.62 * profile)
        ang = i * 2.39996 + rng.uniform(-0.18, 0.18)
        ax = spine_xy(z)
        out2d = Vector((cos(ang), sin(ang), 0.0))
        tang = Vector((-sin(ang), cos(ang), 0.0))
        origin = ax + out2d * (rad * rng.uniform(0.50, 0.88))

        out_hint = (out2d * 0.84 + Vector((0.0, 0.0, 0.38))).normalized()
        elev = max(0.0, min(1.0, 0.25 + 0.70 * t + rng.uniform(-0.10, 0.10)))
        top_c = col_accent if rng.random() < 0.28 else col_tip
        cb = lerp_vec(col_deep, col_core, elev * 0.9)
        ct = lerp_vec(col_mid, top_c, elev)

        # Each cluster is a 3-frond feathered cypress spray (so edges look soft & conifer-like, never uniform artichoke scales!)
        base_len = (0.28 + 0.22 * profile) * rng.uniform(0.78, 1.24)
        for fan_a, lm in ((-0.38, 0.82), (0.0, 1.0), (0.38, 0.84)):
            fwd = (
                out2d * (0.32 - 0.16 * t + rng.uniform(-0.08, 0.10))
                + tang * (fan_a * 0.52)
                + Vector((0.0, 0.0, 0.94))
            ).normalized()
            fl = base_len * lm
            tb.add_leaf_blade(
                origin + tang * (fan_a * 0.06),
                fwd,
                out_hint,
                fl,
                fl * 0.28,
                fl * 0.12,
                cb,
                ct,
            )

    return tb.build_object("tree__slender_cypress", mat)


def build_distant_canopy(mat: bpy.types.Material) -> bpy.types.Object:
    """Painterly Monet/Ghibli 3-tree woodland copse completely clad in lush shingled foliage + leafy woodland undergrowth."""
    tb = TreeBuilder()
    bark_dark = srgb_to_linear("181d1d")
    bark_light = srgb_to_linear("2d3534")
    moss_col = srgb_to_linear("172924")

    # Deep atmospheric nocturnal blue-spruce & teal woodland tones
    col_deep = srgb_to_linear("0b1b1c")
    col_core = srgb_to_linear("132d2d")
    col_mid = srgb_to_linear("204847")
    col_tip = srgb_to_linear("3c7271")
    col_accent = srgb_to_linear("356374")

    bush_deep = srgb_to_linear("0a1816")
    bush_core = srgb_to_linear("122924")
    bush_mid = srgb_to_linear("1c3f39")
    bush_tip = srgb_to_linear("326158")

    # Harmonious 3-tier asymmetric woodland cluster
    subtrees = [
        (0.00, 0.15, 0.22, -0.10, 3.30, 4.42, 2.02, 1.82, 1.48),
        (-1.68, -0.22, -0.44, 0.14, 2.52, 3.50, 1.60, 1.48, 1.22),
        (1.58, -0.14, 0.38, 0.16, 2.20, 3.06, 1.50, 1.42, 1.12),
    ]

    for s_idx, (bx, by, lx, ly, tz, cz, crx, cry, crz) in enumerate(subtrees):
        # Deeply ground-rooted trunk (-1.25m below ground so ZERO trunks float on valley slopes!)
        t_pts, t_rad = [], []
        for k in range(10):
            u = k / 9.0
            z = -1.65 + u * (tz + 1.65)
            h_above = max(0.0, z) / max(0.5, tz)
            x = bx + lx * (h_above ** 1.22) + 0.09 * sin(u * pi * 1.4 + s_idx)
            y = by + ly * (h_above ** 1.22) + 0.07 * cos(u * pi * 1.1 + s_idx)
            flare = 1.32 if z < 0.20 else 1.0
            t_pts.append(Vector((x, y, z)))
            t_rad.append((0.23 - 0.028 * s_idx) * (1.0 - 0.52 * u) * flare)
        tb.add_limb(t_pts, t_rad, bark_dark, bark_light, moss_col, sides=8)

        crown_c = Vector((bx + lx * 0.92, by + ly * 0.92, cz))

        for f_i in range(3):
            fa = f_i * (TAU / 3.0) + s_idx * 1.1 + 0.35
            fd = Vector((cos(fa), sin(fa), 0.0))
            f_pts = [
                t_pts[-2],
                t_pts[-1] + fd * (crx * 0.26) + Vector((0.0, 0.0, 0.30)),
                t_pts[-1] + fd * (crx * 0.44) + Vector((0.0, 0.0, 0.52)),
            ]
            tb.add_limb(f_pts, [0.10, 0.07, 0.04], bark_dark, bark_light, moss_col, sides=6)

        lobes = [
            (0.00, 0.00, 0.38, 0.72, 0.68, 0.58),
            (0.54, 0.22, -0.02, 0.58, 0.56, 0.48),
            (-0.54, 0.24, 0.06, 0.60, 0.54, 0.50),
            (0.18, -0.54, -0.06, 0.56, 0.54, 0.48),
            (-0.34, -0.44, -0.14, 0.54, 0.52, 0.46),
            (0.44, -0.22, 0.22, 0.50, 0.48, 0.44),
            (-0.40, 0.04, 0.26, 0.52, 0.50, 0.46),
            (0.04, 0.46, 0.14, 0.54, 0.52, 0.46),
        ]
        for l_i, (ox, oy, oz, srx, sry, srz) in enumerate(lobes):
            lc = crown_c + Vector((ox * crx, oy * cry, oz * crz))
            tb.add_shingled_leaf_canopy(
                center=lc,
                rx=crx * srx,
                ry=cry * sry,
                rz=crz * srz,
                spray_count=34 if s_idx == 0 else 28,
                crown_center=crown_c,
                col_deep=col_deep,
                col_core=col_core,
                col_mid=col_mid,
                col_tip=col_tip,
                col_accent=col_accent,
                leaf_len=0.48 if s_idx == 0 else 0.42,
                leaf_w_ratio=0.54,
                droop=0.22,
                seed_offset=s_idx * 7.1 + l_i * 2.5,
            )

    # Lush leafy woodland understory shrubs grounding the copse smoothly into rolling hills & mist (ZERO bare clay blobs!)
    understory = [
        (-1.30, -0.52, -0.16, 1.02, 0.90, 0.66),
        (0.12, -0.64, -0.05, 1.18, 0.98, 0.74),
        (1.36, -0.38, -0.18, 0.96, 0.88, 0.64),
        (-0.55, 0.58, -0.08, 1.08, 0.94, 0.70),
        (0.90, 0.52, -0.12, 0.98, 0.90, 0.64),
    ]
    for u_i, (ux, uy, uz, urx, ury, urz) in enumerate(understory):
        rings = []
        for height, width in [(-.85, 1.03), (uz, .91), (uz + urz*.63, .55), (uz + urz*.78, .04)]:
            ring = []
            for j in range(20):
                angle = TAU*j/20
                radius = width*(1+.065*sin(3*angle+u_i))
                pos = Vector((ux+urx*radius*cos(angle), uy+ury*radius*sin(angle), height))
                ring.append(tb.add_vert(pos, Vector((cos(angle),sin(angle),.4)), lerp_vec(bush_deep,bush_core,.36+.2*cos(angle))))
            if rings:
                last = rings[-1]
                for j in range(20):
                    k = (j+1)%20
                    tb.faces.append((last[j],last[k],ring[k],ring[j]))
            rings.append(ring)
        uc = Vector((ux, uy, uz))
        tb.add_shingled_leaf_canopy(
            center=uc,
            rx=urx,
            ry=ury,
            rz=urz,
            spray_count=32,
            crown_center=Vector((ux, uy, -0.45)),
            col_deep=bush_deep,
            col_core=bush_core,
            col_mid=bush_mid,
            col_tip=bush_tip,
            col_accent=col_mid,
            leaf_len=0.38,
            leaf_w_ratio=0.54,
            droop=0.26,
            seed_offset=20.0 + u_i * 3.1,
        )

    return tb.build_object("tree__distant_canopy", mat)


def aim_at(obj: bpy.types.Object, target: tuple[float, float, float]) -> None:
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()


def main() -> None:
    mat = create_material()
    trees = [
        build_weeping_garden(mat),
        build_slender_cypress(mat),
        build_distant_canopy(mat),
    ]

    # Export clean GLB at world origin (all 3 meshes centered at (0,0,0) for Three.js InstancedMesh)
    out_glb = ROOT / "public/models/night_trees.glb"
    bpy.ops.export_scene.gltf(
        filepath=str(out_glb),
        export_yup=True,
        export_normals=True,
        export_attributes=True,
    )

    # Arrange side-by-side for QA render sheet
    for obj, x in zip(trees, (-5.5, -0.35, 5.25)):
        obj.location.x = x

    bpy.ops.mesh.primitive_plane_add(size=44, location=(0, 0, 0))
    ground = bpy.context.object
    gmat = bpy.data.materials.new("QAGround")
    gmat.use_nodes = True
    gmat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.04, 0.075, 0.065, 1.0)
    gmat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.95
    ground.data.materials.append(gmat)

    scene = bpy.context.scene
    scene.world = bpy.data.worlds.new("BlueHourStudio")
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.05, 0.095, 0.165, 1.0)
    bg.inputs["Strength"].default_value = 1.05

    lights = [
        ((-7.0, -11.0, 9.5), (0.68, 0.86, 1.0), 5400, 9.5),
        ((8.5, -7.5, 5.8), (1.0, 0.78, 0.52), 2800, 8.5),
        ((0.0, 9.0, 8.8), (0.60, 0.85, 1.0), 3600, 10.0),
    ]
    for loc, color, energy, size in lights:
        bpy.ops.object.light_add(type="AREA", location=loc)
        lamp = bpy.context.object
        lamp.data.energy = energy
        lamp.data.color = color
        lamp.data.shape = "DISK"
        lamp.data.size = size
        aim_at(lamp, (0.0, 0.0, 3.0))

    bpy.ops.object.camera_add(location=(0.0, -24.0, 4.6))
    scene.camera = bpy.context.object
    aim_at(scene.camera, (0.0, 0.0, 3.1))
    scene.camera.data.type = "ORTHO"
    scene.camera.data.ortho_scale = 18.8

    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 32
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 540
    scene.render.resolution_percentage = 100
    scene.render.filepath = str(ROOT / "scripts/night_trees_qa.png")
    bpy.ops.render.render(write_still=True)

    for obj in trees:
        print(f"{obj.name}: verts={len(obj.data.vertices)}, polys={len(obj.data.polygons)}")


if __name__ == "__main__":
    main()
