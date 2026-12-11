"use client";

import React, { useEffect, useRef, useState } from "react";
import { showUndo } from "@/components/Undo";
import { ChevronDown, Disc3, ExternalLink, Link2, Pause, Play, Plus, Upload, X } from "lucide-react";
import { formatTimecode } from "@/lib/audioUtils";
import { linkSource, MAX_REFERENCE_BYTES, normalizeLink, REFERENCE_EXT, type ProjectFile, type ProjectFilesStore } from "@/lib/projectFiles";

/** Un seul son à la fois : la référence et le mix se mettent en pause l'un l'autre. */
export const SOLO_EVENT = "wave:solo";
export const announceSolo = (source: string) => window.dispatchEvent(new CustomEvent(SOLO_EVENT, { detail: source }));

function since(iso: string) {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 60) return min < 1 ? "à l’instant" : `il y a ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `il y a ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "hier" : `il y a ${d} j`;
}

interface Props {
  mode: "client" | "creator";
  store: ProjectFilesStore;
  /** Volume perçu de la version écoutée (LUFS), pour égaliser la référence. */
  mixLoudness?: number | null;
}

export default function ReferencePanel({ mode, store, mixLoudness }: Props) {
  const [hidden, setHidden] = useState<string[]>([]);
  const refs = store.references.filter((r) => !hidden.includes(r.id));
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [current, setCurrent] = useState<string | null>(null);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [matched, setMatched] = useState(true);
  // Replié par défaut : une ligne, pour garder les notes près du lecteur
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState<null | "file" | "link">(null);
  const [pickedFile, setPickedFile] = useState<File | null>(null);
  const [label, setLabel] = useState("");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const currentIdRef = useRef<string | null>(null);

  const currentRef = refs.find((r) => r.id === current) || null;
  const gainDb = matched && currentRef?.loudness != null ? Math.max(-15, Math.min(0, (mixLoudness ?? -14) - currentRef.loudness)) : 0;

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = Math.pow(10, gainDb / 20);
  }, [gainDb, current]);

  // Le mix démarre : on coupe la référence
  useEffect(() => {
    const onSolo = (e: Event) => {
      if ((e as CustomEvent).detail !== "reference") audioRef.current?.pause();
    };
    window.addEventListener(SOLO_EVENT, onSolo);
    return () => window.removeEventListener(SOLO_EVENT, onSolo);
  }, []);

  useEffect(() => () => audioRef.current?.pause(), []);

  const toggle = async (r: ProjectFile) => {
    const el = audioRef.current;
    if (!el || !r.play_url) return;
    if (current === r.id && !el.paused) {
      el.pause();
      return;
    }
    if (current !== r.id) {
      el.src = r.play_url;
      currentIdRef.current = r.id;
      setCurrent(r.id);
      setTime(0);
      setDuration(0);
    }
    announceSolo("reference");
    await el.play().catch(() => setError("Lecture impossible sur cet appareil."));
  };

  const resetForm = () => {
    setAdding(null);
    setPickedFile(null);
    setLabel("");
    setLink("");
    setError("");
  };

  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setError("");
    setDone("");
    if (!REFERENCE_EXT.test(f.name)) return setError("Formats acceptés : MP3, WAV, M4A, AAC ou FLAC.");
    if (f.size > MAX_REFERENCE_BYTES) return setError("Fichier trop lourd : 25 Mo maximum. Un MP3 suffit.");
    setPickedFile(f);
    setAdding("file");
    setLabel("");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      if (adding === "link") {
        const url = normalizeLink(link);
        if (!url) return setError("Collez un lien valide (Spotify, YouTube, Deezer…).");
        setBusy("Ajout…");
        await store.addLink(url, label.trim() || `Référence ${linkSource(url)}`);
      } else if (pickedFile) {
        setBusy("Analyse du son…");
        await store.addFile("reference", pickedFile, label.trim() || pickedFile.name.replace(/\.[a-z0-9]+$/i, ""), setBusy);
      }
      setDone(mode === "client" ? "Référence ajoutée : le studio est prévenu." : "Référence ajoutée.");
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ajout impossible. Réessayez.");
    } finally {
      setBusy("");
    }
  };

  const removeRef = async (r: ProjectFile) => {
    if (current === r.id) {
      audioRef.current?.pause();
      currentIdRef.current = null;
      setCurrent(null);
    }
    setHidden((h) => [...h, r.id]);
    const unhide = () => setHidden((h) => h.filter((id) => id !== r.id));
    showUndo({
      message: "Référence retirée",
      onUndo: unhide,
      onCommit: async () => {
        await store.remove(r.id);
        unhide();
      },
      failMessage: "La référence n’a pas pu être retirée.",
    });
  };

  const canRemove = (r: ProjectFile) => mode === "creator" || r.added_by === "client";
  const hasMatchable = refs.some((r) => r.play_url && r.loudness != null);

  return (
    <section aria-labelledby="ref-title" className="rounded-2xl border border-stone bg-surface p-4 sm:p-5">
      <audio
        ref={audioRef}
        preload="metadata"
        onPlay={() => setPlaying(currentIdRef.current)}
        onPause={() => setPlaying(null)}
        onEnded={() => setPlaying(null)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
      />
      <h2 id="ref-title" className="text-base font-bold text-ink">
        <button
          type="button"
          aria-expanded={open}
          aria-controls="ref-body"
          onClick={() => {
            if (open && audioRef.current && !audioRef.current.paused) audioRef.current.pause();
            setOpen(!open);
          }}
          className="-m-2 p-2 w-[calc(100%+1rem)] flex items-center gap-3 text-left rounded-xl min-h-[48px]"
        >
          <Disc3 className="w-5 h-5 shrink-0 text-ink" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block">Références{refs.length ? ` · ${refs.length}` : ""}</span>
            <span className="block text-sm font-normal text-muted truncate">
              {open
                ? mode === "client"
                  ? "Montrez au studio le son que vous visez : un fichier ou un lien."
                  : "Le son que vise votre client, à écouter au même volume que le mix."
                : refs.length
                ? refs.map((r) => r.label).join(" · ")
                : mode === "client"
                ? "Ajoutez le son que vous visez (fichier ou lien)"
                : "Votre client n’en a pas encore ajouté"}
            </span>
          </span>
          <ChevronDown className={`w-5 h-5 shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>
      </h2>
      <div id="ref-body" hidden={!open}>

      {refs.length === 0 && !adding && (
        <p className="mt-3 text-sm text-muted">
          {mode === "client" ? "Aucune référence pour l’instant." : "Votre client n’a pas encore ajouté de référence."}
        </p>
      )}

      {refs.length > 0 && (
        <ul className="mt-3 space-y-2">
          {refs.map((r) => {
            const isCur = current === r.id;
            const isPlaying = playing === r.id;
            return (
              <li key={r.id} className="rounded-xl border border-stone bg-canvas p-2.5">
                <div className="flex items-center gap-2.5">
                  {r.play_url ? (
                    <button
                      type="button"
                      onClick={() => void toggle(r)}
                      aria-label={`${isPlaying ? "Pause" : "Écouter"} : ${r.label}`}
                      className="inline-flex w-11 h-11 shrink-0 items-center justify-center rounded-full bg-ink text-onInk hover:opacity-90"
                    >
                      {isPlaying ? <Pause className="w-4 h-4" aria-hidden="true" /> : <Play className="w-4 h-4 ml-0.5" aria-hidden="true" />}
                    </button>
                  ) : (
                    <a
                      href={r.url || "#"}
                      target="_blank"
                      rel="noreferrer noopener"
                      aria-label={`Ouvrir sur ${linkSource(r.url || "")} : ${r.label}`}
                      className="inline-flex w-11 h-11 shrink-0 items-center justify-center rounded-full border border-stoneStrong text-ink hover:bg-surface"
                    >
                      <ExternalLink className="w-4 h-4" aria-hidden="true" />
                    </a>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink" title={r.label}>
                      {r.label}
                    </p>
                    <p className="truncate text-xs text-muted">
                      {r.url ? `${linkSource(r.url)} · ` : ""}
                      {r.added_by === "client" ? (mode === "client" ? "Ajoutée par vous" : "Ajoutée par le client") : "Ajoutée par le studio"} · {since(r.created_at)}
                    </p>
                  </div>
                  {canRemove(r) && (
                    <button
                      type="button"
                      onClick={() => void removeRef(r)}
                      aria-label={`Retirer la référence : ${r.label}`}
                      className="inline-flex w-11 h-11 shrink-0 items-center justify-center rounded-full text-muted hover:text-ink hover:bg-surface"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
                {isCur && r.play_url && (
                  <div className="mt-2 flex items-center gap-2">
                    <span className="w-12 text-right font-mono text-xs tabular-nums text-muted">{formatTimecode(time).slice(0, 5)}</span>
                    <input
                      type="range"
                      min={0}
                      max={duration || 0}
                      step={0.1}
                      value={Math.min(time, duration || 0)}
                      onChange={(e) => {
                        if (audioRef.current) audioRef.current.currentTime = Number(e.target.value);
                      }}
                      aria-label={`Position dans ${r.label}`}
                      className="flex-1 accent-current text-ink"
                    />
                    <span className="w-12 font-mono text-xs tabular-nums text-muted">{formatTimecode(duration).slice(0, 5)}</span>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {hasMatchable && (
        <label className="mt-3 flex items-center gap-2 min-h-[44px] text-sm text-ink">
          <input type="checkbox" checked={matched} onChange={(e) => setMatched(e.target.checked)} className="h-5 w-5 accent-current" />
          <span>
            Volume égalisé avec le mix
            {matched && currentRef?.loudness != null && gainDb < -0.5 && (
              <span className="text-muted"> · référence baissée de {Math.abs(gainDb).toFixed(1).replace(".", ",")} dB</span>
            )}
          </span>
        </label>
      )}

      {adding ? (
        <form onSubmit={submit} className="mt-3 rounded-xl border border-stone bg-canvas p-3">
          {adding === "link" ? (
            <label className="block text-sm font-semibold text-ink">
              Lien du morceau
              <input
                value={link}
                onChange={(e) => setLink(e.target.value)}
                inputMode="url"
                autoComplete="off"
                autoCapitalize="off"
                placeholder="https://open.spotify.com/…"
                className="mt-1 w-full min-h-[48px] px-3 rounded-lg bg-surface border border-stoneStrong/70 text-base text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-ink"
              />
            </label>
          ) : (
            <p className="text-sm text-ink">
              <span className="font-semibold">Fichier :</span> <span className="break-all">{pickedFile?.name}</span>
            </p>
          )}
          <label className="mt-3 block text-sm font-semibold text-ink">
            Qu’est-ce qui vous plaît dans ce son ? <span className="font-normal text-muted">(facultatif)</span>
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              maxLength={120}
              placeholder="Ex : la voix bien devant, le kick qui tape"
              className="mt-1 w-full min-h-[48px] px-3 rounded-lg bg-surface border border-stoneStrong/70 text-base text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-ink"
            />
          </label>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={resetForm}
              disabled={Boolean(busy)}
              className="min-h-[44px] px-4 rounded-full border border-stone text-sm font-semibold text-ink hover:bg-surface"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={Boolean(busy)}
              className="flex-1 min-h-[44px] px-4 rounded-full bg-ink text-onInk text-sm font-bold hover:opacity-90 disabled:opacity-60"
            >
              {busy || "Ajouter la référence"}
            </button>
          </div>
        </form>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full border border-stoneStrong text-sm font-semibold text-ink hover:bg-canvas"
          >
            {refs.length ? <Plus className="w-4 h-4" aria-hidden="true" /> : <Upload className="w-4 h-4" aria-hidden="true" />} Un fichier audio
          </button>
          <button
            type="button"
            onClick={() => {
              setAdding("link");
              setDone("");
              setError("");
            }}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full border border-stoneStrong text-sm font-semibold text-ink hover:bg-canvas"
          >
            <Link2 className="w-4 h-4" aria-hidden="true" /> Un lien
          </button>
          <input ref={fileInput} type="file" accept=".mp3,.wav,.m4a,.aac,.flac,audio/*" className="hidden" tabIndex={-1} aria-hidden="true" onChange={onPick} />
        </div>
      )}

      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-vermilionInk">
          {error}
        </p>
      )}
      <p aria-live="polite" className={`text-sm font-semibold text-ink ${done ? "mt-2" : ""}`}>
        {done}
      </p>
    </section>
  );
}
