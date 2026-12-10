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

  const { data: project } = await supabase
    .from("projects")
    .select("id, title, bpm")
    .eq("share_token", token)
    .single();

  if (!project) {
    return NextResponse.json({ error: "Token invalide" }, { status: 404 });
  }

  const { data: comments } = await supabase
    .from("comments")
    .select("timestamp_sec, author_name, category, content, resolved")
    .eq("project_id", project.id)
    .eq("resolved", false)
    .order("timestamp_sec", { ascending: true });

  return NextResponse.json({
    title: project.title,
    bpm: project.bpm,
    markers: comments || [],
  });
}
