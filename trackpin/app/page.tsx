import type { Metadata } from "next";
import Link from "next/link";
import ThemeToggle from "@/components/ThemeToggle";
import { ROUTES } from "@/lib/routes";
import { LEGAL_ROUTES } from "@/lib/legal";
import {
  ArrowRight,
  BadgeCheck,
  Check,
  CreditCard,
  Disc3,
  GitCompare,
  Link2,
  Lock,
  MessageSquareText,
  MessagesSquare,
  Play,
  ShieldCheck,
  Upload,
} from "lucide-react";

export const metadata: Metadata = {
  title: "TrackPin · Faites valider vos mixs, encaissez avant de livrer",
  description:
    "Vos clients écoutent, notent à la seconde près et valident depuis un simple lien, sans compte. Le master sans bip se débloque dès le paiement.",
  openGraph: {
    title: "TrackPin · Faites valider vos mixs, encaissez avant de livrer",
    description: "Retours horodatés, validation signée et paiement avant livraison, pour les ingés son et les studios.",
    type: "website",
    locale: "fr_FR",
  },
};

/* Liens d'action : un seul endroit à modifier */
const SIGNUP_HREF = ROUTES.signup;
const LOGIN_HREF = ROUTES.login;
const DEMO_CLIENT_HREF = "/share/demo";

/* Palette bleu ciel : texte foncé sur le ciel clair, fonds pleins foncés (≥ 4,5:1 avec du blanc) */
const HERO_BG = "bg-[linear-gradient(135deg,#E0F2FE_0%,#7DD3FC_55%,#38BDF8_100%)] text-[#0B1B2B]";
const CTA_PRIMARY =
  "inline-flex items-center justify-center gap-2 min-h-[56px] px-6 rounded-2xl bg-[#0B1B2B] text-white text-base font-bold whitespace-nowrap hover:bg-[#1E3A5F] focus-visible:outline-[#0B1B2B]";
const CTA_GHOST =
  "inline-flex items-center justify-center gap-2 min-h-[56px] px-6 rounded-2xl border-2 border-[#0B1B2B] text-[#0B1B2B] text-base font-semibold whitespace-nowrap hover:bg-white/40 focus-visible:outline-[#0B1B2B]";

const WAVE = [
  0.32, 0.5, 0.42, 0.66, 0.58, 0.8, 0.46, 0.72, 0.9, 0.62, 0.54, 0.76, 0.4, 0.68, 0.84, 0.6, 0.44, 0.7, 0.56, 0.88, 0.64, 0.48,
  0.74, 0.52, 0.36, 0.6, 0.82, 0.5, 0.66, 0.42, 0.58, 0.3,
];

function HeroMock() {
  return (
    <div className="relative" aria-hidden="true">
      <div className="relative bg-surface text-ink rounded-3xl p-5 sm:p-6 shadow-[0_30px_60px_-20px_rgb(0_0_0/0.45)]">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-muted">Studio Lumen · lien client</p>
            <p className="font-bold truncate">Nuit Blanche, mix final</p>
          </div>
          <span className="shrink-0 px-2.5 py-1 rounded-lg bg-[#2F5BEA] text-white text-xs font-semibold">V2</span>
        </div>

        <div className="mt-5 flex items-center gap-3">
          <span className="w-12 h-12 rounded-full bg-[linear-gradient(135deg,#38BDF8,#0369A1)] text-white grid place-items-center shrink-0">
            <Play className="w-5 h-5 ml-0.5" />
          </span>
          <div className="relative flex-1 h-16 flex items-center gap-[3px]">
            {WAVE.map((h, i) => (
              <span
                key={i}
                className={`flex-1 rounded-sm ${i < 13 ? "bg-[linear-gradient(180deg,#38BDF8,#2F5BEA)]" : "bg-stoneStrong/40"}`}
                style={{ height: `${h * 100}%` }}
              />
            ))}
            <span className="absolute -top-2 left-[22%] w-3.5 h-3.5 rounded-full bg-[#2F5BEA] ring-2 ring-surface" />
            <span className="absolute -top-2 left-[61%] w-3.5 h-3.5 rounded-full bg-[#F59E0B] ring-2 ring-surface" />
          </div>
        </div>

        <div className="mt-5 flex gap-3 p-3 rounded-2xl bg-alabaster">
          <span className="font-mono text-sm font-semibold tabular-nums text-ink">00:42</span>
          <p className="text-sm">
            <span className="font-semibold">Lucas</span> · Remonte un peu la voix sur le refrain ?
            <span className="mt-1.5 flex w-fit items-center gap-1 px-2 py-0.5 rounded-md bg-emeraldDeep text-white text-xs font-semibold">
              <Check className="w-3.5 h-3.5" /> Corrigé en V2
            </span>
          </p>
        </div>

        <div className="mt-3 flex items-center justify-between gap-3 p-3 rounded-2xl border border-stone">
          <span className="inline-flex items-center gap-2 text-sm font-semibold">
            <Lock className="w-4 h-4 text-[#0369A1]" /> Master sans bip
          </span>
          <span className="px-3 py-1.5 rounded-xl bg-[#18181B] text-white text-sm font-bold whitespace-nowrap">Régler 150 €</span>
        </div>
      </div>
      <span className="absolute -top-4 -right-2 sm:-right-4 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FFD23F] text-[#18181B] text-sm font-bold shadow-lg rotate-3">
        <BadgeCheck className="w-4 h-4" /> Validé par Lucas
      </span>
    </div>
  );
}

