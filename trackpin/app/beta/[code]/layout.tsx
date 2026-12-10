import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Bêta privée · .wave",
  description: "Invitation à tester .wave : faites valider vos mixs par vos clients.",
  robots: { index: false, follow: false },
};

export default function BetaLayout({ children }: { children: React.ReactNode }) {
  return children;
}
