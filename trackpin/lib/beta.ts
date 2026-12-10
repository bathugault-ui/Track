/** Code d'invitation de la bêta, gardé sur l'appareil entre /beta/<code> et /inscription. */
const KEY = "wave-beta-code";

export function saveBetaCode(code: string) {
  try {
    localStorage.setItem(KEY, code);
  } catch {
    /* stockage indisponible */
  }
}

export function readBetaCode(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** Lien d'invitation : uniquement lettres, chiffres et tirets. */
export const isBetaCodeShape = (code: string) => /^[A-Za-z0-9-]{6,64}$/.test(code);
