"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Copy, FileAudio, FolderOpen, FolderPlus, Pencil, Plus, RefreshCw, Send, Trash2, Unlock } from "lucide-react";
import Dialog from "@/components/Dialog";
import type { TrackProject } from "@/lib/types";
import { addLocators, alsTempo, copyName, markersFromComments, readAls, writeAls } from "@/lib/abletonMarkers";
import {
  dawFromFileName,
  demoLinked,
  demoScan,
  folderSupported,
  forgetFolder,
  isTouchOnly,
  loadFolder,
  pickFolder,
  saveFolder,
  scanFolder,
  type DirHandle,
  type FolderAudio,
  type FolderScan,
  type SessionFile,
} from "@/lib/sessionFolder";

/** Logiciels proposés. */
export const DAWS: { id: string; label: string; short: string; ext: string; color: string }[] = [
  { id: "logic", label: "Logic Pro", short: "Lo", ext: ".logicx", color: "#3A3A3C" },
  { id: "ableton", label: "Ableton Live", short: "Ab", ext: ".als", color: "#111111" },
  { id: "fl", label: "FL Studio", short: "FL", ext: ".flp", color: "#C2570C" },
  { id: "protools", label: "Pro Tools", short: "PT", ext: ".ptx", color: "#4B2E83" },
  { id: "cubase", label: "Cubase", short: "Cu", ext: ".cpr", color: "#1E4E8C" },
  { id: "studioone", label: "Studio One", short: "S1", ext: ".song", color: "#1F6F5C" },
  { id: "reaper", label: "Reaper", short: "Re", ext: ".rpp", color: "#5C5C5C" },
  { id: "garageband", label: "GarageBand", short: "GB", ext: ".band", color: "#B45309" },
];

export interface SessionPayload {
  session_daw: string | null;
  session_path: string | null;
  session_note: string | null;
}

export function dawInfo(id?: string | null) {
  if (!id) return null;
  return DAWS.find((d) => d.id === id) || { id, label: id, short: id.slice(0, 2).toUpperCase(), ext: "", color: "#5C5C5C" };
}