const STEPS = [
  { Icon: Upload, color: "bg-[#0369A1]", title: "Déposez votre mix", text: "WAV ou MP3. L’écoute protégée par bip est créée toute seule." },
  { Icon: Link2, color: "bg-[#2F5BEA]", title: "Envoyez le lien", text: "Votre client l’ouvre sur son téléphone, sans compte." },
  { Icon: MessageSquareText, color: "bg-[#0E7490]", title: "Il note et valide", text: "Retours à la seconde, nouvelles versions, puis validation." },
  { Icon: CreditCard, color: "bg-[#047857]", title: "Il paie, il télécharge", text: "Le master sans bip se débloque au paiement." },
];

const FEATURES = [
  { Icon: MessageSquareText, tint: "#0369A1", title: "Notes à la seconde", text: "Le client touche la forme d’onde et écrit. Vous répondez et marquez « Corrigé en V3 »." },
  { Icon: GitCompare, tint: "#2F5BEA", title: "Versions comparées", text: "V1, V2, V3 au même endroit, au même volume, sans coupure." },
  { Icon: ShieldCheck, tint: "#0E7490", title: "Écoute protégée", text: "Le bip est incrusté côté serveur. L’original reste privé jusqu’au paiement." },
  { Icon: BadgeCheck, tint: "#047857", title: "Validation signée", text: "Nom, version et date enregistrés : une preuve claire en cas de désaccord." },
  { Icon: CreditCard, tint: "#4F46E5", title: "Paiement Stripe", text: "Carte bancaire, versée sur votre propre compte, au prix de chaque projet." },
  { Icon: MessagesSquare, tint: "#B45309", title: "Messages et alertes", text: "Une conversation par projet, et un e-mail à chaque note, validation ou paiement." },
];

