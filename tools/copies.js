// copies.js FILE... : reads copies of the game from any release (or VICE snapshots) and says what the builder makes of each
const fs = require('fs'), path = require('path'), M = require('../src/build.js'); M.load(JSON.parse(fs.readFileSync(__dirname + '/../src/data.json')));
for (const f of process.argv.slice(2)) {
  const t = Date.now(), r = M.read(new Uint8Array(fs.readFileSync(f))), h = r.images ? M.hex(M.build(r.images, M.preset(0))).slice(0, 12) : '-';
  console.log(path.basename(f).padEnd(28), r.images ? 'OK     ' : 'refused', (r.why || 'known').padEnd(8), 'picture:', r.picture ? 'yes' : 'no ', 'cartridge', h, Date.now() - t + ' ms');
  if (process.env.OUT && r.images) fs.writeFileSync(process.env.OUT + '/' + path.basename(f) + '.crt', M.build(r.images, M.preset(0)));
}
