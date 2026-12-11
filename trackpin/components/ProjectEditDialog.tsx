"use client";

import React, { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import Dialog from "@/components/Dialog";
import { ROUND_CHOICES, roundChoiceLabel } from "@/lib/rounds";
import type { TrackProject } from "@/lib/types";

export interface ProjectEditPayload {
  title: string;
  bpm: number;
  client_email: string | null;
  revision_rounds: number | null;
}

interface Props {
  project: TrackProject | null;
  onClose: () => void;
  onSave: (project: TrackProject, changes: ProjectEditPayload) => Promise<void>;
  onDelete: (project: TrackProject) => Promise<void>;
}

const field =
  "mt-1 w-full min-h-[48px] px-4 rounded-xl bg-canvas border border-stoneStrong/70 text-base text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-ink";

/** « Modifier le projet » : nom, BPM, e-mail du client, et suppression définitive (avec « Annuler » pendant quelques secondes). */
export default function ProjectEditDialog({ project, onClose, onSave, onDelete }: Props) {
  const [title, setTitle] = useState("");
  const [bpm, setBpm] = useState("120");
  const [email, setEmail] = useState("");
  const [rounds, setRounds] = useState<number | null>(null);
  const [busy, setBusy] = useState<"save" | "delete" | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!project) return;
    setTitle(project.title);
    setBpm(String(project.bpm || 120));
    setEmail(project.client_email || "");
    setRounds(project.revision_rounds ?? null);
    setBusy(null);
    setError("");
  }, [project]);

  if (!project) return null;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(bpm.replace(",", "."));
    if (!title.trim()) return setError("Donnez un nom au projet.");
    if (!Number.isFinite(n) || n < 20 || n > 400) return setError("Le BPM doit être entre 20 et 400.");
    setBusy("save");
    setError("");
    try {
      await onSave(project, { title: title.trim().slice(0, 120), bpm: Math.round(n * 100) / 100, client_email: email.trim() || null, revision_rounds: rounds });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
      setBusy(null);
    }
  };

  const remove = async () => {
    setBusy("delete");
    setError("");
    try {
      await onDelete(project);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Suppression impossible.");
      setBusy(null);
    }
  };

  return (
    <Dialog open onClose={onClose} title="Modifier le projet">
      {(
        <form onSubmit={save} noValidate>
          <label className="block text-sm font-semibold text-ink">
            Nom du projet
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required className={field} />
          </label>
          <label className="mt-4 block text-sm font-semibold text-ink">
            BPM
            <input value={bpm} onChange={(e) => setBpm(e.target.value)} inputMode="decimal" className={field} />
          </label>
          <label className="mt-4 block text-sm font-semibold text-ink">
            E-mail du client <span className="font-normal text-muted">(facultatif)</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="off"
              placeholder="client@exemple.fr"
              className={field}
            />
          </label>
          <label className="mt-4 block text-sm font-semibold text-ink">
            Tours de révision inclus
            <select
              value={rounds === null ? "" : String(rounds)}
              onChange={(e) => setRounds(e.target.value === "" ? null : Number(e.target.value))}
              className={field}
            >
              {ROUND_CHOICES.map((n) => (
                <option key={String(n)} value={n === null ? "" : String(n)}>
                  {roundChoiceLabel(n)}
                </option>
              ))}
            </select>
          </label>
          <p className="mt-2 text-sm text-muted">Le prix se change dans le projet, onglet « Livraison ».</p>
          {error && (
            <p role="alert" className="mt-3 text-sm font-semibold text-vermilionInk">
              {error}
            </p>
          )}
          <div className="mt-6 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
            <button
              type="button"
              onClick={() => void remove()}
              disabled={busy !== null}
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-4 rounded-full text-sm font-semibold text-vermilionInk hover:bg-alabaster"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" /> Supprimer le projet
            </button>
            <button
              type="submit"
              disabled={busy !== null}
              className="min-h-[48px] px-6 rounded-full bg-ink text-onInk text-sm font-bold hover:bg-ink/90 disabled:opacity-60"
            >
              {busy === "save" ? "Enregistrement…" : "Enregistrer"}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
