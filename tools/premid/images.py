import os
import re

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'img', 'premid')
FONT = os.path.join(ROOT, 'fonts', 'monocraft-bold.woff2')
ATLAS = os.path.join(ROOT, 'img', 'gta-icons.png')
BADGES = ['star', 'skull', 'race', 'sun', 'rain', 'storm', 'snow', 'fog']
NIGHT = (14, 7, 30)
PINK = (255, 79, 184)
TILE = 16


def scanlines(size):
    im = Image.new('RGB', (size, size), NIGHT)
    dark = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(dark)
    for y in range(0, size, 4):
        d.rectangle([0, y, size, y + 1], fill=(0, 0, 0, 46))
    im.paste(dark, (0, 0), dark)
    return im


def shadowed(draw, xy, text, font, color, steps):
    for (dx, dy), shade in steps:
        draw.text((xy[0] + dx, xy[1] + dy), text, font=font, fill=shade, anchor='mm')
    draw.text(xy, text, font=font, fill=color, anchor='mm')


def logo():
    im = scanlines(512)
    d = ImageDraw.Draw(im)
    big, small = ImageFont.truetype(FONT, 196), ImageFont.truetype(FONT, 66)
    shadowed(d, (256, 132), 'GTA', big, 'white', [((20, 20), 'black'), ((10, 10), PINK)])
    shadowed(d, (256, 298), 'VI', big, 'white', [((20, 20), 'black'), ((10, 10), PINK)])
    shadowed(d, (256, 432), 'ДОБРЯНКА', small, PINK, [((6, 6), 'black')])
    im.save(os.path.join(OUT, 'logo.png'), optimize=True)


def outlined(tile):
    mask = tile.split()[3].point(lambda a: 255 if a else 0)
    out = Image.new('RGBA', (TILE + 2, TILE + 2), (0, 0, 0, 0))
    black = Image.new('RGBA', tile.size, (0, 0, 0, 255))
    for dx in (0, 1, 2):
        for dy in (0, 1, 2):
            out.paste(black, (dx, dy), mask)
    out.paste(tile, (1, 1), tile)
    return out


def badges():
    src = open(os.path.join(ROOT, 'js', 'gta.js'), encoding='utf-8').read()
    keys = re.search(r"const ICONS = '([a-z,]+)'\.split", src).group(1).split(',')
    atlas = Image.open(ATLAS).convert('RGBA')
    for key in BADGES:
        i = keys.index(key)
        icon = outlined(atlas.crop((i * TILE, 0, (i + 1) * TILE, TILE))).resize((90, 90), Image.NEAREST)
        im = scanlines(128)
        im.paste(icon, (19, 19), icon)
        im.save(os.path.join(OUT, key + '.png'), optimize=True)


def site():
    Image.open(os.path.join(ROOT, 'avatar.png')).convert('RGB').resize((512, 512), Image.LANCZOS).save(os.path.join(OUT, 'site.jpg'), quality=84, optimize=True)


def main():
    os.makedirs(OUT, exist_ok=True)
    logo()
    badges()
    site()
    for name in sorted(os.listdir(OUT)):
        print(name, os.path.getsize(os.path.join(OUT, name)), 'bytes')


if __name__ == '__main__':
    main()
