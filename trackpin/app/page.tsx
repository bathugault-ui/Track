import type { Metadata } from "next";
import Link from "next/link";
import ThemeToggle from "@/components/ThemeToggle";
import { ROUTES } from "@/lib/routes";
import { LEGAL_ROUTES } from "@/lib/legal";
import { ArrowRight, ArrowUpRight, BadgeCheck, Check, Lock, Play } from "lucide-react";
import { BrandLogo, BrandMark } from "@/components/BrandLogo";
import { Reveal } from "@/components/Motion";

export const metadata: Metadata = {
  title: ".wave · Faites valider vos mixs, encaissez avant de livrer",
  description:
    "Vos clients écoutent, notent à la seconde près et valident depuis un simple lien, sans compte. Le master sans bip se débloque dès le paiement.",
  openGraph: {
    title: ".wave · Faites valider vos mixs, encaissez avant de livrer",
    description: "Retours horodatés, validation signée et paiement avant livraison, pour les ingés son et les studios.",
    type: "website",
    locale: "fr_FR",
  },
};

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

/* Forme d'onde décorative qui ondule lentement derrière le titre (immobile si « Réduire les animations ») */
function HeroWaveBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-48 overflow-hidden opacity-[0.18]">
      <svg className="wv-drift wv-swell h-full w-[200%]" viewBox="0 0 2400 200" preserveAspectRatio="none" fill="none">
        <path d="M0 100.0 L10 111.1 L20 122.7 L30 133.4 L40 141.8 L50 146.5 L60 146.5 L70 141.3 L80 131.2 L90 116.9 L100 100.0 L110 82.2 L120 65.5 L130 51.9 L140 43.1 L150 40.0 L160 43.1 L170 51.9 L180 65.5 L190 82.2 L200 100.0 L210 116.9 L220 131.2 L230 141.3 L240 146.5 L250 146.5 L260 141.8 L270 133.4 L280 122.7 L290 111.1 L300 100.0 L310 90.7 L320 83.9 L330 80.1 L340 79.1 L350 80.5 L360 83.7 L370 87.9 L380 92.4 L390 96.6 L400 100.0 L410 102.6 L420 104.3 L430 105.3 L440 105.8 L450 106.0 L460 105.8 L470 105.3 L480 104.3 L490 102.6 L500 100.0 L510 96.6 L520 92.4 L530 87.9 L540 83.7 L550 80.5 L560 79.1 L570 80.1 L580 83.9 L590 90.7 L600 100.0 L610 111.1 L620 122.7 L630 133.4 L640 141.8 L650 146.5 L660 146.5 L670 141.3 L680 131.2 L690 116.9 L700 100.0 L710 82.2 L720 65.5 L730 51.9 L740 43.1 L750 40.0 L760 43.1 L770 51.9 L780 65.5 L790 82.2 L800 100.0 L810 116.9 L820 131.2 L830 141.3 L840 146.5 L850 146.5 L860 141.8 L870 133.4 L880 122.7 L890 111.1 L900 100.0 L910 90.7 L920 83.9 L930 80.1 L940 79.1 L950 80.5 L960 83.7 L970 87.9 L980 92.4 L990 96.6 L1000 100.0 L1010 102.6 L1020 104.3 L1030 105.3 L1040 105.8 L1050 106.0 L1060 105.8 L1070 105.3 L1080 104.3 L1090 102.6 L1100 100.0 L1110 96.6 L1120 92.4 L1130 87.9 L1140 83.7 L1150 80.5 L1160 79.1 L1170 80.1 L1180 83.9 L1190 90.7 L1200 100.0 L1210 111.1 L1220 122.7 L1230 133.4 L1240 141.8 L1250 146.5 L1260 146.5 L1270 141.3 L1280 131.2 L1290 116.9 L1300 100.0 L1310 82.2 L1320 65.5 L1330 51.9 L1340 43.1 L1350 40.0 L1360 43.1 L1370 51.9 L1380 65.5 L1390 82.2 L1400 100.0 L1410 116.9 L1420 131.2 L1430 141.3 L1440 146.5 L1450 146.5 L1460 141.8 L1470 133.4 L1480 122.7 L1490 111.1 L1500 100.0 L1510 90.7 L1520 83.9 L1530 80.1 L1540 79.1 L1550 80.5 L1560 83.7 L1570 87.9 L1580 92.4 L1590 96.6 L1600 100.0 L1610 102.6 L1620 104.3 L1630 105.3 L1640 105.8 L1650 106.0 L1660 105.8 L1670 105.3 L1680 104.3 L1690 102.6 L1700 100.0 L1710 96.6 L1720 92.4 L1730 87.9 L1740 83.7 L1750 80.5 L1760 79.1 L1770 80.1 L1780 83.9 L1790 90.7 L1800 100.0 L1810 111.1 L1820 122.7 L1830 133.4 L1840 141.8 L1850 146.5 L1860 146.5 L1870 141.3 L1880 131.2 L1890 116.9 L1900 100.0 L1910 82.2 L1920 65.5 L1930 51.9 L1940 43.1 L1950 40.0 L1960 43.1 L1970 51.9 L1980 65.5 L1990 82.2 L2000 100.0 L2010 116.9 L2020 131.2 L2030 141.3 L2040 146.5 L2050 146.5 L2060 141.8 L2070 133.4 L2080 122.7 L2090 111.1 L2100 100.0 L2110 90.7 L2120 83.9 L2130 80.1 L2140 79.1 L2150 80.5 L2160 83.7 L2170 87.9 L2180 92.4 L2190 96.6 L2200 100.0 L2210 102.6 L2220 104.3 L2230 105.3 L2240 105.8 L2250 106.0 L2260 105.8 L2270 105.3 L2280 104.3 L2290 102.6 L2300 100.0 L2310 96.6 L2320 92.4 L2330 87.9 L2340 83.7 L2350 80.5 L2360 79.1 L2370 80.1 L2380 83.9 L2390 90.7 L2400 100.0" stroke="#7DD3FC" strokeWidth="5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        <path d="M0 137.9 L10 139.0 L20 131.3 L30 116.6 L40 98.3 L50 80.6 L60 67.6 L70 62.1 L80 65.2 L90 75.6 L100 90.7 L110 106.7 L120 119.9 L130 127.6 L140 128.6 L150 123.3 L160 113.8 L170 102.6 L180 92.6 L190 85.7 L200 83.1 L210 84.6 L220 89.1 L230 94.9 L240 100.5 L250 104.6 L260 106.8 L270 106.9 L280 105.7 L290 103.6 L300 101.2 L310 99.2 L320 97.5 L330 96.3 L340 95.8 L350 96.0 L360 97.2 L370 99.3 L380 102.4 L390 105.8 L400 108.8 L410 110.3 L420 109.4 L430 105.7 L440 99.3 L450 91.5 L460 84.1 L470 79.2 L480 78.7 L490 83.3 L500 92.9 L510 105.6 L520 118.7 L530 128.8 L540 133.2 L550 130.1 L560 119.8 L570 104.2 L580 86.7 L590 71.4 L600 62.1 L610 61.0 L620 68.7 L630 83.4 L640 101.7 L650 119.4 L660 132.4 L670 137.9 L680 134.8 L690 124.4 L700 109.3 L710 93.3 L720 80.1 L730 72.4 L740 71.4 L750 76.7 L760 86.2 L770 97.4 L780 107.4 L790 114.3 L800 116.9 L810 115.4 L820 110.9 L830 105.1 L840 99.5 L850 95.4 L860 93.2 L870 93.1 L880 94.3 L890 96.4 L900 98.8 L910 100.8 L920 102.5 L930 103.7 L940 104.2 L950 104.0 L960 102.8 L970 100.7 L980 97.6 L990 94.2 L1000 91.2 L1010 89.7 L1020 90.6 L1030 94.3 L1040 100.7 L1050 108.5 L1060 115.9 L1070 120.8 L1080 121.3 L1090 116.7 L1100 107.1 L1110 94.4 L1120 81.3 L1130 71.2 L1140 66.8 L1150 69.9 L1160 80.2 L1170 95.8 L1180 113.3 L1190 128.6 L1200 137.9 L1210 139.0 L1220 131.3 L1230 116.6 L1240 98.3 L1250 80.6 L1260 67.6 L1270 62.1 L1280 65.2 L1290 75.6 L1300 90.7 L1310 106.7 L1320 119.9 L1330 127.6 L1340 128.6 L1350 123.3 L1360 113.8 L1370 102.6 L1380 92.6 L1390 85.7 L1400 83.1 L1410 84.6 L1420 89.1 L1430 94.9 L1440 100.5 L1450 104.6 L1460 106.8 L1470 106.9 L1480 105.7 L1490 103.6 L1500 101.2 L1510 99.2 L1520 97.5 L1530 96.3 L1540 95.8 L1550 96.0 L1560 97.2 L1570 99.3 L1580 102.4 L1590 105.8 L1600 108.8 L1610 110.3 L1620 109.4 L1630 105.7 L1640 99.3 L1650 91.5 L1660 84.1 L1670 79.2 L1680 78.7 L1690 83.3 L1700 92.9 L1710 105.6 L1720 118.7 L1730 128.8 L1740 133.2 L1750 130.1 L1760 119.8 L1770 104.2 L1780 86.7 L1790 71.4 L1800 62.1 L1810 61.0 L1820 68.7 L1830 83.4 L1840 101.7 L1850 119.4 L1860 132.4 L1870 137.9 L1880 134.8 L1890 124.4 L1900 109.3 L1910 93.3 L1920 80.1 L1930 72.4 L1940 71.4 L1950 76.7 L1960 86.2 L1970 97.4 L1980 107.4 L1990 114.3 L2000 116.9 L2010 115.4 L2020 110.9 L2030 105.1 L2040 99.5 L2050 95.4 L2060 93.2 L2070 93.1 L2080 94.3 L2090 96.4 L2100 98.8 L2110 100.8 L2120 102.5 L2130 103.7 L2140 104.2 L2150 104.0 L2160 102.8 L2170 100.7 L2180 97.6 L2190 94.2 L2200 91.2 L2210 89.7 L2220 90.6 L2230 94.3 L2240 100.7 L2250 108.5 L2260 115.9 L2270 120.8 L2280 121.3 L2290 116.7 L2300 107.1 L2310 94.4 L2320 81.3 L2330 71.2 L2340 66.8 L2350 69.9 L2360 80.2 L2370 95.8 L2380 113.3 L2390 128.6 L2400 137.9" stroke="#FF4D1C" strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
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
  { art: "paiement", bg: "bg-[#FF7A45]", title: "Paiement direct", text: "Votre client vous paie (virement, PayPal…), vous débloquez le master en un geste." },
  { art: "messages", bg: "bg-[#E6E3DA]", title: "Messages et alertes", text: "Une conversation par projet, et un e-mail à chaque note, validation ou paiement." },
];

