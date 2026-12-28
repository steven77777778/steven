import sys; sys.path.insert(0,'/tmp/claude-0/s/339932951451/scratchpad/shop'); import protos as pr, kit; pr.build(); import shops_l as L, time, traceback
for t in L.TYPES:
    o=[]
    for D in(8,5.2,3.4,1.3):
        try: s=L.make(t,D); g=[i for i in s.it if i[0][0]!='#']; hi=sum(len(pr.PROTO[i[0]][0][5]) for i in g); lo=sum(len(pr.PROTO[i[0]][1][5]) for i in g); o.append(f"{len(g)}i {hi//1000}k/{lo//1000}k {len(s.lamps)}L")
        except Exception as e: o.append('ERR '+repr(e)[:60]+' '+traceback.format_exc().strip().split('\n')[-3][-60:])
    print(t,L.TYPES[t][0],' | '.join(o))
