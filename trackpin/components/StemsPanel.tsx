"use client";

import React, { useRef, useState } from "react";
import { Download, FileAudio, Layers, Lock, Plus, X } from "lucide-react";
import { showUndo } from "@/components/Undo";
import { fitForUpload } from "@/lib/audioCompress";
import { formatBytes, MAX_STEM_BYTES, STEM_EXT, type ProjectFile, type ProjectFilesStore } from "@/lib/projectFiles";

/** Nom lisible tiré du fichier : « Nuit_Blanche_ACAPELLA.wav » → « Nuit Blanche ACAPELLA ». */
const labelFromName = (name: string) => name.replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ").trim().slice(0, 120) || "Stem";

interface Props {
  mode: "client" | "creator";
  store: ProjectFilesStore;
  /** Client : le règlement est-il encore attendu ? */
  locked: boolean;
  /** Lien d'écoute du client (téléchargement des stems). */
  shareToken: string;
}

/** Stems livrés avec le master (instru, voix, a cappella…), débloqués au règlement. */
export default function StemsPanel({ mode, store, locked, shareToken }: Props) {
  // Retrait en attente (« Annuler ») : masqué tout de suite, effacé après le délai
  const [hidden, setHidden] = useState<string[]>([]);
  const stems = store.stems.filter((s) => !hidden.includes(s.id));
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState<string | null>(null);

  if (mode === "client" && stems.length === 0) return null;

  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files || []);
    e.target.value = "";
    if (!list.length) return;
    setError("");
    const refused: string[] = [];
    const ok = list.filter((f) => {
      if (!STEM_EXT.test(f.name)) refused.push(`${f.name} (format)`);
      // Un WAV trop lourd est compressé sans perte en FLAC juste avant l'envoi
      else if (f.size > MAX_STEM_BYTES && !/\.wav$/i.test(f.name)) refused.push(`${f.name} (plus de 50 Mo)`);
      else return true;
      return false;
    });
    for (let i = 0; i < ok.length; i++) {
      let f = ok[i];
      const prefix = ok.length > 1 ? `${i + 1}/${ok.length} · ` : "";
      try {
        if (f.size > MAX_STEM_BYTES) {
          const name = f.name;
          f = (await fitForUpload(f, (pct) => setProgress(`${prefix}${name} : compression sans perte… ${pct} %`), MAX_STEM_BYTES)).file;
        }
        setProgress(`${prefix}${f.name}…`);
        await store.addFile("stem", f, labelFromName(f.name), (m) => setProgress(`${prefix}${f.name} : ${m.toLowerCase()}`));
      } catch (err) {
        refused.push(`${f.name} (${err instanceof Error ? err.message.toLowerCase() : "échec"})`);
      }
    }
    setProgress("");
    if (refused.length) setError(`Non ajouté${refused.length > 1 ? "s" : ""} : ${refused.join(", ")}.`);
  };

  const download = async (s: ProjectFile) => {
    setDownloading(s.id);
    setError("");
    try {
      await store.downloadStem(s.id, shareToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Téléchargement impossible.");
    } finally {
      setDownloading(null);
    }
  };

  const remove = (s: ProjectFile) => {
    setError("");
    setHidden((h) => [...h, s.id]);
    const unhide = () => setHidden((h) => h.filter((id) => id !== s.id));
    showUndo({
      message: `Stem « ${s.label} » retiré`,
      onUndo: unhide,
      onCommit: async () => {
        await store.remove(s.id);
        unhide();
      },
      failMessage: `« ${s.label} » n’a pas pu être retiré.`,
    });
  };

  return (
    <div className="mt-5 pt-4 border-t border-stone">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
          <Layers className="w-4 h-4 text-muted" aria-hidden="true" /> Stems{stems.length ? ` · ${stems.length}` : ""}
        </h3>
        {mode === "client" && locked && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted">
            <Lock className="w-3.5 h-3.5" aria-hidden="true" /> Débloqués au règlement
          </span>
        )}
      </div>
      {mode === "creator" && stems.length === 0 && (
        <p className="mt-1 text-sm text-muted leading-snug">Instru, voix, a cappella… livrés avec le master, débloqués au même moment.</p>
      )}

      {stems.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {stems.map((s) => (
            <li key={s.id} className="flex items-center gap-2.5 rounded-xl border border-stone bg-surface px-3 py-2">
              <FileAudio className="w-4 h-4 shrink-0 text-muted" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink" title={s.file_name || s.label}>
                  {s.label}
                </p>
                <p className="truncate text-xs text-muted">{[s.file_name, formatBytes(s.size_bytes)].filter(Boolean).join(" · ")}</p>
              </div>
              {mode === "creator" ? (
                <button
                  type="button"
                  onClick={() => remove(s)}
                  aria-label={`Retirer le stem : ${s.label}`}
                  className="inline-flex w-11 h-11 shrink-0 items-center justify-center rounded-full text-muted hover:text-ink hover:bg-canvas"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              ) : locked ? (
                <Lock className="w-4 h-4 shrink-0 text-muted" aria-label="Verrouillé jusqu’au règlement" />
              ) : (
                <button
                  type="button"
                  onClick={() => void download(s)}
                  disabled={downloading === s.id}
                  aria-label={`Télécharger : ${s.label}`}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 shrink-0 rounded-full bg-emerald-700 text-white text-sm font-bold hover:bg-emerald-800 disabled:opacity-60"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  {downloading === s.id ? "…" : "Télécharger"}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {mode === "creator" && (
        <>
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={Boolean(progress)}
            className="mt-3 w-full min-h-[44px] px-4 rounded-full bg-surface border border-stone text-sm font-semibold text-ink hover:border-stoneStrong flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            {progress ? `Envoi ${progress}` : stems.length ? "Ajouter des stems" : "Déposer des stems"}
          </button>
          <input
            ref={input}
            type="file"
            multiple
            accept=".wav,.aif,.aiff,.flac,.mp3,.zip"
            className="hidden"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => void onPick(e)}
          />
          <p className="mt-1.5 text-xs text-muted">WAV, AIFF, FLAC, MP3 ou ZIP · 50 Mo max par fichier (WAV plus lourd compressé sans perte) · plusieurs à la fois</p>
        </>
      )}
      <p aria-live="polite" className="sr-only">
        {progress ? `Envoi ${progress}` : ""}
      </p>
      {error && (
        <p role="alert" className="mt-2 text-sm text-vermilionInk">
          {error}
        </p>
      )}
    </div>
  );
}
