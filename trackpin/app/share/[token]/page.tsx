"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { CheckCircle2, Disc3, Loader2, UserX } from "lucide-react";
import StudioPlayer from "@/components/StudioPlayer";
import { ProjectVersion, TrackComment, TrackProject } from "@/lib/types";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { generateDeterministicPeaks } from "@/lib/audioUtils";

type SharedVersionRow = Omit<ProjectVersion, "audio_url" | "preview_url" | "file_path">;
type SharedProjectRow = Omit<TrackProject, "versions" | "comments"> & {
  versions: SharedVersionRow[];
  comments: TrackComment[];
};

/**
 * Le client reçoit toujours l'écoute protégée (bip incrusté, URL publique).
 * L'original sans bip n'est demandé à /api/stream que si le serveur l'autorise
 * (coffret réglé, gratuit ou watermark désactivé) ; sinon il n'est jamais chargé.
 */
async function mapSharedProject(data: SharedProjectRow): Promise<TrackProject> {
  const cleanAllowed = !(data.price_cents > 0 && !data.is_paid && data.watermark_enabled);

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

  return { ...data, bpm: Number(data.bpm), versions, comments: data.comments || [] };
}

export default function ShareClientPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token || "demo";

  const [project, setProject] = useState<TrackProject | null>(null);
  const [loading, setLoading] = useState(true);
  // Retour de Lemon Squeezy (?paiement=ok) : le webhook peut arriver quelques secondes après le client
  const [paymentReturn, setPaymentReturn] = useState<"idle" | "waiting" | "done" | "late">("idle");

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (new URLSearchParams(window.location.search).get("paiement") === "ok") {
      setPaymentReturn("waiting");
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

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
    const timer = window.setInterval(async () => {
      tries += 1;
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
      }

      // Fallback démo si lien test
      setProject({
        id: "shared-demo",
        title: `Session Client — ${token}`,
        bpm: 124,
        share_token: token,
        price_cents: 15000,
        currency: "eur",
        is_paid: false,
        watermark_enabled: true,
        watermark_interval_sec: 15,
        has_master: true,
        versions: [
          {
            id: "v1",
            project_id: "shared-demo",
            label: "V1 · Mix Final",
            file_path: "mix.wav",
            duration_seconds: 12,
            lufs_integrated: -14,
            peaks: generateDeterministicPeaks(token, 130),
          },
        ],
        comments: [],
      });
      setLoading(false);
    };

    loadProject();
  }, [token]);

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
      });
      if (error || !data) {
        throw new Error("La note n'a pas pu être enregistrée. Vérifiez votre nom et votre message.");
      }
      setProject({ ...project, comments: [...project.comments, data as TrackComment] });
      return;
    }
    setProject({
      ...project,
      comments: [...project.comments, { ...newComment, id: `c-${Date.now()}`, created_at: new Date().toISOString() }],
    });
  };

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
      return;
    }
    setProject({ ...project, approved_at: new Date().toISOString(), approved_by: name, approved_version: versionLabel });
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
      alert(data.error || "Le paiement n'a pas pu démarrer.");
      return;
    }
    if (data.demo) {
      setProject({ ...project, is_paid: true });
      return;
    }
    // Projet réel : on relit l'état de paiement depuis le serveur au lieu de le supposer.
    const { data: fresh } = await supabase!.rpc("get_shared_project", { p_token: token });
    if (fresh) setProject(await mapSharedProject(fresh));
  };

  if (loading || !project) {
    return (
      <div className="min-h-screen grid place-items-center px-6" role="status">
        <div className="text-center">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-vermilion text-white grid place-items-center animate-pulse" aria-hidden="true">
            <Disc3 className="w-6 h-6" />
          </div>
          <p className="mt-3 text-base text-muted">Chargement de votre écoute…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <a
        href="#contenu"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-3 focus:rounded-xl focus:bg-ink focus:text-white"
      >
        Aller au contenu
      </a>
      <header className="bg-white border-b border-stone">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-vermilion text-white grid place-items-center" aria-hidden="true">
              <Disc3 className="w-5 h-5" />
            </div>
            <div className="leading-tight">
              <span className="block font-bold text-lg text-ink">TrackPin</span>
              <span className="block text-xs text-muted">Espace d’écoute et de validation</span>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-alabaster border border-stone text-sm text-ink">
            <UserX className="w-4 h-4 text-muted" aria-hidden="true" />
            Aucun compte requis
          </span>
        </div>
      </header>

      <main id="contenu" className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10">
        {paymentReturn !== "idle" && (
          <div
            role="status"
            className={`mb-5 flex items-start gap-3 p-4 rounded-2xl border ${
              paymentReturn === "done" ? "bg-emerald-50 border-emerald-200 text-emerald-900" : "bg-white border-stone text-ink"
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
        <StudioPlayer
          project={project}
          mode="client"
          onAddComment={handleAddComment}
          onUnlockPayment={handleUnlockPayment}
          onApprove={handleApprove}
        />
      </main>
    </div>
  );
}
