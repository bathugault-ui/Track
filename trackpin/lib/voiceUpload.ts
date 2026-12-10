/** Envoie une note vocale au serveur (bucket privé voice-notes) et renvoie son chemin. */
export async function uploadVoiceNote(shareToken: string, blob: Blob, durationSec: number): Promise<string> {
  const ext = blob.type.includes("mp4") ? "m4a" : blob.type.includes("ogg") ? "ogg" : blob.type.includes("wav") ? "wav" : "webm";
  const form = new FormData();
  form.append("token", shareToken);
  form.append("duration", String(durationSec));
  form.append("file", blob, `note.${ext}`);
  let res: Response;
  try {
    res = await fetch("/api/voice", { method: "POST", body: form });
  } catch {
    throw new Error("Connexion impossible : la note vocale n’a pas été envoyée.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || typeof data.path !== "string") throw new Error(data.error || "La note vocale n’a pas pu être envoyée.");
  return data.path;
}
