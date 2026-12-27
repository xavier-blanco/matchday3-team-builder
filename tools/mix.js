// mix.js COPY OUT.crt : a stress set (both presets mixed, an invented team, all 21 kit patterns in use)
const fs=require('fs'),M=require('../src/build.js');M.load(JSON.parse(fs.readFileSync(__dirname+'/../src/data.json')));
(async()=>{const im=await M.images(new Uint8Array(fs.readFileSync(process.argv[2]))),E=M.preset(0).clubs,G=M.preset(1).clubs;
const px=new Uint8Array(6912).fill(16);for(let y=6;y<90;y++)for(let x=0;x<72;x++)if(Math.abs(x-35.5)<30-Math.max(0,y-50)*.7)px[y*72+x]=x<36?2:7;
const me={name:'PEÑA DEL SUR',country:'NOWHERE',home:4,homeKit:['O','banda','o','O','O'],away:7,awayKit:['O','cuartos','o','#','O'],pixels:M.encodeCrest(px)};
let c=[me,...G.filter(c=>/Ñ|PONTEV|DEPOR|CELTA|AROSA|SOMOZAS/.test(c.name))];for(const e of E)if(c.length<40&&M.patterns([...c,e]).length<=21)c.push(e);for(const g of G)if(c.length<40&&!c.includes(g)&&M.patterns([...c,g]).length<=21)c.push(g);
const s={title:'MIXED BAG 2026',clubs:c,start:c.slice(0,8).map(x=>x.name)};console.log(c.length,'clubs',M.patterns(c).length,'patterns',JSON.stringify(M.check(s)),c.map(x=>x.name).join(', '));
fs.writeFileSync(process.argv[3],M.build(im,s))})();
