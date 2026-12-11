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

/** « Continuer sans installer » : l'invitation ne repropose pas l'installation pendant cette visite. */
const SKIP_KEY = "wave-skip-install";
export function skipInstallThisVisit() {
  try {
    sessionStorage.setItem(SKIP_KEY, "1");
  } catch {
    /* stockage indisponible */
  }
}
export function installSkipped(): boolean {
  try {
    return sessionStorage.getItem(SKIP_KEY) === "1";
  } catch {
    return false;
  }
}

/** Lien d'invitation : uniquement lettres, chiffres et tirets. */
export const isBetaCodeShape = (code: string) => /^[A-Za-z0-9-]{6,64}$/.test(code);
