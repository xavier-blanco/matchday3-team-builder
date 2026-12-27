"""Looks for runs of the original game inside data.json. leftovers.py DIR_WITH_titulo.bin_AND_juego.bin"""
import json,base64,sys,os
D=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../src/data.json')));O=[open(f'{sys.argv[1]}/{n}.bin','rb').read() for n in('titulo','juego')]
N=6;ix={}
for o in O:
    for i in range(len(o)-N): ix.setdefault(o[i:i+N],(i,o))
bl=[]
def walk(k,v):
    if isinstance(v,str) and len(v)>=8 and k.split('/')[1] not in('ref','sha','sets','let','alto','bajo','crests'):
        try: bl.append((k,base64.b64decode(v,validate=True)))
        except Exception: pass
    elif isinstance(v,dict): [walk(k+'/'+a,b) for a,b in v.items()]
    elif isinstance(v,list): [walk(k+'/'+str(a),b) for a,b in enumerate(v)]
walk('',D);seen=set();tot=0
for k,b in bl:
    i=0
    while i<=len(b)-N:
        h=ix.get(b[i:i+N])
        if h:
            a,o=h;n=N
            while i+n<len(b) and a+n<len(o) and b[i+n]==o[a+n]: n+=1
            s=b[i:i+n]
            if len(set(s))>3 and s not in seen: seen.add(s);tot+=n;print(k,hex(i),n,'orig',hex(a),s[:24].hex(),''.join(chr(c) if 32<=c<127 else '.' for c in s[:24]))
            i+=n
        else: i+=1
print('total',tot)
