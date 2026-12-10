import type React from "react";

/** Identité visuelle du studio, affichée sur la page client. */
export interface StudioBrand {
  name: string;
  tagline?: string | null;
  /** Couleur d'accent au format #RRGGBB. */
  accent?: string | null;
  /** Chemin du logo dans le bucket public studio-logos (côté base). */
  logo_path?: string | null;
  /** URL affichable du logo (publique, ou blob en démo). */
  logo_url?: string | null;
  /** E-mail, site ou réseau social affiché au client. */
  contact?: string | null;
  /** Comment régler le studio (IBAN, PayPal…), montré au client tant que le master n'est pas payé. */
  payment_info?: string | null;
}

export const DEFAULT_ACCENT = "#0EA5E9";

export const ACCENT_PRESETS = [
  { name: "Ciel", hex: "#0EA5E9" },
  { name: "Vermillon", hex: "#FF4D1C" },
  { name: "Indigo", hex: "#4F46E5" },
  { name: "Océan", hex: "#0E7490" },
  { name: "Forêt", hex: "#15803D" },
  { name: "Prune", hex: "#9D174D" },
  { name: "Or", hex: "#D4A017" },
  { name: "Encre", hex: "#27272A" },
];

export const isHexColor = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v);

const toRgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];

function luminance([r, g, b]: [number, number, number]) {
  const c = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

/** Rapport de contraste WCAG avec le blanc. */
export const contrastWithWhite = (rgb: [number, number, number]) => 1.05 / (luminance(rgb) + 0.05);

/**
 * Variante « forte » de la couleur : assombrie juste assez pour un texte blanc lisible
 * (≥ 4,5:1, WCAG AA). Sert aux boutons pleins et aux textes colorés sur fond blanc.
 */
export function strongVariant(hex: string): [number, number, number] {
  let rgb = toRgb(hex);
  for (let i = 0; i < 40 && contrastWithWhite(rgb) < 4.6; i++) {
    rgb = rgb.map((v) => Math.round(v * 0.92)) as [number, number, number];
  }
  return rgb;
}

/** Surface des cartes en thème sombre : sert de référence pour la variante claire. */
const DARK_SURFACE: [number, number, number] = [25, 25, 28];
const contrast = (a: [number, number, number], b: [number, number, number]) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/**
 * Variante « claire » : éclaircie juste assez pour un texte coloré lisible sur les cartes
 * sombres (≥ 4,5:1). Sert au thème « Studio de nuit ».
 */
export function lightVariant(hex: string): [number, number, number] {
  let rgb = toRgb(hex);
  for (let i = 0; i < 40 && contrast(rgb, DARK_SURFACE) < 4.6; i++) {
    rgb = rgb.map((v) => Math.round(v + (255 - v) * 0.1)) as [number, number, number];
  }
  return rgb;
}

/** Variables CSS à poser sur un conteneur pour colorer tout ce qu'il contient. */
export function brandStyle(accent?: string | null): React.CSSProperties {
  const hex = isHexColor(accent) ? accent : DEFAULT_ACCENT;
  return {
    "--brand": toRgb(hex).join(" "),
    "--brand-strong": strongVariant(hex).join(" "),
    "--brand-light": lightVariant(hex).join(" "),
  } as React.CSSProperties;
}

/** La couleur choisie a-t-elle dû être assombrie pour rester lisible ? */
export const wasAdjusted = (hex: string) => isHexColor(hex) && contrastWithWhite(toRgb(hex)) < 4.6;

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "S";

/** Lien cliquable pour le contact : e-mail, site web ou texte simple. */
export function contactHref(contact?: string | null): string | null {
  if (!contact) return null;
  const c = contact.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c)) return `mailto:${c}`;
  if (/^https?:\/\/[^\s]+$/i.test(c)) return c;
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(c)) return `https://${c}`;
  return null;
}
