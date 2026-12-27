"""Puts everything into one file that works offline: matchday3-builder.html"""
import os,gzip,base64,json
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));r=lambda n:open(f'{R}/src/{n}',encoding='utf8').read()
d=json.loads(r('data.json'));d['nations']=[json.loads(r(f'../sets/{n}.json')) for n in('england','france','germany','italy','netherlands','portugal','spain')] # the page lists them in this order
s=r('page.html').replace('/*DATA*/',base64.b64encode(gzip.compress(json.dumps(d,ensure_ascii=False,separators=(',',':')).encode(),9,mtime=0)).decode()).replace('/*CPU*/',r('cpu.js')).replace('/*C64*/',r('c64.js')).replace('/*BUILD*/',r('build.js'))
open(R+'/matchday3-builder.html','w',encoding='utf8').write(s);print(len(s))
