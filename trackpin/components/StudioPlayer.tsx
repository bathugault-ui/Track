"use client";

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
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
  Send,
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
  Reply,
  BadgeCheck,
  CornerDownRight,
  ZoomIn,
  ZoomOut,
  X,
  ListMusic,
  Zap,
  ClipboardCheck,
  Flame,
  ArrowLeftRight,
  Trash2,
  Maximize2,
  Car,
  ChevronRight,
} from "lucide-react";
import FullPlayer, { type PinDraft } from "@/components/FullPlayer";
import { PickPin } from "@/components/PickPin";
import QuickPin, { type Reaction } from "@/components/QuickPin";
import FixSession from "@/components/FixSession";
import { guessCategory } from "@/lib/guessCategory";

/** Nom du client retenu sur cet appareil. */
const AUTHOR_KEY = "wave-author-name";
import { VoiceClip, VoiceRecorder, type VoiceDraft } from "@/components/VoiceNote";
import { roundBadge, roundInfo } from "@/lib/rounds";
import { CommentCategory, TrackComment, TrackProject, TrackSection } from "@/lib/types";
import { SECTION_PRESETS, addSection, nextSectionLabel, normalizeSections, removeSection, sectionAt } from "@/lib/sections";
import {
  createDemoAudio,
  createDemoWavBlob,
  createWatermarkedWavBlob,
  encodeWavBlob,
  formatBarsBeats,
  formatTimecode,
  generateDeterministicPeaks,
  isLowResPeaks,
  peaksFromUrl,
} from "@/lib/audioUtils";
import { downloadMidiMarkers } from "@/lib/midiExport";
import Dialog from "@/components/Dialog";
import { CARD_PAYMENTS } from "@/lib/paymentMode";
import { useTheme } from "@/components/ThemeToggle";
import { SOLO_EVENT, announceSolo } from "@/components/ReferencePanel";
import { EqBars } from "@/components/Motion";
import { flyPaperPlane, launchConfetti, prefersReducedMotion } from "@/lib/celebrate";
import { uploadLabel, type PreparedUpload, type UploadState } from "@/lib/audioUpload";
import CarMode, { type CarHandle } from "@/components/CarMode";

interface StudioPlayerProps {
  project: TrackProject;
  mode: "creator" | "client";
  onAddComment: (comment: Omit<TrackComment, "id">) => Promise<void>;
  /** Envoie une note vocale et renvoie son chemin (ou une URL locale en démo). Absent : pas de vocal. */
  onUploadVoice?: (blob: Blob, durationSec: number) => Promise<string>;
  /** Démo : propose un enregistrement simulé si le micro est inaccessible (aperçu). */
  voiceDemo?: boolean;
  /** Client : signale au studio qu'il a fini ses retours sur la dernière version. */
  onSendFeedback?: () => Promise<void>;
  /** Studio : change le nombre de tours de révision inclus (null = sans limite). */
  onUpdateRounds?: (rounds: number | null) => Promise<void>;
  /** Studio : enregistre la structure du morceau (Intro, Couplet 1, Refrain 1…). */
  onUpdateSections?: (sections: TrackSection[]) => Promise<void>;
  /** Studio : coche une note « corrigée dans ma session » ; elle passera en « Corrigé » à l'envoi de la prochaine version. */
  onToggleFixReady?: (commentId: string, ready: boolean) => Promise<void>;
  /** Créateur : marque une note corrigée (dans une version précise) ou la rouvre. */
  onToggleResolve?: (commentId: string, resolved: boolean, fixedInVersion?: string | null) => Promise<void>;
  /** Client : valide la version finale (nom + version exacte). */
  onApprove?: (name: string, versionLabel: string) => Promise<void>;
  /** Créateur : efface la validation pour la rouvrir. */
  onReopenApproval?: () => Promise<void>;
  onUnlockPayment?: () => Promise<void>;
  /** Studio : a reçu l'argent hors de .wave (virement, PayPal…) et débloque le master. */
  onMarkPaid?: () => Promise<void>;
  /** Client : prévient le studio qu'il a réglé (règlement direct). */
  onDeclarePaid?: () => Promise<void>;
  /** Client : a déjà prévenu le studio. */
  declaredPaid?: boolean;
  /** Coordonnées de paiement du studio (règlement direct). */
  paymentInfo?: string | null;
  /** Studio : ouvrir les réglages pour saisir ses coordonnées de paiement. */
  onEditPaymentInfo?: () => void;
  /** Paiement par carte ouvert (sinon règlement direct). */
  cardPayments?: boolean;
  /** Client : « Déjà réglé ? » — le serveur vérifie le paiement auprès de Stripe. */
  onCheckPayment?: () => Promise<boolean>;
  /** Créateur : régénère l'écoute protégée de toutes les versions avec un nouvel intervalle de bip. */
  /** Copie d'écoute du client : bip activé ou non, et intervalle du bip. */
  onRegeneratePreview?: (intervalSec: number, beep: boolean) => Promise<void>;
  /** Créateur : ajoute une version (V2, V3…) à partir d'un fichier WAV ou MP3. */
  onAddVersion?: (label: string, file: File, onProgress?: (message: string) => void, studioNote?: string) => Promise<string | void>;
  /** Fichier de version choisi : l'envoi démarre tout de suite (compression + envoi par morceaux). */
  onPickVersionFile?: (file: File | null) => PreparedUpload | null;
  /** Supprime une version et ses fichiers (libère de la place). Refusé pour la dernière ou la version validée. */
  onDeleteVersion?: (versionId: string) => Promise<void>;
  /** Mini-lecteur du studio : accès au son en cours pour continuer l'écoute hors du projet. */
  exposePlayer?: (api: PlayerHandle | null) => void;
  /** Change de valeur pour ouvrir « Ajouter une version » (raccourci du bouton +). */
  versionDialogRequest?: number;
  /** Change de valeur pour ouvrir le lecteur plein écran (ex : toucher le mini-lecteur). */
  fullPlayerRequest?: number;
  /** Bouton flottant « Épingler » (faux quand le projet est caché derrière le tableau de bord). */
  quickPinVisible?: boolean;
  /** Déplace une de ses propres épingles (glisser sur l'onde). Absent : épingles fixes. */
  onMoveComment?: (commentId: string, timestampSec: number, endSec: number | null) => Promise<void>;
  /** Créateur : dépose (ou remplace) le master de livraison. */
  onUploadMaster?: (file: File, onProgress?: (message: string) => void) => Promise<string | void>;
  /** Créateur : change le prix du master (en centimes ; 0 = gratuit). Impossible une fois payé. */
  onUpdatePrice?: (priceCents: number) => Promise<void>;
  /** Créateur : bloc affiché en tête de la colonne latérale (ex : carte « Client »). */
  creatorPanel?: React.ReactNode;
  /** Sous le lecteur, avant les onglets (ex. références du client). */
  belowPlayer?: React.ReactNode;
  /** Dans « Livraison », sous le master (ex. stems). */
  deliveryExtra?: React.ReactNode;
  /** Client : temps d'écoute réelle par case (100 cases par version, en dixièmes de seconde), envoyé par salves. */
  onListenHeat?: (versionLabel: string, buckets: number[]) => void;
  /** Studio : carte d'écoute du client, par version (mêmes cases). */
  listenHeat?: Record<string, number[]>;
  /** Client : appelé une fois par version, après 10 secondes d'écoute réelle (« Vu par le client »). */
  onListened?: (versionLabel: string) => void;
  /** Ouvre un onglet depuis l'extérieur (ex : tâche du tableau de bord) ; « at » distingue deux demandes identiques. */
  requestedTab?: { tab: PlayerTab; at: number };
  /** Créateur : forme d'onde précise recalculée pour une ancienne version, à enregistrer. */
  onPeaksUpgraded?: (versionId: string, peaks: number[]) => void;
  /** Le son ne se charge plus (lien expiré, coupure réseau) : renouveler le lien de cette version. true si c'est fait. */
  onRefreshAudio?: (versionId: string) => Promise<boolean>;
  /** Client : ouvre le mode d'emploi en diaporama. */
  onOpenGuide?: () => void;
  /** En direct : ce que je fais (écoute, note en cours), partagé avec l'autre partie. */
  onLiveActivity?: (a: { activity: "here" | "listening" | "writing-note"; version?: string; at?: number }) => void;
  /** En direct : je tape une note (true) ou j'ai arrêté (false). */
  onNoteTyping?: (on: boolean, at?: number) => void;
  /** En direct : l'autre partie (ex : « Lucas écoute la V2 en ce moment · 1:23 »), avec sa position. */
  livePeer?: { text: string; name: string; at?: number; version?: string; writing?: boolean } | null;
}

/** Onglets sous le lecteur : notes, client (créateur seulement), validation et livraison. */
/** « V2 · Master Final » → « V2 » : assez court pour un bouton. */
const shortLabel = (label: string) => label.split("·")[0].trim() || label;
/** « 0:31 » : temps court pour la liste des notes. */
const clock = (sec: number) => {
  const t = Math.max(0, Math.floor(sec));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
};

export type PlayerTab = "notes" | "client" | "delivery";

const formatSize = (bytes?: number | null) =>
  bytes ? `${(bytes / 1048576).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo` : "";

const formatDay = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long" }) : "";

