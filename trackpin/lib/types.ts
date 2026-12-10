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
