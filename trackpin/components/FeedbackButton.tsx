"use client";

import React, { useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, MessageCircleHeart } from "lucide-react";
import Dialog from "@/components/Dialog";
import { FEEDBACK_KINDS, type FeedbackKind } from "@/lib/feedback";

interface Props {
  /** Jeton de session Supabase (null en démo). */
  getToken: () => Promise<string | null>;
  demo?: boolean;
  /** Infos utiles pour comprendre l'avis (écran, projet ouvert…). */
  context?: Record<string, string | number | undefined>;
}

/** Capture de l'écran visible (sans la fenêtre d'avis), en JPEG léger. Renvoie null si le navigateur n'y arrive pas. */
async function captureViewport(): Promise<string | null> {
  try {
    const { toCanvas } = await import("html-to-image");
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    const body = document.body;
    const full = await Promise.race([
      toCanvas(body, {
        pixelRatio: ratio,
        skipFonts: true,
        cacheBust: false,
        backgroundColor: getComputedStyle(body).backgroundColor || "#F2F1EC",
        filter: (node) => !(node instanceof HTMLElement && node.dataset.feedbackIgnore === "true"),
      }),
      new Promise<null>((r) => setTimeout(() => r(null), 5000)),
    ]);
    if (!full) return null;
    // Recadrage sur la partie visible de la page
    const w = window.innerWidth;
    const h = window.innerHeight;
    const scale = Math.min(1, 900 / w);
    const out = document.createElement("canvas");
    out.width = Math.round(w * scale);
    out.height = Math.round(h * scale);
    const ctx = out.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(full, window.scrollX * ratio, window.scrollY * ratio, w * ratio, h * ratio, 0, 0, out.width, out.height);
    const url = out.toDataURL("image/jpeg", 0.72);
    return url.length > 4_000_000 ? null : url;
  } catch {
    return null;
  }
}

/** « Donner mon avis » : bouton d'en-tête + fenêtre (type, message, capture d'écran automatique). */
export default function FeedbackButton({ getToken, demo = false, context }: Props) {
  const [open, setOpen] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [kind, setKind] = useState<FeedbackKind>("idea");
  const [message, setMessage] = useState("");
  const [shot, setShot] = useState<string | null>(null);
  const [withShot, setWithShot] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const start = async () => {
    if (capturing) return;
    setCapturing(true);
    const img = await captureViewport();
    setShot(img);
    setWithShot(Boolean(img));
    setKind("idea");
    setMessage("");
    setError("");
    setSent(false);
    setBusy(false);
    setCapturing(false);
    setOpen(true);
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return setError("Écrivez quelques mots.");
    setBusy(true);
    setError("");
    try {
      if (!demo) {
        const token = await getToken();
        if (!token) throw new Error("Reconnectez-vous pour envoyer votre avis.");
        const ctx: Record<string, string | number> = {
          écran: `${window.innerWidth}×${window.innerHeight}`,
          appareil: /iPhone|iPad|Android|Mobile/i.test(navigator.userAgent) ? "mobile" : "ordinateur",
          navigateur: navigator.userAgent.slice(0, 200),
        };
        for (const [k, v] of Object.entries(context || {})) if (v !== undefined && v !== "") ctx[k] = v;
        const res = await fetch("/api/feedback", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            kind,
            message: message.trim(),
            page: window.location.pathname,
            context: ctx,
            screenshot: withShot ? shot : null,
          }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || "Envoi impossible. Réessayez.");
        }
      } else {
        await new Promise((r) => setTimeout(r, 400));
      }
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Envoi impossible. Réessayez.");
    } finally {
      setBusy(false);
    }
  };

  const current = FEEDBACK_KINDS.find((k) => k.id === kind)!;

  return (
    <>
      <button
        type="button"
        onClick={start}
        data-feedback-ignore="true"
        aria-label="Donner mon avis"
        aria-busy={capturing}
        className="inline-flex items-center justify-center gap-2 min-h-[44px] min-w-[44px] px-3 rounded-full text-sm font-semibold text-ink hover:bg-alabaster transition"
      >
        <MessageCircleHeart className={`w-4 h-4 ${capturing ? "animate-pulse" : ""}`} aria-hidden="true" />
        <span className="hidden sm:inline">Mon avis</span>
      </button>

      {/* Rendu dans <body> : l'en-tête (flou d'arrière-plan) décalerait une fenêtre « fixed » placée à l'intérieur */}
      {open && createPortal(
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={sent ? "Merci !" : "Donner mon avis"}
        description={sent ? undefined : "Bug, idée, coup de cœur : chaque retour améliore .wave."}
      >
        {sent ? (
          <div>
            <p className="flex items-start gap-2 text-base text-ink">
              <CheckCircle2 className="w-5 h-5 mt-0.5 shrink-0 text-emeraldDeep" aria-hidden="true" />
              <span>Votre avis est bien arrivé. On vous répond par e-mail si besoin.</span>
            </p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="mt-6 w-full min-h-[48px] px-5 rounded-full bg-ink text-onInk text-sm font-bold hover:opacity-90"
            >
              Fermer
            </button>
          </div>
        ) : (
          <form onSubmit={send} noValidate>
            <fieldset>
              <legend className="text-sm font-semibold text-ink">C’est plutôt…</legend>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {FEEDBACK_KINDS.map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    aria-pressed={kind === k.id}
                    onClick={() => setKind(k.id)}
                    className={`flex items-center gap-2 min-h-[48px] px-3 rounded-xl border text-sm font-semibold transition ${
                      kind === k.id ? "border-ink bg-ink text-onInk" : "border-stone bg-canvas text-ink hover:border-stoneStrong"
                    }`}
                  >
                    <span aria-hidden="true">{k.emoji}</span> {k.label}
                  </button>
                ))}
              </div>
            </fieldset>

            <label className="mt-4 block text-sm font-semibold text-ink">
              Votre message
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={5}
                maxLength={4000}
                placeholder={current.hint}
                className="mt-1 w-full px-4 py-3 rounded-xl bg-canvas border border-stoneStrong/70 text-base text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-ink"
              />
            </label>

            {shot ? (
              <div className="mt-3 flex items-center gap-3 rounded-xl border border-stone bg-surface p-2.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={shot}
                  alt="Capture de l’écran au moment de l’avis"
                  className={`h-20 w-auto max-w-[45%] rounded-lg border border-stone object-cover object-top ${withShot ? "" : "opacity-40"}`}
                />
                <label className="flex min-h-[44px] flex-1 items-center gap-2 text-sm text-ink">
                  <input type="checkbox" checked={withShot} onChange={(e) => setWithShot(e.target.checked)} className="h-5 w-5 accent-current" />
                  Joindre la capture de l’écran
                </label>
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted">Astuce : décrivez l’écran où vous étiez, ça nous aide à retrouver le souci.</p>
            )}

            {error && (
              <p role="alert" className="mt-3 text-sm font-semibold text-vermilionInk">
                {error}
              </p>
            )}

            <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                disabled={busy}
                className="min-h-[48px] px-5 rounded-full border border-stone text-sm font-semibold text-ink hover:bg-alabaster"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[48px] px-5 rounded-full bg-ink text-onInk text-sm font-bold hover:opacity-90 disabled:opacity-60"
              >
                {busy ? "Envoi…" : "Envoyer mon avis"}
              </button>
            </div>
          </form>
        )}
      </Dialog>,
      document.body
      )}
    </>
  );
}
