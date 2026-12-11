"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, ChevronLeft, ChevronRight, Pause, Play, RotateCcw, RotateCw, X } from "lucide-react";
import { PickIcon, PickPin } from "@/components/PickPin";
import QuickPin, { pinMoment, type Reaction } from "@/components/QuickPin";
import type { VoiceDraft } from "@/components/VoiceNote";
import { guessCategory } from "@/lib/guessCategory";
import type { CommentCategory, TrackComment, TrackSection } from "@/lib/types";
import { sectionAt } from "@/lib/sections";

/** « 01:42.3 » → « 1:42 » : assez court pour un bouton. */
const short = (t: number) => {
  const s = Math.max(0, Math.floor(t));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** Suggestions en un toucher : elles remplissent la note (modifiable ensuite). */
const QUICK_NOTES = ["Plus fort", "Moins fort", "Plus de basse", "Trop d’effets", "Parfait ici !"] as const;

const BARS = 96;

export interface PinDraft {
  at: number;
  end: number | null;
  category: CommentCategory;
  content: string;
}

interface FullPlayerProps {
  open: boolean;
  onClose: () => void;
  mode: "creator" | "client";
  title: string;
  studioName?: string | null;
  logoUrl?: string | null;
  versions: { id: string; label: string }[];
  activeIndex: number;
  onSwitchVersion: (index: number) => void;
  isPlaying: boolean;
  canPlay: boolean;
  currentTime: number;
  duration: number;
  onToggle: () => void;
  onSeek: (sec: number) => void;
  peaks: number[];
  sections: TrackSection[];
  /** Notes (racines) de la version écoutée. */
  notes: TrackComment[];
  /** Notes arrivées pendant la visite : leur épingle « tombe » sur l'onde. */
  freshIds: Set<string>;
  categories: Record<CommentCategory, { label: string; color: string }>;
  authorName: string;
  onAuthorName: (name: string) => void;
  onPin: (pin: PinDraft) => Promise<void>;
  /** Épingler en un geste : réaction ou note vocale (maintenir). */
  onReact: (at: number, reaction: Reaction) => Promise<void>;
  onVoice?: (at: number, draft: VoiceDraft) => Promise<void>;
  onPauseTrack: () => void;
  voiceSimulate?: boolean;
  /** Ses propres épingles se déplacent (glisser, ou flèches au clavier). */
  canMove?: (note: TrackComment) => boolean;
  onMove?: (note: TrackComment, at: number) => Promise<void>;
}

/**
 * Lecteur plein écran (téléphone d'abord) : écouter en grand et épingler une note à l'instant précis,
 * sans couper la musique. Même son et mêmes notes que le lecteur du projet.
 */
export default function FullPlayer(props: FullPlayerProps) {
  const { open, onClose, mode, title, studioName, logoUrl, versions, activeIndex, onSwitchVersion, isPlaying, canPlay, currentTime, duration } = props;
  const { onToggle, onSeek, peaks, sections, notes, freshIds, categories, authorName, onAuthorName, onPin } = props;
  const { onReact, onVoice, onPauseTrack, voiceSimulate, canMove, onMove } = props;
  // Glisser une épingle (les siennes) : on suit le doigt, on enregistre au lâcher
  const pinRowRef = useRef<HTMLDivElement | null>(null);
  const [pinDrag, setPinDrag] = useState<{ id: string; t: number } | null>(null);
  const pinDragRef = useRef<{ id: string; x0: number; moved: boolean; t: number } | null>(null);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const textRef = useRef<HTMLTextAreaElement | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const [closing, setClosing] = useState(false);
  // Couleur du studio : relevée à l'endroit du lecteur, puis reportée sur le plein écran
  const probeRef = useRef<HTMLSpanElement | null>(null);
  const [brandVars, setBrandVars] = useState<React.CSSProperties>({});
  const [dragY, setDragY] = useState(0);
  const dragRef = useRef<{ y: number; id: number } | null>(null);

  // Épingle en cours d'écriture (la musique continue)
  const [draft, setDraft] = useState<PinDraft | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Sujet deviné d'après le texte, tant qu'on ne l'a pas choisi soi-même
  const [catTouched, setCatTouched] = useState(false);
  // Barre de lecture : pendant le glissement, on montre la position visée ; on s'y rend au lâcher
  const [seekDrag, setSeekDragState] = useState<number | null>(null);
  const seekDragRef = useRef<number | null>(null);
  const setSeekDrag = (t: number | null) => {
    seekDragRef.current = t;
    setSeekDragState(t);
  };
  const commitSeek = () => {
    const t = seekDragRef.current;
    setSeekDrag(null);
    if (t === null) return;
    onSeek(t);
    setSelectedId(null);
  };

  // Ouverture : focus sur « Réduire », page figée derrière ; fermeture : retour au bouton d'origine
  useEffect(() => {
    if (!open) return;
    openerRef.current = document.activeElement as HTMLElement | null;
    if (probeRef.current) {
      const cs = getComputedStyle(probeRef.current);
      const vars: Record<string, string> = {};
      for (const name of ["--brand", "--brand-strong", "--brand-text", "--brand-light"]) {
        const v = cs.getPropertyValue(name).trim();
        if (v) vars[name] = v;
      }
      setBrandVars(vars as React.CSSProperties);
    }
    setClosing(false);
    setDragY(0);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    requestAnimationFrame(() => closeRef.current?.focus());
    return () => {
      document.body.style.overflow = prev;
      openerRef.current?.focus?.();
    };
  }, [open]);

  const close = () => {
    if (closing) return;
    setDraft(null);
    setClosing(true);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(onClose, reduce ? 0 : 240);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (draft) setDraft(null);
        else close();
      } else if (e.key === "Tab" && rootRef.current) {
        // Le focus reste dans le lecteur
        const items = Array.from(rootRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), textarea, input, [tabindex="0"]')).filter(
          (el) => el.offsetParent !== null
        );
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, draft, closing]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(""), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Onde réduite à 96 barres : lisible en grand
  const bars = useMemo(() => {
    if (!peaks.length) return new Array(BARS).fill(0.2);
    const out: number[] = [];
    const step = peaks.length / BARS;
    let max = 0.05;
    for (let i = 0; i < BARS; i++) {
      let m = 0;
      for (let j = Math.floor(i * step); j < Math.max(Math.floor((i + 1) * step), Math.floor(i * step) + 1); j++) m = Math.max(m, peaks[j] || 0);
      out.push(m);
      max = Math.max(max, m);
    }
    return out.map((v) => Math.max(0.06, v / max));
  }, [peaks]);

  const probe = <span ref={probeRef} hidden aria-hidden="true" />;
  if (!open) return probe;

  const seekShown = seekDrag ?? currentTime;
  const progress = duration > 0 ? Math.min(1, seekShown / duration) : 0;
  const section = sectionAt(sections, currentTime);
  const selected = notes.find((n) => n.id === selectedId) || null;
  // La note qu'on entend en ce moment (sinon la note touchée sur l'onde)
  const hearing = notes.find((c) => {
    if (c.resolved) return false;
    const end = c.end_sec != null && c.end_sec > c.timestamp_sec ? c.end_sec : c.timestamp_sec + 4;
    return currentTime >= c.timestamp_sec - 0.2 && currentTime <= end;
  });
  const shown = selected || hearing || null;

  const startPin = (at = pinMoment(currentTime, isPlaying)) => {
    setError("");
    setSelectedId(null);
    setDraft({ at, end: null, category: "mix", content: "" });
    setCatTouched(false);
    requestAnimationFrame(() => textRef.current?.focus({ preventScroll: true }));
  };

  const seekFromPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const t = Math.max(0, Math.min(duration, ((e.clientX - r.left) / r.width) * duration));
    onSeek(t);
    setSelectedId(null);
    // Pendant l'écriture : toucher l'onde déplace l'épingle
    if (draft) setDraft({ ...draft, at: Number(t.toFixed(1)), end: draft.end != null && draft.end > t + 0.5 ? draft.end : null });
  };

  const onWaveKey = (e: React.KeyboardEvent<HTMLElement>) => {
    const steps: Record<string, number> = { ArrowLeft: -5, ArrowRight: 5, ArrowDown: -5, ArrowUp: 5, PageDown: -15, PageUp: 15 };
    if (e.key in steps) {
      e.preventDefault();
      onSeek(Math.max(0, Math.min(duration, currentTime + steps[e.key])));
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      onSeek(e.key === "Home" ? 0 : duration);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft || !draft.content.trim()) return;
    setSending(true);
    setError("");
    try {
      await onPin(draft);
      try {
        navigator.vibrate?.(12); // petit « clac » de l'épingle (Android)
      } catch {
        /* pas de vibration */
      }
      setToast(draft.end != null ? `Épinglé de ${short(draft.at)} à ${short(draft.end)}` : `Épinglé à ${short(draft.at)}`);
      setDraft(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "La note n’a pas pu être épinglée. Réessayez.");
    } finally {
      setSending(false);
    }
  };

  // Glisser vers le bas depuis le haut du lecteur : il se réduit
  const onHandleDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    dragRef.current = { y: e.clientY, id: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onHandleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    setDragY(Math.max(0, e.clientY - dragRef.current.y));
  };
  const onHandleUp = () => {
    if (!dragRef.current) return;
    dragRef.current = null;
    if (dragY > 110) close();
    else setDragY(0);
  };

  const versionLabel = versions[activeIndex]?.label || "";
  const pinAt = draft?.at ?? currentTime;
  const pinLabel = draft ? (draft.end != null ? `${short(draft.at)} → ${short(draft.end)}` : short(draft.at)) : short(currentTime);

  // Rendu à la racine de la page : un parent animé (transform) ne doit pas le décaler
  return (
    <>
    {probe}
    {createPortal(
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="full-player-title"
      data-full-player=""
      className={`fixed inset-0 z-[90] flex flex-col bg-canvas text-ink ${closing ? "wv-sheet-down" : "wv-sheet-up"}`}
      style={{ ...brandVars, ...(dragY ? { transform: `translateY(${dragY}px)`, transition: "none" } : {}) }}
    >
      {/* Haut : poignée à glisser, « Réduire » */}
      <div
        onPointerDown={onHandleDown}
        onPointerMove={onHandleMove}
        onPointerUp={onHandleUp}
        onPointerCancel={onHandleUp}
        className="shrink-0 pt-[env(safe-area-inset-top)] touch-none select-none"
      >
        <span aria-hidden="true" className="block mx-auto mt-2 w-10 h-1 rounded-full bg-stoneStrong/50" />
        <div className="flex items-center gap-2 px-3 py-1.5 max-w-xl mx-auto">
          <button
            ref={closeRef}
            type="button"
            onClick={close}
            aria-label="Réduire le lecteur"
            className="grid place-items-center w-11 h-11 rounded-full text-ink hover:bg-alabaster"
          >
            <ChevronDown className="w-6 h-6" aria-hidden="true" />
          </button>
          <p className="flex-1 text-center text-xs font-semibold uppercase tracking-[0.12em] text-muted truncate">
            {mode === "client" ? `Écoute · ${studioName || "Studio"}` : "Lecture"}
          </p>
          <span className="w-11" aria-hidden="true" />
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
        <div className="max-w-xl mx-auto px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] flex flex-col gap-5">
          {/* Titre */}
          <div className="flex items-center gap-3 pt-2">
            <span aria-hidden="true" className="shrink-0 grid place-items-center w-14 h-14 rounded-2xl bg-brandStrong text-white overflow-hidden shadow-card">
              {logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logoUrl} alt="" className="w-full h-full object-cover" />
              ) : (
                <span className="font-display text-2xl">{(studioName || title).trim()[0]?.toUpperCase() || "."}</span>
              )}
            </span>
            <div className="min-w-0">
              <h2 id="full-player-title" className="font-display uppercase text-[28px] leading-[0.95] tracking-[0.01em] text-ink line-clamp-2">
                {title}
              </h2>
              <p className="mt-1 text-sm text-muted truncate">
                {versionLabel}
                {studioName && mode === "creator" ? "" : studioName ? ` · ${studioName}` : ""}
              </p>
            </div>
          </div>

          {/* Versions */}
          {versions.length > 1 && (
            <div role="group" aria-label="Version écoutée" className="-mx-5 px-5 flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
              {versions.map((v, i) => (
                <button
                  key={v.id}
                  type="button"
                  aria-pressed={i === activeIndex}
                  onClick={() => onSwitchVersion(i)}
                  className={`shrink-0 min-h-[40px] px-3.5 rounded-full text-sm font-semibold border transition ${
                    i === activeIndex ? "bg-ink text-onInk border-ink" : "bg-surface text-ink border-stone hover:border-stoneStrong"
                  }`}
                >
                  {v.label.split("·")[0].trim() || v.label}
                </button>
              ))}
            </div>
          )}

          {/* Onde : toucher pour se déplacer (et déplacer l'épingle pendant l'écriture) */}
          <div>
            <div ref={pinRowRef} className="relative h-8">
              {notes.map((c) => {
                const meta = categories[c.category] || categories.mix;
                const movable = Boolean(canMove?.(c) && onMove);
                const dragging = pinDrag?.id === c.id;
                const at = dragging ? pinDrag!.t : c.timestamp_sec;
                const left = duration > 0 ? Math.min(98, Math.max(2, (at / duration) * 100)) : 0;
                const color = c.resolved ? "#10B981" : meta.color;
                return (
                  <button
                    key={c.id}
                    type="button"
                    data-full-pin=""
                    data-movable={movable ? "" : undefined}
                    onClick={() => {
                      if (pinDragRef.current?.moved) return;
                      onSeek(c.timestamp_sec);
                      setSelectedId(c.id);
                    }}
                    onPointerDown={
                      movable
                        ? (e) => {
                            e.currentTarget.setPointerCapture(e.pointerId);
                            pinDragRef.current = { id: c.id, x0: e.clientX, moved: false, t: c.timestamp_sec };
                          }
                        : undefined
                    }
                    onPointerMove={
                      movable
                        ? (e) => {
                            const d = pinDragRef.current;
                            const r = pinRowRef.current?.getBoundingClientRect();
                            if (!d || !r || duration <= 0) return;
                            if (!d.moved && Math.abs(e.clientX - d.x0) < 5) return;
                            d.moved = true;
                            d.t = Number(Math.max(0, Math.min(duration, ((e.clientX - r.left) / r.width) * duration)).toFixed(1));
                            setPinDrag({ id: d.id, t: d.t });
                          }
                        : undefined
                    }
                    onPointerUp={
                      movable
                        ? () => {
                            const d = pinDragRef.current;
                            setPinDrag(null);
                            if (d?.moved) {
                              void onMove?.(c, d.t);
                              // Le clic qui suit le lâcher ne doit pas sélectionner la note
                              setTimeout(() => (pinDragRef.current = null), 0);
                            } else pinDragRef.current = null;
                          }
                        : undefined
                    }
                    onKeyDown={
                      movable
                        ? (e) => {
                            if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
                            e.preventDefault();
                            const step = e.shiftKey ? 2 : 0.5;
                            const t = Number(Math.max(0, Math.min(duration, c.timestamp_sec + (e.key === "ArrowLeft" ? -step : step))).toFixed(1));
                            void onMove?.(c, t);
                          }
                        : undefined
                    }
                    aria-label={`Note de ${c.author_name} à ${short(c.timestamp_sec)}${c.resolved ? ", corrigée" : ""} : ${c.content || "note vocale"}${
                      movable ? ". Glissez, ou flèches gauche et droite, pour la déplacer" : ""
                    }`}
                    className={`absolute top-0 -translate-x-1/2 grid place-items-center w-8 h-8 ${movable ? "touch-none cursor-grab" : ""} ${dragging ? "z-10" : ""}`}
                    style={{ left: `${left}%` }}
                  >
                    {dragging && (
                      <span aria-hidden="true" className="absolute -top-6 px-2 py-0.5 rounded-md bg-ink text-onInk font-mono text-xs font-semibold tabular-nums whitespace-nowrap shadow">
                        {short(pinDrag!.t)}
                      </span>
                    )}
                    <PickPin
                      color={color}
                      resolved={c.resolved}
                      fresh={freshIds.has(c.id)}
                      width={18}
                      className={`transition-transform ${selectedId === c.id ? "scale-125" : ""}`}
                    />
                  </button>
                );
              })}
              {draft && duration > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 -translate-x-1/2 grid place-items-center w-7 h-7 pointer-events-none"
                  style={{ left: `${Math.min(98, Math.max(2, (draft.at / duration) * 100))}%` }}
                >
                  <span className="motion-safe:animate-bounce">
                    <PickPin color="#7DD3FC" width={20} />
                  </span>
                </span>
              )}
            </div>
            <div
              aria-hidden="true"
              onPointerDown={seekFromPointer}
              className="relative h-36 sm:h-44 rounded-2xl bg-surface ring-1 ring-stone cursor-pointer touch-manipulation select-none overflow-hidden"
            >
              {draft && draft.end != null && duration > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 bg-pop/25"
                  style={{ left: `${(draft.at / duration) * 100}%`, width: `${((draft.end - draft.at) / duration) * 100}%` }}
                />
              )}
              <svg viewBox={`0 0 ${BARS} 100`} preserveAspectRatio="none" className="absolute inset-x-3 inset-y-4 w-[calc(100%-1.5rem)] h-[calc(100%-2rem)]" aria-hidden="true">
                <defs>
                  <clipPath id="full-played">
                    <rect x="0" y="0" width={progress * BARS} height="100" />
                  </clipPath>
                </defs>
                {[false, true].map((played) => (
                  <g key={String(played)} clipPath={played ? "url(#full-played)" : undefined} className={played ? "fill-ink" : "fill-stoneStrong/40"}>
                    {bars.map((v, i) => (
                      <rect key={i} x={i + 0.18} y={50 - v * 48} width={0.64} height={v * 96} rx={0.32} />
                    ))}
                  </g>
                ))}
              </svg>
              <span aria-hidden="true" className="absolute inset-y-2 w-0.5 rounded-full bg-brandStrong" style={{ left: `calc(0.75rem + (100% - 1.5rem) * ${progress})` }} />
            </div>
            {/* Parties du morceau */}
            {sections.length > 0 && duration > 0 && (
              <div aria-hidden="true" className="relative h-5 mt-1.5 mx-3">
                {sections.map((s) => (
                  <span
                    key={`${s.t}-${s.label}`}
                    className="absolute top-0 pl-1 border-l border-stoneStrong/60 text-[11px] font-semibold leading-5 text-muted whitespace-nowrap"
                    style={{ left: `${(s.t / duration) * 100}%` }}
                  >
                    {s.label}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Barre de lecture (comme Spotify) : elle avance, et on fait glisser la pastille */}
          <div className="-mt-1">
            <label htmlFor="full-seek" className="sr-only">
              Position de lecture
            </label>
            <input
              id="full-seek"
              type="range"
              min={0}
              max={Math.max(0.1, duration)}
              step={0.1}
              value={Math.min(seekShown, Math.max(0.1, duration))}
              disabled={duration <= 0}
              aria-valuetext={`${short(seekShown)} sur ${short(duration)}${sectionAt(sections, seekShown) ? `, ${sectionAt(sections, seekShown)!.label}` : ""}`}
              onPointerDown={() => setSeekDrag(currentTime)}
              onChange={(e) => {
                const t = Number(e.target.value);
                if (seekDragRef.current !== null) setSeekDrag(t);
                else onSeek(t); // clavier : déplacement immédiat
              }}
              onPointerUp={commitSeek}
              onPointerCancel={commitSeek}
              onTouchEnd={commitSeek}
              onBlur={commitSeek}
              onKeyDown={onWaveKey}
              data-seek-bar=""
              data-dragging={seekDrag !== null ? "" : undefined}
              className="wv-seek w-full"
              style={{ "--p": `${(duration > 0 ? Math.min(1, seekShown / duration) : 0) * 100}%` } as React.CSSProperties}
            />
            <p className="mt-0.5 flex items-center justify-between gap-2 font-mono text-xs tabular-nums text-muted">
              <span className={seekDrag !== null ? "text-ink font-semibold" : ""}>{short(seekShown)}</span>
              {sectionAt(sections, seekShown) && (
                <span className="font-sans font-semibold text-ink truncate">{sectionAt(sections, seekShown)!.label}</span>
              )}
              <span>-{short(Math.max(0, duration - seekShown))}</span>
            </p>
          </div>

          {/* Transport */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => onSwitchVersion(activeIndex - 1)}
              disabled={activeIndex <= 0}
              aria-label={activeIndex > 0 ? `Version précédente (${versions[activeIndex - 1]?.label})` : "Version précédente"}
              className="grid place-items-center w-12 h-12 rounded-full text-ink hover:bg-alabaster disabled:opacity-30"
            >
              <ChevronLeft className="w-6 h-6" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onSeek(Math.max(0, currentTime - 10))}
              aria-label="Reculer de 10 secondes"
              className="relative grid place-items-center w-14 h-14 rounded-full text-ink hover:bg-alabaster"
            >
              <RotateCcw className="w-7 h-7" strokeWidth={1.75} aria-hidden="true" />
              <span aria-hidden="true" className="absolute text-[9px] font-bold pt-0.5">10</span>
            </button>
            <button
              type="button"
              onClick={onToggle}
              disabled={!canPlay}
              aria-label={isPlaying ? "Mettre en pause" : "Lancer la lecture"}
              className={`grid place-items-center w-[76px] h-[76px] rounded-full bg-brandStrong text-white shadow-lg active:scale-95 disabled:opacity-40 transition ${isPlaying ? "wv-breathe" : ""}`}
            >
              {isPlaying ? <Pause className="w-8 h-8" fill="currentColor" aria-hidden="true" /> : <Play className="w-8 h-8 ml-1" fill="currentColor" aria-hidden="true" />}
            </button>
            <button
              type="button"
              onClick={() => onSeek(Math.min(duration, currentTime + 10))}
              aria-label="Avancer de 10 secondes"
              className="relative grid place-items-center w-14 h-14 rounded-full text-ink hover:bg-alabaster"
            >
              <RotateCw className="w-7 h-7" strokeWidth={1.75} aria-hidden="true" />
              <span aria-hidden="true" className="absolute text-[9px] font-bold pt-0.5">10</span>
            </button>
            <button
              type="button"
              onClick={() => onSwitchVersion(activeIndex + 1)}
              disabled={activeIndex >= versions.length - 1}
              aria-label={activeIndex < versions.length - 1 ? `Version suivante (${versions[activeIndex + 1]?.label})` : "Version suivante"}
              className="grid place-items-center w-12 h-12 rounded-full text-ink hover:bg-alabaster disabled:opacity-30"
            >
              <ChevronRight className="w-6 h-6" aria-hidden="true" />
            </button>
          </div>

          {/* La note qu'on entend (ou celle qu'on vient de toucher) */}
          {!draft && shown && (
            <div data-full-note="" className="flex items-start gap-3 p-3.5 rounded-2xl bg-surface ring-1 ring-stone">
              <span
                aria-hidden="true"
                className="mt-1 shrink-0 w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: shown.resolved ? "#10B981" : (categories[shown.category] || categories.mix).color }}
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs text-muted">
                  <span className="font-semibold text-ink">{shown.author_name}</span> · {short(shown.timestamp_sec)}
                  {shown.end_sec != null && shown.end_sec > shown.timestamp_sec ? ` → ${short(shown.end_sec)}` : ""} ·{" "}
                  {(categories[shown.category] || categories.mix).label}
                  {shown.resolved ? " · corrigée" : ""}
                </p>
                <p className="mt-0.5 text-[15px] text-ink line-clamp-3">{shown.content || "Note vocale"}</p>
              </div>
              {selected && (
                <button type="button" onClick={() => setSelectedId(null)} aria-label="Masquer la note" className="shrink-0 -m-1.5 grid place-items-center w-9 h-9 rounded-full text-muted hover:text-ink">
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          {/* Épingler */}
          {!draft ? (
            <QuickPin
              variant="inline"
              currentTime={currentTime}
              isPlaying={isPlaying}
              sections={sections}
              onReact={onReact}
              onVoice={onVoice}
              onWrite={(at) => startPin(at)}
              onPauseTrack={onPauseTrack}
              simulate={voiceSimulate}
              disabled={duration <= 0}
            />
          ) : (
            <form onSubmit={submit} aria-labelledby="pin-title" className="wv-in flex flex-col gap-3 p-4 rounded-2xl bg-surface ring-1 ring-stone shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 id="pin-title" className="text-base font-bold text-ink">
                  Note à <span className="font-mono tabular-nums text-brandText">{pinLabel}</span>
                  {sectionAt(sections, pinAt) && <span className="font-medium text-muted"> · {sectionAt(sections, pinAt)!.label}</span>}
                </h3>
                {draft.end == null ? (
                  <button
                    type="button"
                    onClick={() => currentTime > draft.at + 0.5 && setDraft({ ...draft, end: Number(currentTime.toFixed(1)) })}
                    disabled={currentTime <= draft.at + 0.5}
                    className="min-h-[40px] px-3 rounded-full border border-stone text-sm font-semibold text-ink hover:border-stoneStrong disabled:opacity-40"
                  >
                    Fin du passage ici{currentTime > draft.at + 0.5 ? ` (${short(currentTime)})` : ""}
                  </button>
                ) : (
                  <button type="button" onClick={() => setDraft({ ...draft, end: null })} className="min-h-[40px] px-3 rounded-full text-sm font-semibold text-muted hover:text-ink">
                    Juste à {short(draft.at)}
                  </button>
                )}
              </div>
              <fieldset>
                <legend className="sr-only">Sujet</legend>
                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(categories) as CommentCategory[]).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      aria-pressed={draft.category === cat}
                      onClick={() => {
                        setDraft({ ...draft, category: cat });
                        setCatTouched(true);
                      }}
                      className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-full border text-sm font-semibold transition ${
                        draft.category === cat ? "bg-ink text-onInk border-ink" : "bg-canvas text-ink border-stone hover:border-stoneStrong"
                      }`}
                    >
                      <span aria-hidden="true" className="w-2 h-2 rounded-full" style={{ backgroundColor: categories[cat].color }} />
                      {categories[cat].label}
                    </button>
                  ))}
                </div>
              </fieldset>
              <div>
                <label htmlFor="pin-content" className="sr-only">
                  Votre note
                </label>
                <textarea
                  ref={textRef}
                  id="pin-content"
                  rows={2}
                  value={draft.content}
                  onChange={(e) => {
                    const text = e.target.value;
                    const g = catTouched ? null : guessCategory(text);
                    setDraft({ ...draft, content: text, category: g || draft.category });
                  }}
                  placeholder="Votre retour (le micro du clavier permet de dicter)"
                  className="w-full px-3.5 py-3 rounded-xl bg-canvas border border-stoneStrong text-ink placeholder:text-muted resize-none"
                />
                <div role="group" aria-label="Suggestions" className="mt-2 -mx-4 px-4 flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
                  {QUICK_NOTES.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => {
                        const base = draft.content.trim();
                        const text = base ? `${base} ${q.toLowerCase()}` : q;
                        setDraft({ ...draft, content: text, category: (!catTouched && guessCategory(text)) || draft.category });
                        textRef.current?.focus({ preventScroll: true });
                      }}
                      className="shrink-0 min-h-[36px] px-3 rounded-full bg-alabaster text-sm font-medium text-ink hover:bg-stone"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
              {!authorName.trim() && (
                <div>
                  <label htmlFor="pin-author" className="block text-xs font-semibold text-muted mb-1">
                    Votre nom
                  </label>
                  <input
                    id="pin-author"
                    type="text"
                    autoComplete="name"
                    placeholder="Ex : Lucas"
                    value={authorName}
                    onChange={(e) => onAuthorName(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-canvas border border-stoneStrong text-ink placeholder:text-muted"
                  />
                </div>
              )}
              {error && (
                <p role="alert" className="text-sm text-vermilionInk">
                  {error}
                </p>
              )}
              <div className="flex gap-2">
                <button type="button" onClick={() => setDraft(null)} className="min-h-[48px] px-4 rounded-full text-sm font-semibold text-muted hover:text-ink">
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={sending || !draft.content.trim()}
                  className="flex-1 inline-flex items-center justify-center gap-2 min-h-[48px] rounded-full bg-ink text-onInk text-sm font-semibold disabled:opacity-40"
                >
                  <PickIcon className="w-3.5 h-4" />
                  {sending ? "Envoi…" : "Épingler"}
                </button>
              </div>
            </form>
          )}

          <p className="text-center text-xs text-muted">
            {notes.length === 0
              ? "Aucune note sur cette version pour l’instant."
              : `${notes.length} note${notes.length > 1 ? "s" : ""} sur cette version · touchez une épingle pour l’écouter`}
          </p>
        </div>
      </div>

      <p role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(1.25rem+env(safe-area-inset-bottom))] flex justify-center px-4">
        {toast && (
          <span className="wv-in inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-ink text-onInk text-sm font-semibold shadow-lg">
            <Check className="w-4 h-4 text-lime" aria-hidden="true" /> {toast}
          </span>
        )}
      </p>
    </div>,
    document.body
    )}
    </>
  );
}
