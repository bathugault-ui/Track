"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Play,
  Pause,
  SlidersHorizontal,
  Download,
  Lock,
  Unlock,
  Check,
  CheckCircle2,
  RotateCcw,
  Headphones,
  MessageSquarePlus,
  ShieldCheck,
  Repeat,
  RefreshCw,
  Crosshair,
  ChevronDown,
  Plus,
  Upload,
  FileAudio,
  Sparkles,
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
import Dialog from "@/components/Dialog";

interface StudioPlayerProps {
  project: TrackProject;
  mode: "creator" | "client";
  onAddComment: (comment: Omit<TrackComment, "id">) => Promise<void>;
  onToggleResolve?: (commentId: string, resolved: boolean) => Promise<void>;
  onUnlockPayment?: () => Promise<void>;
  /** Créateur : régénère l'écoute protégée de toutes les versions avec un nouvel intervalle de bip. */
  onRegeneratePreview?: (intervalSec: number) => Promise<void>;
  /** Créateur : ajoute une version (V2, V3…) à partir d'un fichier WAV ou MP3. */
  onAddVersion?: (label: string, file: File) => Promise<void>;
  /** Créateur : dépose (ou remplace) le master de livraison. */
  onUploadMaster?: (file: File) => Promise<void>;
}

const formatSize = (bytes?: number | null) =>
  bytes ? `${(bytes / 1048576).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo` : "";

const formatDay = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long" }) : "";

// Catégories : la couleur n'est jamais la seule information (le libellé est toujours écrit)
const CATEGORY_META: Record<CommentCategory, { label: string; color: string; badge: string }> = {
  mix: { label: "Mix", color: "#FF4D1C", badge: "bg-orange-50 text-orange-800 border-orange-200" },
  vocal: { label: "Voix", color: "#EC4899", badge: "bg-pink-50 text-pink-800 border-pink-200" },
  arrangement: { label: "Instru", color: "#2563EB", badge: "bg-blue-50 text-blue-800 border-blue-200" },
  approved: { label: "Validé", color: "#10B981", badge: "bg-emerald-50 text-emerald-800 border-emerald-200" },
};

