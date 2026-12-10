/** Adresses de l'application, au même endroit pour les liens, les redirections et Supabase. */
export const ROUTES = {
  home: "/",
  signup: "/inscription",
  login: "/connexion",
  dashboard: "/dashboard",
} as const;

/** Clé de la page à rouvrir après connexion (?suite=/dashboard…). */
export const NEXT_PARAM = "suite";

/**
 * Destination après connexion : uniquement une page du tableau de bord,
 * jamais une adresse externe (« //site.com », « https:// ») : pas de redirection ouverte.
 */
export function safeNext(raw: string | null | undefined): string {
  if (!raw) return ROUTES.dashboard;
  if (!/^\/dashboard(?:[/?#]|$)/.test(raw) || raw.startsWith("//") || raw.includes("\\")) return ROUTES.dashboard;
  return raw;
}

/** Page de connexion qui renverra ensuite vers `next`. */
export function loginUrl(next: string = ROUTES.dashboard): string {
  const target = safeNext(next);
  return target === ROUTES.dashboard ? ROUTES.login : `${ROUTES.login}?${NEXT_PARAM}=${encodeURIComponent(target)}`;
}

/** Nom de studio choisi sur l'écran d'inscription en Mode Démo (aucune base configurée). */
export const DEMO_STUDIO_KEY = "tp-demo-studio";
