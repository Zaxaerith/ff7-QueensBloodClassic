"""Generate the three approved private honor appearance textures."""

import argparse
from pathlib import Path
import struct

from PIL import Image, ImageDraw, ImageOps

from ff7_assets.lgp import name20
from ff7_assets.local_paths import read_local_paths
from ff7_assets.lzss import decompress
from qb_assets.sources import locate

ROOT = Path(__file__).resolve().parents[1]
PACK = ROOT / 'local/appearance-pack'


def entry(archive, resource):
    with archive.open('rb') as stream:
        count = struct.unpack_from('<I', stream.read(16), 12)[0]
        records = struct.iter_unpack('<20sIBH', stream.read(27 * count))
        offset, = [offset for raw, offset, _, _ in records if name20(raw) == resource]
        stream.seek(offset + 20)
        size, = struct.unpack('<I', stream.read(4))
        return stream.read(size)


def reactor_colors(archive):
    payload = entry(archive, 'nmkin_1')
    field = decompress(payload[4:], max_output=8_000_000)
    palette_offset, = struct.unpack_from('<I', field, 18)
    size, _, _, width, height = struct.unpack_from('<IHHHH', field, palette_offset + 4)
    if size != 12 + width * height * 2:
        raise ValueError('Unexpected nmkin_1 palette size')
    colors = []
    for (packed,) in struct.iter_unpack('<H', field[palette_offset+16:palette_offset+4+size]):
        rgb5 = [(packed >> shift) & 31 for shift in (0, 5, 10)]
        colors.append(tuple((value << 3) | (value >> 2) for value in rgb5))
    return [min(colors, key=lambda original: sum((a-b)**2 for a, b in zip(original, desired)))
            for desired in [(18, 33, 30), (27, 51, 42), (49, 71, 58), (72, 93, 69), (92, 119, 87)]]


def rivet(draw, x, y, light='#9f9581', dark='#15171b'):
    draw.rectangle((x, y, x+3, y+3), fill=dark)
    draw.line((x, y, x+2, y), fill=light)
    draw.point((x+1, y+1), fill='#595955')


def shinra_pass():
    art = Image.new('RGB', (112, 160), '#0e1116')
    draw = ImageDraw.Draw(art)
    draw.polygon([(8, 5), (99, 5), (107, 13), (107, 147), (99, 154), (8, 154), (4, 147), (4, 13)], fill='#303437', outline='#69706d')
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
        draw.rectangle((x, y, x+width, y+2), fill='#bd8c70' if y < 100 else '#85837a')
    for x, y in [(14, 17), (14, 135), (94, 22), (94, 139)]:
        rivet(draw, x, y)
    return art


def mako_conduits(colors):
    pit, plate, groove, conduit, light = colors
    art = Image.new('RGB', (352, 224), '#0c1c1d')
    draw = ImageDraw.Draw(art)
    draw.rectangle((0, 38, 351, 185), fill=pit)
    draw.rectangle((0, 0, 351, 17), fill='#10191a')
    draw.rectangle((0, 206, 351, 223), fill='#10191a')
    for y in (19, 201):
        draw.line((0, y, 351, y), fill=groove)
        draw.line((0, y+2, 351, y+2), fill='#090f13')
    for margin in (34, 317):
        draw.rectangle((margin-12, 27, margin+12, 196), fill='#1b2527')
        draw.line((margin-13, 26, margin-13, 197), fill=plate, width=2)
        draw.rectangle((margin-5, 31, margin+5, 193), fill='#0c171b')
        draw.line((margin-2, 36, margin-2, 187), fill=groove, width=2)
        draw.line((margin+1, 36, margin+1, 187), fill=conduit)
        for y in (43, 83, 123, 163):
            draw.rectangle((margin-11, y, margin+11, y+6), fill='#263332', outline='#121b1d')
            draw.line((margin-8, y+1, margin+6, y+1), fill=plate)
            draw.point((margin+7, y+3), fill=light)
    for x in range(54, 306, 22):
        draw.line((x, 24, x+5, 24), fill=plate)
        draw.line((x, 197, x+5, 197), fill=plate)
    return art


def crown_corner():
    art = Image.new('RGBA', (24, 24))
    draw = ImageDraw.Draw(art)
    draw.polygon([(0,5),(5,0),(23,0),(23,8),(15,8),(8,15),(8,23),(0,23)], fill='#28151a')
    draw.line([(0,23),(0,5),(5,0),(23,0)], fill='#795a3d')
    draw.line([(2,23),(2,6),(6,2),(23,2)], fill='#b78d56')
    draw.polygon([(4,4),(7,7),(10,4),(13,8),(18,5),(15,15),(8,18)], fill='#b69858')
    draw.polygon([(6,6),(9,10),(12,8),(13,11),(15,8),(14,13),(9,16)], fill='#522830')
    draw.line((8,17,15,14), fill='#e0bd7a', width=2)
    return art


def shadowblood_border():
    w, h = 96, 80
    art = Image.new('RGBA', (w, h))
    draw = ImageDraw.Draw(art)
    ink = '#28151a'
    depth = 8
    accents = [(0, '#795a3d'), (2, '#b78d56'), (6, '#623245')]
    for y, direction in [(0, 1), (h-1, -1)]:
        draw.rectangle((24, min(y, y+depth*direction), w-25, max(y, y+depth*direction)), fill=ink)
        for offset, color in accents:
            draw.line((24, y+offset*direction, w-25, y+offset*direction), fill=color)
    for x, direction in [(0, 1), (w-1, -1)]:
        draw.rectangle((min(x, x+depth*direction), 24, max(x, x+depth*direction), h-25), fill=ink)
        for offset, color in accents:
            draw.line((x+offset*direction, 24, x+offset*direction, h-25), fill=color)
    corner = crown_corner()
    art.paste(corner, (0, 0))
    art.paste(ImageOps.mirror(corner), (w-24, 0))
    art.paste(ImageOps.flip(corner), (0, h-24))
    art.paste(corner.transpose(Image.Transpose.ROTATE_180), (w-24, h-24))
    return art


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
    colors = reactor_colors(reactor_archive(options.source, paths))
    textures = {
        'card-back/shinra-inspired/card-back.png': shinra_pass(),
        'table/mako/surface.png': mako_conduits(colors),
        'frame/shadowblood/border.png': shadowblood_border(),
    }
    for name, texture in textures.items():
        output = PACK / name
        output.parent.mkdir(parents=True, exist_ok=True)
        texture.save(output, optimize=True)
        print(output.relative_to(ROOT).as_posix())


if __name__ == '__main__':
    main()
