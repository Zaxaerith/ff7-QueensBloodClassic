"""Production token adapters and PS1 procedural crystal builders (pure Python + Pillow).

Handles the 21 derived token cards for qb-assets:
- Bounded LGP conflict-folder lookup for static magic.lgp effects (e.g. Shiva ICE_1)
- Non-destructive Battle mesh filtering (Fat Mog mount isolation, weapon prop isolation)
- Procedural 1997 PS1 low-polygon crystal polyhedra for 2051/2052/2053 Elementals
  (explicitly labeled ps1-original-fan-effect; no Blender)
- Token backdrop compositors (1057 dark-violet/spectral-cyan resurrection backlight,
  2051-2053 tier-scaled crystal bloom)

Reads only caller-provided FF7 archives; never reads local research caches or user config.
SPDX-License-Identifier: GPL-3.0-only
"""
import hashlib
import json
import math
import struct
from PIL import Image, ImageDraw, ImageFilter
from ff7_assets.formats import parse_p, parse_rsd
from ff7_assets.lgp import read_entry
from ff7_assets.magic_model import decode_magic_tex
from ff7_assets.render import identity, multiply, rotation

TOKEN_IDS = (
    1010, 1040, 1056, 1057, 1092, 1093, 1094,
    1110, 1125, 1134,
    1961, 1962, 1963,
    2051, 2052, 2053, 2056,
    2110, 2125, 2134, 3134,
)

TOKEN_NAMES = {
    1010: 'Mandragora Minion',
    1040: 'Heatseeker Minion',
    1056: 'Grangalan Junior',
    1057: 'Resurrected Amalgam',
    1092: 'Moogle',
    1093: 'The Tiny Bronco',
    1094: 'Galian Beast',
    1110: 'Moogle Mage',
    1125: 'Cacneo',
    1134: 'Hype Johnnys I',
    1961: 'Diamond Dust 2',
    1962: 'Diamond Dust 4',
    1963: 'Diamond Dust 6',
    2051: 'Elemental (rank 1)',
    2052: 'Elemental (rank 2)',
    2053: 'Elemental (rank 3)',
    2056: 'Baby Grangalan',
    2110: 'Moogle Bard',
    2125: 'Donberry',
    2134: 'Hype Johnnys II',
    3134: 'Hype Johnnys III',
}


def lgp_conflict_folders(archive):
    """Parse read-only LGP conflict table mapping toc_index -> lowercase folder path."""
    cached = getattr(archive, '_conflict_folders', None)
    if cached is not None:
        return cached
    count = archive.inventory['entry_count']
    lookup_end = 16 + count * 27 + 900 * 4
    folder_map = {}
    with archive.path.open('rb') as stream:
        stream.seek(lookup_end)
        raw_conflicts = stream.read(2)
        if len(raw_conflicts) < 2:
            raise ValueError(f'{archive.path.name}: truncated conflict table')
        conflicts = struct.unpack('<H', raw_conflicts)[0]
        for _ in range(conflicts):
            raw_count = stream.read(2)
            if len(raw_count) < 2:
                raise ValueError(f'{archive.path.name}: truncated conflict folder header')
            folders = struct.unpack('<H', raw_count)[0]
            block = stream.read(folders * 130)
            if len(block) != folders * 130:
                raise ValueError(f'{archive.path.name}: truncated conflict folder records')
            for i in range(folders):
                off = i * 130
                folder = block[off:off + 128].split(b'\0', 1)[0].decode('ascii', errors='replace').strip('/').lower()
                toc_index = struct.unpack_from('<H', block, off + 128)[0]
                folder_map[toc_index] = folder
    archive._conflict_folders = folder_map
    return folder_map


