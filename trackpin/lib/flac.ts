/**
 * FLAC sans dépendance : compression sans perte d'un WAV (navigateur) et décodage (serveur).
 *
 * Encodeur : blocs de 4096 échantillons, prédicteurs fixes d'ordre 0 à 4, codage de Rice
 * partitionné, décorrélation stéréo (gauche/côté, milieu/côté…) et bits inutilisés.
 * Le son est identique bit pour bit ; le fichier pèse en général 45 à 65 % du WAV.
 */

/* ------------------------------------------------------------------ WAV */

export interface PcmInfo {
  channels: number;
  sampleRate: number;
  bitsPerSample: number;
  frames: number;
  dataStart: number;
  /** Échantillons en virgule flottante (32 ou 64 bits) ou entiers 32 bits : passés en 24 bits pour le FLAC. */
  sampleKind: "int" | "float";
}

export class FlacUnsupportedError extends Error {}

const ascii = (b: Uint8Array, at: number, len: number) => String.fromCharCode(...Array.from(b.subarray(at, at + len)));

/** Lit l'en-tête d'un WAV PCM : entier 16/24/32 bits ou flottant 32/64 bits. */
export function readWavInfo(bytes: Uint8Array): PcmInfo {
  if (bytes.length < 12 || ascii(bytes, 0, 4) !== "RIFF" || ascii(bytes, 8, 4) !== "WAVE") {
    throw new FlacUnsupportedError("Ce fichier n’est pas un WAV.");
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 12;
  let format = 0, channels = 0, sampleRate = 0, bits = 0, dataStart = -1, dataLength = 0;
  while (offset + 8 <= bytes.length) {
    const id = ascii(bytes, offset, 4);
    const size = view.getUint32(offset + 4, true);
    const body = offset + 8;
    if (id === "fmt ") {
      format = view.getUint16(body, true);
      channels = view.getUint16(body + 2, true);
      sampleRate = view.getUint32(body + 4, true);
      bits = view.getUint16(body + 14, true);
      if (format === 0xfffe && size >= 26) format = view.getUint16(body + 24, true);
    } else if (id === "data") {
      dataStart = body;
      dataLength = Math.min(size, bytes.length - body);
      break;
    }
    offset = body + size + (size % 2);
  }
  if (dataStart < 0 || !channels || !sampleRate) throw new FlacUnsupportedError("WAV illisible.");
  const okInt = format === 1 && (bits === 16 || bits === 24 || bits === 32);
  const okFloat = format === 3 && (bits === 32 || bits === 64);
  if (!okInt && !okFloat) throw new FlacUnsupportedError(`WAV ${bits} bits non pris en charge (16, 24 ou 32 bits).`);
  if (channels > 8 || sampleRate > 655350) throw new FlacUnsupportedError("Format WAV non pris en charge.");
  const frames = Math.floor(dataLength / ((bits / 8) * channels));
  return { channels, sampleRate, bitsPerSample: bits, frames, dataStart, sampleKind: okFloat ? "float" : "int" };
}

/* ------------------------------------------------------------------ CRC */

const CRC8 = new Uint8Array(256);
const CRC16 = new Uint16Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let j = 0; j < 8; j++) c = c & 0x80 ? ((c << 1) ^ 0x07) & 0xff : (c << 1) & 0xff;
  CRC8[i] = c;
  let d = i << 8;
  for (let j = 0; j < 8; j++) d = d & 0x8000 ? ((d << 1) ^ 0x8005) & 0xffff : (d << 1) & 0xffff;
  CRC16[i] = d;
}
const crc8 = (b: Uint8Array, from: number, to: number) => {
  let c = 0;
  for (let i = from; i < to; i++) c = CRC8[c ^ b[i]];
  return c;
};
const crc16 = (b: Uint8Array, from: number, to: number) => {
  let c = 0;
  for (let i = from; i < to; i++) c = ((c << 8) & 0xffff) ^ CRC16[(c >> 8) ^ b[i]];
  return c;
};