// Catégories : la couleur n'est jamais la seule information (le libellé est toujours écrit)
const CATEGORY_META: Record<CommentCategory, { label: string; color: string; badge: string }> = {
  mix: { label: "Mix", color: "#FF4D1C", badge: "bg-orange-50 text-orange-800 border-orange-200" },
  vocal: { label: "Voix", color: "#EC4899", badge: "bg-pink-50 text-pink-800 border-pink-200" },
  arrangement: { label: "Instru", color: "#2563EB", badge: "bg-blue-50 text-blue-800 border-blue-200" },
  approved: { label: "À garder", color: "#10B981", badge: "bg-emerald-50 text-emerald-800 border-emerald-200" },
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
      className="flex items-center justify-between gap-3 w-full min-h-[48px] px-3.5 rounded-full bg-surface border border-stone text-left hover:border-stoneStrong transition"
    >
      <span>
        <span className="block text-sm font-semibold text-ink">{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
      <span className={`relative w-11 h-6 rounded-full shrink-0 transition ${checked ? "bg-brandStrong" : "bg-stoneStrong/50"}`}>
        <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-surface shadow transition-transform ${checked ? "translate-x-5" : ""}`} />
      </span>
    </button>
  );
}

/** Commandes du lecteur pour le mini-lecteur (studio). */
export interface PlayerHandle {
  audio: HTMLAudioElement;
  toggle: () => Promise<void>;
  versionLabel: () => string;
}

/** iPhone (iOS 16.4+) : le son de .wave est de la musique, il sort même interrupteur silencieux activé. */
function playbackSession() {
  try {
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session && session.type !== "playback") session.type = "playback";
  } catch {
    /* navigateur sans audioSession */
  }
}

/** Contexte Web Audio en veille (onglet caché, appel, écran verrouillé) : sans lui, le filtre ne laisse rien passer. */
async function wakeAudioContext(ctx: AudioContext | null) {
  if (!ctx || ctx.state === "running" || ctx.state === "closed") return;
  try {
    await ctx.resume();
  } catch {
    /* sera relancé au prochain appui */
  }
}

export default function StudioPlayer({
  project,
  mode,
  onAddComment,
  onUploadVoice,
  voiceDemo = false,
  onSendFeedback,
  onToggleResolve,
  onUpdateSections,
  onToggleFixReady,
  onListenHeat,
  listenHeat,
  onUnlockPayment,
  onMarkPaid,
  onDeclarePaid,
  declaredPaid = false,
  paymentInfo,
  onEditPaymentInfo,
  cardPayments = CARD_PAYMENTS,
  onRegeneratePreview,
  onAddVersion,
  onPickVersionFile,
  onDeleteVersion,
  exposePlayer,
  versionDialogRequest,
  fullPlayerRequest,
  quickPinVisible = true,
  onMoveComment,
  onUploadMaster,
  onUpdatePrice,
  onCheckPayment,
  onApprove,
  onReopenApproval,
  creatorPanel,
  belowPlayer,
  deliveryExtra,
  requestedTab,
  onListened,
  onPeaksUpgraded,
  onRefreshAudio,
  onLiveActivity,
  onNoteTyping,
  livePeer,
}: StudioPlayerProps) {
  const [activeVersionIndex, setActiveVersionIndex] = useState(
    Math.max(0, project.versions.length - 1)
  );
  const currentVersion = project.versions[activeVersionIndex] || project.versions[0];
  // Temps réellement écouté par version (sauts et boucles exclus) : signalé une fois au-delà de 10 s
  const listenRef = useRef<{ label: string; lastT: number; played: Record<string, number>; reported: Set<string> }>({
    label: "",
    lastT: -1,
    played: {},
    reported: new Set(),
  });
  listenRef.current.label = currentVersion?.label || "";
  const onListenedRef = useRef(onListened);
  onListenedRef.current = onListened;
  // Carte d'écoute (client) : secondes réellement écoutées par case, envoyées toutes les 20 s
  const heatRef = useRef<Record<string, Float64Array>>({});
  const onListenHeatRef = useRef(onListenHeat);
  onListenHeatRef.current = onListenHeat;
  const flushHeat = useCallback(() => {
    const send = onListenHeatRef.current;
    if (!send) return;
    for (const [label, arr] of Object.entries(heatRef.current)) {
      const out: number[] = [];
      let total = 0;
      for (let i = 0; i < 100; i++) {
        const whole = Math.floor(arr[i]);
        out.push(whole);
        arr[i] -= whole; // on garde les fractions pour la salve suivante
        total += whole;
      }
      if (total > 0) send(label, out);
    }
  }, []);
  useEffect(() => {
    if (!onListenHeat) return;
    const timer = window.setInterval(flushHeat, 20000);
    const onHide = () => {
      if (document.visibilityState === "hidden") flushHeat();
    };
    window.addEventListener("pagehide", flushHeat);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("pagehide", flushHeat);
      document.removeEventListener("visibilitychange", onHide);
      flushHeat();
    };
  }, [Boolean(onListenHeat), flushHeat]); // eslint-disable-line react-hooks/exhaustive-deps

  // Changement de projet ou nouvelle version : on se place sur la plus récente
  const versionCount = project.versions.length;
  useEffect(() => {
    setActiveVersionIndex(Math.max(0, versionCount - 1));
  }, [project.id, versionCount]);

  // Ajout de version (créateur)
  const [versionDialogOpen, setVersionDialogOpen] = useState(false);
  // Suppression de la version affichée (studio)
  const [deleteVersionOpen, setDeleteVersionOpen] = useState(false);
  const [deletingVersion, setDeletingVersion] = useState(false);
  const [deleteVersionError, setDeleteVersionError] = useState("");
  const closeDeleteVersion = useCallback(() => setDeleteVersionOpen(false), []);
  const [versionLabel, setVersionLabel] = useState("");
  const [versionFile, setVersionFile] = useState<File | null>(null);
  // Mot du studio pour le client, affiché en haut de sa page et repris dans l'e-mail
  const [versionNote, setVersionNote] = useState("");
  const [addingVersion, setAddingVersion] = useState(false);
  // Avancement (ex : compression sans perte) et confirmation visible après l'envoi
  const [uploadStep, setUploadStep] = useState("");
  const [uploadNotice, setUploadNotice] = useState("");
  const [versionError, setVersionError] = useState("");
  // Envoi anticipé du fichier de version (progression affichée sous le fichier)
  const [versionUpload, setVersionUpload] = useState<UploadState | null>(null);
  const pickVersionFile = (file: File | null) => {
    setVersionFile(file);
    setVersionUpload(null);
    const job = onPickVersionFile?.(file) ?? null;
    if (job) job.subscribe(setVersionUpload);
  };
  const openVersionDialog = () => {
    setVersionLabel(`V${versionCount + 1} · `);
    setVersionFile(null);
    setVersionNote("");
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
    const sendButton = (e.currentTarget as HTMLFormElement).querySelector("button[type=submit]");
    setAddingVersion(true);
    setVersionError("");
    try {
      const note = await onAddVersion(label, versionFile, setUploadStep, versionNote.trim() || undefined);
      flyPaperPlane(sendButton);
      setVersionDialogOpen(false);
      setAnnounce(`Version ${label} ajoutée.`);
      if (note) setUploadNotice(`Version ${label} ajoutée.${note}`);
    } catch (err) {
      setVersionError(err instanceof Error ? err.message : "L'ajout de la version a échoué.");
    } finally {
      setAddingVersion(false);
      setUploadStep("");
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
      const note = await onUploadMaster(file, setUploadStep);
      setAnnounce("Master déposé.");
      if (note) setUploadNotice(`Master déposé.${note}`);
    } catch (err) {
      setMasterError(err instanceof Error ? err.message : "L'envoi du master a échoué.");
    } finally {
      setUploadingMaster(false);
      setUploadStep("");
    }
  };

  const [isPlaying, setIsPlaying] = useState(false);
  // Fiabilité du son : chargement en cours, lien renouvelé, ou échec à expliquer
  const [buffering, setBuffering] = useState(false);
  const [audioIssue, setAudioIssue] = useState<null | "retrying" | "failed" | "tap">(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(currentVersion?.duration_seconds || 180);
  const [timeDisplayMode, setTimeDisplayMode] = useState<"time" | "bars">("time");
  const [lufsMatch, setLufsMatch] = useState(true);
  const [bandFilter, setBandFilter] = useState<"full" | "bass" | "mids" | "highs">("full");
  const [toolsOpen, setToolsOpen] = useState(false);
  // Structure du morceau (repères Intro / Couplet / Refrain…)
  const [structureOpen, setStructureOpen] = useState(false);
  // A / B : deux versions comparées au même instant
  const [abPair, setAbPair] = useState<{ a: number; b: number } | null>(null);
  // Tableau des corrections (studio) et « ce qui a changé » (client)
  const [fixOpen, setFixOpen] = useState(true);
  const [sessionOpen, setSessionOpen] = useState(false);
  const [changesAll, setChangesAll] = useState(false);
  const excerptText = (v: string) => (v.length > 60 ? `${v.slice(0, 59)}…` : v);
  const [sectionsLocal, setSectionsLocal] = useState<TrackSection[]>(() => normalizeSections(project.sections));
  useEffect(() => {
    setSectionsLocal(normalizeSections(project.sections));
  }, [project.id, project.sections]);
  const [sectionError, setSectionError] = useState("");
  const [customSection, setCustomSection] = useState("");
  const sections = sectionsLocal;
  const saveSections = async (next: TrackSection[], message: string) => {
    const prev = sectionsLocal;
    setSectionsLocal(next);
    setSectionError("");
    setAnnounce(message);
    try {
      await onUpdateSections?.(next);
    } catch {
      setSectionsLocal(prev);
      setSectionError("La structure n’a pas pu être enregistrée. Réessayez.");
    }
  };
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
  // Note sur une zone : fin du passage (la note couvre draftTime → draftEnd)
  const [draftEnd, setDraftEnd] = useState<number | null>(null);
  // Sous-titres : les notes s'affichent sur l'onde au moment où on les entend
  const [subtitles, setSubtitles] = useState(true);
  useEffect(() => {
    try {
      if (localStorage.getItem("wave-subtitles") === "0") setSubtitles(false);
    } catch {}
  }, []);
  const toggleSubtitles = (v: boolean) => {
    setSubtitles(v);
    try {
      localStorage.setItem("wave-subtitles", v ? "1" : "0");
    } catch {}
  };
  const [authorName, setAuthorName] = useState(mode === "creator" ? "Ingé Son" : "");
  const [nameEditing, setNameEditing] = useState(false);
  const theme = useTheme();
  const [category, setCategory] = useState<CommentCategory>("mix");
  // Sujet deviné d'après le texte, tant qu'on ne l'a pas choisi soi-même
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [categoryGuessed, setCategoryGuessed] = useState(false);
  const changeContent = (text: string) => {
    setContent(text);
    if (categoryTouched) return;
    const g = guessCategory(text);
    if (g) {
      setCategory(g);
      setCategoryGuessed(true);
    } else if (!text.trim()) setCategoryGuessed(false);
  };
  // Nom retenu : le client ne le tape qu'une fois (même s'il revient plus tard)
  useEffect(() => {
    if (mode !== "client" || !authorName.trim()) return;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(AUTHOR_KEY, authorName.trim());
      } catch {
        /* stockage indisponible */
      }
    }, 400);
    return () => clearTimeout(t);
  }, [authorName, mode]);
  const [content, setContent] = useState("");
  // Le formulaire de note reste compact (texte + vocal) tant qu'on n'a pas commencé à écrire
  const [noteOpen, setNoteOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [noteError, setNoteError] = useState("");
  // Le nom pré-rempli suit la vue : « Ingé Son » côté créateur, vide côté client
  useEffect(() => {
    let saved = "";
    if (mode === "client") {
      try {
        saved = localStorage.getItem(AUTHOR_KEY) || "";
      } catch {
        /* stockage indisponible */
      }
    }
    setAuthorName(mode === "creator" ? "Ingé Son" : saved);
  }, [mode]);

  // Écoute protégée (créateur)
  const [intervalDraft, setIntervalDraft] = useState(project.watermark_interval_sec || 15);
  const [regenerating, setRegenerating] = useState(false);
  const [regenError, setRegenError] = useState("");
  const [beepDraft, setBeepDraft] = useState(project.watermark_enabled);
  useEffect(() => {
    setIntervalDraft(project.watermark_interval_sec || 15);
    setBeepDraft(project.watermark_enabled);
  }, [project.id, project.watermark_interval_sec, project.watermark_enabled]);

  // Statut global : le pire statut parmi les versions (échec > en cours > en attente > prête)
  const previewStatus: keyof typeof PREVIEW_STATUS_META = (() => {
    const statuses = project.versions.map((v) => v.preview_status);
    if (statuses.includes("failed")) return "failed";
    if (statuses.includes("processing")) return "processing";
    if (statuses.includes("pending")) return "pending";
    return "ready"; // versions de démo (sans statut) : générées localement, toujours prêtes
  })();
  // Réglage de la copie d'écoute : pour tout projet payant pas encore réglé
  const showRegenerate = Boolean(onRegeneratePreview) && mode === "creator" && project.price_cents > 0 && !project.is_paid;
  const listeningChanged = beepDraft !== project.watermark_enabled || (beepDraft && intervalDraft !== project.watermark_interval_sec);

  const handleRegenerate = async () => {
    if (!onRegeneratePreview) return;
    setRegenError("");
    setRegenerating(true);
    try {
      await onRegeneratePreview(intervalDraft, beepDraft);
    } catch (err) {
      setRegenError(err instanceof Error ? err.message : "La régénération a échoué.");
    } finally {
      setRegenerating(false);
    }
  };

  // Paiement & Téléchargement
  const [processingPay, setProcessingPay] = useState(false);
  const [checkingPay, setCheckingPay] = useState(false);
  const [checkPayResult, setCheckPayResult] = useState("");
  const handleCheckPayment = async () => {
    if (!onCheckPayment) return;
    setCheckingPay(true);
    setCheckPayResult("");
    try {
      const paid = await onCheckPayment();
      setCheckPayResult(paid ? "Paiement retrouvé : le master est débloqué." : "Aucun paiement trouvé pour ce projet pour l’instant. Réessayez dans une minute.");
    } catch {
      setCheckPayResult("La vérification a échoué. Réessayez dans un instant.");
    } finally {
      setCheckingPay(false);
    }
  };
  // Modification du prix (créateur)
  const [editingPrice, setEditingPrice] = useState(false);
  const [priceDraft, setPriceDraft] = useState("");
  const [savingPrice, setSavingPrice] = useState(false);
  const [priceError, setPriceError] = useState("");
  const priceInputId = useId();
  const startPriceEdit = () => {
    setPriceDraft(project.price_cents ? String(project.price_cents / 100).replace(".", ",") : "0");
    setPriceError("");
    setEditingPrice(true);
  };
  const submitPrice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdatePrice) return;
    const raw = priceDraft.trim().replace(/\s/g, "").replace(",", ".");
    const eur = Number(raw);
    if (!raw || !Number.isFinite(eur) || eur < 0 || eur > 10000) {
      setPriceError("Indiquez un prix entre 0 et 10 000 €.");
      return;
    }
    const cents = Math.round(eur * 100);
    if (cents > 0 && cents < 50) {
      setPriceError("Le minimum pour un paiement par carte est de 0,50 €.");
      return;
    }
    setSavingPrice(true);
    setPriceError("");
    try {
      await onUpdatePrice(cents);
      setEditingPrice(false);
    } catch (err) {
      setPriceError(err instanceof Error ? err.message : "L’enregistrement a échoué.");
    } finally {
      setSavingPrice(false);
    }
  };
  const [downloadingMaster, setDownloadingMaster] = useState(false);

  // Refs Audio
  const audioRef = useRef<HTMLAudioElement | null>(null);
  // Une référence démarre : le mix se met en pause
  useEffect(() => {
    const onSolo = (e: Event) => {
      if ((e as CustomEvent).detail !== "main") audioRef.current?.pause();
    };
    window.addEventListener(SOLO_EVENT, onSolo);
    return () => window.removeEventListener(SOLO_EVENT, onSolo);
  }, []);
  // Position à rejoindre dès que la nouvelle version est chargée (« Écouter en V3 »)
  const pendingSeekRef = useRef<number | null>(null);
  // Avant / après d'une note corrigée : boucle autour du passage, bascule de version au même instant
  const [abId, setAbId] = useState<string | null>(null);
  // Notes vocales
  const [voiceDraft, setVoiceDraft] = useState<VoiceDraft | null>(null);
  const [voiceRecording, setVoiceRecording] = useState(false);
  const [replyVoice, setReplyVoice] = useState<VoiceDraft | null>(null);
  const [replyRecording, setReplyRecording] = useState(false);
  const pauseTrack = () => audioRef.current?.pause();
  // Tours de révision
  const rounds = roundInfo(project);
  const [feedbackSending, setFeedbackSending] = useState(false);
  const [feedbackError, setFeedbackError] = useState("");
  const sendFeedback = async () => {
    if (!onSendFeedback) return;
    setFeedbackSending(true);
    setFeedbackError("");
    try {
      await onSendFeedback();
      setAnnounce("Retours envoyés au studio.");
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : "L’envoi n’a pas abouti. Réessayez.");
    } finally {
      setFeedbackSending(false);
    }
  };
  const voiceSrc = (path: string) =>
    /^(blob:|data:|https?:)/.test(path)
      ? path
      : `/api/voice?token=${encodeURIComponent(project.share_token || "")}&path=${encodeURIComponent(path)}`;
  const uploadVoice = async (draft: VoiceDraft | null) => {
    if (!draft || !onUploadVoice) return {};
    const path = await onUploadVoice(draft.blob, draft.duration);
    return { voice_path: path, voice_duration_sec: draft.duration };
  };
  const abRef = useRef<{ a: number; b: number } | null>(null);
  const stopAB = () => {
    abRef.current = null;
    setAbId(null);
  };
  const audioCtxRef = useRef<AudioContext | null>(null);
  const filterNodeRef = useRef<BiquadFilterNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Formes d'onde précises recalculées depuis le son (anciennes versions à 130 barres)
  const [hiResPeaks, setHiResPeaks] = useState<Record<string, number[]>>({});
  // Notes ajoutées pendant la visite : leur repère « tombe » sur la forme d'onde
  const knownNotesRef = useRef<{ project: string; ids: Set<string> } | null>(null);
  if (knownNotesRef.current?.project !== project.id)
    knownNotesRef.current = { project: project.id, ids: new Set(project.comments.map((c) => c.id)) };
  const freshNotes = useMemo(() => {
    const known = knownNotesRef.current!.ids;
    return new Set(project.comments.filter((c) => !c.parent_id && !known.has(c.id)).map((c) => c.id));
  }, [project.comments, project.id]);
  const peaks = useMemo(() => {
    const upgraded = currentVersion?.id ? hiResPeaks[currentVersion.id] : undefined;
    if (upgraded) return upgraded;
    if (currentVersion?.peaks && currentVersion.peaks.length > 0) {
      return currentVersion.peaks;
    }
    return generateDeterministicPeaks(project.title + (currentVersion?.label || "V1"));
  }, [currentVersion, project.title, hiResPeaks]);
  // Zoom de la forme d'onde (×1 à ×8) pour placer une note au dixième de seconde
  const [zoom, setZoom] = useState(1);
  const waveScrollRef = useRef<HTMLDivElement | null>(null);
  const [waveWidth, setWaveWidth] = useState(0);

  const isLocked = project.price_cents > 0 && !project.is_paid;
  // Avant paiement, le client n'entend que la copie d'écoute (jamais l'original), avec ou sans bip
  const listeningCopy = mode === "client" && isLocked;
  const shouldWatermark = listeningCopy && project.watermark_enabled;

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
  const effectiveAudioUrl = listeningCopy
    ? currentVersion?.preview_url || (isRealVersion ? undefined : shouldWatermark ? demoProtectedUrl : demoCleanUrl)
    : currentVersion?.audio_url || (isRealVersion ? undefined : demoCleanUrl);
  const urlFor = (v: (typeof project.versions)[number] | undefined) =>
    listeningCopy
      ? v?.preview_url || (v?.preview_status ? undefined : shouldWatermark ? demoProtectedUrl : demoCleanUrl)
      : v?.audio_url || (v?.preview_status ? undefined : demoCleanUrl);
  // Ancienne version (130 barres) : on recalcule une onde précise depuis le son, une seule fois.
  // Le créateur l'enregistre ; le client la calcule simplement pour lui.
  const upgradingRef = useRef<Set<string>>(new Set());
  const onPeaksUpgradedRef = useRef(onPeaksUpgraded);
  onPeaksUpgradedRef.current = onPeaksUpgraded;
  useEffect(() => {
    const id = currentVersion?.id;
    if (!id || !isRealVersion || !effectiveAudioUrl || !isLowResPeaks(currentVersion?.peaks)) return;
    if (hiResPeaks[id] || upgradingRef.current.has(id)) return;
    upgradingRef.current.add(id);
    peaksFromUrl(effectiveAudioUrl)
      .then((fresh) => {
        if (fresh.length < 500) return;
        setHiResPeaks((prev) => ({ ...prev, [id]: fresh }));
        if (mode === "creator") onPeaksUpgradedRef.current?.(id, fresh);
      })
      .catch(() => null);
  }, [currentVersion?.id, currentVersion?.peaks, isRealVersion, effectiveAudioUrl, hiResPeaks, mode]);

  const audioUnavailableMessage = audioIssue === "retrying"
    ? "Le son se recharge…"
    : audioIssue === "failed"
    ? "Le son n’a pas pu être chargé. Vérifiez votre connexion, puis touchez Lecture."
    : audioIssue === "tap"
    ? "Touchez Lecture pour lancer le son."
    : effectiveAudioUrl
    ? null
    : listeningCopy && currentVersion?.preview_status === "failed"
    ? "La préparation de l'écoute a échoué. Le créateur doit renvoyer le fichier."
    : listeningCopy
    ? "Préparation de l'écoute en cours…"
    : "Chargement de l'écoute…";

  // Initialisation Web Audio (filtre de fréquences), seulement quand on isole une zone.
  // Sur iPhone, le son passé par Web Audio se coupe écran verrouillé : sans filtre, le son
  // sort directement du lecteur et continue en arrière-plan.
  const ensureWebAudio = () => {
    if (!audioRef.current || audioCtxRef.current) return;
    playbackSession();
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

  // Application LUFS Match : gain Web Audio si le filtre est en route, sinon volume du lecteur
  // (qui ne fait que baisser : on aligne alors toutes les versions sur la plus douce)
  const quietestLufs = useMemo(
    () => Math.min(-14, ...project.versions.map((v) => v.lufs_integrated || -14)),
    [project.versions]
  );
  useEffect(() => {
    const el = audioRef.current;
    const gain = gainNodeRef.current;
    if (!currentVersion) return;
    const lufs = currentVersion.lufs_integrated || -14;
    if (gain) {
      if (el) el.volume = 1;
      gain.gain.value = lufsMatch ? Math.pow(10, Math.max(-9, Math.min(6, -14 - lufs)) / 20) : 1;
    } else if (el) {
      el.volume = lufsMatch ? Math.pow(10, Math.max(-9, Math.min(0, quietestLufs - lufs)) / 20) : 1;
    }
  }, [lufsMatch, currentVersion, bandFilter, quietestLufs]);

  // Changement de version sans coupure
  const handleSwitchVersion = (idx: number, keepAB = false) => {
    if (idx === activeVersionIndex) return;
    if (!keepAB) stopAB();
    const savedTime = audioRef.current?.currentTime || currentTime;
    const wasPlaying = isPlaying;
    // Le même instant dans l'autre version (appliqué dès que son fichier est prêt)
    pendingSeekRef.current = savedTime;
    setActiveVersionIndex(idx);

    requestAnimationFrame(() => {
      if (audioRef.current) {
        audioRef.current.currentTime = savedTime;
        // Même fichier ou déjà chargé : pas d'attente de « loadedmetadata »
        if (audioRef.current.readyState >= 1) pendingSeekRef.current = null;
        if (wasPlaying) {
          audioRef.current.play().catch(() => {});
        }
      }
    });
  };

  // Son qui ne se charge plus (lien expiré après une longue pause, réseau coupé) :
  // on renouvelle le lien de la version et on reprend au même endroit, deux fois au plus.
  const retriesRef = useRef(0);
  const resumeAfterReloadRef = useRef(false);
  const recoverAudio = async (wantPlay: boolean) => {
    const el = audioRef.current;
    const id = currentVersion?.id;
    if (!el || !id || !isRealVersion || !onRefreshAudio || retriesRef.current >= 2) {
      setAudioIssue("failed");
      return;
    }
    retriesRef.current += 1;
    setAudioIssue("retrying");
    pendingSeekRef.current = el.currentTime || currentTime;
    resumeAfterReloadRef.current = wantPlay || !el.paused || isPlaying;
    const ok = await onRefreshAudio(id).catch(() => false);
    if (!ok) setAudioIssue("failed");
  };
  const recoverRef = useRef(recoverAudio);
  recoverRef.current = recoverAudio;

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    const onWaiting = () => setBuffering(true);
    const onReady = () => {
      setBuffering(false);
      if (resumeAfterReloadRef.current) {
        resumeAfterReloadRef.current = false;
        void el.play().catch(() => setAudioIssue("tap"));
      }
      setAudioIssue((v) => (v === "retrying" ? null : v));
    };
    const onPlaying = () => {
      setBuffering(false);
      retriesRef.current = 0;
      setAudioIssue(null);
      // Son passé par le filtre : le contexte Web Audio doit tourner, sinon on n'entend rien
      void wakeAudioContext(audioCtxRef.current);
    };
    const onError = () => {
      setBuffering(false);
      if (!el.getAttribute("src")) return;
      void recoverRef.current(!el.paused);
    };
    el.addEventListener("waiting", onWaiting);
    el.addEventListener("canplay", onReady);
    el.addEventListener("playing", onPlaying);
    el.addEventListener("error", onError);
    return () => {
      el.removeEventListener("waiting", onWaiting);
      el.removeEventListener("canplay", onReady);
      el.removeEventListener("playing", onPlaying);
      el.removeEventListener("error", onError);
    };
  }, []);

  // Nouvelle version ou nouveau lien : on repart sans erreur affichée
  useEffect(() => {
    setAudioIssue((v) => (v === "retrying" ? v : null));
    setBuffering(false);
  }, [effectiveAudioUrl]);
  useEffect(() => {
    retriesRef.current = 0;
  }, [currentVersion?.id]);

  // Retour sur l'onglet ou l'app : un contexte Web Audio mis en veille par le téléphone est relancé
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void wakeAudioContext(audioCtxRef.current);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el || !effectiveAudioUrl) return;
    playbackSession();
    if (bandFilter !== "full") ensureWebAudio();
    await wakeAudioContext(audioCtxRef.current);
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
      return;
    }
    // Échec précédent : on repart d'un chargement propre
    if (audioIssue === "failed" || el.error) {
      setAudioIssue(null);
      retriesRef.current = 0;
      const t = el.currentTime;
      el.load();
      pendingSeekRef.current = t;
    }
    try {
      await el.play();
      setAudioIssue(null);
      setIsPlaying(true);
      setHasListened(true);
    } catch (err) {
      const name = err instanceof DOMException ? err.name : "";
      // Navigateur qui exige un geste (lecture lancée hors d'un appui) : il suffit de retoucher Lecture
      if (name === "NotAllowedError") setAudioIssue("tap");
      else if (name !== "AbortError") void recoverAudio(true);
      setIsPlaying(false);
    }
  };

  // Mini-lecteur : il pilote ce lecteur (même son, mêmes réglages) quand on quitte le projet
  const toggleRef = useRef(togglePlay);
  toggleRef.current = togglePlay;
  const versionLabelRef = useRef("");
  versionLabelRef.current = currentVersion?.label || "";
  useEffect(() => {
    const audio = audioRef.current;
    if (!exposePlayer || !audio) return;
    exposePlayer({ audio, toggle: () => toggleRef.current(), versionLabel: () => versionLabelRef.current });
    return () => exposePlayer(null);
  }, [exposePlayer]);
  // Raccourci « Nouvelle version » du bouton + (barre du bas)
  const versionRequestRef = useRef(0);
  useEffect(() => {
    if (!versionDialogRequest || versionDialogRequest === versionRequestRef.current) return;
    versionRequestRef.current = versionDialogRequest;
    if (mode === "creator" && onAddVersion) openVersionDialog();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [versionDialogRequest]);

  // Lecteur plein écran : écouter en grand et épingler sans couper la musique
  const [fullOpen, setFullOpen] = useState(false);
  // Test voiture : écran de conduite, la touche « suivant » marque un moment
  const [carOpen, setCarOpen] = useState(false);
  const carRef = useRef<CarHandle | null>(null);
  const fullRequestRef = useRef(0);
  useEffect(() => {
    if (!fullPlayerRequest || fullPlayerRequest === fullRequestRef.current) return;
    fullRequestRef.current = fullPlayerRequest;
    setFullOpen(true);
  }, [fullPlayerRequest]);

  const seekTo = (sec: number, pinNote = false) => {
    const target = Math.max(0, Math.min(duration, Number(sec.toFixed(1))));
    if (audioRef.current) audioRef.current.currentTime = target;
    setCurrentTime(target);
    if (pinNote) {
      setDraftTime(target);
      setDraftEnd(null);
      stopAB();
    }
  };

  // Forme d'onde utilisable au clavier : flèches ±5 s, Début/Fin, Espace = lecture
  const handleWaveformKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const steps: Record<string, number> = { ArrowLeft: -5, ArrowRight: 5, ArrowDown: -5, ArrowUp: 5, PageDown: -15, PageUp: 15 };
    if (e.key in steps) {
      e.preventDefault();
      const fine = e.altKey ? 0.02 : e.shiftKey ? 0.2 : 1;
      seekTo(currentTime + steps[e.key] * fine, true);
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

      const L = listenRef.current;
      const delta = t - L.lastT;
      if (!el.paused && L.lastT >= 0 && delta > 0 && delta < 1.5 && L.label) {
        L.played[L.label] = (L.played[L.label] || 0) + delta;
        if (L.played[L.label] >= 10 && !L.reported.has(L.label)) {
          L.reported.add(L.label);
          onListenedRef.current?.(L.label);
        }
        if (onListenHeatRef.current && el.duration && isFinite(el.duration)) {
          const arr = (heatRef.current[L.label] ||= new Float64Array(100));
          arr[Math.min(99, Math.max(0, Math.floor((L.lastT / el.duration) * 100)))] += delta * 10;
        }
      }
      L.lastT = t;

      if (loopEnabled && t >= loopB) {
        el.currentTime = loopA;
      }
      const ab = abRef.current;
      if (ab && !el.paused) {
        if (t >= ab.b) el.currentTime = ab.a;
        else if (t < ab.a - 1.5) {
          abRef.current = null;
          setAbId(null);
        }
      }

    };

    const onLoadedMetadata = () => {
      if (pendingSeekRef.current !== null) {
        el.currentTime = pendingSeekRef.current;
        pendingSeekRef.current = null;
      }
      if (el.duration && isFinite(el.duration)) {
        setDuration(el.duration);
        // Boucle par défaut : du quart aux trois cinquièmes du morceau (A toujours avant B),
        // sauf si un passage est déjà en boucle (changement de version)
        if (!loopEnabled) {
          setLoopA(Number((el.duration * 0.25).toFixed(1)));
          setLoopB(Number((el.duration * 0.6).toFixed(1)));
        }
      }
    };

    // L'état du bouton suit le lecteur réel (changement de source, fin de piste...)
    const onEnded = () => {
      setIsPlaying(false);
      flushHeat();
    };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => {
      setIsPlaying(false);
      flushHeat();
    };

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

  // Largeur visible de la forme d'onde (suit la rotation du téléphone et le redimensionnement)
  useEffect(() => {
    const el = waveScrollRef.current;
    if (!el) return;
    const update = () => setWaveWidth(el.clientWidth);
    update();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    ro?.observe(el);
    window.addEventListener("resize", update);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);

  // Enveloppe lissée (corps du son, proche du niveau moyen), calculée une fois par version
  const waveBody = useMemo(() => {
    const n = peaks.length;
    const k = Math.max(1, Math.round(n / 300));
    const out = new Float32Array(n);
    let sum = 0;
    for (let i = 0; i < Math.min(n, k); i++) sum += peaks[i];
    for (let i = 0; i < n; i++) {
      if (i + k < n) sum += peaks[i + k];
      if (i - k - 1 >= 0) sum -= peaks[i - k - 1];
      const count = Math.min(n - 1, i + k) - Math.max(0, i - k) + 1;
      out[i] = (sum / count) * 0.78;
    }
    return out;
  }, [peaks]);

  // Dessin de la forme d'onde au pixel près : pics (clair) + corps du son (plein), lecture colorée
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    if (!W || !H) return;
    // Les navigateurs limitent la taille d'un canevas : on réduit la densité aux forts zooms
    const dpr = Math.min(window.devicePixelRatio || 1, 16000 / W);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const css = getComputedStyle(canvas);
    const brandRgb = (css.getPropertyValue("--brand").trim() || "14 165 233").split(/\s+/).join(", ");
    const idleColor = css.getPropertyValue("--wave-idle").trim() || "#C9C5BD";
    const headColor = css.getPropertyValue("--wave-head").trim() || "#18181B";
    const playedColor = isLocked ? `rgb(${brandRgb})` : "#10B981";

    const n = peaks.length;
    const loudest = peaks.reduce((m, v) => (v > m ? v : m), 0.05);
    const gain = Math.min(1 / loudest, 3); // un mix calme reste lisible
    const labelBand = 14;
    const mid = (H - labelBand) / 2 + 2;
    const amp = mid - 5;
    const cols = Math.max(1, Math.floor(W * dpr));
    const step = W / cols;
    const outer = new Float32Array(cols);
    const inner = new Float32Array(cols);
    for (let c = 0; c < cols; c++) {
      const a = (c / cols) * n;
      const b = ((c + 1) / cols) * n;
      if (b - a >= 1) {
        let mo = 0;
        let mi = 0;
        for (let i = Math.floor(a); i < Math.min(n, Math.ceil(b)); i++) {
          if (peaks[i] > mo) mo = peaks[i];
          if (waveBody[i] > mi) mi = waveBody[i];
        }
        outer[c] = mo;
        inner[c] = mi;
      } else {
        const x = Math.min(n - 1, Math.max(0, (a + b) / 2 - 0.5));
        const i0 = Math.floor(x);
        const i1 = Math.min(n - 1, i0 + 1);
        const t = x - i0;
        outer[c] = peaks[i0] * (1 - t) + peaks[i1] * t;
        inner[c] = waveBody[i0] * (1 - t) + waveBody[i1] * t;
      }
      outer[c] = Math.min(1, outer[c] * gain);
      inner[c] = Math.min(outer[c], inner[c] * gain);
    }
    const shape = (arr: Float32Array) => {
      ctx.beginPath();
      ctx.moveTo(0, mid);
      for (let c = 0; c < cols; c++) ctx.lineTo(c * step, mid - Math.max(0.6, arr[c] * amp));
      ctx.lineTo(W, mid);
      for (let c = cols - 1; c >= 0; c--) ctx.lineTo(c * step, mid + Math.max(0.6, arr[c] * amp));
      ctx.closePath();
      ctx.fill();
    };
    const paint = (color: string) => {
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.5;
      shape(outer);
      ctx.globalAlpha = 1;
      shape(inner);
    };

    // Zone boucle A-B
    if (loopEnabled && duration > 0) {
      const xA = (loopA / duration) * W;
      const xB = (loopB / duration) * W;
      ctx.fillStyle = `rgba(${brandRgb}, 0.12)`;
      ctx.fillRect(xA, 0, Math.max(4, xB - xA), H);
    }

    const progressRatio = duration > 0 ? Math.min(1, currentTime / duration) : 0;
    const playX = progressRatio * W;
    paint(idleColor);
    if (playX > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, playX, H);
      ctx.clip();
      paint(playedColor);
      // Reflet lumineux qui suit la tête de lecture
      const glowW = Math.min(playX, 90);
      const glow = ctx.createLinearGradient(playX - glowW, 0, playX, 0);
      glow.addColorStop(0, "rgba(255, 255, 255, 0)");
      glow.addColorStop(1, theme === "dark" ? "rgba(255, 255, 255, 0.4)" : "rgba(255, 255, 255, 0.55)");
      ctx.beginPath();
      ctx.rect(playX - glowW, 0, glowW, H);
      ctx.clip();
      ctx.fillStyle = glow;
      ctx.globalAlpha = 1;
      shape(inner);
      ctx.restore();
    }

    // Graduations du temps (plus fines quand on zoome)
    if (duration > 0) {
      const pxPerSec = W / duration;
      const tick = [1, 2, 5, 10, 15, 30, 60, 120].find((t) => t * pxPerSec >= 56) || 300;
      ctx.fillStyle = headColor;
      ctx.font = "600 10px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.textBaseline = "bottom";
      for (let t = tick; t < duration; t += tick) {
        const x = t * pxPerSec;
        ctx.globalAlpha = 0.3;
        ctx.fillRect(x, H - labelBand + 1, 1, 4);
        ctx.globalAlpha = 0.6;
        ctx.fillText(`${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`, x + 3, H - 1);
      }
      ctx.globalAlpha = 1;
    }

    // Tête de lecture
    ctx.fillStyle = headColor;
    ctx.fillRect(Math.min(W - 2, Math.max(0, playX - 1)), 2, 2, H - 4);
  }, [peaks, waveBody, currentTime, duration, isLocked, loopEnabled, loopA, loopB, project.studio?.accent, theme, zoom, waveWidth]);

  // La forme d'onde se dessine de gauche à droite à l'arrivée d'un morceau ou d'une version
  const revealedRef = useRef<string | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const key = currentVersion?.id || (peaks.length ? "peaks" : null);
    if (!canvas || !key || revealedRef.current === key || !canvas.animate || prefersReducedMotion()) return;
    revealedRef.current = key;
    canvas.animate([{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }], {
      duration: 650,
      easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
    });
  }, [currentVersion?.id, peaks.length]);

  // Zoom : la tête de lecture reste visible pendant l'écoute
  useEffect(() => {
    const el = waveScrollRef.current;
    if (!el || zoom === 1 || duration <= 0) return;
    const x = (currentTime / duration) * el.scrollWidth;
    const view = el.clientWidth;
    if (x < el.scrollLeft + view * 0.05 || x > el.scrollLeft + view * 0.85) {
      el.scrollTo({ left: Math.max(0, x - view * 0.25), behavior: isPlaying ? "smooth" : "auto" });
    }
  }, [currentTime, duration, zoom, isPlaying]);

  const changeZoom = (next: number) => {
    const z = Math.min(8, Math.max(1, next));
    setZoom(z);
    // Centre la vue sur la tête de lecture
    requestAnimationFrame(() => {
      const el = waveScrollRef.current;
      if (!el || duration <= 0) return;
      const x = (currentTime / duration) * el.scrollWidth;
      el.scrollLeft = Math.max(0, x - el.clientWidth / 2);
    });
  };

  // En direct : partage de mon activité (position arrondie à 3 s pendant l'écoute)
  const onLiveActivityRef = useRef(onLiveActivity);
  onLiveActivityRef.current = onLiveActivity;
  const writingNote = noteOpen && Boolean(content.trim() || voiceRecording);
  const liveAt = writingNote ? Math.round(draftTime ?? currentTime) : isPlaying ? Math.floor(currentTime / 3) * 3 : Math.round(currentTime);
  useEffect(() => {
    onLiveActivityRef.current?.({
      activity: writingNote ? "writing-note" : isPlaying ? "listening" : "here",
      version: currentVersion?.label,
      at: liveAt,
    });
  }, [writingNote, isPlaying, liveAt, currentVersion?.label]);
  const onNoteTypingRef = useRef(onNoteTyping);
  onNoteTypingRef.current = onNoteTyping;
  useEffect(() => {
    onNoteTypingRef.current?.(Boolean(content.trim()), draftTime ?? undefined);
  }, [content, draftTime]);

  /*
   * Glisser sur l'onde (doigt ou souris) :
   * - un appui place la tête de lecture à cet endroit ;
   * - glisser déplace la position en suivant le doigt ;
   * - éloigner le doigt de l'onde (vers le haut ou le bas) ralentit le déplacement :
   *   ×1/4 puis ×1/10, pour se placer au dixième de seconde près.
   */
  const scrubRef = useRef<{
    id: number;
    startX: number;
    startY: number;
    lastX: number;
    t: number;
    origT: number;
    moved: boolean;
    wasPlaying: boolean;
    /** Appui long : on sélectionne un passage à mettre en boucle (et à noter) */
    select: boolean;
    anchor: number;
    timer: number | null;
  } | null>(null);
  // Une fois le glisser lancé, la page ne défile plus sous le doigt (même en descendant pour le mode précis)
  const waveTouchRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = waveTouchRef.current;
    if (!el) return;
    const block = (e: TouchEvent) => {
      if ((scrubRef.current?.moved || scrubRef.current?.select) && e.cancelable) e.preventDefault();
    };
    el.addEventListener("touchmove", block, { passive: false });
    return () => el.removeEventListener("touchmove", block);
  }, []);
  const [scrub, setScrub] = useState<{ t: number; fine: number; range?: [number, number] } | null>(null);
  const scrubFrame = useRef<number | null>(null);

  const applyScrub = (t: number) => {
    setCurrentTime(t);
    if (scrubFrame.current !== null) return;
    scrubFrame.current = requestAnimationFrame(() => {
      scrubFrame.current = null;
      if (audioRef.current && scrubRef.current) audioRef.current.currentTime = scrubRef.current.t;
    });
  };

  const onWavePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (duration <= 0 || (e.pointerType === "mouse" && e.button !== 0)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const t = Math.max(0, Math.min(duration, ((e.clientX - rect.left) / rect.width) * duration));
    const el = audioRef.current;
    const wasPlaying = Boolean(el && !el.paused);
    if (wasPlaying) el!.pause();
    const st = { id: e.pointerId, startX: e.clientX, startY: e.clientY, lastX: e.clientX, t, origT: currentTime, moved: false, wasPlaying, select: false, anchor: t, timer: null as number | null };
    scrubRef.current = st;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setScrub({ t, fine: 1 });
    applyScrub(t);
    // Appui long sans bouger : sélection d'un passage
    st.timer = window.setTimeout(() => {
      st.timer = null;
      if (scrubRef.current !== st || st.moved) return;
      st.select = true;
      st.anchor = Number(st.t.toFixed(1));
      st.t = st.anchor;
      try {
        navigator.vibrate?.(15);
      } catch {}
      setLoopA(st.anchor);
      setLoopB(Math.min(duration, st.anchor + 0.5));
      setLoopEnabled(true);
      setScrub({ t: st.anchor, fine: 1, range: [st.anchor, st.anchor] });
    }, 450);
  };

  const clearPressTimer = (st: { timer: number | null }) => {
    if (st.timer !== null) {
      window.clearTimeout(st.timer);
      st.timer = null;
    }
  };

  const onWavePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = scrubRef.current;
    if (!st || st.id !== e.pointerId) return;
    if (st.select) {
      // Sélection : le passage suit le doigt, de l'appui jusqu'à la position actuelle
      const rect = e.currentTarget.getBoundingClientRect();
      st.t = Math.max(0, Math.min(duration, ((e.clientX - rect.left) / (rect.width || 1)) * duration));
      st.lastX = e.clientX;
      const a = Number(Math.min(st.anchor, st.t).toFixed(1));
      const b = Number(Math.max(st.anchor, st.t).toFixed(1));
      setLoopA(a);
      setLoopB(Math.max(b, Math.min(duration, a + 0.5)));
      setScrub({ t: st.t, fine: 1, range: [a, b] });
      return;
    }
    const dx = e.clientX - st.lastX;
    st.lastX = e.clientX;
    if (!st.moved) {
      const mx = Math.abs(e.clientX - st.startX);
      const my = Math.abs(e.clientY - st.startY);
      if (mx < 4 && my < 4) return;
      // Geste surtout vertical au départ : c'est un défilement de la page, pas un glisser
      if (e.pointerType === "touch" && my > mx) return;
    }
    st.moved = true;
    clearPressTimer(st);
    const away = Math.abs(e.clientY - st.startY);
    const fine = away > 110 ? 0.1 : away > 50 ? 0.25 : 1;
    const width = e.currentTarget.getBoundingClientRect().width || 1;
    st.t = Math.max(0, Math.min(duration, st.t + (dx / width) * duration * fine));
    setScrub({ t: st.t, fine });
    applyScrub(st.t);
  };

  const endScrub = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    const st = scrubRef.current;
    if (!st || st.id !== e.pointerId) return;
    scrubRef.current = null;
    clearPressTimer(st);
    setScrub(null);
    if (st.select) {
      // Passage choisi : il passe en boucle et la note portera sur toute la zone
      let a = Number(Math.min(st.anchor, st.t).toFixed(1));
      let b = Number(Math.max(st.anchor, st.t).toFixed(1));
      if (b - a < 0.5) {
        // Appui long sans glisser : 4 secondes à partir du doigt
        b = Math.min(duration, a + 4);
        if (b - a < 0.5) a = Math.max(0, b - 4);
      }
      a = Number(a.toFixed(1));
      b = Number(b.toFixed(1));
      setLoopA(a);
      setLoopB(b);
      setLoopEnabled(true);
      seekTo(a);
      stopAB();
      setDraftTime(a);
      setDraftEnd(b);
      setAnnounce(`Passage de ${formatTimecode(a)} à ${formatTimecode(b)} en boucle. Écrivez une note pour toute la zone.`);
      if (st.wasPlaying) void audioRef.current?.play().catch(() => undefined);
      return;
    }
    const target = cancelled && !st.moved ? st.origT : st.t;
    // Toucher en dehors du passage en boucle : la boucle s'arrête
    if (loopEnabled && !cancelled && (target < loopA - 0.05 || target > loopB + 0.05)) {
      setLoopEnabled(false);
      setDraftEnd(null);
    }
    // Défilement de la page commencé sur l'onde : on ne bouge pas la lecture
    seekTo(target, !cancelled);
    if (st.wasPlaying) void audioRef.current?.play().catch(() => undefined);
  };

  const handleCreateComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() && !voiceDraft) return;
    setSubmitting(true);
    setNoteError("");
    try {
      const voice = await uploadVoice(voiceDraft);
      await onAddComment({
        project_id: project.id,
        version_label: currentVersion?.label || "V1",
        author_name: authorName.trim() || (mode === "creator" ? "Ingé Son" : "Client"),
        author_role: mode,
        timestamp_sec: draftTime ?? Number(currentTime.toFixed(1)),
        ...(draftTime !== null && draftEnd !== null ? { end_sec: draftEnd } : {}),
        category,
        content: content.trim(),
        resolved: false,
        ...voice,
      });
      try {
        navigator.vibrate?.(12); // petit « clac » de l'épingle (Android)
      } catch {
        /* pas de vibration */
      }
      setContent("");
      setCategoryTouched(false);
      setCategoryGuessed(false);
      setNoteOpen(false);
      setVoiceDraft(null);
      setDraftTime(null);
      setDraftEnd(null);
      if (mode === "client") setClientNoteSent(true);
      setAnnounce(
        draftTime !== null && draftEnd !== null
          ? `Note épinglée de ${formatTimecode(draftTime)} à ${formatTimecode(draftEnd)}.`
          : `Note épinglée à ${formatTimecode(draftTime ?? currentTime)}.`
      );
    } catch (err) {
      setNoteError(err instanceof Error ? err.message : "La note n'a pas pu être enregistrée.");
    } finally {
      setSubmitting(false);
    }
  };

  /** Lecteur plein écran : épingle une note (ou un passage) sans arrêter la musique. */
  const pinFromFull = async (pin: PinDraft) => {
    await onAddComment({
      project_id: project.id,
      version_label: currentVersion?.label || "V1",
      author_name: authorName.trim() || (mode === "creator" ? "Ingé Son" : "Client"),
      author_role: mode,
      timestamp_sec: pin.at,
      ...(pin.end != null && pin.end > pin.at ? { end_sec: pin.end } : {}),
      category: pin.category,
      content: pin.content.trim(),
      resolved: false,
    });
    if (mode === "client") setClientNoteSent(true);
  };

  // Épingler en un geste : réaction, note vocale (maintenir) ou texte
  const quickComment = (at: number) => ({
    project_id: project.id,
    version_label: currentVersion?.label || "V1",
    author_name: authorName.trim() || (mode === "creator" ? "Ingé Son" : "Client"),
    author_role: mode,
    timestamp_sec: at,
    resolved: false,
  });
  const reactPin = async (at: number, r: Reaction) => {
    await onAddComment({ ...quickComment(at), category: r.category, content: `${r.emoji} ${r.label}` });
    if (mode === "client") setClientNoteSent(true);
    setAnnounce(`${r.label} épinglé à ${formatTimecode(at)}.`);
  };
  const voicePin = async (at: number, draft: VoiceDraft) => {
    const voice = await uploadVoice(draft);
    await onAddComment({ ...quickComment(at), category: "mix", content: "", ...voice });
    if (mode === "client") setClientNoteSent(true);
    setAnnounce(`Note vocale épinglée à ${formatTimecode(at)}.`);
  };
  const writePinAt = (at: number) => {
    setDraftTime(at);
    setDraftEnd(null);
    setTab("notes");
    setNoteOpen(true);
    requestAnimationFrame(() => {
      const el = document.getElementById("note-content");
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      el?.focus({ preventScroll: true });
    });
  };
  // Glisser une de ses épingles pour ajuster son instant (un simple toucher écoute la note)
  const canMovePin = (c: TrackComment) => Boolean(onMoveComment) && !c.parent_id && !c.resolved && c.author_role === mode;
  const [pinDrag, setPinDrag] = useState<{ id: string; t: number } | null>(null);
  const pinDragRef = useRef<{ id: string; x0: number; moved: boolean; orig: number; end: number | null; t: number } | null>(null);
  const timeAtX = (clientX: number) => {
    const r = waveTouchRef.current?.getBoundingClientRect();
    if (!r || !r.width || !(duration > 0)) return 0;
    return Number(Math.max(0, Math.min(duration, ((clientX - r.left) / r.width) * duration)).toFixed(1));
  };
  const onPinPointerDown = (e: React.PointerEvent<HTMLElement>, c: TrackComment) => {
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    pinDragRef.current = { id: c.id, x0: e.clientX, moved: false, orig: c.timestamp_sec, end: c.end_sec ?? null, t: c.timestamp_sec };
  };
  const onPinPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const d = pinDragRef.current;
    if (!d) return;
    if (!d.moved && Math.abs(e.clientX - d.x0) < 5) return;
    d.moved = true;
    d.t = timeAtX(e.clientX);
    setPinDrag({ id: d.id, t: d.t });
  };
  const movePin = async (id: string, orig: number, end: number | null, t: number) => {
    if (end != null && duration > 0) t = Math.min(t, Math.max(0, duration - 0.5));
    if (!onMoveComment || Math.abs(t - orig) < 0.05) return;
    const newEnd = end != null ? Number(Math.min(duration, Math.max(t + 0.5, end + (t - orig))).toFixed(1)) : null;
    try {
      await onMoveComment(id, t, newEnd);
      setAnnounce(`Épingle déplacée à ${formatTimecode(t)}.`);
    } catch {
      setAnnounce("L’épingle n’a pas pu être déplacée.");
    }
  };
  const onPinPointerUp = (e: React.PointerEvent<HTMLElement>) => {
    e.stopPropagation();
    const d = pinDragRef.current;
    pinDragRef.current = null;
    setPinDrag(null);
    if (!d) return;
    if (!d.moved) {
      seekTo(d.orig);
      return;
    }
    void movePin(d.id, d.orig, d.end, d.t);
  };

  // Le bouton flottant s'efface pendant la saisie (clavier ouvert)
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const isField = (el: Element | null) =>
      el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !["checkbox", "radio", "button", "range"].includes(el.type));
    const on = () => setTyping(isField(document.activeElement));
    const off = () => setTimeout(on, 0);
    document.addEventListener("focusin", on);
    document.addEventListener("focusout", off);
    return () => {
      document.removeEventListener("focusin", on);
      document.removeEventListener("focusout", off);
    };
  }, []);

  // Écran verrouillé et centre de contrôle du téléphone : titre, version, lecture/pause, ±10 s,
  // version précédente/suivante. Les commandes passent par ce lecteur (mêmes réglages).
  const mediaRef = useRef({ toggle: togglePlay, seek: (_t: number) => {}, switchTo: (_i: number) => {}, index: 0, count: 1, playing: false, time: 0, duration: 0 });
  mediaRef.current = {
    toggle: togglePlay,
    seek: (t: number) => seekTo(t),
    switchTo: (i: number) => handleSwitchVersion(i),
    index: activeVersionIndex,
    count: project.versions.length,
    playing: isPlaying,
    time: currentTime,
    duration,
  };
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator) || typeof MediaMetadata === "undefined") return;
    const ms = navigator.mediaSession;
    const logo = project.studio?.logo_url;
    ms.metadata = new MediaMetadata({
      title: project.title,
      artist: [currentVersion?.label, project.studio?.name].filter(Boolean).join(" · "),
      album: ".wave",
      artwork: logo
        ? [{ src: logo, sizes: "512x512" }]
        : [
            { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
            { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          ],
    });
    const set = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        /* action non prise en charge par ce navigateur */
      }
    };
    const m = () => mediaRef.current;
    set("play", () => void (!m().playing && m().toggle()));
    set("pause", () => void (m().playing && m().toggle()));
    set("seekbackward", (d) => m().seek(Math.max(0, m().time - (d.seekOffset || 10))));
    set("seekforward", (d) => m().seek(Math.min(m().duration, m().time + (d.seekOffset || 10))));
    set("seekto", (d) => d.seekTime != null && m().seek(d.seekTime));
    // En test voiture : « suivant » marque le moment, « précédent » recule de 10 s
    const many = project.versions.length > 1;
    set("previoustrack", many || carOpen ? () => (carRef.current ? carRef.current.back() : m().index > 0 && m().switchTo(m().index - 1)) : null);
    set("nexttrack", many || carOpen ? () => (carRef.current ? carRef.current.mark() : m().index < m().count - 1 && m().switchTo(m().index + 1)) : null);
    return () => {
      (["play", "pause", "seekbackward", "seekforward", "seekto", "previoustrack", "nexttrack"] as MediaSessionAction[]).forEach((a) => set(a, null));
      ms.metadata = null;
    };
  }, [project.title, project.studio?.name, project.studio?.logo_url, currentVersion?.label, project.versions.length, carOpen]);
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    navigator.mediaSession.playbackState = isPlaying ? "playing" : "paused";
  }, [isPlaying]);
  // Barre de progression de l'écran verrouillé : mise à jour à chaque seconde entière
  const positionSec = Math.floor(currentTime);
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator) || !navigator.mediaSession.setPositionState) return;
    if (!(duration > 0)) return;
    try {
      navigator.mediaSession.setPositionState({ duration, position: Math.min(duration, Math.max(0, mediaRef.current.time)), playbackRate: 1 });
    } catch {
      /* valeurs refusées (durée inconnue) */
    }
  }, [positionSec, duration]);

  const [payError, setPayError] = useState("");
  const handlePayNow = async () => {
    if (!onUnlockPayment) return;
    setPayError("");
    setProcessingPay(true);
    try {
      await onUnlockPayment();
    } catch (err) {
      setPayError(
        err instanceof Error && err.message !== "Failed to fetch" && err.message !== "Load failed"
          ? err.message
          : "Connexion impossible. Vérifiez votre réseau puis réessayez."
      );
    } finally {
      setProcessingPay(false);
    }
  };

  const [confirmPaid, setConfirmPaid] = useState(false);
  const [markingPaid, setMarkingPaid] = useState(false);
  const [declaring, setDeclaring] = useState(false);
  const [paidCopied, setPaidCopied] = useState(false);
  const handleMarkPaid = async () => {
    if (!onMarkPaid) return;
    setPayError("");
    setMarkingPaid(true);
    try {
      await onMarkPaid();
      setConfirmPaid(false);
      setAnnounce("Master débloqué : le client est prévenu.");
    } catch (err) {
      setPayError(err instanceof Error ? err.message : "Déblocage impossible. Réessayez.");
    } finally {
      setMarkingPaid(false);
    }
  };
  const handleDeclarePaid = async () => {
    if (!onDeclarePaid) return;
    setPayError("");
    setDeclaring(true);
    try {
      await onDeclarePaid();
    } catch (err) {
      setPayError(err instanceof Error ? err.message : "Envoi impossible. Réessayez.");
    } finally {
      setDeclaring(false);
    }
  };
  const copyPaymentInfo = async () => {
    if (!paymentInfo) return;
    try {
      await navigator.clipboard.writeText(paymentInfo);
      setPaidCopied(true);
      setTimeout(() => setPaidCopied(false), 2000);
    } catch {
      /* copie refusée : le texte reste sélectionnable */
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

  const rootComments = project.comments.filter((c) => !c.parent_id);
  // Tableau des corrections (studio) : notes ouvertes, regroupées par partie du morceau
  const openRoots = rootComments
    .filter((c) => !c.resolved)
    .sort((a, b) => a.timestamp_sec - b.timestamp_sec);
  const fixReadyCount = openRoots.filter((c) => c.fix_ready).length;
  const fixGroups: { key: string; label: string; items: TrackComment[] }[] = [];
  for (const c of openRoots) {
    const sec = sectionAt(sections, c.timestamp_sec);
    const key = sec ? `${sec.t}` : "none";
    let g = fixGroups.find((x) => x.key === key);
    if (!g) {
      g = { key, label: sec ? sec.label : "Sans partie", items: [] };
      fixGroups.push(g);
    }
    g.items.push(c);
  }
  // Ce qui a changé dans la dernière version (client) : notes corrigées dans cette version
  const lastVersion = project.versions[project.versions.length - 1];
  const latestFixes =
    project.versions.length > 1 && lastVersion
      ? rootComments
          .filter((c) => c.resolved && c.fixed_in_version === lastVersion.label && c.version_label !== lastVersion.label && project.versions.some((v) => v.label === c.version_label))
          .sort((a, b) => a.timestamp_sec - b.timestamp_sec)
      : [];
  // Carte d'écoute (studio) : où le client a réécouté, ce qu'il a sauté
  const heat = mode === "creator" && currentVersion ? listenHeat?.[currentVersion.label] : undefined;
  const heatInfo = (() => {
    if (!heat || heat.length !== 100 || duration <= 0) return null;
    const bucket = duration / 100;
    const plays = heat.map((h) => h / 10 / bucket);
    const totalSec = heat.reduce((a, b) => a + b, 0) / 10;
    if (totalSec < Math.min(20, duration * 0.3)) return null;
    const heard = plays.filter((x) => x > 0.05);
    const avg = heard.length ? heard.reduce((a, b) => a + b, 0) / heard.length : 0;
    const max = Math.max(...plays);
    const runs = (test: (x: number) => boolean) => {
      const out: { from: number; to: number; peak: number }[] = [];
      let start = -1;
      for (let i = 0; i <= 100; i++) {
        if (i < 100 && test(plays[i])) {
          if (start < 0) start = i;
        } else if (start >= 0) {
          out.push({ from: start, to: i, peak: Math.max(...plays.slice(start, i)) });
          start = -1;
        }
      }
      return out;
    };
    const hotLimit = Math.max(1.5, avg * 1.4);
    const hot = runs((x) => x >= hotLimit)
      .filter((r) => r.to - r.from >= 2)
      .sort((a, b) => b.peak - a.peak)
      .slice(0, 2);
    const skipped =
      avg >= 0.8
        ? runs((x) => x < 0.15)
            .filter((r) => r.to - r.from >= 4)
            .sort((a, b) => b.to - b.from - (a.to - a.from))
            .slice(0, 1)
        : [];
    const at = (i: number) => Number(((i / 100) * duration).toFixed(1));
    return {
      plays,
      max,
      listens: totalSec / duration,
      hot: hot.map((r) => ({ a: at(r.from), b: at(r.to), times: Math.round(r.peak) })),
      skipped: skipped.map((r) => ({ a: at(r.from), b: at(r.to) })),
    };
  })();
  const shortTime = (t: number) => formatTimecode(t).replace(/^00:/, "0:").replace(/\.\d$/, "");
  const zoneName = (a: number) => sectionAt(sections, a + 0.05)?.label;
  // Sous-titres : notes ouvertes de cette version qu'on entend en ce moment
  const subtitleNotes =
    subtitles && duration > 0
      ? rootComments.filter((c) => {
          if (c.resolved || c.version_label !== currentVersion?.label) return false;
          const end = c.end_sec != null && c.end_sec > c.timestamp_sec ? c.end_sec : c.timestamp_sec + 4;
          return currentTime >= c.timestamp_sec - 0.2 && currentTime <= end;
        })
      : [];
  const repliesByParent = useMemo(() => {
    const map: Record<string, TrackComment[]> = {};
    for (const c of project.comments) {
      if (c.parent_id) (map[c.parent_id] ||= []).push(c);
    }
    for (const k of Object.keys(map)) map[k].sort((a, b) => (a.created_at || "").localeCompare(b.created_at || ""));
    return map;
  }, [project.comments]);
  const openCount = rootComments.filter((c) => !c.resolved).length;

  // Onglets : le client arrive sur les notes, ou directement sur le téléchargement une fois payé
  const defaultTab: PlayerTab = mode === "client" && project.is_paid ? "delivery" : "notes";
  const [tab, setTab] = useState<PlayerTab>(defaultTab);
  useEffect(() => {
    setTab(defaultTab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id, mode]);
  useEffect(() => {
    if (mode === "client" && project.is_paid) setTab("delivery");
  }, [mode, project.is_paid]);
  useEffect(() => {
    if (requestedTab) setTab(requestedTab.tab);
  }, [requestedTab]);
  const resolvedCount = rootComments.length - openCount;
  const visibleComments = rootComments
    .filter((c) => (commentFilter === "all" ? true : commentFilter === "open" ? !c.resolved : c.resolved))
    .sort((a, b) => a.timestamp_sec - b.timestamp_sec);

  // Écouter une note dans une autre version, au même moment
  const listenAt = (versionLabel: string, sec: number) => {
    stopAB();
    const idx = project.versions.findIndex((v) => v.label === versionLabel);
    if (idx < 0 || idx === activeVersionIndex) {
      seekTo(sec);
    } else {
      pendingSeekRef.current = sec;
      setCurrentTime(sec);
      setActiveVersionIndex(idx);
      requestAnimationFrame(() => {
        const el = audioRef.current;
        if (el && el.readyState >= 1 && pendingSeekRef.current !== null) {
          el.currentTime = pendingSeekRef.current;
          pendingSeekRef.current = null;
        }
      });
    }
    setAnnounce(`Écoute de ${versionLabel} à ${formatTimecode(sec)}.`);
    document.getElementById("track-title")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  /** « Noter ce passage » : la note porte sur toute la zone en boucle. */
  const noteZone = () => {
    setDraftTime(Number(loopA.toFixed(1)));
    setDraftEnd(Number(loopB.toFixed(1)));
    setTab("notes");
    setNoteOpen(true);
    requestAnimationFrame(() => {
      const el = document.getElementById("note-content");
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      el?.focus({ preventScroll: true });
    });
  };
  const stopZone = () => {
    setLoopEnabled(false);
    setDraftEnd(null);
    setAnnounce("Boucle arrêtée.");
  };
  /** Écouter une note ; une note sur une zone remet ce passage en boucle. */
  const listenNote = (item: TrackComment, versionLabel: string) => {
    listenAt(versionLabel, item.timestamp_sec);
    if (item.end_sec != null && item.end_sec > item.timestamp_sec) {
      setLoopA(item.timestamp_sec);
      setLoopB(item.end_sec);
      setLoopEnabled(true);
      setAnnounce(`Écoute de ${versionLabel}, de ${formatTimecode(item.timestamp_sec)} à ${formatTimecode(item.end_sec)} en boucle.`);
    }
  };

  /** Passage écouté en avant / après : la zone de la note, sinon 2 s avant à 8 s après. */
  const abRange = (item: TrackComment) =>
    item.end_sec != null && item.end_sec > item.timestamp_sec
      ? { a: Math.max(0, item.timestamp_sec - 0.5), b: item.end_sec + 0.5 }
      : { a: Math.max(0, item.timestamp_sec - 2), b: item.timestamp_sec + 8 };

  /** Avant / après : écoute le passage de la note dans une version, puis bascule sans perdre l'instant. */
  const compareAt = async (item: TrackComment, versionLabel: string) => {
    const idx = project.versions.findIndex((v) => v.label === versionLabel);
    const el = audioRef.current;
    if (idx < 0 || !el) return;
    if (bandFilter !== "full") ensureWebAudio();
    if (audioCtxRef.current?.state === "suspended") await audioCtxRef.current.resume().catch(() => {});
    const side = versionLabel === item.fixed_in_version ? "après" : "avant";
    if (abId === item.id) {
      if (idx === activeVersionIndex) {
        if (el.paused) await el.play().catch(() => {});
        else el.pause();
        return;
      }
      handleSwitchVersion(idx, true);
      requestAnimationFrame(() => audioRef.current?.play().catch(() => {}));
      setAnnounce(`${side === "après" ? "Après" : "Avant"} : ${versionLabel}, même passage.`);
      return;
    }
    const { a, b } = abRange(item);
    abRef.current = { a, b };
    setAbId(item.id);
    setHasListened(true);
    if (idx === activeVersionIndex) {
      el.currentTime = a;
      setCurrentTime(a);
      await el.play().catch(() => {});
    } else {
      pendingSeekRef.current = a;
      setCurrentTime(a);
      setActiveVersionIndex(idx);
      requestAnimationFrame(() => {
        const au = audioRef.current;
        if (!au) return;
        if (au.readyState >= 1 && pendingSeekRef.current !== null) {
          au.currentTime = pendingSeekRef.current;
          pendingSeekRef.current = null;
        }
        au.play().catch(() => {});
      });
    }
    setAnnounce(`${side === "après" ? "Après" : "Avant"} : ${versionLabel} à ${formatTimecode(item.timestamp_sec)}, en boucle.`);
  };

  // Réponses
  const [replyOpenId, setReplyOpenId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [replySending, setReplySending] = useState(false);
  const [replyError, setReplyError] = useState("");
  const openReply = (id: string) => {
    setReplyOpenId(replyOpenId === id ? null : id);
    setReplyText("");
    setReplyVoice(null);
    setReplyError("");
  };
  const sendReply = async (e: React.FormEvent, parent: TrackComment) => {
    e.preventDefault();
    const name = authorName.trim();
    if (!name) {
      setReplyError("Indiquez votre nom.");
      return;
    }
    if (!replyText.trim() && !replyVoice) return;
    setReplySending(true);
    setReplyError("");
    try {
      const voice = await uploadVoice(replyVoice);
      await onAddComment({
        project_id: project.id,
        version_label: parent.version_label,
        author_name: name,
        author_role: mode,
        timestamp_sec: parent.timestamp_sec,
        ...(parent.end_sec != null ? { end_sec: parent.end_sec } : {}),
        category: parent.category,
        content: replyText.trim(),
        resolved: false,
        parent_id: parent.id,
        ...voice,
      });
      setReplyOpenId(null);
      setReplyText("");
      setReplyVoice(null);
      setAnnounce("Réponse envoyée.");
    } catch (err) {
      setReplyError(err instanceof Error ? err.message : "La réponse n'a pas pu être envoyée.");
    } finally {
      setReplySending(false);
    }
  };

  // Réponses rapides du studio : un geste depuis le téléphone
  const QUICK_REPLIES = ["Corrigé dans la prochaine version", "Je regarde ça", "On en parle en session"] as const;
  // Liste des notes compacte : texte long replié sur 2 lignes
  const [expandedNotes, setExpandedNotes] = useState<Set<string>>(() => new Set());
  const [quickSending, setQuickSending] = useState<string | null>(null);
  const sendQuickReply = async (parent: TrackComment, text: string) => {
    setQuickSending(parent.id);
    setReplyError("");
    try {
      await onAddComment({
        project_id: project.id,
        version_label: parent.version_label,
        author_name: authorName.trim() || project.studio?.name || "Studio",
        author_role: mode,
        timestamp_sec: parent.timestamp_sec,
        ...(parent.end_sec != null ? { end_sec: parent.end_sec } : {}),
        category: parent.category,
        content: text,
        resolved: false,
        parent_id: parent.id,
      });
      setAnnounce(`Réponse envoyée : « ${text} ».`);
    } catch {
      setAnnounce("La réponse n’a pas pu être envoyée. Réessayez.");
    } finally {
      setQuickSending(null);
    }
  };

  // Corrigée dans quelle version (créateur)

  // Validation finale
  const isApproved = Boolean(project.approved_at);
  const approvedIdx = project.approved_version ? project.versions.findIndex((v) => v.label === project.approved_version) : -1;
  const newerSinceApproval = isApproved && approvedIdx >= 0 && approvedIdx < project.versions.length - 1;
  // Célébration : confettis quand le mix vient d'être validé ou que le paiement vient d'arriver
  const celebrateRef = useRef({ approved: isApproved, paid: project.is_paid, id: project.id });
  useEffect(() => {
    const prev = celebrateRef.current;
    if (prev.id === project.id && ((!prev.approved && isApproved) || (!prev.paid && project.is_paid))) launchConfetti();
    celebrateRef.current = { approved: isApproved, paid: project.is_paid, id: project.id };
  }, [isApproved, project.is_paid, project.id]);
  const [approveConfirm, setApproveConfirm] = useState(false);
  const [approving, setApproving] = useState(false);
  const [approveError, setApproveError] = useState("");
  const handleApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onApprove || !currentVersion) return;
    if (!authorName.trim()) {
      setApproveError("Indiquez votre nom.");
      return;
    }
    setApproving(true);
    setApproveError("");
    try {
      await onApprove(authorName.trim(), currentVersion.label);
      setApproveConfirm(false);
      setAnnounce(`Mix validé : ${currentVersion.label}.`);
    } catch (err) {
      setApproveError(err instanceof Error ? err.message : "La validation n'a pas pu être enregistrée.");
    } finally {
      setApproving(false);
    }
  };
  const formatStamp = (iso?: string | null) =>
    iso
      ? new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).replace(" ", " ")
      : "";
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
    { done: clientNoteSent, title: "Notez", text: "Touchez la forme d’onde à l’endroit voulu, puis écrivez votre retour." },
    ...(onApprove || isApproved
      ? [{ done: isApproved && !newerSinceApproval, title: "Validez", text: "Quand tout vous convient, validez la version finale." }]
      : []),
    ...(project.price_cents > 0
      ? [{ done: !isLocked, title: "Réglez", text: "Le fichier final sans bip se débloque dès le paiement." }]
      : []),
  ];

  const nextStepIndex = clientSteps.findIndex((st) => !st.done);

  const segBtn = (active: boolean) =>
    `min-h-[44px] px-4 rounded-lg text-sm font-semibold transition ${
      active ? "bg-surface text-ink shadow-sm border border-stone" : "text-muted hover:text-ink"
    }`;


  const tabs: { id: PlayerTab; label: string; badge?: number }[] = [
    { id: "notes", label: "Notes", badge: openCount || undefined },
    ...(mode === "creator" && creatorPanel ? [{ id: "client" as const, label: "Client" }] : []),
    {
      id: "delivery",
      label: mode === "creator" ? "Livraison" : isLocked ? "Valider et payer" : "Valider et télécharger",
    },
  ];
  return (
    <div className="space-y-4 sm:space-y-5">
      {/* crossOrigin requis pour que les filtres Web Audio fonctionnent avec les fichiers Supabase */}
      {/* Pas de commandes natives ni de menu « Enregistrer sous » : le client écoute sans télécharger */}
      <audio
        ref={audioRef}
        src={effectiveAudioUrl}
        preload="metadata"
        crossOrigin="anonymous"
        controlsList="nodownload noplaybackrate"
        onContextMenu={(e) => e.preventDefault()}
        onPlay={() => announceSolo("main")}
      />
      <p className="sr-only" aria-live="polite">{announce}</p>
      <FullPlayer
        open={fullOpen}
        onClose={() => setFullOpen(false)}
        mode={mode}
        title={project.title}
        studioName={project.studio?.name}
        logoUrl={project.studio?.logo_url}
        versions={project.versions.map((v) => ({ id: v.id, label: v.label }))}
        activeIndex={activeVersionIndex}
        onSwitchVersion={(i) => i >= 0 && i < project.versions.length && handleSwitchVersion(i)}
        isPlaying={isPlaying}
        canPlay={Boolean(effectiveAudioUrl)}
        currentTime={currentTime}
        duration={duration}
        onToggle={() => void togglePlay()}
        onSeek={(t) => seekTo(t)}
        peaks={peaks}
        sections={sections}
        notes={rootComments.filter((c) => c.version_label === currentVersion?.label)}
        freshIds={freshNotes}
        categories={CATEGORY_META}
        authorName={authorName}
        onAuthorName={setAuthorName}
        onPin={pinFromFull}
        onReact={reactPin}
        onVoice={onUploadVoice ? voicePin : undefined}
        onPauseTrack={pauseTrack}
        voiceSimulate={voiceDemo}
        canMove={canMovePin}
        onMove={(c, t) => movePin(c.id, c.timestamp_sec, c.end_sec ?? null, t)}
      />
      {carOpen && (
        <CarMode
          title={project.title}
          versionLabel={currentVersion?.label || "V1"}
          artist={[currentVersion?.label, project.studio?.name].filter(Boolean).join(" · ")}
          isPlaying={isPlaying}
          currentTime={currentTime}
          duration={duration}
          sections={sections}
          handleRef={carRef}
          onToggle={() => void togglePlay()}
          onSeek={(t) => seekTo(t)}
          onPause={pauseTrack}
          onReact={reactPin}
          onVoice={onUploadVoice ? voicePin : undefined}
          voiceSimulate={voiceDemo}
          onClose={() => setCarOpen(false)}
        />
      )}
      {quickPinVisible && !fullOpen && !carOpen && !typing && effectiveAudioUrl && duration > 0 && (
        <QuickPin
          variant="floating"
          currentTime={currentTime}
          isPlaying={isPlaying}
          sections={sections}
          onReact={reactPin}
          onVoice={onUploadVoice ? voicePin : undefined}
          onWrite={writePinAt}
          onPauseTrack={pauseTrack}
          simulate={voiceDemo}
          floatingClass={
            mode === "creator"
              ? "bottom-[calc(5.75rem+env(safe-area-inset-bottom))] lg:bottom-6"
              : "bottom-[calc(1.25rem+env(safe-area-inset-bottom))]"
          }
        />
      )}

      {/* Guide client : une seule ligne d'étapes */}
      {mode === "client" && (
        <div>
          <ol className="flex items-center gap-1.5" aria-label="Comment ça marche">
            {clientSteps.map((step, i) => (
              <li key={step.title} className="flex-1 min-w-0">
                <span className={`block h-1 rounded-full ${step.done ? "bg-emerald-500" : i === nextStepIndex ? "bg-brandStrong" : "bg-stone"}`} aria-hidden="true" />
                <span className={`mt-1.5 block text-xs font-semibold truncate ${step.done || i === nextStepIndex ? "text-ink" : "text-muted"}`}>
                  {step.title}
                  {step.done && <span className="sr-only"> (fait)</span>}
                  {i === nextStepIndex && <span className="sr-only"> (étape en cours)</span>}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* Nouvelle version (client) : la plus récente, ajoutée il y a moins de 7 jours */}
      {mode === "client" && newestVersion && !(latestFixes.length > 0 && newestVersion.id === lastVersion?.id) && (
        <div className="flex flex-wrap items-center gap-3 px-4 py-3 rounded-2xl bg-surface border border-stone">
          <Sparkles className="w-5 h-5 shrink-0 text-brandText" aria-hidden="true" />
          <p className="flex-1 min-w-[12rem] text-sm text-ink">
            <span className="block font-semibold">Nouvelle version disponible : {newestVersion.label}</span>
            <span className="text-muted">Ajoutée le {formatDay(newestVersion.created_at)}.</span>
          </p>
          {activeVersionIndex !== project.versions.length - 1 && (
            <button
              type="button"
              onClick={() => handleSwitchVersion(project.versions.length - 1)}
              className="min-h-[44px] px-3 rounded-full border border-stone text-sm font-semibold text-ink hover:border-stoneStrong"
            >
              Écouter cette version
            </button>
          )}
        </div>
      )}

      {/* Ce qui a changé dans la dernière version : chaque correction, avant / après */}
      {mode === "client" && latestFixes.length > 0 && (
        <section aria-labelledby="changes-title" className="px-4 py-4 rounded-2xl bg-surface border border-stone">
          <h2 id="changes-title" className="flex items-center gap-2 text-base font-bold text-ink">
            <CheckCircle2 className="w-5 h-5 text-emeraldDeep" aria-hidden="true" />
            Ce qui a changé dans la {shortLabel(lastVersion!.label)}
          </h2>
          <p className="mt-0.5 text-sm text-muted">
            {latestFixes.length === 1 ? "1 de vos notes a été corrigée." : `${latestFixes.length} de vos notes ont été corrigées.`} Écoutez avant / après au même endroit.
          </p>
          <ul className="mt-3 grid gap-3">
            {latestFixes.slice(0, changesAll ? undefined : 4).map((item) => {
              const sec = sectionAt(sections, item.timestamp_sec);
              return (
                <li key={item.id} className="grid gap-1.5">
                  <p className="text-sm text-ink">
                    <span className="font-mono text-xs font-semibold text-muted tabular-nums">
                      {sec ? `${sec.label} · ` : ""}
                      {formatTimecode(item.timestamp_sec).replace(/^00:/, "0:")}
                    </span>
                    <span className="block line-clamp-2">{item.content || "Note vocale"}</span>
                  </p>
                  <div role="group" aria-label={`Avant / après : ${item.content ? excerptText(item.content) : "note vocale"}`} className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        ["avant", item.version_label],
                        ["après", item.fixed_in_version!],
                      ] as const
                    ).map(([side, label]) => {
                      const on = abId === item.id && currentVersion?.label === label;
                      return (
                        <button
                          key={side}
                          type="button"
                          aria-pressed={on}
                          onClick={() => compareAt(item, label)}
                          className={`flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-xl text-sm font-semibold border transition ${
                            on ? (side === "après" ? "bg-lime text-jet border-lime" : "bg-ink text-onInk border-ink") : "border-stone text-ink hover:border-stoneStrong"
                          }`}
                        >
                          {on && isPlaying ? <Pause className="w-4 h-4" aria-hidden="true" /> : <Play className="w-4 h-4" aria-hidden="true" />}
                          {side === "avant" ? "Avant" : "Après"} <span className="font-normal opacity-80">· {shortLabel(label)}</span>
                        </button>
                      );
                    })}
                  </div>
                </li>
              );
            })}
          </ul>
          {latestFixes.length > 4 && (
            <button
              type="button"
              aria-expanded={changesAll}
              onClick={() => setChangesAll(!changesAll)}
              className="mt-2 min-h-[44px] px-2 -ml-2 rounded-full text-sm font-semibold text-muted hover:text-ink"
            >
              {changesAll ? "Voir moins" : `Voir les ${latestFixes.length} corrections`}
            </button>
          )}
        </section>
      )}

      {/* Lecteur */}
      <section aria-labelledby="track-title" className="bg-surface border border-stone rounded-2xl p-4 sm:p-6">
        <h1 id="track-title" title={project.title} className="font-display uppercase text-3xl sm:text-5xl leading-[0.95] tracking-tight text-ink text-balance line-clamp-2">
          {project.title}
          {isPlaying && <EqBars className="ml-2 align-baseline text-brandText" />}
        </h1>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
          <span className="font-mono">{project.bpm} BPM</span>
          {rounds && (
            <>
              <span aria-hidden="true">·</span>
              <span className={`inline-flex items-center gap-1 ${rounds.exceeded ? "text-amber-900 font-semibold" : ""}`}>
                <Repeat className="w-4 h-4" aria-hidden="true" /> {roundBadge(rounds)}
              </span>
            </>
          )}
          {shouldWatermark && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" /> Écoute protégée
              </span>
            </>
          )}
          {!isLocked && project.price_cents > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-emerald-800 font-medium">
                <Unlock className="w-4 h-4" aria-hidden="true" /> Master débloqué
              </span>
            </>
          )}
        </p>

        {(project.versions.length > 1 || (mode === "creator" && onAddVersion)) && (
          <div role="group" aria-label="Version" className="mt-4 flex max-w-full overflow-x-auto gap-1 -mx-1 px-1">
            {project.versions.map((ver, idx) => (
              <button
                key={ver.id || ver.label}
                type="button"
                aria-pressed={idx === activeVersionIndex}
                onClick={() => handleSwitchVersion(idx)}
                className={`shrink-0 min-h-[40px] px-3.5 rounded-full text-sm font-semibold whitespace-nowrap border transition ${
                  idx === activeVersionIndex ? "bg-ink text-onInk border-ink" : "bg-surface text-ink border-stone hover:border-stoneStrong"
                }`}
              >
                {ver.label}
              </button>
            ))}
            {project.versions.length > 1 && (
              <button
                type="button"
                aria-pressed={Boolean(abPair)}
                aria-controls={abPair ? "ab-panel" : undefined}
                onClick={() => {
                  if (abPair) return setAbPair(null);
                  const cur = activeVersionIndex;
                  setAbPair(cur > 0 ? { a: cur - 1, b: cur } : { a: 0, b: 1 });
                }}
                className={`shrink-0 inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-full text-sm font-semibold border transition ${
                  abPair ? "bg-lime text-jet border-lime" : "bg-surface text-ink border-stone hover:border-stoneStrong"
                }`}
              >
                <ArrowLeftRight className="w-4 h-4" aria-hidden="true" />
                A/B
              </button>
            )}
            {mode === "creator" && onAddVersion && (
              <button
                type="button"
                onClick={openVersionDialog}
                aria-label="Ajouter une version"
                className="shrink-0 inline-flex items-center justify-center min-h-[40px] min-w-[44px] px-3 rounded-full border border-dashed border-stoneStrong text-ink hover:bg-alabaster transition"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            {mode === "creator" && onDeleteVersion && project.versions.length > 1 && currentVersion && (
              <button
                type="button"
                onClick={() => {
                  setDeleteVersionError("");
                  setDeleteVersionOpen(true);
                }}
                aria-label={`Supprimer la version ${currentVersion.label}`}
                title={`Supprimer ${currentVersion.label}`}
                className="shrink-0 inline-flex items-center justify-center min-h-[40px] min-w-[44px] px-3 rounded-full border border-stone text-muted hover:text-vermilionInk hover:border-vermilionDeep transition"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        {abPair && project.versions[abPair.a] && project.versions[abPair.b] && (
          <div id="ab-panel" role="group" aria-label="Comparer deux versions au même instant" className="mt-2 p-2 rounded-2xl bg-alabaster">
            <div className="grid grid-cols-2 gap-1.5">
              {(["A", "B"] as const).map((side) => {
                const idx = side === "A" ? abPair.a : abPair.b;
                const on = activeVersionIndex === idx;
                return (
                  <button
                    key={side}
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      if (!on) {
                        handleSwitchVersion(idx);
                        setAnnounce(`${side} : ${project.versions[idx].label}, même instant.`);
                      }
                    }}
                    className={`flex items-center justify-center gap-2 min-h-[52px] px-3 rounded-xl text-base font-bold border transition ${
                      on ? (side === "A" ? "bg-ink text-onInk border-ink" : "bg-lime text-jet border-lime") : "bg-surface text-ink border-stone hover:border-stoneStrong"
                    }`}
                  >
                    <span className="text-xs font-black opacity-70">{side}</span>
                    <span className="truncate">{shortLabel(project.versions[idx].label)}</span>
                  </button>
                );
              })}
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-xs text-muted">
              {(["a", "b"] as const).map((k) => (
                <label key={k} className="inline-flex items-center gap-1">
                  <span className="font-semibold">{k.toUpperCase()}</span>
                  <select
                    value={abPair[k]}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      const other = k === "a" ? "b" : "a";
                      setAbPair(abPair[other] === v ? { a: abPair.b, b: abPair.a } : { ...abPair, [k]: v });
                    }}
                    className="min-h-[36px] max-w-[9rem] px-2 rounded-lg bg-surface border border-stone text-ink text-xs"
                  >
                    {project.versions.map((v, i) => (
                      <option key={v.id} value={i}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
              <span>Même instant{lufsMatch ? ", volume égalisé" : ""}</span>
            </div>
            {/* L'autre version est préchargée : la bascule est quasi immédiate */}
            {urlFor(project.versions[activeVersionIndex === abPair.a ? abPair.b : abPair.a]) && (
              <audio preload="auto" src={urlFor(project.versions[activeVersionIndex === abPair.a ? abPair.b : abPair.a])} hidden aria-hidden="true" />
            )}
          </div>
        )}

        {uploadNotice && (
          <div role="status" className="mt-3 flex items-start gap-2 pl-3 pr-1 py-1 rounded-xl bg-alabaster text-sm text-ink">
            <CheckCircle2 className="w-4 h-4 mt-2.5 shrink-0 text-emeraldDeep" aria-hidden="true" />
            <p className="flex-1 py-2">{uploadNotice}</p>
            <button
              type="button"
              onClick={() => setUploadNotice("")}
              aria-label="Fermer"
              className="shrink-0 grid place-items-center w-10 h-10 rounded-full text-muted hover:text-ink"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Transport */}
        <div className="mt-5 flex items-center gap-4">
          <button
            type="button"
            onClick={togglePlay}
            disabled={!effectiveAudioUrl}
            aria-label={isPlaying ? "Mettre en pause" : "Lancer la lecture"}
            className={`w-14 h-14 rounded-full bg-brandStrong text-white grid place-items-center hover:bg-brandStrong/90 active:scale-95 disabled:opacity-40 transition shrink-0 ${isPlaying ? "wv-breathe" : ""}`}
          >
            {buffering && isPlaying ? (
              <span className="w-6 h-6 rounded-full border-[3px] border-white/40 border-t-white animate-spin" aria-hidden="true" />
            ) : isPlaying ? (
              <Pause className="w-6 h-6" />
            ) : (
              <Play className="w-6 h-6 ml-0.5" />
            )}
          </button>
          <div className="min-w-0">
            <p className="font-mono text-xl sm:text-2xl font-semibold text-ink tabular-nums">
              {formatPosition(currentTime)}
              <span className="text-muted font-normal text-base"> / {formatPosition(duration)}</span>
              {sectionAt(sections, currentTime) && (
                <span data-testid="current-section" className="ml-2 align-middle inline-block px-2 py-0.5 rounded-md bg-alabaster font-sans text-sm font-semibold text-ink">
                  {sectionAt(sections, currentTime)!.label}
                </span>
              )}
            </p>
            <p className={`text-sm ${audioUnavailableMessage ? "text-vermilionInk font-medium" : "text-muted"}`}>
              {audioUnavailableMessage ||
                "Glissez sur l’onde pour vous déplacer ; appui long puis glisser pour boucler un passage."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setFullOpen(true)}
            data-open-full-player=""
            className="ml-auto self-start shrink-0 inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-full border border-stone bg-surface text-sm font-semibold text-ink hover:border-stoneStrong transition"
          >
            <Maximize2 className="w-4 h-4" aria-hidden="true" />
            <span className="max-sm:sr-only">Plein écran</span>
          </button>
        </div>

        {effectiveAudioUrl && (
          <button
            type="button"
            onClick={() => setCarOpen(true)}
            data-open-car-mode=""
            className="mt-3 w-full flex items-center gap-3 min-h-[56px] px-4 rounded-2xl bg-ink text-onInk text-left hover:opacity-95 transition"
          >
            <Car className="w-6 h-6 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block font-bold">Test voiture</span>
              <span className="block text-sm text-onInk/80">Écoutez au volant, marquez les moments d’une touche</span>
            </span>
            <ChevronRight className="w-5 h-5 shrink-0" aria-hidden="true" />
          </button>
        )}

        {livePeer && (
          <p role="status" className="mt-3 inline-flex items-center gap-2 max-w-full px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-sm font-semibold text-ink">
            <span className="relative flex w-2.5 h-2.5 shrink-0" aria-hidden="true">
              <span className="absolute inset-0 rounded-full bg-emerald-500 motion-safe:animate-ping opacity-60" />
              <span className="relative w-2.5 h-2.5 rounded-full bg-emerald-500" />
            </span>
            <span className="truncate">{livePeer.text}</span>
          </p>
        )}

        {/* Forme d'onde : curseur accessible, zoomable (défilement horizontal) */}
        <div className="relative">
        {scrub && duration > 0 && (() => {
          const el = waveScrollRef.current;
          const full = el ? el.scrollWidth : 1;
          const view = el ? el.clientWidth : 1;
          const x = (scrub.t / duration) * full - (el ? el.scrollLeft : 0);
          const pct = Math.min(92, Math.max(8, (x / view) * 100));
          return (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-11 z-20 -translate-x-1/2 flex flex-col items-center"
              style={{ left: `${pct}%` }}
            >
              <span className="px-2.5 py-1 rounded-lg bg-ink text-onInk font-mono text-sm font-semibold tabular-nums shadow-lg whitespace-nowrap">
                {scrub.range ? (
                  <>
                    <Repeat className="inline w-3.5 h-3.5 mr-1 -mt-0.5 text-pop" aria-hidden="true" />
                    {formatTimecode(scrub.range[0])} → {formatTimecode(scrub.range[1])}
                  </>
                ) : (
                  formatTimecode(scrub.t)
                )}
                {scrub.fine < 1 && <span className="ml-1.5 text-xs font-sans font-bold text-pop">précis ×{scrub.fine === 0.1 ? "10" : "4"}</span>}
              </span>
            </div>
          );
        })()}
        <div
          ref={waveScrollRef}
          role="slider"
          tabIndex={0}
          aria-label="Position de lecture"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
          aria-valuetext={`${formatTimecode(currentTime)} sur ${formatTimecode(duration)}`}
          onKeyDown={handleWaveformKey}
          className="relative mt-4 h-28 sm:h-36 w-full bg-alabaster rounded-xl overflow-x-auto overflow-y-hidden overscroll-x-contain touch-manipulation [scrollbar-width:thin]"
        >
          <div
            ref={waveTouchRef}
            onPointerDown={onWavePointerDown}
            onPointerMove={onWavePointerMove}
            onPointerUp={(e) => endScrub(e)}
            onPointerCancel={(e) => endScrub(e, true)}
            onContextMenu={(e) => e.preventDefault()}
            className="relative h-full cursor-pointer select-none touch-pan-y [-webkit-touch-callout:none]"
            style={{ width: `${zoom * 100}%` }}
          >
            <canvas ref={canvasRef} className="w-full h-full block" aria-hidden="true" />
            {/* En direct : où en est l'autre partie dans le morceau */}
            {livePeer && livePeer.at !== undefined && duration > 0 && (!livePeer.version || livePeer.version === currentVersion?.label) && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-1 z-10 -translate-x-1/2 flex flex-col items-center transition-[left] duration-1000 ease-linear"
                style={{ left: `${Math.min(99, Math.max(1, (livePeer.at / duration) * 100))}%` }}
              >
                <span
                  className={`grid place-items-center w-5 h-5 rounded-full text-[10px] font-bold text-white ring-2 ring-surface ${
                    livePeer.writing ? "bg-[#FF7A45] motion-safe:animate-pulse" : "bg-emerald-500"
                  }`}
                >
                  {(livePeer.name.trim()[0] || "?").toUpperCase()}
                </span>
                <span className={`flex-1 w-0.5 rounded-full ${livePeer.writing ? "bg-[#FF7A45]" : "bg-emerald-500"} opacity-80`} />
              </span>
            )}
            {/* Carte d'écoute du client (studio) : plus c'est vif, plus le passage a été réécouté */}
            {heatInfo && (
              <span aria-hidden="true" data-heat-strip="" className="pointer-events-none absolute inset-x-0 top-0 z-[6] flex h-1.5">
                {heatInfo.plays.map((x, i) => (
                  <span
                    key={i}
                    className="flex-1 h-full"
                    style={{ backgroundColor: "#FF7A45", opacity: x <= 0.05 ? 0 : 0.15 + 0.85 * Math.min(1, x / heatInfo.max) }}
                  />
                ))}
              </span>
            )}
            {/* Structure du morceau : un trait et un nom au début de chaque partie */}
            {duration > 0 &&
              sections.map((sec, i) => {
                const left = (sec.t / duration) * 100;
                const next = sections[i + 1];
                const width = ((next ? next.t : duration) - sec.t) / duration * 100;
                return (
                  <span
                    key={`${sec.t}-${sec.label}`}
                    aria-hidden="true"
                    data-section-marker=""
                    className="pointer-events-none absolute inset-y-0 z-[5] border-l border-ink/30"
                    style={{ left: `${left}%`, width: `${width}%` }}
                  >
                    <span className="absolute left-1 bottom-[18px] max-w-[calc(100%-0.5rem)] truncate px-1.5 py-0.5 rounded bg-surface/85 text-[11px] font-semibold leading-none text-ink">
                      {sec.label}
                    </span>
                  </span>
                );
              })}
            {/* Repères visuels des notes (la liste des notes reste la version accessible) */}
            {project.comments.map((c) => {
              const dragging = pinDrag?.id === c.id;
              const at = dragging ? pinDrag!.t : c.timestamp_sec;
              const leftPct = duration > 0 ? (at / duration) * 100 : 0;
              const meta = CATEGORY_META[c.category] || CATEGORY_META.mix;
              const color = c.resolved ? "#10B981" : meta.color;
              const movable = canMovePin(c);
              const pin = (
                <span
                  aria-hidden="true"
                  data-note-marker=""
                  data-movable={movable ? "" : undefined}
                  style={{ left: `${Math.min(97.5, Math.max(2.5, leftPct))}%` }}
                  onPointerDown={movable ? (e) => onPinPointerDown(e, c) : undefined}
                  onPointerMove={movable ? onPinPointerMove : undefined}
                  onPointerUp={movable ? onPinPointerUp : undefined}
                  onPointerCancel={movable ? () => ((pinDragRef.current = null), setPinDrag(null)) : undefined}
                  className={`absolute -translate-x-1/2 z-10 ${
                    movable ? `-top-1.5 p-2 touch-none cursor-grab active:cursor-grabbing ${dragging ? "z-30 scale-125" : ""}` : "top-0.5 pointer-events-none"
                  } transition-transform`}
                >
                  <PickPin color={color} resolved={c.resolved} fresh={freshNotes.has(c.id)} />
                  {dragging && (
                    <span className="absolute left-1/2 -translate-x-1/2 top-full mt-0.5 px-2 py-0.5 rounded-md bg-ink text-onInk font-mono text-xs font-semibold tabular-nums whitespace-nowrap shadow">
                      {formatTimecode(at).replace(/^00:/, "0:")}
                    </span>
                  )}
                </span>
              );
              if (!c.parent_id && c.end_sec != null && duration > 0 && c.end_sec > c.timestamp_sec) {
                const end = dragging ? Math.min(duration, c.end_sec + (at - c.timestamp_sec)) : c.end_sec;
                const endPct = Math.min(100, (end / duration) * 100);
                return (
                  <React.Fragment key={c.id}>
                    <span
                      aria-hidden="true"
                      data-zone-marker=""
                      style={{ left: `${leftPct}%`, width: `${Math.max(0.5, endPct - leftPct)}%`, backgroundColor: color }}
                      className="pointer-events-none absolute top-[19px] z-[9] h-1 rounded-full opacity-80"
                    />
                    {pin}
                  </React.Fragment>
                );
              }
              return <React.Fragment key={c.id}>{pin}</React.Fragment>;
            })}
          </div>
        </div>
        {/* Sous-titres : la note entendue en ce moment (la liste des notes reste la version accessible) */}
        {subtitleNotes.length > 0 && !scrub && (() => {
          const c = subtitleNotes[0];
          const meta = CATEGORY_META[c.category] || CATEGORY_META.mix;
          return (
            <div
              aria-hidden="true"
              data-testid="note-subtitle"
              className="pointer-events-none absolute inset-x-2 bottom-2 z-20 flex justify-center"
            >
              <p className="max-w-full flex items-center gap-2 px-3 py-1.5 rounded-lg bg-ink/90 text-onInk text-sm shadow-lg">
                <span className="shrink-0 w-2.5 h-2.5 rounded-full" style={{ backgroundColor: meta.color }} />
                <span className="shrink-0 font-semibold">{c.author_name}</span>
                <span className="min-w-0 line-clamp-1">
                  {c.content || (c.voice_path ? `Note vocale${c.voice_duration_sec ? ` (${Math.round(c.voice_duration_sec)} s)` : ""}` : "")}
                </span>
                {subtitleNotes.length > 1 && <span className="shrink-0 font-bold text-pop">+{subtitleNotes.length - 1}</span>}
              </p>
            </div>
          );
        })()}
        </div>

        {/* Passage en boucle : le noter ou l'arrêter */}
        {loopEnabled && duration > 0 && (
          <div className="mt-2 flex items-center gap-2 pl-3 pr-1 py-1 rounded-xl bg-alabaster">
            <Repeat className="w-4 h-4 shrink-0 text-brandText" aria-hidden="true" />
            <p className="min-w-0 flex-1 text-sm text-ink whitespace-nowrap overflow-hidden text-ellipsis">
              <span className="font-semibold max-sm:sr-only">Boucle </span>
              <span className="font-mono font-semibold tabular-nums">
                {formatTimecode(loopA).replace(/^00:/, "0:")} → {formatTimecode(loopB).replace(/^00:/, "0:")}
              </span>
            </p>
            <button
              type="button"
              onClick={noteZone}
              className="shrink-0 inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-full bg-ink text-onInk text-sm font-semibold"
            >
              <MessageSquarePlus className="w-4 h-4" aria-hidden="true" />
              Noter<span className="max-sm:sr-only"> ce passage</span>
            </button>
            <button
              type="button"
              onClick={stopZone}
              aria-label="Arrêter la boucle"
              className="shrink-0 grid place-items-center w-10 h-10 rounded-full text-muted hover:text-ink hover:bg-surface"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Résumé de l'écoute du client (studio) */}
        {heatInfo && currentVersion && (
          <div role="region" aria-labelledby="heat-title" className="mt-2 px-3 py-2.5 rounded-xl bg-alabaster">
            <p id="heat-title" className="flex items-center gap-1.5 text-sm font-semibold text-ink">
              <Flame className="w-4 h-4 text-[#C2410C] dark:text-[#FF7A45]" aria-hidden="true" />
              Écoute du client · {shortLabel(currentVersion.label)}
              <span className="font-normal text-muted">
                · {heatInfo.listens < 1.5 ? "environ 1 écoute" : `environ ${Math.round(heatInfo.listens)} écoutes`}
              </span>
            </p>
            {(heatInfo.hot.length > 0 || heatInfo.skipped.length > 0) && (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {heatInfo.hot.map((h) => (
                  <button
                    key={`h${h.a}`}
                    type="button"
                    onClick={() => {
                      setLoopA(h.a);
                      setLoopB(h.b);
                      setLoopEnabled(true);
                      seekTo(h.a);
                      setAnnounce(`Passage réécouté ${h.times} fois, en boucle.`);
                    }}
                    className="inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-full bg-surface border border-stone text-xs font-semibold text-ink hover:border-stoneStrong"
                  >
                    <Repeat className="w-3.5 h-3.5" aria-hidden="true" />
                    Réécouté {h.times}× : {zoneName(h.a) ? `${zoneName(h.a)} · ` : ""}
                    {shortTime(h.a)}–{shortTime(h.b)}
                  </button>
                ))}
                {heatInfo.skipped.map((h) => (
                  <button
                    key={`s${h.a}`}
                    type="button"
                    onClick={() => seekTo(h.a)}
                    className="inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-full bg-surface border border-dashed border-stoneStrong text-xs font-semibold text-muted hover:text-ink"
                  >
                    Pas écouté : {zoneName(h.a) ? `${zoneName(h.a)} · ` : ""}
                    {shortTime(h.a)}–{shortTime(h.b)}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="mt-2 flex items-center justify-between gap-2">
          {/* Outils studio repliables */}
          <button
            type="button"
            aria-expanded={toolsOpen}
            aria-controls="studio-tools"
            onClick={() => setToolsOpen(!toolsOpen)}
            className="-ml-2 inline-flex items-center gap-1.5 min-h-[44px] px-2 rounded-full text-sm font-semibold text-muted hover:text-ink transition"
          >
            <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
            Outils<span className="max-sm:sr-only"> d’écoute</span>
            <ChevronDown className={`w-4 h-4 transition-transform ${toolsOpen ? "rotate-180" : ""}`} aria-hidden="true" />
          </button>
          {mode === "creator" && onUpdateSections && (
            <button
              type="button"
              aria-expanded={structureOpen}
              aria-controls="structure-panel"
              onClick={() => setStructureOpen(!structureOpen)}
              className="mr-auto inline-flex items-center gap-1.5 min-h-[44px] px-2 rounded-full text-sm font-semibold text-muted hover:text-ink transition"
            >
              <ListMusic className="w-4 h-4" aria-hidden="true" />
              Structure
              {sections.length === 0 && <span className="w-2 h-2 rounded-full bg-brand" aria-hidden="true" />}
            </button>
          )}
          <div role="group" aria-label="Zoom de la forme d’onde" className="flex items-center -mr-2">
            <button
              type="button"
              onClick={() => changeZoom(zoom / 2)}
              disabled={zoom === 1}
              aria-label="Dézoomer la forme d’onde"
              className="grid place-items-center w-11 h-11 rounded-full text-ink hover:bg-alabaster disabled:opacity-30 transition"
            >
              <ZoomOut className="w-5 h-5" aria-hidden="true" />
            </button>
            <span className="w-8 text-center font-mono text-sm font-semibold tabular-nums text-muted" aria-live="polite">
              ×{zoom}
            </span>
            <button
              type="button"
              onClick={() => changeZoom(zoom * 2)}
              disabled={zoom === 8}
              aria-label="Zoomer sur la forme d’onde"
              className="grid place-items-center w-11 h-11 rounded-full text-ink hover:bg-alabaster disabled:opacity-30 transition"
            >
              <ZoomIn className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {structureOpen && mode === "creator" && onUpdateSections && (
          <div id="structure-panel" className="mt-1 p-3 sm:p-4 rounded-xl bg-alabaster">
            <p className="text-sm font-semibold text-ink">Structure du morceau</p>
            <p className="mt-0.5 text-sm text-muted">
              Placez la lecture au début d’une partie, puis touchez son nom. Le client la voit sur l’onde et dans ses notes.
            </p>
            <div role="group" aria-label={`Ajouter une partie à ${formatTimecode(currentTime)}`} className="mt-3 flex flex-wrap gap-1.5">
              {SECTION_PRESETS.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => {
                    const at = Number(currentTime.toFixed(1));
                    const label = nextSectionLabel(sections, name, at);
                    const next = addSection(sections, at, label);
                    void saveSections(next, `${sectionAt(next, at)?.label || label} à ${formatTimecode(at)}.`);
                  }}
                  className="inline-flex items-center gap-1 min-h-[40px] px-3 rounded-full bg-surface border border-stone text-sm font-semibold text-ink hover:border-stoneStrong"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  {name}
                </button>
              ))}
            </div>
            <form
              className="mt-2 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const name = customSection.trim();
                if (!name) return;
                const at = Number(currentTime.toFixed(1));
                void saveSections(addSection(sections, at, name.slice(0, 40)), `${name} à ${formatTimecode(at)}.`);
                setCustomSection("");
              }}
            >
              <label htmlFor="custom-section" className="sr-only">
                Autre partie
              </label>
              <input
                id="custom-section"
                type="text"
                maxLength={40}
                value={customSection}
                onChange={(e) => setCustomSection(e.target.value)}
                placeholder="Autre : Break, Solo…"
                className="min-w-0 flex-1 min-h-[44px] px-3 rounded-xl bg-surface border border-stoneStrong text-ink placeholder:text-muted"
              />
              <button
                type="submit"
                disabled={!customSection.trim()}
                className="shrink-0 min-h-[44px] px-4 rounded-full bg-ink text-onInk text-sm font-semibold disabled:opacity-40"
              >
                Ajouter à {formatTimecode(currentTime).replace(/^00:/, "0:")}
              </button>
            </form>
            {sections.length > 0 && (
              <ul aria-label="Parties du morceau" className="mt-3 grid gap-1">
                {sections.map((sec) => (
                  <li key={`${sec.t}-${sec.label}`} className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => seekTo(sec.t)}
                      aria-label={`Aller à ${sec.label}, ${formatTimecode(sec.t)}`}
                      className="min-h-[40px] px-2 rounded-lg bg-surface font-mono text-sm font-semibold tabular-nums text-ink"
                    >
                      {formatTimecode(sec.t).replace(/^00:/, "0:")}
                    </button>
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{sec.label}</span>
                    <button
                      type="button"
                      onClick={() => void saveSections(removeSection(sections, sec.t), `${sec.label} retiré.`)}
                      aria-label={`Retirer ${sec.label}`}
                      className="grid place-items-center w-10 h-10 rounded-full text-muted hover:text-ink hover:bg-surface"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {sectionError && (
              <p role="alert" className="mt-2 text-sm font-medium text-vermilionInk">
                {sectionError}
              </p>
            )}
          </div>
        )}

        {toolsOpen && (
          <div id="studio-tools" className="mt-1 p-3 sm:p-4 rounded-xl bg-alabaster grid gap-3 sm:grid-cols-2">
            <Switch
              checked={lufsMatch}
              onChange={setLufsMatch}
              label="Volume égalisé (LUFS)"
              hint="Compare les versions au même niveau perçu"
            />
            <Switch
              checked={subtitles}
              onChange={toggleSubtitles}
              label="Sous-titres des notes"
              hint="Les notes s’affichent sur l’onde pendant l’écoute"
            />
            <Switch
              checked={timeDisplayMode === "bars"}
              onChange={(v) => setTimeDisplayMode(v ? "bars" : "time")}
              label="Afficher en mesures"
              hint={`Basé sur ${project.bpm} BPM`}
            />
            <fieldset className="sm:col-span-2">
              <legend className="text-sm font-semibold text-ink mb-1.5">Isoler une zone de fréquences</legend>
              <p className="-mt-1 mb-2 text-xs text-muted">Sur iPhone, une fois une zone isolée, le son s’arrête quand l’écran se verrouille (rechargez la page pour retrouver l’écoute en arrière-plan).</p>
              <div className="flex flex-wrap gap-2">
                {BANDS.map((band) => (
                  <button
                    key={band.id}
                    type="button"
                    aria-pressed={bandFilter === band.id}
                    onClick={() => {
                      if (band.id !== "full") {
                        ensureWebAudio();
                        void audioCtxRef.current?.resume().catch(() => {});
                      }
                      setBandFilter(band.id);
                    }}
                    className={`min-h-[44px] px-4 rounded-full text-sm font-semibold border transition ${
                      bandFilter === band.id ? "bg-ink text-onInk border-ink" : "bg-surface border-stone text-ink hover:border-stoneStrong"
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
                label="Boucle d’un passage"
                hint={`De ${formatTimecode(loopA)} à ${formatTimecode(loopB)}`}
              />
              {loopEnabled && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setLoopA(Math.min(currentTime, loopB - 1))}
                    className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-full bg-surface border border-stone text-sm font-semibold text-ink"
                  >
                    <Repeat className="w-4 h-4" aria-hidden="true" /> Début ici
                  </button>
                  <button
                    type="button"
                    onClick={() => setLoopB(Math.max(currentTime, loopA + 1))}
                    className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-full bg-surface border border-stone text-sm font-semibold text-ink"
                  >
                    <Repeat className="w-4 h-4" aria-hidden="true" /> Fin ici
                  </button>
                </div>
              )}
            </div>
            {mode === "creator" && (
              <button
                type="button"
                onClick={() => downloadMidiMarkers(project.title, project.bpm, project.comments)}
                className="sm:col-span-2 justify-self-start inline-flex items-center gap-2 min-h-[44px] px-4 rounded-full bg-surface border border-stone text-sm font-semibold text-ink hover:border-stoneStrong transition"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                Exporter les notes (.MID)
              </button>
            )}
          </div>
        )}

      </section>

      {belowPlayer}

      {/* Onglets : une seule partie affichée à la fois, pour éviter de longs défilements */}
      <div className="space-y-3">
        <div
          role="tablist"
          aria-label="Parties du projet"
          className="flex w-full sm:w-fit gap-1 p-1 rounded-full bg-surface border border-stone overflow-x-auto"
          onKeyDown={(e) => {
            if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
            const ids = tabs.map((t) => t.id);
            const next = ids[(ids.indexOf(tab) + (e.key === "ArrowRight" ? 1 : ids.length - 1)) % ids.length];
            setTab(next);
            document.getElementById(`tab-${next}`)?.focus();
          }}
        >
          {tabs.map((t) => (
            <button
              key={t.id}
              id={`tab-${t.id}`}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              aria-controls={`panel-${t.id}`}
              tabIndex={tab === t.id ? 0 : -1}
              onClick={() => setTab(t.id)}
              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-full text-sm font-semibold whitespace-nowrap transition ${
                tab === t.id ? "bg-ink text-onInk" : "text-muted hover:text-ink"
              }`}
            >
              {t.label}
              {t.badge ? (
                <span className={`min-w-[22px] h-[22px] px-1.5 rounded-full grid place-items-center text-xs font-bold ${tab === t.id ? "bg-pop text-jet" : "bg-alabaster text-ink"}`}>
                  {t.badge}
                </span>
              ) : null}
            </button>
          ))}
        </div>

        <div role="tabpanel" id="panel-notes" aria-labelledby="tab-notes" hidden={tab !== "notes"}>
        {/* Notes */}
        <section aria-labelledby="notes-title" className="bg-surface border border-stone rounded-2xl p-4 sm:p-6">
      {/* Tableau des corrections : la liste de travail du studio pour la prochaine version */}
      {mode === "creator" && onToggleFixReady && openRoots.length > 0 && (
        <div role="region" aria-labelledby="fix-title" className="pb-5 mb-5 border-b border-stone">
          <div className="flex items-center justify-between gap-2">
            <h2 id="fix-title" className="flex items-center gap-2 text-base font-bold text-ink">
              <ClipboardCheck className="w-5 h-5 text-muted" aria-hidden="true" />À corriger pour la V{versionCount + 1}
            </h2>
            <button
              type="button"
              data-open-session=""
              onClick={() => setSessionOpen(true)}
              className="ml-auto inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-full bg-alabaster hover:bg-stone text-sm font-semibold text-ink"
            >
              <Maximize2 className="w-4 h-4" aria-hidden="true" />
              Mode session
            </button>
            <button
              type="button"
              aria-expanded={fixOpen}
              aria-controls="fix-list"
              onClick={() => setFixOpen(!fixOpen)}
              className="inline-flex items-center gap-1 min-h-[44px] px-2 rounded-full text-sm font-semibold text-muted hover:text-ink"
            >
              <span className="tabular-nums">
                {fixReadyCount}/{openRoots.length}
              </span>
              <span className="sr-only"> corrections prêtes</span>
              <ChevronDown className={`w-4 h-4 transition-transform ${fixOpen ? "rotate-180" : ""}`} aria-hidden="true" />
            </button>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-alabaster overflow-hidden" aria-hidden="true">
            <div className="h-full rounded-full bg-emerald-500 transition-[width]" style={{ width: `${(fixReadyCount / openRoots.length) * 100}%` }} />
          </div>
          <div id="fix-list" hidden={!fixOpen}>
            <p className="mt-2 text-sm text-muted">
              Cochez au fur et à mesure dans votre session. À l’envoi de la V{versionCount + 1}, les notes cochées passent en « Corrigé » et le client reçoit la liste de ce qui a changé.
            </p>
            {fixGroups.map((g) => (
              <div key={g.key} className="mt-3">
                <h3 className="text-xs font-bold uppercase tracking-wide text-muted">{g.label}</h3>
                <ul className="mt-1 grid gap-1">
                  {g.items.map((c) => (
                    <li key={c.id} className="flex items-start gap-2">
                      <input
                        id={`fix-${c.id}`}
                        type="checkbox"
                        checked={Boolean(c.fix_ready)}
                        onChange={(e) => {
                          const ready = e.target.checked;
                          void onToggleFixReady(c.id, ready).catch(() => setAnnounce("La note n’a pas pu être mise à jour."));
                          setAnnounce(ready ? "Correction prête pour la prochaine version." : "Correction décochée.");
                        }}
                        className="mt-3 w-5 h-5 shrink-0 accent-emerald-600"
                      />
                      <label htmlFor={`fix-${c.id}`} className="min-w-0 flex-1 py-2 text-sm cursor-pointer">
                        <span className={`line-clamp-2 ${c.fix_ready ? "text-muted line-through decoration-1" : "text-ink"}`}>
                          {c.content || (c.voice_path ? "Note vocale" : "Note")}
                        </span>
                        <span className="block text-xs text-muted">
                          {c.author_name} · {shortLabel(c.version_label)}
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={() => listenNote(c, c.version_label)}
                        aria-label={`Écouter à ${formatTimecode(c.timestamp_sec)}`}
                        className="shrink-0 min-h-[40px] px-2 rounded-lg bg-alabaster font-mono text-xs font-semibold tabular-nums text-ink"
                      >
                        {formatTimecode(c.timestamp_sec).replace(/^00:/, "0:")}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {fixReadyCount > 0 && onAddVersion && (
              <button
                type="button"
                onClick={openVersionDialog}
                className="mt-4 inline-flex items-center gap-2 min-h-[44px] px-4 rounded-full bg-ink text-onInk text-sm font-semibold"
              >
                <Upload className="w-4 h-4" aria-hidden="true" />
                Envoyer la V{versionCount + 1} ({fixReadyCount} {fixReadyCount > 1 ? "corrections" : "correction"})
              </button>
            )}
          </div>
        </div>
      )}
      {mode === "creator" && onToggleFixReady && (
        <FixSession
          open={sessionOpen && openRoots.length > 0}
          onClose={() => setSessionOpen(false)}
          nextLabel={`V${versionCount + 1}`}
          notes={openRoots}
          sections={sections}
          categoryColor={(c) => (CATEGORY_META[c.category] || CATEGORY_META.mix).color}
          categoryLabel={(c) => (CATEGORY_META[c.category] || CATEGORY_META.mix).label}
          currentTime={currentTime}
          isPlaying={isPlaying}
          onTogglePlay={() => void togglePlay()}
          onToggleReady={onToggleFixReady}
          onListen={(c) => listenNote(c, c.version_label)}
          onSendVersion={
            onAddVersion
              ? () => {
                  setSessionOpen(false);
                  requestAnimationFrame(() => openVersionDialog());
                }
              : undefined
          }
        />
      )}
      {/* Tours de révision */}
      {mode === "client" && rounds && (
        <div role="region" aria-labelledby="round-title" className="pb-5 mb-5 border-b border-stone">
          <h2 id="round-title" className="flex items-center gap-2 text-base font-bold text-ink">
            <Repeat className="w-5 h-5 text-muted" aria-hidden="true" />
            {rounds.exceeded ? "Tours de révision inclus utilisés" : `Tour de révision ${rounds.current} sur ${rounds.total}`}
          </h2>
          {rounds.sent ? (
            <>
              <p className="mt-2 flex items-start gap-2 text-sm text-ink">
                <CheckCircle2 className="w-5 h-5 shrink-0 text-emeraldDeep" aria-hidden="true" />
                <span>
                  Retours envoyés {formatStamp(rounds.sentAt)}. {project.studio?.name || "Le studio"} prépare la prochaine version.
                </span>
              </p>
              {rounds.newSinceSent > 0 && onSendFeedback && (
                <button
                  type="button"
                  onClick={sendFeedback}
                  disabled={feedbackSending}
                  className="mt-3 inline-flex items-center gap-2 min-h-[44px] px-4 rounded-full border border-stoneStrong text-sm font-semibold text-ink hover:bg-alabaster disabled:opacity-50"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                  {feedbackSending
                    ? "Envoi…"
                    : `Envoyer aussi ${rounds.newSinceSent > 1 ? `les ${rounds.newSinceSent} nouvelles notes` : "la nouvelle note"}`}
                </button>
              )}
            </>
          ) : (
            <>
              <p className="mt-2 text-sm text-muted">
                {rounds.exceeded
                  ? `Les ${rounds.total} tours compris dans le prix sont utilisés. Vous pouvez valider ce mix, ou demander un tour supplémentaire au studio.`
                  : rounds.isLast
                    ? "C’est le dernier tour inclus : notez tous vos retours sur cette version, puis envoyez-les d’un coup."
                    : `Notez tous vos retours sur cette version, puis envoyez-les d’un coup. Il vous restera ${rounds.total - rounds.current} tour${rounds.total - rounds.current > 1 ? "s" : ""}.`}
              </p>
              {onSendFeedback && (
                <button
                  type="button"
                  onClick={sendFeedback}
                  disabled={feedbackSending || rounds.openClientNotes === 0}
                  className="mt-3 inline-flex items-center gap-2 min-h-[48px] px-5 rounded-full bg-pop text-jet text-sm font-semibold disabled:opacity-40"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                  {feedbackSending
                    ? "Envoi…"
                    : rounds.openClientNotes === 0
                      ? "Envoyer mes retours"
                      : `Envoyer mes retours (${rounds.openClientNotes} note${rounds.openClientNotes > 1 ? "s" : ""})`}
                </button>
              )}
              {rounds.openClientNotes === 0 && !rounds.exceeded && (
                <p className="mt-2 text-xs text-muted">Épinglez au moins une note sur {rounds.latestLabel} pour envoyer vos retours.</p>
              )}
            </>
          )}
          {feedbackError && (
            <p role="alert" className="mt-2 text-sm text-vermilionInk">
              {feedbackError}
            </p>
          )}
        </div>
      )}
      {/* Studio : les tours se règlent dans « Modifier le projet » ; ici, seulement les retours reçus */}
      {mode === "creator" && rounds?.sent && (
        <p role="status" className="mb-5 flex items-start gap-2 px-3 py-2.5 rounded-xl bg-lime text-jet text-sm font-semibold">
          <Send className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            Retours du client reçus {formatStamp(rounds.sentAt)} sur {rounds.latestLabel}
            {rounds.openClientNotes > 0 ? ` : ${rounds.openClientNotes} note${rounds.openClientNotes > 1 ? "s" : ""} à traiter` : ""}.
          </span>
        </p>
      )}

      {/* Ajouter une note : en tête de l'onglet Notes, juste sous le lecteur */}
      <div role="region" aria-labelledby="note-form-title" className="pb-5 mb-5 border-b border-stone">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="note-form-title" className="text-base font-bold text-ink">
            {draftTime !== null && draftEnd !== null ? (
              <>
                Note de <span className="font-mono text-brandText tabular-nums">{formatTimecode(draftTime)}</span> à{" "}
                <span className="font-mono text-brandText tabular-nums">{formatTimecode(draftEnd)}</span>
              </>
            ) : (
              <>
                Note à <span className="font-mono text-brandText tabular-nums">{formatTimecode(noteTime)}</span>
              </>
            )}
            {sectionAt(sections, noteTime) && (
              <span className="font-medium text-muted"> · {sectionAt(sections, noteTime)!.label}</span>
            )}
          </h2>
          {draftTime !== null && draftEnd !== null && (
            <button
              type="button"
              onClick={() => setDraftEnd(null)}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-2 rounded-full text-sm font-medium text-muted hover:text-ink"
            >
              <Crosshair className="w-4 h-4" aria-hidden="true" /> Juste à {formatTimecode(draftTime)}
            </button>
          )}
          {draftTime !== null && draftEnd === null && (
            <button
              type="button"
              onClick={() => {
                setDraftTime(null);
                setDraftEnd(null);
              }}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-2 rounded-full text-sm font-medium text-muted hover:text-ink"
            >
              <Crosshair className="w-4 h-4" aria-hidden="true" /> Suivre la lecture
            </button>
          )}
        </div>

        <form onSubmit={handleCreateComment} className="mt-3 grid gap-3">
          <div>
            <label htmlFor="note-content" className="sr-only">
              Votre retour
            </label>
            <textarea
              id="note-content"
              rows={2}
              placeholder={onUploadVoice ? "Écrivez votre retour, ou dites-le en vocal" : "Votre retour, ex : remonter la voix sur le refrain"}
              value={content}
              onChange={(e) => changeContent(e.target.value)}
              onFocus={() => setNoteOpen(true)}
              className="w-full px-3.5 py-3 rounded-xl bg-surface border border-stoneStrong text-ink placeholder:text-muted resize-y"
            />
          </div>
          {onUploadVoice && (
            <VoiceRecorder
              value={voiceDraft}
              onChange={setVoiceDraft}
              onRecordingChange={setVoiceRecording}
              onBeforeRecord={() => {
                if (draftTime === null) setDraftTime(Number(currentTime.toFixed(1)));
                pauseTrack();
              }}
              simulate={voiceDemo}
            />
          )}
          {(noteOpen || content.trim() || voiceDraft || voiceRecording) && (
          <>
          <fieldset>
            <legend className={categoryGuessed && !categoryTouched ? "mb-1.5 text-xs font-semibold text-muted" : "sr-only"}>
              Sujet{categoryGuessed && !categoryTouched ? " deviné d’après votre note (touchez pour changer)" : ""}
            </legend>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(CATEGORY_META) as CommentCategory[]).map((cat) => (
                <label
                  key={cat}
                  className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-full border text-sm font-semibold cursor-pointer transition has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brandStrong ${
                    category === cat ? "bg-ink text-onInk border-ink" : "bg-surface text-ink border-stone hover:border-stoneStrong"
                  }`}
                >
                  <input
                    type="radio"
                    name="note-category"
                    value={cat}
                    checked={category === cat}
                    onChange={() => {
                      setCategory(cat);
                      setCategoryTouched(true);
                      setCategoryGuessed(false);
                    }}
                    className="sr-only"
                  />
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: CATEGORY_META[cat].color }} aria-hidden="true" />
                  {CATEGORY_META[cat].label}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-wrap items-end gap-2">
            {nameEditing || !authorName.trim() ? (
              <div className="flex-1 min-w-[10rem]">
                <label htmlFor="note-author" className="block text-xs font-semibold text-muted mb-1">
                  Votre nom
                </label>
                <input
                  id="note-author"
                  type="text"
                  autoComplete="name"
                  placeholder="Ex : Lucas"
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  onBlur={() => authorName.trim() && setNameEditing(false)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-surface border border-stoneStrong text-ink placeholder:text-muted"
                />
              </div>
            ) : (
              <p className="flex-1 min-w-[10rem] text-sm text-muted">
                Signé <span className="font-semibold text-ink">{authorName}</span>{" "}
                <button type="button" onClick={() => setNameEditing(true)} className="min-h-[44px] px-1 font-semibold text-ink underline underline-offset-2">
                  modifier<span className="sr-only"> le nom</span>
                </button>
              </p>
            )}
            <button
              type="submit"
              disabled={submitting || voiceRecording || (!content.trim() && !voiceDraft)}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-full bg-ink text-onInk text-sm font-semibold hover:bg-ink/90 disabled:opacity-40 transition"
            >
              {submitting ? "Envoi…" : "Épingler la note"}
            </button>
          </div>
          </>
          )}
          {noteError && (
            <p role="alert" className="text-sm text-vermilionInk">
              {noteError}
            </p>
          )}
        </form>
      </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="notes-title" className="text-base font-bold text-ink">Notes</h2>
            <div role="group" aria-label="Filtrer les notes" className="flex gap-1">
              {(
                [
                  ["open", `À traiter ${openCount}`],
                  ["resolved", `Corrigées ${resolvedCount}`],
                  ["all", "Toutes"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={commentFilter === id}
                  onClick={() => setCommentFilter(id)}
                  className={`min-h-[40px] px-3 rounded-full text-sm font-semibold whitespace-nowrap transition ${
                    commentFilter === id ? "bg-ink text-onInk" : "text-muted hover:text-ink hover:bg-alabaster"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {visibleComments.length === 0 ? (
            <div className="mt-4 py-8 px-4 text-center">
              <Headphones className="w-7 h-7 mx-auto text-muted" aria-hidden="true" />
              <p className="mt-2 text-base font-semibold text-ink">
                {project.comments.length === 0 ? "Aucune note pour le moment" : commentFilter === "open" ? "Tout est traité" : "Aucune note ici"}
              </p>
              <p className="text-sm text-muted">
                {project.comments.length === 0 ? "Touchez la forme d’onde pour ajouter le premier repère." : "Changez de filtre pour voir les autres notes."}
              </p>
            </div>
          ) : (
            <ul className="mt-2 divide-y divide-stone">
              {visibleComments.map((item) => {
                const meta = CATEGORY_META[item.category] || CATEGORY_META.mix;
                const replies = repliesByParent[item.id] || [];
                const fixedExists = item.fixed_in_version && project.versions.some((v) => v.label === item.fixed_in_version);
                const fixValue = latestVersion?.label ?? "";
                const canCompare =
                  item.resolved &&
                  Boolean(fixedExists) &&
                  item.fixed_in_version !== item.version_label &&
                  project.versions.some((v) => v.label === item.version_label);
                const abActive = abId === item.id;
                return (
                  <li key={item.id} className="py-3">
                    <div className="flex items-start gap-2.5">
                      <button
                        type="button"
                        onClick={() => listenNote(item, item.version_label)}
                        aria-label={
                          item.end_sec != null
                            ? `Écouter ${item.version_label} de ${formatTimecode(item.timestamp_sec)} à ${formatTimecode(item.end_sec)} en boucle`
                            : `Écouter ${item.version_label} à ${formatTimecode(item.timestamp_sec)}`
                        }
                        className="min-h-[44px] min-w-[52px] px-2 rounded-lg bg-alabaster font-mono text-sm font-semibold text-ink hover:text-brandText transition shrink-0 tabular-nums"
                      >
                        {clock(item.timestamp_sec)}
                        {item.end_sec != null && (
                          <span className="block -mt-0.5 text-xs font-medium text-muted">→ {clock(item.end_sec)}</span>
                        )}
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1 -mt-0.5 -mb-1">
                          <p className="min-w-0 flex-1 flex items-center gap-1.5 text-xs text-muted">
                          <span className="min-w-0 max-w-[55%] truncate text-sm font-semibold text-ink">{item.author_name}</span>
                          <span className="shrink-0 w-2 h-2 rounded-full" style={{ backgroundColor: meta.color }} aria-hidden="true" />
                          <span className="truncate">
                            {meta.label}
                            {sectionAt(sections, item.timestamp_sec) && ` · ${sectionAt(sections, item.timestamp_sec)!.label}`} · {shortLabel(item.version_label)}
                          </span>
                        </p>
                          <div className="shrink-0 flex items-center gap-1 -mr-1">
                            <button
                              type="button"
                              aria-expanded={replyOpenId === item.id}
                              onClick={() => openReply(item.id)}
                              aria-label={`Répondre à ${item.author_name}${replies.length ? ` (${replies.length} réponse${replies.length > 1 ? "s" : ""})` : ""}`}
                              title="Répondre"
                              className={`relative grid place-items-center w-11 h-11 rounded-full transition ${
                                replyOpenId === item.id ? "bg-ink text-onInk" : "text-muted hover:text-ink hover:bg-alabaster"
                              }`}
                            >
                              <Reply className="w-[18px] h-[18px]" aria-hidden="true" />
                              {replies.length > 0 && (
                                <span aria-hidden="true" className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-alabaster text-[10px] font-bold leading-4 text-ink">
                                  {replies.length}
                                </span>
                              )}
                            </button>
                            {mode === "creator" && onToggleResolve && (
                              item.resolved ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onToggleResolve(item.id, false, null);
                                    setAnnounce("Note rouverte.");
                                  }}
                                  aria-label={`Rouvrir la note de ${item.author_name}`}
                                  title="Rouvrir"
                                  className="grid place-items-center w-11 h-11 rounded-full text-muted hover:text-ink hover:bg-alabaster"
                                >
                                  <RotateCcw className="w-[18px] h-[18px]" aria-hidden="true" />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onToggleResolve(item.id, true, fixValue || null);
                                    setAnnounce(fixValue ? `Note corrigée en ${fixValue}.` : "Note marquée comme corrigée.");
                                  }}
                                  aria-label={`Marquer corrigée la note de ${item.author_name} à ${formatTimecode(item.timestamp_sec)}`}
                                  title="Marquer corrigée"
                                  className="grid place-items-center w-11 h-11 rounded-full bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                                >
                                  <Check className="w-5 h-5" strokeWidth={2.5} aria-hidden="true" />
                                </button>
                              )
                            )}
                          </div>
                        </div>
                        {item.content && (() => {
                          const long = item.content.length > 90 || item.content.includes("\n");
                          const open = expandedNotes.has(item.id);
                          return (
                            <>
                              <p
                                className={`mt-0.5 text-[15px] leading-snug break-words whitespace-pre-line ${item.resolved ? "text-muted" : "text-ink"} ${
                                  long && !open ? "line-clamp-2" : ""
                                }`}
                              >
                                {item.content}
                              </p>
                              {long && (
                                <button
                                  type="button"
                                  aria-expanded={open}
                                  onClick={() =>
                                    setExpandedNotes((prev) => {
                                      const next = new Set(prev);
                                      if (next.has(item.id)) next.delete(item.id);
                                      else next.add(item.id);
                                      return next;
                                    })
                                  }
                                  className="text-sm font-semibold text-muted hover:text-ink underline underline-offset-2"
                                >
                                  {open ? "Voir moins" : "Voir plus"}
                                </button>
                              )}
                            </>
                          );
                        })()}
                        {item.voice_path && (
                          <div className="mt-2">
                            <VoiceClip src={voiceSrc(item.voice_path)} duration={item.voice_duration_sec} onPlay={pauseTrack} />
                          </div>
                        )}
                        {item.resolved && (
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800">
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              {item.fixed_in_version ? `Corrigé en ${item.fixed_in_version}` : "Corrigée"}
                            </span>
                            {fixedExists && !canCompare && (
                              <button
                                type="button"
                                onClick={() => listenNote(item, item.fixed_in_version!)}
                                className="inline-flex items-center gap-1.5 min-h-[44px] px-2 rounded-full text-sm font-semibold text-emerald-900 underline underline-offset-2 hover:bg-emerald-50"
                              >
                                <Play className="w-4 h-4" aria-hidden="true" />
                                Écouter la correction
                                <span className="sr-only">
                                  {" "}
                                  dans {item.fixed_in_version} à {formatTimecode(item.timestamp_sec)}
                                </span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {canCompare && (
                      <div
                        role="group"
                        aria-label={`Avant / après pour la note de ${item.author_name} à ${formatTimecode(item.timestamp_sec)}`}
                        className="mt-3 sm:ml-[4.5rem] rounded-2xl border border-stone bg-alabaster p-1.5"
                      >
                        <div className="grid grid-cols-2 gap-1.5">
                          {(
                            [
                              ["avant", item.version_label],
                              ["après", item.fixed_in_version!],
                            ] as const
                          ).map(([side, label]) => {
                            const on = abActive && currentVersion?.label === label;
                            return (
                              <button
                                key={side}
                                type="button"
                                aria-pressed={on}
                                onClick={() => compareAt(item, label)}
                                className={`flex items-center justify-center gap-2 min-h-[48px] px-3 rounded-xl text-sm font-semibold transition ${
                                  on
                                    ? side === "après"
                                      ? "bg-lime text-jet"
                                      : "bg-ink text-onInk"
                                    : "text-ink hover:bg-surface"
                                }`}
                              >
                                {on && isPlaying ? <Pause className="w-4 h-4" aria-hidden="true" /> : <Play className="w-4 h-4" aria-hidden="true" />}
                                <span className="min-w-0 truncate">
                                  {side === "avant" ? "Avant" : "Après"} <span className="font-normal opacity-80">· {shortLabel(label)}</span>
                                </span>
                              </button>
                            );
                          })}
                        </div>
                        <p className="px-2 pt-1.5 pb-0.5 text-xs text-muted" aria-live="off">
                          {abActive
                            ? `En boucle ${formatTimecode(abRange(item).a)} → ${formatTimecode(abRange(item).b)} · basculez pour comparer`
                            : "Comparez le passage avant et après la correction."}
                        </p>
                      </div>
                    )}

                    {replies.length > 0 && (
                      <ul aria-label={`Réponses à ${item.author_name}`} className="mt-3 ml-2 sm:ml-[4.5rem] pl-3 border-l-2 border-stone space-y-3">
                        {replies.map((r) => (
                          <li key={r.id}>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <CornerDownRight className="w-3.5 h-3.5 text-muted" aria-hidden="true" />
                              <span className="text-sm font-semibold text-ink">{r.author_name}</span>
                              {r.author_role === "creator" && (
                                <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-ink text-onInk">Studio</span>
                              )}
                              {r.created_at && <span className="text-xs text-muted">{formatStamp(r.created_at)}</span>}
                            </div>
                            {r.content && <p className="mt-0.5 text-[15px] leading-relaxed text-ink break-words">{r.content}</p>}
                            {r.voice_path && (
                              <div className="mt-1.5">
                                <VoiceClip src={voiceSrc(r.voice_path)} duration={r.voice_duration_sec} onPlay={pauseTrack} />
                              </div>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}

                    {replyOpenId === item.id && (
                      <form onSubmit={(e) => sendReply(e, item)} className="mt-3 grid gap-2">
                        {!authorName.trim() && (
                          <div>
                            <label htmlFor={`reply-name-${item.id}`} className="block text-sm font-semibold text-ink mb-1">
                              Votre nom
                            </label>
                            <input
                              id={`reply-name-${item.id}`}
                              type="text"
                              autoComplete="name"
                              value={authorName}
                              onChange={(e) => setAuthorName(e.target.value)}
                              className="w-full min-h-[48px] px-3.5 rounded-xl bg-surface border border-stoneStrong text-ink"
                            />
                          </div>
                        )}
                        <label htmlFor={`reply-${item.id}`} className="text-sm font-semibold text-ink">
                          Réponse à {item.author_name}
                        </label>
                        {mode === "creator" && !item.resolved && (
                          <div role="group" aria-label="Réponses rapides" className="flex flex-wrap items-center gap-1.5">
                            <Zap className="shrink-0 w-4 h-4 text-muted" aria-hidden="true" />
                            {QUICK_REPLIES.map((text) => (
                              <button
                                key={text}
                                type="button"
                                disabled={quickSending === item.id}
                                onClick={() => {
                                  void sendQuickReply(item, text);
                                  setReplyOpenId(null);
                                }}
                                className="shrink-0 min-h-[40px] px-3 rounded-full border border-stone bg-surface text-sm font-medium text-ink hover:border-stoneStrong disabled:opacity-50 whitespace-nowrap"
                              >
                                {text}
                              </button>
                            ))}
                          </div>
                        )}
                        <textarea
                          id={`reply-${item.id}`}
                          rows={2}
                          autoFocus
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          placeholder={mode === "creator" ? "Ex : c’est fait dans la V3, dis-moi si ça te va" : "Ex : parfait, merci !"}
                          className="w-full px-3.5 py-3 rounded-xl bg-surface border border-stoneStrong text-ink placeholder:text-muted resize-y"
                        />
                        {onUploadVoice && (
                          <VoiceRecorder
                            compact
                            value={replyVoice}
                            onChange={setReplyVoice}
                            onRecordingChange={setReplyRecording}
                            onBeforeRecord={pauseTrack}
                            simulate={voiceDemo}
                          />
                        )}
                        {replyError && (
                          <p role="alert" className="text-sm text-vermilionInk">
                            {replyError}
                          </p>
                        )}
                        <div className="flex justify-end gap-2">
                          <button type="button" onClick={() => setReplyOpenId(null)} className="min-h-[44px] px-4 rounded-full text-sm font-semibold text-muted hover:text-ink">
                            Annuler
                          </button>
                          <button
                            type="submit"
                            disabled={replySending || replyRecording || (!replyText.trim() && !replyVoice)}
                            className="min-h-[44px] px-5 rounded-full bg-ink text-onInk text-sm font-semibold hover:bg-ink/90 disabled:opacity-40"
                          >
                            {replySending ? "Envoi…" : "Envoyer"}
                          </button>
                        </div>
                      </form>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        </div>

        {mode === "creator" && creatorPanel && (
          <div role="tabpanel" id="panel-client" aria-labelledby="tab-client" hidden={tab !== "client"}>
            <div className="bg-surface border border-stone rounded-2xl divide-y divide-stone overflow-hidden">{creatorPanel}</div>
          </div>
        )}

        <div role="tabpanel" id="panel-delivery" aria-labelledby="tab-delivery" hidden={tab !== "delivery"}>
        <div className="bg-surface border border-stone rounded-2xl divide-y divide-stone overflow-hidden">
        {/* Validation du mix */}
        <section
          aria-labelledby="approval-title"
          className={`p-4 sm:p-6 ${isApproved && !newerSinceApproval ? "bg-emerald-50" : ""}`}
        >
          <h2 id="approval-title" className="flex items-center gap-2 font-display uppercase text-2xl leading-none text-ink">
            <BadgeCheck className={`w-5 h-5 ${isApproved ? "text-emeraldDeep" : "text-muted"}`} aria-hidden="true" />
            Validation
          </h2>

          {isApproved && (
            <div className="mt-3">
              <p className="text-base font-semibold text-ink">
                Validé par {project.approved_by}
              </p>
              <p className="text-sm text-muted">
                {project.approved_version} · le {formatStamp(project.approved_at)}
              </p>
              {newerSinceApproval && (
                <p className="mt-3 text-sm text-ink bg-orange-50 border border-orange-200 rounded-xl px-3 py-2">
                  Une version plus récente ({latestVersion?.label}) a été ajoutée depuis cette validation.
                </p>
              )}
            </div>
          )}

          {mode === "creator" && (
            <>
              {!isApproved && (
                <p className="mt-1 text-sm text-muted">En attente du client.</p>
              )}
              {isApproved && onReopenApproval && (
                <button
                  type="button"
                  onClick={async () => {
                    await onReopenApproval();
                    setAnnounce("Validation rouverte.");
                  }}
                  className="mt-2 -ml-2 inline-flex items-center gap-1.5 min-h-[44px] px-2 rounded-full text-sm font-semibold text-muted hover:text-ink"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" /> Rouvrir la validation
                </button>
              )}
            </>
          )}

          {mode === "client" && onApprove && (!isApproved || newerSinceApproval) && (
            <form onSubmit={handleApprove} className="mt-3 grid gap-3">
              {!isApproved && (
                <p className="text-sm text-muted">Le mix vous convient ? Validez-le.</p>
              )}
              {openCount > 0 && (
                <p className="text-sm text-muted">
                  {openCount} note{openCount > 1 ? "s" : ""} encore à traiter, vous pouvez valider quand même.
                </p>
              )}
              <div>
                <label htmlFor="approve-name" className="block text-xs font-semibold text-muted mb-1">
                  Votre nom
                </label>
                <input
                  id="approve-name"
                  type="text"
                  autoComplete="name"
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-surface border border-stoneStrong text-ink"
                />
              </div>
              <label className="flex items-start gap-3 py-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={approveConfirm}
                  onChange={(e) => setApproveConfirm(e.target.checked)}
                  className="mt-0.5 w-6 h-6 shrink-0 accent-emerald-600"
                />
                <span className="text-sm text-ink">
                  Je valide <strong className="font-semibold">{currentVersion?.label}</strong> comme version finale.
                </span>
              </label>
              {approveError && (
                <p role="alert" className="text-sm text-vermilionInk">
                  {approveError}
                </p>
              )}
              <button
                type="submit"
                disabled={!approveConfirm || approving || !authorName.trim()}
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-full bg-emerald-700 text-white text-sm font-bold hover:bg-emerald-800 disabled:opacity-40"
              >
                <BadgeCheck className="w-5 h-5" aria-hidden="true" />
                {approving ? "Validation…" : `Valider ${currentVersion?.label ?? "ce mix"}`}
              </button>
            </form>
          )}
        </section>

        {/* Coffret de livraison */}
        <section aria-labelledby="delivery-title" className={`p-4 sm:p-6 ${isLocked ? "" : "bg-emerald-50"}`}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="delivery-title" className="flex items-center gap-2 font-display uppercase text-2xl leading-none text-ink">
                {isLocked ? <Lock className="w-5 h-5 text-muted" aria-hidden="true" /> : <Unlock className="w-5 h-5 text-emeraldDeep" aria-hidden="true" />}
                Master
              </h2>
              <p className="mt-1 text-sm text-muted">
                {isLocked ? (hasMaster ? "Sans bip, débloqué au règlement." : "En préparation par le studio.") : "Prêt à télécharger, sans bip."}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="font-mono text-2xl font-bold text-ink tabular-nums">
                <span className="sr-only">Montant : </span>
                {project.price_cents === 0 ? "Gratuit" : formatPrice(project.price_cents)}
              </p>
              {mode === "creator" && onUpdatePrice && !project.is_paid && !editingPrice && (
                <button
                  type="button"
                  onClick={startPriceEdit}
                  className="mt-1 -mr-2 inline-flex items-center min-h-[44px] px-2 rounded-lg text-sm font-semibold text-ink underline underline-offset-4 hover:bg-alabaster"
                >
                  Modifier le prix
                </button>
              )}
            </div>
          </div>

          {mode === "creator" && editingPrice && (
            <form onSubmit={submitPrice} noValidate className="mt-4 p-4 rounded-xl bg-surface border border-stone space-y-3">
              <div>
                <label htmlFor={priceInputId} className="block text-sm font-semibold text-ink">
                  Prix du master (€)
                </label>
                <input
                  id={priceInputId}
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  value={priceDraft}
                  onChange={(e) => setPriceDraft(e.target.value.replace(/[^\d.,\s]/g, "").slice(0, 9))}
                  onFocus={(e) => e.currentTarget.select()}
                  aria-describedby={`${priceInputId}-hint`}
                  aria-invalid={Boolean(priceError)}
                  className="mt-1.5 w-full min-h-[44px] px-3 rounded-xl bg-surface border border-stoneStrong text-base text-ink font-mono"
                />
                <p id={`${priceInputId}-hint`} className="mt-1 text-xs text-muted">
                  0 = gratuit. Avec un prix, les écoutes du client passent en version protégée (bip) jusqu’au paiement.
                </p>
              </div>
              {priceError && (
                <p role="alert" className="text-sm text-vermilionInk">
                  {priceError}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditingPrice(false)} className="min-h-[44px] px-4 rounded-full text-sm font-semibold text-muted hover:text-ink">
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={savingPrice}
                  className="min-h-[44px] px-5 rounded-full bg-ink text-onInk text-sm font-semibold hover:bg-ink/90 disabled:opacity-60"
                >
                  {savingPrice ? "Enregistrement…" : "Enregistrer"}
                </button>
              </div>
            </form>
          )}

          {isLocked && !hasMaster ? null : isLocked && mode === "creator" ? (
            <div className="mt-4 space-y-3">
              <p className="flex items-start gap-2 px-4 py-3 rounded-xl bg-alabaster border border-stone text-sm text-ink">
                <Lock className="w-4 h-4 mt-0.5 shrink-0 text-muted" aria-hidden="true" />
                <span>
                  {cardPayments
                    ? <>En attente du paiement du client. Il voit le bouton « Régler {formatPrice(project.price_cents)} » sur son lien ; le master se débloque dès que Stripe confirme.</>
                    : <>En attente du règlement : {formatPrice(project.price_cents)} à recevoir directement (virement, PayPal…). Dès que l’argent est arrivé, débloquez le master.</>}
                </span>
              </p>
              {!cardPayments && (
                <div className="px-4 py-3 rounded-xl border border-stone text-sm">
                  <p className="font-semibold text-ink">Vos coordonnées montrées au client</p>
                  {paymentInfo ? (
                    <p className="mt-1 whitespace-pre-line break-words text-muted">{paymentInfo}</p>
                  ) : (
                    <p className="mt-1 text-vermilionInk">Aucune : le client ne sait pas comment vous payer.</p>
                  )}
                  {onEditPaymentInfo && (
                    <button
                      type="button"
                      onClick={onEditPaymentInfo}
                      className="mt-1 -ml-2 inline-flex items-center min-h-[44px] px-2 rounded-lg text-sm font-semibold text-ink underline underline-offset-4 hover:bg-alabaster"
                    >
                      {paymentInfo ? "Modifier mes coordonnées" : "Ajouter mes coordonnées"}
                    </button>
                  )}
                </div>
              )}
              {onMarkPaid &&
                (confirmPaid ? (
                  <div role="group" aria-label="Confirmer le paiement" className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
                    <p className="text-sm font-semibold text-emerald-900">
                      Vous avez bien reçu {formatPrice(project.price_cents)} ? Le client pourra télécharger le master tout de suite.
                    </p>
                    <div className="mt-3 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmPaid(false)}
                        disabled={markingPaid}
                        className="min-h-[44px] px-4 rounded-full text-sm font-semibold text-emerald-900 hover:bg-emerald-100"
                      >
                        Annuler
                      </button>
                      <button
                        type="button"
                        onClick={handleMarkPaid}
                        disabled={markingPaid}
                        className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-full bg-emerald-700 text-white text-sm font-bold hover:bg-emerald-800 disabled:opacity-60"
                      >
                        <Unlock className="w-4 h-4" aria-hidden="true" />
                        {markingPaid ? "Déblocage…" : "Oui, j’ai reçu l’argent"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmPaid(true)}
                    className={`w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-4 rounded-full text-sm font-bold transition ${
                      cardPayments ? "border border-stone text-ink hover:bg-alabaster" : "bg-ink text-onInk hover:bg-ink/90"
                    }`}
                  >
                    <BadgeCheck className="w-4 h-4" aria-hidden="true" />
                    {cardPayments ? "Réglé hors ligne ? Marquer comme payé" : "Marquer comme payé"}
                  </button>
                ))}
              {payError && (
                <p role="alert" className="text-sm text-vermilionInk">
                  {payError}
                </p>
              )}
            </div>
          ) : isLocked && !cardPayments ? (
            <div className="mt-4 space-y-3">
              <div className="px-4 py-3 rounded-xl bg-alabaster border border-stone">
                <p className="text-sm font-semibold text-ink">
                  Réglez {formatPrice(project.price_cents)} directement à {project.studio?.name || "le studio"}
                </p>
                {paymentInfo ? (
                  <>
                    <p className="mt-1.5 whitespace-pre-line break-words font-mono text-sm text-ink select-all">{paymentInfo}</p>
                    <button
                      type="button"
                      onClick={copyPaymentInfo}
                      className="mt-1 -ml-2 inline-flex items-center gap-1.5 min-h-[44px] px-2 rounded-lg text-sm font-semibold text-ink underline underline-offset-4 hover:bg-surface"
                    >
                      {paidCopied ? "Copié" : "Copier les coordonnées"}
                    </button>
                  </>
                ) : (
                  <p className="mt-1 text-sm text-muted">Demandez-lui ses coordonnées avec le bouton « Écrire ».</p>
                )}
                <p className="mt-1 text-sm text-muted">Le master sans bip se débloque dès que le studio confirme avoir reçu le paiement.</p>
              </div>
              {declaredPaid ? (
                <p role="status" className="flex items-start gap-2 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
                  <Check className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
                  <span>Studio prévenu. Le master se débloquera ici dès qu’il aura confirmé : vous serez notifié.</span>
                </p>
              ) : (
                onDeclarePaid && (
                  <button
                    type="button"
                    onClick={handleDeclarePaid}
                    disabled={declaring}
                    className="w-full min-h-[52px] px-4 rounded-full bg-brandStrong text-white text-base font-bold hover:bg-brandStrong/90 disabled:opacity-60 transition flex items-center justify-center gap-2"
                  >
                    <Send className="w-5 h-5" aria-hidden="true" />
                    {declaring ? "Envoi…" : "J’ai payé · prévenir le studio"}
                  </button>
                )
              )}
              {payError && (
                <p role="alert" className="text-sm text-vermilionInk">
                  {payError}
                </p>
              )}
            </div>
          ) : isLocked && project.payments_ready === false ? (
            <p className="mt-4 px-4 py-3 rounded-xl bg-alabaster border border-stone text-sm text-ink">
              Le paiement en ligne n’est pas encore ouvert par le studio. Prévenez-le avec le bouton « Écrire » : il l’active en
              quelques minutes.
            </p>
          ) : isLocked ? (
            <>
            <button
              type="button"
              onClick={handlePayNow}
              disabled={processingPay}
              className="mt-4 w-full min-h-[52px] px-4 rounded-full bg-brandStrong text-white text-base font-bold hover:bg-brandStrong/90 active:scale-[0.99] disabled:opacity-60 transition flex items-center justify-center gap-2"
            >
              <Lock className="w-5 h-5" aria-hidden="true" />
              {processingPay ? "Ouverture du paiement sécurisé…" : `Régler ${formatPrice(project.price_cents)}`}
            </button>
            {payError && (
              <p role="alert" className="mt-2 text-sm text-vermilionInk">
                {payError}
              </p>
            )}
            </>
          ) : (
            <button
              type="button"
              onClick={handleDownloadMaster}
              disabled={downloadingMaster || !hasMaster}
              className="mt-4 w-full min-h-[52px] px-4 rounded-full bg-emerald-700 text-white text-base font-bold hover:bg-emerald-800 disabled:opacity-60 transition flex items-center justify-center gap-2"
            >
              <Download className="w-5 h-5" aria-hidden="true" />
              {!hasMaster ? "Master pas encore déposé" : downloadingMaster ? "Préparation du fichier…" : "Télécharger le master"}
            </button>
          )}
          {isLocked && hasMaster && mode === "client" && cardPayments && project.payments_ready !== false && (
            <p className="mt-2 text-xs text-muted text-center">Paiement sécurisé par Stripe · aucun compte requis</p>
          )}
          {isLocked && hasMaster && mode === "client" && cardPayments && onCheckPayment && (
            <div className="mt-1 text-center">
              <button
                type="button"
                onClick={handleCheckPayment}
                disabled={checkingPay}
                className="inline-flex items-center min-h-[44px] px-3 rounded-lg text-sm font-semibold text-ink underline underline-offset-4 hover:bg-alabaster disabled:opacity-60"
              >
                {checkingPay ? "Vérification auprès de Stripe…" : "Déjà réglé ? Vérifier mon paiement"}
              </button>
              <p role="status" className="text-sm text-muted">
                {checkPayResult}
              </p>
            </div>
          )}

          {mode === "creator" && onUploadMaster && (
            <div className="mt-5 pt-4 border-t border-stone">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-ink">Fichier final</h3>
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
                className={`mt-3 w-full min-h-[44px] px-4 rounded-full text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brandStrong ${
                  hasMaster ? "bg-surface border border-stone text-ink hover:border-stoneStrong" : "bg-ink text-onInk hover:bg-ink/90"
                } ${uploadingMaster ? "opacity-50 pointer-events-none" : ""}`}
              >
                <Upload className="w-4 h-4" aria-hidden="true" />
                {uploadingMaster ? uploadStep || "Envoi du master…" : hasMaster ? "Remplacer le master" : "Déposer le master"}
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
              <p className="mt-1.5 text-xs text-muted">WAV, AIFF ou FLAC · un WAV de plus de 50 Mo est compressé sans perte en FLAC</p>
              {masterError && (
                <p role="alert" className="mt-2 text-sm text-vermilionInk">
                  {masterError}
                </p>
              )}
            </div>
          )}

          {deliveryExtra}

          {showRegenerate && (
            <details
              className="mt-4 pt-3 border-t border-stone group"
              open={previewStatus === "failed" || regenerating || undefined}
            >
              <summary className="flex items-center justify-between gap-2 min-h-[44px] cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                <h3 className="text-sm font-bold text-ink">Écoute du client</h3>
                <span className="flex items-center gap-2">
                <span className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${PREVIEW_STATUS_META[regenerating ? "processing" : previewStatus].cls}`}>
                  {PREVIEW_STATUS_META[regenerating ? "processing" : previewStatus].label}
                </span>
                <ChevronDown className="w-4 h-4 text-muted transition-transform group-open:rotate-180" aria-hidden="true" />
                </span>
              </summary>
              <p className="text-sm text-muted leading-snug">
                Avant règlement, le client écoute une copie MP3 sans pouvoir la télécharger. Le fichier original reste privé jusqu’au paiement.
              </p>
              <div className="mt-3">
                <Switch
                  checked={beepDraft}
                  onChange={(v) => !regenerating && setBeepDraft(v)}
                  label="Bip sur l’écoute du client"
                  hint={beepDraft ? "Un bip régulier rend la copie inutilisable." : "Le client entend le morceau sans bip."}
                />
              </div>
              {beepDraft && (
                <>
                  <label htmlFor="watermark-interval" className="block mt-3 text-sm font-semibold text-ink">
                    Un bip toutes les
                  </label>
                  <select
                    id="watermark-interval"
                    value={intervalDraft}
                    disabled={regenerating}
                    onChange={(e) => setIntervalDraft(Number(e.target.value))}
                    className="mt-1.5 w-full min-h-[44px] px-3 rounded-xl bg-surface border border-stoneStrong text-ink"
                  >
                    {WATERMARK_INTERVAL_CHOICES.map((sec) => (
                      <option key={sec} value={sec}>
                        {sec} secondes
                      </option>
                    ))}
                  </select>
                </>
              )}
              <button
                type="button"
                onClick={handleRegenerate}
                disabled={regenerating}
                className="mt-3 w-full min-h-[44px] px-4 rounded-full border border-stone bg-surface text-ink text-sm font-semibold hover:border-stoneStrong disabled:opacity-50 transition flex items-center justify-center gap-2"
              >
                <RefreshCw className={`w-4 h-4 ${regenerating ? "animate-spin" : ""}`} aria-hidden="true" />
                {regenerating
                  ? "Préparation de l’écoute…"
                  : listeningChanged
                  ? beepDraft
                    ? `Appliquer (bip toutes les ${intervalDraft} s)`
                    : "Appliquer (sans bip)"
                  : "Régénérer l’écoute du client"}
              </button>
              {regenError && (
                <p role="alert" className="mt-2 text-sm text-vermilionInk">
                  {regenError}
                </p>
              )}
            </details>
          )}
        </section>
        </div>
        </div>
      </div>

      {mode === "creator" && onDeleteVersion && currentVersion && (
        <Dialog
          open={deleteVersionOpen}
          onClose={closeDeleteVersion}
          title={`Supprimer « ${currentVersion.label} » ?`}
          description="Libère de la place de stockage. Les autres versions ne bougent pas."
        >
          {project.approved_version === currentVersion.label ? (
            <div className="space-y-4">
              <p className="px-3.5 py-3 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
                C’est la version validée par votre client : elle est conservée comme preuve de sa validation.
              </p>
              <div className="flex justify-end">
                <button type="button" onClick={closeDeleteVersion} className="min-h-[44px] px-5 rounded-full bg-ink text-onInk text-sm font-semibold hover:bg-ink/90">
                  Compris
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <ul className="space-y-1.5 text-sm text-ink list-disc pl-5">
                <li>Le fichier audio et la copie d’écoute de {currentVersion.label} sont effacés définitivement.</li>
                <li>Les notes écrites sur cette version restent dans le projet.</li>
                <li>Votre client ne la verra plus dans son lien.</li>
              </ul>
              {deleteVersionError && (
                <p role="alert" className="text-sm font-semibold text-vermilionInk">{deleteVersionError}</p>
              )}
              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                <button type="button" onClick={closeDeleteVersion} className="min-h-[44px] px-5 rounded-full text-sm font-semibold text-ink hover:bg-alabaster">
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={deletingVersion}
                  onClick={async () => {
                    const idx = activeVersionIndex;
                    const label = currentVersion.label;
                    setDeletingVersion(true);
                    setDeleteVersionError("");
                    try {
                      await onDeleteVersion(currentVersion.id);
                      stopAB();
                      setAbPair(null);
                      setActiveVersionIndex(Math.max(0, Math.min(idx, project.versions.length - 2)));
                      setDeleteVersionOpen(false);
                      setAnnounce(`Version ${label} supprimée.`);
                      setUploadNotice(`Version ${label} supprimée : la place est libérée.`);
                    } catch (err) {
                      setDeleteVersionError(err instanceof Error ? err.message : "Suppression impossible. Réessayez.");
                    } finally {
                      setDeletingVersion(false);
                    }
                  }}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-full bg-vermilionInk text-white text-sm font-bold hover:bg-vermilionDeep disabled:opacity-60"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                  {deletingVersion ? "Suppression…" : `Supprimer ${currentVersion.label}`}
                </button>
              </div>
            </div>
          )}
        </Dialog>
      )}

      {mode === "creator" && onAddVersion && (
        <Dialog
          open={versionDialogOpen}
          onClose={closeVersionDialog}
          title="Ajouter une version"
          description="Le client pourra la comparer aux précédentes, au même endroit du morceau."
        >
          <form onSubmit={submitVersion} className="space-y-5">
            {fixReadyCount > 0 && (
              <p className="flex items-start gap-2 px-3.5 py-3 rounded-xl bg-alabaster text-sm text-ink">
                <ClipboardCheck className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>
                  {fixReadyCount === 1 ? "1 correction cochée passera" : `${fixReadyCount} corrections cochées passeront`} en « Corrigé » dans
                  cette version, et le client recevra la liste de ce qui a changé.
                </span>
              </p>
            )}
            {rounds && (
              <p
                className={`px-3.5 py-3 rounded-xl text-sm ${
                  rounds.exceeded ? "bg-amber-50 text-amber-900 border border-amber-200" : "bg-alabaster text-ink"
                }`}
              >
                {rounds.exceeded
                  ? `Les ${rounds.total} tours inclus sont utilisés : cette version sera un tour supplémentaire.`
                  : `Cette version répond au tour ${rounds.current} sur ${rounds.total}${rounds.isLast ? " : c’est la dernière version incluse." : "."}`}
              </p>
            )}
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
                className="w-full min-h-[48px] px-3.5 rounded-xl bg-surface border border-stoneStrong"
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
                className={`flex flex-col items-center justify-center gap-1 p-6 rounded-2xl border-2 border-dashed cursor-pointer text-center transition has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brandStrong ${
                  versionFile ? "border-emerald-300 bg-emerald-50" : "border-stoneStrong/60 bg-alabaster hover:border-stoneStrong"
                }`}
              >
                <Upload className="w-6 h-6 text-brandText" aria-hidden="true" />
                <span className="text-base font-semibold text-ink break-all">{versionFile ? versionFile.name : "Choisir un fichier"}</span>
                <span className="text-sm text-muted">{versionFile ? formatSize(versionFile.size) : "WAV ou MP3"}</span>
                {versionFile && versionUpload && (
                  <span className="mt-1 w-full max-w-xs" data-version-upload>
                    <span
                      role="progressbar"
                      aria-label="Envoi de la version"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={versionUpload.phase === "done" ? 100 : versionUpload.percent}
                      className="block h-1.5 rounded-full bg-stone overflow-hidden"
                    >
                      <span
                        className={`block h-full rounded-full transition-[width] duration-300 ${versionUpload.phase === "error" ? "bg-vermilionDeep" : versionUpload.phase === "done" ? "bg-emerald-600" : "bg-ink"}`}
                        style={{ width: `${versionUpload.phase === "done" ? 100 : versionUpload.phase === "compress" ? Math.round(versionUpload.percent * 0.15) : 15 + Math.round(versionUpload.percent * 0.85)}%` }}
                      />
                    </span>
                    <span className={`mt-1 block text-xs ${versionUpload.phase === "error" ? "text-vermilionInk font-semibold" : "text-muted"}`} aria-live="polite">
                      {uploadLabel(versionUpload)}
                    </span>
                  </span>
                )}
                <input
                  type="file"
                  accept=".wav,.mp3,audio/wav,audio/mpeg"
                  aria-labelledby="version-file-label"
                  className="sr-only"
                  onChange={(e) => pickVersionFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>
            <div>
              <label htmlFor="version-note" className="block text-sm font-semibold text-ink mb-1.5">
                Un mot pour le client <span className="font-normal text-muted">(facultatif)</span>
              </label>
              <textarea
                id="version-note"
                rows={3}
                maxLength={600}
                value={versionNote}
                onChange={(e) => setVersionNote(e.target.value)}
                aria-describedby="version-note-hint"
                placeholder="Ex : J’ai surtout travaillé le refrain. Écoute au casque si tu peux !"
                className="w-full px-3.5 py-3 rounded-xl bg-surface border border-stoneStrong text-ink placeholder:text-muted resize-y"
              />
              <p id="version-note-hint" className="mt-1 text-sm text-muted">
                Affiché en haut de sa page avant qu’il écoute, et dans l’e-mail de la nouvelle version.
              </p>
            </div>
            {project.price_cents > 0 && !project.is_paid && (
              <p className="text-sm text-muted">
                {project.watermark_enabled
                  ? `L’écoute du client (bip toutes les ${project.watermark_interval_sec} s) sera créée automatiquement.`
                  : "L’écoute du client (sans bip, non téléchargeable) sera créée automatiquement."}
              </p>
            )}
            {versionError && (
              <p role="alert" className="text-sm text-vermilionInk bg-orange-50 border border-orange-200 rounded-xl px-3.5 py-3">
                {versionError}
              </p>
            )}
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <button type="button" onClick={closeVersionDialog} className="min-h-[48px] px-5 rounded-full border border-stone text-sm font-semibold text-ink">
                Annuler
              </button>
              <button
                type="submit"
                disabled={addingVersion}
                className="min-h-[48px] px-6 rounded-full bg-brandStrong text-white text-sm font-bold hover:bg-brandStrong/90 disabled:opacity-60"
              >
                {addingVersion ? uploadStep || "Ajout en cours…" : "Ajouter la version"}
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  );
}
