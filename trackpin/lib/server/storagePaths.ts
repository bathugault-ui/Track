import "server-only";

/**
 * Un chemin de fichier n'est signé ou lu par le serveur que s'il est dans le dossier
 * du créateur du projet (<user_id>/...). Empêche un créateur de faire pointer son
 * projet vers le fichier d'un autre studio.
 */
export function isOwnedPath(filePath: string | null | undefined, ownerId: string): filePath is string {
  if (!filePath || !ownerId) return false;
  if (filePath.includes("..") || filePath.startsWith("/")) return false;
  return filePath.split("/")[0] === ownerId;
}
