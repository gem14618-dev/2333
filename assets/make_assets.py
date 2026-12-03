# -*- coding: utf-8 -*-
from PIL import Image, ImageDraw, ImageFont

SANS="/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"
SANS_R="/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"
def F(s,bold=True): return ImageFont.truetype(SANS if bold else SANS_R, s, index=2)
def center(d,box,t,font,fill):
    bb=d.textbbox((0,0),t,font=font); w,h=bb[2]-bb[0],bb[3]-bb[1]
    d.text((box[0]+(box[2]-box[0]-w)/2-bb[0],box[1]+(box[3]-box[1]-h)/2-bb[1]),t,font=font,fill=fill)

# 封面 1200x630
W,H=1200,630
im=Image.new("RGB",(W,H),(15,23,42)); d=ImageDraw.Draw(im)
d.ellipse([-160,-220,420,300], fill=(15,118,110))
d.ellipse([980,430,1360,830], fill=(13,148,136))
d.rectangle([0,0,W,6], fill=(45,212,191))
_ic = Image.open("assets/icon-rounded.png").resize((64, 64), Image.LANCZOS)
im.paste(_ic, (72, 84), _ic)
d.text((152,84),"ProofMeter",font=F(48),fill=(255,255,255))
d.text((152,144),"可核验的 AI 用量账本",font=F(22,False),fill=(153,246,228))
d.text((72,214),"每一笔 token，",font=F(36,False),fill=(203,213,225))
d.text((72,262),"都算得清、赖不掉",font=F(62),fill=(255,255,255))
chips=[("Token 计量",72,222),("哈希链防篡改",294,250),("按调用方分账",544,236)]
x=72
for t,_,w in chips:
    d.rounded_rectangle([x,392,x+w+44,444], radius=26, fill=(30,41,59), outline=(45,212,191), width=2)
    d.text((x+22,402),t,font=F(22),fill=(204,251,241))
    x += w+44+18
d.text((72,512),"AI 按量付费时代，先解决“这笔账怎么核”。",font=F(24,False),fill=(148,163,184))
d.text((72,568),"PAYATHON 2026 · Token Pay 赛道 · 2333",font=F(20,False),fill=(100,116,139))
im.save("assets/cover.png")

# 架构图 1280x460
W,H=1280,460
im=Image.new("RGB",(W,H),"white"); d=ImageDraw.Draw(im)
d.text((70,40),"ProofMeter 工作流",font=F(30),fill=(15,23,42))
boxes=[("调用日志","模型 / 调用方 / tokens / 单价"),("哈希账本","逐笔 SHA-256，前后串联"),("对账单","明细 + 分账 + 校验码"),("双方核验","导入 JSON，一键复算")]
bw,bh=240,150; y=140; xs=[60,340,620,900]
for (t,sub),x in zip(boxes,xs):
    d.rounded_rectangle([x,y,x+bw,y+bh],radius=16,outline=(15,118,110),width=3,fill=(240,253,250))
    center(d,(x,y+32,x+bw,y+74),t,F(26),(15,23,42))
    center(d,(x,y+84,x+bw,y+124),sub,F(14,False),(71,85,105))
for i in range(3):
    x0=xs[i]+bw; x1=xs[i+1]
    d.line([(x0+6,y+bh//2),(x1-12,y+bh//2)],fill=(100,116,139),width=4)
    d.polygon([(x1-6,y+bh//2),(x1-22,y+bh//2-10),(x1-22,y+bh//2+10)],fill=(100,116,139))
d.text((70,360),"账本只存在调用方本机；结算双方拿到的是一份可独立复算的账单，而不是平台后台截图。",font=F(18,False),fill=(71,85,105))
im.save("assets/architecture.png")
print("ok")
