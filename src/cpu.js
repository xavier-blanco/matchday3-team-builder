// Minimal 6502, enough to let the player's own copy of the game unpack itself.
// There is no KERNAL here: calls into ROM simply return.
'use strict';
const MODE = {}, OP = {};
(function () {
  const t = {
    ADC: '69# 65z 75x 6da 7dX 79Y 61i 71j', AND: '29# 25z 35x 2da 3dX 39Y 21i 31j', ASL: '0aA 06z 16x 0ea 1eX',
    BCC: '90r', BCS: 'b0r', BEQ: 'f0r', BNE: 'd0r', BMI: '30r', BPL: '10r', BVC: '50r', BVS: '70r', BIT: '24z 2ca', BRK: '00-',
    CLC: '18-', CLD: 'd8-', CLI: '58-', CLV: 'b8-', SEC: '38-', SED: 'f8-', SEI: '78-', NOP: 'ea- 04z 44z 64z 0ca 14x 34x 54x 74x d4x f4x 80# 82# c2# e2# 1a- 3a- 5a- 7a- da- fa- 1cX 3cX 5cX 7cX dcX fcX',
    CMP: 'c9# c5z d5x cda ddX d9Y c1i d1j', CPX: 'e0# e4z eca', CPY: 'c0# c4z cca', DEC: 'c6z d6x cea deX', DEX: 'ca-', DEY: '88-',
    EOR: '49# 45z 55x 4da 5dX 59Y 41i 51j', INC: 'e6z f6x eea feX', INX: 'e8-', INY: 'c8-', JMP: '4ca 6cI', JSR: '20a',
    LDA: 'a9# a5z b5x ada bdX b9Y a1i b1j', LDX: 'a2# a6z b6y aea beY', LDY: 'a0# a4z b4x aca bcX', LSR: '4aA 46z 56x 4ea 5eX',
    ORA: '09# 05z 15x 0da 1dX 19Y 01i 11j', PHA: '48-', PHP: '08-', PLA: '68-', PLP: '28-', ROL: '2aA 26z 36x 2ea 3eX',
    ROR: '6aA 66z 76x 6ea 7eX', RTI: '40-', RTS: '60-', SBC: 'e9# e5z f5x eda fdX f9Y e1i f1j', STA: '85z 95x 8da 9dX 99Y 81i 91j',
    SLO: '07z 17x 0fa 1fX 1bY 03i 13j', RLA: '27z 37x 2fa 3fX 3bY 23i 33j', SRE: '47z 57x 4fa 5fX 5bY 43i 53j', RRA: '67z 77x 6fa 7fX 7bY 63i 73j', SAX: '87z 97y 8fa 83i', LAX: 'a7z b7y afa bfY a3i b3j', DCP: 'c7z d7x cfa dfX dbY c3i d3j', ISC: 'e7z f7x efa ffX fbY e3i f3j', ANC: '0b# 2b#', ALR: '4b#', SBX: 'cb#',
    STX: '86z 96y 8ea', STY: '84z 94x 8ca', TAX: 'aa-', TAY: 'a8-', TSX: 'ba-', TXA: '8a-', TXS: '9a-', TYA: '98-'
  };
  for (const n in t) for (const s of t[n].split(' ')) { const c = parseInt(s.slice(0, 2), 16); OP[c] = n; MODE[c] = s[2]; }
})();
class Cpu {
  constructor(mem) { this.m = mem; this.a = this.x = this.y = 0; this.s = 0xff; this.pc = 0; this.n = this.z = this.c = this.v = this.d = 0; this.i = 0; this.steps = 0; this.io = new Uint8Array(4096); this.rom = {}; }
  rd(a) {
    if (a >= 0xd000 && a < 0xe000 && (this.m[1] & 3) && (this.m[1] & 4)) {
      if (a === 0xd012) return (this.steps >> 5) & 255;
      if (a === 0xd011) return this.io[0x11] & 127 | ((this.steps >> 13) & 1) << 7;
      if (a === 0xdc00 || a === 0xdc01) return 255;
      return this.io[a - 0xd000];
    }
    return this.m[a];
  }
  wr(a, v) { if (a >= 0xd000 && a < 0xe000 && (this.m[1] & 3) && (this.m[1] & 4)) this.io[a - 0xd000] = v; else this.m[a] = v; }
  get p() { return this.n << 7 | this.v << 6 | 0x30 | this.d << 3 | this.i << 2 | this.z << 1 | this.c; }
  set p(b) { this.n = b >> 7; this.v = b >> 6 & 1; this.d = b >> 3 & 1; this.i = b >> 2 & 1; this.z = b >> 1 & 1; this.c = b & 1; }
  push(v) { this.m[0x100 + this.s] = v; this.s = this.s - 1 & 255; }
  pull() { this.s = this.s + 1 & 255; return this.m[0x100 + this.s]; }
  nz(v) { this.n = v >> 7; this.z = v === 0 ? 1 : 0; return v; }
  step() {
    const m = this.m; this.steps++;
    const pc = this.pc, romOn = (pc >= 0xe000 && (m[1] & 2)) || (pc >= 0xa000 && pc < 0xc000 && (m[1] & 3) === 3);
    if (romOn) { this.rom[pc] = (this.rom[pc] || 0) + 1; const l = this.pull(); this.pc = (l | this.pull() << 8) + 1 & 0xffff; return; }
    const op = m[pc], n = OP[op], k = MODE[op]; if (!n) throw new Error('opcode ' + op.toString(16) + ' at ' + pc.toString(16));
    const b = m[pc + 1 & 0xffff], w = b | m[pc + 2 & 0xffff] << 8; let a = 0, len = 2;
    switch (k) {
      case '-': case 'A': len = 1; break; case '#': a = pc + 1; break; case 'z': a = b; break; case 'x': a = b + this.x & 255; break; case 'y': a = b + this.y & 255; break;
      case 'a': a = w; len = 3; break; case 'X': a = w + this.x & 0xffff; len = 3; break; case 'Y': a = w + this.y & 0xffff; len = 3; break;
      case 'i': { const q = b + this.x & 255; a = m[q] | m[q + 1 & 255] << 8; break; } case 'j': a = (m[b] | m[b + 1 & 255] << 8) + this.y & 0xffff; break;
      case 'I': a = this.rd(w) | this.rd(w & 0xff00 | w + 1 & 255) << 8; len = 3; break; case 'r': a = pc + 2 + (b << 24 >> 24) & 0xffff;
    }
    this.pc = pc + len & 0xffff; const R = () => k === '#' ? m[a] : this.rd(a);
    const cmp = r => { const t = r - R(); this.c = t >= 0 ? 1 : 0; this.nz(t & 255); }, br = f => { if (f) this.pc = a; };
    const rmw = f => { if (k === 'A') this.a = this.nz(f(this.a)); else this.wr(a, this.nz(f(this.rd(a)))); };
    const adc = (v, sub) => {
      if (this.d) { // only intros count in decimal
        const c = this.c; if (sub) { v ^= 255; let l = (this.a & 15) - (v & 15) - 1 + c, h = (this.a >> 4) - (v >> 4); if (l < 0) { l += 10; h--; } if (h < 0) h += 10; this.c = this.a - v - 1 + c >= 0 ? 1 : 0; this.a = this.nz((h << 4 | l) & 255); }
        else { let l = (this.a & 15) + (v & 15) + c, h = (this.a >> 4) + (v >> 4); if (l > 9) { l -= 10; h++; } this.c = h > 9 ? 1 : 0; if (h > 9) h -= 10; this.a = this.nz((h << 4 | l) & 255); } return;
      }
      const t = this.a + v + this.c; this.v = (~(this.a ^ v) & (this.a ^ t) & 128) >> 7; this.c = t >> 8; this.a = this.nz(t & 255);
    };
    switch (n) {
      case 'LDA': this.a = this.nz(R()); break; case 'LDX': this.x = this.nz(R()); break; case 'LDY': this.y = this.nz(R()); break;
      case 'STA': this.wr(a, this.a); break; case 'STX': this.wr(a, this.x); break; case 'STY': this.wr(a, this.y); break;
      case 'ADC': adc(R()); break; case 'SBC': adc(R() ^ 255, 1); break;
      case 'AND': this.a = this.nz(this.a & R()); break; case 'ORA': this.a = this.nz(this.a | R()); break; case 'EOR': this.a = this.nz(this.a ^ R()); break;
      case 'CMP': cmp(this.a); break; case 'CPX': cmp(this.x); break; case 'CPY': cmp(this.y); break;
      case 'BIT': { const v = R(); this.n = v >> 7; this.v = v >> 6 & 1; this.z = v & this.a ? 0 : 1; break; }
      case 'ASL': rmw(v => { this.c = v >> 7; return v << 1 & 255; }); break; case 'LSR': rmw(v => { this.c = v & 1; return v >> 1; }); break;
      case 'ROL': rmw(v => { const c = this.c; this.c = v >> 7; return v << 1 & 255 | c; }); break; case 'ROR': rmw(v => { const c = this.c; this.c = v & 1; return v >> 1 | c << 7; }); break;
      case 'INC': this.wr(a, this.nz(this.rd(a) + 1 & 255)); break; case 'DEC': this.wr(a, this.nz(this.rd(a) - 1 & 255)); break;
      case 'INX': this.x = this.nz(this.x + 1 & 255); break; case 'INY': this.y = this.nz(this.y + 1 & 255); break;
      case 'DEX': this.x = this.nz(this.x - 1 & 255); break; case 'DEY': this.y = this.nz(this.y - 1 & 255); break;
      case 'TAX': this.x = this.nz(this.a); break; case 'TAY': this.y = this.nz(this.a); break; case 'TXA': this.a = this.nz(this.x); break; case 'TYA': this.a = this.nz(this.y); break;
      case 'TSX': this.x = this.nz(this.s); break; case 'TXS': this.s = this.x; break;
      case 'PHA': this.push(this.a); break; case 'PHP': this.push(this.p); break; case 'PLA': this.a = this.nz(this.pull()); break; case 'PLP': this.p = this.pull(); break;
      case 'JMP': this.pc = a; break; case 'JSR': { const r = pc + 2; this.push(r >> 8); this.push(r & 255); this.pc = a; break; }
      case 'RTS': { const l = this.pull(); this.pc = (l | this.pull() << 8) + 1 & 0xffff; break; } case 'RTI': { this.p = this.pull(); const l = this.pull(); this.pc = l | this.pull() << 8; break; }
      case 'BCC': br(!this.c); break; case 'BCS': br(this.c); break; case 'BEQ': br(this.z); break; case 'BNE': br(!this.z); break; case 'BMI': br(this.n); break; case 'BPL': br(!this.n); break; case 'BVC': br(!this.v); break; case 'BVS': br(this.v); break;
      case 'CLC': this.c = 0; break; case 'SEC': this.c = 1; break; case 'CLD': this.d = 0; break; case 'SED': this.d = 1; break; case 'CLI': this.i = 0; break; case 'SEI': this.i = 1; break; case 'CLV': this.v = 0; break; case 'NOP': break;
      case 'SLO': { const v = this.rd(a); this.c = v >> 7; this.wr(a, v << 1 & 255); this.a = this.nz(this.a | v << 1 & 255); break; } case 'RLA': { const v = this.rd(a), w = v << 1 & 255 | this.c; this.c = v >> 7; this.wr(a, w); this.a = this.nz(this.a & w); break; }
      case 'SRE': { const v = this.rd(a); this.c = v & 1; this.wr(a, v >> 1); this.a = this.nz(this.a ^ v >> 1); break; } case 'RRA': { const v = this.rd(a), w = v >> 1 | this.c << 7; this.c = v & 1; this.wr(a, w); adc(w); break; }
      case 'SAX': this.wr(a, this.a & this.x); break; case 'LAX': this.a = this.x = this.nz(this.rd(a)); break; case 'DCP': { const v = this.rd(a) - 1 & 255; this.wr(a, v); const t = this.a - v; this.c = t >= 0 ? 1 : 0; this.nz(t & 255); break; }
      case 'ISC': { const v = this.rd(a) + 1 & 255; this.wr(a, v); adc(v ^ 255, 1); break; } case 'ANC': this.a = this.nz(this.a & R()); this.c = this.n; break; case 'ALR': { const v = this.a & R(); this.c = v & 1; this.a = this.nz(v >> 1); break; }
      case 'SBX': { const t = (this.a & this.x) - R(); this.c = t >= 0 ? 1 : 0; this.x = this.nz(t & 255); break; }
      case 'BRK': throw new Error('BRK at ' + pc.toString(16));
    }
  }
  run(stop, max) { for (let i = 0; i < max; i++) { if (this.pc === stop) return true; this.step(); } return false; }
}
if (typeof module !== 'undefined') module.exports = { Cpu, OP, MODE };
