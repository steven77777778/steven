# painted plaster and dyed cloth: keep the relief of the scan, drop its own colour (mean -> .7 linear)
from PIL import Image; import numpy as np; S='/tmp/claude-0/s/339932951451/scratchpad/shop/tex/'
C={'white_plaster_02':.22,'ceiling_interior':.3,'floor_tiles_06':.3,'fabric_leather_02':.8,'velour_velvet':.8,'cotton_jersey':.9,'knitted_fleece':1.,'poly_wool_herringbone':1.,'gingham_check':1.1,'floral_jacquard':1.2,'caban':1.,'denim_fabric':.9,'terry_cloth':.9}
for n,c in C.items():
    a=(np.asarray(Image.open(S+n+'_diff.jpg').convert('RGB'))/255.)**2.2; l=a@[.21,.72,.07]; l=l/l.mean(); o=np.clip((1+(l-1)*c)*.7,0,1); Image.fromarray((o**(1/2.2)*255+.5).astype('u1')).convert('RGB').save(S+n+'_n.jpg',quality=93)
