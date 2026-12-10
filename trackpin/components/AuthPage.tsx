"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import AuthScreen from "@/components/AuthScreen";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { DEMO_STUDIO_KEY, NEXT_PARAM, ROUTES, safeNext } from "@/lib/routes";

/**
 * Pages /inscription et /connexion : formulaire de compte, puis redirection vers le tableau
 * de bord (ou la page demandée avant connexion, ?suite=/dashboard…).
 */
export default function AuthPage({ initialMode }: { initialMode: "signup" | "login" }) {
  const router = useRouter();
  const [ready, setReady] = useState(!isSupabaseConfigured);
  const [recovery, setRecovery] = useState(false);
  const recoveryRef = useRef(false);
  const leftRef = useRef(false);

  const destination = () => safeNext(new URLSearchParams(window.location.search).get(NEXT_PARAM));
  const goOn = () => {
    if (leftRef.current || recoveryRef.current) return;
    leftRef.current = true;
    router.replace(destination());
  };

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    // Arrivée par le lien « mot de passe oublié » : on reste ici pour choisir le nouveau mot de passe
    const params = new URLSearchParams(window.location.search);
    if (params.has("reinitialisation") || /type=recovery/.test(window.location.hash)) {
      recoveryRef.current = true;
      setRecovery(true);
    }
    // Déjà connecté : inutile de se reconnecter
    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user && !recoveryRef.current) goOn();
      else setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        recoveryRef.current = true;
        setRecovery(true);
        setReady(true);
      } else if (event === "SIGNED_IN") goOn();
    });
    return () => sub.subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!ready) {
    return (
      <div className="min-h-screen grid place-items-center" role="status">
        <p className="text-base text-muted">Chargement…</p>
      </div>
    );
  }

  return (
    <AuthScreen
      demo={!isSupabaseConfigured}
      initialMode={initialMode}
      recovery={recovery}
      onSignedIn={goOn}
      onDemoEnter={(studioName) => {
        try {
          if (studioName) sessionStorage.setItem(DEMO_STUDIO_KEY, studioName);
          else sessionStorage.removeItem(DEMO_STUDIO_KEY);
        } catch {
          /* stockage indisponible : nom de démonstration par défaut */
        }
        router.push(ROUTES.dashboard);
      }}
      onRecoveryDone={() => {
        recoveryRef.current = false;
        setRecovery(false);
      }}
    />
  );
}
