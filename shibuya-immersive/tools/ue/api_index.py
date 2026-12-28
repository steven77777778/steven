"""Index of an Unreal Python stub (Intermediate/PythonStub/unreal.py of a project, or the unreal-stub package): classes, methods, properties.

    python tools/ue/api_index.py <unreal.py> <api.json>      for test_kit.py
"""
import re, ast, json, os, sys, time
SRC,OUT=sys.argv[1:3]
def build():
    t=open(SRC,encoding='utf-8-sig').read(); pos=[m.start() for m in re.finditer(r'^class \w+',t,re.M)]+[len(t)]; A={}
    for a,b in zip(pos,pos[1:]):
        src=t[a:b]; m=re.match(r'class (\w+)\(?([^)]*)\)?:',src); c=dict(bases=[x.strip().split('[')[0] for x in m[2].split(',') if x.strip()],methods={},props={},enum=[])
        c['props']=dict(re.findall(r'^\s+- ``(\w+)`` \(([^)]*(?:\([^)]*\))?[^)]*)\):',src,re.M)); c['enum']=re.findall(r'^    ([A-Z][A-Z0-9_]*): ',src,re.M)
        for d in re.finditer(r'^    def (\w+)\((.*?)\)(?: -> (.*?))?:\s*$',src,re.M):
            if d[1] in c['methods'] and d[1]!='__init__': continue
            args=[]; depth=0; cur=''
            for ch in d[2]:
                depth+=ch in '[('; depth-=ch in '])'
                if ch==',' and depth==0: args.append(cur.strip()); cur=''
                else: cur+=ch
            args+= [cur.strip()] if cur.strip() else []
            c['methods'][d[1]]=dict(args=[[re.match(r'\*{0,2}\w+',x)[0],'=' in x,(re.search(r': ([^=]+)',x) or [0,''])[1].strip()] for x in args if x not in('self','cls')],ret=(d[3] or '').strip(),cls=args[:1]==['cls'])
        A[m[1]]=c
    json.dump(A,open(OUT,'w')); return A
if __name__=='__main__': print(len(build()),'classes')
