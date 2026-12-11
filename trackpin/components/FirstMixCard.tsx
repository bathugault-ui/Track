"use client";

import React, { useRef, useState } from "react";
import { Hourglass, Share2, Upload } from "lucide-react";

interface Props {
  mode: "creator" | "client";
  /** Créateur : dépose le premier mix (V1). */
  onAddVersion?: (label: string, file: File, onProgress?: (message: string) => void) => Promise<unknown>;
  onShare?: () => void;
  artistName?: string;
  studioName?: string;
  title: string;
}

/**
 * Projet créé sans fichier : le lien existe déjà, le morceau arrivera plus tard.
 * Le studio dépose le premier mix ici ; le client voit « en préparation ».
 */
export default function FirstMixCard({ mode, onAddVersion, onShare, artistName, studioName, title }: Props) {
  const heading = (
    <h1 id="track-title" className="mb-4 font-display uppercase text-4xl sm:text-6xl leading-[0.95] tracking-tight text-ink text-balance">
      {title}
    </h1>
  );
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [dragOver, setDragOver] = useState(false);

  if (mode === "client") {
    return (
      <>
      {heading}
      <section aria-labelledby="first-mix-title" className="rounded-3xl bg-surface border border-stone p-6 sm:p-8 text-center">
        <span aria-hidden="true" className="mx-auto w-14 h-14 rounded-2xl bg-brand/15 text-brandText grid place-items-center">
          <Hourglass className="w-7 h-7" />
        </span>
        <h2 id="first-mix-title" className="mt-4 font-display uppercase text-3xl leading-none text-ink">
          Morceau en préparation
        </h2>
        <p className="mt-3 text-muted max-w-md mx-auto">
          {studioName || "Le studio"} travaille sur votre titre. Revenez sur ce lien : le mix apparaîtra ici dès qu’il est prêt.
        </p>
        <p className="mt-2 text-sm text-muted max-w-md mx-auto">
          En attendant, ajoutez un morceau de référence ci-dessous ou écrivez au studio.
        </p>
      </section>
      </>
    );
  }

  const send = async (file: File | undefined | null) => {
    if (!file || !onAddVersion) return;
    setError("");
    if (!/\.(wav|mp3)$/i.test(file.name)) return setError("Format non pris en charge : choisissez un fichier WAV ou MP3.");
    setBusy(`Envoi de ${file.name}…`);
    try {
      await onAddVersion("V1 · Mix", file, setBusy);
    } catch (e) {
      setError(e instanceof Error ? e.message : "L’envoi a échoué. Réessayez.");
    } finally {
      setBusy("");
    }
  };

  return (
    <>
    {heading}
    <section aria-labelledby="first-mix-title" className="rounded-3xl bg-surface border border-stone p-5 sm:p-6">
      <h2 id="first-mix-title" className="font-display uppercase text-3xl leading-none text-ink">
        Premier mix
      </h2>
      <p className="mt-2 text-sm text-muted">
        {artistName ? `${artistName} a` : "Votre client a"} déjà son lien. Dès que vous déposez le mix, il le découvre sur la même page.
      </p>

      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          void send(e.dataTransfer.files?.[0]);
        }}
        className={`mt-4 flex flex-col items-center justify-center gap-2 min-h-[140px] rounded-2xl border-2 border-dashed px-4 text-center cursor-pointer transition ${
          dragOver ? "border-vermilionDeep bg-orange-50" : "border-stoneStrong/60 bg-alabaster hover:border-stoneStrong"
        } ${busy ? "pointer-events-none opacity-70" : ""}`}
      >
        <Upload className="w-7 h-7 text-ink" aria-hidden="true" />
        <span className="font-semibold text-ink">{busy || "Déposer le premier mix"}</span>
        <span className="text-sm text-muted">WAV ou MP3 · ou glissez-le ici</span>
        <input
          ref={input}
          type="file"
          accept=".wav,.mp3,audio/wav,audio/mpeg"
          className="sr-only"
          disabled={Boolean(busy)}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            void send(f);
          }}
        />
      </label>
      <p className="sr-only" aria-live="polite">
        {busy}
      </p>
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {onShare && (
        <button
          type="button"
          onClick={onShare}
          className="mt-4 w-full inline-flex items-center justify-center gap-2 min-h-[48px] rounded-full border border-stone text-sm font-semibold text-ink hover:border-stoneStrong"
        >
          <Share2 className="w-4 h-4" aria-hidden="true" /> Renvoyer le lien {artistName ? `à ${artistName}` : "au client"}
        </button>
      )}
    </section>
    </>
  );
}