def resolve_lgp_entry(archive, spec_name):
    """Resolve either a plain unique filename or a folder/filename conflict entry."""
    if '/' not in spec_name:
        matches = archive.entries.get(spec_name.lower(), [])
        return matches[0] if len(matches) == 1 else None
    folder, filename = spec_name.rsplit('/', 1)
    folder = folder.strip('/').lower()
    matches = archive.entries.get(filename.lower(), [])
    if not matches:
        return None
    folder_map = lgp_conflict_folders(archive)
    found = [e for e in matches if folder_map.get(e['toc_index']) == folder]
    return found[0] if len(found) == 1 else None


def read_lgp_entry(archive, spec_name):
    """Read a plain or folder-qualified LGP entry and record its audit hash."""
    if '/' not in spec_name:
        return archive.read(spec_name)
    archive.last_resource = spec_name
    entry = resolve_lgp_entry(archive, spec_name)
    if entry is None:
        raise ValueError(f'{archive.path.name}:{spec_name}: expected one folder-qualified resource')
    data = read_entry(archive.path, entry)
    archive.used[spec_name] = dict(size=len(data), sha256=hashlib.sha256(data).hexdigest())
    return data


def load_magic_effect(archive, source):
    """Read-only static Magic RSD -> P -> TEX loader (e.g. Shiva ICE_1)."""
    resource = source['resource']
    folder = resource.rsplit('/', 1)[0] if '/' in resource else None
    rsd = parse_rsd(read_lgp_entry(archive, resource))
    mesh_name = rsd['mesh']
    if folder and resolve_lgp_entry(archive, f'{folder}/{mesh_name}') is not None:
        mesh_spec = f'{folder}/{mesh_name}'
    else:
        mesh_spec = mesh_name
    mesh = parse_p(read_lgp_entry(archive, mesh_spec))
    textures = {}
    for idx, tex_name in enumerate(rsd['textures']):
        if folder and resolve_lgp_entry(archive, f'{folder}/{tex_name}') is not None:
            tex_spec = f'{folder}/{tex_name}'
        else:
            tex_spec = tex_name
        textures[idx] = decode_magic_tex(read_lgp_entry(archive, tex_spec))
    axis = source.get('axisRotation')
    mat = rotation(axis, [0, 1, 2]) if axis else identity()
    scene = [dict(resourceId=mesh_spec, bone=0, matrix=mat, geometry=group) for group in mesh['groups']]
    evidence = dict(
        source=source,
        mesh=mesh_spec,
        textures=rsd['textures'],
        parts=len(scene),
        textureCount=len(textures),
        axisRotation=axis,
        archiveSha256=archive.sha256,
        geometrySha256=hashlib.sha256(
            json.dumps([dict(resourceId=p['resourceId'], geometry=p['geometry']) for p in scene], sort_keys=True).encode()
        ).hexdigest(),
    )
    return scene, textures, evidence


def filter_battle_scene(scene, exclude_bones=None, only_weapon=False):
    """Non-destructive mesh filtering for mount isolation (1092) or weapon props (1110/2110)."""
    if only_weapon:
        filtered = [p for p in scene if p.get('bone') == 'weapon']
        if not filtered:
            raise ValueError('Requested weapon-only filter produced no weapon meshes')
        return filtered
    if exclude_bones:
        excluded = set(exclude_bones)
        filtered = [p for p in scene if p.get('bone') not in excluded]
        if not filtered:
            raise ValueError('Requested bone exclusion removed all meshes')
        return filtered
    return scene


# ---------------------------------------------------------------------------
# Procedural 1997 PS1 Low-Poly Crystal Builders (2051 / 2052 / 2053 Elementals)
# Explicitly labeled ps1-original-fan-effect; pure Python software rasterization.
# ---------------------------------------------------------------------------

def _make_transform(tx=0.0, ty=0.0, tz=0.0, rx=0.0, ry=0.0, rz=0.0, sx=1.0, sy=1.0, sz=1.0):
    rot = rotation([rx, ry, rz], [0, 1, 2])
    scale = [
        [sx, 0.0, 0.0, 0.0],
        [0.0, sy, 0.0, 0.0],
        [0.0, 0.0, sz, 0.0],
        [0.0, 0.0, 0.0, 1.0],
    ]
    mat = multiply(rot, scale)
    mat[0][3] = tx
    mat[1][3] = ty
    mat[2][3] = tz
    return mat


