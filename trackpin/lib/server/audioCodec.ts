import "server-only";
import { MPEGDecoder } from "mpg123-decoder";
import { createMp3Encoder } from "wasm-media-encoders";
import { decodeFlac, isFlac } from "@/lib/flac";

/**
 * Décodage / encodage audio côté serveur, sans ffmpeg (WebAssembly pur, compatible Vercel).
 * Entrées acceptées : WAV (PCM 16/24/32 bits, float 32/64), FLAC et MP3.
 * Sortie : MP3 stéréo, léger pour le streaming sur mobile.
 */

export interface DecodedAudio {
  channels: Float32Array[];
  sampleRate: number;
}

export class UnsupportedAudioError extends Error {}

const ascii = (b: Uint8Array, at: number, len: number) =>
  String.fromCharCode(...Array.from(b.subarray(at, at + len)));

export function detectFormat(bytes: Uint8Array): "wav" | "mp3" | "flac" | null {
  if (isFlac(bytes)) return "flac";
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WAVE") return "wav";
  if (bytes.length >= 3 && ascii(bytes, 0, 3) === "ID3") return "mp3";
  if (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) return "mp3";
  return null;
}

export function decodeWav(bytes: Uint8Array): DecodedAudio {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 12;
  let format = 0, numChannels = 0, sampleRate = 0, bitsPerSample = 0;
  let dataStart = -1, dataLength = 0;

  while (offset + 8 <= bytes.length) {
    const id = ascii(bytes, offset, 4);
    const size = view.getUint32(offset + 4, true);
    const body = offset + 8;
    if (id === "fmt ") {
      format = view.getUint16(body, true);
      numChannels = view.getUint16(body + 2, true);
      sampleRate = view.getUint32(body + 4, true);
      bitsPerSample = view.getUint16(body + 14, true);
      // WAVE_FORMAT_EXTENSIBLE : le vrai format est dans le sous-format (GUID)
      if (format === 0xfffe && size >= 26) format = view.getUint16(body + 24, true);
    } else if (id === "data") {
      dataStart = body;
      dataLength = Math.min(size, bytes.length - body);
      break;
    }
    offset = body + size + (size % 2); // les chunks sont alignés sur 2 octets
  }

  if (dataStart < 0 || !numChannels || !sampleRate) throw new UnsupportedAudioError("Fichier WAV illisible");
  const isFloat = format === 3;
  if (!(format === 1 || isFloat) || ![16, 24, 32, 64].includes(bitsPerSample) || (bitsPerSample === 64 && !isFloat)) {
    throw new UnsupportedAudioError(`Encodage WAV non pris en charge (format ${format}, ${bitsPerSample} bits)`);
  }

  const bytesPerSample = bitsPerSample / 8;
  const frames = Math.floor(dataLength / (bytesPerSample * numChannels));
  const channels = Array.from({ length: numChannels }, () => new Float32Array(frames));

  for (let f = 0; f < frames; f++) {
    for (let c = 0; c < numChannels; c++) {
      const p = dataStart + (f * numChannels + c) * bytesPerSample;
      let v: number;
      if (isFloat) v = bitsPerSample === 32 ? view.getFloat32(p, true) : view.getFloat64(p, true);
      else if (bitsPerSample === 16) v = view.getInt16(p, true) / 32768;
      else if (bitsPerSample === 24) {
        const x = bytes[p] | (bytes[p + 1] << 8) | (bytes[p + 2] << 16);
        v = (x & 0x800000 ? x - 0x1000000 : x) / 8388608;
      } else v = view.getInt32(p, true) / 2147483648;
      channels[c][f] = v;
    }
  }
  return { channels, sampleRate };
}

export async function decodeMp3(bytes: Uint8Array): Promise<DecodedAudio> {
  const decoder = new MPEGDecoder();
  await decoder.ready;
  try {
    const out = decoder.decode(bytes);
    if (!out.samplesDecoded) throw new UnsupportedAudioError("Fichier MP3 illisible");
    return { channels: out.channelData.map((c) => Float32Array.from(c)), sampleRate: out.sampleRate };
  } finally {
    decoder.free();
  }
}

export async function decodeAudio(bytes: Uint8Array): Promise<DecodedAudio> {
  const format = detectFormat(bytes);
  if (format === "wav") return decodeWav(bytes);
  if (format === "mp3") return decodeMp3(bytes);
  // FLAC : produit par l'application quand un WAV dépasse la limite du stockage
  if (format === "flac") {
    try {
      const { channels, sampleRate } = decodeFlac(bytes);
      return { channels, sampleRate };
    } catch (err) {
      throw new UnsupportedAudioError(err instanceof Error ? err.message : "FLAC illisible");
    }
  }
  throw new UnsupportedAudioError("Format non pris en charge : importez un fichier WAV ou MP3.");
}

/** Garde au plus 2 canaux et ramène la fréquence à une valeur acceptée par l'encodeur MP3. */
export function prepareForMp3(audio: DecodedAudio): DecodedAudio {
  const channels = audio.channels.slice(0, 2);
  const supported = [32000, 44100, 48000];
  if (supported.includes(audio.sampleRate)) return { channels, sampleRate: audio.sampleRate };

  const target = audio.sampleRate > 48000 ? 48000 : 44100;
  const ratio = audio.sampleRate / target;
  const outLength = Math.floor(channels[0].length / ratio);
  const resampled = channels.map((src) => {
    const dst = new Float32Array(outLength);
    for (let i = 0; i < outLength; i++) {
      const x = i * ratio;
      const i0 = Math.floor(x);
      const i1 = Math.min(src.length - 1, i0 + 1);
      dst[i] = src[i0] + (src[i1] - src[i0]) * (x - i0);
    }
    return dst;
  });
  return { channels: resampled, sampleRate: target };
}

export async function encodeMp3(audio: DecodedAudio, bitrate: 128 | 160 | 192 | 256 = 192): Promise<Uint8Array> {
  const { channels, sampleRate } = prepareForMp3(audio);
  const encoder = await createMp3Encoder();
  encoder.configure({ sampleRate, channels: channels.length as 1 | 2, bitrate });

  const parts: Uint8Array[] = [];
  const block = 1152 * 32;
  for (let i = 0; i < channels[0].length; i += block) {
    parts.push(encoder.encode(channels.map((c) => c.subarray(i, i + block))).slice());
  }
  parts.push(encoder.finalize().slice());

  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
