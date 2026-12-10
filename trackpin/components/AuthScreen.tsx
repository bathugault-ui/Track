"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Eye, EyeOff, Info, MailCheck } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import { supabase } from "@/lib/supabase";
import { ROUTES } from "@/lib/routes";
import { LEGAL_ROUTES } from "@/lib/legal";
import { BrandLogo } from "@/components/BrandLogo";
import { readBetaCode } from "@/lib/beta";

export type AuthMode = "signup" | "login" | "forgot" | "recovery";
type Mode = AuthMode;

interface AuthScreenProps {
  /** Pas de base configurée : le formulaire ouvre le studio de démonstration. */
  demo: boolean;
  /** Écran ouvert au départ : /inscription → "signup", /connexion → "login". */
  initialMode?: "signup" | "login";
  /** Arrivée par le lien « mot de passe oublié » reçu par e-mail. */
  recovery?: boolean;
  onSignedIn: (user: { id: string; email: string | null }) => void;
  onDemoEnter: (studioName: string) => void;
  onRecoveryDone?: () => void;
}

/** Lien de confirmation d'inscription : ouvre directement le tableau de bord. */
const dashboardUrl = () => `${window.location.origin}${ROUTES.dashboard}`;
/** Lien « mot de passe oublié » : revient sur la connexion pour choisir le nouveau mot de passe. */
const resetUrl = () => `${window.location.origin}${ROUTES.login}?reinitialisation`;

/** Messages Supabase traduits en consignes claires. */
function explain(message: string) {
  if (/invalid login credentials/i.test(message)) return "E-mail ou mot de passe incorrect.";
  if (/password should be at least|weak password/i.test(message)) return "Mot de passe trop court : 8 caractères minimum.";
  if (/rate limit|too many/i.test(message)) return "Trop de tentatives. Réessayez dans quelques minutes.";
  if (/invalid email|unable to validate email/i.test(message)) return "Adresse e-mail invalide.";
  if (/beta_invite_required|database error saving new user/i.test(message))
    return "Les inscriptions sont réservées aux bêta-testeurs : ouvrez d’abord le lien d’invitation qu’on vous a envoyé.";
  return "Une erreur est survenue. Réessayez dans un instant.";
}