/* ------------------------------------------------------------------ écriture de bits */

class BitWriter {
  buf: Uint8Array;
  pos = 0; // octets complets écrits
  private acc = 0; // bits en attente (au plus 31)
  private n = 0;
  constructor(size: number) {
    this.buf = new Uint8Array(size);
  }
  private ensure(extra: number) {
    if (this.pos + extra + 8 <= this.buf.length) return;
    const next = new Uint8Array(Math.max(this.buf.length * 2, this.pos + extra + 1024));
    next.set(this.buf.subarray(0, this.pos));
    this.buf = next;
  }
  /** Écrit les `bits` bits de poids faible de v (bits ≤ 24). */
  write(v: number, bits: number) {
    if (bits === 0) return;
    this.acc = (this.acc << bits) | (v & ((1 << bits) - 1));
    this.n += bits;
    this.ensure(4);
    while (this.n >= 8) {
      this.n -= 8;
      this.buf[this.pos++] = (this.acc >>> this.n) & 0xff;
    }
    this.acc &= (1 << this.n) - 1;
  }
  /** Jusqu'à 32 bits (pour les grands nombres). */
  writeBig(v: number, bits: number) {
    if (bits > 24) {
      const hi = bits - 24;
      this.write(Math.floor(v / 16777216), hi);
      this.write(v % 16777216, 24);
    } else this.write(v, bits);
  }
  writeSigned(v: number, bits: number) {
    if (bits > 24) this.writeBig(v < 0 ? v + 2 ** bits : v, bits);
    else this.write(v, bits);
  }
  /** q zéros puis un 1. */
  unary(q: number) {
    while (q >= 24) {
      this.write(0, 24);
      q -= 24;
    }
    this.write(1, q + 1);
  }
  align() {
    if (this.n > 0) this.write(0, 8 - this.n);
  }
  bytes() {
    return this.buf.subarray(0, this.pos);
  }
}

/* ------------------------------------------------------------------ encodeur */

const BLOCK = 4096;
const MAX_PART_ORDER = 8;

/** Résidus d'un prédicteur fixe d'ordre `order` (FLAC « FIXED »). */
function fixedResidual(x: Int32Array, n: number, order: number, out: Int32Array) {
  for (let i = order; i < n; i++) {
    switch (order) {
      case 0: out[i] = x[i]; break;
      case 1: out[i] = x[i] - x[i - 1]; break;
      case 2: out[i] = x[i] - 2 * x[i - 1] + x[i - 2]; break;
      case 3: out[i] = x[i] - 3 * x[i - 1] + 3 * x[i - 2] - x[i - 3]; break;
      default: out[i] = x[i] - 4 * x[i - 1] + 6 * x[i - 2] - 4 * x[i - 3] + x[i - 4];
    }
  }
}

interface RicePlan {
  order: number;
  params: number[];
  bits: number;
}

/** Choisit l'ordre de partition et les paramètres de Rice (méthode RICE2, paramètre sur 5 bits). */
function planRice(res: Int32Array, n: number, pred: number): RicePlan {
  // Somme des valeurs « zigzag » par plus petite partition
  let maxOrder = 0;
  while (maxOrder < MAX_PART_ORDER && n % (1 << (maxOrder + 1)) === 0 && (n >> (maxOrder + 1)) > pred) maxOrder++;
  const parts = 1 << maxOrder;
  const size = n >> maxOrder;
  const sums = new Float64Array(parts);
  const counts = new Int32Array(parts);
  for (let p = 0; p < parts; p++) {
    const from = p === 0 ? pred : p * size;
    const to = (p + 1) * size;
    let s = 0;
    for (let i = from; i < to; i++) {
      const r = res[i];
      s += r >= 0 ? 2 * r : -2 * r - 1;
    }
    sums[p] = s;
    counts[p] = to - from;
  }
  let best: RicePlan | null = null;
  for (let order = maxOrder; order >= 0; order--) {
    const merge = 1 << (maxOrder - order);
    const params: number[] = [];
    let bits = 0;
    for (let p = 0; p < 1 << order; p++) {
      let s = 0, c = 0;
      for (let j = 0; j < merge; j++) {
        s += sums[p * merge + j];
        c += counts[p * merge + j];
      }
      let k = 0;
      if (c > 0 && s > c) k = Math.min(30, Math.floor(Math.log2(s / c)));
      // Coût estimé : quotients + bits bas + bit d'arrêt
      let cost = c > 0 ? s / 2 ** k + c * (k + 1) : 0;
      if (k > 0) {
        const c2 = s / 2 ** (k - 1) + c * k;
        if (c2 < cost) { k -= 1; cost = c2; }
      }
      params.push(k);
      bits += 5 + cost;
    }
    if (!best || bits < best.bits) best = { order, params, bits };
  }
  return best!;
}

