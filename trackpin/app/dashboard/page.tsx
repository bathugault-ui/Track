"use client";

import { describePeer, shortVersion, useLiveRoom, type LivePeer, type LiveTyping } from "@/lib/liveRoom";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ROUND_CHOICES, roundChoiceLabel } from "@/lib/rounds";
import { uploadVoiceNote } from "@/lib/voiceUpload";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DEMO_STUDIO_KEY, ROUTES, loginUrl } from "@/lib/routes";
import {
  ChevronDown,
  Plus,
  Share2,
  Check,
  ExternalLink,
  Upload,
  LogOut,
  ShieldCheck,
  ArrowLeft,
  Pencil,
  BarChart3,
  ChevronRight,
} from "lucide-react";
import StudioPlayer, { type PlayerTab } from "@/components/StudioPlayer";
import ClientNotifyPanel from "@/components/ClientNotifyPanel";
import ClientActivityPanel from "@/components/ClientActivityPanel";
import MessagesSheet, { MessagesButton } from "@/components/MessagesSheet";
import BottomNav, { type DashSection, type NewAction } from "@/components/BottomNav";
import MiniPlayer from "@/components/MiniPlayer";
import type { PlayerHandle } from "@/components/StudioPlayer";
import { ListMusic as NewProjectIcon, Upload as NewVersionIcon, UserPlus as NewArtistIcon } from "lucide-react";
import { isEmailAddress, NOTIFICATION_LABELS, type NotificationKind } from "@/lib/emailTemplates";
import ThemeToggle from "@/components/ThemeToggle";
import CreatorDashboard from "@/components/CreatorDashboard";
import StudioSettings, { type StudioSavePayload } from "@/components/StudioSettings";
import AlertSettings, { DEFAULT_ALERT_PREFS, type AlertPrefs } from "@/components/AlertSettings";
import PayoutSettings from "@/components/PayoutSettings";
import type { PayoutStatus } from "@/lib/payouts";
import { STUDIO_ALERT_KINDS, type StudioAlertKind } from "@/lib/studioAlertTemplates";
import { StudioHeader } from "@/components/StudioBrand";
import { brandStyle, type StudioBrand } from "@/lib/brand";
import type { FocusTarget } from "@/lib/dashboard";
import Dialog from "@/components/Dialog";
import { ClientActivity, ClientNotification, PreviewStatus, ProjectMessage, ProjectVersion, TrackComment, TrackProject, TrackSection } from "@/lib/types";
import { prefersReducedMotion } from "@/lib/celebrate";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { BrandMark } from "@/components/BrandLogo";
import ShareDialog from "@/components/ShareDialog";
import ProjectEditDialog, { type ProjectEditPayload } from "@/components/ProjectEditDialog";
import SessionCard, { type SessionPayload } from "@/components/SessionCard";
import FeedbackButton from "@/components/FeedbackButton";
import ReferencePanel from "@/components/ReferencePanel";
import StemsPanel from "@/components/StemsPanel";
import NextStep from "@/components/NextStep";
import { showUndo, UndoHost } from "@/components/Undo";
import ArtistPicker from "@/components/ArtistPicker";
import FirstMixCard from "@/components/FirstMixCard";
import { useProjectFiles } from "@/lib/projectFiles";
import OnboardingChecklist, { type OnboardingStep } from "@/components/OnboardingChecklist";
import { isOwnerAccount } from "@/lib/owner";
import { useStudioTasks } from "@/lib/studioTasks";
import { CARD_PAYMENTS } from "@/lib/paymentMode";
import { DEMO_ARTISTS, DEMO_PROJECT_ARTIST, type StudioClient } from "@/lib/artists";
import ArtistsPanel from "@/components/ArtistsPanel";
import {
  BrowserAudio,
  createWatermarkedWavBlob,
  extractPeaksFromFile,
  generateDeterministicPeaks,
} from "@/lib/audioUtils";
import { fitForUpload, fitMessage } from "@/lib/audioCompress";
import { prepareUpload, uploadLabel, type PreparedUpload, type UploadState } from "@/lib/audioUpload";

/** Durée des liens d'écoute de l'original : une longue séance sans recharger la page (renouvelés au besoin). */
const AUDIO_LINK_SECONDS = 6 * 60 * 60;

/** Nom de fichier sûr pour Supabase Storage. */
const safeFileName = (name: string) => name.replace(/[^a-zA-Z0-9._-]/g, "_");

/** Aperçu « nouveau compte » (démo sans base) : tableau de bord vide, comme après une inscription. */
const isFreshDemo = () => typeof window !== "undefined" && (window as unknown as { __tpFresh?: boolean }).__tpFresh === true;

/** Projet d'exemple ouvert depuis « Bien démarrer » : local, jamais enregistré. */
const EXAMPLE_ID = "demo-example";

/** Démo : Lucas a réécouté le refrain plusieurs fois et n'est pas allé jusqu'à la fin (morceau de 12 s, cases de 0,12 s). */
const DEMO_HEAT: number[] = Array.from({ length: 100 }, (_, i) => {
  const plays = i < 42 ? 2 : i < 63 ? 6 : i < 88 ? 2 : 0;
  return plays * 1.2;
});

const INITIAL_DEMO_PROJECT: TrackProject = {
  id: "demo-project-1",
  title: "Nuit Blanche — Mix Master V2 (Démo Studio)",
  created_at: "2026-12-02T10:00:00Z",
  bpm: 124,
  share_token: "demo-studio-2026",
  revision_rounds: 2,
  sections: [
    { t: 0, label: "Intro" },
    { t: 2, label: "Couplet 1" },
    { t: 5, label: "Refrain 1" },
    { t: 8, label: "Couplet 2" },
    { t: 10.5, label: "Outro" },
  ],
  client_email: "lucas@exemple.fr",
  client_notify: true,
  price_cents: 15000,
  currency: "eur",
  is_paid: false,
  watermark_enabled: true,
  watermark_interval_sec: 15,
  has_master: true,
  master_file_name: "Nuit_Blanche_MASTER_24bit.wav",
  master_size_bytes: 61_865_984,
  session_daw: "ableton",
  session_path: "/Users/studio/Musique/Clients/Lucas/Nuit Blanche Project/Nuit Blanche.als",
  session_note: "Voix : Waves CLA-76 + Soothe2. Bus master : Pro-L 2 à -9 LUFS.",
  versions: [
    {
      id: "v1",
      project_id: "demo-project-1",
      label: "V1 · Mix Brut",
      file_path: "demo_v1.wav",
      created_at: "2026-12-02T10:00:00Z",
      duration_seconds: 12,
      lufs_integrated: -16.2,
      peaks: generateDeterministicPeaks("nuit-blanche-v1"),
    },
    {
      id: "v2",
      project_id: "demo-project-1",
      label: "V2 · Master Final",
      file_path: "demo_v2.wav",
      created_at: "2026-12-09T16:30:00Z",
      duration_seconds: 12,
      lufs_integrated: -13.8,
      peaks: generateDeterministicPeaks("nuit-blanche-v2"),
    },
  ],
  comments: [
    {
      id: "c1",
      project_id: "demo-project-1",
      version_label: "V1 · Mix Brut",
      author_name: "Lucas (Artiste)",
      author_role: "client",
      timestamp_sec: 3.2,
      category: "vocal",
      content: "Top l'entrée de voix ici, est-ce qu'on peut ajouter un léger delay ?",
      resolved: true,
      fixed_in_version: "V2 · Master Final",
      created_at: "2026-12-02T18:10:00Z",
    },
    {
      id: "c1-r1",
      project_id: "demo-project-1",
      version_label: "V1 · Mix Brut",
      author_name: "Ingé Son",
      author_role: "creator",
      timestamp_sec: 3.2,
      category: "vocal",
      content: "Delay 1/8 ajouté en V2, avec un peu de filtre pour qu'il reste discret.",
      resolved: false,
      parent_id: "c1",
      created_at: "2026-12-09T16:35:00Z",
    },
    {
      id: "c2",
      project_id: "demo-project-1",
      version_label: "V2 · Master Final",
      author_name: "Sarah (Label)",
      author_role: "client",
      timestamp_sec: 7.8,
      category: "mix",
      content: "Le kick tape super propre sur ce passage, validé pour moi !",
      resolved: true,
    },
    {
      id: "c3",
      project_id: "demo-project-1",
      version_label: "V2 · Master Final",
      author_name: "Lucas (Artiste)",
      author_role: "client",
      timestamp_sec: 9.5,
      end_sec: 11.5,
      category: "arrangement",
      content: "Sur la fin, on peut ouvrir un peu plus les guitares ?",
      resolved: false,
      created_at: "2026-12-09T20:05:00Z",
    },
    {
      id: "c4",
      project_id: "demo-project-1",
      version_label: "V2 · Master Final",
      author_name: "Lucas (Artiste)",
      author_role: "client",
      timestamp_sec: 5.6,
      category: "vocal",
      content: "Sur le refrain, la voix lead est un peu en retrait.",
      resolved: false,
      fix_ready: true,
      created_at: "2026-12-09T20:07:00Z",
    },
  ],
};

const demoVersion = (projectId: string, label: string, seed: string, created_at: string) => ({
  id: `${projectId}-${seed}`,
  project_id: projectId,
  label,
  file_path: `${seed}.wav`,
  duration_seconds: 12,
  lufs_integrated: -14,
  peaks: generateDeterministicPeaks(seed),
  created_at,
});

const demoNote = (
  projectId: string,
  id: string,
  extra: Partial<TrackComment> & Pick<TrackComment, "content" | "author_name" | "created_at">
): TrackComment => ({
  id,
  project_id: projectId,
  version_label: "V1 · Mix",
  author_role: "client",
  timestamp_sec: 4,
  category: "mix",
  resolved: false,
  ...extra,
});

// Projets de démonstration supplémentaires : un exemple par étape du tableau de bord
const OTHER_DEMO_PROJECTS: TrackProject[] = [
  {
    id: "demo-project-2",
    title: "Pluie d’été — Single",
    created_at: "2026-12-08T09:00:00Z",
    bpm: 96,
    share_token: "demo-pluie-2026",
    client_email: "ines@exemple.fr",
    client_notify: true,
    price_cents: 20000,
    currency: "eur",
    is_paid: false,
    watermark_enabled: true,
    watermark_interval_sec: 15,
    has_master: false,
    versions: [demoVersion("demo-project-2", "V1 · Mix", "pluie-v1", "2026-12-08T09:00:00Z")],
    comments: [
      demoNote("demo-project-2", "p2-c1", { author_name: "Inès", content: "La caisse claire est un peu forte au refrain.", timestamp_sec: 5.1, created_at: "2026-12-09T11:00:00Z" }),
      demoNote("demo-project-2", "p2-c2", { author_name: "Inès", category: "vocal", content: "On peut ajouter de la reverb sur la voix lead ?", timestamp_sec: 8.4, created_at: "2026-12-09T11:04:00Z" }),
      demoNote("demo-project-2", "p2-c3", { author_name: "Inès", category: "arrangement", content: "Couper la guitare sur le dernier temps.", timestamp_sec: 10.2, created_at: "2026-12-09T11:06:00Z" }),
      demoNote("demo-project-2", "p2-c3-r1", { author_name: "Ingé Son", author_role: "creator", content: "Je teste les deux options dans la V2.", parent_id: "p2-c3", timestamp_sec: 10.2, created_at: "2026-12-09T15:00:00Z" }),
    ],
  },
  {
    id: "demo-project-3",
    title: "Sable Rouge — Mix final",
    created_at: "2026-11-20T09:00:00Z",
    bpm: 110,
    share_token: "demo-sable-2026",
    price_cents: 9000,
    currency: "eur",
    is_paid: false,
    watermark_enabled: true,
    watermark_interval_sec: 15,
    has_master: true,
    master_file_name: "Sable_Rouge_MASTER.wav",
    master_size_bytes: 41_200_000,
    approved_at: "2026-12-05T18:20:00Z",
    approved_by: "Karim",
    approved_version: "V2 · Final",
    versions: [
      demoVersion("demo-project-3", "V1 · Mix", "sable-v1", "2026-11-20T09:00:00Z"),
      demoVersion("demo-project-3", "V2 · Final", "sable-v2", "2026-12-03T09:00:00Z"),
    ],
    comments: [
      demoNote("demo-project-3", "p3-c1", { author_name: "Karim", content: "Basse un peu plus présente stp.", resolved: true, fixed_in_version: "V2 · Final", created_at: "2026-11-22T10:00:00Z" }),
    ],
  },
  {
    id: "demo-project-4",
    title: "Horizon — EP (4 titres)",
    created_at: "2026-11-02T09:00:00Z",
    bpm: 128,
    share_token: "demo-horizon-2026",
    price_cents: 32000,
    currency: "eur",
    is_paid: true,
    watermark_enabled: true,
    watermark_interval_sec: 15,
    has_master: true,
    master_file_name: "Horizon_EP_MASTER.wav",
    master_size_bytes: 48_900_000,
    approved_at: "2026-11-25T14:00:00Z",
    approved_by: "Nora",
    approved_version: "V3 · Master",
    versions: [
      demoVersion("demo-project-4", "V1 · Mix", "horizon-v1", "2026-11-02T09:00:00Z"),
      demoVersion("demo-project-4", "V2 · Rev", "horizon-v2", "2026-11-12T09:00:00Z"),
      demoVersion("demo-project-4", "V3 · Master", "horizon-v3", "2026-11-24T09:00:00Z"),
    ],
    comments: [],
  },
];

const minutesAgo = (m: number) => new Date(Date.now() - m * 60 * 1000).toISOString();

/** Démonstration : deux conversations, dont des messages du client pas encore lus. */
const demoConversations = (): Record<string, ProjectMessage[]> => ({
  "demo-project-1": [
    { id: "dm-1", author_role: "creator", author_name: "Studio Lumen", body: "Salut Lucas ! La V2 est en ligne : voix remontée et ambiance plus large sur le refrain. Dis-moi ce que tu en penses.", created_at: minutesAgo(26 * 60), read_at: minutesAgo(25 * 60) },
    { id: "dm-2", author_role: "client", author_name: "Lucas", body: "Top, je l’écoute ce soir au casque 🎧", created_at: minutesAgo(25 * 60), read_at: minutesAgo(24 * 60) },
    { id: "dm-3", author_role: "client", author_name: "Lucas", body: "C’est énorme ! Juste une question : tu peux m’envoyer aussi une version instrumentale pour les lives ?", created_at: minutesAgo(35), read_at: null },
  ],
  "demo-project-2": [
    { id: "dm-4", author_role: "client", author_name: "Inès", body: "Hello ! On peut décaler la séance de jeudi à vendredi ?", created_at: "2026-12-09T11:10:00Z", read_at: null },
  ],
});

