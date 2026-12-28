import sys,glob,os
from PIL import Image
from concurrent.futures import ProcessPoolExecutor
R='/home/user/microsoft/microsoft-rocketbox/Assets/Avatars/'
def f(n):
    d=glob.glob(R+'*/'+n+'/Textures')[0]
    for p in sorted(glob.glob(d+'/*.tga')):
        b=os.path.basename(p).lower(); kind='body' if 'body' in b else 'head' if 'head' in b else 'opacity'; m='normal' if 'normal' in b else 'specular' if 'specular' in b else 'color'
        im=Image.open(p); im=im.convert('RGBA' if kind=='opacity' and m=='color' else 'RGB'); o=f'/tmp/claude-0/s/339932951451/scratchpad/ppl/tex/{n}_{kind}_{m}.png'
        if not os.path.exists(o): im.save(o,compress_level=1)
    return n+' '+' '.join(sorted(os.path.basename(p) for p in glob.glob(d+'/*.tga')))
if __name__=='__main__':
    L=[os.path.basename(p)[:-4] for p in sorted(glob.glob('/tmp/claude-0/s/339932951451/scratchpad/ppl/raw/*.npz'))]
    with ProcessPoolExecutor(4) as e:
        for r in e.map(f,L): print(r)
    c=230; W=10; H=(len(L)+W-1)//W; s=Image.new('RGB',(W*c,H*c*2)); 
    for i,n in enumerate(L):
        for j,k in enumerate(('head','body')): s.paste(Image.open(f'/tmp/claude-0/s/339932951451/scratchpad/ppl/tex/{n}_{k}_color.png').resize((c-2,c-2),Image.LANCZOS),((i%W)*c,(i//W*2+j)*c))
    s.save('/tmp/claude-0/s/339932951451/scratchpad/out/ptex.jpg',quality=88); print(list(enumerate(L)))