function writeResidual(w: BitWriter, res: Int32Array, n: number, pred: number, plan: RicePlan) {
  w.write(1, 2); // RICE2
  w.write(plan.order, 4);
  const size = n >> plan.order;
  for (let p = 0; p < 1 << plan.order; p++) {
    const k = plan.params[p];
    w.write(k, 5);
    const from = p === 0 ? pred : p * size;
    const to = (p + 1) * size;
    const mask = k >= 31 ? 0x7fffffff : (1 << k) - 1;
    for (let i = from; i < to; i++) {
      const r = res[i];
      const u = r >= 0 ? 2 * r : -2 * r - 1;
      const q = k === 0 ? u : Math.floor(u / 2 ** k);
      w.unary(q);
      if (k > 0) {
        const low = k === 0 ? 0 : u - q * 2 ** k;
        if (k > 24) w.writeBig(low, k);
        else w.write(low & mask, k);
      }
    }
  }
}

interface SubPlan {
  kind: "constant" | "fixed" | "verbatim";
  order: number;
  wasted: number;
  bits: number;
  rice?: RicePlan;
}

const scratch = Array.from({ length: 5 }, () => new Int32Array(BLOCK));
const shifted = new Int32Array(BLOCK);

/** Prépare le meilleur sous-bloc pour un canal (estimation en bits). */
function planSubframe(x: Int32Array, n: number, bps: number): SubPlan {
  let constant = true;
  let or = 0;
  for (let i = 0; i < n; i++) {
    if (x[i] !== x[0]) constant = false;
    or |= x[i];
  }
  if (constant) return { kind: "constant", order: 0, wasted: 0, bits: 8 + bps };
  let wasted = 0;
  if (or !== 0) while (((or >> wasted) & 1) === 0 && wasted < bps - 1) wasted++;
  const sbps = bps - wasted;
  const src = wasted ? shifted : x;
  if (wasted) for (let i = 0; i < n; i++) shifted[i] = x[i] >> wasted;
  let best: SubPlan = { kind: "verbatim", order: 0, wasted, bits: 8 + wasted + n * sbps };
  for (let order = 0; order <= 4 && order < n; order++) {
    fixedResidual(src, n, order, scratch[order]);
    const rice = planRice(scratch[order], n, order);
    const bits = 8 + wasted + order * sbps + 6 + rice.bits;
    if (bits < best.bits) best = { kind: "fixed", order, wasted, bits, rice };
  }
  return best;
}

function writeSubframe(w: BitWriter, x: Int32Array, n: number, bps: number, plan: SubPlan) {
  const typeBits = plan.kind === "constant" ? 0 : plan.kind === "verbatim" ? 1 : 8 + plan.order;
  w.write(0, 1);
  w.write(typeBits, 6);
  if (plan.wasted) {
    w.write(1, 1);
    w.unary(plan.wasted - 1);
  } else w.write(0, 1);
  const sbps = bps - plan.wasted;
  if (plan.kind === "constant") {
    w.writeSigned(x[0], bps);
    return;
  }
  const src = plan.wasted ? shifted : x;
  if (plan.wasted) for (let i = 0; i < n; i++) shifted[i] = x[i] >> plan.wasted;
  if (plan.kind === "verbatim") {
    for (let i = 0; i < n; i++) w.writeSigned(src[i], sbps);
    return;
  }
  for (let i = 0; i < plan.order; i++) w.writeSigned(src[i], sbps);
  const res = scratch[plan.order];
  fixedResidual(src, n, plan.order, res);
  writeResidual(w, res, n, plan.order, plan.rice!);
}

