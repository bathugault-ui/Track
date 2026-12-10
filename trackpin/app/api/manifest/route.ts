import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

/**
 * Manifeste de l'app installable (Android, iPhone, ordinateur).
 * Sans paramètre : l'app du studio (tableau de bord).
 * ?share=<lien> : l'écoute d'un client s'installe comme sa propre app et s'ouvre sur son projet.
 */
const ICONS = [
  { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
  { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
  { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
];

export async function GET(req: Request) {
  const share = new URL(req.url).searchParams.get("share") || "";
  const base = {
    lang: "fr",
    display: "standalone",
    background_color: "#0F0F11",
    theme_color: "#45A6EA",
    icons: ICONS,
  };
  let manifest: Record<string, unknown> = {
    ...base,
    id: "/dashboard",
    name: ".wave",
    short_name: ".wave",
    description: "Faites valider vos mixs, encaissez avant de livrer.",
    start_url: "/dashboard",
    scope: "/",
  };
  if (/^[A-Za-z0-9_-]{4,200}$/.test(share)) {
    let title = "Mon écoute";
    if (supabaseAdmin && share !== "demo") {
      const { data } = await supabaseAdmin.from("projects").select("title").eq("share_token", share).maybeSingle();
      if (data?.title) title = data.title;
    }
    const path = `/share/${share}`;
    manifest = {
      ...base,
      id: path,
      name: `${title} · .wave`,
      short_name: title.slice(0, 20),
      description: "Votre écoute : nouvelles versions, réponses du studio, master.",
      start_url: path,
      scope: path,
    };
  }
  return new NextResponse(JSON.stringify(manifest), {
    headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=300" },
  });
}
