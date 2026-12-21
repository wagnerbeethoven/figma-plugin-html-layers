"""Joins the demo screenshots into assets/img/demo.gif. Usage: python gif.py <frames-dir> <out.gif> <caption>..."""
import sys
from PIL import Image, ImageDraw, ImageFont

frames_dir, out, captions = sys.argv[1], sys.argv[2], sys.argv[3:]
FONTS = ["C:/Windows/Fonts/segoeui.ttf", "/System/Library/Fonts/Supplemental/Arial.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"]
font = None
for path in FONTS:
    try:
        font = ImageFont.truetype(path, 15)
        break
    except OSError:
        continue
font = font or ImageFont.load_default()

frames = []
for i, caption in enumerate(captions):
    shot = Image.open(f"{frames_dir}/f{i}.png").convert("RGB")
    w, h = shot.size
    canvas = Image.new("RGB", (w, h + 40), (26, 26, 26))
    canvas.paste(shot, (0, 0))
    draw = ImageDraw.Draw(canvas)
    draw.text(((w - draw.textlength(caption, font=font)) / 2, h + 10), caption, font=font, fill=(255, 255, 255))
    frames.append(canvas)

palette = [f.quantize(colors=96, method=Image.MEDIANCUT, dither=Image.NONE) for f in frames]
palette[0].save(out, save_all=True, append_images=palette[1:], duration=[3000] + [2400] * (len(frames) - 1), loop=0, optimize=True, disposal=2)
print(f"{out}: {len(frames)} frames")
