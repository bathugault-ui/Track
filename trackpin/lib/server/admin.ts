import "server-only";
import type { SupabaseClient, User } from "@supabase/supabase-js";

/** Ids Supabase autorisés sur /api/admin/* : ADMIN_USER_IDS, sinon le(s) compte(s) propriétaire(s). */
export function adminIds(): string[] {
  return (process.env.ADMIN_USER_IDS || process.env.NEXT_PUBLIC_CLIENT_PREVIEW_USERS || "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}

/** Utilisateur connecté d'après l'en-tête « Authorization: Bearer <jeton Supabase> ». */
export async function userFromRequest(admin: SupabaseClient, req: Request): Promise<User | null> {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data } = await admin.auth.getUser(token);
  return data.user ?? null;
}

export const isAdminUser = (user: User | null) => Boolean(user && adminIds().includes(user.id));
