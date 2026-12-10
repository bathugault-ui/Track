export type CheckStatus = "ok" | "warn" | "error";

export interface DiagnosticCheck {
  id: string;
  group: "Supabase" | "Stockage" | "Paiement" | "E-mails" | "Application";
  label: string;
  status: CheckStatus;
  detail: string;
  /** Ce qu'il faut faire pour corriger, en une phrase. */
  fix?: string;
}

export interface DiagnosticResult {
  environment: string;
  checkedAt: string;
  checks: DiagnosticCheck[];
}