const FAQ = [
  { q: "Mon client doit-il créer un compte ?", a: "Non. Il ouvre le lien, écoute, note et paie sans inscription. Seul son nom lui est demandé pour signer ses notes." },
  { q: "Le bip empêche-t-il vraiment de récupérer le morceau ?", a: "Le client n’écoute qu’une copie MP3 où le bip est mélangé au son à intervalle régulier : elle est inutilisable pour une diffusion. Le fichier sans bip n’est jamais envoyé avant le paiement." },
  { q: "Comment suis-je payé ?", a: "Vous reliez votre compte Stripe en 5 minutes depuis le tableau de bord. Le client règle par carte sur une page Stripe à votre nom, l’argent arrive sur votre compte bancaire, et le master se débloque dès la confirmation." },
  { q: "Quels fichiers puis-je envoyer ?", a: "WAV (16, 24 ou 32 bits) ou MP3 pour les écoutes. Pour le master : WAV, AIFF ou FLAC." },
  { q: "Mes fichiers sont-ils privés ?", a: "Oui. Originaux et masters sont dans un stockage privé, accessibles uniquement par vous, puis par votre client via un lien temporaire après paiement." },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <a
        href="#contenu"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-3 focus:rounded-xl focus:bg-ink focus:text-onInk"
      >
        Aller au contenu
      </a>

      <header className="sticky top-0 z-30 bg-canvas/90 backdrop-blur border-b border-stone">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2.5 min-h-[44px]" aria-label="TrackPin, accueil">
            <span className="w-9 h-9 rounded-xl bg-[linear-gradient(135deg,#38BDF8,#0369A1)] text-white grid place-items-center" aria-hidden="true">
              <Disc3 className="w-5 h-5" />
            </span>
            <span className="font-extrabold text-lg text-ink">TrackPin</span>
          </Link>
          <nav aria-label="Sections" className="hidden md:flex items-center gap-1 ml-4">
            {[
              ["#fonctionnement", "Fonctionnement"],
              ["#fonctionnalites", "Fonctionnalités"],
              ["#tarifs", "Tarifs"],
              ["#questions", "Questions"],
            ].map(([href, label]) => (
              <a key={href} href={href} className="min-h-[44px] inline-flex items-center px-3 rounded-xl text-sm font-semibold text-muted hover:text-ink">
                {label}
              </a>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <ThemeToggle />
            <Link href={LOGIN_HREF} className="inline-flex items-center min-h-[44px] px-3 sm:px-4 rounded-xl text-sm font-semibold text-ink hover:bg-surface whitespace-nowrap">
              Connexion
            </Link>
            <Link
              href={SIGNUP_HREF}
              className="hidden sm:inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-ink text-onInk text-sm font-semibold whitespace-nowrap hover:bg-ink/90"
            >
              Essayer gratuitement
            </Link>
          </div>
        </div>
      </header>

      <main id="contenu" className="flex-1">
        {/* Accroche : un grand aplat coloré, le message, deux boutons, l'aperçu du lien client */}
        <section className={HERO_BG}>
          <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-16 sm:pt-20 sm:pb-24 grid gap-12 lg:grid-cols-[1.1fr_1fr] lg:items-center">
            <div>
              <p className="text-sm font-semibold text-[#0B1B2B]/80">Pour les ingés son, beatmakers et studios</p>
              <h1 className="mt-4 text-[2.5rem] sm:text-6xl font-extrabold tracking-tight leading-[1.04]">
                Faites valider vos mixs. Encaissez avant de livrer.
              </h1>
              <p className="mt-5 text-lg sm:text-xl text-[#0B1B2B]/85 leading-relaxed max-w-xl">
                Un lien, sans compte pour votre client : il écoute, note à la seconde et valide. Le master sans bip se débloque dès qu’il a payé.
              </p>
              <div className="mt-8 flex flex-col sm:flex-row gap-3">
                <Link href={SIGNUP_HREF} className={CTA_PRIMARY}>
                  Créer mon studio gratuitement <ArrowRight className="w-5 h-5" aria-hidden="true" />
                </Link>
                <Link href={DEMO_CLIENT_HREF} className={CTA_GHOST}>
                  <Play className="w-5 h-5" aria-hidden="true" /> Voir la démo client
                </Link>
              </div>
              <p className="mt-5 text-sm text-[#0B1B2B]/80">Gratuit pendant la bêta · sans carte bancaire</p>
            </div>
            <HeroMock />
          </div>
        </section>

        {/* Fonctionnement */}
        <section id="fonctionnement" aria-labelledby="steps-title" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24 scroll-mt-20">
          <h2 id="steps-title" className="text-3xl sm:text-4xl font-extrabold text-ink tracking-tight">Du mix au paiement, en quatre gestes</h2>
          <ol className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(({ Icon, color, title, text }) => (
              <li key={title} className="flex gap-4 sm:block">
                <span className={`w-14 h-14 shrink-0 rounded-2xl ${color} text-white grid place-items-center`} aria-hidden="true">
                  <Icon className="w-6 h-6" />
                </span>
                <div>
                  <h3 className="sm:mt-4 text-lg font-bold text-ink">{title}</h3>
                  <p className="mt-1 text-base text-muted leading-relaxed">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* Fonctionnalités */}
        <section id="fonctionnalites" aria-labelledby="features-title" className="bg-surface border-y border-stone scroll-mt-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
            <h2 id="features-title" className="text-3xl sm:text-4xl font-extrabold text-ink tracking-tight max-w-2xl">
              Fini les retours flous et les masters livrés avant d’être payés
            </h2>
            <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map(({ Icon, tint, title, text }) => (
                <li key={title} className="p-6 rounded-3xl bg-alabaster">
                  <span
                    className="w-11 h-11 rounded-xl grid place-items-center text-white"
                    style={{ backgroundColor: tint }}
                    aria-hidden="true"
                  >
                    <Icon className="w-5 h-5" />
                  </span>
                  <h3 className="mt-4 text-lg font-bold text-ink">{title}</h3>
                  <p className="mt-1 text-base text-muted leading-relaxed">{text}</p>
                </li>
              ))}
            </ul>
            <p className="mt-6 text-base text-muted">Et aussi : page client à vos couleurs, tableau de bord des paiements, export des notes en marqueurs MIDI pour votre DAW.</p>
          </div>
        </section>

        {/* Tarifs */}
        <section id="tarifs" aria-labelledby="pricing-title" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24 scroll-mt-20">
          <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
            <div>
              <h2 id="pricing-title" className="text-3xl sm:text-4xl font-extrabold text-ink tracking-tight">Gratuit pendant la bêta</h2>
              <p className="mt-4 text-lg text-muted leading-relaxed max-w-lg">
                Tout est inclus. Vous ne payez que les frais Stripe sur les paiements de vos clients. Une offre Pro arrivera ensuite (stockage étendu, plusieurs membres) : vous serez prévenu avant tout changement.
              </p>
            </div>
            <div className="p-[3px] rounded-[1.75rem] bg-[linear-gradient(135deg,#7DD3FC,#38BDF8,#2F5BEA)]">
              <div className="p-6 sm:p-8 rounded-[1.6rem] bg-surface">
                <p className="flex items-baseline gap-2">
                  <span className="text-5xl font-extrabold text-ink">0 €</span>
                  <span className="text-muted">pendant la bêta</span>
                </p>
                <ul className="mt-6 grid gap-3 sm:grid-cols-2 text-base text-ink">
                  {["Projets illimités", "Écoute protégée par bip", "Notes et validation", "Messagerie et e-mails", "Paiement sur votre compte", "Page à vos couleurs"].map((f) => (
                    <li key={f} className="flex gap-2">
                      <Check className="w-5 h-5 mt-0.5 shrink-0 text-emeraldDeep" aria-hidden="true" /> {f}
                    </li>
                  ))}
                </ul>
                <Link href={SIGNUP_HREF} className="mt-8 flex items-center justify-center gap-2 min-h-[56px] rounded-2xl bg-ink text-onInk text-base font-bold hover:bg-ink/90">
                  Créer mon studio <ArrowRight className="w-5 h-5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Questions */}
        <section id="questions" aria-labelledby="faq-title" className="bg-surface border-y border-stone scroll-mt-20">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
            <h2 id="faq-title" className="text-3xl sm:text-4xl font-extrabold text-ink tracking-tight">Questions fréquentes</h2>
            <div className="mt-8 divide-y divide-stone border-y border-stone">
              {FAQ.map(({ q, a }) => (
                <details key={q} className="group">
                  <summary className="flex items-center justify-between gap-4 min-h-[64px] py-3 cursor-pointer list-none text-base sm:text-lg font-semibold text-ink [&::-webkit-details-marker]:hidden">
                    {q}
                    <span
                      className="w-8 h-8 shrink-0 rounded-full bg-[#0369A1] text-white grid place-items-center text-lg leading-none group-open:rotate-45 transition"
                      aria-hidden="true"
                    >
                      +
                    </span>
                  </summary>
                  <p className="pb-5 pr-10 text-base text-muted leading-relaxed">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Appel final */}
        <section className={HERO_BG}>
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
            <div>
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">Votre prochain mix, validé et payé.</h2>
              <p className="mt-3 text-lg text-[#0B1B2B]/85">Créez votre studio en une minute. Votre client n’a rien à installer.</p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 shrink-0">
              <Link href={SIGNUP_HREF} className={CTA_PRIMARY}>
                Créer mon studio <ArrowRight className="w-5 h-5" aria-hidden="true" />
              </Link>
              <Link href={DEMO_CLIENT_HREF} className={CTA_GHOST}>
                Essayer côté client
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-canvas">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
          <p className="flex items-center gap-2">
            <Disc3 className="w-4 h-4 text-[#0369A1]" aria-hidden="true" /> TrackPin · {new Date().getFullYear()}
          </p>
          <nav aria-label="Liens du pied de page" className="flex flex-wrap gap-1">
            <Link href={LOGIN_HREF} className="min-h-[44px] inline-flex items-center px-2 hover:text-ink">
              Se connecter
            </Link>
            <Link href={LEGAL_ROUTES.notice} className="min-h-[44px] inline-flex items-center px-2 hover:text-ink">
              Mentions légales
            </Link>
            <Link href={LEGAL_ROUTES.privacy} className="min-h-[44px] inline-flex items-center px-2 hover:text-ink">
              Confidentialité
            </Link>
            <Link href={LEGAL_ROUTES.terms} className="min-h-[44px] inline-flex items-center px-2 hover:text-ink">
              CGU
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
