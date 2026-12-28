# fictional Japanese packaging: 7 sheets of 2048 px. sets.json gives sheet, origin, cell and grid of every family
import json,math,random,sys,colorsys; from PIL import Image,ImageDraw,ImageFont,ImageFilter,ImageChops; import numpy as np
S='/tmp/claude-0/s/339932951451/scratchpad/'; J=S+'font/jp/'; Z=2048; cache={}
FN=dict(noto='NotoSansJP',dela='DelaGothicOne-Regular',yusei='YuseiMagic-Regular',maru='ZenMaruGothic-Black',min='ShipporiMincho-ExtraBold',mplus='MPLUSRounded1c-ExtraBold',reggae='ReggaeOne-Regular',potta='PottaOne-Regular',bebas='BebasNeue-Regular',play='PlayfairDisplay',paci='Pacifico-Regular',kaisei='KaiseiDecol-Bold',pop='Poppins-Bold',osw='Oswald')
def F(n,s,w=700):
    k=(n,int(s),w)
    if k not in cache:
        f=ImageFont.truetype(J+FN[n]+'.ttf',max(6,int(s)))
        if n in('noto','play','osw'): f.set_variation_by_axes([w])
        cache[k]=f
    return cache[k]
R=random.Random(11); hsv=lambda h,s,v:tuple(int(255*c) for c in colorsys.hsv_to_rgb(h%1,s,v)); W=(255,255,255); K=(24,22,24)
def grad(w,h,a,b,ang=90):
    y,x=np.mgrid[0:h,0:w]; t=(x/w*math.cos(math.radians(ang))+y/h*math.sin(math.radians(ang))); t=(t-t.min())/(np.ptp(t)+1e-6); return Image.fromarray((np.array(a)[None,None]*(1-t[...,None])+np.array(b)[None,None]*t[...,None]).astype('u1')).convert('RGB')
def fit(d,t,n,w,s,wt=700):
    while s>8 and d.textlength(t,font=F(n,s,wt))>w: s-=2
    return F(n,s,wt)
def txt(im,x,y,t,n,s,c,w=None,st=0,sc=W,rot=0,wt=700,anchor='mm',vert=False):
    if vert:
        d=ImageDraw.Draw(im); f=F(n,s,wt); H=len(t)*s*1.04; y0=y-H/2+s/2
        for i,q in enumerate(t): d.text((x,y0+i*s*1.04),q,font=f,fill=c,anchor='mm',stroke_width=st,stroke_fill=sc)
        return
    d=ImageDraw.Draw(im); f=fit(d,t,n,w or 9999,s,wt)
    if rot:
        L=Image.new('RGBA',im.size,(0,0,0,0)); ImageDraw.Draw(L).text((x,y),t,font=f,fill=c,anchor=anchor,stroke_width=st,stroke_fill=sc); L=L.rotate(rot,center=(x,y),resample=Image.BICUBIC); im.paste(L,(0,0),L)
    else: d.text((x,y),t,font=f,fill=c,anchor=anchor,stroke_width=st,stroke_fill=sc)
def blob(im,x,y,r,c,n=1,sq=.7,hl=True,rr=R):
    s=3; L=Image.new('RGBA',(im.width*s,im.height*s),(0,0,0,0)); d=ImageDraw.Draw(L)
    for i in range(n):
        a=rr.random()*6.28; q=r*(.55 if n>1 else 0)*rr.random()**.5*1.6; X=(x+math.cos(a)*q)*s; Y=(y+math.sin(a)*q*.6)*s; R1=r*(.5+.25*rr.random() if n>1 else 1)*s; k=.8+.3*rr.random(); col=tuple(min(255,int(v*k)) for v in c); ro=rr.random()*180
        e=Image.new('RGBA',(int(R1*2.4),int(R1*2.4)),(0,0,0,0)); g=ImageDraw.Draw(e); m=R1*1.2; g.ellipse((m-R1,m-R1*sq+R1*.08,m+R1,m+R1*sq+R1*.08),fill=(0,0,0,70)); g.ellipse((m-R1,m-R1*sq,m+R1,m+R1*sq),fill=tuple(int(v*.78) for v in col)+(255,)); g.ellipse((m-R1*.93,m-R1*sq*.95,m+R1*.9,m+R1*sq*.82),fill=col+(255,)); hl and g.ellipse((m-R1*.6,m-R1*sq*.7,m-R1*.05,m-R1*sq*.3),fill=(255,255,255,70)); e=e.rotate(ro if n>1 else 0,resample=Image.BICUBIC); L.alpha_composite(e,(max(0,int(X-e.width/2)),max(0,int(Y-e.height/2))))
    L=L.resize(im.size,Image.LANCZOS); im.paste(L,(0,0),L)