def _lerp_rgb(c0, c1, t):
    return [c0[i] * (1.0 - t) + c1[i] * t for i in range(3)]


def _make_bipyramid_crystal(radius=1.0, top_h=2.0, bot_h=1.35, sides=6,
                            waist_offset=0.15, twist_deg=0.0,
                            color_top=(0.95, 1.0, 1.0),
                            color_mid=(0.24, 0.85, 0.98),
                            color_bot=(0.08, 0.34, 0.72),
                            alpha=0.92,
                            facet_variation=0.14):
    positions, colors, uv = [], [], []
    top_v = [0.0, top_h, 0.0]
    bot_v = [0.0, -bot_h, 0.0]
    ring = []
    twist = math.radians(twist_deg)
    for i in range(sides):
        ang = 2.0 * math.pi * i / sides + twist
        r_mod = radius * (1.0 + 0.09 * math.sin(i * 2.1 + 0.5))
        y_mod = waist_offset * math.cos(i * 1.7)
        ring.append([r_mod * math.cos(ang), y_mod, r_mod * math.sin(ang)])

    def push_tri(v0, c0, v1, c1, v2, c2):
        for v, c in ((v0, c0), (v1, c1), (v2, c2)):
            positions.extend(v)
            colors.extend([
                max(0.0, min(1.0, c[0])),
                max(0.0, min(1.0, c[1])),
                max(0.0, min(1.0, c[2])),
                alpha,
            ])
            uv.extend([0.0, 0.0])

    for i in range(sides):
        p0 = ring[i]
        p1 = ring[(i + 1) % sides]
        f_shade = 1.0 + facet_variation * math.cos(2.0 * math.pi * i / sides - 0.7)
        c_mid_a = [min(1.0, c * f_shade) for c in color_mid]
        c_mid_b = [min(1.0, c * (0.94 + 0.12 * math.sin(i * 1.3))) for c in color_mid]
        c_top_f = [min(1.0, c * (0.95 + 0.08 * f_shade)) for c in color_top]
        c_bot_f = [min(1.0, c * (0.85 + 0.18 * f_shade)) for c in color_bot]
        push_tri(top_v, c_top_f, p0, c_mid_a, p1, c_mid_b)
        push_tri(bot_v, c_bot_f, p1, c_mid_b, p0, c_mid_a)

    return {'positions': positions, 'colors': colors, 'uv': uv, 'texture': None}


def _make_faceted_ring(inner_r=2.0, outer_r=2.35, thickness=0.14, segments=14,
                       color_inner=(0.88, 0.98, 1.0),
                       color_outer=(0.25, 0.78, 0.95),
                       alpha=0.72):
    positions, colors, uv = [], [], []
    mid_r = 0.5 * (inner_r + outer_r)

    def ring_pts(ang):
        ca, sa = math.cos(ang), math.sin(ang)
        return (
            [inner_r * ca, 0.0, inner_r * sa],
            [mid_r * ca, thickness, mid_r * sa],
            [outer_r * ca, 0.0, outer_r * sa],
            [mid_r * ca, -thickness, mid_r * sa],
        )

    def push_tri(v0, c0, v1, c1, v2, c2):
        for v, c in ((v0, c0), (v1, c1), (v2, c2)):
            positions.extend(v)
            colors.extend([c[0], c[1], c[2], alpha])
            uv.extend([0.0, 0.0])

    c_ridge = _lerp_rgb(color_inner, color_outer, 0.35)
    for i in range(segments):
        a0 = 2.0 * math.pi * i / segments
        a1 = 2.0 * math.pi * (i + 1) / segments
        p0 = ring_pts(a0)
        p1 = ring_pts(a1)
        pulse = 0.86 + 0.14 * math.cos(a0 * 3.0)
        ci = [min(1.0, x * pulse) for x in color_inner]
        co = [min(1.0, x * pulse) for x in color_outer]
        cr = [min(1.0, x * pulse) for x in c_ridge]
        cols = (ci, cr, co, cr)
        for k in range(4):
            kn = (k + 1) % 4
            push_tri(p0[k], cols[k], p1[k], cols[k], p1[kn], cols[kn])
            push_tri(p0[k], cols[k], p1[kn], cols[kn], p0[kn], cols[kn])

    return {'positions': positions, 'colors': colors, 'uv': uv, 'texture': None}


