// A very small C64 around the 6502: enough for a copy of the game, whoever released it, to run its intro, unpack itself
// and load its other files. No ROMs: the few KERNAL calls that matter are answered here and the rest simply return.
'use strict';
const core6502 = typeof Cpu !== 'undefined' ? { Cpu, OP, MODE } : require('./cpu.js');
class C64 extends core6502.Cpu {
  constructor(files) {
    super(new Uint8Array(65536)); this.files = files; this.cy = 0; this.line = 0; this.frame = 0; this.irq = 0; this.name = ''; this.loads = 0; this.log = [];
    const m = this.m; m[0] = 0x2f; m[1] = 0x37; m[0x2b] = 1; m[0x2c] = 8; m[0x37] = 0; m[0x38] = 0xa0; m[0xba] = 8; m[0x288] = 4; m[0xd021 - 0xd021] = 0x2f;
    this.vectors(); m.fill(32, 0x400, 0x7e8); this.io[0x11] = 0x1b; this.io[0x16] = 0xc8; this.io[0x18] = 0x15; this.io[0xd00] = 0x97; this.cia = 1; 
    this.cost = Uint8Array.from({ length: 256 }, (_, o) => { const k = core6502.MODE[o], n = core6502.OP[o]; if (!n) return 4; if (n === 'JSR' || n === 'RTS' || n === 'RTI') return 6; if (n === 'JMP') return k === 'I' ? 5 : 3; if (n === 'PHA' || n === 'PHP') return 3; if (n === 'PLA' || n === 'PLP') return 4;
      const rmw = 'ASL LSR ROL ROR INC DEC SLO RLA SRE RRA DCP ISC'.includes(n) && k !== 'A' ? 2 : 0; return { z: 3, x: 4, y: 4, a: 4, X: rmw ? 5 : 4, Y: rmw || n === 'STA' ? 5 : 4, i: 6, j: n === 'STA' ? 6 : 5, r: 3 }[k] + rmw || 2; });
  }
  vectors() {
    const v = [0xea31, 0xfe66, 0xfe47, 0xf34a, 0xf291, 0xf20e, 0xf250, 0xf333, 0xf157, 0xf1ca, 0xf6ed, 0xf13e, 0xf32f, 0xfe66, 0xf4a5, 0xf5ed]; v.forEach((a, i) => { this.m[0x314 + 2 * i] = a & 255; this.m[0x315 + 2 * i] = a >> 8; });
    [0xe38b, 0xa483, 0xa57c, 0xa71a, 0xa7e4, 0xae86].forEach((a, i) => { this.m[0x300 + 2 * i] = a & 255; this.m[0x301 + 2 * i] = a >> 8; });
  }
  get ioOn() { return (this.m[1] & 3) && (this.m[1] & 4); }
  get held() { return (this.frame >> 2) % 4 === 3; }                    // space and fire, held for a moment now and then
  rd(a) {
    if (a >= 0xd000 && a < 0xe000 && this.ioOn) {
      if (a < 0xd400) a = 0xd000 | a & 63; const l = this.line;
      switch (a) {
        case 0xd012: return l & 255; case 0xd011: return this.io[0x11] & 127 | (l >> 8) << 7; case 0xd019: return this.irq | 0x70 | (this.irq ? 128 : 0);
        case 0xdc00: return this.held ? 0x6f : 0x7f; case 0xdc01: return this.held && !(this.io[0xc00] & 128) ? (this.frame >> 10 & 1 ? 0x7f : 0xef) : 0xff; // some want RUN/STOP
        case 0xdc0d: { const r = this.cia1 ? 0x81 : 0; this.cia1 = 0; return r; } case 0xdd0d: return 0; case 0xd01e: case 0xd01f: return 0;
        case 0xdc04: case 0xdd04: return this.cy & 255; case 0xdc05: case 0xdd05: return this.cy >> 8 & 255; case 0xdd00: return this.io[0xd00] & 63 | 0xc0; case 0xd41b: return this.cy * 7 & 255;
      }
      return a >= 0xd800 && a < 0xdc00 ? this.io[a - 0xd000] | 0xf0 : this.io[a - 0xd000];
    }
    return this.m[a];
  }
  wr(a, v) {
    if (a >= 0xd000 && a < 0xe000 && this.ioOn) {
      if (a < 0xd400) a = 0xd000 | a & 63;
      if (a === 0xd019) { this.irq &= ~v; return; } if (a === 0xdc0d) { if (v & 128) this.cia |= v & 1; else this.cia &= ~v; return; }
      this.io[a - 0xd000] = v;
    } else this.m[a] = v;
  }
  keys() { const h = this.held; this.io[0xc00] = 0x7f; this.m[0xc5] = this.m[0xcb] = h ? 60 : 64; if (h && !this.m[0xc6]) { this.m[0xc6] = 1; this.m[0x277] = 32; } }
  ret() { const l = this.pull(); this.pc = (l | this.pull() << 8) + 1 & 0xffff; }
  load() {
    const pat = this.name.replace(/^[@$]?\d*:/, '').trimEnd().replace(/,.*$/, ''), star = pat.indexOf('*'), test = n => star >= 0 ? n.startsWith(pat.slice(0, star)) : n === pat;
    const f = this.files.find(f => test(f.name)) || (this.files.length === this.loads + 2 && !pat ? this.files[this.loads + 1] : null); this.log.push(`load "${pat}" ${f ? 'ok' : 'missing'}`);
    if (!f) { this.c = 1; this.a = 4; return; } this.loads++;
    const at = this.sa ? f.at : this.x | this.y << 8, e = at + f.data.length; for (let i = 0; i < f.data.length; i++) this.m[at + i & 0xffff] = f.data[i];
    this.c = 0; this.x = e & 255; this.y = e >> 8; this.m[0xae] = this.x; this.m[0xaf] = this.y; this.m[0x90] = 0x40; this.a = 0;
  }
  basic() { // the SYS of the BASIC line
    const m = this.m; let s = '', p = (m[0x2b] | m[0x2c] << 8) + 4; for (let i = p; i < p + 150; i++) s += String.fromCharCode(m[i]); const r = /\x9e[\s(]*(\d+)/.exec(s); if (!r) return false;
    this.pc = +r[1]; this.s = 0xf6; return true;
  }
  romCall(pc) {
    const m = this.m; if (pc < 0xc000) {
      if (pc === 0xa7ae || pc === 0xa871 || pc === 0xa7ea || pc === 0xa474 || pc === 0xa483) { if (!this.basic()) throw new Error('back to BASIC'); return; } return this.ret();
    }
    switch (pc) {
      case 0xea31: case 0xea34: case 0xea7e: case 0xea81: case 0xfebc: this.cia1 = 0; this.y = this.pull(); this.x = this.pull(); this.a = this.pull(); this.p = this.pull(); { const l = this.pull(); this.pc = l | this.pull() << 8; } this.rest = 1; if (pc < 0xea81) this.keys(); return;
      case 0xffbd: case 0xfdf9: { let n = ''; for (let i = 0; i < this.a; i++) n += String.fromCharCode(m[(this.x | this.y << 8) + i & 0xffff]); this.name = n; m[0xb7] = this.a; m[0xbb] = this.x; m[0xbc] = this.y; break; }
      case 0xffba: case 0xfe00: this.sa = this.y; m[0xb8] = this.a; m[0xba] = this.x; m[0xb9] = this.y; break;
      case 0xffd5: case 0xf49e: case 0xf4a5: { this.sa = m[0xb9]; let n = ''; for (let i = 0; i < m[0xb7]; i++) n += String.fromCharCode(m[(m[0xbb] | m[0xbc] << 8) + i & 0xffff]); this.name = n; if (pc === 0xf4a5) { this.x = m[0xc3]; this.y = m[0xc4]; } this.load(); break; }
      case 0xffe4: case 0xf13e: case 0xf142: this.a = this.nz(m[0xc6] || this.held ? 32 : 0); m[0xc6] = 0; break; case 0xff9f: case 0xea87: this.keys(); break;
      case 0xffe1: case 0xf6ed: this.a = this.nz(255); break; case 0xff8a: case 0xfd15: this.vectors(); break; case 0xff84: case 0xfda3: this.cia = 1; m[1] = 0x37; break;
      case 0xff81: case 0xe518: case 0xff5b: case 0xe5a0: this.io[0x11] = 0x1b; this.io[0x16] = 0xc8; this.io[0x18] = 0x15; this.io[0x15] = 0; if (pc !== 0xe5a0) m.fill(32, 0x400, 0x7e8); break;
      case 0xe544: m.fill(32, 0x400, 0x7e8); break; case 0xfce2: throw new Error('reset');
    }
    this.ret();
  }
  tick() {
    const m = this.m, pc = this.pc;
    this.cy += this.cost[m[pc]]; if (this.cy >= 63) { this.cy -= 63; if (++this.line === 312) { this.line = 0; this.frame++; if (this.cia & 1) this.cia1 = 1; } if (this.line === (this.io[0x12] | (this.io[0x11] & 128) << 1)) this.irq |= 1; }
    if (this.rest) this.rest = 0; else if (!this.i && ((this.irq & this.io[0x1a] & 1) || this.cia1 && this.cia & 1)) {
      this.push(pc >> 8); this.push(pc & 255); this.push(this.p & 0xef); this.i = 1;
      if (m[1] & 2) { this.push(this.a); this.push(this.x); this.push(this.y); this.pc = m[0x314] | m[0x315] << 8; m[0xa2]++; } else this.pc = m[0xfffe] | m[0xffff] << 8; return;
    }
    if ((pc >= 0xe000 && (m[1] & 2)) || (pc >= 0xa000 && pc < 0xc000 && (m[1] & 3) === 3)) { this.romCall(pc); return; }
    const op = m[pc]; if (op === 0x40) this.rest = 1; // one instruction always runs between two interrupts
    else if ((op & 15) === 14 && op < 0xff && m[pc + 1] === 0x19 && m[pc + 2] === 0xd0 && (op & 0x1f) === 14 && (op < 0x80 || op >= 0xc0) && this.ioOn) this.irq = 0; // INC $D019 also writes the old value
    this.step();
  }
}
if (typeof module !== 'undefined') module.exports = { C64 };
