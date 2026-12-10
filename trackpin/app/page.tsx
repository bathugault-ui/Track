import type { Metadata } from "next";
import Link from "next/link";
import ThemeToggle from "@/components/ThemeToggle";
import { ROUTES } from "@/lib/routes";
import { LEGAL_ROUTES } from "@/lib/legal";
import {
  ArrowRight,
  BadgeCheck,
  Check,
  Disc3,
  Download,
  GitCompare,
  LayoutDashboard,
  Lock,
  MessageSquareText,
  Palette,
  Play,
  ShieldCheck,
  Upload,
  Link2,
  CreditCard,
  UserX,
  MessagesSquare,
  BellRing,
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

const WAVE = [
  0.32, 0.5, 0.42, 0.66, 0.58, 0.8, 0.46, 0.72, 0.9, 0.62, 0.54, 0.76, 0.4, 0.68, 0.84, 0.6, 0.44, 0.7, 0.56, 0.88, 0.64, 0.48,
  0.74, 0.52, 0.36, 0.6, 0.82, 0.5, 0.66, 0.42, 0.58, 0.3,
];

function HeroMock() {
  return (
    <div className="relative" aria-hidden="true">
      <div className="absolute -inset-6 bg-gradient-to-br from-orange-100/70 via-transparent to-emerald-100/60 rounded-[2.5rem] blur-2xl" />
      <div className="relative bg-surface rounded-3xl border border-stone shadow-card p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-muted">Studio Lumen · lien client</p>
            <p className="font-bold text-ink truncate">Nuit Blanche — Mix final</p>
          </div>
          <span className="shrink-0 px-2.5 py-1 rounded-lg bg-alabaster border border-stone text-xs font-semibold text-ink">V2 · Voix remontée</span>
        </div>

        <div className="mt-5 flex items-center gap-3">
          <span className="w-12 h-12 rounded-2xl bg-vermilionDeep text-white grid place-items-center shrink-0">
            <Play className="w-5 h-5 ml-0.5" />
          </span>
          <div className="relative flex-1 h-16 flex items-center gap-[3px]">
            {WAVE.map((h, i) => (
              <span key={i} className={`flex-1 rounded-sm ${i < 13 ? "bg-vermilion" : "bg-stoneStrong/40"}`} style={{ height: `${h * 100}%` }} />
            ))}
            <span className="absolute -top-2 left-[22%] w-3 h-3 rounded-full bg-sky-500 ring-2 ring-surface" />
            <span className="absolute -top-2 left-[61%] w-3 h-3 rounded-full bg-amber-500 ring-2 ring-surface" />
          </div>
        </div>

        <div className="mt-5 space-y-2.5">
          <div className="flex gap-3 p-3 rounded-2xl border border-stone">
            <span className="font-mono text-sm font-semibold text-ink tabular-nums">00:42</span>
            <p className="text-sm text-ink">
              <span className="font-semibold">Lucas</span> · Remonte un peu la voix sur le refrain ?
              <span className="mt-1.5 flex w-fit items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
                <Check className="w-3.5 h-3.5" /> Corrigé en V2
              </span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm font-semibold text-emerald-800">
              <BadgeCheck className="w-4 h-4" /> Validé par Lucas
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface border border-stone text-sm font-semibold text-ink">
              <Lock className="w-4 h-4 text-vermilionDeep" /> Master à 150 € · paiement en 1 clic
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

const PAINS = [
  { before: "« À 2 min 14, la voix… enfin vers la fin du couplet »", after: "Chaque retour est épinglé à la seconde, sur la bonne version." },
  { before: "Le WAV final envoyé avant d’être payé", after: "Le client écoute avec un bip ; le master se débloque au paiement." },
  { before: "« Encore une petite retouche » après la livraison", after: "Le client valide la version finale, datée et à son nom." },
];

const STEPS = [
  { Icon: Upload, title: "Déposez votre mix", text: "WAV ou MP3. L’écoute protégée par bip est créée automatiquement." },
  { Icon: Link2, title: "Envoyez le lien", text: "Votre client l’ouvre sur son téléphone, sans compte ni application." },
  { Icon: MessageSquareText, title: "Il note et valide", text: "Retours à la seconde, réponses, nouvelles versions, puis validation." },
  { Icon: CreditCard, title: "Il paie, il télécharge", text: "Le master sans bip se débloque dès que le paiement est confirmé." },
];

const FEATURES = [
  { Icon: MessageSquareText, title: "Notes à la seconde", text: "Le client touche la forme d’onde et écrit. Vous répondez dans le fil, et marquez « Corrigé en V3 »." },
  { Icon: GitCompare, title: "Versions comparées", text: "V1, V2, V3 au même endroit, sans coupure, avec volume égalisé pour comparer honnêtement." },
  { Icon: ShieldCheck, title: "Écoute protégée", text: "Un bip est incrusté dans le fichier côté serveur. L’original ne quitte jamais votre espace privé avant paiement." },
  { Icon: BadgeCheck, title: "Validation signée", text: "Nom du client, version et date, enregistrés par le serveur. Une preuve claire en cas de désaccord." },
  { Icon: CreditCard, title: "Paiement intégré", text: "Carte bancaire via votre propre compte Stripe, au prix exact de chaque projet." },
  { Icon: MessagesSquare, title: "Messagerie intégrée", text: "Une conversation par projet. Le client vous écrit depuis sa page, sans compte, et voit quand vous l’avez lu." },
  { Icon: BellRing, title: "Prévenus par e-mail", text: "Votre client reçoit chaque nouvelle version et réponse ; vous, chaque note, message, validation et paiement." },
  { Icon: Palette, title: "À vos couleurs", text: "Votre nom, votre logo et votre couleur sur chaque lien envoyé." },
  { Icon: LayoutDashboard, title: "Tableau de bord", text: "Ce qui attend une réponse, ce qui est validé, ce qui reste à encaisser : tout sur un écran." },
  { Icon: Download, title: "Marqueurs vers votre DAW", text: "Export MIDI des notes pour Pro Tools, Logic, Ableton ou Reaper." },
];

const FAQ = [
  { q: "Mon client doit-il créer un compte ?", a: "Non. Il ouvre le lien, écoute, note et paie sans inscription. Seul votre nom lui est demandé pour signer ses notes." },
  { q: "Quels fichiers puis-je envoyer ?", a: "WAV (16, 24 ou 32 bits) ou MP3 pour les écoutes. Pour le master de livraison : WAV, AIFF ou FLAC." },
  { q: "Le bip empêche-t-il vraiment de récupérer le morceau ?", a: "Le client n’écoute qu’une copie MP3 où le bip est mélangé au son, à intervalle régulier : elle est inutilisable pour une diffusion. Le fichier sans bip n’est jamais envoyé avant le paiement." },
  { q: "Comment suis-je payé ?", a: "Vous reliez votre compte Stripe en 5 minutes depuis le tableau de bord. Le client règle par carte sur une page Stripe à votre nom, l’argent arrive sur votre compte bancaire, et TrackPin débloque le master dès la confirmation." },
  { q: "Mes fichiers sont-ils privés ?", a: "Oui. Les originaux et les masters sont dans un stockage privé, accessibles uniquement par vous, puis par votre client via un lien temporaire après paiement." },
  { q: "Comment suis-je prévenu quand mon client répond ?", a: "Par e-mail, dès qu’il laisse une note, vous écrit, valide le mix ou paie. Plusieurs retours rapprochés arrivent en un seul e-mail, et vous choisissez les alertes que vous voulez recevoir." },
  { q: "Puis-je l’utiliser depuis mon téléphone ?", a: "Oui, tout fonctionne au doigt : dépôt d’une version, réponses aux notes, suivi des paiements." },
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

      <header className="bg-alabaster/90 backdrop-blur border-b border-stone md:sticky md:top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center gap-4">
          <Link href="/" className="flex items-center gap-2.5 min-h-[44px]" aria-label="TrackPin, accueil">
            <span className="w-10 h-10 rounded-2xl bg-vermilion text-white grid place-items-center" aria-hidden="true">
              <Disc3 className="w-5 h-5" />
            </span>
            <span className="font-bold text-lg text-ink">TrackPin</span>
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
            <Link href={LOGIN_HREF} className="hidden sm:inline-flex items-center min-h-[44px] px-4 rounded-xl text-sm font-semibold text-ink hover:bg-surface">
              Se connecter
            </Link>
            <Link href={SIGNUP_HREF} className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-ink text-onInk text-sm font-semibold whitespace-nowrap hover:bg-ink/90">
              Essayer<span className="hidden sm:inline">&nbsp;gratuitement</span>
            </Link>
          </div>
        </div>
      </header>

      <main id="contenu" className="flex-1">
        {/* Accroche */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 pb-14 sm:pt-16 sm:pb-20 grid gap-12 lg:grid-cols-2 lg:items-center">
          <div>
            <p className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface border border-stone text-sm font-semibold text-ink">
              <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" /> Pour les ingés son, beatmakers et studios
            </p>
            <h1 className="mt-5 text-4xl sm:text-5xl font-extrabold text-ink tracking-tight leading-[1.08]">
              Faites valider vos mixs.
              <span className="block text-vermilionDeep">Encaissez avant de livrer.</span>
            </h1>
            <p className="mt-5 text-lg text-muted leading-relaxed max-w-xl">
              Vos clients écoutent, notent à la seconde près et valident depuis un simple lien, sans compte. Le master sans bip se débloque dès le paiement.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row gap-3">
              <Link
                href={SIGNUP_HREF}
                className="inline-flex items-center justify-center gap-2 min-h-[56px] px-6 rounded-2xl bg-vermilionDeep text-white text-base font-bold hover:bg-vermilionInk shadow-card whitespace-nowrap"
              >
                Créer mon studio gratuitement <ArrowRight className="w-5 h-5" aria-hidden="true" />
              </Link>
              <Link
                href={DEMO_CLIENT_HREF}
                className="inline-flex items-center justify-center gap-2 min-h-[56px] px-6 rounded-2xl bg-surface border border-stone text-ink text-base font-semibold hover:border-stoneStrong whitespace-nowrap"
              >
                <Play className="w-5 h-5" aria-hidden="true" /> Voir la démo client
              </Link>
            </div>
            <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-ink">
              {["Sans carte bancaire", "Client sans compte", "Fonctionne sur téléphone"].map((t) => (
                <li key={t} className="flex items-center gap-1.5">
                  <Check className="w-4 h-4 text-emeraldDeep" aria-hidden="true" /> {t}
                </li>
              ))}
            </ul>
          </div>
          <HeroMock />
        </section>

        {/* Avant / après */}
        <section aria-labelledby="pains-title" className="bg-surface border-y border-stone">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
            <h2 id="pains-title" className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight max-w-2xl">
              Moins de messages, moins d’impayés, moins de retouches sans fin.
            </h2>
            <ul className="mt-8 grid gap-4 md:grid-cols-3">
              {PAINS.map((p) => (
                <li key={p.before} className="p-5 rounded-3xl bg-alabaster border border-stone">
                  <p className="text-sm text-muted">
                    <span className="sr-only">Avant : </span>
                    <span className="line-through decoration-stoneStrong">{p.before}</span>
                  </p>
                  <p className="mt-3 flex gap-2 text-base font-semibold text-ink">
                    <Check className="w-5 h-5 mt-0.5 shrink-0 text-emeraldDeep" aria-hidden="true" />
                    <span>
                      <span className="sr-only">Avec TrackPin : </span>
                      {p.after}
                    </span>
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Fonctionnement */}
        <section id="fonctionnement" aria-labelledby="steps-title" className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20 scroll-mt-20">
          <h2 id="steps-title" className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">Comment ça marche</h2>
          <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(({ Icon, title, text }, i) => (
              <li key={title} className="p-5 rounded-3xl bg-surface border border-stone shadow-card">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-200 grid place-items-center" aria-hidden="true">
                    <Icon className="w-5 h-5 text-vermilionDeep" />
                  </span>
                  <span className="font-mono text-sm font-semibold text-muted">Étape {i + 1}</span>
                </div>
                <h3 className="mt-4 text-lg font-bold text-ink">{title}</h3>
                <p className="mt-1 text-sm text-muted leading-relaxed">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Fonctionnalités */}
        <section id="fonctionnalites" aria-labelledby="features-title" className="bg-surface border-y border-stone scroll-mt-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
            <h2 id="features-title" className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">Tout ce qu’il faut entre le mix et le paiement</h2>
            <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {FEATURES.map(({ Icon, title, text }) => (
                <li key={title} className="p-5 rounded-3xl bg-alabaster border border-stone">
                  <Icon className="w-6 h-6 text-vermilionDeep" aria-hidden="true" />
                  <h3 className="mt-3 text-base font-bold text-ink">{title}</h3>
                  <p className="mt-1 text-sm text-muted leading-relaxed">{text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Tarifs */}
        <section id="tarifs" aria-labelledby="pricing-title" className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20 scroll-mt-20">
          <h2 id="pricing-title" className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">Tarifs</h2>
          <p className="mt-2 text-base text-muted">TrackPin est en bêta : tout est gratuit pendant cette période.</p>
          <div className="mt-8 grid gap-4 md:grid-cols-2 max-w-4xl">
            <div className="p-6 rounded-3xl bg-surface border-2 border-ink shadow-card">
              <p className="inline-flex px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">Disponible</p>
              <h3 className="mt-3 text-xl font-bold text-ink">Bêta</h3>
              <p className="mt-1">
                <span className="font-mono text-4xl font-bold text-ink">0 €</span>
                <span className="text-muted"> pendant la bêta</span>
              </p>
              <ul className="mt-5 space-y-2.5 text-sm text-ink">
                {[
                  "Projets et versions illimités",
                  "Écoute protégée par bip",
                  "Notes, réponses et validation client",
                  "Messagerie avec votre client",
                  "E-mails à votre client et alertes pour vous",
                  "Paiement intégré, versé sur votre compte (frais Stripe uniquement)",
                  "Page client à vos couleurs",
                  "Export des marqueurs MIDI",
                ].map((f) => (
                  <li key={f} className="flex gap-2">
                    <Check className="w-4 h-4 mt-0.5 shrink-0 text-emeraldDeep" aria-hidden="true" /> {f}
                  </li>
                ))}
              </ul>
              <Link href={SIGNUP_HREF} className="mt-6 flex items-center justify-center gap-2 min-h-[52px] rounded-2xl bg-ink text-onInk font-bold hover:bg-ink/90">
                Créer mon studio <ArrowRight className="w-5 h-5" aria-hidden="true" />
              </Link>
            </div>
            <div className="p-6 rounded-3xl bg-alabaster border border-stone">
              <p className="inline-flex px-2.5 py-1 rounded-lg bg-surface border border-stone text-xs font-semibold text-ink">Bientôt</p>
              <h3 className="mt-3 text-xl font-bold text-ink">Pro</h3>
              <p className="mt-1 text-muted">Pour les studios qui livrent chaque semaine.</p>
              <ul className="mt-5 space-y-2.5 text-sm text-ink">
                {["Stockage étendu pour les masters lourds", "Plusieurs membres dans un studio", "E-mails envoyés depuis votre propre domaine"].map((f) => (
                  <li key={f} className="flex gap-2">
                    <span className="w-4 h-4 mt-0.5 shrink-0 rounded-full border-2 border-stoneStrong" aria-hidden="true" /> {f}
                  </li>
                ))}
              </ul>
              <p className="mt-6 text-sm text-muted">Les comptes créés pendant la bêta seront prévenus avant tout changement.</p>
            </div>
          </div>
        </section>

        {/* Questions */}
        <section id="questions" aria-labelledby="faq-title" className="bg-surface border-y border-stone scroll-mt-20">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
            <h2 id="faq-title" className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">Questions fréquentes</h2>
            <div className="mt-8 divide-y divide-stone border-y border-stone">
              {FAQ.map(({ q, a }) => (
                <details key={q} className="group">
                  <summary className="flex items-center justify-between gap-4 min-h-[60px] py-3 cursor-pointer list-none text-base font-semibold text-ink [&::-webkit-details-marker]:hidden">
                    {q}
                    <span className="w-8 h-8 shrink-0 rounded-full bg-alabaster border border-stone grid place-items-center text-lg leading-none group-open:rotate-45 transition" aria-hidden="true">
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
        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
          <div className="rounded-[2rem] bg-night text-white border border-white/10 p-8 sm:p-12 text-center">
            <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight">Votre prochain mix, validé et payé.</h2>
            <p className="mt-3 text-base sm:text-lg text-white/80">Créez votre studio en une minute. Votre client n’a rien à installer.</p>
            <div className="mt-8 flex flex-col sm:flex-row justify-center gap-3">
              <Link href={SIGNUP_HREF} className="inline-flex items-center justify-center gap-2 min-h-[56px] px-6 rounded-2xl bg-white text-night text-base font-bold hover:bg-[#F4F3EF]">
                Créer mon studio gratuitement <ArrowRight className="w-5 h-5" aria-hidden="true" />
              </Link>
              <Link href={DEMO_CLIENT_HREF} className="inline-flex items-center justify-center gap-2 min-h-[56px] px-6 rounded-2xl border border-white/40 text-white text-base font-semibold hover:bg-surface/10">
                <UserX className="w-5 h-5" aria-hidden="true" /> Essayer côté client
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-stone">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
          <p className="flex items-center gap-2">
            <Disc3 className="w-4 h-4 text-vermilionDeep" aria-hidden="true" /> TrackPin · {new Date().getFullYear()}
          </p>
          <nav aria-label="Liens du pied de page" className="flex flex-wrap gap-1">
            <Link href={LOGIN_HREF} className="min-h-[44px] inline-flex items-center px-2 hover:text-ink">
              Se connecter
            </Link>
            <a href="#questions" className="min-h-[44px] inline-flex items-center px-2 hover:text-ink">
              Questions
            </a>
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
