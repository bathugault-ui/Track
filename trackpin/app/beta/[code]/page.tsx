"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import InstallApp from "@/components/InstallApp";
import { isStandalone } from "@/lib/pushClient";
import { CheckCircle2, Headphones, Link2, MessageCircle, Mail, Smartphone, Sparkles } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import { BrandLogo } from "@/components/BrandLogo";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { installSkipped, isBetaCodeShape, saveBetaCode } from "@/lib/beta";
import { LEGAL } from "@/lib/legal";
import { ROUTES } from "@/lib/routes";

const STEPS = [
  { Icon: Sparkles, title: "Créez votre studio", text: "Un e-mail, un mot de passe : vous êtes dans votre espace en 30 secondes." },
  { Icon: Headphones, title: "Déposez un mix", text: "Nouveau projet, glissez votre fichier : la forme d’onde se prépare toute seule." },
  { Icon: Link2, title: "Envoyez le lien à votre client", text: "Il écoute, épingle ses notes au bon moment et valide, sans créer de compte." },
  { Icon: MessageCircle, title: "Échangez et livrez", text: "Messages en direct, nouvelles versions, master débloqué une fois payé." },
];

const TO_TEST = [
  "Un vrai projet avec un vrai client (ou un ami qui joue le client)",
  "Les notes sur la forme d’onde, écrites et vocales",
  "Plusieurs versions (V1, V2…) et la comparaison",
  "Les messages et les notifications sur votre téléphone",
  "Un projet payant : règlement direct puis « Marquer comme payé »",
];

