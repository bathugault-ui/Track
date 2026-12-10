import type { Metadata } from "next";
import { Anton, Instrument_Serif, Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { THEME_INIT_SCRIPT } from "@/components/ThemeToggle";
import { TAP_FEEDBACK_SCRIPT } from "@/lib/tapFeedback";
import AppInstall from "@/components/AppInstall";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  weight: ["400", "500", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  weight: ["400", "500", "600"],
});

// Titres condensés en capitales et texte d'accompagnement à empattements (style « planche éditoriale »)
const anton = Anton({ subsets: ["latin"], weight: "400", variable: "--font-display" });
const instrumentSerif = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--font-serif" });

export const metadata: Metadata = {
  title: ".wave · Faites valider vos mixs, encaissez avant de livrer",
  applicationName: ".wave",
  appleWebApp: { title: ".wave", capable: true },
  manifest: "/api/manifest",
  description:
    "Faites valider vos mixages à la seconde près, exportez les marqueurs dans votre MAO en 1 clic et sécurisez le paiement de vos masters.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" data-theme="dark" suppressHydrationWarning className={`${plusJakarta.variable} ${jetbrainsMono.variable} ${anton.variable} ${instrumentSerif.variable}`}>
      <head>
        {/* Applique le thème choisi avant l'affichage (pas de flash clair/sombre) */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        {/* Animation des boutons au toucher (iPhone compris) */}
        <script dangerouslySetInnerHTML={{ __html: TAP_FEEDBACK_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-canvas text-ink antialiased">
        {children}
        <AppInstall />
      </body>
    </html>
  );
}
