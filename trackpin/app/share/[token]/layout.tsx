import type { Metadata } from "next";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

/** L'écoute d'un client s'installe comme sa propre app : icône .wave, s'ouvre sur son projet. */
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const safe = /^[A-Za-z0-9_-]{4,200}$/.test(token) ? token : "";
  let title = "Mon écoute";
  if (safe && supabaseAdmin && safe !== "demo") {
    const { data } = await supabaseAdmin.from("projects").select("title").eq("share_token", safe).maybeSingle();
    if (data?.title) title = data.title;
  }
  return {
    manifest: safe ? `/api/manifest?share=${safe}` : "/api/manifest",
    appleWebApp: { title: title.slice(0, 30), capable: true },
  };
}

export default function ShareTokenLayout({ children }: { children: React.ReactNode }) {
  return children;
}
