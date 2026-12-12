"use client";

import { launchConfetti } from "@/lib/celebrate";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { uploadVoiceNote } from "@/lib/voiceUpload";
import { useParams } from "next/navigation";
import { CheckCircle2, HelpCircle, Loader2 } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import ClientNotifyButton from "@/components/ClientNotifyButton";
import InstallApp from "@/components/InstallApp";
import GuideSlideshow from "@/components/GuideSlideshow";
import StudioPlayer from "@/components/StudioPlayer";
import EmailPreferenceBanner from "@/components/EmailPreferenceBanner";
import MessagesSheet, { MessagesButton } from "@/components/MessagesSheet";
import { StudioFooter, SentWithWave, StudioHeader } from "@/components/StudioBrand";
import { brandStyle, type StudioBrand } from "@/lib/brand";
import { ProjectMessage, ProjectVersion, TrackComment, TrackProject } from "@/lib/types";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { generateDeterministicPeaks } from "@/lib/audioUtils";
import { useLiveRoom } from "@/lib/liveRoom";
import { useProjectFiles } from "@/lib/projectFiles";
import ReferencePanel from "@/components/ReferencePanel";
import FirstMixCard from "@/components/FirstMixCard";
import { UndoHost } from "@/components/Undo";
import StemsPanel from "@/components/StemsPanel";
import StudioUpdate from "@/components/StudioUpdate";

type SharedVersionRow = Omit<ProjectVersion, "audio_url" | "preview_url" | "file_path">;
type SharedProjectRow = Omit<TrackProject, "versions" | "comments"> & {
  versions: SharedVersionRow[];
  comments: TrackComment[];
};

/**
 * Avant paiement, le client reçoit la copie d'écoute MP3 (bip incrusté si le créateur l'a choisi).
 * L'original n'est demandé à /api/stream que si le serveur l'autorise (gratuit ou réglé) ;
 * sinon il n'est jamais chargé.
 */
async function mapSharedProject(data: SharedProjectRow): Promise<TrackProject> {
  const cleanAllowed = !(data.price_cents > 0 && !data.is_paid);

  const versions = await Promise.all(
    (data.versions || []).map(async (v): Promise<ProjectVersion> => {
      let audioUrl: string | undefined;
      if (cleanAllowed) {
        const res = await fetch(
          `/api/stream/${encodeURIComponent(data.share_token)}?version=${encodeURIComponent(v.id)}`
        );
        if (res.ok) audioUrl = (await res.json()).url;
      }
      return {
        ...v,
        file_path: "",
        preview_status: v.preview_status || "pending",
        preview_url: v.preview_path
          ? supabase!.storage.from("audio-previews").getPublicUrl(v.preview_path).data.publicUrl
          : undefined,
        audio_url: audioUrl,
        duration_seconds: Number(v.duration_seconds || 0),
        lufs_integrated: Number(v.lufs_integrated || -14),
        peaks: Array.isArray(v.peaks) ? v.peaks : [],
      };
    })
  );

  const studio: StudioBrand = {
    name: data.studio?.name || "Studio",
    tagline: data.studio?.tagline,
    contact: data.studio?.contact,
    accent: data.studio?.accent,
    logo_path: data.studio?.logo_path,
    logo_url: data.studio?.logo_path
      ? supabase!.storage.from("studio-logos").getPublicUrl(data.studio.logo_path).data.publicUrl
      : null,
  };

  return { ...data, bpm: Number(data.bpm), versions, comments: data.comments || [], studio };
}

const CLIENT_NAME_KEY = "tp-client-name";

/** Prévient le studio par e-mail (le serveur vérifie tout). N'interrompt jamais l'action du client. */
async function alertStudio(token: string, kind: "note" | "message" | "approved" | "feedback", refId?: string): Promise<boolean> {
  try {
    const res = await fetch("/api/studio-alerts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, kind, refId }),
      keepalive: true,
    });
    const data = (await res.json().catch(() => ({}))) as { notified?: boolean };
    return Boolean(data.notified);
  } catch {
    return false; // l'alerte est facultative
  }
}

