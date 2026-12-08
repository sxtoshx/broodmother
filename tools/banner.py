import os
import sys

from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from icons import KENNEY, KENNEY_TILES, ROOT, hexrgb, kenney

OUT = os.path.join(ROOT, 'img', 'donat-banner.png')
W, H = 128, 56
RED, WHITE, GOLD, SHADOW = '#ff4a4a', '#f2f2f5', '#ffd23f', '#5a3d00'
WALL, BRICK, WOOD, WOOD_TOP, PLANK = '#2c2c34', '#24242b', '#7a4a2a', '#a0673a', '#5c3620'
SHOPKEEPER = (1, 25, '#e8dcc0')
GOODS = ['votes', 'crown', 'lootbox', 'drip', 'goldgun']

GLYPHS = {
    'Д': ['.###.', '.#.#.', '.#.#.', '.#.#.', '.#.#.', '#####', '#...#'],
    'О': ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
    'Н': ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
    'А': ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
    'Т': ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
}


def fill(img, x0, y0, x1, y1, color):
    rgba = hexrgb(color)
    for y in range(max(0, y0), min(H, y1)):
        for x in range(max(0, x0), min(W, x1)):
            img.putpixel((x, y), rgba)


def text(img, word, x, y, scale, color):
    for k, ch in enumerate(word):
        for gy, row in enumerate(GLYPHS[ch]):
            for gx, bit in enumerate(row):
                if bit == '#':
                    fill(img, x + (k * 6 + gx) * scale, y + gy * scale, x + (k * 6 + gx + 1) * scale, y + (gy + 1) * scale, color)


def main():
    sheet = Image.open(KENNEY).convert('RGBA')
    img = Image.new('RGBA', (W, H), hexrgb(WALL))
    for y in range(13, 46, 6):
        fill(img, 0, y, W, y + 1, BRICK)
        for x in range(((y // 6) % 2) * 8, W, 16):
            fill(img, x, y, x + 1, y + 6, BRICK)
    for i, x in enumerate(range(0, W, 8)):
        color = RED if i % 2 == 0 else WHITE
        fill(img, x, 0, x + 8, 10, color)
        for row, inset in enumerate((1, 2, 3)):
            fill(img, x + inset, 10 + row, x + 8 - inset, 11 + row, color)
    fill(img, 0, 46, W, 56, WOOD)
    fill(img, 0, 46, W, 48, WOOD_TOP)
    for x in range(12, W, 20):
        fill(img, x, 49, x + 1, 56, PLANK)
    keeper = kenney(sheet, *SHOPKEEPER).resize((32, 32), Image.NEAREST)
    img.alpha_composite(keeper, (4, 14))
    word_w = (5 * 6 - 1) * 2
    sx = 40 + (W - 40 - word_w) // 2
    text(img, 'ДОНАТ', sx + 2, 17, 2, SHADOW)
    text(img, 'ДОНАТ', sx, 15, 2, GOLD)
    for k, key in enumerate(GOODS):
        img.alpha_composite(kenney(sheet, *KENNEY_TILES[key]), (44 + k * 16, 31))
    img.save(OUT, optimize=True)
    print(OUT, img.size, os.path.getsize(OUT), 'bytes')


if __name__ == '__main__':
    main()
