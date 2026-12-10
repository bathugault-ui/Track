import type { MetadataRoute } from "next";

/** Rend .wave installable sur l'écran d'accueil (Android, iPhone, ordinateur). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/dashboard",
    name: ".wave",
    short_name: ".wave",
    description: "Faites valider vos mixs, encaissez avant de livrer.",
    lang: "fr",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0F0F11",
    theme_color: "#45A6EA",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