/** Démonstration : visites et écoutes des clients (« Vu par le client »). */
const ev = (kind: ClientActivity["kind"], created_at: string, version_label?: string): ClientActivity => ({ kind, created_at, version_label });
const DEMO_ACTIVITY: Record<string, ClientActivity[]> = {
  "demo-project-1": [
    ev("open", minutesAgo(38)),
    ev("listen", "2026-12-09T20:01:00Z", "V2 · Master Final"),
    ev("open", "2026-12-09T20:00:00Z"),
    ev("listen", "2026-12-02T18:02:00Z", "V1 · Mix Brut"),
    ev("open", "2026-12-02T18:00:00Z"),
  ],
  // Inès n'est pas revenue depuis la réponse du studio : relance proposée
  "demo-project-2": [ev("listen", "2026-12-09T10:57:00Z", "V1 · Mix"), ev("open", "2026-12-09T10:55:00Z")],
  "demo-project-3": [
    ev("listen", "2026-12-05T18:16:00Z", "V2 · Final"),
    ev("open", "2026-12-05T18:15:00Z"),
    ev("listen", "2026-11-22T09:52:00Z", "V1 · Mix"),
    ev("open", "2026-11-22T09:50:00Z"),
  ],
  "demo-project-4": [
    ev("open", "2026-11-26T10:00:00Z"),
    ev("listen", "2026-11-25T13:40:00Z", "V3 · Master"),
    ev("open", "2026-11-25T13:38:00Z"),
    ev("listen", "2026-11-13T19:00:00Z", "V2 · Rev"),
    ev("open", "2026-11-13T18:58:00Z"),
    ev("listen", "2026-11-03T08:30:00Z", "V1 · Mix"),
    ev("open", "2026-11-03T08:28:00Z"),
  ],
};
const withDemoActivity = (list: TrackProject[]) =>
  list.map((p) => ({ ...p, activity: DEMO_ACTIVITY[p.id] || [], client_id: p.client_id ?? DEMO_PROJECT_ARTIST[p.id] ?? null }));

