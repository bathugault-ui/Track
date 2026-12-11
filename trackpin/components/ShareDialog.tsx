"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Mail, MessageCircle, MessageSquare, Share2 } from "lucide-react";
import Dialog from "@/components/Dialog";
import type { TrackProject } from "@/lib/types";
import type { StudioClient } from "@/lib/artists";
import { artistUrl } from "@/components/ArtistsPanel";

/** Message prérempli envoyé avec le lien d'écoute. */
export function shareMessage(title: string, url: string, opts: { ready?: boolean; spaceUrl?: string } = {}) {
  const { ready = true, spaceUrl } = opts;
  const main = ready
    ? `Salut ! Voici « ${title} » à écouter : ${url}\nTu peux laisser tes retours directement sur le morceau, à la seconde près, et valider quand c’est bon.`
    : `Salut ! J’ai ouvert « ${title} » : ${url}\nLe mix arrivera sur ce lien. En attendant, tu peux y ajouter un son de référence ou m’écrire.`;
  return spaceUrl ? `${main}\nEt garde ce lien, tous nos projets seront là : ${spaceUrl}` : main;
}

/**
 * Partage du lien client : menu de partage du téléphone (WhatsApp, SMS, Instagram…),
 * raccourcis WhatsApp / SMS / e-mail et copie du lien.
 */
