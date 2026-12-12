"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Gift, Lock, MessageSquareText, Send } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import { BrandLogo } from "@/components/BrandLogo";
import { isSupabaseConfigured } from "@/lib/supabase";
import { LEGAL, LEGAL_ROUTES } from "@/lib/legal";
import { APPLY_CURRENT, APPLY_ROLES, APPLY_VOLUMES, type ApplyRole, type ApplyVolume } from "@/lib/betaApply";

const PERKS = [
  { Icon: MessageSquareText, title: "Fini les vocaux « vers 1:30 »", text: "Votre client touche le son au bon moment et écrit sa note. Vous corrigez, vous envoyez la V2." },
  { Icon: Lock, title: "Payé avant de livrer", text: "Le client écoute une version protégée par un bip. Le master se débloque une fois réglé." },
  { Icon: Gift, title: "Gratuit, et un avantage fondateur", text: "La bêta est gratuite. Les premiers testeurs garderont un avantage quand .wave deviendra payant." },
];

const SAVED_KEY = "wave-applied";

export default function TesteurPage() {
  const demo = !isSupabaseConfigured;
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<ApplyRole | "">("");
  const [handle, setHandle] = useState("");
  const [volume, setVolume] = useState<ApplyVolume>("");
  const [current, setCurrent] = useState("");
  // Provenance (ex : ?via=client depuis « Envoyé avec .wave »)
  const [via, setVia] = useState("");
  useEffect(() => {
    const v = new URLSearchParams(window.location.search).get("via") || "";
    if (/^[a-z0-9-]{1,40}$/.test(v)) setVia(v);
  }, []);
  const [message, setMessage] = useState("");
  const [agree, setAgree] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(SAVED_KEY) === "1") setSent(true);
    } catch {}
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!name.trim()) return setError("Indiquez votre nom ou nom de scène.");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setError("Cette adresse e-mail ne semble pas valide.");
    if (!role) return setError("Dites-nous si vous êtes ingé son, beatmaker ou artiste.");
    if (!agree) return setError("Cochez la case pour qu’on puisse vous recontacter.");
    setSending(true);
    if (!demo) {
      const res = await fetch("/api/testeur", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), email: email.trim(), role, handle: handle.trim(), volume, current, message: message.trim(), source: via }),
      }).catch(() => null);
      const body = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
      if (!res?.ok) {
        setSending(false);
        return setError(
          body?.error === "rate_limited"
            ? "Beaucoup de candidatures en ce moment : réessayez dans une heure."
            : body?.error === "invalid_email"
            ? "Cette adresse e-mail ne semble pas valide."
            : "L’envoi n’a pas marché. Réessayez dans un instant."
        );
      }
    } else {
      await new Promise((r) => setTimeout(r, 500));
    }
    try {
      if (!demo) localStorage.setItem(SAVED_KEY, "1");
    } catch {}
    setSending(false);
    setSent(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const input = "w-full min-h-[48px] px-3.5 rounded-xl bg-surface border border-stoneStrong text-ink placeholder:text-muted";
  const chip = (on: boolean) =>
    `min-h-[44px] px-4 rounded-full border text-sm font-semibold transition ${on ? "border-ink bg-ink text-onInk" : "border-stoneStrong text-ink hover:border-ink"}`;

  return (
    <div className="min-h-screen flex flex-col">
      <header className="max-w-2xl w-full mx-auto px-4 pt-6 flex items-center justify-between">
        <Link href="/" className="inline-flex items-center min-h-[44px]" aria-label=".wave, accueil">
          <BrandLogo markSize={40} />
        </Link>
        <ThemeToggle />
      </header>

      <main id="contenu" className="flex-1 max-w-2xl w-full mx-auto px-4 py-8 space-y-8" data-testeur>
        {sent ? (
          <section role="status" className="bg-surface border border-stone rounded-2xl p-6">
            <CheckCircle2 className="w-10 h-10 text-emeraldDeep" aria-hidden="true" />
            <h1 className="mt-3 font-display uppercase text-5xl leading-[0.92] text-ink">C’est noté, merci !</h1>
            <p className="mt-3 text-base text-muted">
              Votre candidature est bien arrivée. Si votre profil correspond, vous recevrez votre lien d’invitation par e-mail ou en message privé, en général sous 48 h.
            </p>
            <p className="mt-3 text-sm text-muted">
              Une question ? Écrivez à{" "}
              <a className="font-semibold text-ink underline underline-offset-2" href={`mailto:${LEGAL.contactEmail}`}>
                {LEGAL.contactEmail}
              </a>
              .
            </p>
            {demo && <p className="mt-4 text-xs text-muted">Aperçu : aucune candidature n’est envoyée ici.</p>}
            {demo && (
              <button type="button" onClick={() => setSent(false)} className="mt-4 min-h-[44px] px-5 rounded-full border border-stone text-sm font-semibold text-ink hover:bg-alabaster">
                Revoir le formulaire
              </button>
            )}
          </section>
        ) : (
          <>
            <section>
              <p className="inline-flex items-center px-3 py-1 rounded-full bg-pop text-jet text-sm font-bold">Bêta privée · gratuite · places limitées</p>
              <h1 className="mt-4 font-display uppercase text-5xl sm:text-6xl leading-[0.92] text-ink tracking-tight">Devenez testeur de .wave</h1>
              <p className="mt-3 font-serif text-xl text-muted">
                L’app des ingés son et beatmakers pour faire valider leurs mixs et être payés avant de livrer.
              </p>
            </section>

            <ul className="grid gap-3">
              {PERKS.map(({ Icon, title, text }) => (
                <li key={title} className="flex gap-3 p-4 rounded-2xl bg-surface border border-stone">
                  <span className="shrink-0 w-10 h-10 rounded-full bg-alabaster grid place-items-center">
                    <Icon className="w-5 h-5 text-ink" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="font-semibold text-ink">{title}</p>
                    <p className="text-sm text-muted">{text}</p>
                  </div>
                </li>
              ))}
            </ul>

            <section aria-labelledby="form-title" className="bg-surface border border-stone rounded-2xl p-5 sm:p-6">
              <h2 id="form-title" className="font-display uppercase text-3xl leading-none text-ink">Votre candidature</h2>
              <p className="mt-1 text-sm text-muted">1 minute. On cherche des gens qui ont de vrais clients en ce moment.</p>

              <form onSubmit={submit} noValidate className="mt-5 space-y-5">
                <div>
                  <label htmlFor="t-name" className="block text-sm font-semibold text-ink mb-1.5">
                    Nom ou nom de scène
                  </label>
                  <input id="t-name" autoComplete="name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={input} />
                </div>
                <div>
                  <label htmlFor="t-email" className="block text-sm font-semibold text-ink mb-1.5">
                    E-mail
                  </label>
                  <input id="t-email" type="email" autoComplete="email" inputMode="email" autoCapitalize="none" maxLength={200} value={email} onChange={(e) => setEmail(e.target.value)} className={input} />
                </div>

                <fieldset>
                  <legend className="text-sm font-semibold text-ink mb-2">Vous êtes</legend>
                  <div className="flex flex-wrap gap-2">
                    {APPLY_ROLES.map((r) => (
                      <button key={r.id} type="button" aria-pressed={role === r.id} onClick={() => setRole(r.id)} className={chip(role === r.id)}>
                        {r.label}
                      </button>
                    ))}
                  </div>
                </fieldset>

                <div>
                  <label htmlFor="t-handle" className="block text-sm font-semibold text-ink mb-1.5">
                    Instagram ou lien vers votre travail <span className="font-normal text-muted">(facultatif)</span>
                  </label>
                  <input id="t-handle" autoCapitalize="none" maxLength={200} placeholder="@votrecompte" value={handle} onChange={(e) => setHandle(e.target.value)} className={input} />
                </div>

                <fieldset>
                  <legend className="text-sm font-semibold text-ink mb-2">
                    Projets clients par mois <span className="font-normal text-muted">(facultatif)</span>
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {APPLY_VOLUMES.map((v) => (
                      <button key={v.id} type="button" aria-pressed={volume === v.id} onClick={() => setVolume(volume === v.id ? "" : v.id)} className={chip(volume === v.id)}>
                        {v.label}
                      </button>
                    ))}
                  </div>
                </fieldset>

                <fieldset>
                  <legend className="text-sm font-semibold text-ink mb-2">
                    Aujourd’hui, vos clients vous font leurs retours par… <span className="font-normal text-muted">(facultatif)</span>
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {APPLY_CURRENT.map((c) => (
                      <button key={c} type="button" aria-pressed={current === c} onClick={() => setCurrent(current === c ? "" : c)} className={chip(current === c)}>
                        {c}
                      </button>
                    ))}
                  </div>
                </fieldset>

                <div>
                  <label htmlFor="t-msg" className="block text-sm font-semibold text-ink mb-1.5">
                    Un mot ? <span className="font-normal text-muted">(facultatif)</span>
                  </label>
                  <textarea
                    id="t-msg"
                    rows={3}
                    maxLength={600}
                    placeholder="Ce qui vous agace le plus avec les retours clients…"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className={`${input} py-3`}
                  />
                </div>

                <label className="flex items-start gap-3 min-h-[44px] text-sm text-ink cursor-pointer">
                  <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 w-5 h-5 shrink-0 accent-current" />
                  <span>
                    J’accepte d’être recontacté par .wave au sujet de la bêta. Mes informations ne servent qu’à ça et ne sont jamais revendues (
                    <Link href={LEGAL_ROUTES.privacy} className="font-semibold underline underline-offset-2">
                      confidentialité
                    </Link>
                    ).
                  </span>
                </label>

                {error && (
                  <p role="alert" className="text-sm font-semibold text-vermilionInk">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={sending}
                  className="w-full inline-flex items-center justify-center gap-2 min-h-[56px] px-6 rounded-full bg-ink text-onInk text-base font-bold hover:bg-ink/90 disabled:opacity-60"
                >
                  <Send className="w-5 h-5" aria-hidden="true" /> {sending ? "Envoi…" : "Envoyer ma candidature"}
                </button>
              </form>
            </section>

            <p className="text-sm text-muted">
              Déjà invité ?{" "}
              <Link href="/connexion" className="font-semibold text-ink underline underline-offset-2">
                Se connecter
              </Link>
            </p>
          </>
        )}
      </main>
    </div>
  );
}
