import { FlacUnsupportedError, wavToFlac } from "@/lib/flac";

/** Taille maximale d'un fichier dans le stockage (plan gratuit Supabase : 50 Mo). */
export const STORAGE_FILE_LIMIT = 50 * 1024 * 1024;

const mb = (bytes: number) => (bytes / 1048576).toLocaleString("fr-FR", { maximumFractionDigits: 1 });

export interface FitResult {
  file: File;
  converted: boolean;
  before: number;
  after: number;
}

/**
 * Fichier trop lourd pour le stockage ? Un WAV est compressé en FLAC dans le navigateur
 * (sans perte : le son reste identique bit pour bit). Les autres formats sont refusés
 * avec un message clair. Sous la limite, le fichier part tel quel.
 */
export async function fitForUpload(file: File, onProgress?: (percent: number) => void, limit = STORAGE_FILE_LIMIT): Promise<FitResult> {
  if (file.size <= limit) return { file, converted: false, before: file.size, after: file.size };
  if (!/\.wav$/i.test(file.name)) {
    throw new Error(
      `Fichier trop lourd : ${mb(file.size)} Mo (limite ${mb(limit)} Mo). Exportez-le en WAV pour qu’il soit compressé automatiquement, ou en MP3 320.`
    );
  }
  let parts: Uint8Array[];
  try {
    parts = await wavToFlac(new Uint8Array(await file.arrayBuffer()), (p) => onProgress?.(Math.round(p * 100)));
  } catch (err) {
    if (err instanceof FlacUnsupportedError) throw new Error(`Fichier trop lourd (${mb(file.size)} Mo) et impossible à compresser : ${err.message}`);
    throw new Error("La compression du fichier a échoué. Réessayez, ou exportez-le en 16 bits.");
  }
  const flac = new File(parts as BlobPart[], file.name.replace(/\.wav$/i, ".flac"), { type: "audio/flac" });
  if (flac.size > limit) {
    throw new Error(
      `Même compressé sans perte, le fichier fait ${mb(flac.size)} Mo (limite ${mb(limit)} Mo). Exportez-le en 16 bits, ou en MP3 320 pour une version d’écoute.`
    );
  }
  return { file: flac, converted: true, before: file.size, after: flac.size };
}

/** « Compressé sans perte en FLAC : 72 Mo → 39 Mo. » */
export const fitMessage = (r: FitResult) => (r.converted ? ` Compressé sans perte en FLAC : ${mb(r.before)} Mo → ${mb(r.after)} Mo.` : "");
