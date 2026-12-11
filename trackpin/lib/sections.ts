import type { TrackSection } from "@/lib/types";

/** Parties proposées au studio, dans l'ordre habituel d'un morceau. */
export const SECTION_PRESETS = ["Intro", "Couplet", "Pré-refrain", "Refrain", "Pont", "Drop", "Outro"] as const;

/** Parties qui reviennent : toujours numérotées (« Couplet 1 », « Refrain 2 »…). */
const NUMBERED = new Set(["Couplet", "Pré-refrain", "Refrain", "Drop"]);

/** Repères propres : temps arrondi au dixième, libellé court, triés, sans doublon de temps. */
export function normalizeSections(list: unknown): TrackSection[] {
  if (!Array.isArray(list)) return [];
  const out: TrackSection[] = [];
  for (const s of list) {
    const t = Number((s as TrackSection)?.t);
    const label = String((s as TrackSection)?.label ?? "").trim().slice(0, 40);
    if (!Number.isFinite(t) || t < 0 || !label) continue;
    out.push({ t: Math.round(t * 10) / 10, label });
  }
  out.sort((a, b) => a.t - b.t);
  return out.filter((s, i) => i === 0 || s.t !== out[i - 1].t).slice(0, 60);
}

/** Partie du morceau dans laquelle tombe cet instant (null avant le premier repère). */
export function sectionAt(sections: TrackSection[] | undefined, t: number): TrackSection | null {
  if (!sections || sections.length === 0) return null;
  let found: TrackSection | null = null;
  for (const s of sections) {
    if (s.t <= t + 0.05) found = s;
    else break;
  }
  return found;
}

/** Libellé à donner à une nouvelle partie : « Refrain » → « Refrain 2 » s'il y en a déjà un. */
export function nextSectionLabel(sections: TrackSection[], base: string, at: number): string {
  const name = base.trim();
  const same = sections.filter((s) => s.label === name || s.label.startsWith(`${name} `));
  // Numéro selon la position dans le morceau (renumérotés ensuite par renumberSections)
  if (NUMBERED.has(name)) return `${name} ${same.filter((s) => s.t < at).length + 1}`;
  return same.length > 0 ? `${name} ${same.length + 1}` : name;
}

/** Ajoute (ou renomme, si un repère existe déjà à cet endroit) une partie. */
export function addSection(sections: TrackSection[], at: number, label: string): TrackSection[] {
  const t = Math.round(Math.max(0, at) * 10) / 10;
  const rest = sections.filter((s) => Math.abs(s.t - t) >= 0.5);
  return renumberSections(normalizeSections([...rest, { t, label }]));
}

/** Retire une partie et renumérote les autres. */
export function removeSection(sections: TrackSection[], t: number): TrackSection[] {
  return renumberSections(sections.filter((s) => s.t !== t));
}

/** « Couplet 1, Couplet 3 » → « Couplet 1, Couplet 2 » : les parties numérotées suivent l'ordre du morceau. */
export function renumberSections(sections: TrackSection[]): TrackSection[] {
  const counts: Record<string, number> = {};
  return sections.map((s) => {
    const m = /^(.+) (\d+)$/.exec(s.label);
    if (!m || !NUMBERED.has(m[1])) return s;
    counts[m[1]] = (counts[m[1]] || 0) + 1;
    return { ...s, label: `${m[1]} ${counts[m[1]]}` };
  });
}
