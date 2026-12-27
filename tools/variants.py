"""variants.py DATA_DIR DUMP... : from memory dumps of several releases, collects into data.json what differs between them
(run-time variables, key tables), so that every copy ends up as the same game, plus one checksum per page to recognise it."""
import sys,os,json,base64,hashlib,zlib
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));d=sys.argv[1];J=open(d+'/juego.bin','rb').read();T=open(d+'/titulo.bin','rb').read()
ZONES=[[0, 0x800], [0x8480, 0x8800], [0x9e00, 0xa000], [0xa000, 0xc000], [0x12ac, 0x1314], [0xf780, 0xf7c0], [0xfa80, 0xff40], [0xff60, 0x10000]]
free=lambda i:any(a<=i<b for a,b in ZONES)      # the same list as in build.js
diff=set()
for f in sys.argv[2:]:
    m=open(f,'rb').read();x={i for i in range(65536) if m[i]!=J[i] and not free(i)};print(os.path.basename(f),len(x),'outside 8000-845f:',sum(not 0x8000<=i<0x8460 for i in x))
    if len(x)<2500: diff|=x
    else: print('   ANOTHER EDITION, left out')
r=[]
for i in sorted(diff):
    if r and i-r[-1][1]<=6: r[-1][1]=i
    else: r.append([i,i])
F=os.path.join(R,'src/data.json');D=json.load(open(F));b64=lambda b:base64.b64encode(bytes(b)).decode()
D['fix']=[[a,b+1-a,J[a]] if len(set(J[a:b+1]))==1 else [a,b64(J[a:b+1])] for a,b in r]
print('ranges',[(hex(a),b+1-a) for a,b in r]);print('literal bytes',sum(b+1-a for a,b in r if len(set(J[a:b+1]))>1))
m=bytearray(J)
for i in range(65536):
    if free(i): m[i]=0
D['pages']=[zlib.crc32(m[p*256:p*256+256]) for p in range(256)]
D['loader']=b64(T[0xc6c0:0xc7f8]);crc=lambda b:zlib.crc32(bytes(b))
D['pic']=[crc(T[0xe000:0xff40]),crc(T[0xc800:0xcbe8]),crc(x&15 for x in T[0xcc00:0xcfe8])]
json.dump(D,open(F,'w'))
