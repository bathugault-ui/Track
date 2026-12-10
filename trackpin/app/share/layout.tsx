import type { Metadata } from "next";

// Les pages d'écoute client sont privées : jamais dans les moteurs de recherche
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function ShareLayout({ children }: { children: React.ReactNode }) {
  return children;
}