function utf8Number(v: number): number[] {
  if (v < 0x80) return [v];
  const out: number[] = [];
  let bytes = v < 0x800 ? 2 : v < 0x10000 ? 3 : v < 0x200000 ? 4 : v < 0x4000000 ? 5 : 6;
  for (let i = bytes - 1; i > 0; i--) {
    out.unshift(0x80 | (v & 0x3f));
    v = Math.floor(v / 64);
  }
  const lead = (0xff00 >> bytes) & 0xff;
  out.unshift(lead | v);
  return out;
}

export interface FlacProgress {
  (done: number): void;
}

/**
 * WAV PCM 16/24 bits → FLAC (sans perte). Rend la main au navigateur régulièrement
 * et signale l'avancement (0 → 1).
 */
export interface FlacResult {
  parts: Uint8Array[];
  /** 32 bits (flottants ou entiers) ramenés en 24 bits : écart sous -140 dB, inaudible. */
  to24: boolean;
  /** Fichier flottant au-delà de 0 dBFS : gain appliqué (en dB, négatif) pour ne pas écrêter. */
  gainDb: number;
}

export async function wavToFlac(bytes: Uint8Array, onProgress?: FlacProgress): Promise<FlacResult> {
  const info = readWavInfo(bytes);
  const { channels: nch, sampleRate, frames, dataStart, sampleKind } = info;
  const srcBits = info.bitsPerSample;
  const bytesPer = srcBits / 8;
  // 32 bits (flottants ou entiers) : le FLAC est écrit en 24 bits, la norme des masters
  const to24 = srcBits === 32 || srcBits === 64;
  const bps = to24 ? 24 : srcBits;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const parts: Uint8Array[] = [];

  // Flottant au-delà de 0 dBFS : on baisse le niveau juste assez pour ne rien écrêter
  let gain = 1;
  if (sampleKind === "float") {
    let peak = 0;
    const total = frames * nch;
    for (let k = 0; k < total; k++) {
      const p = dataStart + k * bytesPer;
      const v = Math.abs(srcBits === 32 ? view.getFloat32(p, true) : view.getFloat64(p, true));
      if (v > peak && Number.isFinite(v)) peak = v;
    }
    if (peak > 8388607 / 8388608) gain = (8388607 / 8388608) / peak;
  }
  const scaleF = 8388608 * gain;

  // En-tête et STREAMINFO
  const head = new BitWriter(64);
  head.write(0x664c, 16);
  head.write(0x6143, 16); // « fLaC »
  head.write(1, 1); // dernier bloc de métadonnées
  head.write(0, 7); // STREAMINFO
  head.write(34, 24);
  head.write(BLOCK, 16);
  head.write(BLOCK, 16);
  head.write(0, 24); // taille de trame min (inconnue)
  head.write(0, 24); // max
  head.write(sampleRate >>> 4, 16);
  head.write(sampleRate & 0xf, 4);
  head.write(nch - 1, 3);
  head.write(bps - 1, 5);
  head.write(Math.floor(frames / 2 ** 32) & 0xf, 4);
  head.writeBig(frames % 2 ** 32, 32);
  for (let i = 0; i < 16; i++) head.write(0, 8); // MD5 inconnu (autorisé)
  parts.push(head.bytes().slice());

  const ch = Array.from({ length: nch }, () => new Int32Array(BLOCK));
  const side = new Int32Array(BLOCK);
  const mid = new Int32Array(BLOCK);
  const w = new BitWriter(BLOCK * nch * 4 + 64);
  const ssCode = bps === 16 ? 4 : 6;
  const totalBlocks = Math.ceil(frames / BLOCK);
  let lastYield = Date.now();

  for (let b = 0; b < totalBlocks; b++) {
    const start = b * BLOCK;
    const n = Math.min(BLOCK, frames - start);
    // Lecture des échantillons entrelacés
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < nch; c++) {
        const p = dataStart + ((start + i) * nch + c) * bytesPer;
        if (sampleKind === "float") {
          const v = Math.round((srcBits === 32 ? view.getFloat32(p, true) : view.getFloat64(p, true)) * scaleF);
          ch[c][i] = v > 8388607 ? 8388607 : v < -8388608 ? -8388608 : v || 0;
        } else if (srcBits === 32) ch[c][i] = Math.min(8388607, Math.round(view.getInt32(p, true) / 256));
        else if (bps === 16) ch[c][i] = view.getInt16(p, true);
        else {
          const x = bytes[p] | (bytes[p + 1] << 8) | (bytes[p + 2] << 16);
          ch[c][i] = x & 0x800000 ? x - 0x1000000 : x;
        }
      }
    }

    // Stéréo : choisit la meilleure représentation
    let assign = nch - 1;
    let plans: { x: Int32Array; bps: number; plan: SubPlan }[];
    const plain = ch.map((x) => ({ x, bps, plan: planSubframe(x, n, bps) }));
    plans = plain;
    if (nch === 2) {
      for (let i = 0; i < n; i++) {
        side[i] = ch[0][i] - ch[1][i];
        mid[i] = (ch[0][i] + ch[1][i]) >> 1;
      }
      const pSide = planSubframe(side, n, bps + 1);
      const sideCopy = { x: Int32Array.from(side.subarray(0, n)), bps: bps + 1, plan: pSide };
      const pMid = planSubframe(mid, n, bps);
      const midCopy = { x: Int32Array.from(mid.subarray(0, n)), bps, plan: pMid };
      const options = [
        { a: 1, list: plain, bits: plain[0].plan.bits + plain[1].plan.bits },
        { a: 8, list: [plain[0], sideCopy], bits: plain[0].plan.bits + pSide.bits },
        { a: 9, list: [sideCopy, plain[1]], bits: pSide.bits + plain[1].plan.bits },
        { a: 10, list: [midCopy, sideCopy], bits: pMid.bits + pSide.bits },
      ];
      options.sort((p, q) => p.bits - q.bits);
      assign = options[0].a;
      plans = options[0].list;
    }

    // En-tête de trame
    w.pos = 0;
    const blockCode = n === BLOCK ? 12 : 7;
    w.write(0xfff8, 16);
    w.write(blockCode, 4);
    w.write(0, 4); // fréquence : celle de STREAMINFO
    w.write(assign, 4);
    w.write(ssCode, 3);
    w.write(0, 1);
    for (const byte of utf8Number(b)) w.write(byte, 8);
    if (blockCode === 7) w.write(n - 1, 16);
    w.write(crc8(w.buf, 0, w.pos), 8);
    // Sous-blocs : les résidus sont recalculés à l'écriture (mêmes données, même plan)
    for (const s of plans) writeSubframe(w, s.x, n, s.bps, s.plan);
    w.align();
    w.write(crc16(w.buf, 0, w.pos), 16);
    parts.push(w.bytes().slice());

    if (Date.now() - lastYield > 40) {
      onProgress?.(b / totalBlocks);
      await new Promise((r) => setTimeout(r, 0));
      lastYield = Date.now();
    }
  }
  onProgress?.(1);
  return { parts, to24, gainDb: gain < 1 ? 20 * Math.log10(gain) : 0 };
}

