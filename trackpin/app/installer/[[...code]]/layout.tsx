import type { Metadata } from "next";

export async function generateMetadata({ params }: { params: Promise<{ code?: string[] }> }): Promise<Metadata> {
  const { code } = await params;
  const c = code?.[0] || "";
  const safe = /^[A-Za-z0-9-]{6,64}$/.test(c) ? c : "";
  return {
    title: "Installer .wave",
    description: "Installez .wave sur votre téléphone ou votre ordinateur.",
    robots: { index: false, follow: false },
    // Avec une invitation : l'app installée s'ouvre sur l'invitation, le code suit.
    manifest: safe ? `/api/manifest?beta=${safe}` : "/api/manifest",
  };
}

export default function InstallerLayout({ children }: { children: React.ReactNode }) {
  return children;
}
