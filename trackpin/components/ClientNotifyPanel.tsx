"use client";

import React, { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Eye, Mail, Send, XCircle } from "lucide-react";
import Dialog from "@/components/Dialog";
import type { StudioBrand } from "@/lib/brand";
import type { ClientNotification, TrackProject } from "@/lib/types";
import { buildClientEmail, clientLinks, isEmailAddress, NOTIFICATION_LABELS, type NotificationKind } from "@/lib/emailTemplates";

interface ClientNotifyPanelProps {
  project: TrackProject;
  studio: StudioBrand;
  history: ClientNotification[];
  /** Enregistre l'adresse du client (null pour l'effacer). */
  onSaveEmail: (email: string | null) => Promise<void>;
  onToggleNotify: (enabled: boolean) => Promise<void>;
  /** Envoie le lien d'écoute par e-mail ; renvoie le message à afficher. */
  onInvite: () => Promise<string>;
}

const PREVIEW_KINDS: NotificationKind[] = ["invite", "message", "new_version", "reply", "master_ready", "paid"];

function when(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.round(diff / 60000);
  if (min < 1) return "à l’instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `il y a ${h} h`;
  return `le ${new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}`;
}

const STATUS: Record<ClientNotification["status"], { label: string; cls: string }> = {
  sent: { label: "envoyé", cls: "text-emerald-800" },
  pending: { label: "en cours", cls: "text-muted" },
  failed: { label: "échec", cls: "text-vermilionInk" },
  skipped: { label: "non envoyé : e-mails non configurés", cls: "text-amber-800" },
};