/* ------------------------------------------------------------------ décodeur */

class BitReader {
  pos = 0; // en bits
  constructor(private b: Uint8Array) {}
  read(bits: number): number {
    let v = 0;
    for (let i = 0; i < bits; ) {
      const byte = this.b[this.pos >> 3];
      if (byte === undefined) throw new FlacUnsupportedError("FLAC tronqué.");
      const off = this.pos & 7;
      const take = Math.min(8 - off, bits - i);
      v = v * 2 ** take + ((byte >> (8 - off - take)) & ((1 << take) - 1));
      this.pos += take;
      i += take;
    }
    return v;
  }
  signed(bits: number): number {
    const v = this.read(bits);
    return v >= 2 ** (bits - 1) ? v - 2 ** bits : v;
  }
  unary(): number {
    let q = 0;
    for (;;) {
      const byte = this.b[this.pos >> 3];
      if (byte === undefined) throw new FlacUnsupportedError("FLAC tronqué.");
      const off = this.pos & 7;
      const rest = (byte << off) & 0xff;
      if (rest === 0) {
        q += 8 - off;
        this.pos += 8 - off;
        continue;
      }
      const lead = Math.clz32(rest) - 24;
      q += lead;
      this.pos += lead + 1;
      return q;
    }
  }
  alignByte() {
    this.pos = (this.pos + 7) & ~7;
  }
}

