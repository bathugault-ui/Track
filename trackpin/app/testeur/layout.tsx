import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Devenir testeur · .wave",
  description: "Ingés son et beatmakers : testez .wave gratuitement. Vos clients annotent vos mixs au bon moment et vous paient avant le master.",
  openGraph: {
    title: "Devenir testeur de .wave",
    description: "Bêta gratuite pour ingés son et beatmakers : notes du client sur le son, versions, paiement avant livraison.",
  },
};

export default function TesteurLayout({ children }: { children: React.ReactNode }) {
  return children;
}
