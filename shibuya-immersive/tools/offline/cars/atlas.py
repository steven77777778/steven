# decal atlas 2048x2048: plates (top half, 4x4), livery, LED signs, dials, badges
from PIL import Image,ImageDraw,ImageFont,ImageFilter; import json,math,random
S='/tmp/claude-0/s/339932951451/scratchpad/'; F=lambda s,w=700:(lambda f:(f.set_variation_by_axes([w]) if hasattr(f,'get_variation_axes') and _v(f) else None,f)[1])(ImageFont.truetype(S+'font/jp/NotoSansJP.ttf',s))
def _v(f):
    try: return bool(f.get_variation_axes())
    except Exception: return False
A=Image.new('RGBA',(2048,2048),(0,0,0,0)); D=ImageDraw.Draw(A); UV={}; random.seed(5)
def ct(d,x,y,t,f,c,sp=0):
    if not sp: d.text((x,y),t,font=f,fill=c,anchor='mm'); return
    w=sum(d.textlength(q,font=f)+sp for q in t)-sp; x-=w/2
    for q in t: d.text((x,y),q,font=f,fill=c,anchor='lm'); x+=d.textlength(q,font=f)+sp
def plate(i,kind,area,cls,kana,num):
    x,y=(i%4)*512,(i//4)*256; bg,fg={'w':((238,240,236),(18,74,52)),'g':((16,84,58),(240,243,238)),'y':((243,196,30),(22,22,22)),'k':((24,24,26),(240,196,50))}[kind]; T=Image.new('RGBA',(512,256),(*bg,255)); d=ImageDraw.Draw(T); d.rounded_rectangle((3,3,508,252),14,outline=tuple(int(c*.86) for c in bg),width=4)
    ct(d,232,44,area+' '+cls,F(58,600),fg); d.text((44,160),kana,font=F(58,600),fill=fg,anchor='mm'); f=F(152,700); n=num; xs=[128,220,352,444]
    if len(n)==4:
        for q,xx in zip(n,xs): d.text((xx,160),q,font=f,fill=fg,anchor='mm')
        d.rounded_rectangle((276,152,298,166),5,fill=fg)
    else:
        for k,q in enumerate(n.rjust(4,'.')): d.ellipse((xs[k]-9,154,xs[k]+9,172),fill=fg) if q=='.' else d.text((xs[k],160),q,font=f,fill=fg,anchor='mm')
    for xx in(110,402): d.ellipse((xx-9,14,xx+9,32),fill=(150,152,150))
    A.paste(T,(x,y))
K='あいうえかきくけこさすせそたちつてとなにぬねのはひふほまみむめもやゆらりるろ'; ar=['品川','渋谷','世田谷','練馬','足立','横浜','川崎','多摩']
for i in range(7): plate(i,'w',ar[i],random.choice(['300','330','500','530','301']),random.choice(K),str(random.randint(1,9999)))
for i in range(7,11): plate(i,'g',ar[(i-7)%4],['500','330','200','100'][i-7],'あいか'[(i-7)%3],str(random.randint(100,9999)))
for i in range(11,16): plate(i,'y',ar[(i*3)%8],random.choice(['580','581','582']),random.choice(K),str(random.randint(10,9999)))
def rect(n,x,y,w,h): UV[n]=[x/2048,y/2048,(x+w)/2048,(y+h)/2048]
def put(n,T,x,y): A.paste(T,(x,y)); rect(n,x+1,y+1,T.width-2,T.height-2)
# liveries
def liv(k):
    T=Image.new('RGBA',(1024,512),(0,0,0,0)); d=ImageDraw.Draw(T)
    if k==0: g=(12,92,60,255); d.polygon([(70,410),(250,130),(330,130),(150,410)],fill=(236,122,20,255)); d.polygon([(170,410),(350,130),(400,130),(220,410)],fill=g); d.text((420,190),'ハヤテ運輸',font=F(112,900),fill=g,anchor='lm'); d.text((424,290),'HAYATE EXPRESS',font=F(58,700),fill=(236,122,20,255),anchor='lm'); d.text((424,370),'東京 ⇄ 全国 翌日お届け',font=F(42,600),fill=(60,64,66,255),anchor='lm')
    return T
put('livery',liv(0),0,1024)
def led(txt,w,h,s,c,pre=None,fs=22,pad=0):
    t=Image.new('L',(w,h),0); d=ImageDraw.Draw(t)
    if pre: d.rectangle((1,1,h*2,h-2),fill=255); d.text((h+1,h/2),pre,font=F(fs,800),fill=0,anchor='mm'); d.text((h*2+(w-h*2)/2,h/2),txt,font=F(fs,700),fill=255,anchor='mm')
    else: d.text((w/2,h/2),txt,font=F(fs,700),fill=255,anchor='mm')
    o=Image.new('RGBA',(w*s,h*s),(8,8,9,255)); q=ImageDraw.Draw(o)
    for y in range(h):
        for x in range(w): v=t.getpixel((x,y))/255; b=.05+.95*(v>.42); q.ellipse((x*s+.4,y*s+.4,x*s+s-1.4,y*s+s-1.4),fill=(int(c[0]*b),int(c[1]*b),int(c[2]*b),255))
    return o
put('dest',led('渋谷駅',204,32,5,(255,255,255),'渋66',26),1024,1024); put('led',led('空車',64,16,8,(255,40,24),None,15),1024,1190)
T=Image.new('RGBA',(512,122),(250,248,236,255)); d=ImageDraw.Draw(T); d.rectangle((0,0,512,16),fill=(20,50,130,255)); d.rectangle((0,106,512,122),fill=(20,50,130,255)); ct(d,256,60,'東都タクシー',F(68,800),(20,40,110,255)); put('tsign',T,1536,1190)
T=Image.new('RGBA',(512,154),(10,11,13,255)); d=ImageDraw.Draw(T)
for cx,t in((110,'42'),(402,'')): d.ellipse((cx-66,11,cx+66,143),outline=(90,150,190,255),width=4); [d.line((cx+54*math.cos(a),77+54*math.sin(a),cx+62*math.cos(a),77+62*math.sin(a)),fill=(220,230,235,255),width=3) for a in [math.radians(140+i*26) for i in range(11)]]
d.line((402,77,372,40),fill=(240,60,40,255),width=5); ct(d,110,77,'38',F(52,600),(235,240,245,255)); ct(d,256,60,'km/h',F(22,500),(150,170,180,255)); ct(d,256,100,'ECO',F(30,700),(80,210,120,255)); put('gauge',T,1024,1320)
T=Image.new('RGBA',(512,296),(222,226,220,255)); d=ImageDraw.Draw(T)
for _ in range(60): x,y=random.randint(0,512),random.randint(0,296); d.rectangle((x,y,x+random.randint(20,70),y+random.randint(16,50)),fill=(206,208,204,255))
for a in [((0,210),(512,120)),((200,0),(260,296)),((420,0),(330,296)),((0,60),(512,40))]: d.line(a,fill=(255,255,255,255),width=22); d.line(a,fill=(250,214,120,255),width=12)
d.line((228,296,220,170,512,118),fill=(40,110,240,255),width=12); d.polygon([(228,150),(212,196),(228,184),(244,196)],fill=(220,30,40,255)); d.rectangle((0,0,512,44),fill=(30,60,120,255)); d.text((14,22),'道玄坂下 300m',font=F(28,700),fill=(255,255,255,255),anchor='lm'); put('navi',T,1536,1320)
T=Image.new('RGBA',(1024,102),(0,0,0,0)); d=ImageDraw.Draw(T); ct(d,512,50,'東都バス  TOTO BUS',F(76,800),(250,250,250,255)); put('busname',T,0,1540)
T=Image.new('RGBA',(512,384),(0,0,0,0)); d=ImageDraw.Draw(T); [ct(d,256,24+i*48,t,F(46,800),(255,255,255,255),14 if len(t)<8 else 6) for i,t in enumerate(['PRIUS','ALPHARD','N-BOX','HIACE','CROWN','JPN TAXI','ELF','ERGA'])]
T=T.resize((512,384)); 
# stretch every word to the full cell width so that one quad size fits all
for i in range(8): c=T.crop((0,i*48,512,i*48+48)); b=c.getbbox(); T.paste(Image.new('RGBA',(512,48)),(0,i*48)); T.paste(c.crop((b[0],b[1],b[2],b[3])).resize((500,40)),(6,i*48+4)) 
put('deco',T,0,1650)
A.save(S+'cars/out/atlas.png'); json.dump(UV,open(S+'cars/out/atlas.json','w')); print({k:[round(x,3) for x in v] for k,v in UV.items()})