export default function BetaInvitePage() {
  const params = useParams<{ code: string }>();
  const code = String(params?.code || "");
  const router = useRouter();
  const [state, setState] = useState<"checking" | "ok" | "invalid">("checking");
  // Déjà connecté sur cet appareil : l'inscription renverrait vers ce studio-là
  const [signedIn, setSignedIn] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  // Venu de « Continuer sans installer » : on ne repropose pas l'installation.
  const [skipInstall, setSkipInstall] = useState(true);
  useEffect(() => setSkipInstall(installSkipped()), []);
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      const u = data.session?.user;
      if (!u) return;
      // App installée depuis l'invitation et déjà inscrit : on va droit au studio.
      if (isStandalone()) return router.replace(ROUTES.dashboard);
      setSignedIn(u.email || "votre studio");
    });
  }, [router]);
  const signOut = async () => {
    setSigningOut(true);
    await supabase?.auth.signOut();
    setSigningOut(false);
    setSignedIn(null);
  };

  useEffect(() => {
    let cancelled = false;
    const done = (ok: boolean) => {
      if (cancelled) return;
      if (ok) saveBetaCode(code);
      setState(ok ? "ok" : "invalid");
    };
    if (!isBetaCodeShape(code)) return done(false);
    if (!isSupabaseConfigured || !supabase) return done(true); // démo
    supabase.rpc("check_beta_code", { p_code: code }).then(
      ({ data }) => done(data === true),
      () => done(false)
    );
    return () => {
      cancelled = true;
    };
  }, [code]);

  return (
    <div className="min-h-screen flex flex-col">
      <header className="max-w-2xl w-full mx-auto px-4 pt-6 flex items-center justify-between">
        <Link href="/" className="inline-flex items-center min-h-[44px]" aria-label=".wave, accueil">
          <BrandLogo markSize={40} />
        </Link>
        <ThemeToggle />
      </header>

      <main id="contenu" className="flex-1 max-w-2xl w-full mx-auto px-4 py-8 space-y-8">
        {state === "checking" ? (
          <p role="status" className="text-base text-muted">Vérification de votre invitation…</p>
        ) : state === "invalid" ? (
          <section className="bg-surface border border-stone rounded-2xl p-6">
            <h1 className="font-display uppercase text-4xl leading-[0.95] text-ink">Lien expiré</h1>
            <p className="mt-2 text-base text-muted">
              Ce lien d’invitation n’est plus valable. Demandez le nouveau lien à la personne qui vous l’a envoyé, ou écrivez à{" "}
              <a className="font-semibold text-ink underline underline-offset-2" href={`mailto:${LEGAL.contactEmail}`}>
                {LEGAL.contactEmail}
              </a>
              .
            </p>
            <Link
              href={ROUTES.login}
              className="mt-5 inline-flex items-center justify-center min-h-[48px] px-5 rounded-full border border-stone text-sm font-semibold text-ink hover:bg-alabaster"
            >
              J’ai déjà un compte
            </Link>
          </section>
        ) : (
          <>
            <section>
              <p className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-pop text-jet text-sm font-bold">Bêta privée · gratuite</p>
              <h1 className="mt-4 font-display uppercase text-5xl sm:text-6xl leading-[0.92] text-ink tracking-tight">
                Vous êtes invité à tester .wave
              </h1>
              <p className="mt-3 font-serif text-xl text-muted">
                L’outil des ingés son et beatmakers pour faire valider leurs mixs et être payés avant de livrer.
              </p>
              {!signedIn && !skipInstall && <InstallApp variant="beta" autoGuide className="mt-6" />}
              {signedIn ? (
                <div role="status" className="mt-6 p-4 rounded-2xl bg-surface border border-stone">
                  <p className="text-base font-semibold text-ink">Vous êtes déjà connecté sur cet appareil</p>
                  <p className="mt-0.5 text-sm text-muted break-all">avec {signedIn}</p>
                  <div className="mt-4 flex flex-col sm:flex-row gap-2">
                    <Link
                      href={ROUTES.dashboard}
                      className="inline-flex items-center justify-center min-h-[48px] px-5 rounded-full bg-ink text-onInk text-sm font-bold hover:bg-ink/90"
                    >
                      Ouvrir mon studio
                    </Link>
                    <button
                      type="button"
                      onClick={signOut}
                      disabled={signingOut}
                      className="inline-flex items-center justify-center min-h-[48px] px-5 rounded-full border border-stone text-sm font-semibold text-ink hover:bg-alabaster disabled:opacity-60"
                    >
                      {signingOut ? "Déconnexion…" : "Me déconnecter pour créer un autre compte"}
                    </button>
                  </div>
                </div>
              ) : (
              <div className="mt-6 flex flex-col sm:flex-row gap-2">
                <Link
                  href={ROUTES.signup}
                  className="inline-flex items-center justify-center min-h-[52px] px-6 rounded-full bg-ink text-onInk text-base font-bold hover:bg-ink/90"
                >
                  Créer mon compte studio
                </Link>
                <Link
                  href={ROUTES.login}
                  className="inline-flex items-center justify-center min-h-[52px] px-6 rounded-full border border-stone text-base font-semibold text-ink hover:bg-alabaster"
                >
                  J’ai déjà un compte
                </Link>
              </div>
              )}
              <p className="mt-3 text-sm text-muted">Chacun crée son propre compte : vos projets et vos clients ne sont visibles que par vous.</p>
            </section>

            <section aria-labelledby="beta-steps" className="bg-surface border border-stone rounded-2xl p-5 sm:p-6">
              <h2 id="beta-steps" className="font-display uppercase text-3xl leading-none text-ink">Comment ça marche</h2>
              <ol className="mt-4 space-y-4">
                {STEPS.map(({ Icon, title, text }, i) => (
                  <li key={title} className="flex gap-3">
                    <span className="shrink-0 w-10 h-10 rounded-full bg-alabaster grid place-items-center">
                      <Icon className="w-5 h-5 text-ink" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="font-semibold text-ink">
                        {i + 1}. {title}
                      </p>
                      <p className="text-sm text-muted">{text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>

            <section aria-labelledby="beta-test" className="bg-surface border border-stone rounded-2xl p-5 sm:p-6">
              <h2 id="beta-test" className="font-display uppercase text-3xl leading-none text-ink">À tester en priorité</h2>
              <ul className="mt-4 space-y-2.5">
                {TO_TEST.map((t) => (
                  <li key={t} className="flex gap-2 text-base text-ink">
                    <CheckCircle2 className="w-5 h-5 mt-0.5 shrink-0 text-emeraldDeep" aria-hidden="true" />
                    {t}
                  </li>
                ))}
              </ul>
              <p className="mt-4 flex gap-2 text-sm text-muted">
                <Smartphone className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
                Astuce : installée sur votre téléphone, .wave vous prévient dès qu’un client laisse une note.
              </p>
            </section>

            <section aria-labelledby="beta-feedback" className="rounded-2xl border border-stone p-5 sm:p-6">
              <h2 id="beta-feedback" className="font-display uppercase text-3xl leading-none text-ink">Votre avis compte</h2>
              <p className="mt-2 text-base text-muted">
                Un bug, une idée, quelque chose de pas clair ? Écrivez-nous, même pour un détail.
              </p>
              <a
                href={`mailto:${LEGAL.contactEmail}?subject=${encodeURIComponent("Retour bêta .wave")}`}
                className="mt-4 inline-flex items-center gap-2 min-h-[48px] px-5 rounded-full border border-stone text-sm font-semibold text-ink hover:bg-alabaster"
              >
                <Mail className="w-4 h-4" aria-hidden="true" /> {LEGAL.contactEmail}
              </a>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