export default function DashboardPage() {
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const router = useRouter();
  // Accès réservé aux créateurs connectés ; en Mode Démo (pas de base), le studio d'essai s'ouvre directement
  const [authChecked, setAuthChecked] = useState(!isSupabaseConfigured);
  const signedInUserRef = useRef<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const taskStore = useStudioTasks(isSupabaseConfigured ? userId : null);
  const [editProject, setEditProject] = useState<TrackProject | null>(null);
  const closeEditProject = useCallback(() => setEditProject(null), []);

  const [projects, setProjects] = useState<TrackProject[]>(
    isSupabaseConfigured || isFreshDemo() ? [] : withDemoActivity([INITIAL_DEMO_PROJECT, ...OTHER_DEMO_PROJECTS])
  );
  const [artists, setArtists] = useState<StudioClient[]>(isSupabaseConfigured || isFreshDemo() ? [] : DEMO_ARTISTS);
  const [view, setView] = useState<"dashboard" | "project">("dashboard");
  const [studio, setStudio] = useState<StudioBrand>({
    name: "Studio Lumen",
    tagline: "Mixage & mastering",
    contact: "contact@studio-lumen.fr",
    payment_info: "Virement : FR76 3000 6000 0112 3456 7890 189\nPayPal : paypal.me/studiolumen",
    accent: "#4F46E5",
  });
  // E-mails envoyés au client, par projet (Mode Démo : historique simulé)
  const [notifications, setNotifications] = useState<Record<string, ClientNotification[]>>(() =>
    isSupabaseConfigured
      ? {}
      : {
          [INITIAL_DEMO_PROJECT.id]: [
            {
              id: "n-demo-2",
              project_id: INITIAL_DEMO_PROJECT.id,
              kind: "new_version",
              recipient: "lucas@exemple.fr",
              status: "sent",
              created_at: new Date(Date.now() - 26 * 3600 * 1000).toISOString(),
              demo: true,
            },
            {
              id: "n-demo-1",
              project_id: INITIAL_DEMO_PROJECT.id,
              kind: "invite",
              recipient: "lucas@exemple.fr",
              status: "sent",
              created_at: new Date(Date.now() - 4 * 24 * 3600 * 1000).toISOString(),
              demo: true,
            },
          ],
        }
  );
  // Messagerie studio ↔ client, par projet
  const [messages, setMessages] = useState<Record<string, ProjectMessage[]>>(() => (isSupabaseConfigured ? {} : demoConversations()));
  // Messages du client non lus, par projet (projets réels : compté en base, même conversation fermée)
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const [messagesOpen, setMessagesOpen] = useState(false);
  // Barre d'onglets du bas (téléphone) : section du tableau de bord affichée
  const [dashSection, setDashSection] = useState<DashSection>("todo");
  const [taskCount, setTaskCount] = useState(0);
  // Mini-lecteur : le projet écouté reste ouvert en arrière-plan quand on revient au tableau de bord
  const [player, setPlayer] = useState<PlayerHandle | null>(null);
  // Toucher le mini-lecteur ouvre le lecteur plein écran du projet
  const [fullPlayerRequest, setFullPlayerRequest] = useState(0);
  const [miniActive, setMiniActive] = useState(false);
  // Raccourcis du bouton + : ouvrir « Ajouter une version » ou « Nouvel artiste »
  const [versionRequest, setVersionRequest] = useState(0);
  const [artistRequest, setArtistRequest] = useState(0);
  // Une demande ne sert qu'une fois : sinon elle se rejouerait à la prochaine ouverture
  useEffect(() => {
    if (!versionRequest && !artistRequest) return;
    const t = window.setTimeout(() => {
      setVersionRequest(0);
      setArtistRequest(0);
    }, 800);
    return () => window.clearTimeout(t);
  }, [versionRequest, artistRequest]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messagesError, setMessagesError] = useState("");
  const [studioSettingsOpen, setStudioSettingsOpen] = useState(false);
  // « Te prévenir toi aussi » : alertes e-mail du studio
  const [alertPrefs, setAlertPrefs] = useState<AlertPrefs>(DEFAULT_ALERT_PREFS);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const closeAlerts = useCallback(() => setAlertsOpen(false), []);
  // « Recevoir les paiements » : compte Stripe du studio (démo : simulé dans le navigateur)
  const [payout, setPayout] = useState<PayoutStatus>({ state: "none", feePercent: 0, configured: true });
  const [payoutsOpen, setPayoutsOpen] = useState(false);
  const closePayouts = useCallback(() => setPayoutsOpen(false), []);
  // Lien reçu par e-mail : /dashboard?projet=<id>&ouvrir=messages|notes|approval, ou ?reglages=alertes|paiements
  const deepLinkRef = useRef<{ projet?: string; ouvrir?: string; reglages?: string } | null>(null);
  const closeStudioSettings = useCallback(() => setStudioSettingsOpen(false), []);
  const [selectedProjectId, setSelectedProjectId] = useState<string>(INITIAL_DEMO_PROJECT.id);
  // Carte d'écoute du client, par projet puis par version (100 cases, dixièmes de seconde)
  const [listenHeat, setListenHeat] = useState<Record<string, Record<string, number[]>>>({
    [INITIAL_DEMO_PROJECT.id]: { "V2 · Master Final": DEMO_HEAT },
  });
  const [previewRole, setPreviewRole] = useState<"creator" | "client">("creator");
  // « Vue client » : réservée aux comptes listés dans NEXT_PUBLIC_CLIENT_PREVIEW_USERS (identifiants Supabase),
  // toujours visible dans la démo, jamais dans la démo bêta (NEXT_PUBLIC_STUDIO_ONLY=on)
  const canPreviewClient =
    process.env.NEXT_PUBLIC_STUDIO_ONLY !== "on" &&
    (!isSupabaseConfigured ||
      Boolean(userId && (process.env.NEXT_PUBLIC_CLIENT_PREVIEW_USERS || "").split(",").map((v) => v.trim()).includes(userId)));
  const [copiedLink, setCopiedLink] = useState(false);
  // Fenêtre de partage du lien client (ouverte aussi juste après la création d'un projet)
  const [share, setShare] = useState<{ open: boolean; justCreated: boolean }>({ open: false, justCreated: false });

  // Formulaire création projet
  const [showNewModal, setShowNewModal] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  // Saisie libre (texte) : on peut effacer le champ et retaper sans que « 0 » revienne
  const [newBpmText, setNewBpmText] = useState("120");
  const [newPriceText, setNewPriceText] = useState("150");
  const newBpm = (() => {
    const v = Math.round(Number(newBpmText.replace(",", ".")));
    return Number.isFinite(v) && v >= 40 && v <= 260 ? v : 120;
  })();
  const newPriceEur = (() => {
    const v = Number(newPriceText.replace(/\s/g, "").replace(",", "."));
    return Number.isFinite(v) && v > 0 ? Math.min(10000, v) : 0;
  })();
  const [newClientEmail, setNewClientEmail] = useState("");
  // « Pour qui ? » : "" aucun, "new" nouvel artiste, sinon id d'un artiste existant
  const [newArtistId, setNewArtistId] = useState("");
  const [newArtistName, setNewArtistName] = useState("");
  const [newRounds, setNewRounds] = useState<number | null>(null);
  const [newInvite, setNewInvite] = useState(true);
  // Bip sur l'écoute du client avant paiement (au choix du créateur)
  const [newBeep, setNewBeep] = useState(true);
  const [newFile, setNewFile] = useState<File | null>(null);
  const [creating, setCreating] = useState(false);
  const [createStep, setCreateStep] = useState("");
  const [createError, setCreateError] = useState("");
  const [dragOver, setDragOver] = useState(false);
  // La zone « aspire » le fichier déposé : petite secousse rejouée à chaque fichier
  const [dropPulse, setDropPulse] = useState(0);
  const dropZoneRef = useRef<HTMLLabelElement | null>(null);
  useEffect(() => {
    const el = dropZoneRef.current;
    if (!dropPulse || !el?.animate || prefersReducedMotion()) return;
    el.animate([{ scale: "1.04" }, { scale: "0.94", offset: 0.4 }, { scale: "1" }], { duration: 500, easing: "cubic-bezier(0.34, 1.56, 0.64, 1)" });
  }, [dropPulse]);
  const [statusMessage, setStatusMessage] = useState("");
  // Choix du fichier : le titre (et le tempo s'il figure dans le nom) se remplissent tout seuls
  const pickNewFile = (file: File | null) => {
    setNewFile(file);
    if (!file) return;
    const base = file.name.replace(/\.[a-z0-9]{2,5}$/i, "");
    const bpm = base.match(/(\d{2,3})\s*bpm/i);
    if (bpm && +bpm[1] >= 40 && +bpm[1] <= 260) setNewBpmText(String(+bpm[1]));
    if (!newTitle.trim()) {
      const clean = base.replace(/(\d{2,3})\s*bpm/i, "").replace(/[_]+/g, " ").replace(/\s+-\s+|\s{2,}/g, " — ").replace(/\s+/g, " ").trim();
      setNewTitle(clean.slice(0, 120));
    }
  };

  // Envoi anticipé : le mix part (compressé en FLAC, par morceaux) dès qu'il est choisi,
  // pendant que le studio remplit le reste du formulaire. Le projet garde l'identifiant prévu.
  const newProjectIdRef = useRef<string>("");
  const preUploadRef = useRef<PreparedUpload | null>(null);
  const preUploadUsedRef = useRef(false);
  const [preUpload, setPreUpload] = useState<UploadState | null>(null);
  useEffect(() => {
    const prev = preUploadRef.current;
    if (prev && prev.original !== newFile) {
      if (!preUploadUsedRef.current) void prev.cancel();
      preUploadRef.current = null;
      setPreUpload(null);
    }
    if (preUploadRef.current && newFile && preUploadRef.current.original === newFile) {
      const keep = preUploadRef.current.subscribe(setPreUpload);
      return () => {
        keep();
      };
    }
    if (!newFile || preUploadRef.current || !/\.(wav|mp3)$/i.test(newFile.name)) return;
    const live = Boolean(isSupabaseConfigured && supabase && userEmail && userId);
    newProjectIdRef.current = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : "";
    if (live && !newProjectIdRef.current) return; // navigateur très ancien : envoi classique à la création
    preUploadUsedRef.current = false;
    const job = prepareUpload({ file: newFile, bucket: "audio-originals", folder: `${userId || "demo"}/${newProjectIdRef.current || "local"}` });
    preUploadRef.current = job;
    const unsub = job.subscribe(setPreUpload);
    return () => unsub();
  }, [newFile, userEmail, userId]);

  const activeProject: TrackProject | undefined =
    projects.find((p) => p.id === selectedProjectId) || projects[0];

  // ---------- Bien démarrer ----------
  const onboardingKey = `wave-onboarding:${userId || "demo"}`;
  const [onboarding, setOnboarding] = useState<{ shared?: boolean; hidden?: boolean }>({});
  useEffect(() => {
    try {
      setOnboarding(JSON.parse(localStorage.getItem(onboardingKey) || "{}"));
    } catch {
      setOnboarding({});
    }
  }, [onboardingKey]);
  const patchOnboarding = (patch: { shared?: boolean; hidden?: boolean }) =>
    setOnboarding((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(onboardingKey, JSON.stringify(next));
      } catch {
        /* navigation privée */
      }
      return next;
    });
  const ownProjects = projects.filter((p) => p.id !== EXAMPLE_ID);
  const hasExample = projects.some((p) => p.id === EXAMPLE_ID);
  const onboardingSteps: OnboardingStep[] = [
    {
      id: "project",
      title: "Déposez un premier mix",
      text: "Un WAV ou un MP3, et votre prix si le client doit régler avant le master.",
      done: ownProjects.length > 0,
      action: { label: "Créer un projet", onClick: () => openNewProject() },
    },
    {
      id: "share",
      title: "Envoyez le lien à votre client",
      text: "Il écoute dans son navigateur, sans compte à créer.",
      done: Boolean(onboarding.shared) || ownProjects.some((p) => (p.activity || []).some((a) => a.kind === "open")),
      action: ownProjects[0]
        ? {
            label: "Copier le lien client",
            onClick: () => {
              void copyShareUrl(ownProjects[0]);
              patchOnboarding({ shared: true });
            },
          }
        : undefined,
    },
    {
      id: "feedback",
      title: "Recevez ses retours",
      text: "Il touche l’onde pour noter pile au bon moment, à l’écrit ou en vocal.",
      done: ownProjects.some((p) => p.comments.some((c) => c.author_role === "client")),
      action: !hasExample ? { label: "Voir à quoi ça ressemble", onClick: () => openExample() } : undefined,
    },
    {
      id: "reply",
      title: "Répondez ou envoyez une V2",
      text: "Répondez note par note, puis déposez la version corrigée : il compare au même endroit.",
      done: ownProjects.some((p) => p.versions.length > 1 || p.comments.some((c) => c.author_role === "creator" && c.parent_id)),
      action: (() => {
        const target = ownProjects.find((p) => p.comments.some((c) => c.author_role === "client"));
        return target ? { label: "Ouvrir le projet", onClick: () => openProject(target.id) } : undefined;
      })(),
    },
  ];
  const showOnboarding =
    !onboarding.hidden && onboardingSteps.some((s) => !s.done) && (!isSupabaseConfigured || Boolean(userEmail));

  const openExample = () => {
    setProjects((prev) =>
      prev.some((p) => p.id === EXAMPLE_ID)
        ? prev
        : [...prev, { ...withDemoActivity([INITIAL_DEMO_PROJECT])[0], id: EXAMPLE_ID, title: "Exemple · Nuit Blanche", share_token: "demo-example" }]
    );
    openProject(EXAMPLE_ID);
  };
  const removeExample = () => {
    setProjects((prev) => prev.filter((p) => p.id !== EXAMPLE_ID));
    setView("dashboard");
  };

  // Références du client et stems du projet ouvert
  const projectFiles = useProjectFiles(
    view !== "project" || !activeProject
      ? null
      : isSupabaseConfigured && supabase && !activeProject.id.startsWith("demo") && !activeProject.id.startsWith("local")
      ? { kind: "creator", projectId: activeProject.id }
      : { kind: "demo", projectId: activeProject.id }
  );

  // ---------- En direct avec le client du projet ouvert ----------
  const liveEnabled = Boolean(
    isSupabaseConfigured && supabase && userEmail && view === "project" && activeProject && !activeProject.id.startsWith("demo") && !activeProject.id.startsWith("local")
  );
  const messagesOpenRef = useRef(false);
  messagesOpenRef.current = messagesOpen;
  const room = useLiveRoom({
    token: activeProject?.share_token,
    role: "creator",
    name: studio.name?.trim() || "Le studio",
    enabled: liveEnabled,
    onSignal: (sig) => {
      const id = activeProject?.id;
      if (!id) return;
      if (sig === "message" || sig === "read") {
        void loadMessages(id, sig === "message" && messagesOpenRef.current).then(() => {
          if (sig === "message" && messagesOpenRef.current) room.signal("read");
        });
      } else if (sig === "note") void reloadComments(id);
    },
  });
  // « Je suis dessus » : projet ouvert et page visible, le client voit que le studio y travaille
  const workingProjectId = liveEnabled && activeProject ? activeProject.id : null;
  useEffect(() => {
    if (!workingProjectId || !supabase) return;
    let last = 0;
    const beat = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < 60_000) return;
      last = Date.now();
      void supabase!.from("projects").update({ studio_working_at: new Date().toISOString() }).eq("id", workingProjectId);
    };
    beat();
    const timer = window.setInterval(beat, 4 * 60_000);
    document.addEventListener("visibilitychange", beat);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", beat);
    };
  }, [workingProjectId]);

  // Démonstration : un client fictif écoute, écrit, répond
  const [demoPeer, setDemoPeer] = useState<LivePeer | null>(null);
  const [demoTyping, setDemoTyping] = useState<LiveTyping | null>(null);
  useEffect(() => {
    if (liveEnabled || view !== "project" || !activeProject) {
      setDemoPeer(null);
      return;
    }
    const v = activeProject.versions[activeProject.versions.length - 1];
    const length = Math.max(6, Math.floor(Number(v?.duration_seconds) || 12));
    let at = 0;
    const start = window.setTimeout(() => setDemoPeer({ role: "client", name: "Lucas", activity: "here" }), 1500);
    const timer = window.setInterval(() => {
      at = (at + 1) % length;
      setDemoPeer({ role: "client", name: "Lucas", activity: "listening", version: v?.label, at });
    }, 1000);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(timer);
    };
  }, [liveEnabled, view, activeProject?.id, activeProject?.versions.length]);
  const peer = liveEnabled ? room.peer : demoPeer;
  const peerTyping = liveEnabled ? room.typing : demoTyping;
  const fmtLive = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
  const livePeerView =
    peer || peerTyping
      ? {
          text: describePeer(peer, peerTyping, fmtLive) || "",
          name: peerTyping?.name || peer?.name || "Client",
          at: peerTyping?.where === "note" ? peerTyping.at ?? peer?.at : peer?.at,
          version: peer?.version,
          writing: peerTyping?.where === "note" || peer?.activity === "writing-note",
        }
      : null;

  // Onglet du projet à ouvrir (une tâche « Répondre » ouvre les notes, « Déposer le master » la livraison…)
  const [playerTab, setPlayerTab] = useState<{ tab: PlayerTab; at: number }>();
  const openProject = (projectId: string, focus?: FocusTarget) => {
    // Autre projet : le mini-lecteur s'arrête (le lecteur affiché prend le relais)
    if (projectId !== selectedProjectId) player?.audio.pause();
    setMiniActive(false);
    setSelectedProjectId(projectId);
    setPlayerTab({
      tab: focus === "client" ? "client" : focus === "master" || focus === "approval" ? "delivery" : "notes",
      at: Date.now(),
    });
    setPreviewRole("creator");
    setView("project");
    if (focus === "messages") {
      window.scrollTo({ top: 0 });
      void openMessages(projectId);
      return;
    }
    const target = focus === "client" ? "client-title" : focus === "notes" ? "notes-title" : focus === "master" ? "delivery-title" : focus === "approval" ? "approval-title" : null;
    window.setTimeout(() => {
      const el = target ? document.getElementById(target) : null;
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      else window.scrollTo({ top: 0 });
      (el || document.getElementById("track-title"))?.setAttribute("tabindex", "-1");
      (el || document.getElementById("track-title"))?.focus({ preventScroll: true });
    }, 80);
  };

  useEffect(() => {
    if (view === "project" && activeProject && isRealProject(activeProject)) void loadNotifications(activeProject.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, activeProject?.id]);

  const backToDashboard = () => {
    // Un morceau joue : il continue dans le mini-lecteur
    setMiniActive(Boolean(player && !player.audio.paused));
    setMessagesOpen(false);
    setView("dashboard");
    setPreviewRole("creator");
    window.scrollTo({ top: 0 });
  };

  const handleSignedIn = (user: { id: string; email: string | null }) => {
    if (signedInUserRef.current === user.id) return;
    signedInUserRef.current = user.id;
    setUserId(user.id);
    setUserEmail(user.email || "");
    setView("dashboard");
    loadUserProjects(user.id);
    loadStudio(user.id, user.email);
    void loadPayouts().catch(() => undefined);
  };

  const signingOutRef = useRef(false);
  const handleSignOut = async () => {
    signingOutRef.current = true;
    await supabase?.auth.signOut();
    signedInUserRef.current = null;
    setUserId(null);
    setUserEmail(null);
    setProjects([]);
    router.replace(ROUTES.home);
  };

  // Mode Démo : nom de studio choisi sur l'écran d'inscription
  useEffect(() => {
    if (isSupabaseConfigured) return;
    try {
      const name = sessionStorage.getItem(DEMO_STUDIO_KEY);
      if (name) setStudio((prev) => ({ ...prev, name, tagline: null, logo_url: null }));
    } catch {
      /* stockage indisponible : nom de démonstration par défaut */
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    // Pas connecté : direction la page de connexion, qui ramènera ici
    const toLogin = () => router.replace(loginUrl(window.location.pathname + window.location.search));

    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user) {
        handleSignedIn({ id: data.session.user.id, email: data.session.user.email ?? null });
        setAuthChecked(true);
      } else toLogin();
    });
    // Lien de confirmation ouvert depuis l'e-mail, ou déconnexion depuis un autre onglet
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session?.user) handleSignedIn({ id: session.user.id, email: session.user.email ?? null });
      else if (event === "SIGNED_OUT") {
        signedInUserRef.current = null;
        setUserEmail(null);
        if (!signingOutRef.current) toLogin();
      }
    });
    return () => sub.subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Version vue par le créateur : original sans bip (lien signé, bucket privé) + écoute protégée
  const mapOwnerVersion = async (v: Record<string, unknown>): Promise<ProjectVersion> => {
    const filePath = String(v.file_path);
    const previewPath = v.preview_path ? String(v.preview_path) : null;
    const { data: signed } = await supabase!.storage
      .from("audio-originals")
      .createSignedUrl(filePath, AUDIO_LINK_SECONDS);
    return {
      id: String(v.id),
      project_id: String(v.project_id),
      label: String(v.label),
      file_path: filePath,
      master_file_path: v.master_file_path ? String(v.master_file_path) : null,
      preview_path: previewPath,
      preview_status: (v.preview_status as PreviewStatus) || "pending",
      preview_url: previewPath
        ? supabase!.storage.from("audio-previews").getPublicUrl(previewPath).data.publicUrl
        : undefined,
      audio_url: signed?.signedUrl,
      duration_seconds: Number(v.duration_seconds || 0),
      lufs_integrated: Number(v.lufs_integrated || -14),
      peaks: Array.isArray(v.peaks) ? (v.peaks as number[]) : [],
      studio_note: v.studio_note ? String(v.studio_note) : null,
      created_at: v.created_at ? String(v.created_at) : undefined,
    };
  };

  // Demande au serveur de (re)générer l'écoute protégée d'une version
  const requestPreview = async (versionId: string): Promise<string | null> => {
    const { data: session } = await supabase!.auth.getSession();
    const res = await fetch("/api/previews", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.session?.access_token || ""}`,
      },
      body: JSON.stringify({ versionId }),
    });
    if (res.ok) return null;
    const body = await res.json().catch(() => ({}));
    return String(body.error || `erreur ${res.status}`);
  };

  const loadUserProjects = async (userId: string) => {
    if (!supabase) return;
    const { data: rows } = await supabase
      .from("projects")
      .select("*, project_versions(*), comments(*)")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (rows && rows.length > 0) {
      const mapped: TrackProject[] = await Promise.all(rows.map(async (r) => ({
        id: r.id,
        user_id: r.user_id,
        title: r.title,
        bpm: Number(r.bpm),
        share_token: r.share_token,
        price_cents: r.price_cents,
        currency: r.currency,
        is_paid: r.is_paid,
        watermark_enabled: r.watermark_enabled,
        watermark_interval_sec: r.watermark_interval_sec,
        has_master: Boolean(r.master_file_path),
        master_file_name: r.master_file_name,
        master_size_bytes: r.master_size_bytes,
        created_at: r.created_at,
        approved_at: r.approved_at,
        approved_by: r.approved_by,
        approved_version: r.approved_version,
        client_email: r.client_email,
        client_id: r.client_id ?? null,
        client_notify: r.client_notify,
        client_unsubscribed_at: r.client_unsubscribed_at,
        session_daw: r.session_daw ?? null,
        session_path: r.session_path ?? null,
        session_note: r.session_note ?? null,
        sections: Array.isArray(r.sections) ? (r.sections as TrackSection[]) : [],
        // Versions dans l'ordre d'ajout : V1, V2, V3…
        versions: (
          await Promise.all(((r.project_versions || []) as Record<string, unknown>[]).map(mapOwnerVersion))
        ).sort((a, b) => (a.created_at || "").localeCompare(b.created_at || "")),
        comments: (r.comments || []) as TrackComment[],
      })));
      setProjects(mapped);
      void loadActivity();
      void loadArtists(userId);
      // On garde le projet affiché s'il existe toujours
      setSelectedProjectId((prev) => (mapped.some((p) => p.id === prev) ? prev : mapped[0].id));
    } else {
      setProjects([]);
      setView("dashboard");
    }
  };

  const loadArtists = async (userId: string) => {
    if (!supabase) return;
    const { data, error } = await supabase
      .from("studio_clients")
      .select("id, name, email, token, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: true });
    if (!error && data) setArtists(data as StudioClient[]);
  };

  const loadStudio = async (userId: string, email?: string | null) => {
    if (!supabase) return;
    const { data } = await supabase
      .from("profiles")
      .select("studio_name, studio_tagline, studio_contact, studio_accent, studio_logo_path, alert_email, alert_kinds")
      .eq("id", userId)
      .single();
    setAlertPrefs({
      email: data?.alert_email || null,
      kinds: Array.isArray(data?.alert_kinds)
        ? STUDIO_ALERT_KINDS.filter((k) => (data!.alert_kinds as string[]).includes(k))
        : DEFAULT_ALERT_PREFS.kinds,
    });
    setStudio({
      name: data?.studio_name || (email ? email.split("@")[0] : "Mon studio"),
      tagline: data?.studio_tagline,
      contact: data?.studio_contact,
      payment_info: null,
      accent: data?.studio_accent,
      logo_path: data?.studio_logo_path,
      logo_url: data?.studio_logo_path
        ? supabase.storage.from("studio-logos").getPublicUrl(data.studio_logo_path).data.publicUrl
        : null,
    });
    const { data: pay } = await supabase.from("profiles").select("studio_payment_info").eq("id", userId).maybeSingle();
    if (pay) setStudio((prev) => ({ ...prev, payment_info: (pay as { studio_payment_info?: string | null }).studio_payment_info ?? null }));
  };

  // --- Paiements (Stripe Connect)
  const payoutApi = async (init?: { action: "onboard" | "dashboard"; country?: string }) => {
    const { data: session } = await supabase!.auth.getSession();
    const res = await fetch("/api/payouts", {
      method: init ? "POST" : "GET",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.session?.access_token ?? ""}` },
      body: init ? JSON.stringify(init) : undefined,
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || "Stripe n’a pas répondu. Réessayez dans un instant.");
    return body;
  };

  const loadPayouts = async () => {
    if (!isSupabaseConfigured || !supabase) return;
    setPayout((await payoutApi()) as PayoutStatus);
  };

  const handleConnectPayouts = async (country: string) => {
    if (!(isSupabaseConfigured && supabase && userEmail)) {
      // Démo : pas de Stripe, on simule un compte prêt
      setPayout((prev) => ({ ...prev, state: "active", country, payoutsEnabled: true }));
      setStatusMessage("Paiements activés (simulation de la démo).");
      return;
    }
    const { url } = await payoutApi({ action: "onboard", country });
    window.location.href = url;
  };

  const handleOpenStripe = async () => {
    if (!(isSupabaseConfigured && supabase && userEmail)) throw new Error("Dans la démo, l’espace Stripe ne s’ouvre pas.");
    const { url } = await payoutApi({ action: "dashboard" });
    window.location.href = url;
  };

  const handleSaveAlerts = async (prefs: AlertPrefs) => {
    const isLoggedIn = Boolean(isSupabaseConfigured && supabase && userEmail);
    if (isLoggedIn) {
      const userId = await currentUserId();
      if (!userId) throw new Error("Session expirée : reconnectez-vous.");
      const { error } = await supabase!
        .from("profiles")
        .update({ alert_email: prefs.email, alert_kinds: prefs.kinds as StudioAlertKind[] })
        .eq("id", userId);
      if (error) throw new Error("L’enregistrement a échoué. Vérifiez l’adresse.");
    }
    setAlertPrefs(prefs);
    setStatusMessage(
      prefs.kinds.length === 0
        ? "Alertes e-mail désactivées."
        : `Alertes enregistrées : ${prefs.kinds.length} type${prefs.kinds.length > 1 ? "s" : ""}, sur ${prefs.email || userEmail || "l’adresse du compte"}.`
    );
  };

  // Lecture du lien profond une seule fois, puis application dès que les projets sont là
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const link = { projet: q.get("projet") || undefined, ouvrir: q.get("ouvrir") || undefined, reglages: q.get("reglages") || undefined };
    if (link.projet || link.reglages) {
      deepLinkRef.current = link;
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  useEffect(() => {
    const link = deepLinkRef.current;
    if (!link || !authChecked) return;
    if (link.reglages === "alertes") {
      deepLinkRef.current = null;
      setAlertsOpen(true);
      return;
    }
    // Retour de Stripe (?reglages=paiements) : on montre l'état à jour du compte
    if (link.reglages === "paiements") {
      deepLinkRef.current = null;
      setPayoutsOpen(true);
      void loadPayouts().catch(() => undefined);
      return;
    }
    if (link.projet && projects.some((p) => p.id === link.projet)) {
      deepLinkRef.current = null;
      const focus = (["messages", "notes", "approval"] as const).find((f) => f === link.ouvrir);
      openProject(link.projet, focus);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authChecked, projects]);

  const handleSaveStudio = async ({ logo, ...fields }: StudioSavePayload) => {
    const isLoggedIn = Boolean(isSupabaseConfigured && supabase && userEmail);
    if (!isLoggedIn) {
      // Démo : tout reste dans le navigateur
      setStudio((prev) => ({
        ...prev,
        ...fields,
        logo_url: logo === "remove" ? null : logo instanceof File ? URL.createObjectURL(logo) : prev.logo_url,
      }));
      setStatusMessage("Page client mise à jour.");
      return;
    }
    const userId = await currentUserId();
    if (!userId) throw new Error("Session expirée : reconnectez-vous.");
    let logoPath = studio.logo_path ?? null;
    if (logo instanceof File) {
      const ext = logo.type === "image/png" ? "png" : logo.type === "image/webp" ? "webp" : "jpg";
      const path = `${userId}/logo-${Date.now()}.${ext}`;
      const { error } = await supabase!.storage.from("studio-logos").upload(path, logo, { contentType: logo.type, upsert: false });
      if (error) throw new Error("Le logo n'a pas pu être envoyé (PNG, JPEG ou WebP, 1 Mo maximum).");
      logoPath = path;
    } else if (logo === "remove") {
      logoPath = null;
    }
    const { error } = await supabase!
      .from("profiles")
      .update({
        studio_name: fields.name,
        studio_tagline: fields.tagline || null,
        studio_contact: fields.contact || null,
        studio_payment_info: fields.payment_info || null,
        studio_accent: fields.accent,
        studio_logo_path: logoPath,
      })
      .eq("id", userId);
    if (error) {
      if (logo instanceof File && logoPath) await supabase!.storage.from("studio-logos").remove([logoPath]);
      throw new Error("L'enregistrement a échoué. Vérifiez les champs.");
    }
    // L'ancien logo n'est plus utilisé
    if (studio.logo_path && studio.logo_path !== logoPath) {
      await supabase!.storage.from("studio-logos").remove([studio.logo_path]);
    }
    await loadStudio(userId, userEmail);
    setStatusMessage("Page client mise à jour.");
  };

  const resetNewForm = () => {
    setNewTitle("");
    setNewFile(null);
    setPreUpload(null);
    setNewClientEmail("");
    setNewArtistId("");
    setNewArtistName("");
    setNewBeep(true);
    setNewRounds(null);
  };

  /** Choix de l'artiste : prix, tours et bip repris de son dernier projet. */
  const pickNewArtist = (id: string) => {
    setNewArtistId(id);
    const last = projects.find((p) => p.client_id === id && id);
    if (last) {
      setNewPriceText(String(Math.round(last.price_cents / 100)));
      setNewRounds(last.revision_rounds ?? null);
      setNewBeep(last.watermark_enabled);
    }
  };

  /** Ouvre « Nouveau projet », avec un artiste déjà choisi depuis sa fiche. */
  const openNewProject = (artistId?: string) => {
    setCreateError("");
    if (artistId) pickNewArtist(artistId);
    setShowNewModal(true);
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const pickedArtist = artists.find((a) => a.id === newArtistId);
    const isNewArtist = newArtistId === "new" || artists.length === 0;
    const newName = isNewArtist ? newArtistName.trim().slice(0, 80) : "";
    const clientEmail = (pickedArtist ? pickedArtist.email : isNewArtist ? newClientEmail.trim().toLowerCase() : "") || null;
    if (clientEmail && !isEmailAddress(clientEmail)) {
      setCreateError("L’adresse e-mail du client n’est pas valide.");
      return;
    }
    setCreateError("");
    setCreating(true);

    try {
      let peaks = generateDeterministicPeaks(newTitle);
      let duration = 12;
      let localUrl: string | undefined = undefined;
      let decoded: BrowserAudio | null = null;
      // Fichier envoyé : le mix, compressé sans perte en FLAC s'il dépasse la limite du stockage
      let uploadFile: File | null = newFile;
      let uploadedPath = "";
      let fitNote = "";

      if (newFile) {
        if (!/\.(wav|mp3)$/i.test(newFile.name)) {
          setCreateError("Format non pris en charge : importez un fichier WAV ou MP3.");
          return;
        }
        const extracted = await extractPeaksFromFile(newFile);
        peaks = extracted.peaks;
        duration = extracted.duration;
        decoded = extracted.audio;
        // L'envoi anticipé est presque toujours fini ici ; sinon on attend la fin en montrant la progression
        const live = Boolean(isSupabaseConfigured && supabase && userEmail && userId);
        let job = preUploadRef.current?.original === newFile ? preUploadRef.current : null;
        // Préparé avant la connexion (ou sans identifiant prévu) : on renvoie au bon endroit
        if (job && live && !(newProjectIdRef.current && job.folder === `${userId}/${newProjectIdRef.current}`)) {
          void job.cancel();
          job = null;
        }
        if (!job) {
          newProjectIdRef.current = live && typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : "";
          job = prepareUpload({ file: newFile, bucket: "audio-originals", folder: `${userId || "demo"}/${newProjectIdRef.current || "local"}` });
          preUploadRef.current = job;
          job.subscribe(setPreUpload);
        }
        const unsubStep = job.subscribe((st) => setCreateStep(uploadLabel(st)));
        try {
          const res = await job.done;
          preUploadUsedRef.current = true;
          uploadFile = res.file;
          uploadedPath = res.path;
          fitNote = fitMessage(res.fit);
        } catch (err) {
          setCreateError(err instanceof Error && err.message !== "cancelled" ? err.message : "L’envoi du fichier a échoué. Réessayez.");
          preUploadRef.current = null;
          setPreUpload(null);
          return;
        } finally {
          unsubStep();
        }
        localUrl = URL.createObjectURL(uploadFile);
      }

      if (isSupabaseConfigured && supabase && userEmail) {
        const { data: userData } = await supabase.auth.getUser();
        const userId = userData.user?.id;
        if (userId) {
          // Nouvel artiste : créé d'abord (le projet rejoint son espace)
          let clientId: string | null = pickedArtist?.id ?? null;
          if (newName) {
            const { data: a, error: aErr } = await supabase
              .from("studio_clients")
              .insert({ user_id: userId, name: newName, email: clientEmail })
              .select("id")
              .single();
            if (a) clientId = a.id;
            else if (clientEmail) {
              // Un artiste a déjà cet e-mail : on le réutilise
              const { data: ex } = await supabase.from("studio_clients").select("id").eq("user_id", userId).eq("email", clientEmail).maybeSingle();
              clientId = ex?.id ?? null;
            }
            if (!clientId) {
              setCreateError(aErr ? "L’artiste n’a pas pu être créé. Réessayez." : "Artiste introuvable.");
              return;
            }
          }
          const { data: created, error } = await supabase
            .from("projects")
            .insert({
              ...(uploadedPath && newProjectIdRef.current ? { id: newProjectIdRef.current } : {}),
              user_id: userId,
              client_id: clientId,
              title: newTitle.trim(),
              bpm: newBpm,
              price_cents: Math.round(newPriceEur * 100),
              watermark_enabled: newBeep,
              client_email: clientEmail,
              revision_rounds: newRounds,
            })
            .select()
            .single();

          if (!error && created) {
            // Fichier rattaché à ce projet : un nouvel essai repartira d'un envoi neuf
            preUploadRef.current = null;
            newProjectIdRef.current = "";
            let previewFailed = false;
            if (uploadFile) {
            // 1. L'original est déjà dans le bucket PRIVÉ (envoi anticipé, jamais accessible au client)
            const filePath = uploadedPath;
            if (!filePath.startsWith(`${userId}/`)) {
              setCreateError("Échec de l'envoi du fichier. Réessayez.");
              await supabase.from("projects").delete().eq("id", created.id);
              return;
            }

            // Projet payant : une copie d'écoute MP3 (avec ou sans bip) est créée pour le client
            const watermark = newPriceEur > 0;
            const { data: version } = await supabase
              .from("project_versions")
              .insert({
                project_id: created.id,
                label: "V1 · Mix",
                file_path: filePath,
                duration_seconds: duration,
                peaks,
                preview_status: watermark ? "pending" : "none",
              })
              .select("id")
              .single();

            // 2. Le serveur génère l'écoute protégée (bip incrusté dans un MP3)
            if (version && watermark) {
              setCreateStep(newBeep ? "Création de l'écoute du client (bip incrusté)…" : "Création de l'écoute du client…");
              const previewError = await requestPreview(version.id);
              if (previewError) {
                previewFailed = true;
                setCreateError(
                  `Projet créé, mais l'écoute du client a échoué : ${previewError}. Utilisez « Régénérer l'écoute du client » dans la section Master.`
                );
              }
            }
            }

            await loadUserProjects(userId);
            setSelectedProjectId(created.id);
            setView("project");
            if (previewFailed) return; // la modale reste ouverte pour afficher l'erreur
            if (clientEmail && newInvite && newFile) {
              void notifyClient({ ...(created as TrackProject), versions: [], comments: [] }, "invite");
            }
            setShowNewModal(false);
            setShare({ open: true, justCreated: true });
            if (fitNote) setStatusMessage(fitNote.trim());
            resetNewForm();
            return;
          }
        }
      }

      // Ajout local immédiat (Mode Démo)
      const createdLocal: TrackProject = {
        id: `local-${Date.now()}`,
        title: newTitle.trim(),
        bpm: newBpm,
        share_token: `track-${Math.random().toString(36).slice(2, 9)}`,
        price_cents: Math.round(newPriceEur * 100),
        currency: "eur",
        is_paid: false,
        watermark_enabled: newBeep,
        watermark_interval_sec: 15,
        has_master: false,
        revision_rounds: newRounds,
        client_email: clientEmail,
        client_id: pickedArtist?.id ?? (newName ? createDemoArtist(newName, clientEmail) : linkDemoArtist(clientEmail)),
        client_notify: true,
        versions: newFile ? [
          {
            id: `v-${Date.now()}`,
            project_id: `local-${Date.now()}`,
            label: "V1 · Mix",
            file_path: uploadFile?.name || "mix.wav",
            audio_url: localUrl,
            preview_url:
              decoded && newPriceEur > 0
                ? newBeep
                  ? URL.createObjectURL(createWatermarkedWavBlob(decoded, 15))
                  : localUrl
                : undefined,
            duration_seconds: duration,
            lufs_integrated: -14,
            peaks,
          },
        ] : [],
        comments: [],
      };

      setProjects((prev) => [createdLocal, ...prev]);
      setSelectedProjectId(createdLocal.id);
      setView("project");
      setShowNewModal(false);
      setShare({ open: true, justCreated: true });
      if (fitNote) setStatusMessage(fitNote.trim());
      resetNewForm();
      if (clientEmail && newInvite && newFile) void notifyClient(createdLocal, "invite");
    } finally {
      setCreating(false);
      setCreateStep("");
    }
  };

  /** Projet enregistré en base (et non un projet de démo ou local). */
  const isLiveProject = (p: TrackProject) =>
    Boolean(isSupabaseConfigured && supabase && !p.id.startsWith("demo") && !p.id.startsWith("local"));

  const handleAddComment = async (newComment: Omit<TrackComment, "id">) => {
    if (isLiveProject(activeProject)) {
      const { data, error } = await supabase!
        .from("comments")
        .insert(newComment)
        .select()
        .single();
      if (error) throw new Error("La note n'a pas pu être enregistrée.");
      if (data) {
        setProjects((prev) =>
          prev.map((p) =>
            p.id === activeProject.id
              ? { ...p, comments: [...p.comments, data as TrackComment] }
              : p
          )
        );
        if (isStudioReplyToClient(newComment)) void notifyClient(activeProject, "reply", (data as TrackComment).id);
        return;
      }
    }

    const localComment: TrackComment = {
      ...newComment,
      id: `c-${Date.now()}`,
      created_at: new Date().toISOString(),
    };
    setProjects((prev) =>
      prev.map((p) =>
        p.id === activeProject.id
          ? { ...p, comments: [...p.comments, localComment] }
          : p
      )
    );
    if (isStudioReplyToClient(newComment)) void notifyClient(activeProject, "reply", localComment.id);
  };

  /** Le studio répond à une note du client : le client est prévenu par e-mail. */
  const isStudioReplyToClient = (c: Omit<TrackComment, "id">) =>
    c.author_role === "creator" &&
    Boolean(c.parent_id) &&
    activeProject.comments.some((p) => p.id === c.parent_id && p.author_role === "client");

  const handleToggleResolve = async (commentId: string, resolved: boolean, fixedInVersion: string | null = null) => {
    const changes = { resolved, fixed_in_version: resolved ? fixedInVersion : null };
    if (isRealProject(activeProject)) {
      const { error } = await supabase!.from("comments").update(changes).eq("id", commentId);
      if (error) {
        setStatusMessage("La note n'a pas pu être mise à jour.");
        return;
      }
    }
    setProjects((prev) =>
      prev.map((p) =>
        p.id === activeProject.id
          ? { ...p, comments: p.comments.map((c) => (c.id === commentId ? { ...c, ...changes } : c)) }
          : p
      )
    );
  };

  /** Tableau des corrections : la note est corrigée dans la session, elle passera en « Corrigé » avec la prochaine version. */
  const handleToggleFixReady = async (commentId: string, ready: boolean) => {
    const projectId = activeProject.id;
    const apply = (value: boolean) =>
      setProjects((prev) =>
        prev.map((p) => (p.id === projectId ? { ...p, comments: p.comments.map((c) => (c.id === commentId ? { ...c, fix_ready: value } : c)) } : p))
      );
    apply(ready);
    if (isRealProject(activeProject)) {
      const { error } = await supabase!.from("comments").update({ fix_ready: ready }).eq("id", commentId);
      if (error) {
        apply(!ready);
        setStatusMessage("La note n'a pas pu être mise à jour.");
        throw new Error("update failed");
      }
    }
  };

  /** Épingle déplacée (glissée sur l'onde) : nouveau moment, la zone garde sa longueur. */
  const handleMoveComment = async (commentId: string, timestampSec: number, endSec: number | null) => {
    const projectId = activeProject.id;
    const before = activeProject.comments.find((c) => c.id === commentId);
    if (!before) return;
    const apply = (t: number, e: number | null) =>
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId ? { ...p, comments: p.comments.map((c) => (c.id === commentId ? { ...c, timestamp_sec: t, end_sec: e } : c)) } : p
        )
      );
    apply(timestampSec, endSec);
    if (isRealProject(activeProject)) {
      const { error } = await supabase!.from("comments").update({ timestamp_sec: timestampSec, end_sec: endSec }).eq("id", commentId);
      if (error) {
        apply(before.timestamp_sec, before.end_sec ?? null);
        setStatusMessage("L’épingle n’a pas pu être déplacée.");
        throw new Error("update failed");
      }
    }
  };

  /** Nouvelle version : les notes cochées passent en « Corrigé » dans cette version (avant de prévenir le client). */
  const applyReadyFixes = async (project: TrackProject, label: string): Promise<number> => {
    const ids = project.comments.filter((c) => !c.parent_id && !c.resolved && c.fix_ready).map((c) => c.id);
    if (ids.length === 0) return 0;
    if (isRealProject(project)) {
      const { error } = await supabase!
        .from("comments")
        .update({ resolved: true, fixed_in_version: label, fix_ready: false })
        .in("id", ids);
      if (error) return 0;
    } else {
      setProjects((prev) =>
        prev.map((p) =>
          p.id === project.id
            ? {
                ...p,
                comments: p.comments.map((c) =>
                  ids.includes(c.id) ? { ...c, resolved: true, fixed_in_version: label, fix_ready: false } : c
                ),
              }
            : p
        )
      );
    }
    return ids.length;
  };
  const fixesNote = (n: number) => (n > 0 ? ` ${n > 1 ? `${n} corrections indiquées` : "1 correction indiquée"} au client.` : "");

  // Validation : en vrai, seul le client peut valider (depuis son lien). L'aperçu du créateur ne fait que simuler.
  const handleApprove = async (name: string, versionLabel: string) => {
    if (isRealProject(activeProject)) {
      throw new Error("Aperçu : la validation se fait par votre client, depuis son lien.");
    }
    setProjects((prev) =>
      prev.map((p) =>
        p.id === activeProject.id
          ? { ...p, approved_at: new Date().toISOString(), approved_by: name, approved_version: versionLabel }
          : p
      )
    );
  };

  const handleReopenApproval = async () => {
    if (isRealProject(activeProject)) {
      const { error } = await supabase!
        .from("projects")
        .update({ approved_at: null, approved_by: null, approved_version: null })
        .eq("id", activeProject.id);
      if (error) {
        setStatusMessage("La validation n'a pas pu être rouverte.");
        return;
      }
    }
    setProjects((prev) =>
      prev.map((p) => (p.id === activeProject.id ? { ...p, approved_at: null, approved_by: null, approved_version: null } : p))
    );
    setStatusMessage("Validation rouverte.");
  };


  const isRealProject = (p: TrackProject) =>
    Boolean(isSupabaseConfigured && supabase && !p.id.startsWith("demo") && !p.id.startsWith("local"));

  const currentUserId = async () => {
    const { data } = await supabase!.auth.getUser();
    if (!data.user) throw new Error("Session expirée : reconnectez-vous.");
    return data.user.id;
  };

  // ---------- Messagerie ----------
  const unreadFor = (projectId: string) => {
    const list = messages[projectId];
    // Conversation chargée : on compte en direct ; sinon, le compteur venu de la base
    return list ? list.filter((m) => m.author_role === "client" && !m.read_at).length : unreadCounts[projectId] || 0;
  };

  const loadUnreadCounts = async () => {
    if (!supabase || !signedInUserRef.current) return;
    const { data } = await supabase
      .from("project_messages")
      .select("project_id")
      .eq("author_role", "client")
      .is("read_at", null)
      .limit(1000);
    if (!data) return;
    const counts: Record<string, number> = {};
    for (const row of data as { project_id: string }[]) counts[row.project_id] = (counts[row.project_id] || 0) + 1;
    setUnreadCounts(counts);
  };

  // « Vu par le client » : visites et écoutes de tous les projets du studio (RLS : les siens seulement)
  const loadListenHeat = async (projectId: string) => {
    if (!supabase) return;
    const { data } = await supabase.from("listen_heat").select("version_label, buckets").eq("project_id", projectId);
    if (!data) return;
    const byVersion: Record<string, number[]> = {};
    for (const row of data as { version_label: string; buckets: number[] }[]) byVersion[row.version_label] = row.buckets;
    setListenHeat((prev) => ({ ...prev, [projectId]: byVersion }));
  };

  useEffect(() => {
    const p = projects.find((x) => x.id === selectedProjectId);
    if (p && isLiveProject(p)) void loadListenHeat(p.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProjectId]);

  const loadActivity = async () => {
    if (!supabase) return;
    const { data } = await supabase
      .from("client_activity")
      .select("id, project_id, kind, version_label, created_at")
      .order("created_at", { ascending: false })
      .limit(2000);
    if (!data) return;
    const byProject: Record<string, ClientActivity[]> = {};
    for (const row of data as (ClientActivity & { project_id: string })[]) {
      (byProject[row.project_id] ||= []).push({ id: row.id, kind: row.kind, version_label: row.version_label, created_at: row.created_at });
    }
    setProjects((prev) => prev.map((p) => ({ ...p, activity: byProject[p.id] || [] })));
  };

  // Nouvelle note du client (signal en direct) : on recharge les notes de ce projet
  const reloadComments = async (projectId: string) => {
    if (!supabase) return;
    const { data } = await supabase.from("comments").select("*").eq("project_id", projectId);
    if (data) setProjects((prev) => prev.map((p) => (p.id === projectId ? { ...p, comments: data as TrackComment[] } : p)));
  };

  const loadMessages = async (projectId: string, markRead: boolean) => {
    if (!supabase) return;
    const { data, error } = await supabase
      .from("project_messages")
      .select("id, project_id, author_role, author_name, body, created_at, read_at")
      .eq("project_id", projectId)
      .order("created_at", { ascending: true })
      .limit(300);
    if (error || !data) {
      setMessagesError("Impossible de charger la conversation. Vérifiez votre connexion.");
      return;
    }
    setMessagesError("");
    let list = data as ProjectMessage[];
    const unread = list.filter((m) => m.author_role === "client" && !m.read_at);
    if (markRead && unread.length > 0) {
      const now = new Date().toISOString();
      const { error: markError } = await supabase
        .from("project_messages")
        .update({ read_at: now })
        .in("id", unread.map((m) => m.id));
      if (!markError) list = list.map((m) => (m.author_role === "client" && !m.read_at ? { ...m, read_at: now } : m));
    }
    setMessages((prev) => ({ ...prev, [projectId]: [...list, ...(prev[projectId] || []).filter((m) => m.pending)] }));
    setUnreadCounts((prev) => ({ ...prev, [projectId]: list.filter((m) => m.author_role === "client" && !m.read_at).length }));
  };

  async function openMessages(id?: string) {
    const projectId = id ?? activeProject?.id;
    if (!projectId) return;
    setMessagesOpen(true);
    const project = projects.find((p) => p.id === projectId);
    if (project && isRealProject(project)) {
      setMessagesLoading(true);
      await loadMessages(projectId, true);
      setMessagesLoading(false);
      room.signal("read");
      return;
    }
    const now = new Date().toISOString();
    setMessages((prev) => ({
      ...prev,
      [projectId]: (prev[projectId] || []).map((m) => (m.author_role === "client" && !m.read_at ? { ...m, read_at: now } : m)),
    }));
  }
  const closeMessages = useCallback(() => setMessagesOpen(false), []);

  const sendMessage = async (body: string) => {
    const project = activeProject;
    const authorName = studio.name?.trim() || "Studio";
    if (isRealProject(project)) {
      const { data, error } = await supabase!
        .from("project_messages")
        .insert({ project_id: project.id, author_role: "creator", author_name: authorName.slice(0, 80), body })
        .select("id, project_id, author_role, author_name, body, created_at, read_at")
        .single();
      if (error || !data) throw new Error("Le message n’est pas parti. Réessayez.");
      setMessages((prev) => ({ ...prev, [project.id]: [...(prev[project.id] || []), data as ProjectMessage] }));
      room.signal("message");
      void notifyClient(project, "message", (data as ProjectMessage).id);
      return;
    }
    const mine: ProjectMessage = {
      id: `m-${Date.now()}`,
      project_id: project.id,
      author_role: "creator",
      author_name: authorName,
      body,
      created_at: new Date().toISOString(),
      read_at: null,
    };
    setMessages((prev) => ({ ...prev, [project.id]: [...(prev[project.id] || []), mine] }));
    void notifyClient(project, "message", mine.id);
    // Démonstration : le client ouvre le message quelques secondes plus tard (« Vu »)
    window.setTimeout(() => {
      setMessages((prev) => ({
        ...prev,
        [project.id]: (prev[project.id] || []).map((m) => (m.id === mine.id ? { ...m, read_at: new Date().toISOString() } : m)),
      }));
    }, 4000);
    // … puis « est en train d'écrire » et répond
    window.setTimeout(() => setDemoTyping({ name: "Lucas", where: "message" }), 4600);
    window.setTimeout(() => {
      setDemoTyping(null);
      const reply: ProjectMessage = {
        id: `m-${Date.now()}-r`,
        project_id: project.id,
        author_role: "client",
        author_name: "Lucas",
        body: "Top, merci ! J’écoute ça ce soir 🎧 (réponse automatique de la démo)",
        created_at: new Date().toISOString(),
        read_at: messagesOpenRef.current ? new Date().toISOString() : null,
      };
      setMessages((prev) => ({ ...prev, [project.id]: [...(prev[project.id] || []), reply] }));
    }, 7600);
  };

  // Compteur des non-lus : au chargement puis toutes les 30 s (onglet visible)
  useEffect(() => {
    if (!isSupabaseConfigured || !userEmail) return;
    void loadUnreadCounts();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadUnreadCounts();
        void loadActivity();
      }
    }, 30000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userEmail]);

  // Conversation ouverte : nouveaux messages toutes les 8 s
  useEffect(() => {
    if (!messagesOpen || !activeProject || !isRealProject(activeProject)) return;
    const id = activeProject.id;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadMessages(id, true);
    }, 8000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messagesOpen, activeProject?.id]);

  // ---------- E-mails au client ----------
  const loadNotifications = async (projectId: string) => {
    if (!supabase) return;
    const { data } = await supabase
      .from("client_notifications")
      .select("id, project_id, kind, recipient, status, error, created_at")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false })
      .limit(10);
    if (data) setNotifications((prev) => ({ ...prev, [projectId]: data as ClientNotification[] }));
  };

  /**
   * Prévient le client après une action du studio. Ne bloque jamais l'action elle-même :
   * renvoie un message à afficher (envoyé, désactivé, non configuré…).
   */
  const notifyClient = async (project: TrackProject, kind: NotificationKind, refId?: string): Promise<string> => {
    const to = project.client_email;
    if (!to) return kind === "invite" ? "Ajoutez d’abord l’adresse e-mail du client." : "";
    if (project.client_notify === false || project.client_unsubscribed_at) return "";
    const label = NOTIFICATION_LABELS[kind];

    if (!isRealProject(project)) {
      const entry: ClientNotification = {
        id: `n-${Date.now()}`,
        project_id: project.id,
        kind,
        recipient: to,
        status: "sent",
        created_at: new Date().toISOString(),
        demo: true,
      };
      setNotifications((prev) => ({ ...prev, [project.id]: [entry, ...(prev[project.id] || [])] }));
      const msg = `E-mail « ${label} » envoyé à ${to} (simulation de la démo).`;
      setStatusMessage(msg);
      return msg;
    }

    try {
      const { data: session } = await supabase!.auth.getSession();
      const res = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.session?.access_token ?? ""}` },
        body: JSON.stringify({ projectId: project.id, kind, refId }),
      });
      const body = (await res.json().catch(() => ({}))) as { status?: string; error?: string };
      await loadNotifications(project.id);
      const msg =
        body.status === "sent"
          ? `E-mail « ${label} » envoyé à ${to}.`
          : body.status === "skipped"
          ? "E-mail non envoyé : l’envoi d’e-mails n’est pas encore configuré (voir /diagnostic)."
          : body.status === "limit"
          ? "Limite atteinte : 20 e-mails par projet et par jour."
          : body.status === "cooldown"
          ? body.error || "Lien déjà envoyé il y a moins de 10 minutes."
          : body.status === "failed"
          ? "L’e-mail n’a pas pu partir. Réessayez dans un instant."
          : "";
      if (msg) setStatusMessage(msg);
      return msg;
    } catch {
      return "L’e-mail n’a pas pu partir. Réessayez dans un instant.";
    }
  };

  const updateClientFields = async (project: TrackProject, changes: Partial<Pick<TrackProject, "client_email" | "client_notify">>) => {
    if (isRealProject(project)) {
      const { data, error } = await supabase!
        .from("projects")
        .update("client_email" in changes ? { ...changes, client_email_by_client: false } : changes)
        .eq("id", project.id)
        .select("client_email, client_notify, client_unsubscribed_at")
        .single();
      if (error || !data) throw new Error("Enregistrement impossible. Vérifiez l’adresse.");
      setProjects((prev) => prev.map((p) => (p.id === project.id ? { ...p, ...data } : p)));
      return;
    }
    // Démo : une nouvelle adresse repart sans désabonnement, comme en base
    const fresh = "client_email" in changes && changes.client_email !== project.client_email;
    setProjects((prev) =>
      prev.map((p) =>
        p.id === project.id ? { ...p, ...changes, ...(fresh ? { client_unsubscribed_at: null, client_notify: true } : {}) } : p
      )
    );
  };

  const handleSaveClientEmail = async (email: string | null) => {
    if (email && !isEmailAddress(email)) throw new Error("Adresse e-mail invalide.");
    const changed = email !== (activeProject.client_email || null);
    await updateClientFields(activeProject, changed && email ? { client_email: email, client_notify: true } : { client_email: email });
  };

  const handleToggleClientNotify = async (enabled: boolean) => {
    await updateClientFields(activeProject, { client_notify: enabled });
  };

  const handleInviteClient = async () => {
    const msg = await notifyClient(activeProject, "invite");
    if (!msg) throw new Error("Les e-mails sont désactivés pour ce client.");
    return msg;
  };

  // Nouvelle version (V2, V3…) : original privé + écoute protégée générée par le serveur
  // Suppression d'une version (libère de la place) : jamais la dernière ni celle validée par le client
  const handleDeleteVersion = async (versionId: string) => {
    const project = activeProject;
    const version = project.versions.find((v) => v.id === versionId);
    if (!version) return;
    if (project.versions.length <= 1) throw new Error("Un projet garde au moins une version. Supprimez plutôt le projet.");
    if (project.approved_version === version.label) throw new Error("C’est la version validée par votre client : elle est conservée comme preuve.");
    if (isRealProject(project)) {
      const { data } = await supabase!.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("Session expirée : reconnectez-vous.");
      const res = await fetch("/api/versions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ versionId }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Suppression impossible. Réessayez.");
      }
    }
    setProjects((prev) => prev.map((p) => (p.id === project.id ? { ...p, versions: p.versions.filter((v) => v.id !== versionId) } : p)));
  };

  // Envoi anticipé d'une version : démarre dès que le fichier est choisi dans la fenêtre
  const versionJobRef = useRef<{ job: PreparedUpload; projectId: string; used: boolean } | null>(null);
  const startVersionUpload = (file: File | null, project: TrackProject): PreparedUpload | null => {
    const prev = versionJobRef.current;
    if (prev && (prev.job.original !== file || prev.projectId !== project.id)) {
      if (!prev.used) void prev.job.cancel();
      versionJobRef.current = null;
    }
    if (!file || !/\.(wav|mp3)$/i.test(file.name)) return null;
    if (versionJobRef.current) return versionJobRef.current.job;
    const folder = isRealProject(project) && userId ? `${userId}/${project.id}` : `demo/${project.id}`;
    const job = prepareUpload({ file, bucket: "audio-originals", folder });
    versionJobRef.current = { job, projectId: project.id, used: false };
    return job;
  };

  const handleAddVersion = async (label: string, original: File, onProgress?: (message: string) => void, studioNote?: string): Promise<string> => {
    const note = studioNote?.trim().slice(0, 600) || null;
    let file = original;
    const project = activeProject;
    if (!/\.(wav|mp3)$/i.test(file.name)) {
      throw new Error("Format non pris en charge : importez un fichier WAV ou MP3.");
    }
    const extracted = await extractPeaksFromFile(file);
    // Compression sans perte en FLAC + envoi par morceaux (souvent déjà fini : il a démarré au choix du fichier)
    let job = startVersionUpload(original, project);
    if (job && isRealProject(project) && !job.folder.startsWith(`${userId}/`)) {
      void job.cancel();
      versionJobRef.current = null;
      job = startVersionUpload(original, project);
    }
    if (!job) throw new Error("Format non pris en charge : importez un fichier WAV ou MP3.");
    const stop = job.subscribe((st) => onProgress?.(uploadLabel(st)));
    let sent: Awaited<PreparedUpload["done"]>;
    try {
      sent = await job.done;
    } catch (err) {
      versionJobRef.current = null;
      throw new Error(err instanceof Error && err.message !== "cancelled" ? err.message : "L’envoi du fichier a échoué. Réessayez.");
    } finally {
      stop();
    }
    if (versionJobRef.current?.job === job) versionJobRef.current.used = true;
    versionJobRef.current = null;
    const fit = sent.fit;
    file = sent.file;
    // Projet payant : copie d'écoute pour le client (bip incrusté seulement si activé)
    const watermark = project.price_cents > 0;

    if (!isRealProject(project)) {
      const cleanUrl = URL.createObjectURL(file);
      const version: ProjectVersion = {
        id: `v-${Date.now()}`,
        project_id: project.id,
        label,
        file_path: file.name,
        audio_url: cleanUrl,
        preview_url: watermark
          ? project.watermark_enabled
            ? URL.createObjectURL(createWatermarkedWavBlob(extracted.audio, project.watermark_interval_sec))
            : cleanUrl
          : undefined,
        duration_seconds: extracted.duration,
        lufs_integrated: -14,
        peaks: extracted.peaks,
        studio_note: note,
        created_at: new Date().toISOString(),
      };
      setProjects((prev) => prev.map((p) => (p.id === project.id ? { ...p, versions: [...p.versions, version] } : p)));
      const fixed = await applyReadyFixes(project, label);
      setStatusMessage(`Version « ${label} » ajoutée.${fixesNote(fixed)}${fitMessage(fit)}`);
      void notifyClient(project, project.versions.length === 0 ? "invite" : "new_version", version.id);
      return fitMessage(fit);
    }

    const ownerId = await currentUserId();
    const filePath = sent.path;
    if (!filePath.startsWith(`${ownerId}/`)) throw new Error("Échec de l'envoi du fichier. Réessayez.");

    const { data: version, error } = await supabase!
      .from("project_versions")
      .insert({
        project_id: project.id,
        label,
        file_path: filePath,
        duration_seconds: extracted.duration,
        peaks: extracted.peaks,
        preview_status: watermark ? "pending" : "none",
        ...(note ? { studio_note: note } : {}),
      })
      .select("id")
      .single();
    if (error || !version) {
      await supabase!.storage.from("audio-originals").remove([filePath]);
      throw new Error("Impossible d'enregistrer la version.");
    }

    const previewError = watermark ? await requestPreview(version.id) : null;
    const fixed = await applyReadyFixes(project, label);
    await loadUserProjects(ownerId);
    setStatusMessage(`Version « ${label} » ajoutée.${fixesNote(fixed)}${fitMessage(fit)}`);
    // Le client n'est prévenu que si son écoute est prête
    if (!previewError) void notifyClient(project, project.versions.length === 0 ? "invite" : "new_version", version.id);
    if (previewError) {
      throw new Error(
        `Version ajoutée, mais l'écoute du client a échoué : ${previewError}. Utilisez « Régénérer l'écoute du client ».`
      );
    }    return fitMessage(fit);
  };

  // Master de livraison : un seul fichier par projet, remplacé si on en dépose un nouveau
  const handleUploadMaster = async (original: File, onProgress?: (message: string) => void): Promise<string> => {
    const project = activeProject;
    if (!/\.(wav|aif|aiff|flac)$/i.test(original.name)) {
      throw new Error("Le master doit être un fichier WAV, AIFF ou FLAC.");
    }
    // Trop lourd : compression sans perte en FLAC (le client télécharge un fichier de même qualité)
    const fit = await fitForUpload(original, (pct) => onProgress?.(`Compression en FLAC… ${pct} %`));
    const file = fit.file;
    if (fit.converted) onProgress?.("Envoi du master…");

    if (!isRealProject(project)) {
      setProjects((prev) =>
        prev.map((p) =>
          p.id === project.id ? { ...p, has_master: true, master_file_name: file.name, master_size_bytes: file.size } : p
        )
      );
      setStatusMessage(`Master déposé.${fitMessage(fit)}`);
      if (!project.is_paid) void notifyClient(project, "master_ready");
      return fitMessage(fit);
    }

    const userId = await currentUserId();
    // Envoi par morceaux avec reprise et progression ; le master garde son format (WAV livré en WAV)
    const job = prepareUpload({ file, bucket: "locked-masters", folder: `${userId}/${project.id}`, prefix: "master_", compress: false });
    const stop = job.subscribe((st) => st.phase === "upload" && onProgress?.(uploadLabel(st).replace("Envoi…", "Envoi du master…")));
    let masterPath: string;
    try {
      masterPath = (await job.done).path;
    } catch (err) {
      throw new Error(err instanceof Error ? err.message.replace("Échec de l'envoi", "Échec de l'envoi du master") : "Échec de l'envoi du master.");
    } finally {
      stop();
    }

    const { data: previous } = await supabase!
      .from("projects")
      .select("master_file_path")
      .eq("id", project.id)
      .single();

    const { error } = await supabase!
      .from("projects")
      .update({ master_file_path: masterPath, master_file_name: file.name, master_size_bytes: file.size })
      .eq("id", project.id);
    if (error) {
      await supabase!.storage.from("locked-masters").remove([masterPath]);
      throw new Error("Impossible d'enregistrer le master.");
    }

    // L'ancien master n'est plus utile
    if (previous?.master_file_path && previous.master_file_path !== masterPath) {
      await supabase!.storage.from("locked-masters").remove([previous.master_file_path]);
    }

    await loadUserProjects(userId);
    setStatusMessage(`Master déposé.${fitMessage(fit)}`);
    if (!project.is_paid) void notifyClient(project, "master_ready");
    return fitMessage(fit);
  };

  // Copie d'écoute du client : bip activé ou non, intervalle, puis nouvelle copie pour chaque version
  const handleRegeneratePreview = async (intervalSec: number, beep: boolean) => {
    const project = activeProject;
    const isReal =
      isSupabaseConfigured && supabase && !project.id.startsWith("demo") && !project.id.startsWith("local");

    if (!isReal) {
      // Mode Démo : le bip est regravé dans le navigateur avec le même algorithme que le serveur
      const versions = await Promise.all(
        project.versions.map(async (v) => {
          if (!v.audio_url) return v; // morceau de démo : le lecteur le régénère lui-même
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          const ctx = new AudioCtx();
          try {
            const decoded = await ctx.decodeAudioData(await (await fetch(v.audio_url)).arrayBuffer());
            const channels = Array.from({ length: Math.min(2, decoded.numberOfChannels) }, (_, c) =>
              Float32Array.from(decoded.getChannelData(c))
            );
            if (v.preview_url && v.preview_url !== v.audio_url) URL.revokeObjectURL(v.preview_url);
            if (!beep) return { ...v, preview_url: v.audio_url };
            const blob = createWatermarkedWavBlob({ channels, sampleRate: decoded.sampleRate }, intervalSec);
            return { ...v, preview_url: URL.createObjectURL(blob) };
          } finally {
            await ctx.close();
          }
        })
      );
      setProjects((prev) =>
        prev.map((p) => (p.id === project.id ? { ...p, watermark_interval_sec: intervalSec, watermark_enabled: beep, versions } : p))
      );
      setStatusMessage(beep ? `Écoute du client : bip toutes les ${intervalSec} s.` : "Écoute du client : sans bip.");
      return;
    }

    // 1. Réglage enregistré (le créateur est propriétaire du projet)
    const { error } = await supabase!
      .from("projects")
      .update({ watermark_interval_sec: intervalSec, watermark_enabled: beep })
      .eq("id", project.id);
    if (error) throw new Error(`Impossible d'enregistrer le réglage : ${error.message}`);

    setProjects((prev) =>
      prev.map((p) =>
        p.id === project.id
          ? {
              ...p,
              watermark_interval_sec: intervalSec,
              watermark_enabled: beep,
              versions: p.versions.map((v) => ({ ...v, preview_status: "processing" as const })),
            }
          : p
      )
    );

    // 2. Une nouvelle copie avec bip par version, l'une après l'autre
    const failures: string[] = [];
    for (const v of project.versions) {
      const err = await requestPreview(v.id);
      if (err) failures.push(`${v.label} : ${err}`);
    }

    // 3. Rechargement pour récupérer les nouvelles URLs (nouveau nom de fichier = pas de cache)
    const { data: userData } = await supabase!.auth.getUser();
    if (userData.user) await loadUserProjects(userData.user.id);

    if (failures.length) throw new Error(`Échec pour ${failures.join(" · ")}`);
  };

  // Changement de prix (créateur). Projet devenu payant : écoutes protégées (bip) régénérées.
  /** Tours de révision inclus (null = sans limite). */
  const handleUpdateRounds = async (rounds: number | null) => {
    const project = activeProject;
    if (isLiveProject(project)) {
      const { error } = await supabase!.from("projects").update({ revision_rounds: rounds }).eq("id", project.id);
      if (error) {
        setStatusMessage("L’enregistrement des tours de révision a échoué. Réessayez.");
        return;
      }
    }
    setProjects((prev) => prev.map((p) => (p.id === project.id ? { ...p, revision_rounds: rounds } : p)));
    setStatusMessage(rounds ? `Tours de révision inclus : ${rounds}.` : "Tours de révision : sans limite.");
  };

  /** Aperçu « Vue client » : le client envoie ses retours (simulé, le vrai envoi se fait depuis son lien). */
  const handlePreviewSendFeedback = async () => {
    const project = activeProject;
    const latest = project.versions[project.versions.length - 1]?.label ?? null;
    setProjects((prev) =>
      prev.map((p) => (p.id === project.id ? { ...p, feedback_sent_version: latest, feedback_sent_at: new Date().toISOString() } : p))
    );
    setStatusMessage("Aperçu : retours envoyés (simulation). Votre client le fait depuis son lien.");
  };

  /** Structure du morceau (Intro, Couplet 1, Refrain 1…) : visible par le client sur l'onde et dans ses notes. */
  const handleUpdateSections = async (sections: TrackSection[]) => {
    const project = activeProject;
    setProjects((prev) => prev.map((p) => (p.id === project.id ? { ...p, sections } : p)));
    if (!isSupabaseConfigured || !supabase || project.id.startsWith("demo") || project.id.startsWith("local")) return;
    const { error } = await supabase.from("projects").update({ sections }).eq("id", project.id);
    if (error) {
      setProjects((prev) => prev.map((p) => (p.id === project.id ? { ...p, sections: project.sections } : p)));
      throw new Error("La structure n’a pas pu être enregistrée.");
    }
  };

  const handleUpdatePrice = async (priceCents: number) => {
    const project = activeProject;
    if (project.is_paid) throw new Error("Ce master est déjà payé : son prix ne peut plus changer.");
    // Projet devenu payant : il faut créer la copie d'écoute du client (avec ou sans bip, selon le réglage)
    const becomesPaid = priceCents > 0 && project.price_cents === 0;
    // Un projet gratuit qui devient payant repart avec le bip (le créateur peut le couper ensuite)
    const beep = becomesPaid ? true : project.watermark_enabled;
    const label = priceCents === 0 ? "gratuit" : new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(priceCents / 100);

    if (!isSupabaseConfigured || !supabase || project.id.startsWith("demo") || project.id.startsWith("local")) {
      setProjects((prev) => prev.map((p) => (p.id === project.id ? { ...p, price_cents: priceCents, watermark_enabled: beep } : p)));
      setStatusMessage(`Prix enregistré : ${label}.`);
      return;
    }

    const { error } = await supabase
      .from("projects")
      .update({ price_cents: priceCents, watermark_enabled: beep })
      .eq("id", project.id)
      .eq("is_paid", false);
    if (error) throw new Error("L’enregistrement du prix a échoué. Réessayez.");

    setProjects((prev) =>
      prev.map((p) =>
        p.id === project.id
          ? {
              ...p,
              price_cents: priceCents,
              watermark_enabled: beep,
              versions: becomesPaid ? p.versions.map((v) => ({ ...v, preview_status: "processing" as const })) : p.versions,
            }
          : p
      )
    );
    setStatusMessage(`Prix enregistré : ${label}.`);

    // Le client ne doit plus recevoir l'original : une copie d'écoute par version
    if (becomesPaid) {
      const failures: string[] = [];
      for (const v of project.versions) {
        const err = await requestPreview(v.id);
        if (err) failures.push(`${v.label} : ${err}`);
      }
      const { data: userData } = await supabase.auth.getUser();
      if (userData.user) await loadUserProjects(userData.user.id);
      if (failures.length) throw new Error(`Prix enregistré, mais l’écoute du client a échoué pour ${failures.join(" · ")}`);
    }
  };

  const handleUnlockPayment = async () => {
    const res = await fetch("/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: activeProject.id,
        shareToken: activeProject.share_token,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (data.checkoutUrl) {
      window.location.href = data.checkoutUrl;
      return;
    }
    if (!res.ok || !data.unlocked) {
      throw new Error(data.error || "Le paiement n'a pas pu démarrer. Réessayez dans un instant.");
    }
    if (data.demo || activeProject.id.startsWith("demo") || activeProject.id.startsWith("local")) {
      setProjects((prev) =>
        prev.map((p) => (p.id === activeProject.id ? { ...p, is_paid: true } : p))
      );
      return;
    }
    // Projet réel : on recharge depuis Supabase pour afficher le vrai statut de paiement.
    const { data: userData } = await supabase!.auth.getUser();
    if (userData.user) await loadUserProjects(userData.user.id);
  };

  /** Démo : nouvel artiste créé par son nom. */
  const createDemoArtist = (name: string, email: string | null) => {
    const existing = email ? artists.find((a) => a.email?.toLowerCase() === email) : undefined;
    if (existing) return existing.id;
    const created: StudioClient = { id: `artist-${Date.now()}`, name, email, token: `demo-${Date.now()}`, created_at: new Date().toISOString() };
    setArtists((prev) => [...prev, created]);
    return created.id;
  };

  /** Démo : même regroupement que la base (même e-mail = même artiste). */
  const linkDemoArtist = (email: string | null) => {
    if (!email) return null;
    const found = artists.find((a) => a.email?.toLowerCase() === email.toLowerCase());
    if (found) return found.id;
    const local = email.split("@")[0].replace(/[._+-]+/g, " ").trim();
    const name = local ? local.replace(/\b\p{L}/gu, (c) => c.toUpperCase()).slice(0, 80) : "Artiste";
    const created: StudioClient = { id: `artist-${Date.now()}`, name, email: email.toLowerCase(), token: `demo-${Date.now()}`, created_at: new Date().toISOString() };
    setArtists((prev) => [...prev, created]);
    return created.id;
  };

  // Espaces artiste : renommer, nouveau lien, supprimer (les projets restent)
  const renameArtist = async (id: string, name: string) => {
    if (supabase) {
      const { error } = await supabase.from("studio_clients").update({ name }).eq("id", id);
      if (error) throw new Error("Le nom n’a pas pu être enregistré.");
    }
    setArtists((prev) => prev.map((a) => (a.id === id ? { ...a, name } : a)));
  };
  const newArtistLink = async (id: string) => {
    const token = (crypto.randomUUID() + crypto.randomUUID()).replace(/-/g, "").slice(0, 24);
    if (supabase) {
      const { error } = await supabase.from("studio_clients").update({ token }).eq("id", id);
      if (error) throw new Error("Le nouveau lien n’a pas pu être créé.");
    }
    setArtists((prev) => prev.map((a) => (a.id === id ? { ...a, token } : a)));
  };
  const createArtist = async (name: string, email: string | null): Promise<StudioClient> => {
    if (supabase && userId) {
      const { data, error } = await supabase
        .from("studio_clients")
        .insert({ user_id: userId, name, email })
        .select("id, name, email, token, created_at")
        .single();
      if (error || !data) throw new Error(error?.code === "23505" ? "Un artiste a déjà cet e-mail." : "L’artiste n’a pas pu être créé. Réessayez.");
      setArtists((prev) => [...prev, data as StudioClient]);
      return data as StudioClient;
    }
    if (email && artists.some((a) => a.email?.toLowerCase() === email)) throw new Error("Un artiste a déjà cet e-mail.");
    const created: StudioClient = { id: `artist-${Date.now()}`, name, email, token: `demo-${Date.now()}`, created_at: new Date().toISOString() };
    setArtists((prev) => [...prev, created]);
    return created;
  };

  const removeArtist = async (id: string) => {
    const artist = artists.find((a) => a.id === id);
    if (!artist) return;
    const linked = projects.filter((p) => p.client_id === id).map((p) => p.id);
    setArtists((prev) => prev.filter((a) => a.id !== id));
    setProjects((prev) => prev.map((p) => (p.client_id === id ? { ...p, client_id: null } : p)));
    showUndo({
      message: `Espace de ${artist.name} supprimé`,
      onUndo: () => {
        setArtists((prev) => (prev.some((a) => a.id === id) ? prev : [...prev, artist]));
        setProjects((prev) => prev.map((p) => (linked.includes(p.id) ? { ...p, client_id: id } : p)));
      },
      onCommit: async () => {
        if (!supabase) return;
        const { error } = await supabase.from("studio_clients").delete().eq("id", id);
        if (error) throw error;
      },
      failMessage: `L’espace de ${artist.name} n’a pas pu être supprimé.`,
    });
  };

  const copyShareUrl = async (project: TrackProject | undefined = activeProject) => {
    if (!project) return;
    const url = `${window.location.origin}/share/${project.share_token}`;
    try {
      await navigator.clipboard.writeText(url);
      if (project.id !== EXAMPLE_ID) patchOnboarding({ shared: true });
      setCopiedLink(true);
      setStatusMessage(`Lien client copié : ${project.title}.`);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setStatusMessage(`Copiez ce lien : ${url}`);
    }
  };

  const handleSaveProject = async (project: TrackProject, changes: ProjectEditPayload) => {
    if (changes.client_email && !isEmailAddress(changes.client_email)) throw new Error("Adresse e-mail invalide.");
    const emailChanged = (changes.client_email || null) !== (project.client_email || null);
    const patch: Record<string, unknown> = { title: changes.title, bpm: changes.bpm, revision_rounds: changes.revision_rounds };
    if (emailChanged) {
      patch.client_email = changes.client_email;
      if (changes.client_email) patch.client_notify = true;
    }
    if (isRealProject(project)) {
      const { data: saved, error } = await supabase!.from("projects").update(patch).eq("id", project.id).select("client_id").single();
      if (error) throw new Error("Enregistrement impossible. Réessayez.");
      if (emailChanged) {
        // La base regroupe le projet sous l'artiste de ce nouvel e-mail (créé au besoin)
        patch.client_id = saved?.client_id ?? null;
        if (userId) void loadArtists(userId);
      }
    } else if (emailChanged) {
      patch.client_id = linkDemoArtist(changes.client_email || null);
    }
    setProjects((prev) =>
      prev.map((p) =>
        p.id === project.id
          ? { ...p, ...patch, ...(emailChanged && changes.client_email ? { client_unsubscribed_at: null } : {}) }
          : p
      )
    );
    setStatusMessage(`Projet « ${changes.title} » enregistré.`);
  };

  const handleSaveSession = async (project: TrackProject, changes: SessionPayload) => {
    if (isRealProject(project)) {
      const { error } = await supabase!.from("projects").update(changes).eq("id", project.id);
      if (error) throw new Error("Enregistrement impossible. Réessayez.");
    }
    setProjects((prev) => prev.map((p) => (p.id === project.id ? { ...p, ...changes } : p)));
    setStatusMessage(changes.session_daw || changes.session_path ? "Session MAO enregistrée." : "Session MAO retirée.");
  };

  const handleMarkPaid = async (project: TrackProject) => {
    if (isRealProject(project)) {
      const { data } = await supabase!.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("Session expirée : reconnectez-vous.");
      const res = await fetch("/api/projects/mark-paid", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ projectId: project.id }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Déblocage impossible. Réessayez.");
      }
      room.signal("paid");
    }
    setProjects((prev) => prev.map((p) => (p.id === project.id ? { ...p, is_paid: true } : p)));
    setStatusMessage(`« ${project.title} » marqué comme payé : le client peut télécharger le master.`);
  };

  /** Suppression : retirée de l'écran tout de suite, effacée en base après le délai « Annuler ». */
  const handleDeleteProject = async (project: TrackProject) => {
    const index = projects.findIndex((p) => p.id === project.id);
    setProjects((prev) => prev.filter((p) => p.id !== project.id));
    if (activeProject?.id === project.id) backToDashboard();
    showUndo({
      message: "Projet supprimé",
      onUndo: () =>
        setProjects((prev) => (prev.some((p) => p.id === project.id) ? prev : [...prev.slice(0, Math.max(0, index)), project, ...prev.slice(Math.max(0, index))])),
      onCommit: () => deleteProjectForGood(project),
      failMessage: `« ${project.title} » n’a pas pu être supprimé : il est rétabli.`,
      duration: 8000,
    });
  };

  const deleteProjectForGood = async (project: TrackProject) => {
    if (isRealProject(project)) {
      const { data } = await supabase!.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("Session expirée : reconnectez-vous.");
      const res = await fetch("/api/projects", {
        method: "DELETE",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ projectId: project.id }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Suppression impossible. Réessayez.");
      }
    }
    taskStore.forgetProject(project.id);
  };

  const closeNewModal = useCallback(() => {
    setShowNewModal(false);
    setCreateError("");
  }, []);

  const formatPrice = (cents: number) =>
    cents === 0
      ? "Gratuit"
      : new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(cents / 100);

  if (!authChecked || (isSupabaseConfigured && !userEmail)) {
    return (
      <div className="min-h-screen grid place-items-center" role="status">
        <p className="text-base text-muted">Chargement de votre studio…</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <a
        href="#contenu"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-3 focus:rounded-xl focus:bg-ink focus:text-onInk"
      >
        Aller au contenu
      </a>

      <header className="bg-canvas/90 backdrop-blur border-b border-stone md:sticky md:top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center gap-3">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <BrandMark size={36} />
              <div className="leading-tight">
              <span className="block font-display text-[1.7rem] leading-none text-ink">.wave</span>
              <span className="block text-xs text-muted">
                {isSupabaseConfigured ? (userEmail ? "Synchronisé" : "Non connecté") : "Mode démo"}
              </span>
              </div>
            </div>
          </div>

          <div className="ml-auto flex items-center gap-0.5 sm:gap-2">
            <ThemeToggle />
            <FeedbackButton
              demo={!isSupabaseConfigured}
              getToken={async () => (supabase ? (await supabase.auth.getSession()).data.session?.access_token ?? null : null)}
              context={{ vue: view === "project" ? "projet" : "tableau de bord", projet: view === "project" ? activeProject?.title : undefined }}
            />
            {view === "project" && activeProject && (
            <>
            <button
              type="button"
              onClick={() => setShare({ open: true, justCreated: false })}
              aria-label="Partager le lien client"
              className="inline-flex items-center justify-center gap-2 min-h-[44px] min-w-[44px] px-3 rounded-full text-sm font-semibold text-ink hover:bg-alabaster transition"
            >
              <Share2 className="w-4 h-4" aria-hidden="true" /> <span className="hidden sm:inline">Partager</span>
            </button>
            {process.env.NEXT_PUBLIC_STUDIO_ONLY !== "on" && (
            <Link
              href={`/share/${activeProject.share_token}`}
              target="_blank"
              className="hidden sm:inline-flex items-center justify-center w-11 h-11 rounded-full text-muted hover:text-ink hover:bg-alabaster transition"
              aria-label="Ouvrir la page client dans un nouvel onglet"
            >
              <ExternalLink className="w-4 h-4" aria-hidden="true" />
            </Link>
            )}
            </>
            )}
            <button
              type="button"
              onClick={() => openNewProject()}
              className="hidden lg:inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full bg-pop text-jet text-sm font-bold hover:bg-popSoft transition"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Nouveau<span className="hidden sm:inline">projet</span>
            </button>
          </div>

        </div>
      </header>

      <main id="contenu" className={`flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-6 sm:pt-10 ${view === "project" ? "pb-32 lg:pb-24" : miniActive ? "pb-44 lg:pb-28" : "pb-28 lg:pb-10"}`}>
        {(view === "dashboard" || !activeProject) && (
          <>
          {showOnboarding && (
            <OnboardingChecklist
              steps={onboardingSteps}
              welcome={ownProjects.length === 0 && !hasExample}
              onExample={hasExample ? undefined : openExample}
              onHide={() => patchOnboarding({ hidden: true })}
            />
          )}
          <CreatorDashboard
            emptyState={showOnboarding ? null : undefined}
            projects={projects.map((p) => ({ ...p, unread_messages: unreadFor(p.id) }))}
            onOpen={openProject}
            onCopyLink={(p) => copyShareUrl(p)}
            onNew={() => openNewProject()}
            section={dashSection}
            onTaskCount={setTaskCount}
            onOpenMessages={(id) => openProject(id, "messages")}
            studio={studio}
            onEditStudio={() => setStudioSettingsOpen(true)}
            onEditAlerts={() => setAlertsOpen(true)}
            alertsOn={alertPrefs.kinds.length > 0}
            onEditPayouts={CARD_PAYMENTS ? () => setPayoutsOpen(true) : undefined}
            payoutState={!CARD_PAYMENTS || payout.configured === false ? undefined : payout.state}
            onEditProject={setEditProject}
            taskStore={taskStore}
            artistsCount={artists.length}
            artistNames={Object.fromEntries(artists.map((a) => [a.id, a.name]))}
            artistsPanel={
              projects.length > 0 || artists.length > 0 ? (
                <ArtistsPanel
                  artists={artists}
                  projects={projects}
                  onOpenProject={(id) => openProject(id)}
                  onRename={renameArtist}
                  onNewLink={newArtistLink}
                  onRemove={removeArtist}
                  onNewProject={(id) => openNewProject(id)}
                  onCreate={createArtist}
                  createRequest={artistRequest}
                />
              ) : undefined
            }
          />
          {process.env.NEXT_PUBLIC_STUDIO_ONLY !== "on" && (!isSupabaseConfigured || isOwnerAccount(userId)) && (
            <Link
              href="/admin"
              className="mt-8 flex items-center gap-3 min-h-[56px] px-4 py-3 rounded-2xl border border-stone bg-surface hover:border-stoneStrong transition"
            >
              <BarChart3 className="w-5 h-5 shrink-0 text-ink" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-ink">Suivi bêta</span>
                <span className="block text-sm text-muted truncate">Vos testeurs, où ils en sont, et leurs avis</span>
              </span>
              <ChevronRight className="w-5 h-5 shrink-0 text-muted" aria-hidden="true" />
            </Link>
          )}
          </>
        )}
        {activeProject && (view === "project" || miniActive) && (
        <div hidden={view !== "project"} data-project-view="">
        <div className="mb-5 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={backToDashboard}
            className="-ml-2 inline-flex items-center gap-1.5 min-h-[44px] px-2 rounded-full text-sm font-semibold text-muted hover:text-ink"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Projets
          </button>
          <button
            type="button"
            onClick={() => setEditProject(activeProject)}
            aria-label={`Modifier ou supprimer : ${activeProject.title}`}
            className="mr-auto inline-flex items-center gap-1.5 min-h-[44px] px-2.5 rounded-full text-sm font-semibold text-muted hover:text-ink hover:bg-surface"
          >
            <Pencil className="w-4 h-4" aria-hidden="true" /> <span className="hidden sm:inline">Modifier</span>
          </button>
          {canPreviewClient && (
          <div role="group" aria-label="Choisir la vue" className="flex bg-surface p-1 rounded-full border border-stone">
              {(
                [
                  ["creator", "Studio"],
                  ["client", "Vue client"],
                ] as const
              ).map(([role, label]) => (
                <button
                  key={role}
                  type="button"
                  aria-pressed={previewRole === role}
                  onClick={() => setPreviewRole(role)}
                  className={`min-h-[40px] px-3.5 rounded-full text-sm font-semibold transition ${
                    previewRole === role ? "bg-ink text-onInk" : "text-muted hover:text-ink"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        {previewRole === "client" && (
          <p className="mb-3 flex flex-wrap items-center gap-x-2 text-sm text-muted">
            <span>Aperçu exact de ce que voit votre client.</span>
            <button
              type="button"
              onClick={() => setStudioSettingsOpen(true)}
              className="min-h-[44px] font-semibold text-ink underline underline-offset-2"
            >
              Personnaliser
            </button>
          </p>
        )}

        {activeProject.id === EXAMPLE_ID && (
          <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-stoneStrong/60 bg-surface px-4 py-3">
            <p className="min-w-0 flex-1 text-sm text-ink">
              <strong className="font-semibold">Projet d’exemple.</strong> Explorez librement : rien n’est enregistré ni envoyé.
              {canPreviewClient ? " Essayez « Vue client » pour voir ce que reçoit votre client." : ""}
            </p>
            <button type="button" onClick={removeExample} className="min-h-[44px] text-sm font-semibold text-ink underline underline-offset-2">
              Retirer l’exemple
            </button>
          </div>
        )}
        {previewRole === "creator" && (
          <NextStep
            project={{ ...activeProject, unread_messages: unreadFor(activeProject.id) }}
            artistName={artists.find((a) => a.id === activeProject.client_id)?.name}
            onShare={() => setShare({ open: true, justCreated: false })}
            onTask={(task) =>
              task.kind === "collect" || task.kind === "reapprove"
                ? setShare({ open: true, justCreated: false })
                : openProject(activeProject.id, task.focus)
            }
          />
        )}
        <div style={previewRole === "client" ? brandStyle(studio.accent) : undefined}>
        {previewRole === "client" && (
          <div className="mb-5 rounded-2xl overflow-hidden border border-stone">
            <StudioHeader studio={studio} />
          </div>
        )}
        {activeProject.versions.length === 0 ? (
          <div className="space-y-4">
            <FirstMixCard
              mode={previewRole}
              onAddVersion={handleAddVersion}
              onShare={() => setShare({ open: true, justCreated: false })}
              artistName={artists.find((a) => a.id === activeProject.client_id)?.name}
              studioName={studio.name}
              title={activeProject.title}
            />
            {/* Références masquées pour l'instant */}
            {previewRole === "creator" && (
              <>
                <ClientActivityPanel project={activeProject} />
                <ClientNotifyPanel
                  project={activeProject}
                  studio={studio}
                  history={notifications[activeProject.id] || []}
                  onSaveEmail={handleSaveClientEmail}
                  onToggleNotify={handleToggleClientNotify}
                  onInvite={handleInviteClient}
                />
              </>
            )}
          </div>
        ) : (
        <StudioPlayer
          requestedTab={playerTab}
          livePeer={previewRole === "creator" ? livePeerView : null}
          onRefreshAudio={async (versionId) => {
            // Lien du son expiré ou coupure : nouveau lien signé (original) et écoute rechargée sans cache
            if (!isLiveProject(activeProject) || !supabase) return false;
            const v = activeProject.versions.find((x) => x.id === versionId);
            if (!v?.file_path) return false;
            const { data: signed } = await supabase.storage.from("audio-originals").createSignedUrl(v.file_path, AUDIO_LINK_SECONDS);
            if (!signed?.signedUrl) return false;
            const bust = (u?: string) => (u && /^https?:/.test(u) ? `${u.split("?")[0]}?r=${Date.now()}` : u);
            setProjects((prev) =>
              prev.map((p) => ({
                ...p,
                versions: p.versions.map((x) => (x.id === versionId ? { ...x, audio_url: signed.signedUrl, preview_url: bust(x.preview_url) } : x)),
              }))
            );
            return true;
          }}
          onPeaksUpgraded={(versionId, peaks) => {
            // Ancienne version : on garde la forme d'onde précise (le client la recevra aussi)
            setProjects((prev) =>
              prev.map((p) => ({ ...p, versions: p.versions.map((v) => (v.id === versionId ? { ...v, peaks } : v)) }))
            );
            if (isSupabaseConfigured && supabase && userEmail) {
              supabase.from("project_versions").update({ peaks }).eq("id", versionId).then(() => null);
            }
          }}
          project={previewRole === "client" ? { ...activeProject, studio } : activeProject}
          mode={previewRole}
          onAddComment={handleAddComment}
          onUploadVoice={(blob, sec) =>
            isLiveProject(activeProject) ? uploadVoiceNote(activeProject.share_token, blob, sec) : Promise.resolve(URL.createObjectURL(blob))
          }
          voiceDemo={!isLiveProject(activeProject)}
          onToggleResolve={async (id, resolved, fixed) => {
            await handleToggleResolve(id, resolved, fixed);
            showUndo({
              message: resolved ? "Note marquée corrigée" : "Note rouverte",
              onUndo: () => handleToggleResolve(id, !resolved, null),
            });
          }}
          onUnlockPayment={handleUnlockPayment}
          onMarkPaid={() => handleMarkPaid(activeProject)}
          paymentInfo={studio.payment_info}
          onEditPaymentInfo={() => setStudioSettingsOpen(true)}
          onRegeneratePreview={handleRegeneratePreview}
          onAddVersion={handleAddVersion}
              onPickVersionFile={(f) => startVersionUpload(f, activeProject)}
          onDeleteVersion={handleDeleteVersion}
          exposePlayer={setPlayer}
          fullPlayerRequest={fullPlayerRequest}
          quickPinVisible={view === "project"}
          versionDialogRequest={versionRequest}
          onUploadMaster={handleUploadMaster}
          onUpdatePrice={handleUpdatePrice}
          onUpdateSections={handleUpdateSections}
          onToggleFixReady={handleToggleFixReady}
          onMoveComment={handleMoveComment}
          listenHeat={listenHeat[activeProject.id]}
          onUpdateRounds={handleUpdateRounds}
          onSendFeedback={handlePreviewSendFeedback}
          onApprove={handleApprove}
          onReopenApproval={handleReopenApproval}
          deliveryExtra={
            <StemsPanel
              mode={previewRole}
              store={projectFiles}
              locked={activeProject.price_cents > 0 && !activeProject.is_paid}
              shareToken={activeProject.share_token}
            />
          }
          creatorPanel={
            <>
            <ClientActivityPanel project={activeProject} />
            <ClientNotifyPanel
              project={activeProject}
              studio={studio}
              history={notifications[activeProject.id] || []}
              onSaveEmail={handleSaveClientEmail}
              onToggleNotify={handleToggleClientNotify}
              onInvite={handleInviteClient}
            />
            </>
          }
        />
        )}
        </div>
        {previewRole === "creator" && activeProject.id !== EXAMPLE_ID && (
          <div className="mt-6">
          <SessionCard
            project={activeProject}
            demo={!isSupabaseConfigured}
            onSave={(changes) => handleSaveSession(activeProject, changes)}
            onSendVersion={handleAddVersion}
          />
          </div>
        )}
        </div>
        )}

        {userEmail && supabase && (
          <div className="mt-8 flex justify-end">
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-2 min-h-[44px] px-3 rounded-full text-sm text-muted hover:text-ink"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" /> Se déconnecter ({userEmail})
            </button>
          </div>
        )}
      </main>

      <BottomNav
        active={view === "project" ? "projects" : dashSection}
        onSelect={(s) => {
          // Dans un projet, « Messages » ouvre la conversation de ce projet
          if (view === "project" && activeProject && s === "messages") return void openMessages(activeProject.id);
          if (view === "project") backToDashboard();
          setDashSection(s);
          window.scrollTo({ top: 0 });
        }}
        onNew={() => openNewProject()}
        todoCount={taskCount}
        audio={view === "dashboard" && miniActive ? null : player?.audio}
        unreadCount={projects.reduce((n, p) => n + unreadFor(p.id), 0)}
        showArtists={projects.length > 0 || artists.length > 0}
        newActions={(() => {
          const actions: NewAction[] = [{ id: "project", label: "Nouveau projet", hint: "Un mix à faire écouter", Icon: NewProjectIcon, onClick: () => openNewProject() }];
          const last = activeProject && activeProject.versions.length > 0 ? activeProject : null;
          if (last)
            actions.push({
              id: "version",
              label: "Nouvelle version",
              hint: last.title,
              Icon: NewVersionIcon,
              onClick: () => {
                if (view !== "project") openProject(last.id);
                setVersionRequest(Date.now());
              },
            });
          if (projects.length > 0 || artists.length > 0)
            actions.push({
              id: "artist",
              label: "Nouvel artiste",
              hint: "Un espace et un lien pour un client",
              Icon: NewArtistIcon,
              onClick: () => {
                if (view === "project") backToDashboard();
                setDashSection("artists");
                setArtistRequest(Date.now());
              },
            });
          return actions;
        })()}
      />

      {view === "dashboard" && miniActive && player && activeProject && (
        <MiniPlayer
          player={player}
          title={activeProject.title}
          onOpen={() => {
            setMiniActive(false);
            setView("project");
            window.scrollTo({ top: 0 });
            setFullPlayerRequest(Date.now());
          }}
          onClose={() => {
            player.audio.pause();
            setMiniActive(false);
          }}
        />
      )}

      {view === "project" && activeProject && (() => {
        const thread = messages[activeProject.id] || [];
        const clientName = [...thread].reverse().find((m) => m.author_role === "client")?.author_name || "Votre client";
        const emailOn = Boolean(activeProject.client_email) && activeProject.client_notify !== false && !activeProject.client_unsubscribed_at;
        return (
          <>
            <MessagesButton raised unread={unreadFor(activeProject.id)} onClick={() => void openMessages(activeProject.id)} />
            <MessagesSheet
              open={messagesOpen}
              onClose={closeMessages}
              title={clientName}
              subtitle={activeProject.title}
              me="creator"
              messages={thread}
              loading={messagesLoading}
              loadError={messagesError}
              onSend={(body) => sendMessage(body)}
              emptyTitle="Aucun message pour l’instant"
              emptyHint="Écrivez à votre client : il vous répond depuis sa page d’écoute, sans compte."
              presence={peer ? (peer.activity === "listening" ? `Écoute la ${shortVersion(peer.version) || "dernière version"}` : "En ligne") : null}
              typing={peerTyping?.where === "message" ? `${peerTyping.name} est en train d’écrire…` : null}
              onTyping={(on) => room.setTyping(on, "message")}
              note={
                emailOn
                  ? "Votre client est prévenu par e-mail."
                  : activeProject.client_email
                  ? "E-mails désactivés : il verra le message sur sa page."
                  : "Ajoutez son e-mail (bloc Client) pour le prévenir."
              }
            />
          </>
        );
      })()}

      <AlertSettings
        open={alertsOpen}
        onClose={closeAlerts}
        prefs={alertPrefs}
        accountEmail={userEmail}
        onSave={handleSaveAlerts}
      />

      <PayoutSettings
        open={payoutsOpen}
        onClose={closePayouts}
        status={payout}
        onConnect={handleConnectPayouts}
        onOpenStripe={handleOpenStripe}
        onRefresh={loadPayouts}
        demo={!isSupabaseConfigured}
      />

      <StudioSettings open={studioSettingsOpen} onClose={closeStudioSettings} studio={studio} onSave={handleSaveStudio} />

      <p className="sr-only" aria-live="polite">
        {statusMessage}
      </p>

      <UndoHost />
      <ProjectEditDialog project={editProject} onClose={closeEditProject} onSave={handleSaveProject} onDelete={handleDeleteProject} />
      <ShareDialog
        project={activeProject}
        artist={artists.find((a) => a.id === activeProject?.client_id)}
        firstForArtist={Boolean(activeProject?.client_id) && projects.filter((p) => p.client_id === activeProject?.client_id).length === 1}
        open={share.open}
        justCreated={share.justCreated}
        onClose={() => setShare({ open: false, justCreated: false })}
        onShared={() => {
          if (activeProject && activeProject.id !== EXAMPLE_ID) patchOnboarding({ shared: true });
        }}
      />

      <Dialog
        open={showNewModal}
        onClose={closeNewModal}
        title="Nouveau projet"
        description="Choisissez l’artiste : son lien est prêt tout de suite, même sans fichier."
      >
        <form onSubmit={handleCreateProject} className="space-y-5">
          <ArtistPicker
            artists={artists}
            value={newArtistId}
            onChange={pickNewArtist}
            newName={newArtistName}
            onNewName={setNewArtistName}
            newEmail={newClientEmail}
            onNewEmail={setNewClientEmail}
          />

          <div>
            <label htmlFor="new-title" className="block text-sm font-semibold text-ink mb-1.5">
              Titre du morceau
            </label>
            <input
              id="new-title"
              type="text"
              required
              placeholder="Ex : Horizon"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="w-full min-h-[48px] px-3.5 rounded-xl bg-surface border border-stoneStrong placeholder:text-muted"
            />
          </div>
          <div>
            <span id="new-file-label" className="block text-sm font-semibold text-ink mb-1.5">
              Le mix <span className="font-normal text-muted">(facultatif : vous pourrez le déposer plus tard)</span>
            </span>
            <label
              ref={dropZoneRef}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                const file = e.dataTransfer.files?.[0];
                if (file) {
                  pickNewFile(file);
                  setDropPulse((n) => n + 1);
                }
              }}
              className={`flex flex-col items-center justify-center gap-1 p-4 rounded-2xl border-2 border-dashed cursor-pointer text-center transition has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-vermilionDeep ${
                dragOver ? "wv-drop-on border-vermilionDeep bg-orange-50" : newFile ? "border-emerald-300 bg-emerald-50" : "border-stoneStrong/60 bg-alabaster hover:border-stoneStrong"
              }`}
            >
              {newFile ? (
                <Check className="w-6 h-6 text-emeraldDeep" aria-hidden="true" />
              ) : (
                <Upload className="w-6 h-6 text-vermilionDeep" aria-hidden="true" />
              )}
              <span className="text-base font-semibold text-ink break-all">
                {newFile ? newFile.name : "Ajouter le mix maintenant"}
              </span>
              <span className="text-sm text-muted">
                {newFile ? `${(newFile.size / 1048576).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo · touchez pour changer` : "WAV ou MP3 · ou glissez-le ici"}
              </span>
              <input
                type="file"
                accept=".wav,.mp3,audio/wav,audio/mpeg"
                aria-labelledby="new-file-label"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0] || null;
                  pickNewFile(file);
                  if (file) setDropPulse((n) => n + 1);
                }}
              />
            </label>
            {newFile && preUpload && (
              <div className="mt-2" data-pre-upload>
                <div
                  role="progressbar"
                  aria-label="Envoi du mix"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={preUpload.phase === "done" ? 100 : preUpload.percent}
                  className="h-1.5 rounded-full bg-stone overflow-hidden"
                >
                  <div
                    className={`h-full rounded-full transition-[width] duration-300 ${preUpload.phase === "error" ? "bg-vermilionDeep" : preUpload.phase === "done" ? "bg-emerald-600" : "bg-ink"}`}
                    style={{ width: `${preUpload.phase === "done" ? 100 : preUpload.phase === "compress" ? Math.round(preUpload.percent * 0.15) : 15 + Math.round(preUpload.percent * 0.85)}%` }}
                  />
                </div>
                <p className={`mt-1 text-xs ${preUpload.phase === "error" ? "text-vermilionInk font-semibold" : "text-muted"}`} aria-live="polite">
                  {uploadLabel(preUpload)}
                  {preUpload.phase !== "done" && preUpload.phase !== "error" ? " — continuez à remplir, ça part en arrière-plan" : ""}
                </p>
              </div>
            )}
          </div>



          <div>
              <label htmlFor="new-price" className="block text-sm font-semibold text-ink mb-1.5">
              Prix du master (€)
            </label>
            <input
              id="new-price"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0"
              value={newPriceText}
              onChange={(e) => setNewPriceText(e.target.value.replace(/[^\d.,\s]/g, "").slice(0, 9))}
              onFocus={(e) => e.currentTarget.select()}
              aria-describedby="new-price-hint"
              className="w-full min-h-[48px] px-3.5 rounded-xl bg-surface border border-stoneStrong font-mono"
            />
            <p id="new-price-hint" className="mt-1 text-sm text-muted">
              {newPriceEur > 0
                ? "Avant paiement, le client écoute une copie sans pouvoir la télécharger."
                : "0 € : livraison gratuite, sans bip."}
            </p>
          </div>

          {(() => {
            const picked = artists.find((a) => a.id === newArtistId);
            const email = picked ? picked.email : newArtistId === "new" || artists.length === 0 ? newClientEmail.trim() : "";
            return email && newFile ? (
              <label className="-mt-2 flex items-center gap-3 min-h-[44px] cursor-pointer">
                <input type="checkbox" checked={newInvite} onChange={(e) => setNewInvite(e.target.checked)} className="w-5 h-5 accent-emerald-600" />
                <span className="text-sm text-ink">Lui envoyer le lien par e-mail dès la création</span>
              </label>
            ) : null;
          })()}

          <details className="group rounded-2xl border border-stone">
            <summary className="flex items-center justify-between gap-3 min-h-[52px] px-4 cursor-pointer list-none rounded-2xl">
              <span>
                <span className="block text-sm font-semibold text-ink">Plus d’options</span>
                <span className="block text-xs text-muted">{[`Tempo ${newBpm}`, newPriceEur > 0 ? (newBeep ? "bip activé" : "sans bip") : null, newRounds ? `${newRounds} tour${newRounds > 1 ? "s" : ""}` : "tours sans limite"].filter(Boolean).join(" · ")}</span>
              </span>
              <ChevronDown className="w-4 h-4 text-muted transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="px-4 pt-2 pb-4 space-y-4 border-t border-stone">
            <div className="max-w-[12rem]">
              <label htmlFor="new-bpm" className="block text-sm font-semibold text-ink mb-1.5">
                Tempo (BPM)
              </label>
              <input
                id="new-bpm"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                placeholder="120"
                value={newBpmText}
                onChange={(e) => setNewBpmText(e.target.value.replace(/[^\d]/g, "").slice(0, 3))}
                onFocus={(e) => e.currentTarget.select()}
                onBlur={() => setNewBpmText(String(newBpm))}
                className="w-full min-h-[48px] px-3.5 rounded-xl bg-surface border border-stoneStrong font-mono"
              />
            </div>
            {newPriceEur > 0 && (
              <label className="flex items-center gap-3 min-h-[44px] cursor-pointer">
                <input type="checkbox" checked={newBeep} onChange={(e) => setNewBeep(e.target.checked)} className="w-5 h-5 accent-sky-600" />
                <span className="text-sm text-ink">Ajouter un bip régulier sur l’écoute du client</span>
              </label>
            )}
            <div>
              <label htmlFor="new-rounds" className="block text-sm font-semibold text-ink mb-1.5">
                Tours de révision inclus
              </label>
              <select
                id="new-rounds"
                value={newRounds === null ? "" : String(newRounds)}
                onChange={(e) => setNewRounds(e.target.value === "" ? null : Number(e.target.value))}
                aria-describedby="new-rounds-hint"
                className="w-full min-h-[48px] px-3.5 rounded-xl bg-surface border border-stoneStrong text-ink"
              >
                {ROUND_CHOICES.map((n) => (
                  <option key={String(n)} value={n === null ? "" : String(n)}>
                    {roundChoiceLabel(n)}
                  </option>
                ))}
              </select>
              <p id="new-rounds-hint" className="mt-1 text-sm text-muted">
                {newRounds
                  ? `Le client voit « Tour 1 sur ${newRounds} » et vous envoie ses retours d’un coup à chaque tour.`
                  : "Sans limite : le client peut demander autant de corrections qu’il veut. Modifiable plus tard."}
              </p>
            </div>

            </div>
          </details>

          {createError && (
            <p role="alert" className="text-sm text-vermilionInk bg-orange-50 border border-orange-200 rounded-xl px-3.5 py-3">
              {createError}
            </p>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={closeNewModal}
              className="min-h-[48px] px-5 rounded-full border border-stone text-sm font-semibold text-ink hover:border-stoneStrong"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={creating}
              className="min-h-[48px] px-6 rounded-full bg-pop text-jet text-sm font-bold hover:bg-popSoft disabled:opacity-60 transition"
            >
              {creating ? createStep || "Création…" : newFile ? "Créer le projet" : "Créer et obtenir le lien"}
            </button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
