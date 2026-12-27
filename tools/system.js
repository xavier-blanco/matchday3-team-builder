// Adds to data.json the few system bytes (zero page, vectors, blank text screen) that running the copy without a KERNAL does not set.
const fs=require('fs'),M=require('../src/build.js'),[,,copy,dir]=process.argv,f=__dirname+'/../src/data.json',D=JSON.parse(fs.readFileSync(f));
M.load(D);const p=M.programs(fs.readFileSync(copy))[0],r=M.unpack(p);
D.system=['titulo','juego'].map((n,k)=>{const w=fs.readFileSync(`${dir}/${n}.bin`),o=[];let i=0;while(i<65536){if(w[i]===r[k][i]){i++;continue}let j=i,g=0;for(let q=i;q<65536&&g<4;q++)if(w[q]!==r[k][q]){j=q+1;g=0}else g++;if(j>0x800)throw Error('outside system memory: '+i.toString(16));o.push([i,w.subarray(i,j).toString('base64')]);i=j}return o});
fs.writeFileSync(f,JSON.stringify(D));console.log('system bytes',D.system.map(l=>l.reduce((n,x)=>n+Buffer.from(x[1],'base64').length,0)));
