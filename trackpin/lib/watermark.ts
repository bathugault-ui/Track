/**
 * Watermark audio "bip anti-rip" incrusté dans le signal.
 *
 * Fonction pure (aucune API navigateur ni Node) : utilisée côté serveur pour
 * générer l'écoute protégée, et côté navigateur en Mode Démo.
 * Le bip est MIXÉ dans les échantillons : il fait partie du fichier livré au client,
 * il ne peut donc pas être contourné en téléchargeant le fichier ou en sautant dans le morceau.
 */

export interface WatermarkOptions {
  /** Intervalle entre deux bips, en secondes (minimum 8 s). */
  intervalSec: number;
  /** Position du premier bip. Par défaut : la moitié de l'intervalle. */
  offsetSec?: number;
  /** Amplitude crête du bip (0-1). */
  toneGain?: number;
  /** Atténuation de la musique pendant le bip (0-1), pour qu'il reste audible sur un master fort. */
  duckGain?: number;
}

export const WATERMARK_TONE_SEC = 0.22;
const RAMP_SEC = 0.02;

export function watermarkPositions(durationSec: number, intervalSec: number, offsetSec?: number): number[] {
  const interval = Math.max(8, intervalSec || 20);
  const offset = Math.max(0, offsetSec ?? interval / 2);
  const out: number[] = [];
  for (let t = offset; t + WATERMARK_TONE_SEC <= durationSec; t += interval) out.push(t);
  return out;
}

/** Valeur du bip (1000 Hz puis 1320 Hz) à l'instant `t` depuis son début, avec enveloppe douce. */
function toneSample(t: number): number {
  const freq = t < 0.08 ? 1000 : 1320;
  const attack = Math.min(1, t / 0.015);
  const release = Math.min(1, Math.max(0, (WATERMARK_TONE_SEC - t) / 0.06));
  return Math.sin(2 * Math.PI * freq * t) * attack * release;
}

/**
 * Incruste les bips dans les canaux fournis (modification en place).
 * @returns la liste des positions (en secondes) où un bip a été inséré.
 */
export function applyWatermark(
  channels: Float32Array[],
  sampleRate: number,
  options: WatermarkOptions
): number[] {
  if (channels.length === 0 || sampleRate <= 0) return [];
  const length = channels[0].length;
  const duration = length / sampleRate;
  const toneGain = options.toneGain ?? 0.3;
  const duckGain = options.duckGain ?? 0.55;
  const positions = watermarkPositions(duration, options.intervalSec, options.offsetSec);

  const ramp = Math.round(RAMP_SEC * sampleRate);
  const toneLen = Math.round(WATERMARK_TONE_SEC * sampleRate);

  for (const pos of positions) {
    const start = Math.round(pos * sampleRate);
    // Zone atténuée : rampe descendante, bip, rampe montante
    const from = Math.max(0, start - ramp);
    const to = Math.min(length, start + toneLen + ramp);

    for (let i = from; i < to; i++) {
      let duck = duckGain;
      if (i < start) duck = 1 - (1 - duckGain) * ((i - from) / ramp);
      else if (i >= start + toneLen) duck = duckGain + (1 - duckGain) * ((i - start - toneLen) / ramp);

      const tone = i >= start && i < start + toneLen ? toneSample((i - start) / sampleRate) * toneGain : 0;

      for (const ch of channels) {
        const v = ch[i] * duck + tone;
        ch[i] = v > 1 ? 1 : v < -1 ? -1 : v;
      }
    }
  }
  return positions;
}
