import { isPushConfigured } from "@/lib/server/push";
import { NextResponse } from "next/server";
import { isAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";
import { isStripeConfigured, listConnectedAccounts, platformFeePercent, stripeConfig, stripeMode } from "@/lib/server/stripe";
import type { DiagnosticCheck, DiagnosticResult } from "@/lib/diagnostic";
import { emailConfig, isEmailConfigured } from "@/lib/server/email";
import { missingLegalFields } from "@/lib/legal";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Vérifie la configuration de la mise en ligne. Ne renvoie jamais une clé ni une valeur secrète :
 * seulement « présent / absent / fonctionne », pour être lisible depuis un téléphone.
 */
export async function GET(req: Request) {
  const checks: DiagnosticCheck[] = [];
  const add = (c: DiagnosticCheck) => checks.push(c);
  const env = process.env.VERCEL_ENV || process.env.NODE_ENV || "inconnu";
  const isProd = process.env.VERCEL_ENV === "production";
  const origin = (process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin).replace(/\/$/, "");

  // --- Supabase
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
  const urlOk = /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url);
  add({
    id: "supabase-url", group: "Supabase", label: "Adresse du projet Supabase",
    status: urlOk ? "ok" : "error",
    detail: urlOk ? "Renseignée." : url ? "Format inattendu." : "Absente : l'application tourne en mode démo.",
    fix: urlOk ? undefined : "Vercel › Settings › Environment Variables : NEXT_PUBLIC_SUPABASE_URL = Supabase › Project Settings › API › Project URL.",
  });
  add({
    id: "supabase-anon", group: "Supabase", label: "Clé publique (anon)",
    status: anon.length > 30 ? "ok" : "error",
    detail: anon.length > 30 ? "Renseignée." : "Absente.",
    fix: anon.length > 30 ? undefined : "Ajoutez NEXT_PUBLIC_SUPABASE_ANON_KEY (Supabase › Project Settings › API).",
  });

  if (!isAdminConfigured || !supabaseAdmin) {
    add({
      id: "supabase-admin", group: "Supabase", label: "Clé serveur (service_role)",
      status: "error", detail: "Absente : paiements, écoutes protégées et téléchargements sont désactivés.",
      fix: "Ajoutez SUPABASE_SERVICE_ROLE_KEY (Supabase › Project Settings › API › service_role), sans NEXT_PUBLIC_.",
    });
  } else {
    const { error: schemaError } = await supabaseAdmin
      .from("projects")
      .select("id, master_file_path, watermark_interval_sec")
      .limit(1);
    add({
      id: "supabase-schema", group: "Supabase", label: "Tables et clé serveur",
      status: schemaError ? "error" : "ok",
      detail: schemaError ? "La base ne répond pas comme prévu." : "Connexion réussie, tables à jour.",
      fix: schemaError ? "Supabase › SQL Editor : collez tout supabase/schema.sql puis Run (relançable sans risque)." : undefined,
    });

    const { error: rpcError } = await supabaseAdmin.rpc("get_shared_project", { p_token: "diagnostic-000000" });
    add({
      id: "supabase-rpc", group: "Supabase", label: "Fonctions de partage client",
      status: rpcError ? "error" : "ok",
      detail: rpcError ? "Fonction get_shared_project introuvable." : "Disponibles.",
      fix: rpcError ? "Relancez supabase/schema.sql dans le SQL Editor." : undefined,
    });

    // --- Stockage
    const { data: buckets, error: bucketError } = await supabaseAdmin.storage.listBuckets();
    const expected: Record<string, boolean> = { "audio-originals": false, "audio-previews": true, "locked-masters": false };
    for (const [name, isPublic] of Object.entries(expected)) {
      const b = buckets?.find((x) => x.name === name);
      const ok = !bucketError && b && b.public === isPublic;
      add({
        id: `bucket-${name}`, group: "Stockage", label: `Dossier ${name}`,
        status: ok ? "ok" : "error",
        detail: !b ? "Absent." : ok ? (isPublic ? "Présent, public (écoutes avec bip)." : "Présent, privé.") : `Présent mais ${b.public ? "public" : "privé"} : il doit être ${isPublic ? "public" : "privé"}.`,
        fix: ok ? undefined : "Relancez supabase/schema.sql : il crée et règle les dossiers.",
      });
    }
    const masters = buckets?.find((x) => x.name === "locked-masters");
    const limit = (masters as { file_size_limit?: number | null } | undefined)?.file_size_limit;
    add({
      id: "storage-limit", group: "Stockage", label: "Taille maximale d'un fichier",
      status: "warn",
      detail: limit ? `${Math.round(limit / 1048576)} Mo par fichier sur locked-masters.` : "Plan gratuit Supabase : 50 Mo par fichier (≈ 3 min de WAV 24 bits stéréo).",
      fix: "Pour des masters plus lourds : livrez en FLAC (≈ 2× plus léger) ou passez au plan Pro et augmentez la limite dans Storage › Settings.",
    });
  }

  // --- Paiement (Stripe Connect : chaque studio est payé sur son propre compte)
  const mode = stripeMode();
  add({
    id: "stripe-key", group: "Paiement", label: "Clé secrète Stripe",
    status: mode === "live" ? "ok" : mode === "test" ? "warn" : "error",
    detail:
      mode === "live" ? "Mode réel : les clients paient vraiment."
      : mode === "test" ? "Mode test : aucun vrai paiement (carte 4242 4242 4242 4242)."
      : "Absente : le client ne peut pas régler.",
    fix:
      mode === "live" ? undefined
      : mode === "test" ? "Quand tout est prêt : remplacez STRIPE_SECRET_KEY par la clé sk_live_… (Stripe › Développeurs › Clés API)."
      : "Stripe › Développeurs › Clés API : copiez la clé secrète dans STRIPE_SECRET_KEY (Vercel › Settings › Environment Variables).",
  });
  if (isStripeConfigured()) {
    const pk = stripeConfig.publishableKey;
    const pkOk = /^pk_(test|live)_/.test(pk) && (pk.includes("_live_") ? "live" : "test") === mode;
    add({
      id: "stripe-publishable", group: "Paiement", label: "Clé publiable Stripe",
      status: pkOk ? "ok" : mode === "live" ? "error" : "ok",
      detail: pkOk
        ? "Renseignée."
        : mode === "live"
          ? "Absente (ou d'un autre mode) : les studios ne peuvent pas ouvrir leur compte de paiement."
          : "Facultative en mode test.",
      fix: pkOk || mode !== "live" ? undefined : "Stripe › Développeurs › Clés API : copiez la clé publiable pk_live_… dans STRIPE_PUBLISHABLE_KEY.",
    });
    const connect = await listConnectedAccounts();
    add({
      id: "stripe-connect", group: "Paiement", label: "Stripe Connect (paiement des studios)",
      status: connect.ok ? "ok" : "error",
      detail: connect.ok ? "Activé : chaque studio peut relier son compte." : `Refus de Stripe (code ${connect.status}).`,
      fix: connect.ok ? undefined : "Stripe › Connect › Commencer : activez Connect (comptes Express) et remplissez le profil de la plateforme.",
    });
  }
  const webhookSecret = Boolean(stripeConfig.webhookSecret);
  add({
    id: "stripe-webhook", group: "Paiement", label: "Webhook des paiements",
    status: webhookSecret ? "ok" : "error",
    detail: webhookSecret ? "Renseigné : les paiements signés débloqueront le master." : "Absent : aucun paiement ne pourra débloquer un master.",
    fix: webhookSecret
      ? undefined
      : `Stripe › Développeurs › Webhooks : URL ${origin}/api/webhooks/payment, événements checkout.session.completed et checkout.session.async_payment_succeeded ; copiez le secret dans STRIPE_WEBHOOK_SECRET.`,
  });
  const connectSecret = Boolean(stripeConfig.connectWebhookSecret);
  add({
    id: "stripe-connect-webhook", group: "Paiement", label: "Suivi des comptes studios",
    status: connectSecret ? "ok" : "warn",
    detail: connectSecret
      ? "Renseigné : le statut de chaque studio se met à jour tout seul."
      : "Absent : le statut d'un studio se met à jour quand il ouvre son tableau de bord.",
    fix: connectSecret
      ? undefined
      : `Stripe › Webhooks : ajoutez un webhook « comptes connectés », même URL, événements v2.core.account[configuration.merchant].capability_status_updated et v2.core.account[requirements].updated ; secret dans STRIPE_CONNECT_WEBHOOK_SECRET.`,
  });
  add({
    id: "platform-fee", group: "Paiement", label: "Commission .wave",
    status: "ok",
    detail: `${platformFeePercent()} % de chaque paiement (PLATFORM_FEE_PERCENT). Le reste va au studio, moins les frais Stripe.`,
  });
  const testMode = process.env.PAYMENT_TEST_MODE === "true";
  add({
    id: "payment-test-mode", group: "Paiement", label: "Déblocage sans paiement (mode test)",
    status: testMode && isProd ? "warn" : "ok",
    detail: testMode ? (isProd ? "Activé mais ignoré en production : mettez-le à false." : "Activé sur cet environnement de test.") : "Désactivé.",
  });

  // --- E-mails au client
  const mail = emailConfig();
  add({
    id: "email-provider", group: "E-mails", label: "Envoi des e-mails",
    status: isEmailConfigured() ? "ok" : "warn",
    detail: isEmailConfigured()
      ? `Configuré via ${mail.provider === "smtp" ? `SMTP (${mail.smtpHost})` : mail.provider === "gmail" ? `Gmail (${mail.gmailUser})` : "Resend"} : e-mails au client et alertes au studio.`
      : mail.apiKey || mail.gmailUser || mail.smtpHost
      ? "Adresse d'expédition absente ou invalide : aucun e-mail ne part."
      : "Non configuré : l'application fonctionne, mais ni le client ni le studio ne sont prévenus par e-mail.",
    fix: isEmailConfigured()
      ? undefined
      : "Avec Brevo : SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS et EMAIL_FROM. Ou GMAIL_USER et GMAIL_APP_PASSWORD. Ou, avec un domaine : RESEND_API_KEY et EMAIL_FROM.",
  });
  if (isAdminConfigured && supabaseAdmin) {
    const [{ error: logError }, { error: alertError }, { error: msgError }] = await Promise.all([
      supabaseAdmin.from("client_notifications").select("id").limit(1),
      supabaseAdmin.from("studio_notifications").select("id").limit(1),
      supabaseAdmin.from("project_messages").select("id").limit(1),
    ]);
    const missing = [logError && "client_notifications", alertError && "studio_notifications", msgError && "project_messages"].filter(Boolean);
    add({
      id: "email-log", group: "E-mails", label: "Journal des envois, alertes et messagerie",
      status: missing.length ? "error" : "ok",
      detail: missing.length ? `Table${missing.length > 1 ? "s" : ""} introuvable${missing.length > 1 ? "s" : ""} : ${missing.join(", ")}.` : "Disponible.",
      fix: missing.length ? "Relancez supabase/schema.sql dans le SQL Editor." : undefined,
    });
  }

  // --- Notifications sur téléphone
  {
    const pushOn = isPushConfigured();
    let table = true;
    if (isAdminConfigured && supabaseAdmin) {
      const [a, b] = await Promise.all([
        supabaseAdmin.from("push_subscriptions").select("id").limit(1),
        supabaseAdmin.from("client_push_subscriptions").select("id").limit(1),
      ]);
      table = !a.error && !b.error;
    }
    add({
      id: "push", group: "E-mails", label: "Notifications sur téléphone",
      status: pushOn && table ? "ok" : "warn",
      detail: !pushOn
        ? "Non configurées : les alertes partent seulement par e-mail."
        : table
        ? "Configurées : le studio les active dans « Alertes », le client avec la cloche de sa page d’écoute."
        : "Tables push_subscriptions / client_push_subscriptions introuvables.",
      fix: !pushOn
        ? "Ajoutez NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY et VAPID_SUBJECT (npx web-push generate-vapid-keys)."
        : table
        ? undefined
        : "Relancez supabase/schema.sql dans le SQL Editor.",
    });
  }

  // --- Application
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "";
  const appUrlOk = appUrl.startsWith("https://") && !appUrl.includes("localhost");
  add({
    id: "app-url", group: "Application", label: "Adresse publique",
    status: appUrlOk ? "ok" : isProd ? "error" : "warn",
    detail: appUrlOk ? `${appUrl}` : appUrl ? `${appUrl} (pas une adresse en ligne).` : "Absente.",
    fix: appUrlOk ? undefined : `NEXT_PUBLIC_APP_URL = ${new URL(req.url).origin} (le client revient ici après paiement).`,
  });

  const missingLegal = missingLegalFields();
  add({
    id: "legal", group: "Application", label: "Mentions légales et confidentialité",
    status: missingLegal.length ? "warn" : "ok",
    detail: missingLegal.length
      ? `${missingLegal.length} information${missingLegal.length > 1 ? "s" : ""} de l'éditeur à compléter (nom, SIRET, adresse…).`
      : "Pages /mentions-legales, /confidentialite et /cgu complètes.",
    fix: missingLegal.length ? "Complétez lib/legal.ts (obligatoire avant de vendre)." : undefined,
  });

  const result: DiagnosticResult = { environment: env, checkedAt: new Date().toISOString(), checks };
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}
