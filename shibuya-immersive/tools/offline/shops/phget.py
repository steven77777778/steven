import sys,json,os,urllib.parse,concurrent.futures as cf,subprocess
O=sys.argv[1]; R=sys.argv[2]; B='https://dl.polyhaven.org/file/ph-assets/Models'
def get(u,f):
    if os.path.exists(f) and os.path.getsize(f)>0: return True
    os.makedirs(os.path.dirname(f),exist_ok=True); return subprocess.run(['curl','-sf','--retry','3','-o',f,u]).returncode==0
def one(n):
    d=f'{O}/{n}'; g=f'{d}/{n}_{R}.gltf'
    if not get(f'{B}/gltf/{R}/{n}/{n}_{R}.gltf',g): return n+' FAIL gltf'
    j=json.load(open(g)); bad=[]
    for b in j.get('buffers',[]):
        u=b['uri']; p=os.path.normpath(u)
        if p.startswith('..') or os.path.isabs(p): return n+' bad path'
        if not get(f'{B}/gltf/8k/{n}/{os.path.basename(u)}',f'{d}/{p}') and not get(f'{B}/gltf/{R}/{n}/{u}',f'{d}/{p}'): bad.append(u)
    for im in j.get('images',[]):
        u=im['uri']; p=os.path.normpath(u)
        if p.startswith('..') or os.path.isabs(p): return n+' bad path'
        if not get(f'{B}/jpg/{R}/{n}/{os.path.basename(u)}',f'{d}/{p}'): bad.append(u)
    return n+(' missing '+','.join(bad) if bad else '')
with cf.ThreadPoolExecutor(10) as ex:
    r=[x for x in ex.map(one,open(sys.argv[3]).read().split())]
print('ok',sum(1 for x in r if ' ' not in x)); print([x for x in r if ' ' in x])