const STEPS = [
  { title: "Déposez", text: "Votre mix en WAV ou MP3. L’écoute protégée par bip se crée toute seule." },
  { title: "Envoyez", text: "Un lien que votre client ouvre sur son téléphone, sans compte." },
  { title: "Corrigez", text: "Il note à la seconde, vous publiez la V2, il valide." },
  { title: "Encaissez", text: "Il vous paie, vous confirmez : le master sans bip se débloque." },
];

const FAQ = [
  { q: "Mon client doit-il créer un compte ?", a: "Non. Il ouvre le lien, écoute, note et paie sans inscription. Seul son nom lui est demandé pour signer ses notes." },
  { q: "Le bip empêche-t-il vraiment de récupérer le morceau ?", a: "Le client n’écoute qu’une copie MP3 où le bip est mélangé au son à intervalle régulier : elle est inutilisable pour une diffusion. Le fichier sans bip n’est jamais envoyé avant le paiement." },
  { q: "Comment suis-je payé ?", a: "Directement, sans intermédiaire : vous indiquez vos coordonnées (IBAN, PayPal…) dans « Ma page client ». Le client vous règle, vous touchez « Marquer comme payé » et le master se débloque aussitôt pour lui. Le paiement par carte arrivera après la bêta." },
  { q: "Quels fichiers puis-je envoyer ?", a: "WAV (16, 24 ou 32 bits) ou MP3 pour les écoutes. Pour le master : WAV, AIFF ou FLAC." },
  { q: "Mes fichiers sont-ils privés ?", a: "Oui. Originaux et masters sont dans un stockage privé, accessibles uniquement par vous, puis par votre client via un lien temporaire après paiement." },
];

