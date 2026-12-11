"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Pause, Play, Repeat, Upload, X } from "lucide-react";
import type { TrackComment, TrackSection } from "@/lib/types";
import { sectionAt } from "@/lib/sections";

const short = (t: number) => {
  const s = Math.max(0, Math.floor(t));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

interface FixSessionProps {
  open: boolean;
  onClose: () => void;
  /** « V3 » : la version que l'on prépare. */
  nextLabel: string;
  /** Notes ouvertes (toutes versions). */
  notes: TrackComment[];
  sections: TrackSection[];
  categoryColor: (note: TrackComment) => string;
  categoryLabel: (note: TrackComment) => string;
  currentTime: number;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onToggleReady: (id: string, ready: boolean) => Promise<void>;
  /** Écoute le passage de la note (en boucle pour une zone). */
  onListen: (note: TrackComment) => void;
  onSendVersion?: () => void;
}

/**
 * Mode session (studio) : la liste des corrections en grand, triée dans l'ordre du morceau,
 * à cocher devant la console. L'écran reste allumé ; la note qu'on entend est mise en avant.
 */
export default function FixSession({
  open,
  onClose,
  nextLabel,
  notes,
  sections,
  categoryColor,
  categoryLabel,
  currentTime,
  isPlaying,
  onTogglePlay,
  onToggleReady,
  onListen,
  onSendVersion,
}: FixSessionProps) {
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [announce, setAnnounce] = useState("");
  const [awake, setAwake] = useState(false);

  // Ouverture : focus, page figée, écran gardé allumé (si le navigateur le permet)
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    requestAnimationFrame(() => closeRef.current?.focus());
    let lock: { release: () => Promise<void> } | null = null;
    let cancelled = false;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    const request = () =>
      nav.wakeLock
        ?.request("screen")
        .then((l) => {
          if (cancelled) return void l.release();
          lock = l;
          setAwake(true);
        })
        .catch(() => setAwake(false));
    void request();
    const onVisible = () => document.visibilityState === "visible" && void request();
    document.addEventListener("visibilitychange", onVisible);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      document.removeEventListener("keydown", onKey);
      void lock?.release().catch(() => {});
      setAwake(false);
      document.body.style.overflow = prev;
      opener?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  const sorted = [...notes].sort((a, b) => a.timestamp_sec - b.timestamp_sec);
  const ready = sorted.filter((n) => n.fix_ready).length;
  // La note qu'on entend en ce moment
  const hearing = sorted.find((c) => {
    const end = c.end_sec != null && c.end_sec > c.timestamp_sec ? c.end_sec : c.timestamp_sec + 4;
    return currentTime >= c.timestamp_sec - 0.3 && currentTime <= end;
  });

  return createPortal(
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="fix-session-title"
      data-fix-session=""
      className="wv-sheet-up fixed inset-0 z-[90] flex flex-col bg-canvas text-ink"
    >
      <div className="shrink-0 pt-[env(safe-area-inset-top)] border-b border-stone bg-surface">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3">
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Quitter le mode session" className="grid place-items-center w-11 h-11 -ml-2 rounded-full hover:bg-alabaster">
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
          <div className="min-w-0 flex-1">
            <h2 id="fix-session-title" className="font-display uppercase text-2xl leading-none truncate">
              Session · {nextLabel}
            </h2>
            <p className="text-xs text-muted mt-1">
              <span className="font-semibold text-ink tabular-nums">
                {ready}/{sorted.length}
              </span>{" "}
              corrigée{ready > 1 ? "s" : ""} dans la session{awake ? " · l’écran reste allumé" : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? "Mettre en pause" : "Lancer la lecture"}
            className="shrink-0 grid place-items-center w-12 h-12 rounded-full bg-brandStrong text-white"
          >
            {isPlaying ? <Pause className="w-5 h-5" fill="currentColor" aria-hidden="true" /> : <Play className="w-5 h-5 ml-0.5" fill="currentColor" aria-hidden="true" />}
          </button>
        </div>
        <div className="h-1 bg-alabaster" aria-hidden="true">
          <div className="h-full bg-emerald-500 transition-[width] duration-500" style={{ width: `${sorted.length ? (ready / sorted.length) * 100 : 0}%` }} />
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
        <ol className="max-w-2xl mx-auto px-4 py-4 pb-[calc(6rem+env(safe-area-inset-bottom))] grid gap-2">
          {sorted.map((c) => {
            const done = Boolean(c.fix_ready);
            const now = hearing?.id === c.id;
            const zone = c.end_sec != null && c.end_sec > c.timestamp_sec;
            const section = sectionAt(sections, c.timestamp_sec + 0.05);
            return (
              <li
                key={c.id}
                data-fix-row=""
                data-now={now ? "" : undefined}
                className={`flex items-stretch gap-1 rounded-2xl border transition-colors ${
                  now ? "border-brandStrong bg-surface ring-2 ring-brandStrong/30" : done ? "border-stone bg-alabaster/60" : "border-stone bg-surface"
                }`}
              >
                <label className="min-w-0 flex-1 flex items-start gap-3 p-3.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={done}
                    onChange={(e) => {
                      const v = e.target.checked;
                      void onToggleReady(c.id, v).catch(() => setAnnounce("La note n’a pas pu être mise à jour."));
                      setAnnounce(v ? `Corrigée : ${c.content || "note vocale"}.` : "Décochée.");
                    }}
                    className="sr-only peer"
                  />
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 shrink-0 grid place-items-center w-7 h-7 rounded-lg border-2 transition peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--focus)] ${
                      done ? "bg-emerald-600 border-emerald-600 text-white" : "border-stoneStrong"
                    }`}
                  >
                    {done && <Check className="wv-check w-4 h-4" strokeWidth={3.5} />}
                  </span>
                  <span className="min-w-0">
                    <span className={`block text-base leading-snug ${done ? "text-muted line-through decoration-1" : "text-ink font-medium"}`}>
                      {c.content || "Note vocale"}
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: categoryColor(c) }} aria-hidden="true" />
                        {categoryLabel(c)}
                      </span>
                      {section && <span>· {section.label}</span>}
                      <span>
                        · {c.author_name} · {c.version_label.split("·")[0].trim()}
                      </span>
                      {now && <span className="font-semibold text-brandText">· en ce moment</span>}
                    </span>
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => onListen(c)}
                  aria-label={`Écouter ${zone ? "en boucle de " + short(c.timestamp_sec) + " à " + short(c.end_sec!) : "à " + short(c.timestamp_sec)}`}
                  className="shrink-0 m-1.5 inline-flex flex-col items-center justify-center gap-0.5 min-w-[64px] rounded-xl bg-alabaster hover:bg-stone font-mono text-sm font-semibold tabular-nums"
                >
                  {zone ? <Repeat className="w-4 h-4" aria-hidden="true" /> : <Play className="w-4 h-4" aria-hidden="true" />}
                  {short(c.timestamp_sec)}
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      {onSendVersion && ready > 0 && (
        <div className="fixed inset-x-0 bottom-0 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 px-4 bg-gradient-to-t from-canvas via-canvas/95 to-transparent">
          <button
            type="button"
            onClick={onSendVersion}
            className="max-w-2xl mx-auto w-full inline-flex items-center justify-center gap-2 min-h-[56px] rounded-2xl bg-ink text-onInk text-base font-semibold shadow-lg"
          >
            <Upload className="w-5 h-5" aria-hidden="true" />
            Envoyer la {nextLabel} ({ready} correction{ready > 1 ? "s" : ""})
          </button>
        </div>
      )}
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
    </div>,
    document.body
  );
}