export default function AuthScreen({ demo, initialMode = "signup", recovery, onSignedIn, onDemoEnter, onRecoveryDone }: AuthScreenProps) {
  const [mode, setMode] = useState<Mode>(recovery ? "recovery" : initialMode);
  const [studioName, setStudioName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [needsConfirmation, setNeedsConfirmation] = useState(false);
  const [sent, setSent] = useState<"" | "signup" | "reset" | "resend">("");
  const [invited, setInvited] = useState(true);
  useEffect(() => setInvited(demo || Boolean(readBetaCode())), [demo]);

  useEffect(() => {
    if (recovery) setMode("recovery");
  }, [recovery]);

  const switchMode = (m: Mode) => {
    setMode(m);
    setError("");
    setSent("");
    setNeedsConfirmation(false);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!demo && mode !== "recovery" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Indiquez une adresse e-mail valide.");
      return;
    }
    if (!demo && mode === "login" && !password) {
      setError("Indiquez votre mot de passe.");
      return;
    }
    if ((mode === "signup" || mode === "recovery") && password.length < 8) {

      setError("Mot de passe trop court : 8 caractères minimum.");
      return;
    }
    if (demo) {
      onDemoEnter(studioName.trim());
      return;
    }
    if (!supabase) return;
    setBusy(true);
    try {
      if (mode === "signup") {
        const { data, error: err } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: dashboardUrl(), data: { studio_name: studioName.trim() || null, beta_code: readBetaCode() } },
        });
        if (err) return setError(explain(err.message));
        // Supabase répond ainsi quand l'adresse a déjà un compte
        if (data.user && data.user.identities?.length === 0) {
          setMode("login");
          setError("Un compte existe déjà avec cette adresse : connectez-vous.");
          return;
        }
        if (data.session && data.user) return onSignedIn({ id: data.user.id, email: data.user.email ?? null });
        setSent("signup");
      } else if (mode === "login") {
        const { data, error: err } = await supabase.auth.signInWithPassword({ email, password });
        if (err) {
          if (/not confirmed/i.test(err.message)) {
            setNeedsConfirmation(true);
            setError("Confirmez d’abord votre adresse : ouvrez le lien reçu par e-mail.");
          } else setError(explain(err.message));
          return;
        }
        if (data.user) onSignedIn({ id: data.user.id, email: data.user.email ?? null });
      } else if (mode === "forgot") {
        const { error: err } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: resetUrl() });
        if (err) return setError(explain(err.message));
        setSent("reset");
      } else if (mode === "recovery") {
        const { data, error: err } = await supabase.auth.updateUser({ password });
        if (err) return setError(explain(err.message));
        onRecoveryDone?.();
        if (data.user) onSignedIn({ id: data.user.id, email: data.user.email ?? null });
      }
    } finally {
      setBusy(false);
    }
  };

  const resendConfirmation = async () => {
    if (!supabase || !email) return;
    setBusy(true);
    const { error: err } = await supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo: dashboardUrl() } });
    setBusy(false);
    if (err) setError(explain(err.message));
    else {
      setError("");
      setNeedsConfirmation(false);
      setSent("resend");
    }
  };

  const title =
    mode === "signup" ? "Créer mon studio" : mode === "login" ? "Se connecter" : mode === "forgot" ? "Mot de passe oublié" : "Nouveau mot de passe";
  const subtitle =
    mode === "signup"
      ? "Gratuit pendant la bêta. Votre client, lui, n’aura jamais besoin de compte."
      : mode === "login"
      ? "Retrouvez vos projets, vos notes et vos paiements."
      : mode === "forgot"
      ? "Indiquez votre e-mail : vous recevrez un lien pour choisir un nouveau mot de passe."
      : "Choisissez un nouveau mot de passe pour votre studio.";

  const input = "w-full min-h-[48px] px-3.5 rounded-xl bg-surface border border-stoneStrong text-ink placeholder:text-muted";

  return (
    <div className="min-h-screen flex flex-col">
      <header className="max-w-md w-full mx-auto px-4 pt-6 flex items-center justify-between">
        <Link href="/" className="inline-flex items-center gap-2.5 min-h-[44px]" aria-label=".wave, retour à l’accueil">
          <BrandLogo />
        </Link>
        <ThemeToggle />
      </header>

      <main id="contenu" className="flex-1 max-w-md w-full mx-auto px-4 py-6">
        {(mode === "signup" || mode === "login") && (
          <div role="group" aria-label="Choisir" className="flex bg-surface p-1 rounded-full border border-stone mb-5">
            {(
              [
                ["signup", "Créer un compte"],
                ["login", "J’ai déjà un compte"],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                onClick={() => switchMode(m)}
                className={`flex-1 min-h-[44px] px-3 rounded-full text-sm font-semibold transition ${mode === m ? "bg-ink text-onInk" : "text-muted hover:text-ink"}`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        <section aria-labelledby="auth-title" className="bg-surface border border-stone rounded-2xl p-5 sm:p-7">
          <h1 id="auth-title" className="font-display uppercase text-4xl leading-[0.95] text-ink tracking-tight">
            {title}
          </h1>
          <p className="mt-1 text-sm text-muted">{subtitle}</p>

          {!invited && mode === "signup" && (
            <p className="mt-4 flex gap-2 p-3 rounded-xl bg-alabaster border border-stone text-sm text-ink">
              <Info className="w-4 h-4 mt-0.5 shrink-0 text-muted" aria-hidden="true" />
              .wave est en bêta privée : la création de compte se fait depuis le lien d’invitation. Déjà inscrit ? Choisissez « J’ai déjà un compte ».
            </p>
          )}

          {demo && (
            <p className="mt-4 flex gap-2 p-3 rounded-xl bg-alabaster border border-stone text-sm text-ink">
              <Info className="w-4 h-4 mt-0.5 shrink-0 text-muted" aria-hidden="true" />
              Démo : aucun compte n’est créé et rien n’est envoyé. Le formulaire ouvre un studio d’essai sur cet appareil.
            </p>
          )}

          {sent ? (
            <div role="status" className="mt-5 p-4 rounded-2xl bg-emerald-50 border border-emerald-200">
              <p className="flex items-center gap-2 font-semibold text-emerald-900">
                <MailCheck className="w-5 h-5" aria-hidden="true" />
                {sent === "reset" ? "E-mail envoyé" : "Vérifiez votre boîte mail"}
              </p>
              <p className="mt-1 text-sm text-emerald-900">
                {sent === "reset"
                  ? `Si un compte existe pour ${email}, un lien pour changer de mot de passe vient d’être envoyé.`
                  : `Un lien de confirmation a été envoyé à ${email}. Ouvrez-le pour activer votre studio (pensez aux indésirables).`}
              </p>
              <button type="button" onClick={() => switchMode("login")} className="mt-3 min-h-[44px] px-4 rounded-full bg-surface border border-emerald-300 text-sm font-semibold text-emerald-900">
                Aller à la connexion
              </button>
            </div>
          ) : (
            <form onSubmit={submit} className="mt-5 grid gap-4" noValidate>
              {mode === "signup" && (
                <div>
                  <label htmlFor="auth-studio" className="block text-sm font-semibold text-ink mb-1.5">
                    Nom de votre studio <span className="font-normal text-muted">(modifiable ensuite)</span>
                  </label>
                  <input id="auth-studio" autoComplete="organization" maxLength={60} placeholder="Ex : Studio Lumen" value={studioName} onChange={(e) => setStudioName(e.target.value)} className={input} />
                </div>
              )}
              {mode !== "recovery" && (
                <div>
                  <label htmlFor="auth-email" className="block text-sm font-semibold text-ink mb-1.5">
                    E-mail
                  </label>
                  <input id="auth-email" type="email" required={!demo} autoComplete="email" inputMode="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} className={input} />
                </div>
              )}
              {mode !== "forgot" && (
                <div>
                  <div className="flex items-end justify-between gap-2 mb-1.5">
                    <label htmlFor="auth-password" className="block text-sm font-semibold text-ink">
                      Mot de passe
                    </label>
                    {mode === "login" && (
                      <button type="button" onClick={() => switchMode("forgot")} className="min-h-[32px] text-sm font-semibold text-ink underline underline-offset-2">
                        Oublié ?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      id="auth-password"
                      type={showPassword ? "text" : "password"}
                      required={!demo}
                      minLength={mode === "login" ? undefined : 8}
                      autoComplete={mode === "login" ? "current-password" : "new-password"}
                      aria-describedby={mode === "login" ? undefined : "auth-password-hint"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className={`${input} pr-14`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                      aria-pressed={showPassword}
                      className="absolute right-1 top-1/2 -translate-y-1/2 w-11 h-11 grid place-items-center rounded-lg text-muted hover:text-ink"
                    >
                      {showPassword ? <EyeOff className="w-5 h-5" aria-hidden="true" /> : <Eye className="w-5 h-5" aria-hidden="true" />}
                    </button>
                  </div>
                  {mode !== "login" && (
                    <p id="auth-password-hint" className="mt-1 text-sm text-muted">
                      8 caractères minimum.
                    </p>
                  )}
                </div>
              )}

              {error && (
                <div role="alert" className="text-sm text-vermilionInk bg-orange-50 border border-orange-200 rounded-xl px-3.5 py-3">
                  {error}
                  {needsConfirmation && (
                    <button type="button" onClick={resendConfirmation} disabled={busy} className="mt-2 block min-h-[44px] font-semibold underline underline-offset-2">
                      Renvoyer l’e-mail de confirmation
                    </button>
                  )}
                </div>
              )}

              <button type="submit" disabled={busy} className="min-h-[52px] px-6 rounded-full bg-pop text-jet text-base font-bold hover:bg-popSoft disabled:opacity-60">
                {busy
                  ? "Un instant…"
                  : mode === "signup"
                  ? demo
                    ? "Créer mon studio d’essai"
                    : "Créer mon studio"
                  : mode === "login"
                  ? "Se connecter"
                  : mode === "forgot"
                  ? "Recevoir le lien"
                  : "Enregistrer le mot de passe"}
              </button>

              {mode === "forgot" && (
                <button type="button" onClick={() => switchMode("login")} className="min-h-[44px] text-sm font-semibold text-ink underline underline-offset-2">
                  Retour à la connexion
                </button>
              )}
            </form>
          )}

          {mode === "signup" && !sent && (
            <ul className="mt-6 space-y-1.5 text-sm text-ink">
              {["Aucune carte bancaire", "Vos clients écoutent sans compte", "Vos fichiers restent privés"].map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emeraldDeep" aria-hidden="true" /> {t}
                </li>
              ))}
            </ul>
          )}
          {mode === "signup" && !sent && (
            <p className="mt-4 text-xs text-muted leading-relaxed">
              En créant un compte, vous acceptez les{" "}
              <Link href={LEGAL_ROUTES.terms} className="underline underline-offset-2 hover:text-ink">conditions d’utilisation</Link> et la{" "}
              <Link href={LEGAL_ROUTES.privacy} className="underline underline-offset-2 hover:text-ink">politique de confidentialité</Link>.
            </p>
          )}
        </section>

        {demo && (
          <p className="mt-4 text-center">
            <button type="button" onClick={() => onDemoEnter("")} className="min-h-[44px] px-3 text-sm font-semibold text-ink underline underline-offset-2">
              Passer et explorer la démo
            </button>
          </p>
        )}
      </main>
    </div>
  );
}
