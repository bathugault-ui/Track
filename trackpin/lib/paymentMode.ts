/**
 * Paiement par carte (Stripe) ouvert aux clients ?
 * Par défaut NON (bêta) : le client règle le studio directement (virement, PayPal…)
 * et le studio débloque le master avec « Marquer comme payé ».
 * Pour ouvrir la carte : NEXT_PUBLIC_CARD_PAYMENTS=on dans Vercel, puis remise en ligne.
 */
export const CARD_PAYMENTS = process.env.NEXT_PUBLIC_CARD_PAYMENTS === "on";
