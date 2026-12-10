"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Disc3 } from "lucide-react";
import StudioPlayer from "@/components/StudioPlayer";
import { TrackComment, TrackProject } from "@/lib/types";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { generateDeterministicPeaks } from "@/lib/audioUtils";

export default function ShareClientPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token || "demo";

  const [project, setProject] = useState<TrackProject | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadProject = async () => {
      if (isSupabaseConfigured && supabase) {
        const { data } = await supabase
          .from("projects")
          .select("*, project_versions(*), comments(*)")
          .eq("share_token", token)
          .single();

        if (data) {
          setProject({
            id: data.id,
            title: data.title,
            bpm: Number(data.bpm),
            share_token: data.share_token,
            price_cents: data.price_cents,
            currency: data.currency,
            is_paid: data.is_paid,
            watermark_enabled: data.watermark_enabled,
            watermark_interval_sec: data.watermark_interval_sec,
            versions: (data.project_versions || []).map((v: Record<string, unknown>) => ({
              id: String(v.id),
              project_id: String(v.project_id),
              label: String(v.label),
              file_path: String(v.file_path),
              master_file_path: v.master_file_path ? String(v.master_file_path) : null,
              audio_url: supabase!.storage
                .from("audio-files")
                .getPublicUrl(String(v.file_path)).data.publicUrl,
              duration_seconds: Number(v.duration_seconds || 0),
              lufs_integrated: Number(v.lufs_integrated || -14),
              peaks: Array.isArray(v.peaks) ? (v.peaks as number[]) : [],
            })),
            comments: (data.comments || []) as TrackComment[],
          });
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
      const { data } = await supabase
        .from("comments")
        .insert(newComment)
        .select()
        .single();
      if (data) {
        setProject({
          ...project,
          comments: [...project.comments, data as TrackComment],
        });
        return;
      }
    }
    setProject({
      ...project,
      comments: [...project.comments, { ...newComment, id: `c-${Date.now()}` }],
    });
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
    const data = await res.json();
    if (data.checkoutUrl) {
      window.location.href = data.checkoutUrl;
      return;
    }
    setProject({ ...project, is_paid: true });
  };

  if (loading || !project) {
    return (
      <div className="min-h-screen flex items-center justify-center text-xs font-mono text-muted">
        Chargement de la session audio...
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="bg-white border-b border-stone">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-vermilion text-white flex items-center justify-center">
              <Disc3 className="w-4 h-4" />
            </div>
            <span className="font-bold text-sm text-ink">TrackPin</span>
            <span className="text-xs text-muted">· Espace Écoute & Validation</span>
          </div>
          <span className="text-[11px] font-mono text-muted">
            Aucun compte requis
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8">
        <StudioPlayer
          project={project}
          mode="client"
          onAddComment={handleAddComment}
          onUnlockPayment={handleUnlockPayment}
        />
      </main>
    </div>
  );
}
