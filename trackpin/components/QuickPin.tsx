"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Mic, PenLine, Square, X } from "lucide-react";
import type { CommentCategory, TrackSection } from "@/lib/types";
import { sectionAt } from "@/lib/sections";
import { PickIcon } from "@/components/PickPin";
import { pickMime, simulatedVoice, type VoiceDraft } from "@/components/VoiceNote";

/** On réagit toujours un peu après avoir entendu : l'épingle se place 1,5 s plus tôt pendant la lecture. */
export const REACTION_DELAY = 1.5;

export interface Reaction {
  id: string;
  emoji: string;
  label: string;
  category: CommentCategory;
}

/** Réactions en un toucher : le texte devient facultatif. */
export const REACTIONS: Reaction[] = [
  { id: "like", emoji: "👍", label: "J’aime", category: "approved" },
  { id: "fire", emoji: "🔥", label: "Génial", category: "approved" },
  { id: "unclear", emoji: "❓", label: "Pas clair", category: "mix" },
  { id: "louder", emoji: "🔊", label: "Plus fort", category: "mix" },
  { id: "softer", emoji: "🔉", label: "Moins fort", category: "mix" },
];

const short = (t: number) => {
  const s = Math.max(0, Math.floor(t));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** Instant de l'épingle : un peu avant le toucher si la musique joue (temps de réaction). */
export const pinMoment = (currentTime: number, playing: boolean) =>
  Number(Math.max(0, playing ? currentTime - REACTION_DELAY : currentTime).toFixed(1));

interface QuickPinProps {
  /** « floating » : bouton fixe en bas de l'écran ; « inline » : grand bouton dans le lecteur plein écran. */
  variant: "floating" | "inline";
  currentTime: number;
  isPlaying: boolean;
  sections: TrackSection[];
  onReact: (at: number, reaction: Reaction) => Promise<void>;
  /** Absent : pas de note vocale (le maintien ouvre simplement les réactions). */
  onVoice?: (at: number, draft: VoiceDraft) => Promise<void>;
  onWrite: (at: number) => void;
  /** Met le morceau en pause pendant qu'on parle. */
  onPauseTrack: () => void;
  /** Démo : voix simulée si le micro est inaccessible. */
  simulate?: boolean;
  /** Classes de position du bouton flottant (au-dessus de la barre du bas, etc.). */
  floatingClass?: string;
  disabled?: boolean;
}

/**
 * Épingler en un geste : toucher → réactions (👍 🔥 ❓ 🔊 🔉), écrire ou parler ;
 * maintenir → parler, relâcher → la note vocale est épinglée (glisser loin du bouton annule).
 */
export default function QuickPin({ variant, currentTime, isPlaying, sections, onReact, onVoice, onWrite, onPauseTrack, simulate, floatingClass = "", disabled }: QuickPinProps) {
  const [open, setOpen] = useState(false);
  // Instant figé au toucher (avec la compensation) et instant exact, pour pouvoir revenir « pile »
  const [moment, setMoment] = useState<{ at: number; exact: number } | null>(null);
  const [sending, setSending] = useState(false);
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");
  const [rec, setRec] = useState<{ state: "asking" | "recording"; elapsed: number; level: number; cancel: boolean } | null>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const btnRef = useRef<HTMLButtonElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdStart = useRef<{ x: number; y: number; at: number; exact: number; held: boolean } | null>(null);
  const recRef = useRef<{ stop: (cancel: boolean) => void } | null>(null);
  const liveRef = useRef({ currentTime, isPlaying });
  liveRef.current = { currentTime, isPlaying };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => sheetRef.current?.querySelector<HTMLButtonElement>("button[data-reaction]")?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
      }
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!sheetRef.current?.contains(t) && !btnRef.current?.contains(t)) close(false);
    };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const close = (refocus = true) => {
    setOpen(false);
    setError("");
    if (rec) recRef.current?.stop(true);
    if (refocus) btnRef.current?.focus();
  };

  const capture = () => {
    const { currentTime: t, isPlaying: p } = liveRef.current;
    return { at: pinMoment(t, p), exact: Number(t.toFixed(1)) };
  };

  const done = (msg: string) => {
    setToast(msg);
    try {
      navigator.vibrate?.(12);
    } catch {
      /* pas de vibration */
    }
  };

  const react = async (r: Reaction) => {
    if (!moment) return;
    setSending(true);
    setError("");
    try {
      await onReact(moment.at, r);
      setOpen(false);
      done(`${r.emoji} Épinglé à ${short(moment.at)}`);
      btnRef.current?.focus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "L’épingle n’a pas pu être posée. Réessayez.");
    } finally {
      setSending(false);
    }
  };

  /** Enregistre au micro (ou simule en démo) ; renvoie la note à l'arrêt. */
  const startRecording = async (at: number) => {
    if (!onVoice) return;
    setError("");
    onPauseTrack();
    const started = performance.now();
    let tick: ReturnType<typeof setInterval> | null = null;
    const finish = async (draft: VoiceDraft | null) => {
      if (tick) clearInterval(tick);
      recRef.current = null;
      setRec(null);
      if (!draft) return;
      setSending(true);
      try {
        await onVoice(at, draft);
        setOpen(false);
        done(`🎙 Note vocale épinglée à ${short(at)}`);
      } catch (err) {
        setError(err instanceof Error ? err.message : "La note vocale n’a pas pu être envoyée.");
        setOpen(true);
      } finally {
        setSending(false);
      }
    };
    const fakeOrFail = (message: string) => {
      if (!simulate) {
        setRec(null);
        setError(message);
        setOpen(true);
        return;
      }
      // Aperçu sans micro : on simule la voix pendant le maintien
      setRec({ state: "recording", elapsed: 0, level: 0, cancel: false });
      tick = setInterval(() => {
        const s = (performance.now() - started) / 1000;
        setRec((r) => (r ? { ...r, elapsed: s, level: 0.35 + 0.4 * Math.abs(Math.sin(s * 7)) } : r));
      }, 120);
      recRef.current = {
        stop: (cancel) => {
          const s = (performance.now() - started) / 1000;
          if (cancel || s < 0.6) return void finish(null);
          const d = Math.min(60, Math.max(1.2, s));
          const blob = simulatedVoice(d);
          void finish({ blob, url: URL.createObjectURL(blob), duration: Number(d.toFixed(1)) });
        },
      };
    };
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      fakeOrFail("Votre navigateur ne permet pas d’enregistrer. Choisissez une réaction ou écrivez.");
      return;
    }
    setRec({ state: "asking", elapsed: 0, level: 0, cancel: false });
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      fakeOrFail("Accès au micro refusé. Autorisez-le dans les réglages du navigateur, ou choisissez une réaction.");
      return;
    }
    const mime = pickMime();
    const mr = mime ? new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 64000 }) : new MediaRecorder(stream);
    const chunks: BlobPart[] = [];
    let cancelled = false;
    const t0 = performance.now();
    mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    mr.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      const d = Math.min(60, (performance.now() - t0) / 1000);
      if (cancelled || d < 0.6) return void finish(null);
      const blob = new Blob(chunks, { type: (mr.mimeType || mime || "audio/webm").split(";")[0] });
      void finish({ blob, url: URL.createObjectURL(blob), duration: Number(d.toFixed(1)) });
    };
    mr.start();
    setRec({ state: "recording", elapsed: 0, level: 0, cancel: false });
    tick = setInterval(() => {
      const s = (performance.now() - t0) / 1000;
      setRec((r) => (r ? { ...r, elapsed: s } : r));
      if (s >= 60 && mr.state === "recording") mr.stop();
    }, 200);
    recRef.current = {
      stop: (cancel) => {
        cancelled = cancel;
        if (mr.state === "recording") mr.stop();
        else void finish(null);
      },
    };
  };

  // Toucher = réactions ; maintenir = parler
  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || sending || e.button !== 0) return;
    const m = capture();
    holdStart.current = { x: e.clientX, y: e.clientY, ...m, held: false };
    if (!onVoice) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    holdTimer.current = setTimeout(() => {
      if (!holdStart.current) return;
      holdStart.current.held = true;
      setOpen(false);
      setMoment({ at: holdStart.current.at, exact: holdStart.current.exact });
      void startRecording(holdStart.current.at);
    }, 320);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const h = holdStart.current;
    if (!h?.held || !rec) return;
    const far = Math.hypot(e.clientX - h.x, e.clientY - h.y) > 90;
    if (far !== rec.cancel) setRec({ ...rec, cancel: far });
  };
  const onPointerUp = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
    const h = holdStart.current;
    holdStart.current = null;
    if (!h) return;
    if (h.held) {
      recRef.current?.stop(Boolean(rec?.cancel));
      return;
    }
    // Simple toucher : on ouvre les réactions à l'instant figé
    setMoment({ at: h.at, exact: h.exact });
    setError("");
    setOpen((o) => !o);
  };
  const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setMoment(capture());
      setError("");
      setOpen((o) => !o);
    }
  };

  const at = moment?.at ?? pinMoment(currentTime, isPlaying);
  const section = sectionAt(sections, at);
  const recording = rec?.state === "recording";

  const button = (
    <button
      ref={btnRef}
      type="button"
      disabled={disabled}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        if (holdTimer.current) clearTimeout(holdTimer.current);
        holdStart.current = null;
        recRef.current?.stop(true);
      }}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => e.preventDefault()}
      aria-expanded={open}
      aria-controls={open ? "quick-pin-sheet" : undefined}
      aria-label={`Épingler à ${short(pinMoment(currentTime, isPlaying))}${onVoice ? " (maintenir pour parler)" : ""}`}
      data-quick-pin=""
      className={`relative select-none touch-none [-webkit-touch-callout:none] inline-flex items-center justify-center gap-2 font-semibold transition active:scale-95 disabled:opacity-40 ${
        variant === "floating"
          ? "min-h-[52px] pl-4 pr-5 rounded-full shadow-[0_10px_28px_-10px_rgb(0_0_0/0.55)]"
          : "w-full min-h-[56px] rounded-2xl text-base"
      } ${recording ? (rec?.cancel ? "bg-stoneStrong text-white" : "bg-vermilionDeep text-white") : "bg-ink text-onInk"}`}
    >
      {recording ? (
        <>
          <span aria-hidden="true" className="relative grid place-items-center w-5 h-5">
            <span className="absolute inset-0 rounded-full bg-white/40" style={{ transform: `scale(${1 + (rec?.level || 0.4) * 0.9})` }} />
            <Mic className="relative w-4 h-4" />
          </span>
          <span className="font-mono tabular-nums">{short(rec?.elapsed || 0)}</span>
          <span className="text-sm font-medium">{rec?.cancel ? "Relâchez pour annuler" : "Relâchez pour épingler"}</span>
        </>
      ) : rec?.state === "asking" ? (
        <>
          <Mic className="w-4 h-4" aria-hidden="true" /> Micro…
        </>
      ) : (
        <>
          <PickIcon className="w-4 h-5" />
          {variant === "floating" ? "Épingler" : (
            <span>
              Épingler à <span className="font-mono tabular-nums">{short(pinMoment(currentTime, isPlaying))}</span>
            </span>
          )}
        </>
      )}
    </button>
  );

  const sheet = open && (
    <div
      ref={sheetRef}
      id="quick-pin-sheet"
      role="group"
      aria-label={`Épingler à ${short(at)}`}
      data-quick-pin-sheet=""
      className={`wv-fan absolute z-[95] bottom-[calc(100%+0.5rem)] p-3.5 rounded-3xl bg-surface text-ink ring-1 ring-stone shadow-[0_18px_40px_-14px_rgb(0_0_0/0.45)] ${
        variant === "floating" ? "right-0 w-[min(22rem,calc(100vw-1.5rem))]" : "left-0 right-0"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-bold">
            Épingler à <span className="font-mono tabular-nums">{short(at)}</span>
            {section && <span className="font-medium text-muted"> · {section.label}</span>}
          </p>
          {moment && moment.exact - moment.at > 0.05 && (
            <p className="text-xs text-muted">
              1,5 s avant votre toucher, au moment entendu.{" "}
              <button type="button" onClick={() => setMoment({ at: moment.exact, exact: moment.exact })} className="font-semibold text-ink underline underline-offset-2 min-h-[32px]">
                Pile à {short(moment.exact)}
              </button>
            </p>
          )}
        </div>
        <button type="button" onClick={() => close()} aria-label="Fermer" className="-m-1 shrink-0 grid place-items-center w-9 h-9 rounded-full text-muted hover:text-ink">
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
      <div className="mt-3 grid grid-cols-5 gap-1.5">
        {REACTIONS.map((r) => (
          <button
            key={r.id}
            type="button"
            data-reaction={r.id}
            disabled={sending}
            onClick={() => void react(r)}
            className="flex flex-col items-center justify-center gap-1 min-h-[64px] rounded-2xl bg-alabaster hover:bg-stone active:scale-95 transition disabled:opacity-50"
          >
            <span aria-hidden="true" className="text-2xl leading-none">
              {r.emoji}
            </span>
            <span className="text-[11px] font-semibold leading-tight text-center">{r.label}</span>
          </button>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        {onVoice && (
          <button
            type="button"
            data-quick-voice=""
            onClick={() => (rec ? recRef.current?.stop(false) : void startRecording(at))}
            className={`inline-flex items-center justify-center gap-2 min-h-[48px] rounded-2xl text-sm font-semibold transition ${
              recording ? "bg-vermilionDeep text-white" : "bg-alabaster hover:bg-stone"
            }`}
          >
            {recording ? (
              <>
                <Square className="w-4 h-4" fill="currentColor" aria-hidden="true" /> Épingler le vocal ({short(rec?.elapsed || 0)})
              </>
            ) : (
              <>
                <Mic className="w-4 h-4" aria-hidden="true" /> Parler
              </>
            )}
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            onWrite(at);
          }}
          className={`inline-flex items-center justify-center gap-2 min-h-[48px] rounded-2xl bg-alabaster hover:bg-stone text-sm font-semibold ${onVoice ? "" : "col-span-2"}`}
        >
          <PenLine className="w-4 h-4" aria-hidden="true" /> Écrire
        </button>
      </div>
      {onVoice && <p className="mt-2 text-center text-[11px] text-muted">Astuce : maintenez « Épingler » pour parler, relâchez pour épingler.</p>}
      {error && (
        <p role="alert" className="mt-2 text-sm text-vermilionInk">
          {error}
        </p>
      )}
    </div>
  );

  const status = (
    <p role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[calc(1rem+env(safe-area-inset-top))] z-[96] flex justify-center px-4">
      {toast && <span className="wv-in inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-ink text-onInk text-sm font-semibold shadow-lg">{toast}</span>}
    </p>
  );

  if (variant === "inline")
    return (
      <div className="relative">
        {sheet}
        {button}
        {status}
      </div>
    );

  if (!mounted) return null;
  // Rendu à la racine de la page : un parent animé (transform) ne doit pas décaler le bouton fixe
  return createPortal(
    <>
      <aside aria-label="Épingle rapide" className={`fixed right-3 z-[45] ${floatingClass}`}>
        {sheet}
        {button}
      </aside>
      {status}
    </>,
    document.body
  );
}
