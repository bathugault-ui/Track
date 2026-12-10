import { applyWatermark } from "@/lib/watermark";

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe % 1) * 10);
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

export function generateDeterministicPeaks(seed: string, count = 140): number[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const peaks: number[] = [];
  for (let i = 0; i < count; i++) {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    const norm = ((h >>> 0) % 1000) / 1000;
    const envelope = Math.sin((i / count) * Math.PI) * 0.45 + 0.55;
    peaks.push(Math.max(0.12, Math.min(0.98, norm * envelope)));
  }
  return peaks;
}

export interface BrowserAudio {
  channels: Float32Array[];
  sampleRate: number;
}

function peaksFromChannel(channelData: Float32Array, barCount: number): number[] {
  const blockSize = Math.max(1, Math.floor(channelData.length / barCount));
  const peaks: number[] = [];
  for (let i = 0; i < barCount; i++) {
    const start = i * blockSize;
    let max = 0;
    for (let j = 0; j < blockSize && start + j < channelData.length; j++) {
      const val = Math.abs(channelData[start + j]);
      if (val > max) max = val;
    }
    peaks.push(Math.max(0.08, Math.min(1, max)));
  }
  return peaks;
}

export async function extractPeaksFromFile(file: File, barCount = 140): Promise<{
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
      peaks: peaksFromChannel(channels[0], barCount),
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
