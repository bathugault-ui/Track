"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { createDemoWavBlob } from "@/lib/audioUtils";

/** Référence (« je veux que ça sonne comme ça ») ou stem livré avec le master. */
export interface ProjectFile {
  id: string;
  kind: "reference" | "stem";
  added_by: "client" | "creator";
  label: string;
  file_name: string | null;
  size_bytes: number | null;
  /** Lien externe (Spotify, YouTube…) pour une référence sans fichier. */
  url: string | null;
  /** Lien d'écoute signé (références audio uniquement). */
  play_url: string | null;
  /** Volume perçu estimé (dB), pour égaliser la référence avec le mix. */
  loudness: number | null;
  created_at: string;
}

export const MAX_REFERENCE_BYTES = 25 * 1024 * 1024;
export const MAX_STEM_BYTES = 50 * 1024 * 1024;
export const REFERENCE_EXT = /\.(mp3|wav|m4a|aac|flac)$/i;
export const STEM_EXT = /\.(wav|aif|aiff|flac|mp3|zip)$/i;

export const formatBytes = (n: number | null | undefined) =>
  !n ? "" : n >= 1_048_576 ? `${(n / 1_048_576).toFixed(n >= 10_485_760 ? 0 : 1).replace(".", ",")} Mo` : `${Math.max(1, Math.round(n / 1024))} Ko`;

/** Nom lisible d'un service à partir d'un lien. */
export function linkSource(url: string) {
  try {
    const h = new URL(url).hostname.replace(/^www\./, "");
    if (/spotify/.test(h)) return "Spotify";
    if (/youtu/.test(h)) return "YouTube";
    if (/deezer/.test(h)) return "Deezer";
    if (/soundcloud/.test(h)) return "SoundCloud";
    if (/apple/.test(h)) return "Apple Music";
    if (/tidal/.test(h)) return "Tidal";
    if (/drive\.google/.test(h)) return "Google Drive";
    if (/dropbox/.test(h)) return "Dropbox";
    return h;
  } catch {
    return "Lien";
  }
}

export function normalizeLink(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    u.protocol = "https:";
    const s = u.toString();
    return s.length <= 500 && u.hostname.includes(".") ? s : null;
  } catch {
    return null;
  }
}

/**
 * Volume perçu approximatif (dB, proche du LUFS intégré pour de la musique) :
 * moyenne quadratique par blocs de 400 ms, avec seuils absolu (-70) et relatif (-10) comme la norme EBU R128.
 */
export async function estimateLoudness(file: Blob): Promise<number | null> {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const buf = await ctx.decodeAudioData(await file.arrayBuffer());
    void ctx.close();
    const block = Math.floor(buf.sampleRate * 0.4);
    const chans = Array.from({ length: Math.min(2, buf.numberOfChannels) }, (_, i) => buf.getChannelData(i));
    const blocks: number[] = [];
    for (let start = 0; start + block <= buf.length; start += block) {
      let sum = 0;
      for (const ch of chans) for (let i = start; i < start + block; i += 2) sum += ch[i] * ch[i];
      const ms = sum / ((block / 2) * chans.length);
      const db = -0.691 + 10 * Math.log10(ms * chans.length + 1e-12);
      if (db > -70) blocks.push(ms);
    }
    if (!blocks.length) return null;
    const meanAll = blocks.reduce((a, b) => a + b, 0) / blocks.length;
    const rel = -0.691 + 10 * Math.log10(meanAll * chans.length) - 10;
    const gated = blocks.filter((ms) => -0.691 + 10 * Math.log10(ms * chans.length) > rel);
    const mean = gated.reduce((a, b) => a + b, 0) / gated.length;
    const v = -0.691 + 10 * Math.log10(mean * chans.length);
    return Number.isFinite(v) ? Math.round(v * 10) / 10 : null;
  } catch {
    return null;
  }
}

/* ---------- Démo (aperçu sans compte) : tout reste en mémoire ---------- */

const demoStore = new Map<string, ProjectFile[]>();
function demoSeed(projectId: string): ProjectFile[] {
  if (!demoStore.has(projectId)) {
    const now = Date.now();
    const seed: ProjectFile[] = projectId.startsWith("demo") || projectId === "shared-demo"
      ? [
          {
            id: "ref-1", kind: "reference", added_by: "client", label: "La vibe que je veux sur le refrain", file_name: "reference_refrain.wav",
            size_bytes: 1_411_200, url: null, play_url: URL.createObjectURL(createDemoWavBlob(8)), loudness: -9.5, created_at: new Date(now - 26 * 3600_000).toISOString(),
          },
          {
            id: "ref-2", kind: "reference", added_by: "client", label: "Le kick de ce son", file_name: null, size_bytes: null,
            url: "https://open.spotify.com/track/exemple", play_url: null, loudness: null, created_at: new Date(now - 20 * 3600_000).toISOString(),
          },
          {
            id: "stem-1", kind: "stem", added_by: "creator", label: "Instrumental", file_name: "Nuit_Blanche_INSTRU.wav", size_bytes: 48_300_000,
            url: null, play_url: null, loudness: null, created_at: new Date(now - 3600_000).toISOString(),
          },
          {
            id: "stem-2", kind: "stem", added_by: "creator", label: "A cappella", file_name: "Nuit_Blanche_ACAPELLA.wav", size_bytes: 31_200_000,
            url: null, play_url: null, loudness: null, created_at: new Date(now - 3500_000).toISOString(),
          },
        ]
      : [];
    demoStore.set(projectId, seed);
  }
  return demoStore.get(projectId)!;
}

/* ---------- Accès ---------- */

export type FilesAccess = { kind: "client"; token: string; authorName?: string } | { kind: "creator"; projectId: string } | { kind: "demo"; projectId: string };

