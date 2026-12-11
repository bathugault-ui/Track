/**
 * Nouveautés montrées aux studios (bandeau du tableau de bord).
 * Pour annoncer une mise à jour : ajoutez une entrée EN HAUT, avec un id nouveau.
 */
export interface ChangelogEntry {
  id: string;
  date: string; // AAAA-MM-JJ
  title: string;
  items: string[];
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    id: "2026-12-11-beta",
    date: "2026-12-11",
    title: "Bienvenue dans la bêta",
    items: [
      "Modifiez ou supprimez vos projets avec le crayon, et gérez vos propres tâches dans « À faire ».",
      "Paiement direct : indiquez vos coordonnées dans « Ma page client », puis « Marquer comme payé » pour débloquer le master.",
      "En direct : voyez quand votre client écoute, où il en est et quand il vous écrit.",
      "Nouveau logo .wave.",
    ],
  },
];

export const LATEST_CHANGE = CHANGELOG[0];
