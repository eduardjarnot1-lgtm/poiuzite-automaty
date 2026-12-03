"""Draw the site's original vending-machine favicon. Requires Pillow; not part of the site build."""
from pathlib import Path
from PIL import Image, ImageDraw

target = Path(__file__).resolve().parents[1] / "assets" / "img"
scale = 8
canvas = Image.new("RGBA", (96 * scale, 96 * scale))
draw = ImageDraw.Draw(canvas)
svg = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">']


def rect(x, y, w, h, color, radius=0):
    box = tuple(round(v * scale) for v in (x, y, x + w, y + h))
    draw.rounded_rectangle(box, radius=radius * scale, fill=color)
    svg.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{radius}" fill="{color}"/>')


rect(0, 0, 96, 96, "#28584f", 22)
rect(22, 10, 52, 76, "#f6faf7", 5)
rect(28, 19, 30, 43, "#183c35", 2)
for y in (26, 38, 50):
    for x, color in ((32, "#b5d3c3"), (41, "#e2cb87"), (50, "#b5d3c3")):
        rect(x, y, 4, 7, color, 1)
rect(63, 23, 6, 9, "#28584f", 1)
rect(63, 38, 6, 3, "#28584f", 1)
rect(63, 46, 6, 3, "#28584f", 1)
rect(28, 68, 40, 10, "#183c35", 2)
rect(28, 85, 7, 4, "#f6faf7", 1)
rect(61, 85, 7, 4, "#f6faf7", 1)
svg.append('</svg>')
(target / "favicon.svg").write_text(''.join(svg) + '\n', encoding="utf-8")
for size, name in ((96, "favicon.png"), (180, "apple-touch-icon.png")):
    canvas.resize((size, size), Image.Resampling.LANCZOS).save(target / name, optimize=True)
