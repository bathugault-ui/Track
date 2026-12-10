export type PreviewStatus = "none" | "pending" | "processing" | "ready" | "failed";

export type CommentCategory = "mix" | "vocal" | "arrangement" | "approved";

export interface TrackComment {
  id: string;
  project_id: string;
  version_label: string;
  author_name: string;
  author_role: "creator" | "client";
  timestamp_sec: number;
  category: CommentCategory;
  content: string;
  resolved: boolean;
  created_at?: string;
}

export interface ProjectVersion {
  id: string;
  project_id: string;
  label: string;
  file_path: string;
  master_file_path?: string | null;
  /** Écoute protégée : MP3 avec bip incrusté, généré côté serveur (bucket public audio-previews). */
  preview_path?: string | null;
  preview_status?: PreviewStatus;
  /** URL de l'écoute protégée (avec bip). */
  preview_url?: string;
  /** URL de l'écoute originale (sans bip) : créateur, ou client après règlement. */
  audio_url?: string;
  duration_seconds: number;
  lufs_integrated: number;
  peaks: number[];
}

export interface TrackProject {
  id: string;
  user_id?: string;
  title: string;
  bpm: number;
  share_token: string;
  price_cents: number;
  currency: string;
  is_paid: boolean;
  watermark_enabled: boolean;
  watermark_interval_sec: number;
  versions: ProjectVersion[];
  comments: TrackComment[];
}
