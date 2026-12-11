"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { Mic, Pause, Play, Square, Trash2, X } from "lucide-react";

export interface VoiceDraft {
  blob: Blob;
  url: string;
  duration: number;
}

const MAX_SECONDS = 60;
const fmt = (s: number) => {
  const v = Math.max(0, Math.round(s));
  return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, "0")}`;
};

/** Format d'enregistrement lisible partout si possible (MP4/AAC), sinon WebM/Opus. */
export function pickMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  for (const m of ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"]) {
    if (MediaRecorder.isTypeSupported?.(m)) return m;
  }
  return "";
}

/** Démo sans micro : une courte phrase « parlée » synthétique, au format WAV. */
export function simulatedVoice(seconds = 3.6): Blob {
  const rate = 16000;
  const n = Math.floor(seconds * rate);
  const data = new DataView(new ArrayBuffer(44 + n * 2));
  const w = (o: number, s: string) => [...s].forEach((c, i) => data.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF");
  data.setUint32(4, 36 + n * 2, true);
  w(8, "WAVEfmt ");
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, 1, true);
  data.setUint32(24, rate, true);
  data.setUint32(28, rate * 2, true);
  data.setUint16(32, 2, true);
  data.setUint16(34, 16, true);
  w(36, "data");
  data.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const syl = Math.max(0, Math.sin(Math.PI * ((t * 4.2) % 1))) * (t % 1.2 < 1 ? 1 : 0.1);
    const f0 = 150 + 25 * Math.sin(t * 2.1);
    const v = Math.sin(2 * Math.PI * f0 * t) * 0.5 + Math.sin(2 * Math.PI * f0 * 2 * t) * 0.3 + Math.sin(2 * Math.PI * 700 * t) * 0.12 * Math.sin(2 * Math.PI * f0 * t);
    data.setInt16(44 + i * 2, Math.round(v * syl * 0.45 * 32767), true);
  }
  return new Blob([data], { type: "audio/wav" });
}

/** Une seule note vocale joue à la fois. */
const PLAY_EVENT = "tp-voice-play";

/** Lecteur compact d'une note vocale. */
export function VoiceClip({
  src,
  duration,
  onPlay,
  tone = "default",
}: {
  src: string;
  duration?: number | null;
  onPlay?: () => void;
  tone?: "default" | "draft";
}) {
  const id = useId();
  const ref = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const [failed, setFailed] = useState(false);
  const total = duration && duration > 0 ? duration : 0;

  useEffect(() => {
    const other = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== id) ref.current?.pause();
    };
    window.addEventListener(PLAY_EVENT, other);
    return () => window.removeEventListener(PLAY_EVENT, other);
  }, [id]);

  const toggle = async () => {
    const el = ref.current;
    if (!el) return;
    if (!el.paused) {
      el.pause();
      return;
    }
    window.dispatchEvent(new CustomEvent(PLAY_EVENT, { detail: id }));
    onPlay?.();
    try {
      setFailed(false);
      await el.play();
    } catch {
      setFailed(true);
    }
  };

  const seek = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = ref.current;
    const len = total || el?.duration || 0;
    if (!el || !len || !isFinite(len)) return;
    const r = e.currentTarget.getBoundingClientRect();
    el.currentTime = Math.max(0, Math.min(len, ((e.clientX - r.left) / r.width) * len));
  };

  const ratio = total ? Math.min(1, pos / total) : 0;
  return (
    <div className={`flex items-center gap-3 w-full max-w-sm px-2 py-2 rounded-2xl ${tone === "draft" ? "bg-surface border border-stone" : "bg-alabaster"}`}>
      <button
        type="button"
        onClick={toggle}
        aria-label={`${playing ? "Pause" : "Écouter"} la note vocale${total ? ` (${fmt(total)})` : ""}`}
        className="shrink-0 grid place-items-center w-10 h-10 rounded-full bg-pop text-jet"
      >
        {playing ? <Pause className="w-4 h-4" aria-hidden="true" /> : <Play className="w-4 h-4 translate-x-[1px]" aria-hidden="true" />}
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1 font-semibold text-ink whitespace-nowrap">
            <Mic className="w-3.5 h-3.5" aria-hidden="true" /> Note vocale
          </span>
          <span className="shrink-0 font-mono text-muted tabular-nums whitespace-nowrap">
            {playing || pos > 0 ? `${fmt(pos)} / ` : ""}
            {fmt(total)}
          </span>
        </div>
        <div onClick={seek} className="mt-1.5 h-2 rounded-full bg-stone cursor-pointer" aria-hidden="true">
          <div className="h-full rounded-full bg-pop" style={{ width: `${ratio * 100}%` }} />
        </div>
        {failed && <p className="mt-1 text-xs text-vermilionInk">Lecture impossible sur cet appareil.</p>}
      </div>
      <audio
        ref={ref}
        src={src}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setPos(0);
        }}
        onTimeUpdate={(e) => setPos(e.currentTarget.currentTime)}
      />
    </div>
  );
}

/** Enregistre une note vocale (60 s au plus) depuis le micro du téléphone ou de l'ordinateur. */
export function VoiceRecorder({
  value,
  onChange,
  onRecordingChange,
  onBeforeRecord,
  simulate = false,
  compact = false,
}: {
  value: VoiceDraft | null;
  onChange: (v: VoiceDraft | null) => void;
  onRecordingChange?: (recording: boolean) => void;
  /** Ex : mettre le morceau en pause avant de parler. */
  onBeforeRecord?: () => void;
  /** Démo : propose un enregistrement simulé quand le micro est inaccessible. */
  simulate?: boolean;
  compact?: boolean;
}) {
  const [state, setState] = useState<"idle" | "asking" | "recording">("idle");
  const [elapsed, setElapsed] = useState(0);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState("");
  const recRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startRef = useRef(0);
  const cancelRef = useRef(false);

  const cleanup = () => {
    cancelAnimationFrame(rafRef.current);
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
  };
  useEffect(() => () => {
    cancelRef.current = true;
    if (recRef.current?.state === "recording") recRef.current.stop();
    cleanup();
  }, []);
  useEffect(() => onRecordingChange?.(state !== "idle"), [state, onRecordingChange]);

  const stop = () => {
    if (recRef.current?.state === "recording") recRef.current.stop();
  };

  const start = async () => {
    setError("");
    onBeforeRecord?.();
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError(simulate ? "Micro indisponible dans cet aperçu." : "Votre navigateur ne permet pas d’enregistrer. Écrivez votre note.");
      return;
    }
    setState("asking");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      setState("idle");
      setError(
        simulate
          ? "Micro indisponible dans cet aperçu."
          : "Accès au micro refusé. Autorisez-le dans les réglages du navigateur, ou écrivez votre note."
      );
      return;
    }
    streamRef.current = stream;
    const mime = pickMime();
    const rec = mime ? new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 64000 }) : new MediaRecorder(stream);
    recRef.current = rec;
    const chunks: BlobPart[] = [];
    cancelRef.current = false;
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      const duration = Math.min(MAX_SECONDS, (performance.now() - startRef.current) / 1000);
      cleanup();
      setState("idle");
      setLevel(0);
      if (cancelRef.current || duration < 0.6) return;
      const blob = new Blob(chunks, { type: (rec.mimeType || mime || "audio/webm").split(";")[0] });
      onChange({ blob, url: URL.createObjectURL(blob), duration: Number(duration.toFixed(1)) });
    };
    // Niveau du micro, pour voir que ça enregistre
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      ctxRef.current = ctx;
      const an = ctx.createAnalyser();
      an.fftSize = 256;
      ctx.createMediaStreamSource(stream).connect(an);
      const buf = new Uint8Array(an.fftSize);
      let frame = 0;
      const tick = () => {
        if (++frame % 3 === 0) {
          an.getByteTimeDomainData(buf);
          let peak = 0;
          for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
          setLevel(Math.min(1, peak / 70));
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      /* le niveau est un plus : l'enregistrement continue sans */
    }
    startRef.current = performance.now();
    setElapsed(0);
    timerRef.current = setInterval(() => {
      const s = (performance.now() - startRef.current) / 1000;
      setElapsed(s);
      if (s >= MAX_SECONDS) stop();
    }, 200);
    rec.start(250);
    setState("recording");
  };

  const cancel = () => {
    cancelRef.current = true;
    stop();
  };

  const useSimulation = () => {
    setError("");
    const blob = simulatedVoice();
    onChange({ blob, url: URL.createObjectURL(blob), duration: 3.6 });
  };

  if (value) {
    return (
      <div className="flex items-center gap-2">
        <VoiceClip src={value.url} duration={value.duration} tone="draft" />
        <button
          type="button"
          onClick={() => {
            URL.revokeObjectURL(value.url);
            onChange(null);
          }}
          aria-label="Supprimer la note vocale"
          className="shrink-0 grid place-items-center w-11 h-11 rounded-full text-muted hover:text-ink hover:bg-alabaster"
        >
          <Trash2 className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>
    );
  }

  if (state === "recording") {
    const bars = [0.5, 0.8, 1, 0.8, 0.5];
    return (
      <div className="flex items-center gap-3 px-3 py-2 rounded-2xl bg-alabaster border border-stone" role="status" aria-live="polite">
        <span className="relative flex w-3 h-3 shrink-0" aria-hidden="true">
          <span className="absolute inset-0 rounded-full bg-red-500 animate-ping opacity-60 motion-reduce:hidden" />
          <span className="relative w-3 h-3 rounded-full bg-red-500" />
        </span>
        <span className="font-mono text-sm text-ink tabular-nums">
          {fmt(elapsed)} <span className="text-muted">/ {fmt(MAX_SECONDS)}</span>
        </span>
        <span className="flex items-center gap-0.5 h-6" aria-hidden="true">
          {bars.map((b, i) => (
            <span key={i} className="w-1 rounded-full bg-pop transition-[height] duration-75" style={{ height: `${Math.max(15, level * b * 100)}%` }} />
          ))}
        </span>
        <span className="sr-only">Enregistrement en cours</span>
        <span className="ml-auto flex items-center gap-1">
          <button type="button" onClick={cancel} aria-label="Annuler l’enregistrement" className="grid place-items-center w-11 h-11 rounded-full text-muted hover:text-ink">
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
          <button type="button" onClick={stop} className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full bg-ink text-onInk text-sm font-semibold">
            <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" /> Terminer
          </button>
        </span>
      </div>
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={start}
        disabled={state === "asking"}
        className={`inline-flex items-center gap-2 min-h-[44px] rounded-full border border-stoneStrong text-sm font-semibold text-ink hover:bg-alabaster disabled:opacity-60 ${compact ? "px-3" : "px-4"}`}
      >
        <Mic className="w-4 h-4" aria-hidden="true" />
        {state === "asking" ? "Autorisez le micro…" : compact ? "Répondre en vocal" : "Note vocale"}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-sm text-vermilionInk">
          {error}{" "}
          {simulate && (
            <button type="button" onClick={useSimulation} className="min-h-[44px] font-semibold text-ink underline underline-offset-2">
              Simuler un enregistrement
            </button>
          )}
        </p>
      )}
    </div>
  );
}
