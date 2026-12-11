import type { Metadata } from "next";

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const { code } = await params;
  const safe = /^[A-Za-z0-9-]{6,64}$/.test(code) ? code : "";
  return {
    title: "Bêta privée · .wave",
    description: "Invitation à tester .wave : faites valider vos mixs par vos clients.",
    robots: { index: false, follow: false },
    // L'app installée depuis l'invitation s'ouvre sur l'invitation : l'inscription garde le code.
    manifest: safe ? `/api/manifest?beta=${safe}` : "/api/manifest",
  };
}

export default function BetaLayout({ children }: { children: React.ReactNode }) {
  return children;
}