export default function ShareDialog({
  project,
  open,
  justCreated = false,
  onClose,
  onShared,
  artist,
  firstForArtist = false,
}: {
  project: TrackProject | undefined;
  /** Artiste du projet : son espace regroupe tous ses projets. */
  artist?: StudioClient;
  /** Premier projet de cet artiste : le message inclut le lien de son espace. */
  firstForArtist?: boolean;
  open: boolean;
  justCreated?: boolean;
  onClose: () => void;
  /** Le studio a copié ou partagé le lien. */
  onShared?: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [spaceCopied, setSpaceCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const [status, setStatus] = useState("");

  useEffect(() => {
    setCanShare(typeof navigator !== "undefined" && typeof navigator.share === "function");
  }, []);
  useEffect(() => {
    if (open) {
      setCopied(false);
      setSpaceCopied(false);
      setStatus("");
    }
  }, [open]);

  if (!project) return null;
  // NEXT_PUBLIC_DEMO_ORIGIN : seulement pour l'aperçu de démonstration (hors du site)
  const origin = process.env.NEXT_PUBLIC_DEMO_ORIGIN || (typeof window !== "undefined" ? window.location.origin : "");
  // Dans l'aperçu, les projets n'existent que sur l'appareil : on partage la page client d'exemple, qui existe en ligne
  const isPreview = Boolean(process.env.NEXT_PUBLIC_DEMO_ORIGIN);
  const url = `${origin}/share/${isPreview ? "demo" : project.share_token}`;
  const spaceUrlForMessage = artist && firstForArtist ? artistUrl(artist.token) : undefined;
  const message = shareMessage(project.title, url, { ready: project.versions.length > 0, spaceUrl: spaceUrlForMessage });
  const enc = encodeURIComponent;
  const email = project.client_email || "";

  const nativeShare = async () => {
    try {
      await navigator.share({ title: project.title, text: message });
      onShared?.();
      setStatus("Lien partagé.");
    } catch (e) {
      // Partage annulé par l'utilisateur : rien à signaler
      if ((e as Error)?.name !== "AbortError") setStatus("Le partage n’a pas pu s’ouvrir : utilisez un des boutons ci-dessous.");
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      onShared?.();
      setCopied(true);
      setStatus("Lien copié.");
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setStatus(`Copiez ce lien : ${url}`);
    }
  };

  const spaceUrl = artist ? artistUrl(artist.token) : "";
  const copySpace = async () => {
    try {
      await navigator.clipboard.writeText(spaceUrl);
      onShared?.();
      setSpaceCopied(true);
      setStatus(`Lien de l’espace de ${artist?.name} copié.`);
      setTimeout(() => setSpaceCopied(false), 2500);
    } catch {
      setStatus(`Copiez ce lien : ${spaceUrl}`);
    }
  };

  const tile =
    "flex flex-col items-center justify-center gap-1.5 min-h-[76px] rounded-2xl border border-stone bg-surface text-sm font-semibold text-ink hover:border-stoneStrong transition";

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={artist ? `Envoyer à ${artist.name}` : justCreated ? "Votre lien est prêt" : "Partager le lien client"}
      description={
        justCreated
          ? project.versions.length === 0
            ? "Le lien marche déjà : votre client verra le mix dès que vous le déposerez."
            : "Envoyez-le à votre client : il écoute, note et valide sans créer de compte."
          : "Votre client ouvre ce lien sans compte. C’est toujours le même, même après une nouvelle version."
      }
    >
      <div className="space-y-4">
        <div className="rounded-2xl bg-surface border border-stone p-4">
          <p className="text-xs font-semibold text-muted">Message envoyé</p>
          <p className="mt-1.5 text-sm text-ink whitespace-pre-line break-words">{message}</p>
        </div>

        {canShare && (
          <button
            type="button"
            onClick={nativeShare}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[52px] px-5 rounded-full bg-pop text-jet text-base font-bold hover:bg-popSoft transition"
          >
            <Share2 className="w-5 h-5" aria-hidden="true" /> Envoyer…
          </button>
        )}

        <div className="grid grid-cols-2 gap-2">
          <a onClick={() => onShared?.()} href={`https://wa.me/?text=${enc(message)}`} target="_blank" rel="noopener noreferrer" className={tile}>
            <MessageCircle className="w-5 h-5 text-emerald-600" aria-hidden="true" /> WhatsApp
          </a>
          <a onClick={() => onShared?.()} href={`sms:?&body=${enc(message)}`} className={tile}>
            <MessageSquare className="w-5 h-5 text-sky-600" aria-hidden="true" /> SMS
          </a>
          <a
            onClick={() => onShared?.()}
            href={`mailto:${enc(email)}?subject=${enc(`« ${project.title} » à écouter`)}&body=${enc(message)}`}
            className={tile}
          >
            <Mail className="w-5 h-5 text-amber-600" aria-hidden="true" /> E-mail
          </a>
          <button type="button" onClick={copy} className={tile}>
            {copied ? <Check className="w-5 h-5 text-emerald-600" aria-hidden="true" /> : <Copy className="w-5 h-5" aria-hidden="true" />}
            {copied ? "Lien copié" : "Copier le lien"}
          </button>
        </div>

        <p className="text-xs text-muted break-all font-mono">{url}</p>

        {artist && !firstForArtist && (
          <div className="rounded-2xl border border-stone p-4">
            <p className="text-sm font-semibold text-ink">Espace de {artist.name}</p>
            <p className="mt-0.5 text-sm text-muted">Tous ses projets avec vous, sur un seul lien à garder.</p>
            <button
              type="button"
              onClick={copySpace}
              className="mt-3 w-full inline-flex items-center justify-center gap-2 min-h-[44px] rounded-full border border-stone text-sm font-semibold text-ink hover:border-stoneStrong"
            >
              {spaceCopied ? <Check className="w-4 h-4 text-emerald-600" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />}
              {spaceCopied ? "Lien de l’espace copié" : "Copier le lien de son espace"}
            </button>
          </div>
        )}
        {isPreview && (
          <p className="text-sm text-muted">
            Aperçu de démonstration : ce lien ouvre la page client d’exemple. Sur votre studio en ligne, il ouvre votre vrai projet.
          </p>
        )}
        <p className="sr-only" aria-live="polite">
          {status}
        </p>
        {status && status.startsWith("Le partage") && <p className="text-sm text-muted">{status}</p>}
      </div>
    </Dialog>
  );
}
