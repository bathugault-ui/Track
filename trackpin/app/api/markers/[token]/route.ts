import { NextResponse } from "next/server";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;

  if (!isSupabaseConfigured || !supabase) {
    return NextResponse.json({
      title: "TrackPin Demo Session",
      bpm: 124,
      markers: [
        {
          timestamp_sec: 3.2,
          author_name: "Lucas",
          category: "vocal",
          content: "Ajouter léger delay sur la voix",
          resolved: false,
        },
      ],
    });
  }

  // Lecture par token uniquement, via la fonction sécurisée (aucun accès direct aux tables)
  const { data: project } = await supabase.rpc("get_shared_project", { p_token: token });

  if (!project) {
    return NextResponse.json({ error: "Token invalide" }, { status: 404 });
  }

  const markers = ((project.comments || []) as Array<{
    timestamp_sec: number;
    author_name: string;
    category: string;
    content: string;
    resolved: boolean;
  }>)
    .filter((c) => !c.resolved)
    .map(({ timestamp_sec, author_name, category, content, resolved }) => ({
      timestamp_sec,
      author_name,
      category,
      content,
      resolved,
    }));

  return NextResponse.json({
    title: project.title,
    bpm: project.bpm,
    markers,
  });
}
