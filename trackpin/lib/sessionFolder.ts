"use client";

/**
 * Dossier du projet sur l'ordinateur du studio (API File System Access : Chrome et Edge sur ordinateur).
 * Le navigateur garde un « accès » au dossier (jamais son chemin) : on le range dans IndexedDB, par projet,
 * sur cet ordinateur uniquement. Rien n'est envoyé au serveur tant que le studio n'envoie pas un bounce.
 */

/* Types minimaux : l'API n'est pas encore dans toutes les définitions TypeScript. */
export interface DirHandle {
  kind: "directory";
  name: string;
  values(): AsyncIterable<DirHandle | FileHandle>;
  queryPermission?(o: { mode: "read" }): Promise<PermissionState>;
  requestPermission?(o: { mode: "read" }): Promise<PermissionState>;
}
export interface FileHandle {
  kind: "file";
  name: string;
  getFile(): Promise<File>;
}

export interface FolderAudio {
  name: string;
  /** Sous-dossier où il se trouve (« Bounces »), vide à la racine. */
  folder: string;
  lastModified: number;
  size: number;
  getFile: () => Promise<File>;
}

export interface SessionFile {
  /** Chemin dans le dossier lié (« Nuit Blanche Project/Nuit Blanche.als »). */
  path: string;
  name: string;
  lastModified: number;
  getFile: () => Promise<File>;
  /** Pour ouvrir « Enregistrer sous » à côté de l'original. */
  handle?: FileHandle;
}

export interface FolderScan {
  audio: FolderAudio[];
  /** Fichiers de session trouvés (.logicx, .als, .flp…). */
  sessions: string[];
  /** Sessions Ableton (.als) lisibles, la plus récente d'abord (hors sauvegardes automatiques). */
  alsFiles?: SessionFile[];
}

/** Extensions de session → logiciel (voir DAWS dans SessionCard). */
export const SESSION_EXT: Record<string, string> = {
  logicx: "logic",
  als: "ableton",
  flp: "fl",
  ptx: "protools",
  ptf: "protools",
  cpr: "cubase",
  song: "studioone",
  rpp: "reaper",
  band: "garageband",
};

export function dawFromFileName(name: string): string | null {
  const ext = name.toLowerCase().split(".").pop() || "";
  return SESSION_EXT[ext] || null;
}

export const folderSupported = () => typeof window !== "undefined" && "showDirectoryPicker" in window;

/** Écran tactile (téléphone, tablette) : pas de dossier à lier. */
export const isTouchOnly = () =>
  typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;

/* ---------- Mémoire des dossiers liés (IndexedDB, par projet) ---------- */

const DB = "wave-session-folders";
const STORE = "handles";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const req = run(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result as T);
    req.onerror = () => reject(req.error);
  });
}

export async function loadFolder(projectId: string): Promise<DirHandle | null> {
  try {
    return (await tx<DirHandle | undefined>("readonly", (s) => s.get(projectId))) || null;
  } catch {
    return null;
  }
}

export async function saveFolder(projectId: string, handle: DirHandle) {
  await tx("readwrite", (s) => s.put(handle, projectId));
}

export async function forgetFolder(projectId: string) {
  try {
    await tx("readwrite", (s) => s.delete(projectId));
  } catch {
    /* rien à oublier */
  }
}

export async function pickFolder(): Promise<DirHandle | null> {
  try {
    const w = window as unknown as { showDirectoryPicker: (o?: object) => Promise<DirHandle> };
    return await w.showDirectoryPicker({ id: "wave-session", mode: "read" });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") return null;
    throw err;
  }
}

/* ---------- Lecture du dossier ---------- */

/** Dossiers de prises, d'échantillons ou de sauvegardes : on ne les liste pas (trop de fichiers, pas des bounces). */
const SKIP_DIRS = new Set([
  "audio files",
  "audio",
  "freeze files",
  "samples",
  "recorded",
  "imported",
  "consolidated",
  "processed",
  "backup",
  "backups",
  "session file backups",
  "auto save",
  "autosave",
  "ableton project info",
  "undo data",
  "edits",
  "images",
  "fades",
  "clip groups",
  "video files",
  "rendered files",
  "cache",
  "plugin settings",
  "presets",
]);

const AUDIO_RE = /\.(wav|mp3)$/i;