def build_elemental_scene(tier):
    """Construct pure-Python low-poly PS1 crystal polyhedra for Elemental rank 1/2/3."""
    if tier not in (1, 2, 3):
        raise ValueError(f'Unsupported Elemental tier: {tier}')
    parts = []
    if tier == 1:
        parts.append({
            'resourceId': 'fan-ps1-core-r1',
            'matrix': _make_transform(0.0, 0.08, 0.0, rx=10, ry=18, rz=-8),
            'geometry': _make_bipyramid_crystal(
                radius=0.82, top_h=1.72, bot_h=1.32, sides=6,
                color_top=(0.94, 1.0, 1.0),
                color_mid=(0.24, 0.84, 0.98),
                color_bot=(0.07, 0.32, 0.72),
                alpha=0.94,
            ),
        })
        parts.append({
            'resourceId': 'fan-ps1-shell-r1',
            'matrix': _make_transform(0.0, 0.08, 0.0, rx=10, ry=48, rz=-8),
            'geometry': _make_bipyramid_crystal(
                radius=1.18, top_h=2.12, bot_h=1.64, sides=5,
                color_top=(0.75, 0.98, 1.0),
                color_mid=(0.18, 0.78, 0.98),
                color_bot=(0.10, 0.38, 0.80),
                alpha=0.34,
            ),
        })
        shard_specs = [
            (-1.55, 0.75, 0.45, 24, 30, 32, 0.24, 0.56),
            (1.60, -0.35, -0.30, -18, 15, -38, 0.22, 0.50),
            (0.25, -1.65, 0.55, 16, -22, 14, 0.20, 0.44),
        ]
        for idx, (tx, ty, tz, rx, ry, rz, rad, h) in enumerate(shard_specs):
            parts.append({
                'resourceId': f'fan-ps1-shard-r1-{idx}',
                'matrix': _make_transform(tx, ty, tz, rx=rx, ry=ry, rz=rz),
                'geometry': _make_bipyramid_crystal(
                    radius=rad, top_h=h, bot_h=h * 0.75, sides=4,
                    color_top=(0.95, 1.0, 1.0),
                    color_mid=(0.40, 0.90, 1.0),
                    color_bot=(0.12, 0.46, 0.85),
                    alpha=0.88,
                ),
            })
    elif tier == 2:
        parts.append({
            'resourceId': 'fan-ps1-core-r2-a',
            'matrix': _make_transform(-0.34, 0.22, 0.15, rx=8, ry=14, rz=14),
            'geometry': _make_bipyramid_crystal(
                radius=0.96, top_h=2.35, bot_h=1.78, sides=6,
                color_top=(1.0, 0.99, 0.86),
                color_mid=(0.28, 0.92, 0.88),
                color_bot=(0.10, 0.44, 0.70),
                alpha=0.95,
            ),
        })
        parts.append({
            'resourceId': 'fan-ps1-core-r2-b',
            'matrix': _make_transform(0.56, -0.05, -0.18, rx=-12, ry=-26, rz=-22),
            'geometry': _make_bipyramid_crystal(
                radius=0.78, top_h=1.95, bot_h=1.45, sides=6,
                color_top=(1.0, 0.98, 0.78),
                color_mid=(0.96, 0.78, 0.26),
                color_bot=(0.30, 0.62, 0.68),
                alpha=0.93,
            ),
        })
        parts.append({
            'resourceId': 'fan-ps1-shell-r2',
            'matrix': _make_transform(0.05, 0.10, 0.0, rx=6, ry=32, rz=-4),
            'geometry': _make_bipyramid_crystal(
                radius=1.55, top_h=2.68, bot_h=2.05, sides=6,
                color_top=(1.0, 0.97, 0.76),
                color_mid=(0.36, 0.92, 0.86),
                color_bot=(0.16, 0.48, 0.76),
                alpha=0.28,
            ),
        })
        parts.append({
            'resourceId': 'fan-ps1-ring-r2-a',
            'matrix': _make_transform(0.0, 0.06, 0.0, rx=68, ry=18, rz=24),
            'geometry': _make_faceted_ring(
                inner_r=1.88, outer_r=2.24, thickness=0.14, segments=14,
                color_inner=(1.0, 0.97, 0.76),
                color_outer=(0.95, 0.74, 0.22),
                alpha=0.78,
            ),
        })
        parts.append({
            'resourceId': 'fan-ps1-ring-r2-b',
            'matrix': _make_transform(0.0, 0.06, 0.0, rx=66, ry=-22, rz=-34),
            'geometry': _make_faceted_ring(
                inner_r=2.08, outer_r=2.40, thickness=0.12, segments=14,
                color_inner=(0.92, 1.0, 1.0),
                color_outer=(0.24, 0.88, 0.96),
                alpha=0.72,
            ),
        })
        for i in range(6):
            ang = math.radians(i * 60 + 22)
            rad_orb = 2.62 if i % 2 == 0 else 2.28
            tx = rad_orb * math.cos(ang)
            ty = rad_orb * math.sin(ang) * 0.82
            tz = 0.55 * math.sin(ang * 2.0)
            is_gold = (i % 2 == 1)
            parts.append({
                'resourceId': f'fan-ps1-shard-r2-{i}',
                'matrix': _make_transform(tx, ty, tz, rx=20 * math.cos(ang), ry=30, rz=math.degrees(ang) - 90),
                'geometry': _make_bipyramid_crystal(
                    radius=0.28, top_h=0.68, bot_h=0.48, sides=4,
                    color_top=(1.0, 1.0, 0.90),
                    color_mid=(0.98, 0.80, 0.28) if is_gold else (0.32, 0.92, 0.98),
                    color_bot=(0.45, 0.42, 0.24) if is_gold else (0.10, 0.44, 0.78),
                    alpha=0.90,
                ),
            })
    else:
        parts.append({
            'resourceId': 'fan-ps1-core-r3-center',
            'matrix': _make_transform(0.0, 0.24, 0.28, rx=6, ry=15, rz=0),
            'geometry': _make_bipyramid_crystal(
                radius=1.18, top_h=3.65, bot_h=2.55, sides=6,
                color_top=(1.0, 1.0, 0.97),
                color_mid=(1.0, 0.84, 0.34),
                color_bot=(0.18, 0.78, 0.96),
                alpha=0.96,
            ),
        })
        for side_idx, (sx, sy, sz, rz_deg) in enumerate([
            (-1.38, 0.46, -0.05, 24),
            (1.38, 0.46, -0.05, -24),
        ]):
            parts.append({
                'resourceId': f'fan-ps1-crown-r3-{side_idx}',
                'matrix': _make_transform(sx, sy, sz, rx=10, ry=18 * (1 if side_idx else -1), rz=rz_deg),
                'geometry': _make_bipyramid_crystal(
                    radius=0.80, top_h=2.92, bot_h=1.75, sides=6,
                    color_top=(1.0, 1.0, 0.94),
                    color_mid=(0.30, 0.94, 1.0),
                    color_bot=(0.90, 0.60, 0.14),
                    alpha=0.95,
                ),
            })
        parts.append({
            'resourceId': 'fan-ps1-shell-r3',
            'matrix': _make_transform(0.0, 0.14, 0.0, rx=4, ry=45, rz=0),
            'geometry': _make_bipyramid_crystal(
                radius=2.05, top_h=3.75, bot_h=2.75, sides=6,
                color_top=(1.0, 1.0, 0.94),
                color_mid=(1.0, 0.84, 0.32),
                color_bot=(0.24, 0.84, 1.0),
                alpha=0.22,
            ),
        })
        ring_specs = [
            (2.28, 2.72, 0.17, 72, 10, 0, (1.0, 0.99, 0.88), (0.98, 0.74, 0.18), 0.84),
            (2.55, 2.95, 0.15, 68, 22, 36, (0.92, 1.0, 1.0), (0.24, 0.90, 1.0), 0.76),
            (2.55, 2.95, 0.15, 68, -22, -36, (1.0, 0.96, 0.82), (0.98, 0.68, 0.18), 0.76),
        ]
        for idx, (ir, orad, th, rx, ry, rz, ci, co, al) in enumerate(ring_specs):
            parts.append({
                'resourceId': f'fan-ps1-ring-r3-{idx}',
                'matrix': _make_transform(0.0, 0.08, 0.0, rx=rx, ry=ry, rz=rz),
                'geometry': _make_faceted_ring(
                    inner_r=ir, outer_r=orad, thickness=th, segments=16,
                    color_inner=ci, color_outer=co, alpha=al,
                ),
            })
        for i in range(10):
            ang = math.radians(i * 36 + 12)
            rad_orb = 3.55 if i % 2 == 0 else 3.10
            tx = rad_orb * math.cos(ang)
            ty = rad_orb * math.sin(ang) * 0.92 + 0.08
            tz = 0.65 * math.cos(ang * 2.0)
            is_gold = (i % 2 == 0)
            parts.append({
                'resourceId': f'fan-ps1-shard-r3-{i}',
                'matrix': _make_transform(tx, ty, tz, rx=18 * math.sin(ang), ry=22, rz=math.degrees(ang) - 90),
                'geometry': _make_bipyramid_crystal(
                    radius=0.30 if is_gold else 0.25,
                    top_h=0.86 if is_gold else 0.68,
                    bot_h=0.52,
                    sides=4,
                    color_top=(1.0, 1.0, 0.96),
                    color_mid=(1.0, 0.84, 0.30) if is_gold else (0.42, 0.96, 1.0),
                    color_bot=(0.82, 0.48, 0.12) if is_gold else (0.14, 0.56, 0.92),
                    alpha=0.92,
                ),
            })
    record = dict(
        sourceKind='ps1-original-fan-effect',
        tier=tier,
        ogMeshImports=0,
        ogTextureImports=0,
        parts=len(parts),
        geometrySha256=hashlib.sha256(
            json.dumps([dict(resourceId=p['resourceId'], geometry=p['geometry']) for p in parts], sort_keys=True).encode()
        ).hexdigest(),
    )
    return parts, {}, record


