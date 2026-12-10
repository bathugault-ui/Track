"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Disc3,
  Plus,
  Share2,
  Check,
  ExternalLink,
  Upload,
  LogOut,
  ShieldCheck,
} from "lucide-react";
import StudioPlayer from "@/components/StudioPlayer";
import { PreviewStatus, ProjectVersion, TrackComment, TrackProject } from "@/lib/types";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import {
  BrowserAudio,
  createWatermarkedWavBlob,
  extractPeaksFromFile,
  generateDeterministicPeaks,
} from "@/lib/audioUtils";

const INITIAL_DEMO_PROJECT: TrackProject = {
  id: "demo-project-1",
  title: "Nuit Blanche — Mix Master V2 (Démo Studio)",
  bpm: 124,
  share_token: "demo-studio-2026",
  price_cents: 15000,
  currency: "eur",
  is_paid: false,
  watermark_enabled: true,
  watermark_interval_sec: 15,
  versions: [
    {
      id: "v1",
      project_id: "demo-project-1",
      label: "V1 · Mix Brut",
      file_path: "demo_v1.wav",
      duration_seconds: 12,
      lufs_integrated: -16.2,
      peaks: generateDeterministicPeaks("nuit-blanche-v1", 130),
    },
    {
      id: "v2",
      project_id: "demo-project-1",
      label: "V2 · Master Final",
      file_path: "demo_v2.wav",
      duration_seconds: 12,
      lufs_integrated: -13.8,
      peaks: generateDeterministicPeaks("nuit-blanche-v2", 130),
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
      resolved: false,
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
  ],
};

export default function DashboardPage() {
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authMessage, setAuthMessage] = useState("");

  const [projects, setProjects] = useState<TrackProject[]>([INITIAL_DEMO_PROJECT]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>(INITIAL_DEMO_PROJECT.id);
  const [previewRole, setPreviewRole] = useState<"creator" | "client">("creator");
  const [copiedLink, setCopiedLink] = useState(false);

  // Formulaire création projet
  const [showNewModal, setShowNewModal] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newBpm, setNewBpm] = useState(120);
  const [newPriceEur, setNewPriceEur] = useState(150);
  const [newFile, setNewFile] = useState<File | null>(null);
  const [creating, setCreating] = useState(false);
  const [createStep, setCreateStep] = useState("");
  const [createError, setCreateError] = useState("");

  const activeProject =
    projects.find((p) => p.id === selectedProjectId) || projects[0];

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;

    supabase.auth.getUser().then(({ data }) => {
      if (data.user?.email) {
        setUserEmail(data.user.email);
        loadUserProjects(data.user.id);
      }
    });
  }, []);

  // Version vue par le créateur : original sans bip (lien signé, bucket privé) + écoute protégée
  const mapOwnerVersion = async (v: Record<string, unknown>): Promise<ProjectVersion> => {
    const filePath = String(v.file_path);
    const previewPath = v.preview_path ? String(v.preview_path) : null;
    const { data: signed } = await supabase!.storage
      .from("audio-originals")
      .createSignedUrl(filePath, 60 * 60);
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
        versions: await Promise.all(
          ((r.project_versions || []) as Record<string, unknown>[]).map(mapOwnerVersion)
        ),
        comments: (r.comments || []) as TrackComment[],
      })));
      setProjects(mapped);
      // On garde le projet affiché s'il existe toujours
      setSelectedProjectId((prev) => (mapped.some((p) => p.id === prev) ? prev : mapped[0].id));
    }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setAuthMessage("");
    const { data, error } = await supabase.auth.signInWithPassword({
      email: authEmail,
      password: authPassword,
    });
    if (error) {
      const signUp = await supabase.auth.signUp({
        email: authEmail,
        password: authPassword,
      });
      if (signUp.error) {
        setAuthMessage(signUp.error.message);
      } else {
        setAuthMessage("Compte créé ! Vérifiez vos emails ou reconnectez-vous.");
      }
      return;
    }
    if (data.user) {
      setUserEmail(data.user.email || null);
      loadUserProjects(data.user.id);
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setCreateError("");
    setCreating(true);

    try {
      let peaks = generateDeterministicPeaks(newTitle, 130);
      let duration = 12;
      let localUrl: string | undefined = undefined;
      let decoded: BrowserAudio | null = null;

      if (newFile) {
        if (!/\.(wav|mp3)$/i.test(newFile.name)) {
          setCreateError("Format non pris en charge : importez un fichier WAV ou MP3.");
          return;
        }
        const extracted = await extractPeaksFromFile(newFile, 130);
        peaks = extracted.peaks;
        duration = extracted.duration;
        decoded = extracted.audio;
        localUrl = URL.createObjectURL(newFile);
      }

      if (isSupabaseConfigured && supabase && userEmail) {
        const { data: userData } = await supabase.auth.getUser();
        const userId = userData.user?.id;
        if (userId) {
          const { data: created, error } = await supabase
            .from("projects")
            .insert({
              user_id: userId,
              title: newTitle.trim(),
              bpm: newBpm,
              price_cents: Math.round(newPriceEur * 100),
              watermark_enabled: newPriceEur > 0,
            })
            .select()
            .single();

          if (!error && created) {
            if (!newFile) {
              setCreateError("Ajoutez un fichier audio pour créer le projet en ligne.");
              await supabase.from("projects").delete().eq("id", created.id);
              return;
            }

            // 1. L'original part dans le bucket PRIVÉ (jamais accessible directement au client)
            const safeName = newFile.name.replace(/[^a-zA-Z0-9._-]/g, "_");
            const filePath = `${userId}/${created.id}/${Date.now()}_${safeName}`;
            setCreateStep("Envoi du fichier original…");
            const { error: uploadError } = await supabase.storage
              .from("audio-originals")
              .upload(filePath, newFile, { contentType: newFile.type || undefined });
            if (uploadError) {
              setCreateError(`Échec de l'envoi : ${uploadError.message}`);
              await supabase.from("projects").delete().eq("id", created.id);
              return;
            }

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
            let previewFailed = false;
            if (version && watermark) {
              setCreateStep("Création de l'écoute protégée (bip incrusté)…");
              const previewError = await requestPreview(version.id);
              if (previewError) {
                previewFailed = true;
                setCreateError(
                  `Projet créé, mais l'écoute protégée a échoué : ${previewError}. Utilisez « Régénérer l'écoute protégée » dans le coffret.`
                );
              }
            }

            await loadUserProjects(userId);
            if (previewFailed) return; // la modale reste ouverte pour afficher l'erreur
            setShowNewModal(false);
            setNewTitle("");
            setNewFile(null);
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
        watermark_enabled: newPriceEur > 0,
        watermark_interval_sec: 15,
        versions: [
          {
            id: `v-${Date.now()}`,
            project_id: `local-${Date.now()}`,
            label: "V1 · Mix",
            file_path: newFile?.name || "mix.wav",
            audio_url: localUrl,
            preview_url:
              decoded && newPriceEur > 0
                ? URL.createObjectURL(createWatermarkedWavBlob(decoded, 15))
                : undefined,
            duration_seconds: duration,
            lufs_integrated: -14,
            peaks,
          },
        ],
        comments: [],
      };

      setProjects((prev) => [createdLocal, ...prev]);
      setSelectedProjectId(createdLocal.id);
      setShowNewModal(false);
      setNewTitle("");
      setNewFile(null);
    } finally {
      setCreating(false);
      setCreateStep("");
    }
  };

  const handleAddComment = async (newComment: Omit<TrackComment, "id">) => {
    if (isSupabaseConfigured && supabase && !activeProject.id.startsWith("demo") && !activeProject.id.startsWith("local")) {
      const { data } = await supabase
        .from("comments")
        .insert(newComment)
        .select()
        .single();
      if (data) {
        setProjects((prev) =>
          prev.map((p) =>
            p.id === activeProject.id
              ? { ...p, comments: [...p.comments, data as TrackComment] }
              : p
          )
        );
        return;
      }
    }

    const localComment: TrackComment = {
      ...newComment,
      id: `c-${Date.now()}`,
    };
    setProjects((prev) =>
      prev.map((p) =>
        p.id === activeProject.id
          ? { ...p, comments: [...p.comments, localComment] }
          : p
      )
    );
  };

  const handleToggleResolve = async (commentId: string, resolved: boolean) => {
    if (isSupabaseConfigured && supabase && !activeProject.id.startsWith("demo") && !activeProject.id.startsWith("local")) {
      await supabase.from("comments").update({ resolved }).eq("id", commentId);
    }
    setProjects((prev) =>
      prev.map((p) =>
        p.id === activeProject.id
          ? {
              ...p,
              comments: p.comments.map((c) =>
                c.id === commentId ? { ...c, resolved } : c
              ),
            }
          : p
      )
    );
  };

  const handleRegeneratePreview = async (intervalSec: number) => {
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
            if (v.preview_url) URL.revokeObjectURL(v.preview_url);
            const blob = createWatermarkedWavBlob({ channels, sampleRate: decoded.sampleRate }, intervalSec);
            return { ...v, preview_url: URL.createObjectURL(blob) };
          } finally {
            await ctx.close();
          }
        })
      );
      setProjects((prev) =>
        prev.map((p) => (p.id === project.id ? { ...p, watermark_interval_sec: intervalSec, versions } : p))
      );
      return;
    }

    // 1. Nouvel intervalle enregistré (le créateur est propriétaire du projet)
    const { error } = await supabase!
      .from("projects")
      .update({ watermark_interval_sec: intervalSec })
      .eq("id", project.id);
    if (error) throw new Error(`Impossible d'enregistrer l'intervalle : ${error.message}`);

    setProjects((prev) =>
      prev.map((p) =>
        p.id === project.id
          ? {
              ...p,
              watermark_interval_sec: intervalSec,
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
      alert(data.error || "Le paiement n'a pas pu démarrer.");
      return;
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

  const copyShareUrl = () => {
    const url = `${window.location.origin}/share/${activeProject.share_token}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Barre de navigation Daylight Hardware */}
      <header className="bg-white border-b border-stone sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-vermilion text-white flex items-center justify-center shadow-sm">
              <Disc3 className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-base tracking-tight text-ink">
                TrackPin
              </span>
              <span className="ml-2 px-2 py-0.5 rounded-md text-[10px] font-mono bg-alabaster border border-stone text-muted">
                {isSupabaseConfigured ? "CLOUD SYNC" : "STUDIO DÉMO"}
              </span>
            </div>
          </div>

          {/* Bascule Vue Créateur / Vue Client */}
          <div className="hidden md:flex items-center bg-alabaster p-1 rounded-xl border border-stone">
            <button
              onClick={() => setPreviewRole("creator")}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition ${
                previewRole === "creator"
                  ? "bg-white text-ink shadow-sm border border-stone"
                  : "text-muted hover:text-ink"
              }`}
            >
              Vue Créateur (Studio)
            </button>
            <button
              onClick={() => setPreviewRole("client")}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition ${
                previewRole === "client"
                  ? "bg-white text-ink shadow-sm border border-stone"
                  : "text-muted hover:text-ink"
              }`}
            >
              Vue Client (Lien Partagé)
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={copyShareUrl}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-alabaster border border-stone text-xs font-medium text-ink hover:border-ink/40 transition"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emeraldStudio" /> Lien copié
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5" /> Partager
                </>
              )}
            </button>

            <Link
              href={`/share/${activeProject.share_token}`}
              target="_blank"
              className="hidden sm:inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white border border-stone text-xs font-medium text-muted hover:text-ink transition"
              title="Ouvrir la page client publique dans un nouvel onglet"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>

            <button
              onClick={() => setShowNewModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-ink text-white text-xs font-medium hover:opacity-90 transition shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              Nouveau projet
            </button>
          </div>
        </div>
      </header>

      {/* Bandeau de connexion Supabase si configuré et non connecté */}
      {isSupabaseConfigured && !userEmail && (
        <div className="bg-white border-b border-stone">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-ink">
              <ShieldCheck className="w-4 h-4 text-vermilion" />
              <span>
                Connectez-vous à votre espace Supabase pour sauvegarder vos projets en ligne :
              </span>
            </div>
            <form onSubmit={handleAuth} className="flex flex-wrap items-center gap-2">
              <input
                type="email"
                required
                placeholder="Email studio"
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                className="px-3 py-1.5 rounded-lg bg-alabaster border border-stone text-xs"
              />
              <input
                type="password"
                required
                placeholder="Mot de passe"
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                className="px-3 py-1.5 rounded-lg bg-alabaster border border-stone text-xs"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-vermilion text-white text-xs font-medium"
              >
                Connexion / Inscription
              </button>
            </form>
            {authMessage && <p className="text-xs text-vermilion w-full">{authMessage}</p>}
          </div>
        </div>
      )}

      {/* Contenu principal */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8">
        {/* Sélecteur de projets si plusieurs projets */}
        {projects.length > 1 && (
          <div className="flex items-center gap-2 mb-6 overflow-x-auto pb-1">
            {projects.map((p) => (
              <button
                key={p.id}
                onClick={() => setSelectedProjectId(p.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-medium border whitespace-nowrap transition ${
                  p.id === activeProject.id
                    ? "bg-white border-ink text-ink shadow-sm"
                    : "bg-white/60 border-stone text-muted hover:text-ink"
                }`}
              >
                {p.title}
              </button>
            ))}
          </div>
        )}

        <StudioPlayer
          project={activeProject}
          mode={previewRole}
          onAddComment={handleAddComment}
          onToggleResolve={handleToggleResolve}
          onUnlockPayment={handleUnlockPayment}
          onRegeneratePreview={handleRegeneratePreview}
        />

        {userEmail && supabase && (
          <div className="mt-8 flex justify-end">
            <button
              onClick={async () => {
                await supabase!.auth.signOut();
                setUserEmail(null);
              }}
              className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-ink"
            >
              <LogOut className="w-3.5 h-3.5" /> Déconnexion ({userEmail})
            </button>
          </div>
        )}
      </main>

      {/* Modale Création de Projet */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-ink/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-stone rounded-2xl max-w-md w-full p-6 shadow-xl">
            <h3 className="text-base font-semibold text-ink">
              Créer un nouveau lien TrackPin
            </h3>
            <p className="text-xs text-muted mt-1">
              Importez un fichier MP3/WAV et définissez le montant du coffret de livraison.
            </p>

            <form onSubmit={handleCreateProject} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-ink mb-1">
                  Titre du morceau / projet
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Horizon — Mix Final V1"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-alabaster border border-stone text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-ink mb-1">
                    Tempo (BPM)
                  </label>
                  <input
                    type="number"
                    min={40}
                    max={260}
                    value={newBpm}
                    onChange={(e) => setNewBpm(Number(e.target.value))}
                    className="w-full px-3.5 py-2 rounded-xl bg-alabaster border border-stone text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink mb-1">
                    Prix Coffret WAV (€)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={5}
                    value={newPriceEur}
                    onChange={(e) => setNewPriceEur(Number(e.target.value))}
                    className="w-full px-3.5 py-2 rounded-xl bg-alabaster border border-stone text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-ink mb-1">
                  Fichier audio (WAV ou MP3)
                </label>
                <label className="flex items-center justify-center gap-2 p-4 rounded-xl bg-alabaster border border-dashed border-stone cursor-pointer hover:border-ink/40 text-xs text-muted">
                  <Upload className="w-4 h-4 text-vermilion" />
                  <span>{newFile ? newFile.name : "Sélectionner un fichier audio"}</span>
                  <input
                    type="file"
                    accept=".wav,.mp3,audio/wav,audio/mpeg"
                    className="hidden"
                    onChange={(e) => setNewFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>

              {createError && (
                <p className="text-xs text-vermilion bg-orange-50 border border-orange-200 rounded-xl px-3 py-2">
                  {createError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => { setShowNewModal(false); setCreateError(""); }}
                  className="px-4 py-2 rounded-xl border border-stone text-xs font-medium text-muted hover:text-ink"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 rounded-xl bg-vermilion text-white text-xs font-semibold hover:opacity-95"
                >
                  {creating ? createStep || "Création..." : "Créer le studio"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