def burst(im,x,y,r,c,t,tc=W,n=14,s=None,fn='dela'):
    p=[(x+math.cos(i*math.pi/n)*r*(1 if i%2 else .82),y+math.sin(i*math.pi/n)*r*(1 if i%2 else .82)) for i in range(2*n)]; ImageDraw.Draw(im).polygon(p,fill=c); txt(im,x,y,t,fn,s or r*.7,tc,r*1.6)
SH=[Image.new('RGB',(Z,Z),(200,200,200)) for _ in range(7)]; SET={}
def grid(name,sh,x,y,cw,ch,cols,rows,draw):
    SET[name]=[sh,x/Z,y/Z,cw/Z,ch/Z,cols,cols*rows]
    for i in range(cols*rows): im=draw(i,cw,ch); assert im.size==(cw,ch),(name,im.size); SH[sh].paste(im,(x+(i%cols)*cw,y+(i//cols)*ch))
# --- snack bags
SN='ポテト丸 うすしお,ポテト丸 のりしお,ポテト丸 コンソメ,えびせん屋,チーズ日和,カリッ梅,わさび豆,柿の種,チョコの丘,もちあられ,黒糖かりん,コーン山,ピザチップ,明太ポテト,塩バター,激辛 ハバネ,さつまいも,ナッツ便り,グミ果実 ぶどう,グミ果実 もも,ソーダ飴,はちみつのど飴,いか天,するめ足,おにぎり煎,醤油せんべい,バウム,クッキー缶,抹茶ラテ菓子,マシュマロ雲,ドーナツ輪,たこ焼き味,お好み焼き味,枝豆チップ,野菜スティック,ごぼうチップ,バナナチップ,玄米フレーク,ココア球,きなこ棒,金平糖,ラムネ玉,焼き海苔,ふりかけ 鮭,ふりかけ おかか,茶漬け,春雨スープ,味噌汁'.split(',')
def bag(i,w,h):
    r=random.Random(100+i); t=SN[i%len(SN)]; hu=r.random(); dark=r.random()<.28; a=hsv(hu,.85,.95 if not dark else .3); b=hsv(hu+.06,.95,.72 if not dark else .12); im=grad(w,h,a,b,r.choice([60,90,120])); d=ImageDraw.Draw(im)
    if r.random()<.5: [d.polygon([(w/2,h*.62),(w/2+w*1.4*math.cos(q),h*.62+w*1.4*math.sin(q)),(w/2+w*1.4*math.cos(q+.12),h*.62+w*1.4*math.sin(q+.12))],fill=tuple(min(255,v+26) for v in a)) for q in np.arange(0,6.28,.24)]
    fc=r.choice([(246,198,92),(236,170,70),(250,214,120),(190,110,50),(120,66,36),(250,150,160),(150,200,90)]); blob(im,w*.5,h*.7,w*.3,fc,r.randint(6,11),.72,rr=r)
    d.rectangle((0,0,w,h*.045),fill=tuple(int(v*.75) for v in b)); d.rectangle((0,h*.955,w,h),fill=tuple(int(v*.75) for v in b)); [d.line((x,0,x,h*.045),fill=a) for x in range(0,w,5)]; [d.line((x,h*.955,x,h),fill=a) for x in range(0,w,5)]
    p=t.split(' '); fn=r.choice(['dela','potta','reggae','maru','mplus']); tc=W if r.random()<.7 or dark else (252,232,40); sc=(200,20,30) if hu>.1 and hu<.6 and r.random()<.4 else K; txt(im,w/2,h*.27,p[0],fn,w*.27,tc,w*.88,5,sc,r.choice([0,6,-5])); len(p)>1 and txt(im,w/2,h*.44,p[1],fn,w*.15,W,w*.8,3,hsv(hu+.5,.8,.5))
    txt(im,w/2,h*.105,r.choice(['SHIBUYA SNACK','まるひら製菓','KOTOBUKI FOODS','ひだまり製菓','NIKONIKO']),'noto',w*.062,W,w*.8,wt=800); burst(im,w*.83,h*.86,w*.13,(214,20,34),r.choice(['新','増量','旨','10%']),(255,240,90)); txt(im,w*.22,h*.92,r.choice(['60g','85g','72g','110g']),'noto',w*.07,W,wt=700); return im
grid('bag',0,0,0,256,341,8,6,bag)
# --- cartons: front 62 %, side 38 %
BX='うるおい肌水,薬用リップ,目薬クール,頭痛薬EX,胃腸薬,ビタミンC,絆創膏,カイロ,歯みがき粉,入浴剤 ゆず,入浴剤 ひのき,シャンプー,髪色もどし,マスク 30枚,コンタクト液,虫よけ,湿布薬,かぜ薬,のど飴,栄養バー,プロテイン,青汁,コラーゲン,鉄分,洗顔石鹸,日焼け止め,乳液,美容液,香り袋,ティーバッグ,緑茶,紅茶,珈琲豆,チョコ棒,キャラメル,クラッカー,ガム ミント,ガム グレープ,パイの葉,ビスケット,電池 単3,電球LED,カレー中辛,シチュー,カレー甘口,パスタソース,にゅうめん,わかめ,石けん,香水 No.7,口紅 ROSE,アイシャドウ,ファンデ,マスカラ,ネイル,化粧水,クリーム,育毛剤,歯ブラシ,綿棒,ハンド膏,染毛剤,薬用風呂,救急箱'.split(',')
def box(i,w,h):
    r=random.Random(300+i); t=BX[i%len(BX)]; hu=r.random(); k=r.random(); im=Image.new('RGB',(w,h),W); d=ImageDraw.Draw(im); f=int(w*.62)
    if k<.4: a=(250,250,248); b=hsv(hu,.85,.8); d.rectangle((0,0,w,h),fill=a); d.rectangle((0,int(h*.62),w,h),fill=b); d.ellipse((-f*.2,h*.5,f*1.2,h*.8),fill=b); tc=b; c2=W
    elif k<.75: a=hsv(hu,.8,.85); b=hsv(hu+.05,.9,.55); im.paste(grad(w,h,a,b,70)); d=ImageDraw.Draw(im); tc=W; c2=W
    else: a=(22,22,26); d.rectangle((0,0,w,h),fill=a); d.rectangle((6,6,f-7,h-7),outline=(200,168,92),width=2); tc=(222,190,110); c2=(222,190,110)
    fn=r.choice(['noto','min','maru','mplus','kaisei','dela']); p=t.split(' ')
    if len(p[0])<=5 and r.random()<.45: txt(im,f*.5,h*.44,p[0],fn,h*.135,tc,vert=True)
    else: txt(im,f*.5,h*.33,p[0],fn,f*.3,tc,f*.88); txt(im,f*.5,h*.5,p[1] if len(p)>1 else r.choice(['EX','plus','PREMIUM','DX','α','NEO']),'pop' if len(p)<2 else fn,f*.13,tc,f*.8)
    r.random()<.6 and blob(im,f*.5,h*.76,f*.17,hsv(hu+.12,.5,1),3,.8,rr=r); txt(im,f*.5,h*.93,r.choice(['30錠','100ml','12包','8枚入','内容量 60g','第2類医薬品','医薬部外品']),'noto',f*.085,c2,f*.8); txt(im,f*.5,h*.07,r.choice(['HIDAMARI','三千堂','MIYABI','Lumière','KENKO LAB','TOKYO CARE']),'pop' if k>.4 else 'noto',f*.09,tc,f*.8)
    d=ImageDraw.Draw(im); d.line((f,0,f,h),fill=tuple(int(v*.7) for v in im.getpixel((f+4,h//2)))); txt(im,(f+w)/2,h*.26,p[0],'noto',(w-f)*.17,tc,(w-f)*.86); [d.line((f+10,h*(.4+.035*j),w-10-r.random()*20,h*(.4+.035*j)),fill=tuple((q+u)//2 for q,u in zip(tc,im.getpixel((f+3,int(h*.45)))))) for j in range(8)]; d.rectangle((f+14,h*.8,w-14,h*.93),fill=W); [d.line((x,h*.815,x,h*.9),fill=K,width=r.choice([1,2])) for x in range(f+18,w-18,4)]; return im
grid('box',1,0,0,256,256,8,8,box)
# --- drink labels wrap round the bottle: the face is in the middle of the strip
PT='お茶 若葉,濃い緑茶,麦茶 香,ほうじ茶,烏龍茶,紅茶 LEMON,紅茶 MILK,天然水 富士,天然水 南アルプス,炭酸水,サイダー,コーラ,グレープ炭酸,オレンジ100,りんご100,白桃ウォーター,乳酸菌 WATER,スポーツ V,レモンC,カフェオレ,ブラック珈琲,微糖珈琲,メロンソーダ,ジンジャー,ジャスミン茶,黒豆茶,トマト野菜,青汁グリーン,抹茶ラテ,みかん水,梅ソーダ,エナジー RUSH'.split(',')
def pet(i,w,h):
    r=random.Random(500+i); t=PT[i%len(PT)]; tea='茶' in t; hu=.27+r.random()*.12 if tea else (.55+r.random()*.06 if '水' in t or 'V' in t else r.random()); a=hsv(hu,.85,.62 if tea else .9); b=hsv(hu+.05,.9,.36 if tea else .7); im=grad(w,h,a,b,90); d=ImageDraw.Draw(im)
    if '水' in t: im=grad(w,h,(236,246,252),(150,206,240),90); d=ImageDraw.Draw(im); [d.polygon([(x,h),(x+w*.13,h*.45),(x+w*.26,h)],fill=(90,150,205)) for x in range(-40,w,int(w*.2))]; [d.polygon([(x+w*.09,h*.6),(x+w*.13,h*.45),(x+w*.17,h*.6)],fill=W) for x in range(-40,w,int(w*.2))]
    for cx in(w*.5,0,w):
        if tea and r.random()<2: d.rounded_rectangle((cx-w*.09,h*.04,cx+w*.09,h*.96),8,fill=(250,250,244)); txt(im,cx,h*.5,t.split(' ')[0],'min',h*.19,(20,60,34),vert=True)
        else: n=t.split(' '); dk='水' in t; txt(im,cx,h*.4,n[0],'dela' if not dk else 'min',h*.3,W if not dk else (16,60,120),w*.42,5 if not dk else 0,K); len(n)>1 and txt(im,cx,h*.72,n[1],'pop' if n[1].isascii() else 'maru',h*.17,(255,236,80) if not dk else (16,60,120),w*.4)
    for cx in(w*.25,w*.75): d.rectangle((cx-w*.05,h*.2,cx+w*.05,h*.85),fill=tuple(min(255,q+20) for q in b)); [d.line((cx-w*.04,h*(.26+.06*j),cx+w*.035-r.random()*10,h*(.26+.06*j)),fill=W) for j in range(9)]
    return im
grid('pet',2,0,0,512,256,4,8,pet)
CN='東京麦酒,東京麦酒 黒,一番泡,ゴールド麦,チューハイ 檸檬,チューハイ 桃,チューハイ 葡萄,ハイボール,珈琲 微糖,珈琲 黒,カフェオレ,コーンスープ,おしるこ,コーラ ZERO,サイダー,RUSH ENERGY'.split(',')
def can(i,w,h):
    r=random.Random(700+i); t=CN[i].split(' '); c=[((236,236,230),(190,150,60)),((30,26,26),(196,160,80)),((250,250,250),(200,30,40)),((214,176,70),(140,96,24)),((250,240,120),(120,190,60)),((255,200,200),(240,120,140)),((170,110,200),(90,40,140)),((240,240,236),(200,160,60)),((30,50,110),(16,24,60)),((24,22,22),(60,50,44)),((214,180,140),(130,84,50)),((255,214,70),(240,150,30)),((120,30,40),(70,14,24)),((30,30,32),(180,16,24)),((90,190,235),(30,110,190)),((20,24,30),(80,220,40))][i]; im=grad(w,h,*c,90); d=ImageDraw.Draw(im); dk=sum(c[0])<380
    for cx in(w*.5,0,w): d.ellipse((cx-w*.13,h*.16,cx+w*.13,h*.7),outline=c[1] if not dk else (220,190,110),width=5,fill=c[0]); txt(im,cx,h*.42,t[0],r.choice(['min','dela','kaisei']) if not t[0].isascii() else 'bebas',h*.24,K if not dk else W,w*.23); txt(im,cx,h*.82,t[1] if len(t)>1 else ('DRAFT BEER' if i<4 else ['SOUR','SOUR','SOUR','HIGHBALL','COFFEE','COFFEE','MILK','HOT','HOT','SODA','SODA','ENERGY'][i-4]),'pop' if len(t)<2 or t[1].isascii() else 'maru',h*.12,W if dk or i in(0,3) else (190,30,40),w*.4,3,K if not dk else (60,40,20))
    return im
grid('can',3,0,0,512,256,4,4,can)
CP='醤油ラーメン,味噌ラーメン,豚骨ラーメン,塩ラーメン,きつねうどん,天ぷらそば,カレーうどん,担々麺,焼そば ソース,シーフード麺,激辛 地獄麺,ワンタン麺,鶏だし中華,背脂ちゃっちゃ,トマト麺,春雨スープ'.split(',')
def cup(i,w,h):
    r=random.Random(800+i); t=CP[i].split(' '); hu=[.02,.08,.12,.5,.1,.33,.13,.0,.05,.55,.99,.14,.11,.06,.98,.3][i]; im=grad(w,h,hsv(hu,.9,.86),hsv(hu,.95,.5),90); d=ImageDraw.Draw(im); d.rectangle((0,0,w,h*.1),fill=(250,236,190)); d.rectangle((0,h*.9,w,h),fill=(250,236,190)); [d.rectangle((x,h*.02,x+10,h*.08),outline=(180,30,30),width=2) for x in range(0,w,16)]
    for cx in(w*.5,0,w): blob(im,cx,h*.68,h*.22,(240,200,120),1,.55); blob(im,cx,h*.66,h*.17,(226,150,60),4,.6,rr=r); txt(im,cx,h*.32,t[0],r.choice(['reggae','dela','potta','yusei']),h*.28,W,w*.42,5,K)
    return im
grid('cup',3,0,1024,512,256,4,4,cup)
# --- magazines / books: cover 82 %, spine 18 %
MG='渋谷WALK,週刊街歩き,音楽旬報,映画の友,鉄道ジャーナル,旅のしおり,おうちごはん,MEN\'S STYLE,HARETOKE,LILAC,週刊まんが王,月刊少年V,科学と生活,猫びより,CAR LIFE,珈琲時間,建築知識,写真世界,数独100,ゲーム通信,FOOT BALL,登山入門,東京ラーメン,KNIT BOOK'.split(',')
sg=Image.open(S+'proj/src/assets/signs.webp').convert('RGB'); SIG=json.load(open(S+'proj/sculta/data/signs.json')); PO=[s for s in SIG if s['cat']=='P']; ph=[sg.crop((s['x']+8,s['y']+8,s['x']+s['w']-8,s['y']+int(s['h']*.76))) for s in PO]; full=[sg.crop((s['x']+2,s['y']+2,s['x']+s['w']-2,s['y']+s['h']-2)) for s in PO]
def cover(im,w,h,src,r): a=max(w/src.width,h/src.height); q=src.resize((int(src.width*a)+1,int(src.height*a)+1),Image.LANCZOS); q=q.crop(((q.width-w)//2,0,(q.width-w)//2+w,h)); im.paste(q,(0,0))
def mag(i,w,h):
    r=random.Random(900+i); im=Image.new('RGB',(w,h),W); f=int(w*.82); t=MG[i%24]; hu=r.random(); c=hsv(hu,.8,.85)
    if i<24: s=ph[i%len(ph)]; cover(im,f,h,s,r); im=ImageChops.multiply(im,Image.new('RGB',(w,h),hsv(hu,.12+.2*(i>=10),1))); txt(im,f/2,h*.1,t,r.choice(['bebas','dela','play','noto']) if t.isascii() else r.choice(['dela','noto','min','maru']),h*.15,W if r.random()<.7 else c,f*.94,3,K,wt=900); [txt(im,6 if j%2 else f-6,h*(.45+.13*j),r.choice(['大特集 東京の夜','春の新作 120選','完全保存版','人気店ランキング','最新レビュー','付録つき','巻頭インタビュー']),'noto',h*.05,W,f*.6,2,K,anchor='lm' if j%2 else 'rm',wt=800) for j in range(4)]
    else:
        k=r.random(); a=hsv(hu,.35 if k<.5 else .75,.92 if k<.5 else .6); im.paste(a,(0,0,w,h)); d=ImageDraw.Draw(im); tc=K if k<.5 else W; [d.ellipse((r.randint(0,f),r.randint(int(h*.4),h),r.randint(0,f)+60,r.randint(int(h*.4),h)+60),fill=hsv(hu+r.random()*.3,.6,.9)) if 0 else d.regular_polygon((r.randint(20,f-20),r.randint(int(h*.45),h-20),r.randint(12,46)),r.choice([3,4,6,40]),r.randint(0,90),fill=hsv(hu+r.random()*.35,.55,.9)) for _ in range(r.randint(2,8))]; txt(im,f/2,h*.2,r.choice(['雨の渋谷','猫と珈琲','夜を歩く','透明な街','はじめての投資','考える力','静かな生活','東京百景','朝の読書','星を編む','時間の値段','余白の技術','ことばの庭','海辺のまち','小さな習慣']),r.choice(['min','kaisei','noto']),h*.12,tc,f*.88); txt(im,f/2,h*.36,r.choice(['佐藤 遥','中村 蓮','高橋 澪','小林 樹','山本 栞']),'min',h*.05,tc)
    d=ImageDraw.Draw(im); d.rectangle((f,0,w,h),fill=c if i<24 else a); txt(im,(f+w)/2,h*.45,t[:7] if i<24 else '東京文庫','noto',(w-f)*.6,W if i<24 or k>=.5 else K,vert=True); return im
grid('mag',4,0,0,256,341,8,6,mag)
def lp(i,w,h):
    r=random.Random(1100+i); hu=r.random(); k=i%5; im=grad(w,h,hsv(hu,.7,.9),hsv(hu+.2,.8,.3),r.randint(0,180)); d=ImageDraw.Draw(im)
    if k==0: s=ph[(i*3)%len(ph)]; cover(im,w,h,s,r)
    elif k==1: [d.ellipse((w/2-q,h/2-q,w/2+q,h/2+q),fill=hsv(hu+q/400,.7,.9 if (q//14)%2 else .2)) for q in range(110,5,-14)]
    elif k==2: [d.rectangle((0,y,w,y+9),fill=hsv(hu+y/500,.8,.95)) for y in range(20,h-60,18)]
    elif k==3: d.rectangle((0,0,w,h),fill=(236,230,216)); d.ellipse((60,50,196,186),fill=hsv(hu,.8,.8)); d.rectangle((60,118,196,186),fill=(236,230,216))
    nm=r.choice(['CITY NIGHTS','夜光列車','Tokyo Drive','青い午後','MIDNIGHT 109','Neon Rain','遠い夏','SHIBUYA GROOVE','月と電話','Plastic Heart']); txt(im,w/2,h*.86,nm,r.choice(['bebas','play','paci'] if nm.isascii() else ['min','kaisei','dela']),h*.13,W,w*.92,3,K); return im
grid('lp',5,0,0,256,256,8,4,lp)
def pos(i,w,h):
    if i<10: q=full[i%len(full)]; return q.resize((w,h),Image.LANCZOS)
    r=random.Random(1300+i); T=[('本日のおすすめ',(250,246,232),(150,20,20)),('生ビール 399円',(20,60,140),(255,230,60)),('春の新作',(250,214,224),(190,40,90)),('スマホ 1円〜',(20,110,230),W),('SALE',(214,16,34),W),('チャンス到来 7億円',(250,210,30),(200,20,30))][i-10]; im=Image.new('RGB',(w,h),T[1]); txt(im,w/2,h*.3,T[0].split(' ')[0],'dela',h*.17,T[2],w*.9); len(T[0].split(' '))>1 and txt(im,w/2,h*.6,T[0].split(' ')[1],'dela',h*.24,T[2],w*.9); txt(im,w/2,h*.87,'期間限定・数量限定','noto',h*.05,T[2],wt=800); blob(im,w*.5,h*.6,h*.0+1,W); return im
grid('pos',5,0,1024,256,341,8,2,pos)
# --- named pieces
NM={}; cur=[0,0,0]
def piece(name,sh,x,y,im): SH[sh].paste(im,(x,y)); NM[name]=[sh,(x+1)/Z,(y+1)/Z,(im.width-2)/Z,(im.height-2)/Z]
def board(w,h,bg,items,tc,fn='noto',title=None,pc=None,cols=1,photo=None):
    im=Image.new('RGB',(w,h),bg); d=ImageDraw.Draw(im); y0=0
    if title: y0=int(h*.2); d.rectangle((0,0,w,y0),fill=tuple(int(v*.8) for v in bg)); txt(im,w/2,y0/2,title,'dela',y0*.6,tc,w*.9)
    n=math.ceil(len(items)/cols); rh=(h-y0)/n
    for i,(t,p) in enumerate(items):
        cx=(i//n)*w/cols; y=y0+(i%n+.5)*rh; off=rh*1.3 if photo else 0
        if photo: blob(im,cx+rh*.8,y,rh*.42,photo[i%len(photo)],1,.62); blob(im,cx+rh*.8,y-rh*.04,rh*.28,tuple(int(v*.8) for v in photo[(i+1)%len(photo)]),4,.6)
        if photo: txt(im,cx+off+rh*.35,y-rh*.18,t,fn,min(rh*.36,44),tc,w/cols-off-rh*.5,anchor='lm',wt=800); txt(im,cx+off+rh*.35,y+rh*.22,p,fn,min(rh*.32,40),pc or tc,anchor='lm',wt=800); continue
        txt(im,cx+off+rh*.3,y,t,fn,min(rh*.55,44),tc,w/cols*.62-off*.5,anchor='lm',wt=800); txt(im,cx+w/cols-rh*.3,y,p,fn,min(rh*.5,40),pc or tc,anchor='rm',wt=800)
    return im
Y=0
menus={'m_ramen':((250,240,214),[('醤油らーめん','850円'),('味噌らーめん','900円'),('豚骨らーめん','880円'),('特製全部のせ','1200円'),('半ちゃん','350円'),('焼餃子','390円')],(140,16,16),'一番星 らーめん',[(236,170,80),(200,120,50),(246,226,190)]),'m_cafe':((36,30,27),[('ブレンド','480'),('カフェラテ','560'),('アメリカーノ','460'),('抹茶ラテ','620'),('チーズケーキ','580'),('クロワッサン','320')],(240,226,200),'COFFEE MENU',None),'m_don':((232,96,20),[('牛丼 並','430円'),('牛丼 大盛','580円'),('カレー','490円'),('親子丼','550円'),('味噌汁','90円'),('サラダ','150円')],W,'定食・丼',[(150,90,50),(246,240,226),(230,180,60)]),'m_burger':((180,18,24),[('MONDO','690'),('CHEESE','740'),('AVOCADO','820'),('POTATO','320'),('SHAKE','380'),('SET','+350')],(255,240,210),'MONDO MENU',[(214,140,60),(120,70,36),(250,210,80)]),'m_izaka':((226,206,160),[('枝豆','290'),('刺身盛り','980'),('唐揚げ','480'),('だし巻き','420'),('冷奴','280'),('串五本','600')],(40,24,16),'本日のお品書き',None),'m_udon':((246,244,236),[('かけうどん','390円'),('釜玉','490円'),('カレー','590円'),('天ぷら盛','450円'),('ざる','420円'),('いなり','120円')],(26,40,86),'讃岐うどん 麦',[(246,236,206),(220,160,70)]),'m_sushi':((18,60,150),[('まぐろ','120円'),('サーモン','120円'),('えび','120円'),('いくら','240円'),('たまご','120円'),('うに','360円')],W,'一皿 120円〜',[(214,40,50),(246,140,80),(250,200,70)]),'m_crepe':((255,214,226),[('いちご生','580'),('チョコバナナ','520'),('キャラメル','550'),('抹茶あずき','560'),('タピオカ','480'),('ツナサラダ','540')],(170,40,90),'Mogu CREPE',[(250,226,170),(230,60,80)])}
for i,(n,a) in enumerate(menus.items()): im=board(1024,256,a[0],a[1],a[2],title=None,cols=3,photo=a[4]) ; piece(n,6,(i%2)*1024,(i//2)*256,im)
def noren(t,bg,fg,mark):
    im=Image.new('RGB',(512,256),bg); [txt(im,64+128*i,128,q,'yusei',104,fg) for i,q in enumerate(t[:4])]; d=ImageDraw.Draw(im); [d.line((128*i,20,128*i,256),fill=tuple(int(v*.45) for v in bg),width=3) for i in(1,2,3)]; return im
for i,(n,t,b,f) in enumerate([('n_ramen','らーめん',(176,20,24),W),('n_sushi','すしぐる',(20,40,96),W),('n_udon','手打饂飩',(244,240,226),(24,30,60)),('n_sake','大衆酒場',(30,34,64),(240,226,190)),('n_yaki','炭火焼鳥',(110,20,20),(246,226,180)),('n_ten','天婦羅江',(240,232,212),(90,40,20)),('n_gyoza','餃子一丁',(250,196,20),(150,16,16)),('n_curry','カレー場',(230,140,20),(70,30,10))]): piece(n,6,(i%4)*512,1024+(i//4)*256,noren(t,b,f,0))
# price rail: a metre of shelf edge with tags
im=Image.new('RGB',(1024,64),(244,244,240)); d=ImageDraw.Draw(im); r=random.Random(3)
for x in range(6,1010,86): y=r.random()<.25; d.rounded_rectangle((x,6,x+74,58),3,fill=(255,232,60) if y else W,outline=(170,170,170)); txt(im,x+44,37,str(r.choice([98,108,128,138,158,198,248,298,398])),'osw',32,(206,16,30),wt=700); [d.line((x+5,12+j*4,x+30+r.random()*30,12+j*4),fill=(90,90,90)) for j in range(2)]
piece('rail',6,0,1536,im)
im=grad(512,64,(226,30,40),(240,80,30),0); txt(im,256,32,'お買い得！ SPECIAL PRICE','dela',36,(255,240,90),490); piece('popA',6,1024,1536,im); im=grad(512,64,(20,110,60),(40,150,90),0); txt(im,256,32,'店長おすすめ ★ 人気商品','dela',36,W,490); piece('popB',6,1536,1536,im)
im=Image.new('RGB',(512,384),(16,22,34)); d=ImageDraw.Draw(im); d.rectangle((0,0,512,56),fill=(0,120,80)); txt(im,256,28,'お会計 CHECKOUT','noto',32,W); [ (txt(im,24,96+i*44,t,'noto',26,W,anchor='lm'),txt(im,488,96+i*44,p,'noto',26,W,anchor='rm')) for i,(t,p) in enumerate([('おにぎり 鮭','¥138'),('緑茶 500ml','¥108'),('ポテト丸','¥158')])]; d.rectangle((16,240,496,360),fill=(240,246,244)); txt(im,40,300,'合計','noto',40,K,anchor='lm'); txt(im,480,300,'¥404','osw',76,(200,20,30),anchor='rm'); piece('pos_s',6,0,1600,im)
def tick():
    im=Image.new('RGB',(512,384),(226,228,230)); d=ImageDraw.Draw(im); d.rectangle((0,0,512,60),fill=(190,20,24)); txt(im,256,30,'食券 TICKET','dela',34,W); r=random.Random(9)
    for i in range(20): x=16+(i%5)*98; y=74+(i//5)*74; d.rounded_rectangle((x,y,x+88,y+64),5,fill=r.choice([(255,250,240),(255,236,170),(255,214,200)]),outline=(120,120,120),width=2); blob(im,x+44,y+22,17,r.choice([(236,170,80),(200,120,50),(246,226,190)]),1,.6); txt(im,x+44,y+52,r.choice(['850','900','390','120','580']),'osw',20,(180,20,20))
    return im
piece('ticket',6,512,1600,tick())
def ufo(): im=grad(512,384,(255,60,150),(90,60,230),20); txt(im,256,80,'つかんで GET!','potta',72,(255,240,80),480,6,(90,10,90)); txt(im,256,170,'1PLAY 100円','dela',50,W,460,4,(90,10,90)); [ImageDraw.Draw(im).ellipse((40+i*90,250,100+i*90,310),fill=hsv(i/5,.7,1),outline=W,width=5) for i in range(5)]; return im
piece('ufo',6,1024,1600,ufo())
def scr(i):
    r=random.Random(40+i); im=grad(256,192,hsv(r.random(),.8,.9),hsv(r.random(),.9,.25),r.randint(0,180)); d=ImageDraw.Draw(im); [d.regular_polygon((r.randint(0,256),r.randint(0,192),r.randint(8,40)),r.choice([3,4,5,40]),r.randint(0,90),fill=hsv(r.random(),.7,1)) for _ in range(12)]; txt(im,128,96,['GAME START','♪ 夜光虫','1P 98200','BONUS!'][i],'dela' if i!=2 else 'bebas',40,W,240,4,K); return im
for i in range(4): piece(f'scr{i}',6,1536+(i%2)*256,1600+(i//2)*192,scr(i))
def phone(i): r=random.Random(60+i); im=grad(64,128,hsv(r.random(),.6,.95),hsv(r.random(),.8,.5),r.randint(20,160)); d=ImageDraw.Draw(im); txt(im,32,26,'10:09','noto',18,W,wt=300); [d.rounded_rectangle((7+(q%4)*13,64+(q//4)*14,17+(q%4)*13,74+(q//4)*14),3,fill=hsv(r.random(),.6,1)) for q in range(16)]; return im
for i in range(8): piece(f'ph{i}',6,i*64,1984-0 if 0 else 1984-64,phone(i).resize((64,128)))
# strips of handwritten specials
for i in range(8): im=Image.new('RGB',(64,128),[(250,244,224),(255,226,120),(250,200,190),(214,236,214)][i%4]); txt(im,32,64,['枝豆','冷奴','串焼','地酒','刺身','唐揚','熱燗','煮込'][i],'yusei',44,(30,20,16),vert=True); piece(f'tan{i}',6,512+i*64,1920,im)
im=Image.new('RGB',(512,64),(20,20,22)); txt(im,256,32,'いらっしゃいませ  WELCOME','noto',30,W); piece('welcome',6,1024,1984,im); im=Image.new('RGB',(512,64),(250,250,250)); d=ImageDraw.Draw(im); [d.line((x,8,x,56),fill=(180,180,184),width=2) for x in range(0,512,7)]; piece('receipt',6,1536,1984,im)
import os; os.makedirs(S+'shop/lab',exist_ok=True)
for i,s in enumerate(SH): s.save(S+f'shop/lab/{i}.png'); 
json.dump(dict(sets=SET,named=NM),open(S+'shop/lab/sets.json','w')); o=Image.new('RGB',(2100,1400))
for i,s in enumerate(SH[:6]): o.paste(s.resize((700,700),Image.LANCZOS),((i%3)*700,(i//3)*700))
o.save(S+'out/labels.png'); SH[6].resize((1400,1400),Image.LANCZOS).save(S+'out/labels6.png')