# ---------------------------------------------------------------------------
# Token-Specific Authored Backdrop & Rim-Glow Layer Compositors
# ---------------------------------------------------------------------------

def _build_resurrected_bg(size):
    im = Image.new('RGBA', (size, size))
    pix = im.load()
    cx, cy = 0.50, 0.44
    denom = max(1, size - 1)
    for y in range(size):
        ny = y / denom
        br = 22 * (1.0 - ny) + 8 * ny
        bg = 12 * (1.0 - ny) + 11 * ny
        bb = 42 * (1.0 - ny) + 24 * ny
        for x in range(size):
            nx = x / denom
            dx = (nx - cx) / 0.46
            dy = (ny - cy) / 0.44
            d2 = dx * dx + dy * dy
            cyan_core = math.exp(-d2 * 2.4)
            violet_halo = math.exp(-d2 * 0.85) * (1.0 - 0.35 * cyan_core)
            wisp = (
                0.5 + 0.5 * math.sin((nx - 0.5) * 19.0 + math.sin(ny * 7.0) * 1.1)
            ) ** 2.6 * math.exp(-((nx - 0.5) / 0.42) ** 2) * (0.25 + 0.75 * ny)
            vx = (nx - 0.5) * 1.55
            vy = (ny - 0.5) * 1.55
            vig = max(0.38, 1.0 - 0.42 * (vx * vx + vy * vy))
            r = (br + violet_halo * 66.0 + cyan_core * 26.0 + wisp * 24.0) * vig
            g = (bg + violet_halo * 22.0 + cyan_core * 145.0 + wisp * 52.0) * vig
            b = (bb + violet_halo * 116.0 + cyan_core * 165.0 + wisp * 78.0) * vig
            pix[x, y] = (
                max(0, min(255, round(r))),
                max(0, min(255, round(g))),
                max(0, min(255, round(b))),
                255,
            )
    return im


