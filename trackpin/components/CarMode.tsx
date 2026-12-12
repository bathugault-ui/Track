"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Car, Check, Loader2, MapPin, Pause, Play, RotateCcw, RotateCw, Trash2, X } from "lucide-react";
import type { TrackSection } from "@/lib/types";
import { sectionAt } from "@/lib/sections";
import { REACTIONS, type Reaction } from "@/components/QuickPin";
import { VoiceRecorder, type VoiceDraft } from "@/components/VoiceNote";

/** En voiture on réagit plus tard qu'au casque : l'épingle se place 2,5 s avant le toucher. */
export const CAR_DELAY = 2.5;

/** Réaction par défaut d'un moment marqué sans précision. */
export const CAR_REACTION: Reaction = { id: "car", emoji: "🚗", label: "Moment marqué en voiture", category: "mix" };

export interface CarMark {
  id: string;
  at: number;
  reaction: Reaction | null;
  voice: VoiceDraft | null;
}

/** Commande exposée au lecteur : la touche « suivant » du volant ou des écouteurs marque un moment. */
export interface CarHandle {
  mark: () => void;
  back: () => void;
}

const short = (t: number) => {
  const s = Math.max(0, Math.floor(t));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** Petit « tic » de confirmation (utile écran éteint, quand on ne regarde pas). */
function tick() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = 1320;
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.16);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.18);
    o.onended = () => void ctx.close();
  } catch {
    /* pas de son de confirmation */
  }
  try {
    navigator.vibrate?.(30);
  } catch {
    /* pas de vibration */
  }
}

