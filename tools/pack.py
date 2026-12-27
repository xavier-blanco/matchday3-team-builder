"""Collects everything of ours that the cartridge needs into src/data.json (code, screens, crests, club tables).
Usage: pack.py EUROPEAN_COPY GALICIAN_COPY   (scratch copies of the two source projects: they get rebuilt)
Nothing from the 1987 game goes in: whatever the cartridge needs from it is taken from the player's own copy."""
import sys,os,json,base64,struct,subprocess,hashlib
OUT=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'src','data.json')
b64=lambda b: base64.b64encode(bytes(b)).decode()
INNER=r'''
import sys,os,runpy,json,base64,struct,subprocess
R=os.getcwd();sys.path.insert(0,R+'/tools');sys.argv=['construir.py']
import pantallas,equipos,escudos,competicion,penaltis,numpy as np
b64=lambda b: base64.b64encode(bytes(b)).decode()
cap=[];old=pantallas.pega
def pega(im,g,x,y): cap.append(im.copy());old(im,g,x,y)
pantallas.pega=pega;runpy.run_path(R+'/tools/construir.py',run_name='__main__')
def segs(n):
    d=open(f'{R}/build/{n}.seg','rb').read();p=0;r=[]
    while 1:
        k,=struct.unpack('<H',d[p:p+2])
        if not k: return r
        a,=struct.unpack('<H',d[p+2:p+4]);r.append((a,d[p+4:p+4+k]));p+=4+k
o={n:[[a,b64(b)] for a,b in segs(n)] for n in('cartucho','parche_titulo','parche_juego','extension')}
lab={k.strip():int(v.strip().lstrip('$'),16) for k,_,v in (l.partition('=') for l in open(R+'/build/competicion.lab',encoding='latin1')) if v.strip().startswith('$')}
o['club'],o['own'],o['ta']=lab['club'],lab['propios'],lab['t_alto']
# the two kit tables have one entry per pattern, so what follows them moves: assemble every size and keep the bytes that change
tab=open(R+'/src/pen_tablas.inc').read();v=[]
for n in range(1,22):
    z=','.join(['0']*n);open(R+'/src/pen_tablas.inc','w').write(f't_alto .byte {z}\nt_bajo .byte {z}\n')
    subprocess.run(['64tass','-q','--nonlinear','-o',R+'/build/x.seg',R+'/src/competicion.asm'],check=True);v.append(segs('x')[0][1])
open(R+'/src/pen_tablas.inc','w').write(tab)
h=o['ta']-0x8000;o['head']=b64(v[0][:h]);o['tail']=b64(v[0][h+2:])
o['moves']=[[i]+[x[i] for x in v] for i in range(h) if len({x[i] for x in v})>1]
assert all(x[h+2*(k+1):]==v[0][h+2:] for k,x in enumerate(v))
im=cap[-3];o['intro']=b64((im[:,::2]<<4|im[:,1::2]).astype(np.uint8).tobytes())
o['clubs']=[list(c[:3])+[list(c[3]),c[4],list(c[5])] for c in equipos.C];o['fam']=list(equipos.FAM)
o['px']={c[0]:open(R+'/tools/escudos_px/'+c[0].replace(' ','_').replace('Ñ','N')+'.txt').read().split() for c in equipos.C}
o['let']=pantallas.LET;o['alto']=penaltis.ALTO;o['bajo']=penaltis.BAJO;o['pen']=b64(penaltis.sprites()[0][:1280])
o['pal']=[list(p) for p in pantallas.PAL]
json.dump(o,open(R+'/build/pack.json','w'))
'''
def banks(f):
    d=open(f,'rb').read();p=0x40;r=[]
    while p<len(d): n,=struct.unpack('>H',d[p+14:p+16]);r.append(d[p+16:p+16+n]);p+=16+n
    return r
eu,ga=[os.path.abspath(x) for x in sys.argv[1:3]]
ps=[subprocess.Popen([sys.executable,'-c',INNER],cwd=d,stdout=subprocess.DEVNULL) for d in(eu,ga)]
assert all(p.wait()==0 for p in ps)
A,B=[json.load(open(d+'/build/pack.json')) for d in(eu,ga)]
a,b=banks(eu+'/build/matchday3.crt'),banks(ga+'/build/matchday3-galicia.crt')
# index of each bank inside the file: 0-1 boot, 2-9 title, 10-17 game, 18 sprites, 19-25 kits, 26 clubs, 27-34 screens, 35-50 crests, 51-54 cup/league, 55 code, 56 icons
st={i:a[i] for i in(29,30,31,32,33,34,35,36,51,53,54)}
assert all(a[i]==b[i] for i in st);cup=a[52][:0x7e9];assert cup==b[52][:0x7e9];strip=a[28][0x800:0x800+1200];assert strip==b[28][0x800:0x800+1200]
o=dict(screens={i:b64(x.rstrip(x[-1:])+x[-1:]) for i,x in st.items()},cup=b64(cup),strip=b64(strip),eapi=b64(open(eu+'/data/eapi.bin','rb').read()))
keys=('cartucho','parche_titulo','parche_juego','extension','club','own','ta','head','tail','moves')
o['engine']=[{k:x[k] for k in keys} for x in(A,B)]
for k in('intro','fam','alto','bajo','pen','pal'): assert A[k]==B[k],k;o[k]=A[k]
o['let']=B['let'];assert all(B['let'][k]==v for k,v in A['let'].items())
o['sets']=[dict(title='EUROPEAN CLUBS',cart='MATCH DAY III',clubs=A['clubs'],start=['REAL MADRID','BARCELONA','LIVERPOOL','MAN CITY','BAYERN','INTER','PARIS SG','BENFICA']),
 dict(title='GALICIAN CLUBS',cart='MATCH DAY III GALICIAN CLUBS',clubs=B['clubs'],start=['COMPOSTELA','DEPORTIVO','CELTA','LUGO','RACING','PONTEVEDRA','OURENSE CF','AROSA'])]
def rle(t):                                   # crest: 'count,colour' runs over 72x96, colour 16 = outside
    v=[16 if c=='.' else int(c,16) for l in t for c in l];assert len(v)==6912;r=bytearray();i=0
    while i<len(v):
        j=i
        while j<len(v) and v[j]==v[i] and j-i<255: j+=1
        r+=bytes([j-i,v[i]]);i=j
    return b64(r)
o['crests']={n:rle(t) for x in(A,B) for n,t in x['px'].items()}
o['ref']=[hashlib.sha256(open(f,'rb').read()).hexdigest() for f in(eu+'/build/matchday3.crt',ga+'/build/matchday3-galicia.crt')]
imgs=[open(eu+f'/data/{n}.bin','rb').read() for n in('titulo','juego')];assert imgs==[open(ga+f'/data/{n}.bin','rb').read() for n in('titulo','juego')]
o['sha']=[hashlib.sha256(i).hexdigest() for i in imgs]
json.dump(o,open(OUT,'w'));print(OUT,os.path.getsize(OUT),'moves',[len(e['moves']) for e in o['engine']])
