"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Play,
  Pause,
  Sliders,
  Download,
  Lock,
  Unlock,
  CheckCircle2,
  Plus,
  Volume2,
  ShieldAlert,
  Sparkles,
  FileAudio,
  Repeat,
  RefreshCw,
} from "lucide-react";
import { CommentCategory, TrackComment, TrackProject } from "@/lib/types";
import {
  createDemoAudio,
  createDemoWavBlob,
  createWatermarkedWavBlob,
  encodeWavBlob,
  formatBarsBeats,
  formatTimecode,
  generateDeterministicPeaks,
} from "@/lib/audioUtils";
import { downloadMidiMarkers } from "@/lib/midiExport";

interface StudioPlayerProps {
  project: TrackProject;
  mode: "creator" | "client";
  onAddComment: (comment: Omit<TrackComment, "id">) => Promise<void>;
  onToggleResolve?: (commentId: string, resolved: boolean) => Promise<void>;
  onUnlockPayment?: () => Promise<void>;
  /** Créateur : régénère l'écoute protégée de toutes les versions avec un nouvel intervalle de bip. */
  onRegeneratePreview?: (intervalSec: number) => Promise<void>;
}

const PREVIEW_STATUS_META = {
  ready: { label: "Prête", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  processing: { label: "Génération en cours…", cls: "bg-alabaster text-muted border-stone" },
  pending: { label: "Pas encore générée", cls: "bg-alabaster text-muted border-stone" },
  failed: { label: "Échec", cls: "bg-orange-50 text-vermilion border-orange-200" },
} as const;

export const WATERMARK_INTERVAL_CHOICES = [8, 10, 15, 20, 30, 45, 60];

const CATEGORY_META: Record<
  CommentCategory,
  { label: string; color: string; bg: string }
> = {
  mix: { label: "Mix", color: "#FF4D1C", bg: "bg-orange-50 text-orange-700 border-orange-200" },
  vocal: { label: "Voix", color: "#EC4899", bg: "bg-pink-50 text-pink-700 border-pink-200" },
  arrangement: { label: "Instru", color: "#2563EB", bg: "bg-blue-50 text-blue-700 border-blue-200" },
  approved: { label: "Validé", color: "#10B981", bg: "bg-emerald-50 text-emerald-700 border-emerald-200" },
};

export default function StudioPlayer({
  project,
  mode,
  onAddComment,
  onToggleResolve,
  onUnlockPayment,
  onRegeneratePreview,
}: StudioPlayerProps) {
  const [activeVersionIndex, setActiveVersionIndex] = useState(
    Math.max(0, project.versions.length - 1)
  );
  const currentVersion = project.versions[activeVersionIndex] || project.versions[0];

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(currentVersion?.duration_seconds || 180);
  const [timeDisplayMode, setTimeDisplayMode] = useState<"time" | "bars">("time");
  const [lufsMatch, setLufsMatch] = useState(true);
  const [bandFilter, setBandFilter] = useState<"full" | "bass" | "mids" | "highs">("full");
  const [showStudioDrawer, setShowStudioDrawer] = useState(false);

  // Boucle A-B
  const [loopEnabled, setLoopEnabled] = useState(false);
  const [loopA, setLoopA] = useState(12);
  const [loopB, setLoopB] = useState(28);

  // Formulaire commentaire
  const [draftTime, setDraftTime] = useState<number | null>(null);
  const [authorName, setAuthorName] = useState(mode === "creator" ? "Ingé Son" : "");
  const [category, setCategory] = useState<CommentCategory>("mix");
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Écoute protégée (créateur)
  const [intervalDraft, setIntervalDraft] = useState(project.watermark_interval_sec || 15);
  const [regenerating, setRegenerating] = useState(false);
  const [regenError, setRegenError] = useState("");
  useEffect(() => {
    setIntervalDraft(project.watermark_interval_sec || 15);
  }, [project.id, project.watermark_interval_sec]);

  // Statut global : le pire statut parmi les versions (échec > en cours > en attente > prête)
  const previewStatus: keyof typeof PREVIEW_STATUS_META = (() => {
    const statuses = project.versions.map((v) => v.preview_status);
    if (statuses.includes("failed")) return "failed";
    if (statuses.includes("processing")) return "processing";
    if (statuses.includes("pending")) return "pending";
    return "ready"; // versions de démo (sans statut) : générées localement, toujours prêtes
  })();
  const showRegenerate = Boolean(onRegeneratePreview) && mode === "creator" && project.price_cents > 0 && project.watermark_enabled;

  const handleRegenerate = async () => {
    if (!onRegeneratePreview) return;
    setRegenError("");
    setRegenerating(true);
    try {
      await onRegeneratePreview(intervalDraft);
    } catch (err) {
      setRegenError(err instanceof Error ? err.message : "La régénération a échoué.");
    } finally {
      setRegenerating(false);
    }
  };

  // Paiement & Téléchargement
  const [processingPay, setProcessingPay] = useState(false);
  const [downloadingMaster, setDownloadingMaster] = useState(false);

  // Refs Audio
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const filterNodeRef = useRef<BiquadFilterNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const peaks = useMemo(() => {
    if (currentVersion?.peaks && currentVersion.peaks.length > 0) {
      return currentVersion.peaks;
    }
    return generateDeterministicPeaks(project.title + (currentVersion?.label || "V1"), 130);
  }, [currentVersion, project.title]);

  const isLocked = project.price_cents > 0 && !project.is_paid;
  const shouldWatermark =
    mode === "client" && isLocked && project.watermark_enabled;

  // Mode Démo (aucun fichier réel) : son généré localement après le montage (pas pendant le rendu
  // serveur), avec le même watermark que le serveur
  const [demoUrls, setDemoUrls] = useState<{ clean?: string; protected?: string }>({});
  useEffect(() => {
    const demo = createDemoAudio(12);
    const clean = URL.createObjectURL(encodeWavBlob(demo.channels, demo.sampleRate));
    const protectedUrl = URL.createObjectURL(createWatermarkedWavBlob(demo, project.watermark_interval_sec));
    setDemoUrls({ clean, protected: protectedUrl });
    return () => {
      URL.revokeObjectURL(clean);
      URL.revokeObjectURL(protectedUrl);
    };
  }, [project.watermark_interval_sec]);
  const demoCleanUrl = demoUrls.clean;
  const demoProtectedUrl = demoUrls.protected;

  // Choix de la source : tant que le coffret n'est pas réglé, le client n'entend QUE le fichier
  // avec bip incrusté. Un projet réel (preview_status défini) ne retombe jamais sur la démo.
  const isRealVersion = Boolean(currentVersion?.preview_status);
  const effectiveAudioUrl = shouldWatermark
    ? currentVersion?.preview_url || (isRealVersion ? undefined : demoProtectedUrl)
    : currentVersion?.audio_url || (isRealVersion ? undefined : demoCleanUrl);
  const audioUnavailableMessage = effectiveAudioUrl
    ? null
    : shouldWatermark && currentVersion?.preview_status === "failed"
    ? "La génération de l'écoute protégée a échoué. Le créateur doit renvoyer le fichier."
    : shouldWatermark
    ? "Préparation de l'écoute protégée en cours…"
    : "Chargement de l'écoute…";

  // Initialisation Web Audio (Filtre fréquences + Gain LUFS)
  const ensureWebAudio = () => {
    if (!audioRef.current || audioCtxRef.current) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const source = ctx.createMediaElementSource(audioRef.current);
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    filter.type = "allpass";
    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    audioCtxRef.current = ctx;
    filterNodeRef.current = filter;
    gainNodeRef.current = gain;
  };

  // Application du filtre fréquentiel
  useEffect(() => {
    const filter = filterNodeRef.current;
    if (!filter) return;
    if (bandFilter === "full") {
      filter.type = "allpass";
    } else if (bandFilter === "bass") {
      filter.type = "lowpass";
      filter.frequency.value = 210;
      filter.Q.value = 0.8;
    } else if (bandFilter === "mids") {
      filter.type = "bandpass";
      filter.frequency.value = 1100;
      filter.Q.value = 0.7;
    } else if (bandFilter === "highs") {
      filter.type = "highpass";
      filter.frequency.value = 3400;
      filter.Q.value = 0.8;
    }
  }, [bandFilter]);

  // Application LUFS Match
  useEffect(() => {
    const gain = gainNodeRef.current;
    if (!gain || !currentVersion) return;
    if (!lufsMatch) {
      gain.gain.value = 1;
      return;
    }
    const targetLufs = -14;
    const diffDb = targetLufs - (currentVersion.lufs_integrated || -14);
    const clampedDb = Math.max(-9, Math.min(6, diffDb));
    gain.gain.value = Math.pow(10, clampedDb / 20);
  }, [lufsMatch, currentVersion]);

  // Changement de version sans coupure
  const handleSwitchVersion = (idx: number) => {
    if (idx === activeVersionIndex) return;
    const savedTime = audioRef.current?.currentTime || currentTime;
    const wasPlaying = isPlaying;
    setActiveVersionIndex(idx);

    requestAnimationFrame(() => {
      if (audioRef.current) {
        audioRef.current.currentTime = savedTime;
        if (wasPlaying) {
          audioRef.current.play().catch(() => {});
        }
      }
    });
  };

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el || !effectiveAudioUrl) return;
    ensureWebAudio();
    if (audioCtxRef.current?.state === "suspended") {
      await audioCtxRef.current.resume();
    }
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      await el.play();
      setIsPlaying(true);
    }
  };

  // Boucle temporelle (le watermark est désormais incrusté dans le fichier par le serveur)
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;

    const onTimeUpdate = () => {
      const t = el.currentTime;
      setCurrentTime(t);

      if (loopEnabled && t >= loopB) {
        el.currentTime = loopA;
      }

    };

    const onLoadedMetadata = () => {
      if (el.duration && isFinite(el.duration)) {
        setDuration(el.duration);
        setLoopB(Math.min(28, Math.max(4, el.duration * 0.45)));
      }
    };

    // L'état du bouton suit le lecteur réel (changement de source, fin de piste...)
    const onEnded = () => setIsPlaying(false);
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);

    el.addEventListener("timeupdate", onTimeUpdate);
    el.addEventListener("loadedmetadata", onLoadedMetadata);
    el.addEventListener("ended", onEnded);
    el.addEventListener("play", onPlay);
    el.addEventListener("pause", onPause);
    return () => {
      el.removeEventListener("timeupdate", onTimeUpdate);
      el.removeEventListener("loadedmetadata", onLoadedMetadata);
      el.removeEventListener("ended", onEnded);
      el.removeEventListener("play", onPlay);
      el.removeEventListener("pause", onPause);
    };
  }, [loopEnabled, loopA, loopB]);

  // Dessin de la forme d'onde haute précision
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, rect.width, rect.height);

    const barCount = peaks.length;
    const gap = 2.5;
    const barWidth = Math.max(2, (rect.width - gap * (barCount - 1)) / barCount);
    const progressRatio = duration > 0 ? currentTime / duration : 0;

    // Zone boucle A-B
    if (loopEnabled && duration > 0) {
      const xA = (loopA / duration) * rect.width;
      const xB = (loopB / duration) * rect.width;
      ctx.fillStyle = "rgba(255, 77, 28, 0.08)";
      ctx.fillRect(xA, 0, Math.max(4, xB - xA), rect.height);
    }

    peaks.forEach((amp, i) => {
      const x = i * (barWidth + gap);
      const barRatio = i / barCount;
      const barHeight = Math.max(6, amp * (rect.height - 24));
      const y = (rect.height - barHeight) / 2;

      ctx.fillStyle =
        barRatio <= progressRatio
          ? isLocked
            ? "#FF4D1C"
            : "#10B981"
          : "#D6D3CD";

      ctx.beginPath();
      ctx.roundRect(x, y, barWidth, barHeight, 2);
      ctx.fill();
    });

    // Tête de lecture
    const playX = progressRatio * rect.width;
    ctx.fillStyle = "#18181B";
    ctx.fillRect(playX - 1, 4, 2, rect.height - 8);
  }, [peaks, currentTime, duration, isLocked, loopEnabled, loopA, loopB]);

  const handleWaveformClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetSec = Number((ratio * duration).toFixed(1));
    if (audioRef.current) {
      audioRef.current.currentTime = targetSec;
    }
    setCurrentTime(targetSec);
    setDraftTime(targetSec);
  };

  const handleCreateComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    setSubmitting(true);
    try {
      await onAddComment({
        project_id: project.id,
        version_label: currentVersion?.label || "V1",
        author_name: authorName.trim() || (mode === "creator" ? "Ingé Son" : "Client"),
        author_role: mode,
        timestamp_sec: draftTime ?? Number(currentTime.toFixed(1)),
        category,
        content: content.trim(),
        resolved: false,
      });
      setContent("");
      setDraftTime(null);
    } finally {
      setSubmitting(false);
    }
  };

  const handlePayNow = async () => {
    if (!onUnlockPayment) return;
    setProcessingPay(true);
    try {
      await onUnlockPayment();
    } finally {
      setProcessingPay(false);
    }
  };

  const handleDownloadMaster = async () => {
    setDownloadingMaster(true);
    try {
      const res = await fetch(`/api/download/${project.share_token}`);
      if (res.ok) {
        const data = await res.json();
        if (data.downloadUrl) {
          window.open(data.downloadUrl, "_blank");
          return;
        }
      }
      // Fallback démo locale : génère un vrai fichier WAV 24-bit téléchargeable
      const wavBlob = createDemoWavBlob(8);
      const url = URL.createObjectURL(wavBlob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${project.title.replace(/[^a-zA-Z0-9_-]/g, "_")}_MASTER_24bit.wav`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setDownloadingMaster(false);
    }
  };

  const formatPrice = (cents: number) =>
    new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency: project.currency?.toUpperCase() || "EUR",
    }).format(cents / 100);

  return (
    <div className="space-y-6">
      {/* crossOrigin requis pour que les filtres Web Audio fonctionnent avec les fichiers Supabase */}
      <audio ref={audioRef} src={effectiveAudioUrl} preload="metadata" crossOrigin="anonymous" />

      {/* Carte principale du Lecteur Studio */}
      <div className="bg-white border border-stone rounded-2xl p-6 shadow-sm">
        {/* En-tête : Titre + Sélecteur Versions V1/V2/V3 + Actions */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-stone">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-medium bg-alabaster border border-stone text-ink">
                <FileAudio className="w-3.5 h-3.5 text-vermilion" />
                {project.bpm} BPM
              </span>
              {shouldWatermark && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-orange-50 text-vermilion border border-orange-200">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  Écoute protégée (bip incrusté toutes les {project.watermark_interval_sec}s)
                </span>
              )}
            </div>
            <h2 className="text-xl font-semibold text-ink mt-2 tracking-tight">
              {project.title}
            </h2>
          </div>

          {/* Sélecteur Multi-Versions V1 / V2 / V3 */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex bg-alabaster p-1 rounded-xl border border-stone">
              {project.versions.map((ver, idx) => (
                <button
                  key={ver.id || ver.label}
                  onClick={() => handleSwitchVersion(idx)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-mono font-medium transition ${
                    idx === activeVersionIndex
                      ? "bg-white text-ink shadow-sm border border-stone"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  {ver.label}
                </button>
              ))}
            </div>

            <button
              onClick={() => setLufsMatch(!lufsMatch)}
              title="Égalise le volume perçu à -14 LUFS entre V1 et V2"
              className={`px-3 py-2 rounded-xl text-xs font-medium border transition ${
                lufsMatch
                  ? "bg-ink text-white border-ink"
                  : "bg-white text-muted border-stone hover:text-ink"
              }`}
            >
              LUFS Match {lufsMatch ? "ON" : "OFF"}
            </button>

            <button
              onClick={() => setShowStudioDrawer(!showStudioDrawer)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition ${
                showStudioDrawer
                  ? "bg-alabaster border-ink text-ink"
                  : "bg-white border-stone text-muted hover:text-ink"
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              Outils Studio
            </button>

            {mode === "creator" && (
              <button
                onClick={() =>
                  downloadMidiMarkers(project.title, project.bpm, project.comments)
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-vermilion text-white hover:opacity-95 transition shadow-sm"
              >
                <Download className="w-3.5 h-3.5" />
                Exporter .MID
              </button>
            )}
          </div>
        </div>

        {/* Tiroir escamotable Outils Studio */}
        {showStudioDrawer && (
          <div className="mt-4 p-4 rounded-xl bg-alabaster border border-stone flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-muted flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5" /> Isolation :
              </span>
              {(["full", "bass", "mids", "highs"] as const).map((band) => (
                <button
                  key={band}
                  onClick={() => setBandFilter(band)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-mono capitalize transition ${
                    bandFilter === band
                      ? "bg-ink text-white"
                      : "bg-white border border-stone text-muted hover:text-ink"
                  }`}
                >
                  {band === "full"
                    ? "Full Mix"
                    : band === "bass"
                    ? "Sub / Bass"
                    : band === "mids"
                    ? "Mids"
                    : "Air / Highs"}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={() => setLoopEnabled(!loopEnabled)}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium border transition ${
                  loopEnabled
                    ? "bg-vermilion text-white border-vermilion"
                    : "bg-white border-stone text-muted hover:text-ink"
                }`}
              >
                <Repeat className="w-3.5 h-3.5" />
                Boucle A-B
              </button>

              <button
                onClick={() =>
                  setTimeDisplayMode(timeDisplayMode === "time" ? "bars" : "time")
                }
                className="px-3 py-1 rounded-lg text-xs font-mono bg-white border border-stone text-ink hover:bg-alabaster transition"
              >
                Affichage : {timeDisplayMode === "time" ? "Temps (MM:SS)" : "Mesures (BPM)"}
              </button>
            </div>
          </div>
        )}

        {/* Barre Transport + Forme d'onde */}
        <div className="mt-6 flex items-center gap-4">
          <button
            onClick={togglePlay}
            disabled={!effectiveAudioUrl}
            className="w-12 h-12 rounded-2xl bg-ink text-white flex items-center justify-center hover:opacity-90 disabled:opacity-40 transition shrink-0 shadow-sm"
            aria-label={isPlaying ? "Pause" : "Lecture"}
          >
            {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
          </button>

          <div className="flex-1">
            {/* Timeline Waveform cliquable + Pins */}
            <div
              onClick={handleWaveformClick}
              className="relative h-24 w-full bg-alabaster rounded-xl border border-stone cursor-pointer overflow-hidden group"
            >
              <canvas ref={canvasRef} className="w-full h-full block" />

              {/* Pins des commentaires sur la waveform */}
              {project.comments.map((c) => {
                const leftPct = duration > 0 ? (c.timestamp_sec / duration) * 100 : 0;
                const meta = CATEGORY_META[c.category] || CATEGORY_META.mix;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (audioRef.current) audioRef.current.currentTime = c.timestamp_sec;
                      setCurrentTime(c.timestamp_sec);
                    }}
                    style={{ left: `${Math.min(98, Math.max(1, leftPct))}%` }}
                    title={`${formatTimecode(c.timestamp_sec)} — ${c.author_name}: ${c.content}`}
                    className="absolute top-2 -translate-x-1/2 z-10 group/pin"
                  >
                    <span
                      style={{ backgroundColor: c.resolved ? "#10B981" : meta.color }}
                      className="block w-3 h-3 rounded-full ring-2 ring-white shadow transition-transform group-hover/pin:scale-125"
                    />
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between text-xs font-mono text-muted mt-2">
              <span>
                {timeDisplayMode === "time"
                  ? formatTimecode(currentTime)
                  : formatBarsBeats(currentTime, project.bpm)}
              </span>
              <span className={`text-[11px] font-sans ${audioUnavailableMessage ? "text-vermilion" : ""}`}>
                {audioUnavailableMessage || "Cliquez sur la forme d’onde pour épingler une note précise"}
              </span>
              <span>
                {timeDisplayMode === "time"
                  ? formatTimecode(duration)
                  : formatBarsBeats(duration, project.bpm)}
              </span>
            </div>
          </div>
        </div>

        {/* Formulaire d'ajout de note horodatée */}
        <form
          onSubmit={handleCreateComment}
          className="mt-6 pt-5 border-t border-stone flex flex-wrap items-center gap-3"
        >
          <span className="px-2.5 py-2 rounded-xl bg-alabaster border border-stone text-xs font-mono font-semibold text-vermilion">
            @ {formatTimecode(draftTime ?? currentTime)}
          </span>

          <input
            type="text"
            placeholder="Votre nom"
            value={authorName}
            onChange={(e) => setAuthorName(e.target.value)}
            className="w-32 px-3 py-2 rounded-xl bg-alabaster border border-stone text-xs text-ink focus:outline-none focus:border-ink"
          />

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as CommentCategory)}
            className="px-3 py-2 rounded-xl bg-alabaster border border-stone text-xs text-ink focus:outline-none focus:border-ink"
          >
            <option value="mix">Mix</option>
            <option value="vocal">Voix</option>
            <option value="arrangement">Instru</option>
            <option value="approved">Validé</option>
          </select>

          <input
            type="text"
            placeholder="Ex: Remonter la voix de +1.5 dB sur le refrain..."
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="flex-1 min-w-[200px] px-3.5 py-2 rounded-xl bg-alabaster border border-stone text-xs text-ink focus:outline-none focus:border-ink"
          />

          <button
            type="submit"
            disabled={submitting || !content.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-ink text-white text-xs font-medium hover:opacity-90 disabled:opacity-40 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            Épingler la note
          </button>
        </form>
      </div>

      {/* Grille inférieure : Liste des commentaires + Coffret de Livraison Pay-to-Unlock */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Colonne gauche (2/3) : Notes horodatées */}
        <div className="lg:col-span-2 bg-white border border-stone rounded-2xl p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-ink">
              Notes horodatées ({project.comments.length})
            </h3>
            <span className="text-xs text-muted">
              Cliquez sur un timecode pour écouter le passage
            </span>
          </div>

          {project.comments.length === 0 ? (
            <p className="text-xs text-muted py-8 text-center bg-alabaster rounded-xl border border-dashed border-stone">
              Aucune note pour le moment. Cliquez sur la forme d’onde pour ajouter le premier repère.
            </p>
          ) : (
            <div className="space-y-2.5">
              {[...project.comments]
                .sort((a, b) => a.timestamp_sec - b.timestamp_sec)
                .map((item) => {
                  const meta = CATEGORY_META[item.category] || CATEGORY_META.mix;
                  return (
                    <div
                      key={item.id}
                      className={`p-3.5 rounded-xl border transition flex items-start justify-between gap-3 ${
                        item.resolved
                          ? "bg-alabaster/60 border-stone opacity-65"
                          : "bg-white border-stone hover:border-ink/30"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            if (audioRef.current) audioRef.current.currentTime = item.timestamp_sec;
                            setCurrentTime(item.timestamp_sec);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-alabaster border border-stone font-mono text-xs font-semibold text-ink hover:border-vermilion hover:text-vermilion transition shrink-0"
                        >
                          {formatTimecode(item.timestamp_sec)}
                        </button>

                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-ink">
                              {item.author_name}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-medium border ${meta.bg}`}
                            >
                              {meta.label}
                            </span>
                            <span className="text-[10px] font-mono text-muted">
                              {item.version_label}
                            </span>
                          </div>
                          <p className="text-xs text-ink/90 mt-1 leading-relaxed">
                            {item.content}
                          </p>
                        </div>
                      </div>

                      {mode === "creator" && onToggleResolve && (
                        <button
                          type="button"
                          onClick={() => onToggleResolve(item.id, !item.resolved)}
                          title="Marquer comme corrigé"
                          className={`p-1.5 rounded-lg border transition ${
                            item.resolved
                              ? "bg-emerald-50 border-emerald-200 text-emeraldStudio"
                              : "bg-alabaster border-stone text-muted hover:text-ink"
                          }`}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
            </div>
          )}
        </div>

        {/* Colonne droite (1/3) : Coffret de Livraison Pay-to-Unlock */}
        <div
          className={`rounded-2xl p-6 border shadow-sm transition-colors ${
            isLocked
              ? "bg-white border-stone"
              : "bg-emerald-50/40 border-emerald-200"
          }`}
        >
          <div className="flex items-center justify-between">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
                isLocked
                  ? "bg-orange-50 text-vermilion border-orange-200"
                  : "bg-emerald-100 text-emerald-800 border-emerald-200"
              }`}
            >
              {isLocked ? (
                <>
                  <Lock className="w-3.5 h-3.5" /> Master Verrouillé
                </>
              ) : (
                <>
                  <Unlock className="w-3.5 h-3.5" /> Master Débloqué
                </>
              )}
            </span>
            <span className="text-xs font-mono text-muted">WAV 24-bit</span>
          </div>

          <h3 className="text-base font-semibold text-ink mt-4">
            Coffret de Livraison Finale
          </h3>
          <p className="text-xs text-muted mt-1 leading-relaxed">
            {isLocked
              ? "L'écoute et les retours sont gratuits. Le téléchargement du fichier Master WAV 24-bit sans watermark est débloqué automatiquement dès le règlement."
              : "Le règlement est confirmé. Le watermark sonore est désactivé et votre Master WAV haute définition est prêt."}
          </p>

          <div className="mt-5 p-4 rounded-xl bg-alabaster border border-stone flex items-center justify-between">
            <div>
              <span className="text-[11px] text-muted block">Solde de prestation</span>
              <span className="text-xl font-bold font-mono text-ink">
                {project.price_cents === 0 ? "Gratuit" : formatPrice(project.price_cents)}
              </span>
            </div>
            <Sparkles className="w-5 h-5 text-vermilion" />
          </div>

          {showRegenerate && (
            <div className="mt-5 p-4 rounded-xl bg-white border border-stone">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink">Écoute protégée</span>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-medium border ${
                    PREVIEW_STATUS_META[regenerating ? "processing" : previewStatus].cls
                  }`}
                >
                  {PREVIEW_STATUS_META[regenerating ? "processing" : previewStatus].label}
                </span>
              </div>
              <p className="text-[11px] text-muted mt-1 leading-relaxed">
                Copie MP3 avec bip incrusté, seule version que le client entend avant règlement.
              </p>
              <div className="mt-3 flex items-center gap-2">
                <label htmlFor="watermark-interval" className="text-[11px] text-muted shrink-0">
                  Bip toutes les
                </label>
                <select
                  id="watermark-interval"
                  value={intervalDraft}
                  disabled={regenerating}
                  onChange={(e) => setIntervalDraft(Number(e.target.value))}
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-alabaster border border-stone text-xs font-mono text-ink"
                >
                  {WATERMARK_INTERVAL_CHOICES.map((sec) => (
                    <option key={sec} value={sec}>
                      {sec} s
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={handleRegenerate}
                disabled={regenerating}
                className="mt-3 w-full py-2.5 px-4 rounded-xl bg-ink text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition flex items-center justify-center gap-2"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${regenerating ? "animate-spin" : ""}`} />
                {regenerating
                  ? "Régénération en cours…"
                  : intervalDraft !== project.watermark_interval_sec
                  ? `Régénérer avec un bip toutes les ${intervalDraft} s`
                  : "Régénérer l'écoute protégée"}
              </button>
              {regenError && <p className="text-[11px] text-vermilion mt-2">{regenError}</p>}
            </div>
          )}

          {isLocked ? (
            <button
              type="button"
              onClick={handlePayNow}
              disabled={processingPay}
              className="mt-5 w-full py-3 px-4 rounded-xl bg-vermilion text-white text-xs font-semibold hover:opacity-95 transition shadow-sm flex items-center justify-center gap-2"
            >
              <Lock className="w-4 h-4" />
              {processingPay
                ? "Validation sécurisée..."
                : `Régler ${formatPrice(project.price_cents)} & Débloquer`}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleDownloadMaster}
              disabled={downloadingMaster}
              className="mt-5 w-full py-3 px-4 rounded-xl bg-emeraldStudio text-white text-xs font-semibold hover:opacity-95 transition shadow-sm flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              {downloadingMaster
                ? "Préparation du WAV..."
                : "Télécharger Master WAV (24-bit)"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
