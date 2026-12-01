"""Generate the 13 approved private honor appearance textures."""

import argparse
from math import cos, pi, sin, tau
from pathlib import Path
import struct

from PIL import Image, ImageDraw, ImageOps

from ff7_assets.lgp import name20, read_entry
from ff7_assets.local_paths import read_local_paths
from ff7_assets.lzss import decompress
from ff7_assets.tex import decode_tex
from qb_assets.sources import locate

ROOT = Path(__file__).resolve().parents[1]
PACK = ROOT / 'local/appearance-pack'

GLYPHS = {
    'I': ('111', '010', '010', '010', '111'),
}


def read_records(archive, names):
    with archive.open('rb') as stream:
        count, = struct.unpack_from('<I', stream.read(16), 12)[0:1]
        toc = {name20(raw): offset for raw, offset, _, _ in
               struct.iter_unpack('<20sIBH', stream.read(27 * count))}
        for name in names:
            offset = toc[name] + 20
            stream.seek(offset)
            size, = struct.unpack('<I', stream.read(4))
            yield name, read_entry(archive, {'data_offset': offset + 4, 'size': size})


def field_colors(payload):
    field = decompress(payload[4:], max_output=8_000_000)
    offset, = struct.unpack_from('<I', field, 18)
    size, _, _, width, height = struct.unpack_from('<IHHHH', field, offset + 4)
    if size != 12 + 2 * width * height:
        raise ValueError('Unexpected original field palette size')
    return {
        tuple(channel * 255 // 31 for channel in ((value >> shift) & 31 for shift in (0, 5, 10)))
        for (value,) in struct.iter_unpack('<H', field[offset + 16:offset + 4 + size])
    }


class Materials:
    def __init__(self, flevel_path):
        fields = ('nmkin_1', 'md1stin', 'mds7', 'ujunon1', 'games_1', 'cos_top', 'las0_1')
        self.palettes = {name: field_colors(payload) for name, payload in read_records(flevel_path, fields)}
        menu = flevel_path.parent.parent / 'menu/menu_us.lgp'
        (_, payload), = read_records(menu, ('btl_win_l.tex',))
        tex = decode_tex(payload)
        self.palettes['silver-window'] = {
            (r, g, b) for r, g, b, alpha in struct.iter_unpack('4B', tex.rgba) if alpha and r == g == b
        }

    def tone(self, source, *targets):
        colors = self.palettes[source]
        return [
            min(colors, key=lambda color: (sum((a - b) ** 2 for a, b in zip(color, target)), color))
            for target in targets
        ]


def pixels(draw, x, y, message, scale, color):
    for glyph in message:
        rows = GLYPHS[glyph]
        for row, bits in enumerate(rows):
            for col, bit in enumerate(bits):
                if bit == '1':
                    px, py = x + col * scale, y + row * scale
                    draw.rectangle((px, py, px + scale - 1, py + scale - 1), fill=color)
        x += (len(rows[0]) + 1) * scale


def polygon_points(cx, cy, radius, count, phase=-pi / 2):
    return [(round(cx + cos(phase + i * tau / count) * radius), round(cy + sin(phase + i * tau / count) * radius))
            for i in range(count)]


def star(draw, x, y, outer, inner, color, points=5):
    contour = [outer if i % 2 == 0 else inner for i in range(points * 2)]
    draw.polygon([(round(x + cos(-pi / 2 + i * pi / points) * r), round(y + sin(-pi / 2 + i * pi / points) * r))
                  for i, r in enumerate(contour)], fill=color)


def rivet(draw, x, y, light='#9f9581', dark='#15171b'):
    draw.rectangle((x, y, x + 3, y + 3), fill=dark)
    draw.line((x, y, x + 2, y), fill=light)
    draw.point((x + 1, y + 1), fill='#595955')


def bolt(draw, x, y, edge, dark):
    draw.rectangle((x - 1, y - 1, x + 2, y + 2), fill=dark)
    draw.line((x - 1, y - 1, x + 1, y - 1), fill=edge)


def shinra_pass(_):
    art = Image.new('RGB', (112, 160), '#0e1116')
    draw = ImageDraw.Draw(art)
    draw.polygon([(8, 5), (99, 5), (107, 13), (107, 147), (99, 154), (8, 154), (4, 147), (4, 13)],
                 fill='#303437', outline='#69706d')
    draw.polygon([(10, 8), (35, 8), (35, 131), (24, 151), (10, 151), (7, 144), (7, 16)], fill='#713433')
    draw.polygon([(10, 10), (18, 10), (18, 137), (12, 149), (9, 147), (9, 14)], fill='#963f39')
    draw.line((35, 15, 35, 128), fill='#a96959')
    draw.polygon([(37, 46), (84, 14), (102, 14), (102, 83), (37, 123)], fill='#222729')
    draw.line((37, 48, 84, 16), fill='#616363', width=2)
    draw.line((37, 123, 102, 83), fill='#555c5a', width=2)
    draw.polygon([(71, 42), (92, 61), (70, 86), (51, 67)], fill='#d58d75')
    draw.polygon([(71, 49), (85, 61), (70, 78), (57, 66)], fill='#732f31')
    draw.polygon([(71, 55), (78, 61), (70, 71), (64, 65)], fill='#1d2124')
    for y, width in [(61, 15), (70, 11), (76, 7), (113, 16), (120, 10), (126, 5)]:
        x = 13 if y < 100 else 82
        draw.rectangle((x, y, x + width, y + 2), fill='#bd8c70' if y < 100 else '#85837a')
    for x, y in [(14, 17), (14, 135), (94, 22), (94, 139)]:
        rivet(draw, x, y)
    return art


def midgar_ring(m):
    steel, patina, light = m.tone('md1stin', (45, 57, 57), (58, 91, 76), (133, 151, 134))
    art = Image.new('RGB', (112, 160), '#111e22')
    d = ImageDraw.Draw(art)
    d.polygon([(4, 16), (15, 4), (96, 4), (107, 16), (107, 143), (96, 155), (15, 155), (4, 143)],
              fill='#1d3033', outline=patina)
    d.line((21, 14, 91, 14), fill=steel, width=3)
    for x in range(18, 96, 8):
        for y in range(28, 135, 8):
            d.point((x, y), fill='#41605b')
    d.ellipse((12, 36, 100, 124), fill='#121d20', outline=light, width=2)
    d.ellipse((19, 43, 93, 117), fill=steel, outline='#101b20', width=3)
    for x, y in polygon_points(56, 80, 34, 8):
        d.line((56, 80, x, y), fill=patina, width=4)
        d.polygon(polygon_points(x, y, 9, 8, pi / 8), fill='#0c1b1a', outline=light)
        d.rectangle((x - 2, y - 4, x + 2, y + 4), fill='#85aa9a')
        d.point((x, y - 2), fill='#d2dcbd')
    d.polygon(polygon_points(56, 80, 15, 8), fill='#15272a', outline=light)
    d.ellipse((50, 75, 62, 85), outline=patina, width=2)
    d.line((56, 72, 56, 88), fill=light, width=2)
    d.line((38, 139, 74, 139), fill=light, width=2)
    return art


def junon_harbor(m):
    navy, ivory = m.tone('ujunon1', (31, 48, 76), (191, 201, 206))
    art = Image.new('RGB', (112, 160), '#0d1728')
    d = ImageDraw.Draw(art)
    d.rectangle((6, 6, 105, 153), fill=navy, outline='#516478')
    d.line((8, 11, 103, 11), fill='#a2977e')
    d.line((9, 147, 102, 147), fill='#a2977e')
    d.polygon([(20, 47), (32, 32), (80, 32), (92, 47), (92, 97), (77, 117), (56, 132), (35, 117), (20, 97)],
              fill='#101c31', outline='#b6956a', width=3)
    d.polygon([(56, 37), (81, 46), (81, 73), (56, 62), (31, 73), (31, 46)], fill='#334d6a')
    star(d, 56, 52, 10, 4, '#c7a671', 4)
    d.ellipse((50, 61, 62, 73), outline=ivory, width=3)
    d.line((56, 73, 56, 108), fill=ivory, width=4)
    d.line((43, 82, 69, 82), fill=ivory, width=3)
    d.arc((36, 85, 76, 109), start=0, end=180, fill=ivory, width=4)
    d.polygon([(35, 96), (41, 101), (41, 92)], fill=ivory)
    d.polygon([(77, 96), (71, 101), (71, 92)], fill=ivory)
    for x in (34, 49, 64):
        d.line([(x, 116), (x + 5, 113), (x + 11, 116)], fill='#7e9dad', width=2)
    return art


def saucer_token(m):
    violet, ochre = m.tone('games_1', (47, 35, 80), (149, 112, 54))
    art = Image.new('RGB', (112, 160), '#101934')
    d = ImageDraw.Draw(art)
    d.polygon([(10, 14), (102, 14), (102, 146), (10, 146)], fill=violet, outline='#494878')
    for x, y in polygon_points(56, 81, 43, 12):
        star(d, x, y, 4, 1, '#c29a5d', 4)
    d.ellipse((20, 45, 92, 117), fill='#362446', outline='#996c42', width=3)
    d.ellipse((24, 47, 88, 110), fill=ochre, outline='#ecca86', width=2)
    d.ellipse((29, 52, 83, 105), fill='#492c55', outline='#7f5946', width=2)
    star(d, 55, 78, 22, 10, '#9b6744')
    star(d, 56, 75, 20, 9, '#efbc69')
    star(d, 56, 75, 10, 5, '#ffe4a1')
    for y in (26, 133):
        d.line((29, y, 83, y), fill='#755939', width=2)
        star(d, 56, y, 6, 2, '#cda568', 4)
    return art


def mako_conduits(m):
    pit, plate, groove, conduit, light = m.tone(
        'nmkin_1', (18, 33, 30), (27, 51, 42), (49, 71, 58), (72, 93, 69), (92, 119, 87)
    )
    art = Image.new('RGB', (352, 224), '#0c1c1d')
    draw = ImageDraw.Draw(art)
    draw.rectangle((0, 38, 351, 185), fill=pit)
    draw.rectangle((0, 0, 351, 17), fill='#10191a')
    draw.rectangle((0, 206, 351, 223), fill='#10191a')
    for y in (19, 201):
        draw.line((0, y, 351, y), fill=groove)
        draw.line((0, y + 2, 351, y + 2), fill='#090f13')
    for margin in (34, 317):
        draw.rectangle((margin - 12, 27, margin + 12, 196), fill='#1b2527')
        draw.line((margin - 13, 26, margin - 13, 197), fill=plate, width=2)
        draw.rectangle((margin - 5, 31, margin + 5, 193), fill='#0c171b')
        draw.line((margin - 2, 36, margin - 2, 187), fill=groove, width=2)
        draw.line((margin + 1, 36, margin + 1, 187), fill=conduit)
        for y in (43, 83, 123, 163):
            draw.rectangle((margin - 11, y, margin + 11, y + 6), fill='#263332', outline='#121b1d')
            draw.line((margin - 8, y + 1, margin + 6, y + 1), fill=plate)
            draw.point((margin + 7, y + 3), fill=light)
    for x in range(54, 306, 22):
        draw.line((x, 24, x + 5, 24), fill=plate)
        draw.line((x, 197, x + 5, 197), fill=plate)
    return art


def arcade(m):
    vio, brass = m.tone('games_1', (72, 52, 103), (132, 97, 69))
    art = Image.new('RGB', (352, 224), '#171b31')
    d = ImageDraw.Draw(art)
    d.polygon([(9, 5), (342, 5), (350, 24), (350, 194), (340, 218), (10, 218), (1, 195), (1, 24)],
              fill='#28223d', outline=vio)
    d.polygon([(69, 29), (282, 29), (298, 48), (298, 175), (280, 194), (71, 194), (55, 175), (55, 48)],
              fill='#1a2034', outline='#504261', width=2)
    for y in (14, 208):
        d.line((75, y, 277, y), fill=brass, width=2)
        for x in range(84, 274, 9):
            d.point((x, y + 3), fill=vio)
    for x, y, col in [(319, 73, '#775274'), (330, 91, '#5c536f'), (315, 108, '#907250'), (327, 127, '#60456a')]:
        d.ellipse((x - 6, y - 5, x + 6, y + 6), fill='#130f26')
        d.ellipse((x - 5, y - 5, x + 4, y + 3), fill=col, outline='#9a7d80')
    d.ellipse((12, 102, 42, 128), fill='#1b162c', outline=vio, width=2)
    d.line((27, 112, 25, 87), fill='#8b8290', width=4)
    d.ellipse((17, 78, 32, 92), fill='#694671', outline='#a77d91', width=2)
    for x in (17, 317):
        d.line((x, 150, x + 17, 150), fill=brass, width=3)
    return art


def orrery(m):
    bronze, shade = m.tone('cos_top', (137, 105, 67), (67, 52, 55))
    art = Image.new('RGB', (352, 224), '#221f2b')
    d = ImageDraw.Draw(art)
    d.rectangle((2, 2, 349, 221), outline=shade, width=3)
    d.rectangle((10, 10, 341, 213), outline='#483c40')
    for x, y, angle in [(26, 106, 0), (325, 115, 180)]:
        for rx, ry in [(46, 81), (25, 87), (39, 45)]:
            d.arc((x - rx, y - ry, x + rx, y + ry), angle - 87, angle + 109, fill=shade, width=2)
        d.ellipse((x - 8, y - 8, x + 8, y + 8), fill='#403745', outline=bronze, width=3)
        d.ellipse((x - 2, y - 2, x + 2, y + 2), fill=bronze)
    for x, y in ((54, 41), (37, 174), (300, 27), (310, 183), (112, 17), (245, 208)):
        star(d, x, y, 4, 1, bronze, 4)
    for x in range(80, 278, 10):
        d.line((x, 11, x, 17 if x % 20 == 0 else 14), fill=bronze)
        d.line((x, 208, x, 211), fill=shade)
    return art


def slices(corner, levels):
    width, height = 96, 80
    art = Image.new('RGBA', (width, height))
    d = ImageDraw.Draw(art)
    for i, color in enumerate(levels):
        d.line((24, i, width - 25, i), fill=color)
        d.line((24, height - 1 - i, width - 25, height - 1 - i), fill=color)
        d.line((i, 24, i, height - 25), fill=color)
        d.line((width - 1 - i, 24, width - 1 - i, height - 25), fill=color)
    art.paste(corner, (0, 0))
    art.paste(ImageOps.mirror(corner), (width - 24, 0))
    art.paste(ImageOps.flip(corner), (0, height - 24))
    art.paste(corner.transpose(Image.Transpose.ROTATE_180), (width - 24, height - 24))
    return art


def corner_track(levels):
    image = Image.new('RGBA', (24, 24))
    d = ImageDraw.Draw(image)
    n = len(levels)
    d.polygon([(0, 4), (4, 0), (23, 0), (23, n - 1), (n - 1, 23), (0, 23)], fill=levels[-1])
    for i, c in enumerate(levels):
        d.line([(i, 23), (i, max(i, 4 - i)), (max(i, 4 - i), i), (23, i)], fill=c)
    return image, d


def crown_corner():
    art = Image.new('RGBA', (24, 24))
    draw = ImageDraw.Draw(art)
    draw.polygon([(0, 5), (5, 0), (23, 0), (23, 8), (15, 8), (8, 15), (8, 23), (0, 23)], fill='#28151a')
    draw.line([(0, 23), (0, 5), (5, 0), (23, 0)], fill='#795a3d')
    draw.line([(2, 23), (2, 6), (6, 2), (23, 2)], fill='#b78d56')
    draw.polygon([(4, 4), (7, 7), (10, 4), (13, 8), (18, 5), (15, 15), (8, 18)], fill='#b69858')
    draw.polygon([(6, 6), (9, 10), (12, 8), (13, 11), (15, 8), (14, 13), (9, 16)], fill='#522830')
    draw.line((8, 17, 15, 14), fill='#e0bd7a', width=2)
    return art


def shadowblood_border(_):
    w, h = 96, 80
    art = Image.new('RGBA', (w, h))
    draw = ImageDraw.Draw(art)
    ink = '#28151a'
    depth = 8
    accents = [(0, '#795a3d'), (2, '#b78d56'), (6, '#623245')]
    for y, direction in [(0, 1), (h - 1, -1)]:
        draw.rectangle((24, min(y, y + depth * direction), w - 25, max(y, y + depth * direction)), fill=ink)
        for offset, color in accents:
            draw.line((24, y + offset * direction, w - 25, y + offset * direction), fill=color)
    for x, direction in [(0, 1), (w - 1, -1)]:
        draw.rectangle((min(x, x + depth * direction), 24, max(x, x + depth * direction), h - 25), fill=ink)
        for offset, color in accents:
            draw.line((x + offset * direction, 24, x + offset * direction, h - 25), fill=color)
    corner = crown_corner()
    art.paste(corner, (0, 0))
    art.paste(ImageOps.mirror(corner), (w - 24, 0))
    art.paste(ImageOps.flip(corner), (0, h - 24))
    art.paste(corner.transpose(Image.Transpose.ROTATE_180), (w - 24, h - 24))
    return art


def crater_rock(m):
    stone, crystal = m.tone('las0_1', (51, 59, 76), (115, 171, 172))
    levels = ['#171d2b', stone, '#4b5567', '#2c3445', '#232b3a', '#161d2a', '#202c39', '#31414e']
    image, d = corner_track(levels)
    d.polygon([(0, 7), (4, 3), (8, 5), (12, 3), (18, 7), (20, 13), (13, 18), (6, 14), (3, 18)], fill=stone)
    d.polygon([(6, 16), (4, 8), (8, 5), (12, 11), (14, 4), (19, 6), (18, 13), (12, 18)], fill='#557180')
    d.polygon([(8, 13), (8, 5), (11, 10), (13, 14), (14, 4), (17, 6), (15, 12), (12, 18)], fill=crystal)
    d.line([(14, 5), (13, 13), (10, 16)], fill='#b0d1c9')
    return slices(image, levels)


def leaf(d, x, y, color, side=1):
    d.polygon([(x, y), (x + 3 * side, y - 5), (x + 7 * side, y - 6), (x + 6 * side, y - 2), (x + 2 * side, y + 1)], fill=color)


def platinum_laurel(m):
    dark, silver, bright = m.tone('silver-window', (49, 49, 49), (157, 157, 157), (206, 206, 206))
    levels = ['#1d2636', dark, silver, bright, '#a2acb9', '#59687c', '#323d50', '#1d2738']
    image, d = corner_track(levels)
    d.polygon([(0, 6), (6, 0), (18, 1), (20, 7), (10, 10), (7, 21), (1, 20)], fill='#39485a')
    d.line([(4, 19), (5, 12), (9, 7), (16, 4)], fill=silver, width=2)
    for x, y in [(5, 15), (7, 10), (11, 8)]:
        leaf(d, x, y, bright)
    star(d, 8, 7, 4, 1, '#edf2ea', 4)
    return slices(image, levels)


def fit_emblem(image):
    silhouette = ImageOps.contain(image.crop(image.getbbox()), (56, 56), Image.Resampling.NEAREST)
    canvas = Image.new('RGBA', (64, 64))
    canvas.paste(silhouette, ((64 - silhouette.width) // 2, (64 - silhouette.height) // 2))
    return canvas


def shinra_seal(m):
    steel, patina = m.tone('mds7', (62, 79, 78), (128, 157, 142))
    art = Image.new('RGBA', (64, 64))
    d = ImageDraw.Draw(art)
    d.polygon([(17, 5), (47, 5), (59, 17), (59, 47), (47, 59), (17, 59), (5, 47), (5, 17)],
              fill=steel, outline=patina, width=2)
    d.polygon([(20, 11), (44, 11), (53, 20), (53, 44), (44, 53), (20, 53), (11, 44), (11, 20)],
              fill='#29363c', outline='#151c20', width=2)
    d.polygon([(32, 12), (47, 25), (47, 38), (32, 51), (17, 38), (17, 25)],
              fill='#663734', outline='#c28769', width=2)
    pixels(d, 27, 23, 'I', 3, '#f1cda2')
    for x, y in ((15, 15), (49, 15), (15, 49), (49, 49)):
        bolt(d, x, y, patina, '#222628')
    return fit_emblem(art)


def queen_crown(_):
    art = Image.new('RGBA', (64, 64))
    d = ImageDraw.Draw(art)
    d.polygon([(5, 20), (15, 28), (20, 10), (30, 26), (32, 7), (38, 26), (48, 12), (52, 29), (59, 20),
               (53, 49), (45, 55), (18, 55), (10, 49)], fill='#22131d', outline='#a88458', width=2)
    d.polygon([(11, 26), (16, 33), (21, 20), (29, 31), (33, 15), (39, 31), (47, 23), (50, 35), (55, 27),
               (50, 43), (15, 43)], fill='#642635')
    d.polygon([(32, 27), (40, 36), (32, 45), (24, 36)], fill='#b45153', outline='#e9b084')
    d.line((15, 47, 48, 47), fill='#c19a66', width=2)
    d.line((20, 51, 44, 51), fill='#7a3a46', width=2)
    return fit_emblem(art)


def platinum_cup(m):
    mid, light, white = m.tone('silver-window', (114, 114, 114), (191, 191, 191), (235, 235, 235))
    art = Image.new('RGBA', (64, 64))
    d = ImageDraw.Draw(art)
    d.polygon([(10, 21), (22, 20), (24, 39), (19, 40), (10, 35), (7, 27)], fill='#4a5c75', outline=light, width=2)
    d.polygon([(54, 21), (42, 20), (40, 39), (45, 40), (54, 35), (57, 27)], fill='#4a5c75', outline=light, width=2)
    d.polygon([(17, 14), (47, 14), (45, 30), (41, 39), (35, 42), (35, 49), (44, 53), (44, 57),
               (20, 57), (20, 53), (29, 49), (29, 42), (23, 39), (19, 30)], fill=mid, outline='#233148', width=2)
    d.polygon([(19, 16), (38, 16), (34, 36), (30, 40), (24, 34)], fill=light)
    d.line((21, 17, 43, 17), fill=white, width=2)
    d.line((24, 54, 39, 54), fill=white, width=2)
    for x, y in [(10, 45), (13, 51), (17, 55)]:
        leaf(d, x, y, light)
        leaf(d, 64 - x, y, light, -1)
    return fit_emblem(art)


def reactor_archive(game, paths):
    if game is None:
        if 'bindings' in paths:
            return Path(paths['bindings'])
        game = paths.get('game')
    if game is None:
        raise ValueError("Set sources.game or sources.bindings in qb.local.json, or pass --source")
    _, layout = locate(game)
    candidates = layout['bindings']['candidates']
    if len(candidates) != 1:
        raise ValueError("Expected one flevel.lgp in the selected source layout")
    return Path(candidates[0])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--paths', help='Local paths JSON, relative to the project root unless absolute')
    parser.add_argument('--source', type=Path, help='FF7 Original PC installation or game-data folder')
    options = parser.parse_args()
    paths = read_local_paths(ROOT, options.paths)['sources']
    materials = Materials(reactor_archive(options.source, paths))
    textures = {
        'card-back/shinra-inspired/card-back.png': shinra_pass(materials),
        'card-back/midgar/card-back.png': midgar_ring(materials),
        'card-back/junon/card-back.png': junon_harbor(materials),
        'card-back/gold-saucer/card-back.png': saucer_token(materials),
        'table/mako/surface.png': mako_conduits(materials),
        'table/gold-saucer/surface.png': arcade(materials),
        'table/cosmo-canyon/surface.png': orrery(materials),
        'frame/shadowblood/border.png': shadowblood_border(materials),
        'frame/northern-crater/border.png': crater_rock(materials),
        'frame/platinum/border.png': platinum_laurel(materials),
        'emblem/shinra-champion/emblem.png': shinra_seal(materials),
        'emblem/shadowblood/emblem.png': queen_crown(materials),
        'emblem/platinum/emblem.png': platinum_cup(materials),
    }
    for name, texture in textures.items():
        output = PACK / name
        output.parent.mkdir(parents=True, exist_ok=True)
        texture.save(output, optimize=True)
        print(output.relative_to(ROOT).as_posix())


if __name__ == '__main__':
    main()
