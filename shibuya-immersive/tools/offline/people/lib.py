import numpy as np, cv2
from numba import njit
from scipy import ndimage as nd
cv2.setNumThreads(1)
S='/tmp/claude-0/s/339932951451/scratchpad/'
@njit(cache=True)
def _ras(uv,at,R,out,msk):
    for t in range(uv.shape[0]):
        x0,y0=uv[t,0,0]*R-.5,uv[t,0,1]*R-.5; x1,y1=uv[t,1,0]*R-.5,uv[t,1,1]*R-.5; x2,y2=uv[t,2,0]*R-.5,uv[t,2,1]*R-.5
        d=(y1-y2)*(x0-x2)+(x2-x1)*(y0-y2)
        if abs(d)<1e-9: continue
        a=max(0,int(np.ceil(min(x0,x1,x2)-.01))); b=min(R-1,int(np.floor(max(x0,x1,x2)+.01))); c=max(0,int(np.ceil(min(y0,y1,y2)-.01))); e=min(R-1,int(np.floor(max(y0,y1,y2)+.01)))
        for y in range(c,e+1):
            for x in range(a,b+1):
                l0=((y1-y2)*(x-x2)+(x2-x1)*(y-y2))/d; l1=((y2-y0)*(x-x2)+(x0-x2)*(y-y2))/d; l2=1-l0-l1
                if l0>=-.002 and l1>=-.002 and l2>=-.002:
                    msk[y,x]=1
                    for k in range(at.shape[2]): out[y,x,k]=l0*at[t,0,k]+l1*at[t,1,k]+l2*at[t,2,k]
def ras(uv,at,R):
    "uv in image space (v down), attributes per corner -> dense map filled outwards"
    at=np.asarray(at,np.float64); out=np.zeros((R,R,at.shape[2])); m=np.zeros((R,R),np.uint8); _ras(np.asarray(uv,np.float64),at,R,out,m); return out,m>0
def fill(img,m):
    if m.all(): return img
    i=nd.distance_transform_edt(~m,return_distances=False,return_indices=True); return img[tuple(i)]
def samp(img,uv):
    "bilinear lookup, uv (n,2) in image space"
    R=img.shape[0]; x=np.clip(uv[:,0]*R-.5,0,R-1.001); y=np.clip(uv[:,1]*img.shape[0]-.5,0,R-1.001); i=x.astype(int); j=y.astype(int); a=(x-i)[:,None]; b=(y-j)[:,None]; g=img.reshape(R,R,-1)
    return (g[j,i]*(1-a)+g[j,i+1]*a)*(1-b)+(g[j+1,i]*(1-a)+g[j+1,i+1]*a)*b
def lab(rgb8): return cv2.cvtColor(rgb8.astype(np.float32)/255.,cv2.COLOR_RGB2LAB)
def rgb(l): return (np.clip(cv2.cvtColor(l.astype(np.float32),cv2.COLOR_LAB2RGB),0,1)*255+.5).astype(np.uint8)
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def blur(x,s): return cv2.GaussianBlur(x.astype(np.float32),(0,0),s)
def load(p,R=2048,mode=cv2.IMREAD_UNCHANGED):
    i=cv2.imread(p,mode); i=cv2.cvtColor(i,cv2.COLOR_BGRA2RGBA if i.shape[2]==4 else cv2.COLOR_BGR2RGB); return i if i.shape[0]==R else cv2.resize(i,(R,R),interpolation=cv2.INTER_AREA)