export default function CarMode({
  title,
  versionLabel,
  artist,
  isPlaying,
  currentTime,
  duration,
  sections,
  handleRef,
  onToggle,
  onSeek,
  onPause,
  onReact,
  onVoice,
  voiceSimulate,
  onClose,
}: {
  title: string;
  versionLabel: string;
  artist: string;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  sections: TrackSection[];
  /** Rempli par le mode voiture : le lecteur y branche les touches de l'écran verrouillé. */
  handleRef: React.MutableRefObject<CarHandle | null>;
  onToggle: () => void;
  onSeek: (t: number) => void;
  onPause: () => void;
  onReact: (at: number, reaction: Reaction) => Promise<void>;
  onVoice?: (at: number, draft: VoiceDraft) => Promise<void>;
  voiceSimulate?: boolean;
  onClose: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [step, setStep] = useState<"drive" | "review" | "sent">("drive");
  const [marks, setMarks] = useState<CarMark[]>([]);
  const [flash, setFlash] = useState<string>("");
  const [recording, setRecording] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const live = useRef({ currentTime, isPlaying, duration });
  live.current = { currentTime, isPlaying, duration };
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showOnLockScreen = (line: string) => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator) || typeof MediaMetadata === "undefined") return;
    const ms = navigator.mediaSession;
    const art = ms.metadata?.artwork ? [...ms.metadata.artwork] : [];
    try {
      ms.metadata = new MediaMetadata({ title: line, artist: `${title} · ${artist}`, album: ".wave", artwork: art });
      setTimeout(() => {
        try {
          ms.metadata = new MediaMetadata({ title, artist, album: ".wave", artwork: art });
        } catch {
          /* écran verrouillé indisponible */
        }
      }, 4000);
    } catch {
      /* écran verrouillé indisponible */
    }
  };

  const mark = () => {
    const { currentTime: t, isPlaying: p } = live.current;
    const at = Number(Math.max(0, p ? t - CAR_DELAY : t).toFixed(1));
    setMarks((m) => [...m, { id: `${Date.now()}-${m.length}`, at, reaction: null, voice: null }].sort((a, b) => a.at - b.at));
    tick();
    const msg = `📍 Moment marqué à ${short(at)}`;
    setFlash(msg);
    showOnLockScreen(msg);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(""), 2200);
  };
  const back = () => onSeek(Math.max(0, live.current.currentTime - 10));

  useEffect(() => {
    handleRef.current = { mark, back };
    return () => {
      handleRef.current = null;
    };
  });

  // L'écran reste allumé pendant la route (si le navigateur le permet)
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as unknown as { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => {});
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
      void lock?.release().catch(() => {});
    };
  }, []);

  const finish = () => {
    onPause();
    setStep(marks.length ? "review" : "sent");
    if (!marks.length) onClose();
  };

  const update = (id: string, patch: Partial<CarMark>) => setMarks((m) => m.map((x) => (x.id === id ? { ...x, ...patch } : x)));

  const send = async () => {
    setSending(true);
    setError("");
    try {
      for (const m of marks) {
        if (m.voice && onVoice) await onVoice(m.at, m.voice);
        if (m.reaction || !m.voice) await onReact(m.at, m.reaction || CAR_REACTION);
      }
      setStep("sent");
    } catch (e) {
      setError(e instanceof Error ? e.message : "L’envoi n’a pas marché. Réessayez.");
    } finally {
      setSending(false);
    }
  };

  const listen = (at: number) => {
    onSeek(Math.max(0, at - 2));
    if (!live.current.isPlaying) onToggle();
  };

  if (!mounted) return null;
  const section = sectionAt(sections, currentTime);
  const pct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Test voiture"
      data-car-mode={step}
      className="fixed inset-0 z-[120] flex flex-col bg-[#0b0b0c] text-white pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="flex items-center gap-3 px-4 h-16 shrink-0">
        <Car className="w-6 h-6 text-pop" aria-hidden="true" />
        <p className="font-bold text-lg">Test voiture</p>
        {step === "drive" && (
          <button
            type="button"
            onClick={finish}
            className="ml-auto inline-flex items-center gap-1.5 min-h-[48px] px-5 rounded-full bg-white/10 text-base font-bold hover:bg-white/20"
          >
            Terminer
          </button>
        )}
        {step !== "drive" && (
          <button type="button" onClick={onClose} aria-label="Fermer le test voiture" className="ml-auto grid place-items-center w-12 h-12 rounded-full bg-white/10 hover:bg-white/20">
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        )}
      </div>

      {step === "drive" && (
        <div className="flex-1 min-h-0 flex flex-col px-4 pb-4 gap-4">
          <div className="text-center">
            <p className="truncate text-lg font-semibold text-white/80">
              {title} · {versionLabel}
            </p>
            <p className="mt-1 font-mono text-5xl font-bold tabular-nums" aria-live="off">
              {short(currentTime)}
              <span className="text-2xl text-white/50"> / {short(duration)}</span>
            </p>
            <p className="mt-1 h-6 text-base font-semibold text-pop">{section?.label || ""}</p>
          </div>

          <div className="relative h-3 rounded-full bg-white/15" aria-hidden="true">
            <div className="absolute inset-y-0 left-0 rounded-full bg-white" style={{ width: `${pct}%` }} />
            {duration > 0 &&
              marks.map((m) => (
                <span key={m.id} className="absolute -top-1.5 w-1.5 h-6 -ml-[3px] rounded-full bg-vermilion" style={{ left: `${(m.at / duration) * 100}%` }} />
              ))}
          </div>

          <button
            type="button"
            onClick={mark}
            data-car-mark=""
            className="relative flex-1 min-h-[180px] rounded-[2rem] bg-vermilionDeep active:scale-[0.98] transition flex flex-col items-center justify-center gap-2 shadow-[0_20px_50px_-20px_rgb(214_58_14/0.8)]"
          >
            <MapPin className="w-14 h-14" aria-hidden="true" />
            <span className="text-3xl font-extrabold">Marquer ce moment</span>
            <span className="text-base font-semibold text-white">
              {marks.length ? `${marks.length} moment${marks.length > 1 ? "s" : ""} marqué${marks.length > 1 ? "s" : ""}` : "Un toucher, n’importe où sur ce bouton"}
            </span>
          </button>

          <div className="grid grid-cols-3 gap-3">
            <button type="button" onClick={back} aria-label="Reculer de 10 secondes" className="min-h-[72px] rounded-3xl bg-white/10 grid place-items-center hover:bg-white/20">
              <RotateCcw className="w-8 h-8" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onToggle}
              aria-label={isPlaying ? "Pause" : "Lecture"}
              className="min-h-[72px] rounded-3xl bg-white text-[#0b0b0c] grid place-items-center"
            >
              {isPlaying ? <Pause className="w-9 h-9" fill="currentColor" aria-hidden="true" /> : <Play className="w-9 h-9" fill="currentColor" aria-hidden="true" />}
            </button>
            <button
              type="button"
              onClick={() => onSeek(Math.min(duration, currentTime + 10))}
              aria-label="Avancer de 10 secondes"
              className="min-h-[72px] rounded-3xl bg-white/10 grid place-items-center hover:bg-white/20"
            >
              <RotateCw className="w-8 h-8" aria-hidden="true" />
            </button>
          </div>
          <p className="text-center text-sm text-white/70">
            Au volant ou aux écouteurs : la touche <span className="font-bold text-white">⏭ suivant</span> marque le moment, sans toucher au téléphone. Gardez les yeux sur la route.
          </p>
        </div>
      )}

      {step === "review" && (
        <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-6">
          <h2 className="text-2xl font-extrabold">
            {marks.length} moment{marks.length > 1 ? "s" : ""} marqué{marks.length > 1 ? "s" : ""} pendant ta route
          </h2>
          <p className="mt-1 text-white/70">À l’arrêt, dis ce qui t’a gêné : une réaction, un vocal, ou rien (le studio verra juste le moment).</p>
          <ul className="mt-4 space-y-3">
            {marks.map((m) => {
              const sec = sectionAt(sections, m.at);
              return (
                <li key={m.id} className="rounded-3xl bg-white/[0.07] p-4" data-car-review-item="">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => listen(m.at)}
                      className="inline-flex items-center gap-2 min-h-[44px] px-3 rounded-full bg-white text-[#0b0b0c] font-bold"
                      aria-label={`Réécouter à ${short(m.at)}`}
                    >
                      <Play className="w-4 h-4" fill="currentColor" aria-hidden="true" />
                      <span className="font-mono tabular-nums">{short(m.at)}</span>
                    </button>
                    {sec && <span className="text-sm font-semibold text-pop">{sec.label}</span>}
                    <button
                      type="button"
                      onClick={() => setMarks((all) => all.filter((x) => x.id !== m.id))}
                      aria-label={`Retirer le moment ${short(m.at)}`}
                      className="ml-auto grid place-items-center w-11 h-11 rounded-full text-white/70 hover:text-white hover:bg-white/10"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                  <div role="group" aria-label={`Réaction à ${short(m.at)}`} className="mt-3 grid grid-cols-5 gap-1.5">
                    {REACTIONS.map((r) => {
                      const on = m.reaction?.id === r.id;
                      return (
                        <button
                          key={r.id}
                          type="button"
                          aria-pressed={on}
                          onClick={() => update(m.id, { reaction: on ? null : r })}
                          className={`flex flex-col items-center justify-center gap-0.5 min-h-[60px] rounded-2xl ${on ? "bg-white text-[#0b0b0c] ring-4 ring-pop" : "bg-white/10 hover:bg-white/15"}`}
                        >
                          <span aria-hidden="true" className="text-2xl leading-none">
                            {r.emoji}
                          </span>
                          <span className="text-[11px] font-semibold leading-tight">{r.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  {onVoice && (
                    <div className="mt-3 rounded-2xl bg-surface p-2 text-ink">
                      <VoiceRecorder
                        compact
                        value={m.voice}
                        onChange={(v) => update(m.id, { voice: v })}
                        onRecordingChange={(r) => setRecording(r ? m.id : null)}
                        onBeforeRecord={onPause}
                        simulate={voiceSimulate}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {error && (
            <p role="alert" className="mt-3 font-semibold text-[#ff9b7a]">
              {error}
            </p>
          )}
          <button
            type="button"
            onClick={() => void send()}
            disabled={sending || Boolean(recording) || marks.length === 0}
            data-car-send=""
            className="mt-5 w-full inline-flex items-center justify-center gap-2 min-h-[60px] rounded-full bg-vermilionDeep text-lg font-extrabold disabled:opacity-60"
          >
            {sending ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> : null}
            {sending ? "Envoi…" : `Envoyer ${marks.length} note${marks.length > 1 ? "s" : ""} au studio`}
          </button>
          <button type="button" onClick={() => setStep("drive")} className="mt-2 w-full min-h-[48px] rounded-full font-semibold text-white/80 hover:text-white">
            Reprendre la route
          </button>
        </div>
      )}

      {step === "sent" && (
        <div className="flex-1 flex flex-col items-center justify-center px-6 text-center gap-3">
          <span className="grid place-items-center w-20 h-20 rounded-full bg-lime text-[#0b0b0c]">
            <Check className="w-10 h-10" aria-hidden="true" />
          </span>
          <h2 className="text-2xl font-extrabold">C’est envoyé !</h2>
          <p className="text-white/75">Tes moments sont épinglés sur le morceau. Le studio est prévenu.</p>
          <button type="button" onClick={onClose} className="mt-3 min-h-[52px] px-6 rounded-full bg-white text-[#0b0b0c] font-bold">
            Retour au morceau
          </button>
        </div>
      )}

      <p role="status" aria-live="assertive" className="pointer-events-none fixed inset-x-0 top-[calc(4.5rem+env(safe-area-inset-top))] flex justify-center px-4">
        {flash && step === "drive" && <span className="wv-in px-5 py-3 rounded-full bg-white text-[#0b0b0c] text-lg font-bold shadow-xl">{flash}</span>}
      </p>
    </div>,
    document.body,
  );
}
