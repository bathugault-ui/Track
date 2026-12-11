import type { StudioBrand } from "@/lib/brand";
import type { NotificationKind } from "@/lib/emailTemplates";

export type PreviewStatus = "none" | "pending" | "processing" | "ready" | "failed";

export type CommentCategory = "mix" | "vocal" | "arrangement" | "approved";

export interface TrackComment {
  id: string;
  project_id: string;
  version_label: string;
  author_name: string;
  author_role: "creator" | "client";
  timestamp_sec: number;
  /** Note sur une zone : fin du passage (la note couvre timestamp_sec → end_sec). */
  end_sec?: number | null;
  category: CommentCategory;
  content: string;
  resolved: boolean;
  /** Studio uniquement : corrigée dans la session, passera en « Corrigé » à l'envoi de la prochaine version. */
  fix_ready?: boolean;
  /** Réponse : identifiant de la note d'origine (un seul niveau de fil). */
  parent_id?: string | null;
  /** Version dans laquelle le créateur a corrigé la note, ex : « V3 · Voix remontée ». */
  fixed_in_version?: string | null;
  /** Note vocale : chemin dans le bucket voice-notes (ou URL locale en démo) et durée en secondes. */
  voice_path?: string | null;
  voice_duration_sec?: number | null;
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
  /** Mot du studio pour cette version (« J'ai surtout travaillé le refrain »), affiché chez le client. */
  studio_note?: string | null;
  created_at?: string;
}

/** Repère de structure du morceau (Intro, Couplet 1, Refrain 1…), posé par le studio. */
export interface TrackSection {
  t: number;
  label: string;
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
  /** Le master de livraison est déposé (seul champ connu du client). */
  has_master?: boolean;
  /** Lien client : le studio a-t-il activé le paiement en ligne (Stripe) ? */
  payments_ready?: boolean;
  /** Créateur uniquement : nom et taille du master déposé. */
  master_file_name?: string | null;
  master_size_bytes?: number | null;
  /** Créateur uniquement : date de création du projet. */
  created_at?: string;
  /** Validation finale par le client (écrite uniquement par approve_shared_project). */
  approved_at?: string | null;
  approved_by?: string | null;
  approved_version?: string | null;
  /** Structure du morceau, triée par temps (vide si le studio ne l'a pas posée). */
  sections?: TrackSection[];
  /** Tours de révision inclus, choisis par le studio (null ou absent = sans limite). */
  revision_rounds?: number | null;
  /** Le client a signalé avoir fini ses retours sur cette version (écrit par send_shared_feedback). */
  feedback_sent_version?: string | null;
  feedback_sent_at?: string | null;
  /** « Je suis dessus » : dernier passage du studio sur le projet. */
  studio_working_at?: string | null;
  /** Créateur uniquement : adresse du client pour les notifications (jamais renvoyée au client). */
  client_email?: string | null;
  /** Créateur uniquement : artiste (studio_clients) auquel le projet est rattaché. */
  client_id?: string | null;
  /** Le client accepte les e-mails (false s'il s'est désabonné). */
  client_notify?: boolean;
  /** Créateur uniquement : date du désabonnement du client (lui seul peut réactiver). */
  client_unsubscribed_at?: string | null;
  /** Client uniquement : une adresse est enregistrée pour ce projet (sans la révéler). */
  has_client_email?: boolean;
  /** Créateur uniquement : ouvertures du lien et écoutes du client, de la plus récente à la plus ancienne. */
  activity?: ClientActivity[];
  /** Créateur uniquement : messages du client non lus (calculé, pas une colonne). */
  unread_messages?: number;
  /** Créateur uniquement : session MAO liée au projet (logiciel, chemin du fichier, note). Jamais envoyée au client. */
  session_daw?: string | null;
  session_path?: string | null;
  session_note?: string | null;
  /** Identité du studio affichée au client (nom, logo, couleur). */
  studio?: StudioBrand | null;
  versions: ProjectVersion[];
  comments: TrackComment[];
}

/** E-mail envoyé au client (journal client_notifications). */
export interface ClientNotification {
  id: string;
  project_id: string;
  kind: NotificationKind;
  recipient: string;
  status: "pending" | "sent" | "failed" | "skipped";
  error?: string | null;
  created_at: string;
  /** Mode Démo : envoi simulé. */
  demo?: boolean;
}

/** Message de la conversation studio ↔ client (table project_messages). */
export interface ProjectMessage {
  id: string;
  project_id?: string;
  author_role: "creator" | "client";
  author_name: string;
  body: string;
  created_at: string;
  /** Lu par l'autre partie. */
  read_at?: string | null;
  /** Envoi en cours (affichage optimiste). */
  pending?: boolean;
}

/** « Vu par le client » : ouverture du lien ou écoute d'une version (table client_activity). */
export interface ClientActivity {
  id?: string;
  kind: "open" | "listen";
  version_label?: string | null;
  created_at: string;
}
