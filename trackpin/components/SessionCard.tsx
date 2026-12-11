"use client";

import React, { useEffect, useState } from "react";
import { Check, ChevronDown, Copy, FolderOpen, Pencil, Plus, Trash2 } from "lucide-react";
import Dialog from "@/components/Dialog";
import type { TrackProject } from "@/lib/types";

/** Logiciels proposés (le studio peut aussi en taper un autre). */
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

/** Nom du fichier à partir du chemin (Mac ou Windows). */
export function sessionFileName(path?: string | null) {
  if (!path) return "";
  const clean = path.trim().replace(/^["']|["']$/g, "").replace(/[\\/]+$/, "");
  return clean.split(/[\\/]/).pop() || clean;
}

const isWindowsPath = (path: string) => /^[a-zA-Z]:\\|^\\\\/.test(path.trim());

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

interface CardProps {
  project: TrackProject;
  onSave: (changes: SessionPayload) => Promise<void>;
}

/** Encadré « Session MAO » du projet : visible uniquement par le studio. */
export default function SessionCard({ project, onSave }: CardProps) {
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState<"" | "ok" | "fail">("");
  const [noteOpen, setNoteOpen] = useState(false);
  const path = project.session_path?.trim() || "";
  const daw = dawInfo(project.session_daw);
  const hasSession = Boolean(path || daw);

  useEffect(() => setCopied(""), [project.id, path]);

  useEffect(() => setNoteOpen(false), [project.id]);

  const copy = async () => {
    const ok = await copyText(path);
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
            <span className="block text-sm text-muted">Retrouvez votre fichier Logic, Ableton, FL… en 2 secondes.</span>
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
                {sessionFileName(path) || "Chemin non renseigné"}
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

          {path && (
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
        </div>
      )}

      <SessionDialog open={editing} project={project} onClose={() => setEditing(false)} onSave={onSave} />
    </section>
  );
}

const field =
  "mt-1 w-full min-h-[48px] px-4 rounded-xl bg-canvas border border-stoneStrong/70 text-base text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-ink";

function SessionDialog({
  open,
  project,
  onClose,
  onSave,
}: {
  open: boolean;
  project: TrackProject;
  onClose: () => void;
  onSave: (changes: SessionPayload) => Promise<void>;
}) {
  const [daw, setDaw] = useState("");
  const [path, setPath] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [help, setHelp] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDaw(project.session_daw || "");
    setPath(project.session_path || "");
    setNote(project.session_note || "");
    setBusy(false);
    setError("");
    setHelp(false);
  }, [open, project]);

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
    const cleanPath = path.trim().replace(/^["']|["']$/g, "");
    if (!daw && !cleanPath) return setError("Choisissez un logiciel ou collez le chemin de la session.");
    void submit({ session_daw: daw || null, session_path: cleanPath.slice(0, 600) || null, session_note: note.trim().slice(0, 1000) || null });
  };

  const hadSession = Boolean(project.session_daw || project.session_path || project.session_note);

  return (
    <Dialog open={open} onClose={onClose} title="Session MAO" description="Retrouvez le fichier de ce projet sur votre ordinateur. Le client ne le voit jamais.">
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

        <label className="mt-5 block text-sm font-semibold text-ink">
          Chemin de la session
          <input
            value={path}
            onChange={(e) => setPath(e.target.value)}
            placeholder={`/Users/moi/Musique/${project.title.split(/[—–-]/)[0].trim() || "Projet"}${dawInfo(daw)?.ext || ".logicx"}`}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            maxLength={600}
            className={`${field} font-mono text-sm`}
          />
        </label>
        <button
          type="button"
          aria-expanded={help}
          onClick={() => setHelp((v) => !v)}
          className="mt-1 inline-flex items-center gap-1 min-h-[44px] text-sm font-semibold text-ink underline underline-offset-2"
        >
          Comment copier ce chemin ?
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
            <li className="text-muted">Collez-le ici. Vous pouvez le renseigner depuis l’ordinateur du studio, il sera aussi visible sur votre téléphone.</li>
          </ul>
        )}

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
              onClick={() => void submit({ session_daw: null, session_path: null, session_note: null })}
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