def _build_elemental_bg(size, tier):
    im = Image.new('RGBA', (size, size))
    pix = im.load()
    if tier == 1:
        top, bot = (10, 18, 36), (5, 9, 22)
        inner_col, outer_col = (52, 228, 255), (24, 96, 178)
        inner_rad, outer_rad, inner_amp, outer_amp = 0.24, 0.44, 0.72, 0.45
        ray_amp, ray_count = 0.14, 4
    elif tier == 2:
        top, bot = (10, 18, 36), (5, 9, 20)
        inner_col, outer_col = (110, 238, 224), (218, 166, 52)
        inner_rad, outer_rad, inner_amp, outer_amp = 0.30, 0.48, 0.78, 0.46
        ray_amp, ray_count = 0.22, 6
    else:
        top, bot = (14, 15, 34), (7, 8, 20)
        inner_col, outer_col, cyan_col = (255, 244, 196), (242, 174, 48), (64, 226, 255)
        inner_rad, outer_rad, inner_amp, outer_amp = 0.36, 0.56, 0.88, 0.58
        ray_amp, ray_count = 0.34, 8

    cx, cy = 0.5, 0.48
    denom = max(1, size - 1)
    for y in range(size):
        ny = y / denom
        for x in range(size):
            nx = x / denom
            dx, dy = nx - cx, ny - cy
            r_dist = math.sqrt(dx * dx + dy * dy)
            ang = math.atan2(dy, dx)
            g_in = math.exp(-(r_dist / inner_rad) ** 2) * inner_amp
            g_out = math.exp(-(r_dist / outer_rad) ** 2) * outer_amp
            ray_wave = (0.5 + 0.5 * math.cos(ang * ray_count + 0.35)) ** 4.0
            rays = ray_wave * math.exp(-(r_dist / (outer_rad * 1.15)) ** 1.7) * ray_amp
            br = top[0] * (1 - ny) + bot[0] * ny
            bg = top[1] * (1 - ny) + bot[1] * ny
            bb = top[2] * (1 - ny) + bot[2] * ny
            rr = br + g_in * inner_col[0] + g_out * outer_col[0] + rays * inner_col[0]
            gg = bg + g_in * inner_col[1] + g_out * outer_col[1] + rays * inner_col[1]
            bb2 = bb + g_in * inner_col[2] + g_out * outer_col[2] + rays * inner_col[2]
            if tier == 3:
                c_band = math.exp(-((r_dist - 0.30) / 0.16) ** 2) * 0.48
                rr += c_band * cyan_col[0]
                gg += c_band * cyan_col[1]
                bb2 += c_band * cyan_col[2]
            vig = max(0.45, 1.0 - 0.42 * (dx * dx + dy * dy) * 2.2)
            pix[x, y] = (
                max(0, min(255, round(rr * vig))),
                max(0, min(255, round(gg * vig))),
                max(0, min(255, round(bb2 * vig))),
                255,
            )
    return im