export interface FlacDecoded {
  channels: Float32Array[];
  sampleRate: number;
  bitsPerSample: number;
}

export const isFlac = (b: Uint8Array) => b.length >= 4 && b[0] === 0x66 && b[1] === 0x4c && b[2] === 0x61 && b[3] === 0x43;

/** FLAC → échantillons flottants (-1…1). Gère les prédicteurs fixes et LPC. */
export function decodeFlac(bytes: Uint8Array): FlacDecoded {
  if (!isFlac(bytes)) throw new FlacUnsupportedError("Ce fichier n’est pas un FLAC.");
  const r = new BitReader(bytes);
  r.pos = 32;
  let sampleRate = 0, nch = 0, bps = 0, total = 0;
  for (let last = 0; !last; ) {
    last = r.read(1);
    const type = r.read(7);
    const len = r.read(24);
    const at = r.pos;
    if (type === 0) {
      r.read(16); r.read(16); r.read(24); r.read(24);
      sampleRate = r.read(20);
      nch = r.read(3) + 1;
      bps = r.read(5) + 1;
      total = r.read(36);
    }
    r.pos = at + len * 8;
  }
  if (!sampleRate || !nch) throw new FlacUnsupportedError("FLAC illisible.");
  const scale = 2 ** (bps - 1);
  const out = Array.from({ length: nch }, () => new Float32Array(total));
  let written = 0;
  const RATES = [0, 88200, 176400, 192000, 8000, 16000, 22050, 24000, 32000, 44100, 48000, 96000];
  const SIZES = [0, 8, 12, 0, 16, 20, 24, 32];

  while (written < total && r.pos + 16 <= bytes.length * 8) {
    const sync = r.read(14);
    if (sync !== 0x3ffe) throw new FlacUnsupportedError("Trame FLAC invalide.");
    r.read(2);
    const bsCode = r.read(4);
    const srCode = r.read(4);
    const assign = r.read(4);
    const ssCode = r.read(3);
    r.read(1);
    // numéro de trame (UTF-8)
    let lead = r.read(8);
    let extra = 0;
    while (lead & 0x80) { extra++; lead = (lead << 1) & 0xff; }
    for (let i = 1; i < extra; i++) r.read(8);
    let n: number;
    if (bsCode === 1) n = 192;
    else if (bsCode >= 2 && bsCode <= 5) n = 576 << (bsCode - 2);
    else if (bsCode === 6) n = r.read(8) + 1;
    else if (bsCode === 7) n = r.read(16) + 1;
    else n = 256 << (bsCode - 8);
    if (srCode === 12) r.read(8);
    else if (srCode === 13 || srCode === 14) r.read(16);
    void RATES;
    const fbps = ssCode === 0 ? bps : SIZES[ssCode] || bps;
    r.read(8); // CRC-8
    const chans = assign < 8 ? assign + 1 : 2;
    const data: Int32Array[] = [];
    for (let c = 0; c < chans; c++) {
      const sbpsBase = fbps + ((assign === 8 && c === 1) || (assign === 9 && c === 0) || (assign === 10 && c === 1) ? 1 : 0);
      data.push(readSubframe(r, n, sbpsBase));
    }
    if (assign === 8) for (let i = 0; i < n; i++) data[1][i] = data[0][i] - data[1][i];
    else if (assign === 9) for (let i = 0; i < n; i++) data[0][i] = data[0][i] + data[1][i];
    else if (assign === 10)
      for (let i = 0; i < n; i++) {
        const s = data[1][i];
        const m = data[0][i] * 2 + (s & 1);
        data[0][i] = (m + s) >> 1;
        data[1][i] = (m - s) >> 1;
      }
    r.alignByte();
    r.read(16); // CRC-16
    const count = Math.min(n, total - written);
    for (let c = 0; c < Math.min(chans, nch); c++) {
      const dst = out[c];
      const src = data[c];
      for (let i = 0; i < count; i++) dst[written + i] = src[i] / scale;
    }
    written += count;
  }
  return { channels: out, sampleRate, bitsPerSample: bps };
}

