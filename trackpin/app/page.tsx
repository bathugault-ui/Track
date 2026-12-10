import type { Metadata } from "next";
import Link from "next/link";
import { Anton, Instrument_Serif } from "next/font/google";
import ThemeToggle from "@/components/ThemeToggle";
import { ROUTES } from "@/lib/routes";
import { LEGAL_ROUTES } from "@/lib/legal";
import { ArrowRight, ArrowUpRight, BadgeCheck, Check, Lock, Play } from "lucide-react";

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

/* Polices de la page d'accueil : capitales condensées pour les titres, empattements pour l'accompagnement */
const display = Anton({ subsets: ["latin"], weight: "400", variable: "--font-display" });
const serif = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--font-serif" });

/* Liens d'action : un seul endroit à modifier */
const SIGNUP_HREF = ROUTES.signup;
const LOGIN_HREF = ROUTES.login;
const DEMO_CLIENT_HREF = "/share/demo";

/* Aplats de couleur des vignettes (texte noir dessus) */
const SKY = "bg-[#7DD3FC]";
const PILL_PRIMARY =
  "inline-flex items-center justify-center gap-3 min-h-[56px] pl-6 pr-2 rounded-full bg-[#7DD3FC] text-[#0B0B0C] text-base font-bold whitespace-nowrap hover:bg-[#A5E1FD]";
const PILL_GHOST =
  "inline-flex items-center justify-center gap-2 min-h-[56px] px-6 rounded-full border border-ink/60 text-ink text-base font-semibold whitespace-nowrap hover:bg-ink/5";
const H2 = "font-display uppercase text-ink text-5xl sm:text-6xl leading-[0.95] tracking-tight";
const CELL = "bg-canvas p-5 sm:p-8";

const WAVE = [0.35, 0.55, 0.42, 0.7, 0.58, 0.85, 0.5, 0.74, 0.95, 0.62, 0.52, 0.78, 0.4, 0.66, 0.88, 0.6, 0.46, 0.72, 0.56, 0.9, 0.64, 0.48, 0.76, 0.5];

function Wave({ played = 0, className = "" }: { played?: number; className?: string }) {
  return (
    <div className={`flex items-center gap-[3px] ${className}`}>
      {WAVE.map((h, i) => (
        <span key={i} className={`flex-1 rounded-full ${i < played ? "bg-[#0B0B0C]" : "bg-[#0B0B0C]/35"}`} style={{ height: `${h * 100}%` }} />
      ))}
    </div>
  );
}

