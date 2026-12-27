// Builds the Match Day III cartridge from the player's own copy of the 1987 game plus our data.
'use strict';
const MD3 = (() => {
  const machine = typeof C64 !== 'undefined' ? C64 : require('./c64.js').C64;
  const cpuClass = typeof Cpu !== 'undefined' ? Cpu : require('./cpu.js').Cpu;
  const dec = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const W = 160, H = 200, BW = 72, BH = 120, BLACK = 0, WHITE = 1, BLUE = 6;
  const BAY = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]].map(r => r.map(v => v / 16));
  const round = v => { const f = Math.floor(v), d = v - f; return d > .5 || (d === .5 && f % 2) ? f + 1 : f; }; // half to even
  const bank = (b, fill = 255) => { const o = new Uint8Array(8192).fill(fill); if (b.length > 8192) throw new Error('bank overflow'); o.set(b); return o; };
  const cat = l => { const o = new Uint8Array(l.reduce((n, b) => n + b.length, 0)); let p = 0; for (const b of l) { o.set(b, p); p += b.length; } return o; };
  const ascii = (s, n) => { const o = new Uint8Array(n).fill(32); [...s].forEach((c, i) => { if (i < n) o[i] = c === 'Ñ' ? 92 : c.charCodeAt(0); }); return o; };
  const find = (m, pat, from = 0) => { for (let i = from; i <= m.length - pat.length; i++) { let k = 0; while (k < pat.length && m[i + k] === pat[k]) k++; if (k === pat.length) return i; } return -1; };
  let D, DIST;
  function load(data) {
    D = data; const P = D.pal;
    DIST = P.map(a => P.map(b => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2)); return D;
  }

  // ---- the player's copy: T64, PRG or D64 -> programs -> the two 64 KB memory images
  function programs(f) {
    const r = [], w = (a, i) => a[i] | a[i + 1] << 8;
    if (String.fromCharCode(...f.subarray(0, 3)) === 'C64' && f.length > 96) {
      const n = Math.max(1, w(f, 36));
      for (let i = 0; i < n && 96 + 32 * i <= f.length; i++) { const e = 64 + 32 * i; if (!f[e]) continue; r.push({ at: w(f, e + 2), data: f.subarray(w(f, e + 8) | w(f, e + 10) << 16) }); }
    } else if (f.length >= 174848 && f.length <= 197376) {
      const spt = t => t < 18 ? 21 : t < 25 ? 19 : t < 31 ? 18 : 17, off = (t, s) => { let o = 0; for (let i = 1; i < t; i++) o += spt(i); return (o + s) * 256; };
      let t = 18, s = 1, k = 0;
      while (t && k++ < 20) {
        const b = off(t, s);
        for (let e = b; e < b + 256; e += 32) if ((f[e + 2] & 7) === 2) {
          const q = []; let a = f[e + 3], c = f[e + 4], n = 0;
          while (a && n++ < 700) { const p = off(a, c); if (p + 256 > f.length) break; q.push(f.subarray(p + 2, f[p] ? p + 256 : p + f[p + 1] + 1)); a = f[p]; c = f[p + 1]; }
          const d = cat(q); if (d.length > 2) r.push({ at: w(d, 0), data: d.subarray(2), name: String.fromCharCode(...f.subarray(e + 5, e + 21)).replace(/\xa0.*$/, '').trimEnd() });
        }
        t = f[b]; s = f[b + 1];
      }
    } else if (f.length > 2 && f.length < 65536) r.push({ at: w(f, 0), data: f.subarray(2) });
    return r;
  }
  function unpack(p) {
    // The copy unpacks itself in memory. Two pauses are skipped: its intro and the wait for a key on the title.
    const m = new Uint8Array(65536); if (p.at + p.data.length > 65536) return null; m.set(p.data, p.at); m[0] = 0x2f; m[1] = 0x37;
    let s = ''; for (let i = 0x801; i < 0x830; i++) s += String.fromCharCode(m[i]);
    const sys = /\x9e\s*(\d+)/.exec(s); if (!sys) return null;
    const c = new cpuClass(m); c.pc = +sys[1]; c.s = 0xf6; let t = null;
    try {
      for (let i = 0; i < 2e7; i++) {
        const a = c.pc;
        if (a === 0x1144 && !t) m[0x1144] = 0xd0;
        else if (a === 0xc6e0 && !t) { t = m.slice(); m[0xc73f] = 0; }
        else if (t && a === 0xc72d) m[0xc781] = 0x0e;
        else if (t && a === 0xc753) m[0xc781] = 0xda;
        else if (t && a === 0xe40) return [t, m.slice()];
        c.step();
      }
    } catch (e) { /* some other release: it does something this one does not */ }
    return null;
  }
  function hex(b) { // SHA-256, written out because some browsers withhold crypto.subtle from local files
    const K = [], h = [], R = (x, n) => x >>> n | x << 32 - n; for (let n = 2; K.length < 64; n++) { let q = true; for (let i = 2; i * i <= n; i++) if (n % i === 0) { q = false; break; } if (q) { if (h.length < 8) h.push(n ** .5 * 2 ** 32 | 0); K.push(Math.cbrt(n) * 2 ** 32 | 0); } }
    const l = b.length, z = new Uint8Array((l + 72 >> 6) * 64), v = new DataView(z.buffer), w = new Int32Array(64); z.set(b); z[l] = 128; v.setUint32(z.length - 4, l * 8);
    for (let p = 0; p < z.length; p += 64) {
      for (let i = 0; i < 64; i++) w[i] = i < 16 ? v.getInt32(p + 4 * i) : w[i - 16] + w[i - 7] + (R(w[i - 15], 7) ^ R(w[i - 15], 18) ^ w[i - 15] >>> 3) + (R(w[i - 2], 17) ^ R(w[i - 2], 19) ^ w[i - 2] >>> 10);
      let [a, c, d, e, f, g, x, y] = h;
      for (let i = 0; i < 64; i++) { const t = y + (R(f, 6) ^ R(f, 11) ^ R(f, 25)) + (f & g ^ ~f & x) + K[i] + w[i] | 0, u = (R(a, 2) ^ R(a, 13) ^ R(a, 22)) + (a & c ^ a & d ^ c & d) | 0; y = x; x = g; g = f; f = e + t | 0; e = d; d = c; c = a; a = t + u | 0; }
      [a, c, d, e, f, g, x, y].forEach((q, i) => { h[i] = h[i] + q | 0; });
    }
    return h.map(q => (q >>> 0).toString(16).padStart(8, '0')).join('');
  }
  // Any other release: run it in the small C64 until the game starts, then bring it to the common form.
  const crc = (() => { const t = new Int32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? n >>> 1 ^ 0xedb88320 : n >>> 1; return n; }); return b => { let r = -1; for (const v of b) r = t[(r ^ v) & 255] ^ r >>> 8; return ~r >>> 0; }; })();
  const PAGE = 256, spare = [[0, 0x800], [0x8480, 0x8800], [0x9e00, 0xa000], [0xa000, 0xc000], [0x12ac, 0x1314], [0xf780, 0xf7c0], [0xfa80, 0xff40], [0xff60, 0x10000]]; // system, scratch buffers, noise left in unused memory, and team names that are replaced anyway
  function common(mem) { // -> [the game as every copy should have it, how many pages still differ]
    const m = mem.slice(), z = v => { for (const [a, b] of spare) v.fill(0, a, b); }; for (const f of D.fix) if (f.length === 3) m.fill(f[2], f[0], f[0] + f[1]); else m.set(dec(f[1]), f[0]);
    z(m); let bad = 0; for (let p = 0; p < 256; p++) if (crc(m.subarray(p * PAGE, p * PAGE + PAGE)) !== D.pages[p]) bad++; for (const [a, b] of D.system[1]) m.set(dec(b), a);
    for (let i = 0; i < 8; i++) m[0x12b8 + 13 * i] = 255; /* end of each team name */ return [m, bad];
  }
  function drawing(m, io) { // the loading screen, wherever this release keeps it
    for (let b = 0; b < 0x10000; b += 0x2000) {
      if (crc(m.subarray(b, b + 8000)) !== D.pic[0]) continue; let sc = -1, co = null;
      for (let a = 0; a + 1000 <= 0x10000 && (sc < 0 || !co); a += 256) { if (sc < 0 && crc(m.subarray(a, a + 1000)) === D.pic[1]) sc = a; if (!co) { const n = m.slice(a, a + 1000).map(v => v & 15); if (crc(n) === D.pic[2]) co = n; } }
      if (!co && io) { const n = io.slice(0x800, 0x800 + 1000).map(v => v & 15); if (crc(n) === D.pic[2]) co = n; }
      if (sc >= 0 && co) return [m.slice(b, b + 8000), m.slice(sc, sc + 1000), co];
    }
    return null;
  }
  function titleImage(pic) { const m = new Uint8Array(65536); for (const [a, b] of D.system[0]) m.set(dec(b), a); m.set(dec(D.loader), 0xc6c0); const [b, s, c] = pic || ownPicture(); m.set(b, 0xe000); m.set(s, 0xc800); m.set(c, 0xcc00); return m; }
  function snapshot(f) { // VICE: 64 KB of memory and the colour RAM
    if (String.fromCharCode(...f.subarray(0, 18)) !== 'VICE Snapshot File') return null; const at = n => find(f, [...n, '\0'].map(c => c.charCodeAt(0))), a = at('C64MEM'); if (a < 0) return null;
    const m = f.slice(a + 26, a + 26 + 65536), v = at('VIC-II'), io = []; if (m.length < 65536) return null; if (v >= 0) for (const o of [761]) { const i = new Uint8Array(4096); i.set(f.subarray(v + 22 + o, v + 22 + o + 1000), 0x800); io.push(i); } return { m, io: io[0] };
  }
  const isGame = m => m[0xe40] === 0x78 && m[0xe42] === 0xa9 && m[0xe44] === 0x8d && m[0xe45] === 0x20 && m[0xe47] === 0x20 && m[0xe4a] === 0xa9;
  function read(file) { // -> {images, picture, why}: why is '' (known), 'close', 'edition' (another build of the game) or 'unknown'
    let pic = null, best = null; const seen = (m, io) => { if (!pic) pic = drawing(m, io); }, game = m => { if (!isGame(m)) return; const r = common(m); if (!best || r[1] < best[1]) best = r; };
    const snap = snapshot(file), ps = snap ? [] : programs(file); if (snap) { seen(snap.m, snap.io); game(snap.m); }
    for (const p of ps) {
      const r = unpack(p); if (r) { r.forEach((m, i) => { for (const [a, b] of D.system[i]) m.set(dec(b), a); }); if (hex(r[0]) === D.sha[0] && hex(r[1]) === D.sha[1]) return { images: r, picture: drawing(r[0]), why: '' }; }
      const m = new Uint8Array(65536); m.set(p.data.subarray(0, 65536 - p.at), p.at); if (p.data.length > 8000) seen(m); game(m); // some disks hold it unpacked
    }
    for (let k = 0; k < ps.length && !(best && best[1] === 0); k++) {
      const c = new machine([ps[k], ...ps.filter((_, i) => i !== k)]); if (ps[k].at + ps[k].data.length > 65536) continue; c.m.set(ps[k].data, ps[k].at); const e = ps[k].at + ps[k].data.length; c.m[0x2d] = c.m[0xae] = e & 255; c.m[0x2e] = c.m[0xaf] = e >> 8;
      try { if (!c.basic()) c.pc = ps[k].at === 0x801 ? 0x810 : ps[k].at; for (let i = 0; i < 3e7; i++) { if (c.pc === 0xe40 && isGame(c.m)) { game(c.m); break; } if (i % 200003 === 0) { if (!pic && c.io[0x11] & 32) seen(c.m, c.io); if (isGame(c.m)) { game(c.m); if (best[1] === 0) break; } } c.tick(); } } catch (x) { /* the next program */ }
    }
    const ok = best && best[1] <= 12; return { images: ok ? [titleImage(pic), best[0]] : null, picture: pic, why: !best ? 'unknown' : !ok ? 'edition' : best[1] ? 'close' : '' };
  }
  const withPicture = (images, pic) => [titleImage(pic), images[1]];
  async function images(file) { return read(file).images; }

  // ---- pictures
  const image = (h, w) => ({ h, w, p: new Uint8Array(h * w) });
  function cells(im) { // black plus the three best colours in each 4x8 cell
    const h = im.h / 8, w = im.w / 4, n = h * w, bm = new Uint8Array(n * 8), sc = new Uint8Array(n), co = new Uint8Array(n), c = new Uint8Array(32);
    for (let i = 0; i < n; i++) {
      const y0 = Math.floor(i / w) * 8, x0 = i % w * 4, cu = new Array(16).fill(0);
      for (let k = 0; k < 32; k++) cu[c[k] = im.p[(y0 + (k >> 2)) * im.w + x0 + (k & 3)]]++;
      let d = DIST[0].slice(); const sel = [];
      for (let q = 0; q < 3; q++) {
        let b = -1, g = -1; for (let k = 0; k < 16; k++) { let s = 0; for (let j = 0; j < 16; j++) s += (d[j] - Math.min(d[j], DIST[k][j])) * cu[j]; if (s > g) { g = s; b = k; } }
        if (g <= 0) break; sel.push(b); d = d.map((v, j) => Math.min(v, DIST[b][j]));
      }
      const s = [...sel, 0, 0, 0].slice(0, 3), pal = [0, ...s];
      for (let k = 0; k < 32; k++) { let b = 0; for (let j = 1; j <= sel.length; j++) if (DIST[pal[j]][c[k]] < DIST[pal[b]][c[k]]) b = j; bm[i * 8 + (k >> 2)] |= b << 6 - 2 * (k & 3); }
      sc[i] = s[0] << 4 | s[1]; co[i] = s[2];
    }
    return cat([bm, sc, co]);
  }
  function screen(im) { // whole screen, choosing the background colour too
    const cell = []; for (let i = 0; i < 1000; i++) { const c = [], y0 = Math.floor(i / 40) * 8, x0 = i % 40 * 4, cu = new Array(16).fill(0); for (let k = 0; k < 32; k++) { const v = im.p[(y0 + (k >> 2)) * W + x0 + (k & 3)]; c.push(v); cu[v]++; } cell.push([c, cu, [...cu.keys()].filter(k => cu[k]).sort((a, b) => cu[b] - cu[a] || a - b)]); }
    let best = null;
    for (let f = 0; f < 16; f++) {
      let err = 0; const res = [];
      for (const [, cu, ord] of cell) {
        const cand = ord.filter(k => k !== f).slice(0, 7), sel = []; let d = DIST[f].slice();
        for (let q = 0; q < 3; q++) {
          let b = -1, g = 0; for (const k of cand) { let s = 0; for (const j of ord) s += (d[j] - Math.min(d[j], DIST[k][j])) * cu[j]; if (s > g) { g = s; b = k; } }
          if (b < 0) break; sel.push(b); d = d.map((v, j) => Math.min(v, DIST[b][j]));
        }
        for (const j of ord) err += d[j] * cu[j]; res.push(sel);
      }
      if (!best || err < best.err) best = { err, f, res };
    }
    const bm = new Uint8Array(8192), sc = new Uint8Array(1024), co = new Uint8Array(1000);
    cell.forEach(([c], i) => {
      const sel = best.res[i], s = [...sel, 0, 0, 0].slice(0, 3), pal = [best.f, ...s];
      c.forEach((v, k) => { let b = 0; for (let j = 1; j <= sel.length; j++) if (DIST[pal[j]][v] < DIST[pal[b]][v]) b = j; bm[i * 8 + (k >> 2)] |= b << 6 - 2 * (k & 3); });
      sc[i] = s[0] << 4 | s[1]; co[i] = s[2];
    });
    return [bm, cat([sc, co, Uint8Array.of(best.f)])];
  }
  const crests = new Map();
  function crest(c) { // 72x96 pixels, 16 = outside
    const key = c.crest || c.name; const src = c.pixels || D.crests[key]; if (!src) throw new Error('No crest for ' + c.name);
    if (crests.has(src)) return crests.get(src);
    const r = dec(src), o = new Uint8Array(6912); let p = 0; for (let i = 0; i < r.length; i += 2) { o.fill(r[i + 1], p, p + r[i]); p += r[i]; }
    if (p !== 6912) throw new Error('Damaged crest: ' + c.name); crests.set(src, o); return o;
  }
  function encodeCrest(px) { const r = []; let i = 0; while (i < px.length) { let j = i; while (j < px.length && px[j] === px[i] && j - i < 255) j++; r.push(j - i, px[i]); i = j; } return btoa(String.fromCharCode(...r)); }
  function crestBlock(c) {
    const im = image(BH, BW), e = crest(c), p = im.p, inside = (y, x) => { y = (y + BH) % BH; x = (x + BW) % BW; return y < 96 && e[y * BW + x] < 16; };
    for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) {
      const t = Math.min(1, Math.max(0, (y + 24 - 20) / 150)) * .62; let v = t > BAY[(y + 24) % 4][x % 4] ? BLUE : BLACK;
      if (inside(y, x)) v = e[y * BW + x]; else if (inside(y - 1, x) || inside(y + 1, x) || inside(y, x - 1) || inside(y, x + 1)) v = BLACK;
      p[y * BW + x] = v;
    }
    const n = [...c.name], x0 = Math.floor((BW - (n.length * 6 - 1)) / 2);
    for (const [sx, sy, col] of [[1, 1, 0], [0, 1, 0], [1, 0, 0], [0, 0, WHITE]]) n.forEach((ch, k) => {
      if (ch === ' ') return;
      [...D.let[ch]].forEach((b, i) => { if (b === '1') for (let a = 104 + (i / 5 | 0) * 2 + sy, z = Math.min(a + 2, BH); a < z; a++) p[a * BW + x0 + k * 6 + i % 5 + sx] = col; });
    });
    return cells(im);
  }
  function icon(c, cx) {
    const e = crest(c), h = cx * 4, w = cx * 4, o = image(h * 2, w), tot = new Array(16).fill(0); let y0 = 99, y1 = 0, x0 = 99, x1 = 0, all = 0;
    for (let y = 0; y < 96; y++) for (let x = 0; x < BW; x++) { const v = e[y * BW + x]; if (v < 16) { tot[v]++; all++; y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); } }
    const s = Math.max((y1 - y0) / (2 * h), (x1 - x0) / w), my = (y0 + y1) / 2, mx = (x0 + x1) / 2;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const a = round(my + (y - h / 2) * 2 * s), b = round(my + (y + 1 - h / 2) * 2 * s), f = round(mx + (x - w / 2) * s), g = round(mx + (x + 1 - w / 2) * s);
      const k = new Array(16).fill(0); let size = 0, n = 0;
      for (let yy = Math.max(a, 0); yy < Math.min(BH, Math.max(b, a + 1, 1)); yy++) for (let xx = Math.max(f, 0); xx < Math.min(BW, Math.max(g, f + 1, 1)); xx++) { size++; const v = yy < 96 ? e[yy * BW + xx] : 16; if (v < 16) { k[v]++; n++; } }
      if (size && n / size >= .36) { let best = 0, z = -1; for (let i = 0; i < 16; i++) { const q = k[i] / n * (1 + .25 * (1 - tot[i] / all)); if (q > z) { z = q; best = i; } } o.p[2 * y * w + x] = o.p[(2 * y + 1) * w + x] = best; }
    }
    return cells(o);
  }

  // ---- kits: every pattern is painted on the player's own copy of the sprites
  const readSprite = (b, i) => Array.from({ length: 21 }, (_, y) => Array.from({ length: 12 }, (_, x) => '.#Oo'[b[i * 64 + y * 3 + (x >> 2)] >> 6 - 2 * (x & 3) & 3]));
  const writeSprite = px => { const o = new Uint8Array(64); for (let y = 0; y < 21; y++) for (let x = 0; x < 12; x++) o[y * 3 + (x >> 2)] |= '.#Oo'.indexOf(px[y][x]) << 6 - 2 * (x & 3); return o; };
  function dress(px, [base, dib, col, pan, med]) {
    const q = px.map(r => r.slice()); let fin = -1; for (let y = 4; y < 11; y++) if (px[y].filter(c => c === 'O').length >= 2) fin = y; if (fin < 0) fin = 9;
    const xs = []; for (let y = 6; y <= fin; y++) for (let x = 0; x < 12; x++) if (px[y][x] === 'O') xs.push(x);
    const cx = xs.reduce((a, b) => a + b, 0) / xs.length, rc = round(cx);
    for (let y = 0; y < 21; y++) for (let x = 0; x < 12; x++) {
      const c = px[y][x];
      if (c === 'O' && y >= 5 && y <= fin) {
        const t = { rayas: x % 2 === 0, aros: y % 2 === 0, mitad: x > cx, cuartos: (x > cx) !== (y <= 7), franja: Math.abs(x - rc) < 1, banda: x - rc === 7 - y || x - rc === 8 - y, diagonal: x - cx > y - 7.5, pecho: y === fin - 1 }[dib];
        if (base === '#') q[y][x] = y < 8 && (x === px[y].indexOf('O') || x === px[y].lastIndexOf('O')) ? 'O' : '#';
        if (t) q[y][x] = col;
      } else if (c === '#' && y > fin && y >= 9 && y <= 13) { if (pan === 'O' && y > fin + 1) q[y][x] = 'O'; }
      else if (c === 'O' && y >= 12 && med === '#') q[y][x] = '#';
    }
    return q;
  }
  function penaltySprites(pats) {
    const top = [], ta = [], tb = [], legs = ['OO', 'O#', '#O', '##'], o = [dec(D.pen)];
    for (const [base, dib, col, pan, med] of pats) { const k = [base, dib, dib !== 'liso' ? col : '#'].join(); if (!top.includes(k)) top.push(k); ta.push(20 + 2 * top.indexOf(k)); tb.push(pan + med); }
    for (const k of top) { const [base, dib, col] = k.split(','); for (const L of D.alto) {
      const q = L.map(r => [...r]);
      for (let y = 8; y < 21; y++) for (let x = 0; x < 12; x++) if (L[y][x] === 'O') {
        const mid = x >= 3 && x <= 8, t = { rayas: mid && x % 2 === 0, aros: (y >> 1) % 2 === 0, mitad: x >= 6, cuartos: (x >= 6) !== (y <= 17), franja: x === 5 || x === 6, diagonal: x - 5.5 > (y - 14) / 2, banda: Math.abs(x - 5.5 - (14 - y) / 2) < 1, pecho: (y === 14 || y === 15) && mid }[dib];
        if (base === '#') q[y][x] = mid ? '#' : 'O'; if (t) q[y][x] = col;
      }
      o.push(writeSprite(q)); } }
    const b0 = 20 + 2 * top.length;
    for (const [pan, med] of legs) for (const L of D.bajo) o.push(writeSprite(L.map(r => [...r].map(c => c === 'P' ? pan : c === 'O' ? med : c))));
    return [cat(o), ta, tb.map(k => b0 + 3 * legs.indexOf(k))];
  }

  // ---- title and intro: the lettering comes from the loading screen of the player's copy
  const titlePixel = (m, x, y) => { const c = (y >> 3) * 40 + (x >> 2), b = m[0xe000 + c * 8 + y % 8] >> 6 - 2 * (x % 4) & 3; return [0, m[0xc800 + c] >> 4, m[0xc800 + c] & 15, m[0xcc00 + c] & 15][b]; };
  function ownPicture() { // for copies without the loading screen: our ball and our lettering, in the places where the letters are looked for
    const im = image(H, W), b = dec(D.intro), g = (x, y) => { const v = b[(y * W + x) >> 1]; return x & 1 ? v & 15 : v >> 4; };
    for (let y = 152; y < H; y++) for (let x = 0; x < W; x++) im.p[y * W + x] = g(x < 50 ? x : x % 50, y);
    for (let y = 92; y < 174; y++) for (let x = 60; x < 101; x++) if (((x - 80) / 20.5) ** 2 + ((y - 133) / 40.5) ** 2 <= 1) { const v = g(x, y); im.p[y * W + x - 44] = v === 5 || v === 13 ? 0 : v; }
    const put = (t, x0, y0, step) => [...t].forEach((ch, k) => [...D.let[ch]].forEach((v, i) => { if (v === '1') for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) { const px = x0 + k * step + i % 5 * 3 + x, py = y0 + (i / 5 | 0) * 4 + y; im.p[py * W + px] = (y === 3 && D.let[ch][i + 5] !== '1') || (x === 2 && (i % 5 === 4 || D.let[ch][i + 1] !== '1')) ? BLUE : py < y0 + 8 ? 3 : 14; } }));
    put('MATCH', 67, 18, 18); put('DAY', 92, 59, 16);
    for (let y = 103; y < 133; y++) for (let x = 116; x < 135; x++) { const s = y < 108 || y > 127, bar = (x >= 120 && x < 124) || (x >= 127 && x < 131); if (s || bar) im.p[y * W + x] = y === 107 || y === 132 || (!s && (x === 123 || x === 130)) ? BLUE : y < 110 ? 3 : 14; }
    const o = cells(im); return [o.subarray(0, 8000), o.subarray(8000, 9000), o.subarray(9000, 10000)];
  }
  function title(src) {
    const m = src.slice(); m[0xc7d7] = 0; const old = new Map(), im = new Map(), k = (x, y) => y * 256 + x;
    for (let y = 96; y < 136; y++) for (let x = 108; x < 148; x++) old.set(k(x, y), titlePixel(m, x, y)); for (const [a, b] of old) im.set(a, b);
    for (let y = 101; y <= 134; y++) { const f = []; for (let x = 115; x < 136; x++) f.push(old.get(k(x, y))); [...f.slice(0, 12), ...f.slice(5, 12), ...f.slice(12)].forEach((c, i) => im.set(k(112 + i, y), c)); }
    const near = { 6: 14, 14: 6, 3: 14 };
    for (let cy = 96; cy < 136; cy += 8) for (let cx = 108; cx < 148; cx += 4) {
      const get = q => Array.from({ length: 32 }, (_, i) => q.get(k(cx + i % 4, cy + (i >> 2))) || 0), cel = get(im); if (get(old).every((v, i) => v === cel[i])) continue;
      const n = c => cel.filter(v => v === c).length, cu = [...new Set(cel)].filter(c => c).sort((a, b) => n(b) - n(a)), pal = [...cu.slice(0, 3), 0, 0, 0].slice(0, 3), c = (cy >> 3) * 40 + (cx >> 2);
      m[0xc800 + c] = pal[0] << 4 | pal[1]; m[0xcc00 + c] = pal[2];
      for (let y = 0; y < 8; y++) { let b = 0; for (let x = 0; x < 4; x++) { const v = cel[y * 4 + x], i = pal.indexOf(v), j = pal.indexOf(near[v] ?? -1); b |= (!v ? 0 : i >= 0 ? i + 1 : j >= 0 ? j + 1 : 1) << 6 - 2 * x; } m[0xe000 + c * 8 + y] = b; }
    }
    return m;
  }
  function paste(im, g, x, y) {
    const on = (yy, xx) => g[yy - y] && g[yy - y][xx - x] > 0;
    for (let yy = y - 1; yy <= y + g.length; yy++) for (let xx = x - 1; xx <= x + g[0].length; xx++) for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (on(yy + a, xx + b)) im.p[yy * W + xx] = 0;
    g.forEach((r, j) => r.forEach((v, i) => { if (v > 0) im.p[(y + j) * W + x + i] = v; }));
  }
  function intro(m, text, reference) {
    const im = image(H, W); dec(D.intro).forEach((b, i) => { im.p[2 * i] = b >> 4; im.p[2 * i + 1] = b & 15; });
    const cut = (x0, x1, y0, y1) => Array.from({ length: y1 - y0 }, (_, y) => Array.from({ length: x1 - x0 }, (_, x) => titlePixel(m, x0 + x, y0 + y)));
    const ma = cut(66, 155, 16, 48), da = cut(92, 139, 56, 89), tr = cut(115, 136, 101, 135).map(r => [...r.slice(0, 12), ...r.slice(5, 12), ...r.slice(12)]), x = Math.floor((W - ma[0].length - 8 - da[0].length) / 2);
    paste(im, ma, x, 8); paste(im, da, x + ma[0].length + 8, 7); paste(im, tr, Math.floor((W - tr[0].length) / 2), 48);
    const s = [...text], x0 = Math.floor((W - (s.length * 6 - 1)) / 2), on = [];
    s.forEach((c, k) => [...D.let[c]].forEach((b, i) => { if (b === '1') for (let y = 0; y < 2; y++) on.push([184 + (i / 5 | 0) * 2 + y, x0 + k * 6 + i % 5]); }));
    for (const d of [1, 2]) for (const [y, xx] of on) if (y + d < H && xx + 1 < W) im.p[(y + d) * W + xx + 1] = 0;
    for (const [y, xx] of on) im.p[y * W + xx] = WHITE;
    const sign = reference ? ['34216', '25552', '55222', '55557', '71247'].map((l, k) => [138 + 4 * k, l]) : ['55255', '00002', '65656', '44447', '25755', '65555', '34443', '75557'].map((l, k) => [128 + (k ? 4 * k - (k > 1 ? 2 : 1) : 0), l]);
    for (const [x1, l] of sign) [...l].forEach((v, f) => { for (let q = 0; q < 3; q++) if (+v >> 2 - q & 1) im.p[(192 + f) * W + x1 + q] = WHITE; });
    return screen(im);
  }

  // ---- teams
  const family = (c, pat) => pat[0] === '#' ? 0 : D.fam[c];
  const patterns = clubs => { const o = []; for (const c of clubs) for (const p of [c.homeKit, c.awayKit]) if (!o.some(q => q.join() === p.join())) o.push(p); return o; };
  function check(set) {
    const e = [], names = set.clubs.map(c => c.name), ok = s => [...s].every(c => c === ' ' || D.let[c]);
    if (set.clubs.length !== 40) e.push(['count', set.clubs.length]);
    for (const c of set.clubs) {
      if (!/^[A-ZÑ ]{1,12}$/.test(c.name)) /* the scoreboard has no digits for names */ e.push(['name', c.name]); if ((c.country || '').length > 12 || !ok(c.country || '')) e.push(['country', c.name]);
      if (names.indexOf(c.name) !== names.lastIndexOf(c.name) && names.indexOf(c.name) === set.clubs.indexOf(c)) e.push(['twice', c.name]);
      if (family(c.home, c.homeKit) === family(c.away, c.awayKit)) e.push(['clash', c.name]);
    }
    const n = patterns(set.clubs).length; if (n > 21) e.push(['patterns', n]);
    if (!set.title || set.title.length > 20 || !ok(set.title)) e.push(['title', set.title]);
    if (set.start.length !== 8 || new Set(set.start).size !== 8 || set.start.some(s => !names.includes(s))) e.push(['start', set.start.length]);
    return e;
  }
  const preset = i => { const s = D.sets[i]; if (!s) return clean(D.nations[i - D.sets.length]); return { title: s.title, start: s.start.slice(), clubs: s.clubs.map(([name, country, home, homeKit, away, awayKit]) => ({ name, country, home, homeKit, away, awayKit })) }; };
  function simplify(set) { // over 21 designs: swap the rarest one for its closest relative, ready-made teams first
    const own = new Set(D.sets.flatMap(s => s.clubs.map(c => c[0]))), changed = new Set(), w = [8, 5, 3, 2, 1], key = p => p.join();
    for (let pats; (pats = patterns(set.clubs)).length > 21;) {
      let best = null;
      for (const p of pats) {
        const users = set.clubs.flatMap(c => ['homeKit', 'awayKit'].filter(k => key(c[k]) === key(p)).map(k => [c, k])), cost = users.reduce((n, [c, k]) => n + (own.has(c.name) && !c.pixels ? 1 : 50) + (k === 'homeKit' ? 1 : 0), 0);
        for (const q of pats) if (q !== p) { const d = w.reduce((n, v, i) => n + (p[i] !== q[i] ? v : 0), 0) * cost; if (!best || d < best.d) best = { d, q, users }; }
      }
      for (const [c, k] of best.users) { c[k] = best.q.slice(); changed.add(c.name); }
    }
    return [...changed];
  }
  function clean(s) { // a set from a file: keep only known fields of the right kind
    const str = (v, n) => { if (typeof v !== 'string' || v.length > n) throw new Error('bad set'); return v; }, col = v => { if (!Number.isInteger(v) || v < 0 || v > 15) throw new Error('bad set'); return v; };
    const kit = p => { if (!Array.isArray(p) || p.length !== 5 || !'O#'.includes(p[0]) || !['liso', 'rayas', 'aros', 'mitad', 'cuartos', 'diagonal', 'franja', 'banda', 'pecho'].includes(p[1]) || !['#', 'O', 'o', '.'].includes(p[2]) || !['O', '#'].includes(p[3]) || !['O', '#'].includes(p[4]) || p[0] === '') throw new Error('bad set'); return p.slice(); };
    if (!Array.isArray(s.clubs) || s.clubs.length !== 40 || !Array.isArray(s.start)) throw new Error('bad set');
    return { title: str(s.title, 40), start: s.start.slice(0, 40).map(n => str(n, 40)), clubs: s.clubs.map(c => { const o = { name: str(c.name, 40), country: str(c.country || '', 40), home: col(c.home), homeKit: kit(c.homeKit), away: col(c.away), awayKit: kit(c.awayKit) }; if (c.crest) o.crest = str(c.crest, 40); if (c.pixels) o.pixels = str(c.pixels, 20000); return o; }) };
  }
  const plain = s => JSON.stringify([s.title, s.start, s.clubs.map(c => [c.name, c.country, c.home, c.homeKit, c.away, c.awayKit, c.crest || c.name, c.pixels || 0])]);

  // ---- cartridge
  function build([titleImg, gameImg], set, reference = false) { // reference: with the first signature, to compare with the original cartridges
    const bad = check(set).filter(x => x[0] !== 'clash'); if (bad.length) throw new Error('Invalid set: ' + JSON.stringify(bad));
    const euro = plain(set) === plain(preset(0)), E = D.engine[euro ? 0 : 1], put = (m, l) => { for (const [a, b] of l) m.set(dec(b), a); };
    const clubs = set.clubs, pats = patterns(clubs), index = p => pats.findIndex(q => q.join() === p.join()), start = set.start.map(n => clubs.findIndex(c => c.name === n));
    let t = titleImg.slice(); put(t, E.parche_titulo); t = title(t);
    const g = gameImg.slice(), sheet = gameImg.slice(0xcf00, 0xeb00); put(g, E.parche_juego);
    g.fill(0, 0xcf00, 0xeb00); put(g, E.extension); start.forEach((n, i) => { g[E.club + i] = g[E.own + i] = n; g.set(ascii(set.start[i], 12), 0x12ac + 13 * i); });
    g.set(g.slice(0x2fdb, 0x2fe3), 0x3023); // this copy came without the second joystick
    let i = find(g, [0x85, 32, 73, 73, 0x82, 0x86, 0x1a, 0]); if (i < 0) throw new Error('title text'); g.set([0x85, 32, 73, 73, 73], i);
    const S = s => [...s].map(c => c.charCodeAt(0)), foot = [0x86, 2, 0x15, ...S('UP DOWN  MOVE'), 6, 2, 0x17, ...S('FIRE  SELECT'), 2], end = g.indexOf(255, 0x1273); g.fill(2, 0x1273, end); g.set(foot, 0x1273);
    if (!euro) { const n = [254, 0, 238, 254, 254, 254, 222, 222]; g.set([...n, ...n], 0x08e0 + 56 * 8); g[0x5f91] = 0x56; } // the letter Ñ
    const romh = new Uint8Array(8192).fill(255); for (const [a, b] of E.cartucho) romh.set(dec(b), a - 0xe000); romh.set(dec(D.eapi), 0x1800);
    const kits = pats.map(p => cat(Array.from({ length: 42 }, (_, k) => writeSprite(dress(readSprite(sheet, k + 4), p))))), out = [];
    const chip = (n, at, d) => { out.push(Uint8Array.of(67, 72, 73, 80, 0, 0, d.length + 16 >> 8, d.length + 16 & 255, 0, 2, n >> 8, n & 255, at >> 8, 0, d.length >> 8, d.length & 255), d); };
    const cart = euro ? 'MATCH DAY III' : ('MATCH DAY III ' + set.title.replace(/Ñ/g, 'N')).slice(0, 32), head = new Uint8Array(64);
    head.set(S('C64 CARTRIDGE   ')); head.set([0, 0, 0, 64, 1, 0, 0, 32, 1, 0], 16); head.set(S(cart), 32); out.push(head);
    chip(0, 0x8000, new Uint8Array(8192).fill(255)); chip(0, 0xa000, romh);
    let b = 1; const add = d => chip(b++, 0x8000, d); for (const m of [t, g]) for (let k = 0; k < 8; k++) add(m.slice(k * 8192, k * 8192 + 8192));
    add(bank(sheet)); for (let k = 0; k < 7; k++) add(bank(cat(kits.slice(3 * k, 3 * k + 3))));
    add(bank(cat(clubs.map(c => cat([ascii(c.name, 12), [255], ascii(c.country || '', 12), [255], [c.home | family(c.home, c.homeKit) << 4, index(c.homeKit), c.away | family(c.away, c.awayKit) << 4, index(c.awayKit), 0, 0]].map(x => Uint8Array.from(x)))))));
    const [bm, rest] = intro(titleImg, set.title, reference); add(bm); const r2 = bank(rest); r2.set(dec(D.strip), 0x800); add(r2);
    const stat = n => { const d = dec(D.screens[n]); return bank(d, d[d.length - 1]); }; for (let n = 29; n <= 36; n++) add(stat(n));
    const cr = clubs.map(crestBlock); for (let k = 0; k < 14; k++) add(bank(cat(cr.slice(3 * k, 3 * k + 3))));
    const [spr, ta, tb] = penaltySprites(pats), cup = bank(dec(D.cup)); cup.set(spr, 0x800); add(stat(51)); add(cup); add(stat(53)); add(stat(54));
    const code = dec(E.head); for (const mv of E.moves) code[mv[0]] = mv[pats.length]; add(bank(cat([code, Uint8Array.from(ta), Uint8Array.from(tb), dec(E.tail)])));
    add(bank(cat(clubs.map(c => cat([icon(c, 4), icon(c, 2)])))));
    return cat(out);
  }
  return { load, read, withPicture, images, build, check, clean, simplify, preset, crest, encodeCrest, crestBlock, icon, patterns, family, programs, unpack, hex, dec, dress, readSprite, get data() { return D; } };
})();
if (typeof module !== 'undefined') module.exports = MD3;