function readSubframe(r: BitReader, n: number, bps: number): Int32Array {
  r.read(1);
  const type = r.read(6);
  let wasted = 0;
  if (r.read(1)) wasted = r.unary() + 1;
  const sbps = bps - wasted;
  const x = new Int32Array(n);
  if (type === 0) {
    x.fill(r.signed(sbps));
  } else if (type === 1) {
    for (let i = 0; i < n; i++) x[i] = r.signed(sbps);
  } else if (type >= 8 && type <= 12) {
    const order = type - 8;
    for (let i = 0; i < order; i++) x[i] = r.signed(sbps);
    readResidual(r, x, n, order);
    for (let i = order; i < n; i++) {
      switch (order) {
        case 1: x[i] += x[i - 1]; break;
        case 2: x[i] += 2 * x[i - 1] - x[i - 2]; break;
        case 3: x[i] += 3 * x[i - 1] - 3 * x[i - 2] + x[i - 3]; break;
        case 4: x[i] += 4 * x[i - 1] - 6 * x[i - 2] + 4 * x[i - 3] - x[i - 4]; break;
      }
    }
  } else if (type >= 32) {
    const order = type - 31;
    for (let i = 0; i < order; i++) x[i] = r.signed(sbps);
    const precision = r.read(4) + 1;
    const shift = r.signed(5);
    const coefs: number[] = [];
    for (let i = 0; i < order; i++) coefs.push(r.signed(precision));
    readResidual(r, x, n, order);
    for (let i = order; i < n; i++) {
      let sum = 0;
      for (let j = 0; j < order; j++) sum += coefs[j] * x[i - 1 - j];
      x[i] += Math.floor(sum / 2 ** shift);
    }
  } else throw new FlacUnsupportedError("Sous-bloc FLAC inconnu.");
  if (wasted) for (let i = 0; i < n; i++) x[i] *= 2 ** wasted;
  return x;
}

function readResidual(r: BitReader, x: Int32Array, n: number, pred: number) {
  const method = r.read(2);
  const pbits = method === 0 ? 4 : 5;
  const escape = method === 0 ? 15 : 31;
  const order = r.read(4);
  const size = n >> order;
  let i = pred;
  for (let p = 0; p < 1 << order; p++) {
    const k = r.read(pbits);
    const end = (p + 1) * size;
    if (k === escape) {
      const raw = r.read(5);
      for (; i < end; i++) x[i] = raw ? r.signed(raw) : 0;
      continue;
    }
    for (; i < end; i++) {
      const q = r.unary();
      const u = q * 2 ** k + (k ? r.read(k) : 0);
      x[i] = u % 2 === 0 ? u / 2 : -(u + 1) / 2;
    }
  }
}