/** Démonstration : le studio a déjà écrit un mot d'accueil, non lu. */
const demoMessages = (): ProjectMessage[] => [
  {
    id: "m-demo-1",
    author_role: "creator",
    author_name: "Studio Lumen",
    body: "Salut ! La V1 est en ligne. Écoute-la au calme et dis-moi ce que tu en penses, ici ou directement sur le morceau.",
    created_at: new Date(Date.now() - 50 * 60 * 1000).toISOString(),
    read_at: null,
  },
];

export default function ShareClientPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token || "demo";

  const [project, setProject] = useState<TrackProject | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  // Retour de la page de paiement Stripe (?paiement=ok) : le webhook peut arriver quelques secondes après le client
  const [paymentReturn, setPaymentReturn] = useState<"idle" | "waiting" | "done" | "late">("idle");
  const checkoutSessionRef = useRef<string | null>(null);
  // Lien « Ne plus recevoir d'e-mails » (?emails=stop) reçu dans les notifications
  const [emailPrefOpen, setEmailPrefOpen] = useState(false);

  // Messagerie avec le studio
  const [messages, setMessages] = useState<ProjectMessage[]>([]);
  const [messagesOpen, setMessagesOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  // « Ajouter à l'écran d'accueil » : proposé seulement après une première écoute
  const [hasListened, setHasListened] = useState(false);
  useEffect(() => {
    try {
      if (localStorage.getItem(`wave-listened:${token}`) === "1") setHasListened(true);
    } catch {}
  }, [token]);
  const projectRef = useRef<TrackProject | null>(null);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messagesError, setMessagesError] = useState("");
  const [clientName, setClientName] = useState("");
  const isLiveRef = useRef(false);
  // Confirmation discrète : « Le studio est prévenu »
  const [pingToast, setPingToast] = useState("");
  const pingTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (new URLSearchParams(window.location.search).get("emails") === "stop") {
      setEmailPrefOpen(true);
      window.history.replaceState(null, "", window.location.pathname);
    }
    if (new URLSearchParams(window.location.search).get("paiement") === "ok") {
      checkoutSessionRef.current = new URLSearchParams(window.location.search).get("session_id");
      setPaymentReturn("waiting");
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  // Paiement confirmé au retour de Stripe : petite pluie de confettis
  useEffect(() => {
    if (paymentReturn === "done") launchConfetti();
  }, [paymentReturn]);

  useEffect(() => {
    if (paymentReturn !== "waiting" || !project) return;
    if (project.is_paid) {
      setPaymentReturn("done");
      return;
    }
    if (!isSupabaseConfigured || !supabase) {
      setPaymentReturn("idle");
      return;
    }
    let tries = 0;
    let cancelled = false;
    // Sans attendre le webhook : le serveur demande à Stripe si ce paiement est bien passé
    void confirmPayment(checkoutSessionRef.current).catch(() => false);
    const timer = window.setInterval(async () => {
      tries += 1;
      if (tries === 4 || tries === 12) await confirmPayment(checkoutSessionRef.current).catch(() => false);
      const { data } = await supabase!.rpc("get_shared_project", { p_token: token });
      if (cancelled) return;
      if (data && (data as SharedProjectRow).is_paid) {
        window.clearInterval(timer);
        setProject(await mapSharedProject(data as SharedProjectRow));
        setPaymentReturn("done");
      } else if (tries >= 20) {
        window.clearInterval(timer);
        setPaymentReturn("late");
      }
    }, 3000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [paymentReturn, project, token]);

  useEffect(() => {
    const loadProject = async () => {
      if (isSupabaseConfigured && supabase) {
        // Accès par token uniquement (fonction sécurisée côté Supabase)
        const { data } = await supabase.rpc("get_shared_project", { p_token: token });
        if (data) {
          setProject(await mapSharedProject(data));
          setLoading(false);
          return;
        }
        // Lien inconnu ou révoqué : on ne montre jamais un faux projet (sauf le lien de démonstration)
        if (token !== "demo") {
          setNotFound(true);
          setLoading(false);
          return;
        }
      }

      // Démonstration : /share/demo, ou application sans base configurée
      setProject({
        id: "shared-demo",
        studio: { name: "Studio Lumen", tagline: "Mixage & mastering", contact: "contact@studio-lumen.fr", accent: "#4F46E5" },
        title: `Session Client — ${token}`,
        bpm: 124,
        share_token: token,
        price_cents: 15000,
        currency: "eur",
        is_paid: false,
        watermark_enabled: true,
        watermark_interval_sec: 15,
        has_master: true,
        studio_working_at: new Date(Date.now() - 3 * 60 * 1000).toISOString(),
        sections: [
          { t: 0, label: "Intro" },
          { t: 2, label: "Couplet 1" },
          { t: 5, label: "Refrain 1" },
          { t: 8, label: "Couplet 2" },
          { t: 10.5, label: "Outro" },
        ],
        versions: [
          {
            id: "v1",
            project_id: "shared-demo",
            label: "V1 · Mix Final",
            file_path: "mix.wav",
            duration_seconds: 12,
            lufs_integrated: -14,
            peaks: generateDeterministicPeaks(token),
            created_at: "2026-12-04T10:00:00Z",
          },
          {
            id: "v2",
            project_id: "shared-demo",
            label: "V2 · Voix remontée",
            file_path: "mix-v2.wav",
            duration_seconds: 12,
            lufs_integrated: -14,
            peaks: generateDeterministicPeaks(`${token}-v2`),
            studio_note: "J’ai remonté la voix sur les refrains et redonné du punch au kick du couplet 2. Écoute au casque si tu peux, dis-moi pour la reverb de l’outro !",
            created_at: "2026-12-10T10:00:00Z",
          },
        ],
        comments: [
          {
            id: "demo-fix-1",
            project_id: "shared-demo",
            version_label: "V1 · Mix Final",
            author_name: "Vous",
            author_role: "client",
            timestamp_sec: 5.4,
            end_sec: 7.5,
            category: "vocal",
            content: "La voix est un peu en retrait sur le refrain.",
            resolved: true,
            fixed_in_version: "V2 · Voix remontée",
            created_at: "2026-12-05T18:00:00Z",
          },
          {
            id: "demo-fix-2",
            project_id: "shared-demo",
            version_label: "V1 · Mix Final",
            author_name: "Vous",
            author_role: "client",
            timestamp_sec: 9.2,
            category: "mix",
            content: "Le kick manque de punch sur le couplet 2.",
            resolved: true,
            fixed_in_version: "V2 · Voix remontée",
            created_at: "2026-12-05T18:02:00Z",
          },
        ],
      });
      setLoading(false);
    };

    loadProject();
  }, [token]);

  const isLive = Boolean(isSupabaseConfigured && supabase && project && project.id !== "shared-demo");
  isLiveRef.current = isLive;
  // Références du client et stems livrés avec le master
  const files = useProjectFiles(
    !project ? null : isLive ? { kind: "client", token, authorName: clientName.trim() || undefined } : { kind: "demo", projectId: project.id }
  );

  useEffect(() => {
    try {
      setClientName(localStorage.getItem(CLIENT_NAME_KEY) || "");
    } catch {
      /* stockage indisponible (navigation privée) */
    }
  }, []);

  const changeClientName = (name: string) => {
    setClientName(name);
    try {
      localStorage.setItem(CLIENT_NAME_KEY, name);
    } catch {
      /* rien */
    }
  };

  projectRef.current = project;

  const fetchMessages = useCallback(
    async (markRead: boolean) => {
      if (!isLiveRef.current) return;
      const { data, error } = await supabase!.rpc("get_shared_messages", { p_token: token, p_mark_read: markRead });
      if (error) {
        setMessagesError("Impossible de charger les messages. Vérifiez votre connexion.");
        return;
      }
      setMessagesError("");
      setMessages((prev) => [...((data as ProjectMessage[]) || []), ...prev.filter((m) => m.pending)]);
    },
    [token]
  );

  // En direct avec le studio : présence, « est en train d'écrire », messages et réponses instantanés
  const messagesOpenRef = useRef(false);
  const [demoTyping, setDemoTyping] = useState(false);
  // Le studio a débloqué le master : on recharge tout (lien de téléchargement)
  const reloadProject = useCallback(async () => {
    if (!isLiveRef.current) return;
    const { data } = await supabase!.rpc("get_shared_project", { p_token: token });
    if (data) setProject(await mapSharedProject(data as SharedProjectRow));
  }, [token]);
  const refreshFromStudio = useCallback(async () => {
    if (!isLiveRef.current) return;
    const { data } = await supabase!.rpc("get_shared_project", { p_token: token });
    if (!data) return;
    const row = data as SharedProjectRow;
    const current = projectRef.current;
    // Nouvelle version : tout recharger ; sinon seulement les notes (la lecture n'est pas coupée)
    if (!current || (row.versions || []).length !== current.versions.length) setProject(await mapSharedProject(row));
    else setProject((p) => (p ? { ...p, comments: row.comments || [] } : p));
  }, [token]);
  const room = useLiveRoom({
    token,
    role: "client",
    name: clientName.trim() || "Le client",
    enabled: Boolean(isLive),
    onSignal: (sig) => {
      if (sig === "message" || sig === "read") {
        void fetchMessages(messagesOpenRef.current).then(() => {
          if (sig === "message" && messagesOpenRef.current) room.signal("read");
        });
      } else if (sig === "note") void refreshFromStudio();
      else if (sig === "paid") void reloadProject();
    },
  });

  // Premier chargement : messages réels, ou mot d'accueil de démonstration
  useEffect(() => {
    if (!project) return;
    if (!isLive) {
      setMessages((prev) => (prev.length ? prev : demoMessages()));
      return;
    }
    void fetchMessages(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project?.id, isLive]);

  // Nouveaux messages : toutes les 8 s conversation ouverte, toutes les 30 s sinon (onglet visible uniquement)
  useEffect(() => {
    if (!isLive) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void fetchMessages(messagesOpen);
    }, messagesOpen ? 8000 : 30000);
    return () => window.clearInterval(timer);
  }, [isLive, messagesOpen, fetchMessages]);

  const openMessages = async () => {
    setMessagesOpen(true);
    messagesOpenRef.current = true;
    if (isLive) {
      setMessagesLoading(true);
      await fetchMessages(true);
      setMessagesLoading(false);
      room.signal("read");
    } else {
      setMessages((prev) => prev.map((m) => (m.author_role === "creator" && !m.read_at ? { ...m, read_at: new Date().toISOString() } : m)));
    }
  };
  const closeMessages = useCallback(() => {
    setMessagesOpen(false);
    messagesOpenRef.current = false;
  }, []);

  // Règlement direct (bêta) : coordonnées du studio et « J'ai payé »
  const [paymentInfo, setPaymentInfo] = useState<string | null>(null);
  const [declaredPaid, setDeclaredPaid] = useState(false);
  const paidKey = `wave-declared-paid:${token}`;
  const needsPayment = Boolean(project && project.price_cents > 0 && !project.is_paid);
  useEffect(() => {
    try {
      setDeclaredPaid(localStorage.getItem(paidKey) === "1");
    } catch {
      /* stockage indisponible */
    }
  }, [paidKey]);
  useEffect(() => {
    if (!needsPayment) return;
    if (!isLive) {
      setPaymentInfo("Virement : FR76 3000 6000 0112 3456 7890 189\nPayPal : paypal.me/studiolumen");
      return;
    }
    let cancelled = false;
    supabase!
      .rpc("get_shared_payment_info", { p_token: token })
      .then(({ data }) => !cancelled && setPaymentInfo(typeof data === "string" && data.trim() ? data : null), () => undefined);
    return () => {
      cancelled = true;
    };
  }, [needsPayment, isLive, token]);
  const handleDeclarePaid = async () => {
    if (!project) return;
    const amount = new Intl.NumberFormat("fr-FR", { style: "currency", currency: (project.currency || "eur").toUpperCase() }).format(project.price_cents / 100);
    await sendMessage(
      `💸 J’ai réglé ${amount} pour « ${project.title} ». Pouvez-vous débloquer le master ? Merci !`,
      clientName.trim() || "Le client"
    );
    setDeclaredPaid(true);
    try {
      localStorage.setItem(paidKey, "1");
    } catch {
      /* stockage indisponible */
    }
  };

  const sendMessage = async (body: string, name: string) => {
    if (isLive) {
      const { data, error } = await supabase!.rpc("post_shared_message", { p_token: token, p_author_name: name, p_body: body });
      if (error || !data) {
        throw new Error(
          /Trop de messages/.test(error?.message || "") ? "Trop de messages d’un coup : réessayez dans un moment." : "Le message n’est pas parti. Réessayez."
        );
      }
      setMessages((prev) => [...prev, data as ProjectMessage]);
      room.signal("message");
      void pingStudio("message", (data as ProjectMessage).id);
      return;
    }
    // Démonstration : le studio « lit » puis répond quelques secondes plus tard
    const mine: ProjectMessage = { id: `m-${Date.now()}`, author_role: "client", author_name: name, body, created_at: new Date().toISOString(), read_at: null };
    setMessages((prev) => [...prev, mine]);
    void pingStudio("message");
    // Le studio lit, puis « est en train d'écrire… », puis répond
    window.setTimeout(() => {
      setMessages((prev) => prev.map((m) => (m.id === mine.id ? { ...m, read_at: new Date().toISOString() } : m)));
      setDemoTyping(true);
    }, 900);
    window.setTimeout(() => {
      setDemoTyping(false);
      setMessages((prev) => [
        ...prev.map((m) => (m.id === mine.id ? { ...m, read_at: new Date().toISOString() } : m)),
        {
          id: `m-${Date.now()}-r`,
          author_role: "creator",
          author_name: project?.studio?.name || "Studio",
          body: `Merci ${name.split(" ")[0]}, bien reçu ! Je regarde ça en cabine et je te réponds ici. (réponse automatique de la démo)`,
          created_at: new Date().toISOString(),
          read_at: new Date().toISOString(),
        },
      ]);
    }, 3600);
  };

  const pingStudio = async (kind: "note" | "message" | "approved" | "feedback", refId?: string) => {
    const ok = isLiveRef.current ? await alertStudio(token, kind, refId) : true;
    if (!ok) return;
    setPingToast(`${project?.studio?.name || "Le studio"} est prévenu${isLiveRef.current ? "" : " (simulation de la démo)"}.`);
    if (pingTimerRef.current) window.clearTimeout(pingTimerRef.current);
    pingTimerRef.current = window.setTimeout(() => setPingToast(""), 4000);
  };

  // « Vu par le client » : ouverture du lien (une fois par chargement) et écoutes de plus de 10 s.
  // Silencieux : un échec n'affecte jamais l'écoute. Le serveur ignore les visites du studio lui-même.
  const trackedOpenRef = useRef(false);
  useEffect(() => {
    if (!isLive || trackedOpenRef.current) return;
    trackedOpenRef.current = true;
    // La requête Supabase ne part que lorsqu'on attend sa réponse (.then)
    supabase!.rpc("track_shared_activity", { p_token: token, p_kind: "open" }).then(() => undefined, () => undefined);
  }, [isLive, token]);

  const handleListened = (versionLabel: string) => {
    setHasListened(true);
    try {
      localStorage.setItem(`wave-listened:${token}`, "1");
    } catch {}
    if (!isLiveRef.current) return;
    supabase!
      .rpc("track_shared_activity", { p_token: token, p_kind: "listen", p_version_label: versionLabel })
      .then(() => undefined, () => undefined);
  };

  /** Carte d'écoute : le temps réellement écouté par passage, envoyé par salves (jamais en démo). */
  const handleListenHeat = (versionLabel: string, buckets: number[]) => {
    if (!isLiveRef.current) return;
    supabase!
      .rpc("add_listen_heat", { p_token: token, p_version_label: versionLabel, p_buckets: buckets })
      .then(() => undefined, () => undefined);
  };

  const unreadFromStudio = messages.filter((m) => m.author_role === "creator" && !m.read_at).length;

  const handleAddComment = async (newComment: Omit<TrackComment, "id">) => {
    if (!project) return;
    if (isSupabaseConfigured && supabase && project.id !== "shared-demo") {
      const { data, error } = await supabase.rpc("add_shared_comment", {
        p_token: token,
        p_version_label: newComment.version_label,
        p_author_name: newComment.author_name,
        p_timestamp_sec: newComment.timestamp_sec,
        p_category: newComment.category,
        p_content: newComment.content,
        p_parent_id: newComment.parent_id ?? null,
        p_voice_path: newComment.voice_path ?? null,
        p_voice_duration_sec: newComment.voice_duration_sec ?? null,
        // Seulement pour une note sur une zone (compatible avec l'ancienne fonction)
        ...(newComment.end_sec != null ? { p_end_sec: newComment.end_sec } : {}),
      });
      if (error || !data) {
        throw new Error("La note n'a pas pu être enregistrée. Vérifiez votre nom et votre message.");
      }
      setProject({ ...project, comments: [...project.comments, data as TrackComment] });
      room.signal("note");
      void pingStudio("note", (data as TrackComment).id);
      return;
    }
    setProject({
      ...project,
      comments: [...project.comments, { ...newComment, id: `c-${Date.now()}`, created_at: new Date().toISOString() }],
    });
    void pingStudio("note");
  };

  /** Épingle déplacée par le client (ses notes encore ouvertes uniquement). */
  const handleMoveComment = async (commentId: string, timestampSec: number, endSec: number | null) => {
    const before = project?.comments.find((c) => c.id === commentId);
    if (!before) return;
    const apply = (t: number, e: number | null) =>
      setProject((p) => (p ? { ...p, comments: p.comments.map((c) => (c.id === commentId ? { ...c, timestamp_sec: t, end_sec: e } : c)) } : p));
    apply(timestampSec, endSec);
    if (!isLiveRef.current) return;
    const { error } = await supabase!.rpc("move_shared_comment", {
      p_token: token,
      p_comment_id: commentId,
      p_timestamp_sec: timestampSec,
      p_end_sec: endSec,
    });
    if (error) {
      apply(before.timestamp_sec, before.end_sec ?? null);
      throw new Error("L’épingle n’a pas pu être déplacée.");
    }
    room.signal("note");
  };

  /** Fin du tour : le client signale au studio qu'il a terminé ses retours sur la dernière version. */
  const handleSendFeedback = async () => {
    if (!project) return;
    let sent: { feedback_sent_version: string; feedback_sent_at: string };
    if (isLiveRef.current) {
      const { data, error } = await supabase!.rpc("send_shared_feedback", { p_token: token });
      if (error || !data) throw new Error("L’envoi n’a pas abouti. Réessayez dans un instant.");
      sent = data as typeof sent;
    } else {
      sent = { feedback_sent_version: project.versions[project.versions.length - 1]?.label ?? "", feedback_sent_at: new Date().toISOString() };
    }
    setProject((p) => (p ? { ...p, ...sent } : p));
    void pingStudio("feedback");
  };

  useEffect(() => {
    if (project) document.title = `${project.title} · ${project.studio?.name || "Studio"}`;
  }, [project]);

  const handleApprove = async (name: string, versionLabel: string) => {
    if (!project) return;
    if (isSupabaseConfigured && supabase && project.id !== "shared-demo") {
      const { data, error } = await supabase.rpc("approve_shared_project", {
        p_token: token,
        p_name: name,
        p_version_label: versionLabel,
      });
      if (error || !data) throw new Error("La validation n'a pas pu être enregistrée. Réessayez.");
      setProject({ ...project, ...(data as Pick<TrackProject, "approved_at" | "approved_by" | "approved_version">) });
      void pingStudio("approved");
      return;
    }
    setProject({ ...project, approved_at: new Date().toISOString(), approved_by: name, approved_version: versionLabel });
    void pingStudio("approved");
  };

  /** Demande au serveur de vérifier le paiement auprès de Stripe ; relit le projet s'il est payé. */
  const confirmPayment = async (sessionId?: string | null): Promise<boolean> => {
    const res = await fetch("/api/checkout/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shareToken: token, sessionId: sessionId || undefined }),
    });
    const body = await res.json().catch(() => ({}));
    if (!body.paid || !supabase) return false;
    const { data } = await supabase.rpc("get_shared_project", { p_token: token });
    if (data && (data as SharedProjectRow).is_paid) {
      setProject(await mapSharedProject(data as SharedProjectRow));
      setPaymentReturn("done");
      return true;
    }
    return false;
  };

  const handleUnlockPayment = async () => {
    if (!project) return;
    const res = await fetch("/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: project.id,
        shareToken: project.share_token,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (data.checkoutUrl) {
      window.location.href = data.checkoutUrl;
      return;
    }
    if (!res.ok || !data.unlocked) {
      // Affichée sous le bouton « Régler » (une alerte du navigateur peut être bloquée dans les applis)
      throw new Error(data.error || "Le paiement n'a pas pu démarrer. Réessayez dans un instant.");
    }
    if (data.demo) {
      setProject({ ...project, is_paid: true });
      return;
    }
    // Projet réel : on relit l'état de paiement depuis le serveur au lieu de le supposer.
    const { data: fresh } = await supabase!.rpc("get_shared_project", { p_token: token });
    if (fresh) setProject(await mapSharedProject(fresh));
  };

  if (notFound) {
    return (
      <main className="min-h-screen grid place-items-center px-6">
        <div className="max-w-md text-center bg-surface border border-stone rounded-2xl p-8">
          <h1 className="font-display uppercase text-4xl leading-none text-ink">Lien introuvable</h1>
          <p className="mt-2 text-base text-muted">
            Ce lien d’écoute n’existe pas ou n’est plus actif. Demandez au studio de vous renvoyer le lien.
          </p>
        </div>
      </main>
    );
  }

  if (loading || !project) {
    return (
      <div className="min-h-screen grid place-items-center px-6" role="status">
        <div className="text-center">
          <Loader2 className="w-10 h-10 mx-auto text-muted animate-spin" aria-hidden="true" />
          <p className="mt-3 text-base text-muted">Chargement de votre écoute…</p>
        </div>
      </div>
    );
  }

  const studio: StudioBrand = project.studio || { name: "Studio" };

  const handleEmailPreference = async (enabled: boolean) => {
    if (isSupabaseConfigured && supabase && token !== "demo") {
      const { error } = await supabase.rpc("set_shared_email_notifications", { p_token: token, p_enabled: enabled });
      if (error) throw new Error(error.message);
    }
    setProject((p) => (p ? { ...p, client_notify: enabled } : p));
  };

  return (
    <div className="min-h-screen flex flex-col" style={brandStyle(studio.accent)}>
      <a
        href="#contenu"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-3 focus:rounded-xl focus:bg-ink focus:text-onInk"
      >
        Aller au contenu
      </a>
      <StudioHeader
        studio={studio}
        actions={
          <span className="shrink-0 flex items-center gap-1">
            <ClientNotifyButton token={token} studioName={studio.name} projectTitle={project.title} demo={!isLive} />
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              aria-label="Mode d’emploi"
              title="Mode d’emploi"
              className="grid place-items-center w-11 h-11 rounded-full text-ink hover:bg-alabaster"
            >
              <HelpCircle className="w-5 h-5" aria-hidden="true" />
            </button>
            <ThemeToggle />
          </span>
        }
      />

      <main id="contenu" className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 pt-6 sm:pt-10 pb-24">
        {emailPrefOpen && (
          <EmailPreferenceBanner
            projectTitle={project.title}
            initiallyEnabled={project.client_notify !== false}
            onChange={handleEmailPreference}
            onClose={() => setEmailPrefOpen(false)}
          />
        )}
        {paymentReturn !== "idle" && (
          <div
            role="status"
            className={`mb-5 flex items-start gap-3 p-4 rounded-2xl border ${
              paymentReturn === "done" ? "bg-emerald-50 border-emerald-200 text-emerald-900" : "bg-surface border-stone text-ink"
            }`}
          >
            {paymentReturn === "done" ? (
              <CheckCircle2 className="w-5 h-5 mt-0.5 shrink-0 text-emeraldDeep" aria-hidden="true" />
            ) : (
              <Loader2 className={`w-5 h-5 mt-0.5 shrink-0 text-vermilionDeep ${paymentReturn === "waiting" ? "animate-spin" : ""}`} aria-hidden="true" />
            )}
            <p className="text-sm">
              {paymentReturn === "done"
                ? "Paiement confirmé, merci ! Le bip est retiré et le master est prêt à télécharger."
                : paymentReturn === "waiting"
                ? "Paiement reçu, confirmation en cours… Cela prend en général quelques secondes."
                : "La confirmation prend plus de temps que prévu. Rechargez la page dans une minute ; si rien ne change, contactez le studio avec votre reçu."}
            </p>
          </div>
        )}
        {project.versions.length === 0 ? (
          <div className="space-y-4">
            <FirstMixCard mode="client" studioName={studio.name} title={project.title} />
          </div>
        ) : (
        <>
        <StudioUpdate project={project} studioName={studio.name} studioHere={Boolean(isLive && room.peer?.role === "creator")} />
        <StudioPlayer
          project={project}
          mode="client"
          onAddComment={handleAddComment}
          onMoveComment={handleMoveComment}
          onUploadVoice={(blob, sec) => (isLive ? uploadVoiceNote(token, blob, sec) : Promise.resolve(URL.createObjectURL(blob)))}
          voiceDemo={!isLive}
          onSendFeedback={handleSendFeedback}
          onUnlockPayment={handleUnlockPayment}
          onDeclarePaid={handleDeclarePaid}
          declaredPaid={declaredPaid}
          paymentInfo={paymentInfo}
          onCheckPayment={isSupabaseConfigured ? () => confirmPayment(checkoutSessionRef.current) : undefined}
          onApprove={handleApprove}
          onListened={handleListened}
          onRefreshAudio={async (versionId) => {
            // Lien du son expiré ou coupure : nouveau lien (si l'original est autorisé) et écoute rechargée
            if (!isLive) return false;
            const locked = project.price_cents > 0 && !project.is_paid;
            let audioUrl: string | undefined;
            if (!locked) {
              const res = await fetch(`/api/stream/${encodeURIComponent(token)}?version=${encodeURIComponent(versionId)}`).catch(() => null);
              if (res?.ok) audioUrl = (await res.json().catch(() => ({}))).url;
              if (!audioUrl) return false;
            }
            const bust = (u?: string) => (u && /^https?:/.test(u) ? `${u.split("?")[0]}?r=${Date.now()}` : u);
            setProject((prev) =>
              prev
                ? {
                    ...prev,
                    versions: prev.versions.map((v) =>
                      v.id === versionId ? { ...v, audio_url: audioUrl ?? v.audio_url, preview_url: bust(v.preview_url) } : v
                    ),
                  }
                : prev
            );
            return true;
          }}
          onListenHeat={handleListenHeat}
          onLiveActivity={room.setActivity}
          onNoteTyping={(on, at) => room.setTyping(on, "note", at)}
          deliveryExtra={<StemsPanel mode="client" store={files} locked={project.price_cents > 0 && !project.is_paid} shareToken={token} />}
        />
        </>
        )}
        {hasListened && <InstallApp variant="client" compact appLabel={project.title} demo={!isLive} className="mt-5" />}
      </main>
      <SentWithWave />
      {/* Place pour les boutons flottants (micro, Épingler, Écrire) : le pied de page reste lisible */}
      <StudioFooter studio={studio} className="pb-28" />
      <UndoHost />
      <GuideSlideshow open={guideOpen} onClose={() => setGuideOpen(false)} audience="client" studioName={studio.name} />
      <div aria-live="polite" className="fixed z-[60] left-4 right-4 bottom-24 flex justify-center pointer-events-none">
        {pingToast && (
          <p className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-surface border border-stone shadow-lg text-sm font-semibold text-ink">
            <CheckCircle2 className="w-4 h-4 text-emeraldDeep shrink-0" aria-hidden="true" />
            {pingToast}
          </p>
        )}
      </div>
      <MessagesButton unread={unreadFromStudio} onClick={openMessages} label={`Écrire à ${studio.name}`.length > 28 ? "Messages" : `Écrire à ${studio.name}`} />
      <MessagesSheet
        open={messagesOpen}
        onClose={closeMessages}
        title={studio.name}
        subtitle={project.title}
        me="client"
        messages={messages}
        loading={messagesLoading}
        loadError={messagesError}
        onSend={sendMessage}
        askName
        name={clientName}
        onNameChange={changeClientName}
        emptyTitle={`Écrivez à ${studio.name}`}
        emptyHint="Une question, un délai, une idée ? Le studio vous répond ici. Pour un moment précis du morceau, préférez une note sur la piste."
        note={`${studio.name} reçoit votre message dans son espace.`}
        presence={!isLive || room.peer ? "En ligne" : null}
        typing={demoTyping || room.typing?.where === "message" ? `${studio.name} est en train d’écrire…` : null}
        onTyping={(on) => room.setTyping(on, "message")}
      />
    </div>
  );
}
