// test.js COPY [EUROPEAN.crt GALICIAN.crt] : both presets must match the reference cartridges byte for byte
const fs=require('fs'),crypto=require('crypto'),M=require('../src/build.js'),D=JSON.parse(fs.readFileSync(__dirname+'/../src/data.json'));M.load(D);
(async()=>{let t=Date.now();const im=await M.images(new Uint8Array(fs.readFileSync(process.argv[2])));console.log('copy recognised',!!im,Date.now()-t,'ms');let bad=!im;
for(let i=0;im&&i<2;i++){t=Date.now();const c=M.build(im,M.preset(i),true),h=crypto.createHash('sha256').update(c).digest('hex');console.log(D.sets[i].title,c.length,Date.now()-t,'ms',h===D.ref[i]?'IDENTICAL':'DIFFERENT');
 if(h!==D.ref[i]){bad=true;const r=process.argv[3+i]&&fs.readFileSync(process.argv[3+i]);if(r){const b={};for(let k=0;k<r.length;k++)if(r[k]!==c[k]){const n=k<64?'head':Math.floor((k-64)/8208);(b[n]=b[n]||[0,((k-64)%8208-16).toString(16)])[0]++}console.log(JSON.stringify(b))}}}
process.exit(bad?1:0)})();
