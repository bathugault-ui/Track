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
        alabaster: "#F4F3EF",
        stone: "#E4E2DD",
        // Bordure des champs et contrôles : contraste 3,6:1 (WCAG 1.4.11)
        stoneStrong: "#8A877F",
        ink: "#18181B",
        // Texte secondaire : 5,9:1 sur alabaster (au lieu de 4,7:1)
        muted: "#5E5D58",
        // Accents décoratifs (forme d'onde, pastilles, logo)
        vermilion: "#FF4D1C",
        emeraldStudio: "#10B981",
        // Variantes accessibles pour le texte et les boutons pleins (≥ 4,5:1 avec du blanc)
        vermilionDeep: "#D63A0E",
        vermilionInk: "#B8320A",
        emeraldDeep: "#047857",
        // Couleur du studio (page client), réglée par variables CSS : voir lib/brand.ts
        brand: "rgb(var(--brand) / <alpha-value>)",
        brandStrong: "rgb(var(--brand-strong) / <alpha-value>)",
      },
      boxShadow: {
        card: "0 1px 2px rgba(24,24,27,0.04), 0 8px 24px -12px rgba(24,24,27,0.12)",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
