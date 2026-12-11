/**
 * Compte(s) propriétaire(s) de .wave (toi) : vue client, suivi des testeurs (/admin).
 * Côté navigateur, ne sert qu'à afficher les liens : le serveur revérifie toujours (lib/server/admin.ts).
 */
export function ownerIds(): string[] {
  return (process.env.NEXT_PUBLIC_CLIENT_PREVIEW_USERS || "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}

export const isOwnerAccount = (userId: string | null | undefined) => Boolean(userId && ownerIds().includes(userId));