function PrimaryCta({ children }: { children: React.ReactNode }) {
  return (
    <Link href={SIGNUP_HREF} className={PILL_PRIMARY}>
      {children}
      <span className="tp-arrow w-10 h-10 rounded-full bg-[#0B0B0C] text-white grid place-items-center" aria-hidden="true">
        <ArrowRight className="w-5 h-5" />
      </span>
    </Link>
  );
}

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
          <Link href="/" className="flex items-center min-h-[44px]" aria-label=".wave, accueil">
            <BrandLogo markSize={44} />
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
            <div className={`${CELL} relative overflow-hidden flex flex-col justify-center`}>
              <HeroWaveBackdrop />
              <p className="relative font-serif italic text-xl text-muted">Pour les ingés son, beatmakers et studios</p>
              <h1 id="hero-title" className="relative mt-3 font-display uppercase text-ink text-[3.3rem] sm:text-7xl lg:text-[5.2rem] leading-[0.92] tracking-tight">
                Faites valider vos mixs. Encaissez avant de livrer.
              </h1>
              <p className="relative mt-5 font-serif text-2xl leading-snug text-ink max-w-md">
                Un lien, sans compte pour votre client : il écoute, note à la seconde et valide. Le master se débloque quand il a payé.
              </p>
              <div className="relative mt-8 flex flex-col sm:flex-row gap-3">
                <PrimaryCta>Créer mon studio</PrimaryCta>
                <Link href={DEMO_CLIENT_HREF} className={PILL_GHOST}>
                  <Play className="w-5 h-5" aria-hidden="true" /> Voir la démo client
                </Link>
              </div>
              <p className="relative mt-4 text-sm text-muted">Gratuit pendant la bêta, sans carte bancaire.</p>
            </div>
            <div className="bg-canvas p-3">
              <HeroPhone />
            </div>
          </section>

          {/* Fonctionnement */}
          <Reveal as="section" id="fonctionnement" aria-labelledby="steps-title" className="grid gap-px bg-stone sm:grid-cols-2 lg:grid-cols-4 scroll-mt-20">
            <div className={`${CELL} sm:col-span-2 lg:col-span-4`}>
              <h2 id="steps-title" className={H2}>Du mix au paiement</h2>
            </div>
            {STEPS.map(({ title, text }) => (
              <div key={title} className={CELL}>
                <h3 className="font-display uppercase text-4xl text-ink leading-none">{title}</h3>
                <p className="mt-3 font-serif text-xl leading-snug text-muted">{text}</p>
              </div>
            ))}
          </Reveal>

          {/* Fonctionnalités */}
          <Reveal as="section" id="fonctionnalites" aria-labelledby="features-title" className="grid gap-px bg-stone sm:grid-cols-2 lg:grid-cols-3 scroll-mt-20">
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
          </Reveal>

          {/* Tarifs */}
          <Reveal as="section" id="tarifs" aria-labelledby="pricing-title" className="grid gap-px bg-stone lg:grid-cols-2 scroll-mt-20">
            <div className={`${CELL} flex flex-col justify-between gap-6`}>
              <h2 id="pricing-title" className={H2}>Tarifs</h2>
              <p className="font-display text-ink text-[8rem] sm:text-[11rem] leading-[0.85]">
                0 €
              </p>
              <p className="font-serif text-2xl text-ink">pendant toute la bêta. Aucune commission : vos clients vous paient directement.</p>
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
          </Reveal>

          {/* Questions */}
          <Reveal as="section" id="questions" aria-labelledby="faq-title" className="grid gap-px bg-stone lg:grid-cols-[1fr_2fr] scroll-mt-20">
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
          </Reveal>

          {/* Appel final */}
          <Reveal as="section" aria-labelledby="final-title" className="grid gap-px bg-stone lg:grid-cols-[2fr_1fr]">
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
          </Reveal>
        </div>
      </main>

      <footer>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pb-6 flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
          <p className="inline-flex items-center gap-2 font-display text-lg text-ink"><BrandMark size={22} /> .wave · {new Date().getFullYear()}</p>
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
