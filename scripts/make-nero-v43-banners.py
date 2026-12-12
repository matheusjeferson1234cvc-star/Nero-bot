from PIL import Image, ImageDraw, ImageFont
from pathlib import Path
import math
ROOT=Path(__file__).resolve().parent.parent
W,H=960,240
fontdir=Path('/usr/share/fonts/truetype/dejavu')
def font(n,bold=False):
    return ImageFont.truetype(str(fontdir/('DejaVuSans-Bold.ttf' if bold else 'DejaVuSans.ttf')),n)
def center(d,txt,xy,ft,color):
    d.text(xy,txt,font=ft,fill=color,anchor='mm')
def make(key,title,sub,accent):
    frames=[]
    for f in range(24):
        phase=2*math.pi*f/24
        im=Image.new('RGB',(W,H),(9,12,22));d=ImageDraw.Draw(im)
        for y in range(H):
            for x in range(0,W,4):
                glow=max(0,1-math.hypot((x-W*.23)/570,(y-H*.42)/175))
                sweep=(math.sin(x/95-y/38+phase)+1)*.5
                d.rectangle((x,y,x+3,y),fill=tuple(min(255,int(base+glow*a*.18+sweep*a*.025)) for base,a in zip((9,12,22),accent)))
        for n in range(12):
            x=(n*83+f*5)%W
            d.line((x-100,H,x+65,0),fill=(29,31,43),width=1)
        d.rounded_rectangle((16,16,W-17,H-17),radius=15,outline=(62,67,83),width=2)
        d.rectangle((17,42,22,H-42),fill=accent)
        d.rectangle((W-23,42,W-18,H-42),fill=accent)
        xx=48+int((W-156)*(1+math.sin(phase))/2)
        d.line((xx,18,xx+52,18),fill=accent,width=3)
        # Abstract raven crest in a circular seal; no weapons or real-world insignia.
        cx,cy=126,120
        d.ellipse((cx-71,cy-71,cx+71,cy+71),outline=(75,81,101),width=2)
        d.arc((cx-77,cy-77,cx+77,cy+77),start=f*15,end=f*15+85,fill=accent,width=5)
        d.polygon([(cx-48,cy-22),(cx-3,cy-5),(cx+45,cy-26),(cx+18,cy+20),(cx+9,cy+41),(cx-11,cy+20)],fill=(219,224,235))
        d.polygon([(cx-48,cy-22),(cx-12,cy-15),(cx-25,cy+2)],fill=accent)
        d.polygon([(cx+45,cy-26),(cx+11,cy-15),(cx+28,cy+1)],fill=accent)
        d.polygon([(cx-4,cy-12),(cx+13,cy-19),(cx+21,cy-7),(cx+8,cy-5),(cx+1,cy+11)],fill=(14,17,27))
        d.text((230,43),'N E R O   /   V 4 . 3',font=font(18,True),fill=accent)
        size=55
        while d.textlength(title,font=font(size,True))>680:size-=1
        d.text((228,75),title,font=font(size,True),fill=(245,247,251))
        d.text((231,149),sub,font=font(22),fill=(164,176,196))
        d.line((232,195,882,195),fill=(53,60,78),width=2)
        pos=232+int(560*(1+math.sin(phase))/2)
        d.line((pos,195,pos+85,195),fill=accent,width=4)
        frames.append(im.quantize(colors=96,method=Image.Quantize.MEDIANCUT))
    out=ROOT/'assets'/('nero-'+key+'.gif')
    frames[0].save(out,save_all=True,append_images=frames[1:],duration=90,loop=0,optimize=False,disposal=2)
    with Image.open(out) as g:
        assert g.n_frames==24
        for n in range(g.n_frames):g.seek(n);g.load()
    print(out.name,out.stat().st_size)
for item in [
 ('meeting','CENTRAL DE REUNIÕES','PRESENÇA  /  CONVOCAÇÕES  /  RELATÓRIOS',(246,72,86)),
 ('course','NERO ACADEMY','FORMAÇÃO  /  AVALIAÇÕES  /  RESULTADOS',(166,108,255)),
 ('support','ATENDIMENTO','SUPORTE  /  SOLICITAÇÕES  /  ORGANIZAÇÃO',(64,181,244)),
 ('join','BOAS-VINDAS','UMA NOVA JORNADA COMEÇA AQUI',(53,211,154)),
 ('leave','ATÉ LOGO','OBRIGADO POR FAZER PARTE',(248,98,103))
]:make(*item)

def make_registration():
    frames=[]
    title='NERO REGISTRO'
    for f in range(24):
        phase=2*math.pi*f/24
        im=Image.new('RGB',(W,H),(4,4,7));d=ImageDraw.Draw(im)
        # Deep red ambient glow and moving scan bands.
        for y in range(H):
            pulse=(math.sin(phase*2-y/31)+1)*.5
            red=int(15+24*pulse)
            d.line((0,y,W,y),fill=(red,3,7))
        for n in range(18):
            x=(n*71+f*13)%W
            d.line((x-90,H,x+100,0),fill=(35,7,12),width=1)
        d.rectangle((0,0,W,7),fill=(35,5,10))
        d.rectangle((0,H-7,W,H),fill=(35,5,10))
        # Text gently moves, flickers, vanishes briefly, then returns.
        blink=0.18 if f in (5,6,14,15) else 1.0
        jitter=((f*7)%5)-2 if f in (3,4,11,12,20) else 0
        size=76
        ft=font(size,True)
        while d.textlength(title,font=ft)>820:
            size-=1;ft=font(size,True)
        x=W//2+int(math.sin(phase)*18)+jitter
        y=H//2+int(math.sin(phase*2)*5)
        if blink:
            # Red offset layers create the animated glitch/shake effect.
            for dx,dy,col in [(-4,0,(100,7,18)),(4,1,(70,4,12)),(0,0,(255,45,58))]:
                d.text((x+dx,y+dy),title,font=ft,fill=tuple(int(v*blink) for v in col),anchor='mm')
            d.text((x,y),title,font=ft,fill=(255,235,235),anchor='mm',stroke_width=1,stroke_fill=(180,12,26))
        # Short moving red light streaks across the frame.
        pos=int((f/24)*W)
        d.line((pos-110,32,pos+65,32),fill=(180,18,31),width=2)
        d.line((W-pos, H-32, W-pos+75, H-32),fill=(120,8,19),width=2)
        frames.append(im.quantize(colors=64,method=Image.Quantize.MEDIANCUT))
    out=ROOT/'assets'/'banners'/'org-registro.gif'
    out.parent.mkdir(parents=True,exist_ok=True)
    frames[0].save(out,save_all=True,append_images=frames[1:],duration=110,loop=0,optimize=True,disposal=2)
    with Image.open(out) as g:
        assert g.n_frames==24
        for n in range(g.n_frames):g.seek(n);g.load()
    print(out.name,out.stat().st_size)
make_registration()
