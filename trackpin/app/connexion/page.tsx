import type { Metadata } from "next";
import AuthPage from "@/components/AuthPage";

export const metadata: Metadata = {
  title: "Se connecter · .wave",
  robots: { index: false },
};

export default function ConnexionPage() {
  return <AuthPage initialMode="login" />;
}
