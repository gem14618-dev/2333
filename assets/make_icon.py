# -*- coding: utf-8 -*-
from PIL import Image, ImageDraw, ImageFilter
import base64, io

S = 2048
# 背景渐变
top = (10, 58, 57); bot = (15, 118, 110)
bg = Image.new("RGB", (S, S), top)
d = ImageDraw.Draw(bg)
for y in range(S):
    t = y / (S - 1)
    d.line([(0, y), (S, y)], fill=(
        int(top[0] + (bot[0] - top[0]) * t),
        int(top[1] + (bot[1] - top[1]) * t),
        int(top[2] + (bot[2] - top[2]) * t)))
# 左上高光
glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
gd = ImageDraw.Draw(glow)
gd.ellipse([-700, -900, 1200, 700], fill=(255, 255, 255, 16))
bg = Image.alpha_composite(bg.convert("RGBA"), glow)

# 圆角遮罩
mask = Image.new("L", (S, S), 0)
ImageDraw.Draw(mask).rounded_rectangle([0, 0, S - 1, S - 1], radius=460, fill=255)

# 白色卡片阴影
shadow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
ImageDraw.Draw(shadow).rounded_rectangle([480, 510, 1500, 1500], radius=130, fill=(0, 0, 0, 80))
shadow = shadow.filter(ImageFilter.GaussianBlur(32))

canvas = Image.alpha_composite(bg, shadow)
d = ImageDraw.Draw(canvas)

# 白色账本卡片
d.rounded_rectangle([480, 480, 1500, 1480], radius=130, fill=(255, 255, 255, 255))
# 顶部三个小点，像账本的装订
for cx in (700, 990, 1280):
    d.ellipse([cx - 14, 555, cx + 14, 583], fill=(203, 213, 225, 255))

# 三根柱子：用量在长；第三根用薄荷色
bars = [(620, 1040, (15, 118, 110)), (850, 920, (13, 148, 136)), (1080, 800, (45, 212, 191))]
baseline = 1280
for x, top_y, col in bars:
    d.rounded_rectangle([x, top_y, x + 140, baseline], radius=40, fill=col + (255,))

# 校验徽章
cx, cy, r = 1610, 1560, 260
d.ellipse([cx - r - 34, cy - r - 34, cx + r + 34, cy + r + 34], fill=(255, 255, 255, 255))
d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(94, 234, 212, 255))
# 对勾
pts = [(cx - 115, cy + 5), (cx - 30, cy + 92), (cx + 125, cy - 85)]
d.line(pts, fill=(10, 58, 57, 255), width=52, joint="curve")
for p in (pts[0], pts[-1]):
    d.ellipse([p[0] - 26, p[1] - 26, p[0] + 26, p[1] + 26], fill=(10, 58, 57, 255))

icon = canvas.convert("RGB")
icon = Image.composite(icon, Image.new("RGB", (S, S), (255, 255, 255)), mask)
icon = icon.resize((1024, 1024), Image.LANCZOS)
icon.save("assets/icon-1024.png")

# 透明圆角版
rgba = canvas.copy()
rgba.putalpha(mask)
rgba = rgba.resize((1024, 1024), Image.LANCZOS)
rgba.save("assets/icon-rounded.png")

# 小尺寸
for size, name in [(180, "apple-touch-icon.png"), (64, "icon-64.png"), (32, "icon-32.png")]:
    icon.resize((size, size), Image.LANCZOS).save("assets/" + name)

# base64 供单文件内嵌
buf = io.BytesIO(); icon.resize((64, 64), Image.LANCZOS).save(buf, "PNG")
print("B64:" + base64.b64encode(buf.getvalue()).decode())
