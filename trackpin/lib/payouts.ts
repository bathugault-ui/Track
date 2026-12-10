/** État du compte de paiement d'un studio, vu par l'interface (partagé navigateur / serveur). */
export type PayoutState =
  | "none" // pas encore commencé
  | "incomplete" // inscription Stripe commencée, pas terminée
  | "review" // inscription envoyée, Stripe vérifie
  | "restricted" // Stripe a besoin d'informations ou a suspendu les paiements
  | "active"; // les clients peuvent payer

export interface PayoutStatus {
  state: PayoutState;
  country?: string | null;
  payoutsEnabled?: boolean;
  requirementsDue?: number;
  /** Commission TrackPin en % (affichée au studio, jamais au client). */
  feePercent?: number;
  /** Mode test Stripe : aucun vrai paiement. */
  testMode?: boolean;
  /** Le serveur a-t-il une clé Stripe ? Sinon, rien n'est possible. */
  configured?: boolean;
}

export interface PayoutRow {
  country?: string | null;
  details_submitted: boolean;
  charges_enabled: boolean;
  payouts_enabled: boolean;
  requirements_due: number;
  disabled_reason?: string | null;
}

export function payoutStateOf(row: PayoutRow | null | undefined): PayoutState {
  if (!row) return "none";
  if (row.charges_enabled) return "active";
  if (!row.details_submitted) return "incomplete";
  if (row.disabled_reason || row.requirements_due > 0) return "restricted";
  return "review";
}

export const PAYOUT_COUNTRY_LABELS: Record<string, string> = {
  FR: "France",
  BE: "Belgique",
  CH: "Suisse",
  LU: "Luxembourg",
};

export const PAYOUT_STATE_LABELS: Record<PayoutState, string> = {
  none: "Paiements non activés",
  incomplete: "Inscription à terminer",
  review: "Vérification en cours",
  restricted: "Informations demandées",
  active: "Paiements activés",
};
