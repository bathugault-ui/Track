import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Couleurs neutres pilotées par le thème (clair ou « Studio de nuit ») : voir app/globals.css
        canvas: "rgb(var(--c-canvas) / <alpha-value>)",
        surface: "rgb(var(--c-surface) / <alpha-value>)",
        alabaster: "rgb(var(--c-inset) / <alpha-value>)",
        stone: "rgb(var(--c-line) / <alpha-value>)",
        // Bordure des champs et contrôles : contraste ≥ 3:1 dans les deux thèmes (WCAG 1.4.11)
        stoneStrong: "rgb(var(--c-line-strong) / <alpha-value>)",
        ink: "rgb(var(--c-ink) / <alpha-value>)",
        onInk: "rgb(var(--c-on-ink) / <alpha-value>)",
        // Texte secondaire : ≥ 5,9:1 dans les deux thèmes
        muted: "rgb(var(--c-muted) / <alpha-value>)",
        // Fond sombre fixe (bandeau d'appel de la page d'accueil)
        night: "#18181B",
        // Accents décoratifs (forme d'onde, pastilles, logo)
        vermilion: "#FF4D1C",
        emeraldStudio: "#10B981",
        // Variantes accessibles pour le texte et les boutons pleins (≥ 4,5:1 avec du blanc)
        vermilionDeep: "#D63A0E",
        vermilionInk: "#B8320A",
        emeraldDeep: "#047857",
        // Palette « planche éditoriale » : aplats vifs avec texte noir (jet) dessus
        pop: "#7DD3FC",
        popSoft: "#A5E1FD",
        lime: "#C6F36B",
        sun: "#F2C94C",
        tang: "#FF7A45",
        grape: "#4B2582",
        jet: "#0B0B0C",
        // Couleur du studio (page client), réglée par variables CSS : voir lib/brand.ts
        brand: "rgb(var(--brand) / <alpha-value>)",
        brandStrong: "rgb(var(--brand-strong) / <alpha-value>)",
        // Couleur du studio pour du texte sur le fond courant (éclaircie en thème sombre)
        brandText: "rgb(var(--brand-text) / <alpha-value>)",
      },
      transitionProperty: {
        // « scale » et « translate » en plus : animations au toucher (voir globals.css)
        DEFAULT:
          "color, background-color, border-color, text-decoration-color, fill, stroke, opacity, box-shadow, transform, filter, backdrop-filter, scale, translate",
      },
      boxShadow: {
        card: "0 1px 2px rgb(0 0 0 / 0.04), 0 8px 24px -12px rgb(0 0 0 / 0.14)",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "monospace"],
        // Page d'accueil : titres condensés en capitales et texte d'accompagnement à empattements
        display: ["var(--font-display)", "Impact", "Arial Narrow", "sans-serif"],
        serif: ["var(--font-serif)", "Georgia", "serif"],
      },
    },
  },
  plugins: [],
};

export default config;
