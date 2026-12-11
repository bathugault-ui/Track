"use client";

import React from "react";
import { Check, Plus } from "lucide-react";
import type { StudioClient } from "@/lib/artists";

interface Props {
  artists: StudioClient[];
  /** "" = aucun, "new" = nouvel artiste, sinon id de l'artiste. */
  value: string;
  onChange: (value: string) => void;
  newName: string;
  onNewName: (v: string) => void;
  newEmail: string;
  onNewEmail: (v: string) => void;
}

/** « Pour qui ? » : premier choix du nouveau projet. Un tap sur un artiste existant, ou juste un nom. */
export default function ArtistPicker({ artists, value, onChange, newName, onNewName, newEmail, onNewEmail }: Props) {
  const chip = (active: boolean) =>
    `inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full border text-sm font-semibold transition ${
      active ? "bg-ink text-onInk border-ink" : "bg-surface text-ink border-stone hover:border-stoneStrong"
    }`;
  const picked = artists.find((a) => a.id === value);

  return (
    <fieldset>
      <legend className="block text-sm font-semibold text-ink mb-1.5">Pour qui ?</legend>
      {artists.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {artists.map((a) => (
            <button key={a.id} type="button" aria-pressed={value === a.id} onClick={() => onChange(value === a.id ? "" : a.id)} className={chip(value === a.id)}>
              {value === a.id && <Check className="w-4 h-4" aria-hidden="true" />}
              {a.name}
            </button>
          ))}
          <button type="button" aria-pressed={value === "new"} onClick={() => onChange(value === "new" ? "" : "new")} className={chip(value === "new")}>
            <Plus className="w-4 h-4" aria-hidden="true" /> Nouvel artiste
          </button>
        </div>
      )}

      {picked && (
        <p className="mt-2 text-sm text-muted">
          {picked.email ? `Le projet rejoint l’espace de ${picked.name} (${picked.email}).` : `Le projet rejoint l’espace de ${picked.name}.`}
        </p>
      )}

      {(value === "new" || artists.length === 0) && (
        <div className={`${artists.length > 0 ? "mt-3" : ""} space-y-3`}>
          <div>
            <label htmlFor="new-artist-name" className="sr-only">
              Nom de l’artiste
            </label>
            <input
              id="new-artist-name"
              type="text"
              autoComplete="off"
              maxLength={80}
              placeholder="Nom de l’artiste (ex : Lucas)"
              value={newName}
              onChange={(e) => onNewName(e.target.value)}
              className="w-full min-h-[48px] px-3.5 rounded-xl bg-surface border border-stoneStrong placeholder:text-muted"
            />
          </div>
          <div>
            <label htmlFor="new-client-email" className="block text-sm text-ink mb-1">
              Son e-mail <span className="text-muted">(facultatif : il sera prévenu de chaque nouveauté)</span>
            </label>
            <input
              id="new-client-email"
              type="email"
              inputMode="email"
              autoComplete="off"
              placeholder="artiste@exemple.fr"
              value={newEmail}
              onChange={(e) => onNewEmail(e.target.value)}
              className="w-full min-h-[48px] px-3.5 rounded-xl bg-surface border border-stoneStrong placeholder:text-muted"
            />
          </div>
        </div>
      )}
    </fieldset>
  );
}