/** Carte « Client » du studio : adresse, interrupteur, invitation, aperçu et historique des e-mails. */
export default function ClientNotifyPanel({ project, studio, history, onSaveEmail, onToggleNotify, onInvite }: ClientNotifyPanelProps) {
  const email = project.client_email || "";
  const unsubscribed = Boolean(project.client_unsubscribed_at);
  const notify = project.client_notify !== false && !unsubscribed;
  const [editing, setEditing] = useState(!email);
  const [draft, setDraft] = useState(email);
  const [busy, setBusy] = useState<"" | "save" | "toggle" | "invite">("");
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewKind, setPreviewKind] = useState<NotificationKind>("invite");

  // Changement de projet : on repart de l'adresse enregistrée
  useEffect(() => {
    setEditing(!project.client_email);
    setDraft(project.client_email || "");
    setError("");
    setFeedback("");
  }, [project.id, project.client_email]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = draft.trim();
    if (value && !isEmailAddress(value)) {
      setError("Adresse e-mail invalide.");
      return;
    }
    setBusy("save");
    setError("");
    try {
      await onSaveEmail(value || null);
      setEditing(!value);
      setFeedback(value ? "Adresse enregistrée." : "Adresse retirée.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    } finally {
      setBusy("");
    }
  };

  const toggle = async () => {
    setBusy("toggle");
    setError("");
    try {
      await onToggleNotify(!notify);
      setFeedback(!notify ? "E-mails activés." : "E-mails désactivés.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Modification impossible.");
    } finally {
      setBusy("");
    }
  };

  const invite = async () => {
    setBusy("invite");
    setError("");
    try {
      setFeedback(await onInvite());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Envoi impossible.");
    } finally {
      setBusy("");
    }
  };

  const preview = useMemo(() => {
    const links = clientLinks(typeof window !== "undefined" ? window.location.origin : "https://trackpin.app", project.share_token);
    const lastVersion = project.versions[project.versions.length - 1];
    const lastClientNote = [...project.comments].reverse().find((c) => c.author_role === "client" && !c.parent_id);
    return buildClientEmail({
      kind: previewKind,
      studio: { name: studio.name, accent: studio.accent, contact: studio.contact },
      projectTitle: project.title,
      ...links,
      versionLabel: lastVersion?.label,
      noteExcerpt: lastClientNote?.content || "Sur la fin, on peut ouvrir un peu plus les guitares ?",
      replyExcerpt: "C’est fait dans la nouvelle version, dis-moi si ça te va !",
      priceLabel:
        project.price_cents > 0
          ? new Intl.NumberFormat("fr-FR", { style: "currency", currency: (project.currency || "eur").toUpperCase() }).format(project.price_cents / 100)
          : null,
    });
  }, [previewKind, project, studio]);

  return (
    <section aria-labelledby="client-title" className="p-4 sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <h2 id="client-title" className="flex items-center gap-2 text-base font-bold text-ink">
          <Mail className="w-5 h-5 text-muted" aria-hidden="true" />
          Client
        </h2>
        {email && !editing && (
          <span className={`text-xs font-semibold ${notify ? "text-emerald-800" : "text-muted"}`}>
            {notify ? "Prévenu par e-mail" : "E-mails coupés"}
          </span>
        )}
      </div>

      {editing ? (
        <form onSubmit={save} className="mt-3 grid gap-2" noValidate>
          <label htmlFor="client-email" className="text-xs font-semibold text-muted">
            E-mail du client
          </label>
          <div className="flex gap-2">
            <input
              id="client-email"
              type="email"
              inputMode="email"
              autoComplete="off"
              placeholder="client@exemple.fr"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              aria-describedby="client-email-hint"
              className="flex-1 min-w-0 min-h-[44px] px-3 rounded-xl bg-surface border border-stoneStrong text-ink placeholder:text-muted"
            />
            <button
              type="submit"
              disabled={busy === "save"}
              className="shrink-0 min-h-[44px] px-4 rounded-full bg-ink text-onInk text-sm font-semibold hover:bg-ink/90 disabled:opacity-50"
            >
              {busy === "save" ? "…" : "Enregistrer"}
            </button>
          </div>
          <p id="client-email-hint" className="text-xs text-muted">
            Il sera prévenu des nouvelles versions, de vos réponses et quand le master est prêt. Jamais visible sur sa page.
          </p>
          {email && (
            <button type="button" onClick={() => { setEditing(false); setDraft(email); setError(""); }} className="justify-self-start min-h-[44px] text-sm font-semibold text-muted hover:text-ink">
              Annuler
            </button>
          )}
        </form>
      ) : (
        <div className="mt-2 grid gap-3">
          <p className="flex items-center gap-1 text-sm text-ink min-w-0">
            <span className="truncate">{email}</span>
            <button type="button" onClick={() => setEditing(true)} className="shrink-0 min-h-[44px] px-1 font-semibold text-muted underline underline-offset-2 hover:text-ink">
              modifier<span className="sr-only"> l’adresse du client</span>
            </button>
          </p>

          {unsubscribed ? (
            <p className="text-sm text-muted">
              Le client s’est désabonné{project.client_unsubscribed_at ? ` ${when(project.client_unsubscribed_at)}` : ""}. Lui seul peut réactiver les e-mails, depuis sa page.
            </p>
          ) : (
            <button
              type="button"
              role="switch"
              aria-checked={notify}
              onClick={toggle}
              disabled={busy === "toggle"}
              className="flex items-center justify-between gap-3 w-full min-h-[44px] text-left"
            >
              <span className="text-sm font-semibold text-ink">Prévenir par e-mail</span>
              <span className={`relative w-11 h-6 rounded-full shrink-0 transition ${notify ? "bg-brandStrong" : "bg-stoneStrong/50"}`}>
                <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-surface shadow transition-transform ${notify ? "translate-x-5" : ""}`} />
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={invite}
            disabled={!notify || busy === "invite"}
            className="w-full min-h-[44px] px-4 rounded-full border border-stone bg-surface text-sm font-semibold text-ink hover:border-stoneStrong disabled:opacity-50 flex items-center justify-center gap-2"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            {busy === "invite" ? "Envoi…" : "Envoyer le lien par e-mail"}
          </button>
        </div>
      )}

      <button
        type="button"
        onClick={() => setPreviewOpen(true)}
        className="mt-1 -ml-1 inline-flex items-center gap-1.5 min-h-[44px] px-1 text-sm font-semibold text-muted hover:text-ink"
      >
        <Eye className="w-4 h-4" aria-hidden="true" /> Voir les e-mails reçus par le client
      </button>

      <p aria-live="polite" className={`text-sm ${error ? "text-vermilionInk" : "text-muted"}`} role={error ? "alert" : undefined}>
        {error || feedback}
      </p>

      {history.length > 0 && (
        <div className="mt-2">
          <h3 className="text-xs font-semibold text-muted">Derniers e-mails</h3>
          <ul className="mt-1 space-y-1.5">
            {history.slice(0, 4).map((n) => (
              <li key={n.id} className="flex items-start gap-2 text-sm">
                {n.status === "failed" ? (
                  <XCircle className="w-4 h-4 mt-0.5 shrink-0 text-vermilionInk" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className={`w-4 h-4 mt-0.5 shrink-0 ${n.status === "sent" ? "text-emeraldDeep" : "text-muted"}`} aria-hidden="true" />
                )}
                <span className="min-w-0">
                  <span className="text-ink">{NOTIFICATION_LABELS[n.kind]}</span>
                  <span className="text-muted"> · {when(n.created_at)} · </span>
                  <span className={STATUS[n.status].cls}>{n.demo ? "simulé (démo)" : STATUS[n.status].label}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Dialog
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title="E-mails reçus par le client"
        description="Aux couleurs de votre studio, avec un lien pour se désabonner."
      >
        <div role="group" aria-label="Type d’e-mail" className="flex gap-1 overflow-x-auto -mx-1 px-1 pb-1">
          {PREVIEW_KINDS.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={previewKind === k}
              onClick={() => setPreviewKind(k)}
              className={`shrink-0 min-h-[40px] px-3 rounded-full text-sm font-semibold whitespace-nowrap transition ${
                previewKind === k ? "bg-ink text-onInk" : "text-muted hover:text-ink hover:bg-alabaster"
              }`}
            >
              {NOTIFICATION_LABELS[k]}
            </button>
          ))}
        </div>
        <p className="mt-3 text-sm text-ink">
          <span className="text-muted">Objet : </span>
          <span className="font-semibold">{preview.subject}</span>
        </p>
        <iframe
          title={`Aperçu de l’e-mail : ${NOTIFICATION_LABELS[previewKind]}`}
          srcDoc={preview.html}
          sandbox=""
          className="mt-3 w-full h-[480px] rounded-xl border border-stone bg-white"
        />
      </Dialog>
    </section>
  );
}