const cleanPath = (path: string) => path.trim().replace(/^["']|["']$/g, "");

/** Nom du fichier à partir du chemin (Mac ou Windows). */
export function sessionFileName(path?: string | null) {
  if (!path) return "";
  const clean = cleanPath(path).replace(/[\\/]+$/, "");
  return clean.split(/[\\/]/).pop() || clean;
}

const isWindowsPath = (path: string) => /^[a-zA-Z]:\\|^\\\\/.test(path.trim());
/** Chemin utilisable dans le Finder ou « Exécuter » (et pas seulement un nom de fichier). */
export const isFullPath = (path: string) => /^(\/|~\/|[a-zA-Z]:[\\/]|\\\\)/.test(cleanPath(path));

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

function ago(ms: number) {
  const min = Math.round((Date.now() - ms) / 60000);
  if (min < 1) return "à l’instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `il y a ${h} h`;
  const d = Math.round(h / 24);
  if (d < 7) return d === 1 ? "hier" : `il y a ${d} jours`;
  return new Date(ms).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

const sizeLabel = (bytes: number) => (bytes >= 1_048_576 ? `${Math.round(bytes / 1_048_576)} Mo` : `${Math.max(1, Math.round(bytes / 1024))} Ko`);

function DawBadge({ id, size = 40 }: { id: string; size?: number }) {
  const d = dawInfo(id)!;
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-xl font-bold text-white ring-1 ring-inset ring-white/20"
      style={{ width: size, height: size, background: d.color, fontSize: size * 0.36 }}
    >
      {d.short}
    </span>
  );
}

/* ---------- Dossier lié ---------- */

type FolderStatus = "loading" | "none" | "permission" | "ready" | "error";

interface FolderState {
  status: FolderStatus;
  name: string;
  scan: FolderScan | null;
  available: boolean;
  link: (handle: DirHandle | "demo") => Promise<FolderScan | null>;
  unlink: () => Promise<void>;
  allow: () => Promise<void>;
  refresh: () => Promise<void>;
}

const baseTitle = (title: string) => title.split(/[—–(]/)[0].trim() || "Projet";

function useFolder(projectId: string, projectTitle: string, demo: boolean): FolderState {
  const [status, setStatus] = useState<FolderStatus>("loading");
  const [name, setName] = useState("");
  const [scan, setScan] = useState<FolderScan | null>(null);
  const handleRef = useRef<DirHandle | null>(null);
  const [available, setAvailable] = useState(demo);

  const read = useCallback(async (h: DirHandle) => {
    try {
      const s = await scanFolder(h);
      setScan(s);
      setStatus("ready");
      return s;
    } catch {
      setStatus("error");
      return null;
    }
  }, []);

  useEffect(() => {
    let alive = true;
    setScan(null);
    setName("");
    handleRef.current = null;
    if (demo) {
      setAvailable(true);
      if (demoLinked.has(projectId)) {
        setName(baseTitle(projectTitle));
        setScan(demoScan(projectTitle));
        setStatus("ready");
      } else setStatus("none");
      return;
    }
    const ok = folderSupported();
    setAvailable(ok && !isTouchOnly());
    if (!ok) {
      setStatus("none");
      return;
    }
    setStatus("loading");
    void loadFolder(projectId).then(async (h) => {
      if (!alive) return;
      if (!h) return setStatus("none");
      handleRef.current = h;
      setName(h.name);
      const perm = h.queryPermission ? await h.queryPermission({ mode: "read" }).catch(() => "prompt" as PermissionState) : "granted";
      if (!alive) return;
      if (perm === "granted") void read(h);
      else setStatus("permission");
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, demo]);

  const link = async (handle: DirHandle | "demo") => {
    if (handle === "demo") {
      demoLinked.add(projectId);
      const s = demoScan(projectTitle);
      setName(baseTitle(projectTitle));
      setScan(s);
      setStatus("ready");
      return s;
    }
    handleRef.current = handle;
    setName(handle.name);
    await saveFolder(projectId, handle).catch(() => null);
    return read(handle);
  };

  const unlink = async () => {
    demoLinked.delete(projectId);
    handleRef.current = null;
    if (!demo) await forgetFolder(projectId);
    setScan(null);
    setName("");
    setStatus("none");
  };

  const allow = async () => {
    const h = handleRef.current;
    if (!h?.requestPermission) return;
    const perm = await h.requestPermission({ mode: "read" }).catch(() => "denied" as PermissionState);
    if (perm === "granted") await read(h);
  };

  const refresh = async () => {
    if (demo) {
      setScan(demoScan(projectTitle));
      return;
    }
    if (handleRef.current) await read(handleRef.current);
  };

  return { status, name, scan, available, link, unlink, allow, refresh };
}

function FolderPanel({
  folder,
  versionCount,
  onSendVersion,
}: {
  folder: FolderState;
  versionCount: number;
  onSendVersion: (label: string, file: File, onProgress?: (message: string) => void) => Promise<unknown>;
}) {
  const [showAll, setShowAll] = useState(false);
  const [picked, setPicked] = useState<FolderAudio | null>(null);
  const [label, setLabel] = useState("");
  const [sending, setSending] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const next = `V${versionCount + 1}`;
  const files = folder.scan?.audio || [];
  const shown = showAll ? files.slice(0, 20) : files.slice(0, 3);

  const choose = (f: FolderAudio) => {
    setPicked(f);
    setMsg(null);
    const base = f.name.replace(/\.(wav|mp3)$/i, "");
    // « Nuit Blanche V3 (bounce) » → « V3 » ; « Mix voix en avant » → « V3 · Mix voix en avant »
    setLabel(/\bv\d+\b/i.test(base) ? next : `${next} · ${base}`.slice(0, 60));
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!picked) return;
    setSending(true);
    setMsg(null);
    try {
      const file = await picked.getFile();
      const clean = label.trim().replace(/·\s*$/, "").trim() || next;
      const note = await onSendVersion(clean, file, (m) => setMsg({ ok: true, text: m }));
      setMsg({ ok: true, text: `« ${clean} » ajoutée au projet.${typeof note === "string" ? note : ""}` });
      setPicked(null);
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "Envoi impossible. Réessayez." });
    } finally {
      setSending(false);
    }
  };

  const refresh = async () => {
    setRefreshing(true);
    await folder.refresh();
    setRefreshing(false);
  };

  return (
    <div className="mt-3 border-t border-stone pt-2">
      <div className="flex items-center gap-2">
        <FolderOpen className="w-4 h-4 shrink-0 text-muted" aria-hidden="true" />
        <h3 className="min-w-0 flex-1 truncate text-sm font-bold text-ink">Dossier « {folder.name} »</h3>
        {folder.status === "ready" && (
          <button
            type="button"
            onClick={refresh}
            aria-label="Actualiser le dossier"
            className="inline-flex w-11 h-11 shrink-0 items-center justify-center rounded-full text-muted hover:text-ink hover:bg-canvas"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} aria-hidden="true" />
          </button>
        )}
      </div>

      {folder.status === "error" && (
        <p className="mt-1 text-sm text-vermilionInk">Dossier introuvable : il a peut-être été déplacé. Liez-le à nouveau avec le crayon.</p>
      )}
      {folder.status === "permission" && (
        <div className="mt-1">
          <p className="text-sm text-muted">Votre navigateur demande votre accord pour relire ce dossier.</p>
          <button
            type="button"
            onClick={() => void folder.allow()}
            className="mt-2 inline-flex w-full items-center justify-center gap-2 min-h-[48px] px-5 rounded-full border border-stoneStrong text-sm font-bold text-ink hover:bg-canvas"
          >
            <Unlock className="w-4 h-4" aria-hidden="true" /> Autoriser l’accès au dossier
          </button>
        </div>
      )}

      {folder.status === "ready" &&
        (files.length === 0 ? (
          <p className="mt-1 text-sm text-muted">Aucun bounce WAV ou MP3 dans ce dossier pour l’instant.</p>
        ) : (
          <>
            <p className="text-xs text-muted">Derniers bounces, du plus récent au plus ancien</p>
            <ul className="mt-2 space-y-2">
              {shown.map((f) => {
                const isPicked = picked?.name === f.name && picked.folder === f.folder;
                return (
                  <li key={`${f.folder}/${f.name}`} className="rounded-xl bg-canvas border border-stone p-2.5">
                    <div className="flex items-center gap-2.5">
                      <FileAudio className="w-5 h-5 shrink-0 text-muted" aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink" title={f.name}>
                          {f.name}
                        </p>
                        <p className="truncate text-xs text-muted">{[f.folder, ago(f.lastModified), sizeLabel(f.size)].filter(Boolean).join(" · ")}</p>
                      </div>
                      {!isPicked && (
                        <button
                          type="button"
                          onClick={() => choose(f)}
                          aria-label={`Envoyer ${f.name} comme ${next}`}
                          className="inline-flex shrink-0 items-center gap-1.5 min-h-[44px] px-3.5 rounded-full bg-ink text-onInk text-sm font-bold hover:opacity-90"
                        >
                          <Send className="w-3.5 h-3.5" aria-hidden="true" /> {next}
                        </button>
                      )}
                    </div>
                    {isPicked && (
                      <form onSubmit={send} className="mt-2">
                        <label className="block text-xs font-semibold text-ink">
                          Nom de la version
                          <input
                            value={label}
                            onChange={(e) => setLabel(e.target.value)}
                            maxLength={60}
                            className="mt-1 w-full min-h-[44px] px-3 rounded-lg bg-surface border border-stoneStrong/70 text-base text-ink focus:outline-none focus:ring-2 focus:ring-ink"
                          />
                        </label>
                        <div className="mt-2 flex gap-2">
                          <button
                            type="button"
                            onClick={() => setPicked(null)}
                            disabled={sending}
                            className="min-h-[44px] px-4 rounded-full border border-stone text-sm font-semibold text-ink hover:bg-surface"
                          >
                            Annuler
                          </button>
                          <button
                            type="submit"
                            disabled={sending}
                            className="flex-1 inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-full bg-ink text-onInk text-sm font-bold hover:opacity-90 disabled:opacity-60"
                          >
                            <Send className="w-4 h-4" aria-hidden="true" />
                            {sending ? "Envoi…" : "Envoyer au client"}
                          </button>
                        </div>
                      </form>
                    )}
                  </li>
                );
              })}
            </ul>
            {files.length > 3 && (
              <button
                type="button"
                aria-expanded={showAll}
                onClick={() => setShowAll((v) => !v)}
                className="mt-1 min-h-[44px] text-sm font-semibold text-ink underline underline-offset-2"
              >
                {showAll ? "Voir moins" : `Voir les ${Math.min(files.length, 20)} fichiers`}
              </button>
            )}
          </>
        ))}
      <p aria-live="polite" className={`text-sm font-semibold ${msg?.ok ? "text-ink" : "text-vermilionInk"} ${msg ? "mt-2" : ""}`}>
        {msg?.ok && <Check className="inline w-4 h-4 mr-1 -mt-0.5" aria-hidden="true" />}
        {msg?.text}
      </p>
    </div>
  );
}

/* ---------- Encadré ---------- */

interface CardProps {
  project: TrackProject;
  onSave: (changes: SessionPayload) => Promise<void>;
  /** Ajoute un bounce du dossier lié comme nouvelle version. */
  onSendVersion: (label: string, file: File, onProgress?: (message: string) => void) => Promise<unknown>;
  /** Aperçu sans compte : dossier simulé. */
  demo?: boolean;
}

/** Encadré « Session MAO » du projet : visible uniquement par le studio. */
export default function SessionCard({ project, onSave, onSendVersion, demo = false }: CardProps) {
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState<"" | "ok" | "fail">("");
  const [noteOpen, setNoteOpen] = useState(false);
  const folder = useFolder(project.id, project.title, demo);
  const path = project.session_path?.trim() || "";
  const daw = dawInfo(project.session_daw);
  const linked = folder.status !== "none" && folder.status !== "loading";
  const hasSession = Boolean(path || daw || linked);
  const fullPath = Boolean(path) && isFullPath(path);

  useEffect(() => setCopied(""), [project.id, path]);
  useEffect(() => setNoteOpen(false), [project.id]);

  const copy = async () => {
    const ok = await copyText(cleanPath(path));
    setCopied(ok ? "ok" : "fail");
    window.setTimeout(() => setCopied(""), 6000);
  };

  return (
    <section aria-labelledby="session-title" className="mb-4">
      {!hasSession ? (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="w-full flex items-center gap-3 min-h-[56px] px-4 py-3 rounded-2xl border-2 border-dashed border-stoneStrong/70 text-left hover:bg-surface"
        >
          <span className="inline-flex w-10 h-10 shrink-0 items-center justify-center rounded-xl bg-surface border border-stone">
            <Plus className="w-5 h-5 text-ink" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span id="session-title" className="block text-sm font-bold text-ink">
              Lier la session MAO
            </span>
            <span className="block text-sm text-muted">
              {folder.available ? "Votre fichier Logic, Ableton, FL… et le dossier de vos bounces." : "Retrouvez votre fichier Logic, Ableton, FL… en 2 secondes."}
            </span>
          </span>
        </button>
      ) : (
        <div className="rounded-2xl border border-stone bg-surface p-3 sm:p-4">
          <div className="flex items-center gap-3">
            {daw ? (
              <DawBadge id={daw.id} />
            ) : (
              <span className="inline-flex w-10 h-10 shrink-0 items-center justify-center rounded-xl bg-canvas border border-stone">
                <FolderOpen className="w-5 h-5 text-ink" aria-hidden="true" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <h2 id="session-title" className="text-xs font-bold uppercase tracking-wide text-muted">
                Session MAO{daw ? ` · ${daw.label}` : ""}
              </h2>
              <p className="truncate text-sm font-semibold text-ink" title={path || undefined}>
                {sessionFileName(path) || (linked ? `Dossier « ${folder.name} »` : "Chemin non renseigné")}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditing(true)}
              aria-label="Modifier la session MAO"
              className="inline-flex w-11 h-11 shrink-0 items-center justify-center rounded-full text-muted hover:text-ink hover:bg-canvas"
            >
              <Pencil className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {fullPath && (
            <>
              <button
                type="button"
                onClick={copy}
                className="mt-3 w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-full bg-ink text-onInk text-sm font-bold hover:opacity-90"
              >
                {copied === "ok" ? <Check className="w-4 h-4" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />}
                {copied === "ok" ? "Chemin copié" : "Copier le chemin"}
              </button>
              <p aria-live="polite" className={`text-sm text-muted ${copied ? "mt-2" : ""}`}>
                {copied === "ok" &&
                  (isWindowsPath(path)
                    ? "Sur votre PC : touches Windows + R, collez (Ctrl + V), puis Entrée."
                    : "Sur votre Mac : dans le Finder, ⌘ ⇧ G, collez (⌘ V), puis Entrée.")}
                {copied === "fail" && "Copie impossible : ouvrez « Détails » et copiez le chemin à la main."}
              </p>
            </>
          )}
          {path && !fullPath && (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="mt-3 w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-full border border-stoneStrong text-sm font-bold text-ink hover:bg-canvas"
            >
              <Copy className="w-4 h-4" aria-hidden="true" /> Ajouter le chemin complet
            </button>
          )}

          {linked && <FolderPanel folder={folder} versionCount={project.versions.length} onSendVersion={onSendVersion} />}

          {(daw?.id === "ableton" || (folder.scan?.alsFiles?.length ?? 0) > 0) && (
            <AbletonNotes project={project} source={folder.scan?.alsFiles?.[0] ?? null} demo={demo} />
          )}

          {(path || project.session_note) && (
            <>
              <button
                type="button"
                aria-expanded={noteOpen}
                onClick={() => setNoteOpen((v) => !v)}
                className="mt-1 inline-flex items-center gap-1 min-h-[44px] text-sm font-semibold text-ink"
              >
                <ChevronDown className={`w-4 h-4 transition-transform ${noteOpen ? "rotate-180" : ""}`} aria-hidden="true" />
                {project.session_note ? "Détails et notes" : "Détails"}
              </button>
              {noteOpen && (
                <div className="space-y-2 pb-1">
                  {path && <p className="rounded-lg bg-canvas border border-stone px-3 py-2 font-mono text-xs text-muted break-all select-all">{path}</p>}
                  {project.session_note && <p className="whitespace-pre-wrap text-sm text-ink">{project.session_note}</p>}
                  <p className="text-xs text-muted">Visible par vous seul, jamais par le client.</p>
                </div>
              )}
            </>
          )}
        </div>
      )}

      <SessionDialog open={editing} project={project} folder={folder} demo={demo} onClose={() => setEditing(false)} onSave={onSave} />
    </section>
  );
}

/* ---------- Fenêtre de réglage ---------- */

const field =
  "mt-1 w-full min-h-[48px] px-4 rounded-xl bg-canvas border border-stoneStrong/70 text-base text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-ink";

function SessionDialog({
  open,
  project,
  folder,
  demo,
  onClose,
  onSave,
}: {
  open: boolean;
  project: TrackProject;
  folder: FolderState;
  demo: boolean;
  onClose: () => void;
  onSave: (changes: SessionPayload) => Promise<void>;
}) {
  const [daw, setDaw] = useState("");
  const [path, setPath] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [help, setHelp] = useState(false);
  const [info, setInfo] = useState("");
  const [folderBusy, setFolderBusy] = useState(false);
  const [touch, setTouch] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setDaw(project.session_daw || "");
    setPath(project.session_path || "");
    setNote(project.session_note || "");
    setBusy(false);
    setError("");
    setHelp(false);
    setInfo("");
    setTouch(isTouchOnly() && !demo);
  }, [open, project, demo]);

  const linked = folder.status !== "none" && folder.status !== "loading";

  /** Fichier de session choisi : on reconnaît le logiciel et le nom (le navigateur ne donne jamais le chemin). */
  const applySessionName = (name: string, where = "") => {
    const found = dawFromFileName(name);
    if (found) setDaw(found);
    const current = cleanPath(path);
    const label = found ? `${dawInfo(found)!.label} reconnu. ` : "";
    if (isFullPath(current)) {
      // On garde le dossier déjà saisi et on remplace seulement le nom du fichier.
      const sep = isWindowsPath(current) ? "\\" : "/";
      const dir = current.replace(/[\\/][^\\/]*[\\/]?$/, "");
      if (sessionFileName(current) !== name) setPath(`${dir}${sep}${name}`);
      setInfo(`${label}Vérifiez que le dossier du chemin est le bon.`);
    } else {
      setPath(where ? `${where}/${name}` : name);
      setInfo(`${label}Le navigateur ne donne que le nom, pas l’emplacement : collez le chemin complet pour pouvoir le copier.`);
    }
  };

  const onPickFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (f) applySessionName(f.name);
  };

  const linkFolder = async () => {
    setError("");
    setFolderBusy(true);
    try {
      const handle = demo ? "demo" : await pickFolder();
      if (!handle) return;
      const scan = await folder.link(handle);
      const n = scan?.audio.length || 0;
      const found = `${n} fichier${n > 1 ? "s" : ""} audio trouvé${n > 1 ? "s" : ""}.`;
      const session = scan?.sessions[0];
      if (session && (!daw || !isFullPath(path))) {
        const parts = session.split("/");
        const name = parts.pop()!;
        const root = handle === "demo" ? baseTitle(project.title) : handle.name;
        applySessionName(name, [root, ...parts].join("/"));
        setInfo((v) => `Dossier lié : ${found} ${v}`);
      } else setInfo(`Dossier lié : ${found}`);
    } catch {
      setError("Impossible d’ouvrir ce dossier. Réessayez avec un autre.");
    } finally {
      setFolderBusy(false);
    }
  };

  const submit = async (payload: SessionPayload) => {
    setBusy(true);
    setError("");
    try {
      await onSave(payload);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
      setBusy(false);
    }
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const p = cleanPath(path);
    if (!daw && !p && !linked) return setError("Choisissez un logiciel, un fichier de session ou un dossier.");
    void submit({ session_daw: daw || null, session_path: p.slice(0, 600) || null, session_note: note.trim().slice(0, 1000) || null });
  };

  const remove = async () => {
    await folder.unlink();
    await submit({ session_daw: null, session_path: null, session_note: null });
  };

  const hadSession = Boolean(project.session_daw || project.session_path || project.session_note || linked);

  return (
    <Dialog open={open} onClose={onClose} title="Session MAO" description="Retrouvez le fichier et les bounces de ce projet. Le client ne voit jamais cette partie.">
      <form onSubmit={save} noValidate>
        <fieldset>
          <legend className="text-sm font-semibold text-ink">Logiciel</legend>
          <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2">
            {DAWS.map((d) => (
              <button
                key={d.id}
                type="button"
                aria-pressed={daw === d.id}
                onClick={() => setDaw(daw === d.id ? "" : d.id)}
                className={`flex items-center gap-2 min-h-[48px] px-2.5 rounded-xl border text-left text-sm font-semibold transition ${
                  daw === d.id ? "border-ink bg-ink text-onInk" : "border-stone bg-canvas text-ink hover:border-stoneStrong"
                }`}
              >
                <DawBadge id={d.id} size={28} />
                <span className="min-w-0 truncate">{d.label}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <div className="mt-5">
          <label htmlFor="session-path" className="block text-sm font-semibold text-ink">
            Fichier de session
          </label>
          <div className="mt-1 flex gap-2">
            <input
              id="session-path"
              value={path}
              onChange={(e) => {
                setPath(e.target.value);
                setInfo("");
              }}
              placeholder={`/Users/moi/Musique/${baseTitle(project.title)}${dawInfo(daw)?.ext || ".logicx"}`}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              maxLength={600}
              className={`${field} !mt-0 min-w-0 flex-1 font-mono text-sm`}
            />
            {!touch && (
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                className="shrink-0 min-h-[48px] px-4 rounded-xl border border-stoneStrong text-sm font-semibold text-ink hover:bg-surface"
              >
                Parcourir…
              </button>
            )}
            <input ref={fileInput} type="file" className="hidden" tabIndex={-1} aria-hidden="true" onChange={onPickFile} />
          </div>
          <p aria-live="polite" className={`text-sm text-muted ${info ? "mt-1.5" : ""}`}>
            {info}
          </p>
          <button
            type="button"
            aria-expanded={help}
            onClick={() => setHelp((v) => !v)}
            className="mt-1 inline-flex items-center gap-1 min-h-[44px] text-sm font-semibold text-ink underline underline-offset-2"
          >
            Comment copier le chemin complet ?
          </button>
          {help && (
            <ul className="mb-1 space-y-2 rounded-xl bg-surface border border-stone p-3 text-sm text-ink">
              <li>
                <strong className="font-semibold">Mac :</strong> clic droit sur le fichier de session, maintenez la touche ⌥ Option, puis
                « Copier … en tant que chemin d’accès ».
              </li>
              <li>
                <strong className="font-semibold">Windows :</strong> Maj + clic droit sur le fichier, puis « Copier en tant que chemin d’accès ».
              </li>
              <li className="text-muted">Collez-le ici. Il sera aussi visible sur votre téléphone.</li>
            </ul>
          )}
        </div>

        <div className="mt-4 rounded-xl border border-stone bg-surface p-3">
          <p className="text-sm font-semibold text-ink">Dossier du projet</p>
          {folder.available ? (
            linked ? (
              <div className="mt-1 flex flex-wrap items-center gap-x-2">
                <span className="inline-flex min-w-0 items-center gap-1.5 text-sm text-ink">
                  <FolderOpen className="w-4 h-4 shrink-0 text-muted" aria-hidden="true" />
                  <span className="truncate">« {folder.name} » lié</span>
                </span>
                <span className="ml-auto flex gap-1">
                  <button type="button" onClick={linkFolder} disabled={folderBusy} className="min-h-[44px] px-3 rounded-full text-sm font-semibold text-ink hover:bg-canvas">
                    Changer
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void folder.unlink();
                      setInfo("");
                    }}
                    className="min-h-[44px] px-3 rounded-full text-sm font-semibold text-vermilionInk hover:bg-canvas"
                  >
                    Délier
                  </button>
                </span>
              </div>
            ) : (
              <>
                <p className="mt-0.5 text-sm text-muted">Vos derniers bounces s’affichent dans le projet, prêts à envoyer au client en un clic.</p>
                <button
                  type="button"
                  onClick={linkFolder}
                  disabled={folderBusy}
                  className="mt-2 w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-4 rounded-full border border-stoneStrong text-sm font-bold text-ink hover:bg-canvas disabled:opacity-60"
                >
                  <FolderPlus className="w-4 h-4" aria-hidden="true" /> {folderBusy ? "Lecture…" : "Choisir le dossier…"}
                </button>
              </>
            )
          ) : (
            <p className="mt-0.5 text-sm text-muted">
              {touch
                ? "À faire depuis votre ordinateur, dans Chrome ou Edge."
                : "Disponible dans Chrome ou Edge : ouvrez .wave avec l’un d’eux pour lier le dossier de vos bounces."}
            </p>
          )}
          {!demo && folder.available && (
            <p className="mt-1.5 text-xs text-muted">Mémorisé sur cet ordinateur uniquement. Rien n’est envoyé tant que vous n’envoyez pas un bounce.</p>
          )}
        </div>

        <label className="mt-4 block text-sm font-semibold text-ink">
          Notes <span className="font-normal text-muted">(facultatif)</span>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            maxLength={1000}
            placeholder="Plugins, réglages du bus master, disque externe…"
            className={`${field} py-3`}
          />
        </label>

        {error && (
          <p role="alert" className="mt-3 text-sm font-semibold text-vermilionInk">
            {error}
          </p>
        )}

        <div className="mt-6 flex flex-col-reverse sm:flex-row sm:items-center gap-2">
          {hadSession && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void remove()}
              className="sm:mr-auto inline-flex items-center justify-center gap-2 min-h-[48px] px-4 rounded-full text-sm font-semibold text-vermilionInk hover:bg-alabaster"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" /> Retirer la session
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="sm:ml-auto min-h-[48px] px-5 rounded-full border border-stone text-sm font-semibold text-ink hover:bg-alabaster"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={busy}
            className="min-h-[48px] px-5 rounded-full bg-ink text-onInk text-sm font-bold hover:opacity-90 disabled:opacity-60"
          >
            {busy ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/* ---------- Notes du client → repères Ableton ---------- */

type SaveWindow = Window & {
  showSaveFilePicker?: (o: {
    suggestedName?: string;
    startIn?: unknown;
    types?: { description: string; accept: Record<string, string[]> }[];
  }) => Promise<{ createWritable: () => Promise<{ write: (b: Blob) => Promise<void>; close: () => Promise<void> }> }>;
};

/**
 * « Ouvrir dans Ableton avec les notes » : la session du studio, avec les notes ouvertes du client
 * en repères (locators). L'original reste intact : on enregistre une copie à côté.
 */
function AbletonNotes({ project, source, demo }: { project: TrackProject; source: SessionFile | null; demo: boolean }) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ name: string; count: number; bpm: number; downloaded: boolean } | null>(null);
  const [error, setError] = useState("");
  const markers = markersFromComments(project.comments);
  const count = markers.length;

  useEffect(() => {
    setDone(null);
    setError("");
  }, [project.id]);

  const run = async (file: File, handle?: SessionFile["handle"]) => {
    setBusy(true);
    setError("");
    setDone(null);
    try {
      if (demo) {
        await new Promise((r) => setTimeout(r, 900));
        setDone({ name: copyName(file.name), count, bpm: project.bpm || 120, downloaded: false });
        return;
      }
      const xml = await readAls(file);
      const bpm = alsTempo(xml) ?? (project.bpm || 120);
      const out = addLocators(xml, markers, bpm);
      const blob = await writeAls(out.xml);
      const name = copyName(file.name);
      const w = window as SaveWindow;
      if (w.showSaveFilePicker) {
        try {
          const target = await w.showSaveFilePicker({
            suggestedName: name,
            startIn: handle,
            types: [{ description: "Session Ableton Live", accept: { "application/octet-stream": [".als"] } }],
          });
          const writable = await target.createWritable();
          await writable.write(blob);
          await writable.close();
          setDone({ name, count: out.added, bpm, downloaded: false });
          return;
        } catch (err) {
          if ((err as Error)?.name === "AbortError") return;
        }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setDone({ name, count: out.added, bpm, downloaded: true });
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "La session n’a pas pu être lue.");
    } finally {
      setBusy(false);
    }
  };

  const start = async () => {
    if (source && (demo || source.handle)) {
      const file = await source.getFile().catch(() => null);
      if (file) return run(demo ? new File([], source.name) : file, source.handle);
    }
    inputRef.current?.click();
  };

  return (
    <div data-ableton-notes="" className="mt-3 rounded-xl border border-stone bg-canvas p-3">
      <div className="flex items-start gap-3">
        <DawBadge id="ableton" size={36} />
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-bold text-ink">Les notes du client dans Ableton</h3>
          <p className="text-sm text-muted">
            {count === 0
              ? "Aucune note ouverte pour l’instant."
              : `${count} note${count > 1 ? "s" : ""} ouverte${count > 1 ? "s" : ""} → des repères (locators) en haut de l’arrangement, au bon endroit.`}
          </p>
        </div>
      </div>
      {source && (
        <p className="mt-2 text-xs text-muted truncate" title={source.path}>
          Session trouvée : <span className="font-semibold text-ink">{source.path}</span>
        </p>
      )}
      <button
        type="button"
        disabled={busy || count === 0}
        onClick={() => void start()}
        className="mt-3 w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-full bg-ink text-onInk text-sm font-bold hover:opacity-90 disabled:opacity-40"
      >
        {busy ? <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Plus className="w-4 h-4" aria-hidden="true" />}
        {busy ? "Ajout des repères…" : source ? "Ajouter les notes à ma session" : "Choisir ma session .als"}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept=".als"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void run(f);
        }}
      />
      <div aria-live="polite">
        {done && (
          <div className="mt-3 rounded-xl bg-surface border border-stone p-3 text-sm text-ink">
            <p className="flex items-center gap-2 font-bold">
              <Check className="w-4 h-4 text-emeraldDeep" aria-hidden="true" />
              {done.downloaded ? "Copie téléchargée" : "Copie enregistrée"} : « {done.name} »
            </p>
            <ol className="mt-2 ml-5 list-decimal space-y-1 text-muted">
              {done.downloaded && <li>Placez-la dans le dossier du projet, à côté de l’original.</li>}
              <li>Ouvrez-la dans Ableton : vos pistes et réglages sont intacts.</li>
              <li>
                Les {done.count} notes sont dans la barre des repères, au-dessus de l’arrangement (tempo du set : {Math.round(done.bpm)} BPM).
              </li>
            </ol>
            {demo && <p className="mt-2 text-xs text-muted">Aperçu : aucun fichier n’est créé ici.</p>}
          </div>
        )}
        {error && (
          <p role="alert" className="mt-3 text-sm text-vermilionInk">
            {error}
          </p>
        )}
      </div>
      {!source && !done && (
        <p className="mt-2 text-xs text-muted">
          Votre fichier n’est pas modifié : on en enregistre une copie « + notes ». À faire depuis l’ordinateur où se trouve la session.
        </p>
      )}
    </div>
  );
}
