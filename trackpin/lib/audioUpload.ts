import * as tus from "tus-js-client";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { fitForUpload, type FitResult } from "@/lib/audioCompress";

/**
 * Envoi d'un son vers le stockage, pensé pour la 4G :
 * 1. WAV compressé sans perte en FLAC (deux fois moins lourd à envoyer) ;
 * 2. envoi par morceaux de 6 Mo (protocole « tus » de Supabase) : une coupure ne fait
 *    pas tout recommencer, l'envoi reprend où il s'était arrêté ;
 * 3. progression en % et temps restant.
 * L'envoi peut démarrer dès que le fichier est choisi, pendant que le studio remplit le reste.
 */

export type UploadPhase = "compress" | "upload" | "done" | "error";

export interface UploadState {
  phase: UploadPhase;
  /** 0 à 100 pour l'étape en cours. */
  percent: number;
  /** Secondes restantes estimées pendant l'envoi (null : inconnu). */
  etaSec: number | null;
  error?: string;
}

export interface UploadResult {
  path: string;
  file: File;
  fit: FitResult;
}

export interface PreparedUpload {
  original: File;
  bucket: string;
  folder: string;
  done: Promise<UploadResult>;
  state: () => UploadState;
  subscribe: (cb: (s: UploadState) => void) => () => void;
  /** Abandon : arrête l'envoi et retire le fichier déjà envoyé. */
  cancel: () => Promise<void>;
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
/** Taille imposée par Supabase pour l'envoi par morceaux. */
const CHUNK = 6 * 1024 * 1024;

const safeName = (name: string) => name.replace(/[^a-zA-Z0-9._-]/g, "_");

/** Serveur de stockage direct (plus rapide que la passerelle principale pour les gros fichiers). */
function resumableEndpoint(): string {
  const m = SUPABASE_URL.match(/^https:\/\/([a-z0-9]+)\.supabase\.co\/?$/i);
  return m ? `https://${m[1]}.storage.supabase.co/storage/v1/upload/resumable` : `${SUPABASE_URL.replace(/\/$/, "")}/storage/v1/upload/resumable`;
}

async function accessToken(): Promise<string> {
  const { data } = (await supabase?.auth.getSession()) ?? { data: { session: null } };
  return data.session?.access_token || "";
}

/** Envoi par morceaux avec reprise ; repli sur l'envoi simple si le serveur refuse ce mode. */
function sendResumable(file: File, bucket: string, path: string, onProgress: (sent: number, total: number) => void) {
  let upload: tus.Upload | null = null;
  const promise = new Promise<void>((resolve, reject) => {
    upload = new tus.Upload(file, {
      endpoint: resumableEndpoint(),
      retryDelays: [0, 1000, 3000, 5000, 10000, 20000],
      chunkSize: CHUNK,
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      metadata: { bucketName: bucket, objectName: path, contentType: file.type || "application/octet-stream", cacheControl: "3600" },
      headers: { apikey: ANON_KEY },
      // Jeton relu à chaque morceau : un long envoi survit au renouvellement de session
      onBeforeRequest: async (req) => {
        req.setHeader("authorization", `Bearer ${await accessToken()}`);
      },
      onProgress: (sent, total) => onProgress(sent, total),
      onSuccess: () => resolve(),
      onError: (err) => reject(err),
    });
    upload.findPreviousUploads().then((prev) => {
      if (prev.length) upload!.resumeFromPreviousUpload(prev[0]);
      upload!.start();
    }, () => upload!.start());
  });
  return { promise, abort: () => upload?.abort(true).catch(() => undefined) };
}

export function prepareUpload(opts: {
  file: File;
  bucket: string;
  /** Dossier dans le bucket, ex : « <user_id>/<project_id> ». */
  folder: string;
  /** Compresser les WAV en FLAC (sans perte) même sous la limite. */
  compress?: boolean;
  /** Préfixe du nom de fichier (ex : « master_ »). */
  prefix?: string;
}): PreparedUpload {
  const { file, bucket, folder, compress = true, prefix = "" } = opts;
  let state: UploadState = { phase: "compress", percent: 0, etaSec: null };
  const subs = new Set<(s: UploadState) => void>();
  const set = (next: Partial<UploadState>) => {
    state = { ...state, ...next };
    subs.forEach((cb) => cb(state));
  };
  let cancelled = false;
  let abort: (() => void) | null = null;
  let uploadedPath: string | null = null;

  const done = (async (): Promise<UploadResult> => {
    let fit: FitResult;
    try {
      fit = await fitForUpload(file, (pct) => set({ phase: "compress", percent: pct }), undefined, compress);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Fichier impossible à préparer.";
      set({ phase: "error", error: msg });
      throw err;
    }
    if (cancelled) throw new Error("cancelled");
    const sendFile = fit.file;
    const path = `${folder}/${prefix}${Date.now()}_${safeName(sendFile.name)}`;
    set({ phase: "upload", percent: 0, etaSec: null });

    if (!isSupabaseConfigured || !supabase) {
      // Démo : envoi simulé, pour voir la progression
      for (let p = 0; p <= 100 && !cancelled; p += 10) {
        set({ percent: p, etaSec: Math.max(0, Math.round((100 - p) / 40)) });
        await new Promise((r) => setTimeout(r, 70));
      }
      set({ phase: "done", percent: 100, etaSec: 0 });
      return { path, file: sendFile, fit };
    }

    const started = Date.now();
    let speed = 0; // octets/s lissés
    let last = { t: started, sent: 0 };
    const onProgress = (sent: number, total: number) => {
      const now = Date.now();
      const dt = (now - last.t) / 1000;
      if (dt > 0.25) {
        const inst = (sent - last.sent) / dt;
        speed = speed ? speed * 0.7 + inst * 0.3 : inst;
        last = { t: now, sent };
      }
      set({ percent: Math.min(99, Math.round((sent / total) * 100)), etaSec: speed > 0 ? Math.round((total - sent) / speed) : null });
    };

    try {
      const job = sendResumable(sendFile, bucket, path, onProgress);
      abort = job.abort;
      await job.promise;
    } catch (err) {
      if (cancelled) throw new Error("cancelled");
      // Repli : envoi en une fois (sans progression fine)
      const { error } = await supabase.storage.from(bucket).upload(path, sendFile, { contentType: sendFile.type || undefined });
      if (error) {
        const msg = `Échec de l'envoi : ${error.message || (err instanceof Error ? err.message : "réseau")}`;
        set({ phase: "error", error: msg });
        throw new Error(msg);
      }
    }
    uploadedPath = path;
    if (cancelled) {
      await supabase.storage.from(bucket).remove([path]);
      throw new Error("cancelled");
    }
    set({ phase: "done", percent: 100, etaSec: 0 });
    return { path, file: sendFile, fit };
  })();
  // Une erreur est lue par celui qui attend le résultat ; pas d'alerte « promesse non gérée » entre-temps
  done.catch(() => undefined);

  return {
    original: file,
    bucket,
    folder,
    done,
    state: () => state,
    subscribe: (cb) => {
      subs.add(cb);
      cb(state);
      return () => subs.delete(cb);
    },
    cancel: async () => {
      cancelled = true;
      abort?.();
      if (uploadedPath && supabase) await supabase.storage.from(bucket).remove([uploadedPath]);
    },
  };
}

/** « 12 s », « 1 min 30 ». */
export function formatEta(sec: number | null): string {
  if (sec === null || !isFinite(sec)) return "";
  if (sec < 60) return `${Math.max(1, sec)} s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s ? `${m} min ${String(s).padStart(2, "0")}` : `${m} min`;
}

/** Texte de progression : « Compression sans perte… 40 % », « Envoi… 63 % · encore 12 s ». */
export function uploadLabel(s: UploadState): string {
  if (s.phase === "compress") return `Compression sans perte… ${s.percent} %`;
  if (s.phase === "upload") {
    const eta = formatEta(s.etaSec);
    return `Envoi… ${s.percent} %${eta ? ` · encore ${eta}` : ""}`;
  }
  if (s.phase === "done") return "Fichier envoyé ✓";
  return s.error || "Échec de l’envoi";
}
