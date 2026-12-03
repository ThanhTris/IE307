import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
out, names = sys.argv[1], sys.argv[2:]
shots = Path(__file__).parent / 'shots'
names = [n for n in names if (shots / f'{n}.png').exists()]
cols = min(6, len(names)); W = 340; H = W * 2400 // 1080; rows = (len(names) + cols - 1) // cols
sheet = Image.new('RGB', (W * cols, (H + 22) * rows), '#777'); draw = ImageDraw.Draw(sheet); font = ImageFont.truetype('C:/Windows/Fonts/arial.ttf', 16)
for k, n in enumerate(names):
    x, y = (k % cols) * W, (k // cols) * (H + 22)
    sheet.paste(Image.open(shots / f'{n}.png').convert('RGB').resize((W - 6, H - 6)), (x + 3, y + 3)); draw.text((x + 6, y + H), n, fill='yellow', font=font)
sheet.save(Path(__file__).parent / out, quality=84)
print(out, len(names))