export async function scanFolder(root: DirHandle, maxDepth = 3, maxEntries = 3000): Promise<FolderScan> {
  const audio: FolderAudio[] = [];
  const sessions: string[] = [];
  const alsFiles: SessionFile[] = [];
  let seen = 0;

  const walk = async (dir: DirHandle, path: string[], depth: number) => {
    for await (const entry of dir.values()) {
      if (++seen > maxEntries) return;
      const name = entry.name;
      if (name.startsWith(".")) continue;
      if (entry.kind === "directory") {
        // Paquets macOS (.logicx, .band) : c'est la session elle-même, on n'y entre pas.
        if (dawFromFileName(name)) {
          sessions.push([...path, name].join("/"));
          continue;
        }
        if (depth < maxDepth && !SKIP_DIRS.has(name.toLowerCase())) await walk(entry, [...path, name], depth + 1);
        continue;
      }
      if (dawFromFileName(name)) {
        sessions.push([...path, name].join("/"));
        if (/\.als$/i.test(name) && !path.some((p) => /^backup$/i.test(p))) {
          const f = await entry.getFile();
          alsFiles.push({ path: [...path, name].join("/"), name, lastModified: f.lastModified, getFile: () => entry.getFile(), handle: entry });
        }
      }
      else if (AUDIO_RE.test(name) && audio.length < 400) {
        const f = await entry.getFile();
        audio.push({ name, folder: path.join("/"), lastModified: f.lastModified, size: f.size, getFile: () => entry.getFile() });
      }
    }
  };

  await walk(root, [], 0);
  audio.sort((a, b) => b.lastModified - a.lastModified);
  alsFiles.sort((a, b) => b.lastModified - a.lastModified);
  return { audio, sessions, alsFiles };
}

/* ---------- Mode démo (aperçu sans compte) ---------- */

/** Projets de démo dont le dossier est « lié » (en mémoire seulement). */
export const demoLinked = new Set<string>(["demo-project-1"]);

const H = 3600_000;
export function demoScan(projectTitle: string): FolderScan {
  const base = projectTitle.split(/[—–(]/)[0].trim() || "Projet";
  const now = Date.now();
  const make = (name: string, folder: string, ago: number, size: number, seconds: number): FolderAudio => ({
    name,
    folder,
    lastModified: now - ago,
    size,
    getFile: async () => new File([demoWav(seconds)], name, { type: "audio/wav", lastModified: now - ago }),
  });
  return {
    audio: [
      make(`${base} V3 (bounce).wav`, "Bounces", 0.4 * H, 52_428_800, 12),
      make(`${base} V3 instru.wav`, "Bounces", 0.5 * H, 50_331_648, 12),
      make(`${base} V2.wav`, "Bounces", 26 * H, 51_380_224, 10),
      make(`${base} voix seule.mp3`, "Exports", 50 * H, 7_340_032, 8),
      make(`${base} V1 brut.wav`, "Bounces", 120 * H, 49_283_072, 10),
    ],
    sessions: [`${base} Project/${base}.als`],
    alsFiles: [
      {
        path: `${base} Project/${base}.als`,
        name: `${base}.als`,
        lastModified: now - 0.3 * H,
        getFile: async () => new File([], `${base}.als`),
      },
    ],
  };
}

/** Petit WAV de démonstration (accords qui s'éteignent), pour tester l'envoi sans vrai fichier. */
function demoWav(seconds: number): Blob {
  const rate = 22050;
  const n = Math.floor(rate * seconds);
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + n * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, n * 2, true);
  const chords = [
    [220, 277.18, 329.63],
    [196, 246.94, 293.66],
    [174.61, 220, 261.63],
    [196, 246.94, 329.63],
  ];
  const beat = rate * 0.5;
  for (let i = 0; i < n; i++) {
    const chord = chords[Math.floor(i / (beat * 4)) % chords.length];
    const t = i / rate;
    const local = (i % beat) / rate;
    const env = Math.exp(-local * 5);
    let s = 0;
    for (const f of chord) s += Math.sin(2 * Math.PI * f * t);
    const kick = Math.floor(i / beat) % 2 === 0 ? Math.sin(2 * Math.PI * (60 + 80 * Math.exp(-local * 30)) * local) * Math.exp(-local * 9) : 0;
    v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, (s / 3) * env * 0.45 + kick * 0.5)) * 32767, true);
  }
  return new Blob([buf], { type: "audio/wav" });
}
