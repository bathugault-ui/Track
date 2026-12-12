import { FlacUnsupportedError, wavToFlac } from "@/lib/flac";

/** Taille maximale d'un fichier dans le stockage (plan gratuit Supabase : 50 Mo). */
export const STORAGE_FILE_LIMIT = 50 * 1024 * 1024;

const mb = (bytes: number) => (bytes / 1048576).toLocaleString("fr-FR", { maximumFractionDigits: 1 });

export interface FitResult {
  file: File;
  converted: boolean;
  /** 32 bits ramené en 24 bits (écart inaudible) et éventuel gain anti-saturation (dB). */
  to24?: boolean;
  gainDb?: number;
  before: number;
  after: number;
}

/**
 * Fichier trop lourd pour le stockage ? Un WAV est compressé en FLAC dans le navigateur
 * (sans perte : le son reste identique bit pour bit). Les autres formats sont refusés
 * avec un message clair. Sous la limite, le fichier part tel quel.
 */
export async function fitForUpload(
  file: File,
  onProgress?: (percent: number) => void,
  limit = STORAGE_FILE_LIMIT,
  /** Compresser aussi les WAV sous la limite : deux fois moins de place et d'envoi, même son. */
  always = false
): Promise<FitResult> {
  const asIs: FitResult = { file, converted: false, before: file.size, after: file.size };
  if (file.size <= limit && !(always && /\.wav$/i.test(file.name))) return asIs;
  if (file.size <= limit) {
    // Sous la limite : FLAC seulement s'il est vraiment sans perte et plus léger, sinon le WAV part tel quel
    try {
      const res = await wavToFlac(new Uint8Array(await file.arrayBuffer()), (p) => onProgress?.(Math.round(p * 100)));
      if (res.to24) return asIs;
      const flac = new File(res.parts as BlobPart[], file.name.replace(/\.wav$/i, ".flac"), { type: "audio/flac" });
      return flac.size < file.size * 0.95 ? { file: flac, converted: true, before: file.size, after: flac.size } : asIs;
    } catch {
      return asIs;
    }
  }
  if (!/\.wav$/i.test(file.name)) {
    throw new Error(
      `Fichier trop lourd : ${mb(file.size)} Mo (limite ${mb(limit)} Mo). Exportez-le en WAV pour qu’il soit compressé automatiquement, ou en MP3 320.`
    );
  }
  let res: Awaited<ReturnType<typeof wavToFlac>>;
  try {
    res = await wavToFlac(new Uint8Array(await file.arrayBuffer()), (p) => onProgress?.(Math.round(p * 100)));
  } catch (err) {
    if (err instanceof FlacUnsupportedError) throw new Error(`Fichier trop lourd (${mb(file.size)} Mo) et impossible à compresser : ${err.message}`);
    throw new Error("La compression du fichier a échoué. Réessayez, ou exportez-le en 16 bits.");
  }
  const flac = new File(res.parts as BlobPart[], file.name.replace(/\.wav$/i, ".flac"), { type: "audio/flac" });
  if (flac.size > limit) {
    throw new Error(
      `Même compressé sans perte, le fichier fait ${mb(flac.size)} Mo (limite ${mb(limit)} Mo). Exportez-le en 16 bits, ou en MP3 320 pour une version d’écoute.`
    );
  }
  return { file: flac, converted: true, before: file.size, after: flac.size, to24: res.to24, gainDb: res.gainDb };
}

/** « Compressé sans perte en FLAC : 72 Mo → 39 Mo. » */
export const fitMessage = (r: FitResult) => {
  if (!r.converted) return "";
  if (!r.to24) return ` Compressé sans perte en FLAC : ${mb(r.before)} Mo → ${mb(r.after)} Mo.`;
  const gain = r.gainDb && r.gainDb < -0.01 ? ` Le fichier dépassait 0 dBFS : niveau abaissé de ${Math.abs(r.gainDb).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} dB pour ne pas saturer.` : "";
  return ` Compressé en FLAC 24 bits : ${mb(r.before)} Mo → ${mb(r.after)} Mo (32 bits passé en 24 bits, différence inaudible).${gain}`;
};