async function authHeaders(access: FilesAccess): Promise<Record<string, string>> {
  if (access.kind !== "creator" || !supabase) return {};
  const token = (await supabase.auth.getSession()).data.session?.access_token;
  if (!token) throw new Error("Session expirée : reconnectez-vous.");
  return { Authorization: `Bearer ${token}` };
}

const who = (access: FilesAccess) => (access.kind === "client" ? { token: access.token } : { projectId: access.projectId });

async function call<T>(access: FilesAccess, method: string, body?: object): Promise<T> {
  const headers = { "Content-Type": "application/json", ...(await authHeaders(access)) };
  const url =
    method === "GET"
      ? `/api/files?${access.kind === "client" ? `token=${encodeURIComponent(access.token)}` : `projectId=${encodeURIComponent((access as { projectId: string }).projectId)}`}`
      : "/api/files";
  const res = await fetch(url, { method, headers, body: method === "GET" ? undefined : JSON.stringify({ ...who(access), ...body }), cache: "no-store" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Erreur réseau. Réessayez.");
  return data as T;
}

/** Références et stems d'un projet, avec ajout et retrait. */
export function useProjectFiles(access: FilesAccess | null) {
  const [files, setFiles] = useState<ProjectFile[]>([]);
  const [loaded, setLoaded] = useState(false);
  const key = access ? `${access.kind}:${access.kind === "client" ? access.token : access.projectId}` : "";

  const reload = useCallback(async () => {
    if (!access) return;
    if (access.kind === "demo") {
      setFiles([...demoSeed(access.projectId)]);
      setLoaded(true);
      return;
    }
    try {
      const data = await call<{ files: ProjectFile[] }>(access, "GET");
      setFiles(data.files || []);
    } catch {
      /* table absente ou hors ligne : on garde la liste actuelle */
    } finally {
      setLoaded(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    setFiles([]);
    setLoaded(false);
    void reload();
  }, [reload]);

  /** Ajoute un fichier (référence ou stem) : envoi direct vers le stockage, puis validation. */
  const addFile = async (kind: ProjectFile["kind"], file: File, label: string, onProgress?: (msg: string) => void) => {
    if (!access) return;
    const loudness = kind === "reference" ? await estimateLoudness(file) : null;
    if (access.kind === "demo") {
      const item: ProjectFile = {
        id: `${kind}-${Date.now()}`, kind, added_by: kind === "stem" ? "creator" : "client", label, file_name: file.name, size_bytes: file.size, url: null,
        play_url: kind === "reference" ? URL.createObjectURL(file) : null, loudness, created_at: new Date().toISOString(),
      };
      demoSeed(access.projectId).push(item);
      setFiles([...demoSeed(access.projectId)]);
      return;
    }
    if (!supabase) throw new Error("Envoi indisponible.");
    onProgress?.("Préparation…");
    const ticket = await call<{ id: string; bucket: string; path: string; uploadToken: string }>(access, "POST", {
      kind,
      label,
      file: { name: file.name, size: file.size, type: file.type },
      ...(access.kind === "client" && access.authorName ? { authorName: access.authorName } : {}),
    });
    onProgress?.("Envoi du fichier…");
    const { error } = await supabase.storage.from(ticket.bucket).uploadToSignedUrl(ticket.path, ticket.uploadToken, file, {
      contentType: file.type || undefined,
    });
    if (error) {
      await call(access, "DELETE", { id: ticket.id }).catch(() => null);
      throw new Error(/size|large|exceed/i.test(error.message) ? "Fichier trop lourd." : "Envoi interrompu. Réessayez.");
    }
    await call(access, "PATCH", {
      id: ticket.id,
      loudness,
      ...(access.kind === "client" && access.authorName ? { authorName: access.authorName } : {}),
    });
    await reload();
  };

  const addLink = async (url: string, label: string) => {
    if (!access) return;
    if (access.kind === "demo") {
      demoSeed(access.projectId).push({
        id: `ref-${Date.now()}`, kind: "reference", added_by: "client", label, file_name: null, size_bytes: null, url, play_url: null, loudness: null,
        created_at: new Date().toISOString(),
      });
      setFiles([...demoSeed(access.projectId)]);
      return;
    }
    await call(access, "POST", { kind: "reference", label, url, ...(access.kind === "client" && access.authorName ? { authorName: access.authorName } : {}) });
    await reload();
  };

  const remove = async (id: string) => {
    if (!access) return;
    if (access.kind === "demo") {
      const list = demoSeed(access.projectId);
      const i = list.findIndex((f) => f.id === id);
      if (i >= 0) list.splice(i, 1);
      setFiles([...list]);
      return;
    }
    await call(access, "DELETE", { id });
    setFiles((prev) => prev.filter((f) => f.id !== id));
  };

  /** Lien de téléchargement d'un stem (client, après règlement). */
  const downloadStem = async (id: string, token: string) => {
    if (!access || access.kind === "demo") {
      const blob = createDemoWavBlob(6);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = files.find((f) => f.id === id)?.file_name || "stem.wav";
      a.click();
      return;
    }
    const res = await fetch(`/api/download/${encodeURIComponent(token)}?file=${encodeURIComponent(id)}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.downloadUrl) throw new Error(data.error || "Téléchargement impossible.");
    window.open(data.downloadUrl, "_blank");
  };

  return {
    loaded,
    references: files.filter((f) => f.kind === "reference"),
    stems: files.filter((f) => f.kind === "stem"),
    addFile,
    addLink,
    remove,
    downloadStem,
    reload,
  };
}

export type ProjectFilesStore = ReturnType<typeof useProjectFiles>;