/* Le lien client, dans un téléphone posé sur un aplat bleu ciel */
function HeroPhone() {
  return (
    <div className={`relative h-full min-h-[440px] rounded-2xl ${SKY} overflow-hidden grid place-items-center p-6`} aria-hidden="true">
      <div className="w-[260px] rotate-[-6deg] rounded-[2.4rem] bg-[#0B0B0C] p-2.5 shadow-[0_40px_60px_-25px_rgb(0_0_0/0.55)]">
        <div className="rounded-[1.9rem] bg-[#F7F6F2] text-[#0B0B0C] px-4 pt-3 pb-5">
          <div className="mx-auto w-20 h-5 rounded-full bg-[#0B0B0C]" />
          <p className="mt-4 text-[11px] font-semibold text-[#55534E]">Studio Lumen</p>
          <p className="font-display uppercase text-2xl leading-none">Nuit Blanche</p>
          <p className="text-xs text-[#55534E]">Mix final · V2</p>
          <div className="mt-4 flex items-center gap-2">
            <span className="w-9 h-9 shrink-0 rounded-full bg-[#0B0B0C] text-white grid place-items-center">
              <Play className="w-4 h-4 ml-0.5" />
            </span>
            <div className="relative flex-1 h-10">
              <Wave played={10} className="h-full" />
              <span className="absolute -top-2 left-[28%] w-3 h-3 rounded-full bg-[#2F5BEA] ring-2 ring-[#F7F6F2]" />
            </div>
          </div>
          <div className="mt-4 rounded-xl bg-white p-2.5 text-[11px] leading-snug">
            <span className="font-mono font-semibold">00:42</span> · <span className="font-semibold">Lucas</span> : la voix un peu plus fort au refrain ?
            <span className="mt-1.5 flex w-fit items-center gap-1 px-1.5 py-0.5 rounded bg-[#047857] text-white font-semibold">
              <Check className="w-3 h-3" /> Corrigé en V2
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between rounded-full bg-[#0B0B0C] text-white pl-3 pr-1 py-1 text-xs font-bold">
            <span className="flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" /> Master
            </span>
            <span className="rounded-full bg-[#7DD3FC] text-[#0B0B0C] px-3 py-1.5">Régler 150 €</span>
          </div>
        </div>
      </div>
      <span className="absolute top-6 right-6 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#C6F36B] text-[#0B0B0C] text-sm font-bold rotate-6">
        <BadgeCheck className="w-4 h-4" /> Validé par Lucas
      </span>
    </div>
  );
}

/* Vignettes illustrées des fonctionnalités */
const ART: Record<string, React.ReactNode> = {
  notes: (
    <div className="relative w-full h-full p-6 flex items-center">
      <Wave played={14} className="w-full h-20" />
      <span className="absolute top-6 left-[30%] px-2 py-1 rounded-full bg-[#0B0B0C] text-white text-xs font-mono">00:42</span>
      <span className="absolute bottom-6 left-[62%] px-2 py-1 rounded-full bg-white text-[#0B0B0C] text-xs font-mono">02:14</span>
    </div>
  ),
  versions: (
    <div className="relative w-40 h-32">
      {["V1", "V2", "V3"].map((v, i) => (
        <span
          key={v}
          className="absolute w-28 h-20 rounded-xl border-2 border-[#0B0B0C] bg-[#F7F6F2] px-2.5 py-1 font-display text-2xl leading-none text-[#0B0B0C]"
          style={{ left: i * 22, top: i * 22 }}
        >
          {v}
        </span>
      ))}
    </div>
  ),
  bip: (
    <div className="w-full px-6 flex items-center gap-2 text-[#0B0B0C]">
      <Wave className="flex-1 h-16" />
      <span className="font-display text-5xl">BIP</span>
      <Wave className="flex-1 h-16" />
    </div>
  ),
  signature: (
    <div className="text-center">
      <p className="font-serif italic text-7xl text-[#C6F36B] leading-none">Lucas</p>
      <p className="mt-3 text-sm text-white">Validé · V3 · 12 déc. 2026</p>
    </div>
  ),
  paiement: (
    <div className="flex items-center gap-1 rounded-full bg-[#0B0B0C] text-white pl-5 pr-1.5 py-1.5 text-base font-bold">
      <Lock className="w-4 h-4 mr-2" /> Master
      <span className="ml-4 rounded-full bg-white text-[#0B0B0C] px-4 py-2">150 €</span>
    </div>
  ),
  messages: (
    <div className="w-56 space-y-2 text-sm">
      <p className="w-fit max-w-[85%] rounded-2xl rounded-bl-sm bg-white text-[#0B0B0C] px-3 py-2">On peut avoir plus de basse ?</p>
      <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-[#0B0B0C] text-white px-3 py-2">V3 en ligne, dis-moi !</p>
    </div>
  ),
};

const FEATURES = [
  { art: "notes", bg: "bg-[#7DD3FC]", title: "Notes à la seconde", text: "Le client touche la forme d’onde et écrit. Vous répondez et marquez « Corrigé en V3 »." },
  { art: "versions", bg: "bg-[#F2C94C]", title: "Versions comparées", text: "V1, V2, V3 au même endroit, au même volume, sans coupure." },
  { art: "bip", bg: "bg-[#C6F36B]", title: "Écoute protégée", text: "Le bip est incrusté côté serveur. L’original reste privé jusqu’au paiement." },
  { art: "signature", bg: "bg-[#4B2582]", title: "Validation signée", text: "Nom, version et date enregistrés : une preuve claire en cas de désaccord." },
  { art: "paiement", bg: "bg-[#FF7A45]", title: "Paiement Stripe", text: "Carte bancaire, versée sur votre propre compte, au prix de chaque projet." },
  { art: "messages", bg: "bg-[#E6E3DA]", title: "Messages et alertes", text: "Une conversation par projet, et un e-mail à chaque note, validation ou paiement." },
];

const STEPS = [
  { title: "Déposez", text: "Votre mix en WAV ou MP3. L’écoute protégée par bip se crée toute seule." },
  { title: "Envoyez", text: "Un lien que votre client ouvre sur son téléphone, sans compte." },
  { title: "Corrigez", text: "Il note à la seconde, vous publiez la V2, il valide." },
  { title: "Encaissez", text: "Il paie par carte, le master sans bip se débloque." },
];

const FAQ = [
  { q: "Mon client doit-il créer un compte ?", a: "Non. Il ouvre le lien, écoute, note et paie sans inscription. Seul son nom lui est demandé pour signer ses notes." },
  { q: "Le bip empêche-t-il vraiment de récupérer le morceau ?", a: "Le client n’écoute qu’une copie MP3 où le bip est mélangé au son à intervalle régulier : elle est inutilisable pour une diffusion. Le fichier sans bip n’est jamais envoyé avant le paiement." },
  { q: "Comment suis-je payé ?", a: "Vous reliez votre compte Stripe en 5 minutes depuis le tableau de bord. Le client règle par carte sur une page Stripe à votre nom, l’argent arrive sur votre compte bancaire, et le master se débloque dès la confirmation." },
  { q: "Quels fichiers puis-je envoyer ?", a: "WAV (16, 24 ou 32 bits) ou MP3 pour les écoutes. Pour le master : WAV, AIFF ou FLAC." },
  { q: "Mes fichiers sont-ils privés ?", a: "Oui. Originaux et masters sont dans un stockage privé, accessibles uniquement par vous, puis par votre client via un lien temporaire après paiement." },
];

function PrimaryCta({ children }: { children: React.ReactNode }) {
  return (
    <Link href={SIGNUP_HREF} className={PILL_PRIMARY}>
      {children}
      <span className="w-10 h-10 rounded-full bg-[#0B0B0C] text-white grid place-items-center" aria-hidden="true">
        <ArrowRight className="w-5 h-5" />
      </span>
    </Link>
  );
}

export default function LandingPage() {
  return (
    <div className={`${display.variable} ${serif.variable} min-h-screen flex flex-col`}>
      <a
        href="#contenu"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-3 focus:rounded-xl focus:bg-ink focus:text-onInk"
      >
        Aller au contenu
      </a>

      <header className="sticky top-0 z-30 bg-canvas/90 backdrop-blur border-b border-stone">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 flex items-center gap-3">
          <Link href="/" className="flex items-center min-h-[44px] font-display uppercase text-3xl leading-none text-ink" aria-label="TrackPin, accueil">
            TrackPin
          </Link>
          <nav aria-label="Sections" className="hidden md:flex items-center gap-1 ml-6">
            {[
              ["#fonctionnement", "Fonctionnement"],
              ["#fonctionnalites", "Fonctionnalités"],
              ["#tarifs", "Tarifs"],
              ["#questions", "Questions"],
            ].map(([href, label]) => (
              <a key={href} href={href} className="min-h-[44px] inline-flex items-center px-3 text-sm font-semibold text-muted hover:text-ink">
                {label}
              </a>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <ThemeToggle />
            <Link href={LOGIN_HREF} className="inline-flex items-center min-h-[44px] px-3 sm:px-4 rounded-full text-sm font-semibold text-ink hover:bg-ink/5 whitespace-nowrap">
              Connexion
            </Link>
            <Link
              href={SIGNUP_HREF}
              className="hidden sm:inline-flex items-center min-h-[44px] px-5 rounded-full bg-[#7DD3FC] text-[#0B0B0C] text-sm font-bold whitespace-nowrap hover:bg-[#A5E1FD]"
            >
              Essayer gratuitement
            </Link>
          </div>
        </div>
      </header>

      <main id="contenu" className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6">
        {/* Une seule grille à filets fins, comme une planche de studio de design */}
        <div className="grid gap-px bg-stone border border-stone rounded-3xl overflow-hidden">
          {/* Accroche */}
          <section className="grid gap-px bg-stone lg:grid-cols-2" aria-labelledby="hero-title">
            <div className={`${CELL} flex flex-col justify-center`}>
              <p className="font-serif italic text-xl text-muted">Pour les ingés son, beatmakers et studios</p>
              <h1 id="hero-title" className="mt-3 font-display uppercase text-ink text-[3.3rem] sm:text-7xl lg:text-[5.2rem] leading-[0.92] tracking-tight">
                Faites valider vos mixs. Encaissez avant de livrer.
              </h1>
              <p className="mt-5 font-serif text-2xl leading-snug text-ink max-w-md">
                Un lien, sans compte pour votre client : il écoute, note à la seconde et valide. Le master se débloque quand il a payé.
              </p>
              <div className="mt-8 flex flex-col sm:flex-row gap-3">
                <PrimaryCta>Créer mon studio</PrimaryCta>
                <Link href={DEMO_CLIENT_HREF} className={PILL_GHOST}>
                  <Play className="w-5 h-5" aria-hidden="true" /> Voir la démo client
                </Link>
              </div>
              <p className="mt-4 text-sm text-muted">Gratuit pendant la bêta, sans carte bancaire.</p>
            </div>
            <div className="bg-canvas p-3">
              <HeroPhone />
            </div>
          </section>

          {/* Fonctionnement */}
          <section id="fonctionnement" aria-labelledby="steps-title" className="grid gap-px bg-stone sm:grid-cols-2 lg:grid-cols-4 scroll-mt-20">
            <div className={`${CELL} sm:col-span-2 lg:col-span-4`}>
              <h2 id="steps-title" className={H2}>Du mix au paiement</h2>
            </div>
            {STEPS.map(({ title, text }) => (
              <div key={title} className={CELL}>
                <h3 className="font-display uppercase text-4xl text-ink leading-none">{title}</h3>
                <p className="mt-3 font-serif text-xl leading-snug text-muted">{text}</p>
              </div>
            ))}
          </section>

          {/* Fonctionnalités */}
          <section id="fonctionnalites" aria-labelledby="features-title" className="grid gap-px bg-stone sm:grid-cols-2 lg:grid-cols-3 scroll-mt-20">
            <div className={`${CELL} sm:col-span-2 lg:col-span-3`}>
              <h2 id="features-title" className={H2}>Tout entre le mix et le paiement</h2>
            </div>
            {FEATURES.map(({ art, bg, title, text }) => (
              <div key={title} className="bg-canvas p-3 flex flex-col">
                <div className={`h-52 rounded-2xl ${bg} grid place-items-center overflow-hidden`} aria-hidden="true">
                  {ART[art]}
                </div>
                <div className="px-2 sm:px-3 pt-5 pb-3">
                  <h3 className="font-display uppercase text-3xl text-ink leading-none">{title}</h3>
                  <p className="mt-2 font-serif text-xl leading-snug text-muted">{text}</p>
                </div>
              </div>
            ))}
            <div className={`${CELL} sm:col-span-2 lg:col-span-3`}>
              <p className="font-serif text-xl text-muted">Et aussi : page client à vos couleurs, tableau de bord des paiements, export des notes en marqueurs MIDI pour votre DAW.</p>
            </div>
          </section>

          {/* Tarifs */}
          <section id="tarifs" aria-labelledby="pricing-title" className="grid gap-px bg-stone lg:grid-cols-2 scroll-mt-20">
            <div className={`${CELL} flex flex-col justify-between gap-6`}>
              <h2 id="pricing-title" className={H2}>Tarifs</h2>
              <p className="font-display text-ink text-[8rem] sm:text-[11rem] leading-[0.85]">
                0 €
              </p>
              <p className="font-serif text-2xl text-ink">pendant toute la bêta. Vous ne payez que les frais Stripe sur les paiements de vos clients.</p>
            </div>
            <div className={`${CELL} flex flex-col`}>
              <ul className="divide-y divide-stone border-y border-stone">
                {["Projets illimités", "Écoute protégée par bip", "Notes et validation signée", "Messagerie et e-mails", "Paiement versé sur votre compte", "Page client à vos couleurs"].map((f) => (
                  <li key={f} className="flex items-center gap-3 py-3.5 text-lg text-ink">
                    <Check className="w-5 h-5 shrink-0" aria-hidden="true" /> {f}
                  </li>
                ))}
              </ul>
              <div className="mt-8">
                <PrimaryCta>Créer mon studio</PrimaryCta>
              </div>
              <p className="mt-6 text-sm text-muted">Une offre Pro viendra ensuite (stockage étendu, plusieurs membres). Vous serez prévenu avant tout changement.</p>
            </div>
          </section>

          {/* Questions */}
          <section id="questions" aria-labelledby="faq-title" className="grid gap-px bg-stone lg:grid-cols-[1fr_2fr] scroll-mt-20">
            <div className={CELL}>
              <h2 id="faq-title" className={H2}>Questions</h2>
            </div>
            <div className={`${CELL} py-2 sm:py-4`}>
              <div className="divide-y divide-stone">
                {FAQ.map(({ q, a }) => (
                  <details key={q} className="group">
                    <summary className="flex items-center justify-between gap-4 min-h-[64px] py-3 cursor-pointer list-none text-lg font-semibold text-ink [&::-webkit-details-marker]:hidden">
                      {q}
                      <span className="w-9 h-9 shrink-0 rounded-full border border-ink/60 grid place-items-center text-xl leading-none group-open:rotate-45 transition" aria-hidden="true">
                        +
                      </span>
                    </summary>
                    <p className="pb-5 pr-10 font-serif text-xl leading-snug text-muted">{a}</p>
                  </details>
                ))}
              </div>
            </div>
          </section>

          {/* Appel final */}
          <section aria-labelledby="final-title" className="grid gap-px bg-stone lg:grid-cols-[2fr_1fr]">
            <div className={CELL}>
              <h2 id="final-title" className="font-display uppercase text-ink text-6xl sm:text-8xl leading-[0.9] tracking-tight">
                Votre prochain mix, validé et payé.
              </h2>
            </div>
            <div className={`${CELL} flex flex-col justify-end gap-3`}>
              <p className="font-serif text-xl text-muted">Créez votre studio en une minute. Votre client n’a rien à installer.</p>
              <PrimaryCta>Créer mon studio</PrimaryCta>
              <Link href={DEMO_CLIENT_HREF} className={PILL_GHOST}>
                Essayer côté client <ArrowUpRight className="w-5 h-5" aria-hidden="true" />
              </Link>
            </div>
          </section>
        </div>
      </main>

      <footer>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pb-6 flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
          <p className="font-display uppercase text-lg text-ink">TrackPin · {new Date().getFullYear()}</p>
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
