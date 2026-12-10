import type { Metadata } from "next";
import AuthPage from "@/components/AuthPage";

export const metadata: Metadata = {
  title: "Créer mon studio · TrackPin",
  description: "Créez votre studio TrackPin gratuitement : faites valider vos mixs et encaissez avant de livrer.",
};

export default function InscriptionPage() {
  return <AuthPage initialMode="signup" />;
}
