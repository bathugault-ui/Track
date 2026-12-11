"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Check, Copy, ExternalLink, Pencil, RefreshCw, Trash2, Users } from "lucide-react";
import Dialog from "@/components/Dialog";
import { artistPath, artistSummary, type StudioClient } from "@/lib/artists";
import type { TrackProject } from "@/lib/types";

interface Props {
  artists: StudioClient[];
  projects: TrackProject[];
  onOpenProject: (projectId: string) => void;
  onRename: (id: string, name: string) => Promise<void>;
  onNewLink: (id: string) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
}

const dateFr = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) : "";

/** URL complète de l'espace (aperçu de démo : la page d'exemple en ligne). */
export function artistUrl(token: string) {
  const origin = process.env.NEXT_PUBLIC_DEMO_ORIGIN || (typeof window !== "undefined" ? window.location.origin : "");
  return `${origin}${artistPath(process.env.NEXT_PUBLIC_DEMO_ORIGIN ? "demo" : token)}`;
}

/**
 * Artistes du studio : chaque client a un lien unique qui regroupe tous ses projets.
 * Ils sont créés automatiquement à partir de l'e-mail du client d'un projet.
 */
export default function ArtistsPanel({ artists, projects, onOpenProject, onRename, onNewLink, onRemove }: Props) {
  const [copied, setCopied] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [editing, setEditing] = useState<StudioClient | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const copy = async (a: StudioClient) => {
    const url = artistUrl(a.token);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(a.id);
      setStatus(`Lien de l’espace de ${a.name} copié.`);
      setTimeout(() => setCopied(null), 2500);
    } catch {
      setStatus(`Copiez ce lien : ${url}`);
    }
  };

  const openEdit = (a: StudioClient) => {
    setEditing(a);
    setName(a.name);
    setError("");
    setConfirmDelete(false);
  };

  const run = async (fn: () => Promise<void>, close = true) => {
    setBusy(true);
    setError("");
    try {
      await fn();
      if (close) setEditing(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action impossible. Réessayez.");
    } finally {
      setBusy(false);
    }
  };

  const list = artists
    .map((a) => ({ a, s: artistSummary(a, projects) }))
    .sort((x, y) => (y.s.last || "").localeCompare(x.s.last || ""));

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="artists-title" className="sr-only lg:not-sr-only font-display uppercase text-3xl leading-none text-ink">Artistes</h2>
        <p className="text-sm text-muted">Un lien par artiste : il retrouve tous ses projets au même endroit.</p>
      </div>

      {list.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-stoneStrong p-6 text-center">
          <Users className="w-6 h-6 mx-auto text-muted" aria-hidden="true" />
          <p className="mt-2 text-sm text-ink font-semibold">Aucun artiste pour l’instant</p>
          <p className="mt-1 text-sm text-muted">
            Ajoutez l’e-mail du client sur un projet (crayon ✎) : ses projets sont regroupés automatiquement.
          </p>
        </div>
      ) : (
        <ul className="mt-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {list.map(({ a, s }) => (
            <li key={a.id} className="rounded-2xl bg-surface border border-stone p-4">
              <div className="flex items-start gap-3">
                <span aria-hidden="true" className="shrink-0 w-10 h-10 rounded-full bg-pop text-jet grid place-items-center font-bold">
                  {a.name.trim().charAt(0).toUpperCase() || "?"}
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold text-ink truncate">{a.name}</h3>
                  <p className="text-sm text-muted truncate">
                    {s.count} projet{s.count > 1 ? "s" : ""}
                    {s.last ? ` · actif le ${dateFr(s.last)}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openEdit(a)}
                  aria-label={`Modifier l’artiste ${a.name}`}
                  className="shrink-0 -mr-1 -mt-1 grid place-items-center w-11 h-11 rounded-full text-muted hover:text-ink hover:bg-alabaster"
                >
                  <Pencil className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {s.toPay > 0 && (
                <p className="mt-3 inline-flex rounded-full bg-amber-100 text-amber-900 px-2.5 py-1 text-xs font-semibold">
                  À régler : {s.toPayLabel}
                </p>
              )}

              {s.count > 0 && (
                <ul className="mt-3 space-y-1" aria-label={`Projets de ${a.name}`}>
                  {s.projects.slice(0, 3).map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => onOpenProject(p.id)}
                        className="w-full text-left min-h-[36px] text-sm text-ink hover:underline underline-offset-2 truncate"
                      >
                        {p.title}
                      </button>
                    </li>
                  ))}
                  {s.count > 3 && <li className="text-xs text-muted">+ {s.count - 3} autre{s.count - 3 > 1 ? "s" : ""}</li>}
                </ul>
              )}

              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => copy(a)}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-full bg-ink text-onInk text-sm font-semibold"
                >
                  {copied === a.id ? <Check className="w-4 h-4" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />}
                  {copied === a.id ? "Copié" : "Copier le lien"}
                </button>
                <Link
                  href={artistPath(a.token)}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-full border border-stone text-sm font-semibold text-ink hover:border-stoneStrong"
                >
                  <ExternalLink className="w-4 h-4" aria-hidden="true" /> Voir son espace
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}

      <p className="sr-only" aria-live="polite">
        {status}
      </p>

      <Dialog
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing ? `Artiste : ${editing.name}` : "Artiste"}
        description="Le nom s’affiche en haut de son espace."
      >
        {editing && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const n = name.trim();
              if (!n) return setError("Indiquez un nom.");
              void run(() => onRename(editing.id, n.slice(0, 80)));
            }}
          >
            <div>
              <label htmlFor="artist-name" className="block text-sm font-semibold text-ink">
                Nom de l’artiste
              </label>
              <input
                id="artist-name"
                value={name}
                maxLength={80}
                onChange={(e) => setName(e.target.value)}
                className="mt-1.5 w-full min-h-[48px] px-4 rounded-xl border border-stone bg-surface text-base text-ink"
              />
              {editing.email && <p className="mt-1.5 text-sm text-muted break-all">Projets regroupés pour : {editing.email}</p>}
            </div>

            {error && (
              <p role="alert" className="text-sm text-red-700">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[48px] rounded-full bg-pop text-jet font-bold disabled:opacity-60"
            >
              Enregistrer
            </button>

            <div className="border-t border-stone pt-4 space-y-2">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await onNewLink(editing.id);
                    setStatus("Nouveau lien créé : l’ancien ne fonctionne plus.");
                  })
                }
                className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] rounded-full border border-stone text-sm font-semibold text-ink"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" /> Nouveau lien (l’ancien ne marchera plus)
              </button>
              {confirmDelete ? (
                <div className="rounded-2xl border border-red-300 p-3 space-y-2">
                  <p className="text-sm text-ink">
                    Supprimer l’espace de {editing.name} ? Ses projets restent intacts, seul le regroupement disparaît.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => setConfirmDelete(false)} className="min-h-[44px] rounded-full border border-stone text-sm font-semibold text-ink">
                      Annuler
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => run(() => onRemove(editing.id))}
                      className="min-h-[44px] rounded-full bg-red-700 text-white text-sm font-semibold"
                    >
                      Supprimer
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] rounded-full text-sm font-semibold text-red-700"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" /> Supprimer l’espace
                </button>
              )}
            </div>
          </form>
        )}
      </Dialog>
    </div>
  );
}