const PREVIEW_STATUS_META = {
  ready: { label: "Prête", cls: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  processing: { label: "Génération en cours…", cls: "bg-alabaster text-muted border-stone" },
  pending: { label: "Pas encore générée", cls: "bg-alabaster text-muted border-stone" },
  failed: { label: "Échec", cls: "bg-orange-50 text-vermilionInk border-orange-200" },
} as const;

const BANDS = [
  { id: "full", label: "Tout" },
  { id: "bass", label: "Basses" },
  { id: "mids", label: "Médiums" },
  { id: "highs", label: "Aigus" },
] as const;

export const WATERMARK_INTERVAL_CHOICES = [8, 10, 15, 20, 30, 45, 60];

/** Bouton interrupteur accessible (role="switch"). */
function Switch({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex items-center justify-between gap-3 w-full min-h-[48px] px-3.5 rounded-xl bg-white border border-stone text-left hover:border-stoneStrong transition"
    >
      <span>
        <span className="block text-sm font-semibold text-ink">{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
      <span className={`relative w-11 h-6 rounded-full shrink-0 transition ${checked ? "bg-ink" : "bg-stoneStrong/50"}`}>
        <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-5" : ""}`} />
      </span>
    </button>
  );
}

export default function StudioPlayer({
  project,
  mode,
  onAddComment,
  onToggleResolve,
  onUnlockPayment,
  onRegeneratePreview,
  onAddVersion,
  onUploadMaster,
}: StudioPlayerProps) {
  const [activeVersionIndex, setActiveVersionIndex] = useState(
    Math.max(0, project.versions.length - 1)
  );
  const currentVersion = project.versions[activeVersionIndex] || project.versions[0];

  // Changement de projet ou nouvelle version : on se place sur la plus récente
  const versionCount = project.versions.length;
  useEffect(() => {
    setActiveVersionIndex(Math.max(0, versionCount - 1));
  }, [project.id, versionCount]);

  // Ajout de version (créateur)
  const [versionDialogOpen, setVersionDialogOpen] = useState(false);
  const [versionLabel, setVersionLabel] = useState("");
  const [versionFile, setVersionFile] = useState<File | null>(null);
  const [addingVersion, setAddingVersion] = useState(false);
  const [versionError, setVersionError] = useState("");
  const openVersionDialog = () => {
    setVersionLabel(`V${versionCount + 1} · `);
    setVersionFile(null);
    setVersionError("");
    setVersionDialogOpen(true);
  };
  const closeVersionDialog = useCallback(() => setVersionDialogOpen(false), []);
  const submitVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddVersion || !versionFile) {
      setVersionError("Choisissez un fichier audio.");
      return;
    }
    const label = versionLabel.trim().replace(/·\s*$/, "").trim() || `V${versionCount + 1}`;
    setAddingVersion(true);
    setVersionError("");
    try {
      await onAddVersion(label, versionFile);
      setVersionDialogOpen(false);
      setAnnounce(`Version ${label} ajoutée.`);
    } catch (err) {
      setVersionError(err instanceof Error ? err.message : "L'ajout de la version a échoué.");
    } finally {
      setAddingVersion(false);
    }
  };

  // Master de livraison (créateur)
  const hasMaster = project.has_master !== false;
  const [uploadingMaster, setUploadingMaster] = useState(false);
  const [masterError, setMasterError] = useState("");
  const handleMasterFile = async (file: File | undefined) => {
    if (!file || !onUploadMaster) return;
    setUploadingMaster(true);
    setMasterError("");
    try {
      await onUploadMaster(file);
      setAnnounce("Master déposé.");
    } catch (err) {
      setMasterError(err instanceof Error ? err.message : "L'envoi du master a échoué.");
    } finally {
      setUploadingMaster(false);
    }
  };

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(currentVersion?.duration_seconds || 180);
  const [timeDisplayMode, setTimeDisplayMode] = useState<"time" | "bars">("time");
  const [lufsMatch, setLufsMatch] = useState(true);
  const [bandFilter, setBandFilter] = useState<"full" | "bass" | "mids" | "highs">("full");
  const [toolsOpen, setToolsOpen] = useState(false);
  const [commentFilter, setCommentFilter] = useState<"open" | "resolved" | "all">("open");
  // Message lu par les lecteurs d'écran (note ajoutée, lecture...)
  const [announce, setAnnounce] = useState("");
  // Progression du parcours client
  const [hasListened, setHasListened] = useState(false);
  const [clientNoteSent, setClientNoteSent] = useState(false);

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
  // Le nom pré-rempli suit la vue : « Ingé Son » côté créateur, vide côté client
  useEffect(() => {
    setAuthorName(mode === "creator" ? "Ingé Son" : "");
  }, [mode]);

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
      setHasListened(true);
    }
  };

  const seekTo = (sec: number, pinNote = false) => {
    const target = Math.max(0, Math.min(duration, Number(sec.toFixed(1))));
    if (audioRef.current) audioRef.current.currentTime = target;
    setCurrentTime(target);
    if (pinNote) setDraftTime(target);
  };

  // Forme d'onde utilisable au clavier : flèches ±5 s, Début/Fin, Espace = lecture
  const handleWaveformKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const steps: Record<string, number> = { ArrowLeft: -5, ArrowRight: 5, ArrowDown: -5, ArrowUp: 5, PageDown: -15, PageUp: 15 };
    if (e.key in steps) {
      e.preventDefault();
      seekTo(currentTime + steps[e.key], true);
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      seekTo(e.key === "Home" ? 0 : duration - 0.1, true);
    } else if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      togglePlay();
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
        // Boucle par défaut : du quart aux trois cinquièmes du morceau (A toujours avant B)
        setLoopA(Number((el.duration * 0.25).toFixed(1)));
        setLoopB(Number((el.duration * 0.6).toFixed(1)));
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
          : "#C9C5BD";

      ctx.beginPath();
      ctx.roundRect(x, y, barWidth, barHeight, 2);
      ctx.fill();
    });

    // Tête de lecture
    const playX = Math.min(rect.width - 1, Math.max(1, progressRatio * rect.width));
    ctx.fillStyle = "#18181B";
    ctx.fillRect(playX - 1, 4, 2, rect.height - 8);
  }, [peaks, currentTime, duration, isLocked, loopEnabled, loopA, loopB]);

  const handleWaveformClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    seekTo(ratio * duration, true);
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
      if (mode === "client") setClientNoteSent(true);
      setAnnounce(`Note épinglée à ${formatTimecode(draftTime ?? currentTime)}.`);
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

  const formatPosition = (sec: number) =>
    timeDisplayMode === "time" ? formatTimecode(sec) : formatBarsBeats(sec, project.bpm);

  const openCount = project.comments.filter((c) => !c.resolved).length;
  const resolvedCount = project.comments.length - openCount;
  const visibleComments = [...project.comments]
    .filter((c) => (commentFilter === "all" ? true : commentFilter === "open" ? !c.resolved : c.resolved))
    .sort((a, b) => a.timestamp_sec - b.timestamp_sec);
  const noteTime = draftTime ?? currentTime;

  const latestVersion = project.versions[project.versions.length - 1];
  const newestVersion =
    project.versions.length > 1 &&
    latestVersion?.created_at &&
    Date.now() - new Date(latestVersion.created_at).getTime() < 7 * 24 * 3600 * 1000
      ? latestVersion
      : null;

  // Parcours client en 3 étapes (la 3e seulement si le coffret est payant)
  const clientSteps = [
    { done: hasListened, title: "Écoutez", text: "Lancez la lecture, changez de version pour comparer." },
    { done: clientNoteSent, title: "Notez un moment", text: "Touchez la forme d’onde à l’endroit voulu, puis écrivez votre retour." },
    ...(project.price_cents > 0
      ? [{ done: !isLocked, title: "Réglez et téléchargez", text: "Le fichier final sans bip se débloque dès le paiement." }]
      : []),
  ];

  const segBtn = (active: boolean) =>
    `min-h-[44px] px-4 rounded-lg text-sm font-semibold transition ${
      active ? "bg-white text-ink shadow-sm border border-stone" : "text-muted hover:text-ink"
    }`;

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* crossOrigin requis pour que les filtres Web Audio fonctionnent avec les fichiers Supabase */}
      <audio ref={audioRef} src={effectiveAudioUrl} preload="metadata" crossOrigin="anonymous" />
      <p className="sr-only" aria-live="polite">{announce}</p>

      {/* Guide client */}
      {mode === "client" && (
        <ol className="grid gap-3 sm:grid-cols-3" aria-label="Comment ça marche">
          {clientSteps.map((step, i) => (
            <li
              key={step.title}
              className={`flex gap-3 p-4 rounded-2xl border ${step.done ? "bg-emerald-50 border-emerald-200" : "bg-white border-stone"}`}
            >
              <span
                className={`w-8 h-8 shrink-0 rounded-full grid place-items-center text-sm font-bold ${
                  step.done ? "bg-emeraldDeep text-white" : "bg-alabaster border border-stone text-ink"
                }`}
                aria-hidden="true"
              >
                {step.done ? <Check className="w-4 h-4" /> : i + 1}
              </span>
              <span>
                <span className="block text-sm font-semibold text-ink">
                  {step.title}
                  {step.done && <span className="sr-only"> (fait)</span>}
                </span>
                <span className="block text-sm text-muted leading-snug">{step.text}</span>
              </span>
            </li>
          ))}
        </ol>
      )}

      {/* Nouvelle version (client) : la plus récente, ajoutée il y a moins de 7 jours */}
      {mode === "client" && newestVersion && (
        <div className="flex flex-wrap items-center gap-3 p-4 rounded-2xl bg-white border border-stone shadow-card">
          <span className="w-10 h-10 shrink-0 rounded-xl bg-orange-50 border border-orange-200 grid place-items-center" aria-hidden="true">
            <Sparkles className="w-5 h-5 text-vermilionDeep" />
          </span>
          <p className="flex-1 min-w-[12rem] text-sm text-ink">
            <span className="block font-semibold">Nouvelle version disponible : {newestVersion.label}</span>
            <span className="text-muted">Ajoutée le {formatDay(newestVersion.created_at)}.</span>
          </p>
          {activeVersionIndex !== project.versions.length - 1 && (
            <button
              type="button"
              onClick={() => handleSwitchVersion(project.versions.length - 1)}
              className="min-h-[44px] px-4 rounded-xl bg-ink text-white text-sm font-semibold hover:bg-black"
            >
              Écouter cette version
            </button>
          )}
        </div>
      )}

      {/* Lecteur */}
      <section aria-labelledby="track-title" className="bg-white border border-stone rounded-3xl p-4 sm:p-7 shadow-card">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-mono bg-alabaster border border-stone text-ink">
            {project.bpm} BPM
          </span>
          {shouldWatermark && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-medium bg-orange-50 text-vermilionInk border border-orange-200">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              Écoute protégée · bip toutes les {project.watermark_interval_sec} s
            </span>
          )}
          {!isLocked && project.price_cents > 0 && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-medium bg-emerald-50 text-emerald-800 border border-emerald-200">
              <Unlock className="w-4 h-4" aria-hidden="true" /> Master débloqué
            </span>
          )}
        </div>
        <h1 id="track-title" className="mt-3 text-2xl sm:text-[32px] leading-tight font-bold tracking-tight text-ink text-balance">
          {project.title}
        </h1>

        {(project.versions.length > 1 || (mode === "creator" && onAddVersion)) && (
          <div className="mt-4">
            <span id="versions-label" className="block text-sm font-semibold text-ink mb-1.5">Version</span>
            <div className="flex flex-wrap items-center gap-2">
              <div role="group" aria-labelledby="versions-label" className="flex max-w-full overflow-x-auto bg-alabaster p-1 rounded-xl border border-stone w-fit">
                {project.versions.map((ver, idx) => (
                  <button
                    key={ver.id || ver.label}
                    type="button"
                    aria-pressed={idx === activeVersionIndex}
                    onClick={() => handleSwitchVersion(idx)}
                    className={`${segBtn(idx === activeVersionIndex)} whitespace-nowrap`}
                  >
                    {ver.label}
                  </button>
                ))}
              </div>
              {mode === "creator" && onAddVersion && (
                <button
                  type="button"
                  onClick={openVersionDialog}
                  className="inline-flex items-center gap-2 min-h-[48px] px-4 rounded-xl border border-dashed border-stoneStrong text-sm font-semibold text-ink hover:bg-alabaster transition"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" /> Ajouter une version
                </button>
              )}
            </div>
          </div>
        )}

        {/* Transport */}
        <div className="mt-5 flex items-center gap-4">
          <button
            type="button"
            onClick={togglePlay}
            disabled={!effectiveAudioUrl}
            aria-label={isPlaying ? "Mettre en pause" : "Lancer la lecture"}
            className="w-16 h-16 rounded-2xl bg-ink text-white grid place-items-center hover:bg-black active:scale-95 disabled:opacity-40 transition shrink-0 shadow-card"
          >
            {isPlaying ? <Pause className="w-7 h-7" /> : <Play className="w-7 h-7 ml-1" />}
          </button>
          <div className="min-w-0">
            <p className="font-mono text-xl sm:text-2xl font-semibold text-ink tabular-nums">
              {formatPosition(currentTime)}
              <span className="text-muted font-normal text-base"> / {formatPosition(duration)}</span>
            </p>
            <p className={`text-sm ${audioUnavailableMessage ? "text-vermilionInk font-medium" : "text-muted"}`}>
              {audioUnavailableMessage ||
                (mode === "client" ? "Touchez la forme d’onde pour noter un moment précis." : "Cliquez sur la forme d’onde pour épingler une note.")}
            </p>
          </div>
        </div>

        {/* Forme d'onde : curseur accessible */}
        <div
          role="slider"
          tabIndex={0}
          aria-label="Position de lecture"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
          aria-valuetext={`${formatTimecode(currentTime)} sur ${formatTimecode(duration)}`}
          onClick={handleWaveformClick}
          onKeyDown={handleWaveformKey}
          className="relative mt-4 h-28 sm:h-36 w-full bg-alabaster rounded-2xl border border-stone cursor-pointer overflow-hidden touch-manipulation"
        >
          <canvas ref={canvasRef} className="w-full h-full block" aria-hidden="true" />
          {/* Repères visuels des notes (la liste des notes reste la version accessible) */}
          {project.comments.map((c) => {
            const leftPct = duration > 0 ? (c.timestamp_sec / duration) * 100 : 0;
            const meta = CATEGORY_META[c.category] || CATEGORY_META.mix;
            return (
              <span
                key={c.id}
                aria-hidden="true"
                style={{ left: `${Math.min(97, Math.max(3, leftPct))}%`, backgroundColor: c.resolved ? "#10B981" : meta.color }}
                className="pointer-events-none absolute top-2.5 -translate-x-1/2 z-10 w-3.5 h-3.5 rounded-full ring-2 ring-white shadow"
              />
            );
          })}
        </div>

        {/* Outils studio repliables */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-expanded={toolsOpen}
            aria-controls="studio-tools"
            onClick={() => setToolsOpen(!toolsOpen)}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-alabaster border border-stone text-sm font-semibold text-ink hover:border-stoneStrong transition"
          >
            <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
            Outils d’écoute
            <ChevronDown className={`w-4 h-4 transition-transform ${toolsOpen ? "rotate-180" : ""}`} aria-hidden="true" />
          </button>
          {mode === "creator" && (
            <button
              type="button"
              onClick={() => downloadMidiMarkers(project.title, project.bpm, project.comments)}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-white border border-stone text-sm font-semibold text-ink hover:border-stoneStrong transition"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              Exporter les notes (.MID)
            </button>
          )}
        </div>

        {toolsOpen && (
          <div id="studio-tools" className="mt-3 p-3 sm:p-4 rounded-2xl bg-alabaster border border-stone grid gap-3 sm:grid-cols-2">
            <Switch
              checked={lufsMatch}
              onChange={setLufsMatch}
              label="Volume égalisé (LUFS)"
              hint="Compare les versions au même niveau perçu"
            />
            <Switch
              checked={timeDisplayMode === "bars"}
              onChange={(v) => setTimeDisplayMode(v ? "bars" : "time")}
              label="Afficher en mesures"
              hint={`Basé sur ${project.bpm} BPM`}
            />
            <fieldset className="sm:col-span-2">
              <legend className="text-sm font-semibold text-ink mb-1.5">Isoler une zone de fréquences</legend>
              <div className="flex flex-wrap gap-2">
                {BANDS.map((band) => (
                  <button
                    key={band.id}
                    type="button"
                    aria-pressed={bandFilter === band.id}
                    onClick={() => setBandFilter(band.id)}
                    className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold border transition ${
                      bandFilter === band.id ? "bg-ink text-white border-ink" : "bg-white border-stone text-ink hover:border-stoneStrong"
                    }`}
                  >
                    {band.label}
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="sm:col-span-2 grid gap-2">
              <Switch
                checked={loopEnabled}
                onChange={setLoopEnabled}
                label="Boucle A-B"
                hint={`De ${formatTimecode(loopA)} à ${formatTimecode(loopB)}`}
              />
              {loopEnabled && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setLoopA(Math.min(currentTime, loopB - 1))}
                    className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-white border border-stone text-sm font-semibold text-ink"
                  >
                    <Repeat className="w-4 h-4" aria-hidden="true" /> Début ici
                  </button>
                  <button
                    type="button"
                    onClick={() => setLoopB(Math.max(currentTime, loopA + 1))}
                    className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-white border border-stone text-sm font-semibold text-ink"
                  >
                    <Repeat className="w-4 h-4" aria-hidden="true" /> Fin ici
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Ajouter une note */}
      <section aria-labelledby="note-form-title" className="bg-white border border-stone rounded-3xl p-4 sm:p-7 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="note-form-title" className="flex items-center gap-2 text-lg font-bold text-ink">
            <MessageSquarePlus className="w-5 h-5 text-vermilionDeep" aria-hidden="true" />
            Ajouter une note
          </h2>
          <div className="flex items-center gap-2">
            <span className="px-3 py-1.5 rounded-xl bg-orange-50 border border-orange-200 font-mono text-sm font-semibold text-vermilionInk tabular-nums">
              à {formatTimecode(noteTime)}
            </span>
            {draftTime !== null && (
              <button
                type="button"
                onClick={() => setDraftTime(null)}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl text-sm font-medium text-muted hover:text-ink"
              >
                <Crosshair className="w-4 h-4" aria-hidden="true" /> Suivre la lecture
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleCreateComment} className="mt-4 grid gap-4">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <div>
              <label htmlFor="note-author" className="block text-sm font-semibold text-ink mb-1.5">
                Votre nom
              </label>
              <input
                id="note-author"
                type="text"
                autoComplete="name"
                placeholder="Ex : Lucas"
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                className="w-full min-h-[48px] px-3.5 rounded-xl bg-white border border-stoneStrong text-ink placeholder:text-muted"
              />
            </div>
            <fieldset>
              <legend className="block text-sm font-semibold text-ink mb-1.5">Sujet</legend>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(CATEGORY_META) as CommentCategory[]).map((cat) => (
                  <label
                    key={cat}
                    className={`inline-flex items-center gap-2 min-h-[48px] px-4 rounded-xl border text-sm font-semibold cursor-pointer transition has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-vermilionDeep ${
                      category === cat ? "bg-ink text-white border-ink" : "bg-white text-ink border-stone hover:border-stoneStrong"
                    }`}
                  >
                    <input
                      type="radio"
                      name="note-category"
                      value={cat}
                      checked={category === cat}
                      onChange={() => setCategory(cat)}
                      className="sr-only"
                    />
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: CATEGORY_META[cat].color }} aria-hidden="true" />
                    {CATEGORY_META[cat].label}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
          <div>
            <label htmlFor="note-content" className="block text-sm font-semibold text-ink mb-1.5">
              Votre retour
            </label>
            <textarea
              id="note-content"
              rows={3}
              placeholder="Ex : remonter la voix de 1,5 dB sur le refrain"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="w-full px-3.5 py-3 rounded-xl bg-white border border-stoneStrong text-ink placeholder:text-muted resize-y"
            />
          </div>
          <button
            type="submit"
            disabled={submitting || !content.trim()}
            className="inline-flex items-center justify-center gap-2 min-h-[52px] px-6 rounded-xl bg-ink text-white text-base font-semibold hover:bg-black disabled:opacity-40 transition sm:w-fit"
          >
            {submitting ? "Envoi…" : `Épingler la note à ${formatTimecode(noteTime)}`}
          </button>
        </form>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
        {/* Notes */}
        <section aria-labelledby="notes-title" className="lg:col-span-2 bg-white border border-stone rounded-3xl p-4 sm:p-7 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="notes-title" className="text-lg font-bold text-ink">Notes</h2>
            <div role="group" aria-label="Filtrer les notes" className="flex bg-alabaster p-1 rounded-xl border border-stone">
              {(
                [
                  ["open", `À traiter (${openCount})`],
                  ["resolved", `Corrigées (${resolvedCount})`],
                  ["all", "Toutes"],
                ] as const
              ).map(([id, label]) => (
                <button key={id} type="button" aria-pressed={commentFilter === id} onClick={() => setCommentFilter(id)} className={segBtn(commentFilter === id)}>
                  {label}
                </button>
              ))}
            </div>
          </div>

          {visibleComments.length === 0 ? (
            <div className="mt-4 py-10 px-4 text-center bg-alabaster rounded-2xl border border-dashed border-stoneStrong/60">
              <Headphones className="w-8 h-8 mx-auto text-muted" aria-hidden="true" />
              <p className="mt-2 text-base font-semibold text-ink">
                {project.comments.length === 0 ? "Aucune note pour le moment" : commentFilter === "open" ? "Tout est traité" : "Aucune note ici"}
              </p>
              <p className="text-sm text-muted">
                {project.comments.length === 0 ? "Touchez la forme d’onde pour ajouter le premier repère." : "Changez de filtre pour voir les autres notes."}
              </p>
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {visibleComments.map((item) => {
                const meta = CATEGORY_META[item.category] || CATEGORY_META.mix;
                return (
                  <li
                    key={item.id}
                    className={`p-4 rounded-2xl border transition ${item.resolved ? "bg-alabaster border-stone" : "bg-white border-stone hover:border-stoneStrong"}`}
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => seekTo(item.timestamp_sec)}
                        aria-label={`Écouter à ${formatTimecode(item.timestamp_sec)}`}
                        className="min-h-[44px] px-3 rounded-xl bg-alabaster border border-stone font-mono text-sm font-semibold text-ink hover:border-vermilionDeep hover:text-vermilionInk transition shrink-0 tabular-nums"
                      >
                        {formatTimecode(item.timestamp_sec)}
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="text-sm font-semibold text-ink">{item.author_name}</span>
                          <span className={`px-2 py-0.5 rounded-md text-xs font-semibold border ${meta.badge}`}>{meta.label}</span>
                          <span className="text-xs font-mono text-muted">{item.version_label}</span>
                          {item.resolved && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800">
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> Corrigée
                            </span>
                          )}
                        </div>
                        <p className={`mt-1 text-[15px] leading-relaxed break-words ${item.resolved ? "text-muted line-through decoration-stoneStrong/60" : "text-ink"}`}>
                          {item.content}
                        </p>
                      </div>
                    </div>
                    {mode === "creator" && onToggleResolve && (
                      <div className="mt-3 flex justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            onToggleResolve(item.id, !item.resolved);
                            setAnnounce(item.resolved ? "Note rouverte." : "Note marquée comme corrigée.");
                          }}
                          className={`inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl text-sm font-semibold border transition ${
                            item.resolved
                              ? "bg-white border-stone text-ink hover:border-stoneStrong"
                              : "bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100"
                          }`}
                        >
                          {item.resolved ? (
                            <>
                              <RotateCcw className="w-4 h-4" aria-hidden="true" /> Rouvrir
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="w-4 h-4" aria-hidden="true" /> Marquer comme corrigée
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Coffret de livraison */}
        <section
          aria-labelledby="delivery-title"
          className={`rounded-3xl p-4 sm:p-7 border shadow-card ${isLocked ? "bg-white border-stone" : "bg-emerald-50 border-emerald-200"}`}
        >
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-semibold border ${
              isLocked ? "bg-orange-50 text-vermilionInk border-orange-200" : "bg-white text-emerald-800 border-emerald-200"
            }`}
          >
            {isLocked ? <Lock className="w-4 h-4" aria-hidden="true" /> : <Unlock className="w-4 h-4" aria-hidden="true" />}
            {isLocked ? "Master verrouillé" : "Master débloqué"}
          </span>
          <h2 id="delivery-title" className="mt-3 text-lg font-bold text-ink">Livraison du master</h2>
          <p className="mt-1 text-sm text-muted leading-relaxed">
            {isLocked
              ? "L’écoute et les notes sont gratuites. Le WAV 24 bits sans bip se télécharge dès le règlement."
              : "Règlement confirmé : le bip est retiré et le master est prêt à télécharger."}
          </p>

          <p className="mt-5 text-sm text-muted">Montant</p>
          <p className="font-mono text-3xl font-bold text-ink tabular-nums">
            {project.price_cents === 0 ? "Gratuit" : formatPrice(project.price_cents)}
          </p>

          {isLocked && !hasMaster ? (
            <div className="mt-5 p-4 rounded-2xl bg-alabaster border border-stone">
              <p className="text-sm font-semibold text-ink">Master final en préparation</p>
              <p className="mt-0.5 text-sm text-muted">Le paiement s’ouvrira dès que le fichier final sera déposé.</p>
            </div>
          ) : isLocked ? (
            <button
              type="button"
              onClick={handlePayNow}
              disabled={processingPay}
              className="mt-5 w-full min-h-[56px] px-4 rounded-2xl bg-vermilionDeep text-white text-base font-bold hover:bg-vermilionInk active:scale-[0.99] disabled:opacity-60 transition shadow-card flex items-center justify-center gap-2"
            >
              <Lock className="w-5 h-5" aria-hidden="true" />
              {processingPay ? "Paiement sécurisé…" : `Régler ${formatPrice(project.price_cents)}`}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleDownloadMaster}
              disabled={downloadingMaster || !hasMaster}
              className="mt-5 w-full min-h-[56px] px-4 rounded-2xl bg-emeraldDeep text-white text-base font-bold hover:bg-emerald-800 disabled:opacity-60 transition shadow-card flex items-center justify-center gap-2"
            >
              <Download className="w-5 h-5" aria-hidden="true" />
              {!hasMaster ? "Master pas encore déposé" : downloadingMaster ? "Préparation du fichier…" : "Télécharger le master"}
            </button>
          )}
          {isLocked && hasMaster && <p className="mt-2 text-xs text-muted text-center">Paiement sécurisé · aucun compte requis</p>}

          {mode === "creator" && onUploadMaster && (
            <div className="mt-6 pt-5 border-t border-stone">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-ink">Master de livraison</h3>
                <span
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                    hasMaster ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-orange-50 text-vermilionInk border-orange-200"
                  }`}
                >
                  {uploadingMaster ? "Envoi…" : hasMaster ? "Déposé" : "Manquant"}
                </span>
              </div>
              {hasMaster && project.master_file_name ? (
                <p className="mt-2 flex items-center gap-2 text-sm text-ink break-all">
                  <FileAudio className="w-4 h-4 shrink-0 text-muted" aria-hidden="true" />
                  {project.master_file_name}
                  {project.master_size_bytes ? <span className="text-muted whitespace-nowrap">· {formatSize(project.master_size_bytes)}</span> : null}
                </p>
              ) : (
                <p className="mt-1 text-sm text-muted leading-snug">
                  {project.price_cents > 0
                    ? "Le client ne pourra pas régler tant que le master n’est pas déposé."
                    : "Déposez le fichier final que le client pourra télécharger."}
                </p>
              )}
              <label
                className={`mt-3 w-full min-h-[48px] px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-vermilionDeep ${
                  hasMaster ? "bg-white border border-stone text-ink hover:border-stoneStrong" : "bg-ink text-white hover:bg-black"
                } ${uploadingMaster ? "opacity-50 pointer-events-none" : ""}`}
              >
                <Upload className="w-4 h-4" aria-hidden="true" />
                {uploadingMaster ? "Envoi du master…" : hasMaster ? "Remplacer le master" : "Déposer le master"}
                <input
                  type="file"
                  accept=".wav,.aif,.aiff,.flac,audio/wav,audio/aiff,audio/flac"
                  className="sr-only"
                  disabled={uploadingMaster}
                  onChange={(e) => {
                    handleMasterFile(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
              <p className="mt-1.5 text-xs text-muted">WAV, AIFF ou FLAC · livré au client après règlement</p>
              {masterError && (
                <p role="alert" className="mt-2 text-sm text-vermilionInk">
                  {masterError}
                </p>
              )}
            </div>
          )}

          {showRegenerate && (
            <div className="mt-6 pt-5 border-t border-stone">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-ink">Écoute protégée</h3>
                <span className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${PREVIEW_STATUS_META[regenerating ? "processing" : previewStatus].cls}`}>
                  {PREVIEW_STATUS_META[regenerating ? "processing" : previewStatus].label}
                </span>
              </div>
              <p className="mt-1 text-sm text-muted leading-snug">
                Copie avec bip incrusté : c’est la seule version que le client entend avant règlement.
              </p>
              <label htmlFor="watermark-interval" className="block mt-3 text-sm font-semibold text-ink">
                Un bip toutes les
              </label>
              <select
                id="watermark-interval"
                value={intervalDraft}
                disabled={regenerating}
                onChange={(e) => setIntervalDraft(Number(e.target.value))}
                className="mt-1.5 w-full min-h-[48px] px-3 rounded-xl bg-white border border-stoneStrong text-ink"
              >
                {WATERMARK_INTERVAL_CHOICES.map((sec) => (
                  <option key={sec} value={sec}>
                    {sec} secondes
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleRegenerate}
                disabled={regenerating}
                className="mt-3 w-full min-h-[48px] px-4 rounded-xl bg-ink text-white text-sm font-semibold hover:bg-black disabled:opacity-50 transition flex items-center justify-center gap-2"
              >
                <RefreshCw className={`w-4 h-4 ${regenerating ? "animate-spin" : ""}`} aria-hidden="true" />
                {regenerating
                  ? "Régénération en cours…"
                  : intervalDraft !== project.watermark_interval_sec
                  ? `Régénérer (bip toutes les ${intervalDraft} s)`
                  : "Régénérer l’écoute protégée"}
              </button>
              {regenError && (
                <p role="alert" className="mt-2 text-sm text-vermilionInk">
                  {regenError}
                </p>
              )}
            </div>
          )}
        </section>
      </div>

      {mode === "creator" && onAddVersion && (
        <Dialog
          open={versionDialogOpen}
          onClose={closeVersionDialog}
          title="Ajouter une version"
          description="Le client pourra la comparer aux précédentes, au même endroit du morceau."
        >
          <form onSubmit={submitVersion} className="space-y-5">
            <div>
              <label htmlFor="version-label" className="block text-sm font-semibold text-ink mb-1.5">
                Nom de la version
              </label>
              <input
                id="version-label"
                type="text"
                required
                maxLength={60}
                value={versionLabel}
                onChange={(e) => setVersionLabel(e.target.value)}
                aria-describedby="version-label-hint"
                className="w-full min-h-[48px] px-3.5 rounded-xl bg-white border border-stoneStrong"
              />
              <p id="version-label-hint" className="mt-1 text-sm text-muted">
                Ex : « V{versionCount + 1} · Voix remontée » : dites au client ce qui a changé.
              </p>
            </div>
            <div>
              <span id="version-file-label" className="block text-sm font-semibold text-ink mb-1.5">
                Fichier audio
              </span>
              <label
                className={`flex flex-col items-center justify-center gap-1 p-6 rounded-2xl border-2 border-dashed cursor-pointer text-center transition has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-vermilionDeep ${
                  versionFile ? "border-emerald-300 bg-emerald-50" : "border-stoneStrong/60 bg-alabaster hover:border-stoneStrong"
                }`}
              >
                <Upload className="w-6 h-6 text-vermilionDeep" aria-hidden="true" />
                <span className="text-base font-semibold text-ink break-all">{versionFile ? versionFile.name : "Choisir un fichier"}</span>
                <span className="text-sm text-muted">{versionFile ? formatSize(versionFile.size) : "WAV ou MP3"}</span>
                <input
                  type="file"
                  accept=".wav,.mp3,audio/wav,audio/mpeg"
                  aria-labelledby="version-file-label"
                  className="sr-only"
                  onChange={(e) => setVersionFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>
            {project.watermark_enabled && project.price_cents > 0 && (
              <p className="text-sm text-muted">L’écoute protégée (bip toutes les {project.watermark_interval_sec} s) sera créée automatiquement.</p>
            )}
            {versionError && (
              <p role="alert" className="text-sm text-vermilionInk bg-orange-50 border border-orange-200 rounded-xl px-3.5 py-3">
                {versionError}
              </p>
            )}
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <button type="button" onClick={closeVersionDialog} className="min-h-[48px] px-5 rounded-xl border border-stone text-sm font-semibold text-ink">
                Annuler
              </button>
              <button
                type="submit"
                disabled={addingVersion}
                className="min-h-[48px] px-6 rounded-xl bg-vermilionDeep text-white text-sm font-bold hover:bg-vermilionInk disabled:opacity-60"
              >
                {addingVersion ? "Ajout en cours…" : "Ajouter la version"}
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  );
}