def render_token_layers(spec, folder, size):
    """Composite authored token backgrounds/effects without modifying subject pixels."""
    kind = spec['layers'].get('kind')
    subject = Image.open(folder / 'subject.png').convert('RGBA')
    scale = size / 384.0

    if kind == 'resurrected-backlight':
        bg = _build_resurrected_bg(size)
        alpha = subject.getchannel('A')
        outer_mask = alpha.filter(ImageFilter.GaussianBlur(radius=18 * scale))
        inner_mask = alpha.filter(ImageFilter.GaussianBlur(radius=6 * scale))
        effects = Image.new('RGBA', (size, size), (0, 0, 0, 0))
        outer_glow = Image.new('RGBA', (size, size), (138, 66, 224, 0))
        outer_glow.putalpha(outer_mask.point(lambda a: round(a * 115 / 255)))
        inner_glow = Image.new('RGBA', (size, size), (72, 232, 240, 0))
        inner_glow.putalpha(inner_mask.point(lambda a: round(a * 145 / 255)))
        effects.alpha_composite(outer_glow)
        effects.alpha_composite(inner_glow)
        bg.save(folder / 'background.png')
        effects.save(folder / 'effects.png')
        illustration = Image.alpha_composite(Image.alpha_composite(bg, effects), subject)
        illustration.save(folder / 'illustration.png')
        return True

    if kind == 'elemental-crystal':
        tier = spec['layers']['tier']
        bg = _build_elemental_bg(size, tier)
        alpha = subject.getchannel('A')
        if tier == 1:
            glow_col, blur_r, strength = (72, 232, 255), 10 * scale, 115
            arm, core_r, col = round(26 * scale), round(7 * scale), (215, 252, 255)
        elif tier == 2:
            glow_col, blur_r, strength = (196, 236, 168), 14 * scale, 145
            arm, core_r, col = round(44 * scale), round(10 * scale), (255, 250, 218)
        else:
            glow_col, blur_r, strength = (255, 224, 128), 18 * scale, 178
            arm, core_r, col = round(70 * scale), round(14 * scale), (255, 254, 236)

        glow_mask = alpha.filter(ImageFilter.GaussianBlur(radius=blur_r))
        effects = Image.new('RGBA', (size, size), glow_col + (0,))
        effects.putalpha(glow_mask.point(lambda a: round(a * strength / 255)))

        glint = Image.new('RGBA', (size, size), (0, 0, 0, 0))
        draw = ImageDraw.Draw(glint)
        cx, cy = round(size * 0.5), round(size * 184 / 384)
        w_arm = max(1, round(4 * scale))
        draw.polygon([(cx, cy - arm), (cx + w_arm, cy), (cx, cy + arm), (cx - w_arm, cy)], fill=col + (155,))
        draw.polygon([(cx - arm, cy), (cx, cy + w_arm), (cx + arm, cy), (cx, cy - w_arm)], fill=col + (155,))
        if tier == 3:
            diag = round(arm * 0.62)
            w_d = max(1, round(3 * scale))
            draw.polygon([(cx - diag, cy - diag), (cx + w_d, cy - w_d), (cx + diag, cy + diag), (cx - w_d, cy + w_d)], fill=(140, 244, 255, 115))
            draw.polygon([(cx + diag, cy - diag), (cx + w_d, cy + w_d), (cx - diag, cy + diag), (cx - w_d, cy - w_d)], fill=(140, 244, 255, 115))
        draw.ellipse((cx - core_r, cy - core_r, cx + core_r, cy + core_r), fill=(255, 255, 255, 185))
        glint = glint.filter(ImageFilter.GaussianBlur(radius=max(0.5, 2.2 * scale)))

        bg.save(folder / 'background.png')
        effects.save(folder / 'effects.png')
        illustration = Image.alpha_composite(Image.alpha_composite(bg, effects), subject)
        illustration.alpha_composite(glint)
        illustration.save(folder / 'illustration.png')
        return True

    return False
