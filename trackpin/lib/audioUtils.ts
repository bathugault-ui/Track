import { applyWatermark } from "@/lib/watermark";

export function formatTimecode(seconds: number): string {
  // En dixièmes entiers : évite qu'une valeur flottante comme 1.2 s'affiche « 01.1 »
  const total = Math.floor(Math.max(0, seconds) * 10 + 1e-6);
  const mins = Math.floor(total / 600);
  const secs = Math.floor((total % 600) / 10);
  const tenths = total % 10;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${tenths}`;
}

export function formatBarsBeats(seconds: number, bpm: number): string {
  const safeBpm = bpm > 20 && bpm < 300 ? bpm : 120;
  const beatsPerSecond = safeBpm / 60;
  const totalBeats = Math.max(0, seconds) * beatsPerSecond;
  const bar = Math.floor(totalBeats / 4) + 1;
  const beat = Math.floor(totalBeats % 4) + 1;
  return `Mesure ${bar}.${beat}`;
}

/** Nombre de points de la forme d'onde enregistrée (≈ 0,1 s par point sur un morceau de 3 min). */
export const WAVE_POINTS = 1800;

/** En dessous, la forme d'onde vient d'une ancienne version (130 barres) : on la recalcule depuis le son. */
export const isLowResPeaks = (peaks?: number[] | null) => !peaks || peaks.length < 500;

/** Forme d'onde d'exemple, réaliste (couplets, refrains, coups de grosse caisse), toujours la même pour un même nom. */
export function generateDeterministicPeaks(seed: string, count = WAVE_POINTS): number[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const rand = () => {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    return ((h >>> 0) % 10000) / 10000;
  };
  // Structure : intro, couplet, refrain, couplet, refrain, pont, refrain final, outro
  const sections = [0.32, 0.55, 0.86, 0.58, 0.9, 0.48, 0.95, 0.3];
  const beat = Math.max(4, Math.round(count / (60 + rand() * 30)));
  const peaks: number[] = [];
  let smooth = 0.4;
  for (let i = 0; i < count; i++) {
    const pos = (i / count) * sections.length;
    const k = Math.min(sections.length - 1, Math.floor(pos));
    const next = sections[Math.min(sections.length - 1, k + 1)];
    const f = pos - k;
    const level = f > 0.92 ? sections[k] + (next - sections[k]) * ((f - 0.92) / 0.08) : sections[k];
    smooth = smooth * 0.82 + rand() * 0.18;
    const hit = i % beat === 0 ? 0.22 : i % beat === 1 ? 0.1 : 0;
    const fade = Math.min(1, i / (count * 0.015), (count - i) / (count * 0.03));
    const v = (level * (0.62 + smooth * 0.38) + hit + (rand() - 0.5) * 0.08) * fade;
    peaks.push(Math.round(Math.max(0.02, Math.min(0.99, v)) * 1000) / 1000);
  }
  return peaks;
}

export interface BrowserAudio {
  channels: Float32Array[];
  sampleRate: number;
}

/** Pic de chaque tranche, tous canaux confondus (arrondi au millième pour rester léger en base). */
export function peaksFromChannels(channels: Float32Array[], points = WAVE_POINTS): number[] {
  const length = channels[0]?.length || 0;
  const count = Math.max(1, Math.min(points, length));
  const peaks: number[] = [];
  for (let i = 0; i < count; i++) {
    const start = Math.floor((i * length) / count);
    const end = Math.max(start + 1, Math.floor(((i + 1) * length) / count));
    let max = 0;
    for (const ch of channels) {
      for (let j = start; j < end; j++) {
        const v = ch[j] < 0 ? -ch[j] : ch[j];
        if (v > max) max = v;
      }
    }
    peaks.push(Math.round(Math.min(1, max) * 1000) / 1000);
  }
  return peaks;
}

/** Décode un son (fichier ou adresse) et calcule sa forme d'onde précise. */
export async function peaksFromUrl(url: string, points = WAVE_POINTS): Promise<number[]> {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(await (await fetch(url)).arrayBuffer());
    const channels = Array.from({ length: Math.min(2, decoded.numberOfChannels) }, (_, c) => decoded.getChannelData(c));
    return peaksFromChannels(channels, points);
  } finally {
    await ctx.close().catch(() => null);
  }
}

export async function extractPeaksFromFile(file: File, barCount = WAVE_POINTS): Promise<{
  peaks: number[];
  duration: number;
  audio: BrowserAudio;
}> {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const arrayBuffer = await file.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    const channels = Array.from({ length: Math.min(2, audioBuffer.numberOfChannels) }, (_, c) =>
      Float32Array.from(audioBuffer.getChannelData(c))
    );
    return {
      peaks: peaksFromChannels(channels, barCount),
      duration: audioBuffer.duration,
      audio: { channels, sampleRate: audioBuffer.sampleRate },
    };
  } finally {
    await ctx.close();
  }
}

/** Encode des canaux en WAV PCM 16 bits. */
export function encodeWavBlob(channels: Float32Array[], sampleRate: number): Blob {
  const numChannels = channels.length;
  const frames = channels[0]?.length || 0;
  const dataSize = frames * numChannels * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  let p = 44;
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < numChannels; c++) {
      const v = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(p, v * 32767, true);
      p += 2;
    }
  }
  return new Blob([buffer], { type: "audio/wav" });
}

/** Mode Démo : applique le même watermark que le serveur, dans le navigateur. */
export function createWatermarkedWavBlob(audio: BrowserAudio, intervalSec: number): Blob {
  const copy = audio.channels.map((c) => Float32Array.from(c));
  applyWatermark(copy, audio.sampleRate, { intervalSec });
  return encodeWavBlob(copy, audio.sampleRate);
}

export function createDemoAudio(durationSec = 6): BrowserAudio {
  const sampleRate = 44100;
  const numSamples = sampleRate * durationSec;
  const data = new Float32Array(numSamples);
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const beat = (t * 2) % 1;
    const kick = Math.exp(-beat * 14) * Math.sin(2 * Math.PI * (55 + 90 * Math.exp(-beat * 20)) * t);
    const chord =
      0.18 * Math.sin(2 * Math.PI * 220 * t) +
      0.14 * Math.sin(2 * Math.PI * 261.63 * t) +
      0.12 * Math.sin(2 * Math.PI * 329.63 * t);
    data[i] = Math.max(-1, Math.min(1, kick * 0.55 + chord));
  }
  return { channels: [data], sampleRate };
}

export function createDemoWavBlob(durationSec = 6): Blob {
  const demo = createDemoAudio(durationSec);
  return encodeWavBlob(demo.channels, demo.sampleRate);
}
