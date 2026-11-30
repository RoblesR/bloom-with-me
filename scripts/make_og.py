"""Generate public/og.jpg (1200x630) in Bloom brand colors with a crayon-style look.
Run: python3 scripts/make_og.py  (needs Pillow; fonts are OFL Google Fonts if present)."""
import math, random, os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

random.seed(7)
W, H = 1200, 630
CREAM, SAGE, FOREST, LEAF, CORAL, GOLD = "#F4EFE4", "#6E8F62", "#1E4A32", "#D7E4CB", "#B84332", "#C8922A"
FONT_DIR = "/usr/share/fonts/truetype/sand-box/google"

def font(name, size):
    for root, _, files in os.walk(os.path.join(FONT_DIR, name)):
        for f in sorted(files):
            if f.endswith(".ttf"):
                try:
                    fnt = ImageFont.truetype(os.path.join(root, f), size)
                    try: fnt.set_variation_by_name("SemiBold")
                    except Exception: pass
                    return fnt
                except Exception: pass
    return ImageFont.load_default(size)

img = Image.new("RGB", (W, H), CREAM)
d = ImageDraw.Draw(img)

# paper grain
for _ in range(9000):
    x, y = random.randrange(W), random.randrange(H)
    d.point((x, y), fill="#EAE3D3")

def crayon_line(points, color, width, passes=4):
    for _ in range(passes):
        jit = [(x + random.uniform(-2, 2), y + random.uniform(-2, 2)) for x, y in points]
        d.line(jit, fill=color, width=max(2, width + random.randint(-2, 1)), joint="curve")

def crayon_blob(cx, cy, rx, ry, color, angle=0, strokes=60):
    a = math.radians(angle)
    for i in range(strokes):
        t = random.uniform(-1, 1)
        half = math.sqrt(max(0, 1 - t * t))
        p1 = (-rx * half, ry * t); p2 = (rx * half, ry * t)
        rot = lambda p: (cx + p[0] * math.cos(a) - p[1] * math.sin(a), cy + p[0] * math.sin(a) + p[1] * math.cos(a))
        d.line([rot(p1), rot(p2)], fill=color, width=random.randint(3, 6))

# leaf band at bottom
for i in range(140):
    y = H - 70 + random.uniform(-14, 60)
    d.line([(random.uniform(-40, W), y), (random.uniform(0, W + 40), y + random.uniform(-6, 6))], fill=LEAF, width=random.randint(4, 9))

# flower on the right: stem, leaves, petals shaped like an open hand
fx, fy = 930, 250
crayon_line([(fx, 600), (fx - 8, 470), (fx, 330)], FOREST, 10)
crayon_blob(fx - 70, 470, 70, 26, SAGE, angle=-25)
crayon_blob(fx + 70, 420, 70, 26, SAGE, angle=25)
for ang, length in [(-90, 120), (-58, 112), (-28, 104), (-122, 112), (-160, 92)]:
    a = math.radians(ang)
    px, py = fx + math.cos(a) * length * 0.55, fy + math.sin(a) * length * 0.55
    crayon_blob(px, py, 26, length * 0.48, CORAL, angle=ang + 90)
crayon_blob(fx, fy, 50, 50, GOLD, strokes=90)
d.ellipse([fx - 16, fy - 16, fx + 16, fy + 16], fill=CREAM)

# little sparkles
for sx, sy in [(1110, 110), (760, 120), (1090, 380)]:
    crayon_line([(sx - 14, sy), (sx + 14, sy)], GOLD, 5, 2)
    crayon_line([(sx, sy - 14), (sx, sy + 14)], GOLD, 5, 2)

title = font("Fredoka", 104)
sub = font("Patrick Hand", 50)
small = font("Nunito", 30)
d.text((80, 150), "Bloom", font=title, fill=FOREST)
d.text((80, 262), "With Me", font=title, fill=FOREST)
crayon_line([(84, 392), (300, 386), (470, 394)], CORAL, 8)
d.text((84, 418), "Sign, speak, and see it together.", font=sub, fill=FOREST)
d.text((84, 492), "Spoken voice  ·  real signers  ·  pictures", font=small, fill="#3D5E44")

img = img.filter(ImageFilter.SMOOTH)
img.save("public/og.jpg", "JPEG", quality=90)
print("wrote public/og.jpg", img.size)
