/** Candidatures à la bêta (/testeur) : choix du formulaire et message d'invitation. */

export type ApplyRole = "inge" | "beatmaker" | "les-deux" | "artiste";
export type ApplyVolume = "" | "1-3" | "4-10" | "10+";

export const APPLY_ROLES: { id: ApplyRole; label: string }[] = [
  { id: "inge", label: "Ingé son" },
  { id: "beatmaker", label: "Beatmaker" },
  { id: "les-deux", label: "Les deux" },
  { id: "artiste", label: "Artiste" },
];

export const APPLY_VOLUMES: { id: Exclude<ApplyVolume, "">; label: string }[] = [
  { id: "1-3", label: "1 à 3" },
  { id: "4-10", label: "4 à 10" },
  { id: "10+", label: "Plus de 10" },
];

export const APPLY_CURRENT = ["Vocaux WhatsApp", "Messages (Insta, SMS…)", "E-mail", "En studio, de vive voix", "Autre"] as const;

export const roleLabel = (r: string) => APPLY_ROLES.find((x) => x.id === r)?.label ?? r;
export const volumeLabel = (v: string) => APPLY_VOLUMES.find((x) => x.id === v)?.label ?? "";

/** Message d'invitation prêt à envoyer (e-mail ou message privé). */
export function inviteMessage(name: string, link: string): { subject: string; body: string } {
  const first = name.trim().split(/\s+/)[0] || "";
  return {
    subject: "Ton invitation à la bêta .wave",
    body: [
      `Salut ${first} !`,
      "",
      "Merci pour ta candidature, tu fais partie des testeurs de .wave 🎧",
      "",
      `Ouvre ce lien dans Safari (ou Chrome sur Android), installe l'app puis crée ton compte : ${link}`,
      "",
      "Le mieux : essaie-la sur un vrai projet avec un client dans les 2 semaines. Le moindre bug ou la moindre idée, réponds simplement à ce message.",
      "",
      "À très vite !",
    ].join("\n"),
  };
}
