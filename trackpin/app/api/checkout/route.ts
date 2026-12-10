import { NextResponse } from "next/server";
import { isAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";

export async function POST(req: Request) {
  try {
    const { projectId, shareToken } = await req.json();
    const externalCheckout = process.env.NEXT_PUBLIC_LEMONSQUEEZY_CHECKOUT_URL;

    // Si une URL de paiement Lemon Squeezy est configurée, on redirige avec le token en metadata
    if (externalCheckout) {
      const url = new URL(externalCheckout);
      url.searchParams.set("checkout[custom][share_token]", shareToken || "");
      return NextResponse.json({ checkoutUrl: url.toString() });
    }

    // Sinon (Mode Test / Validation directe), on débloque le projet via la clé serveur sécurisée
    if (isAdminConfigured && supabaseAdmin && shareToken) {
      await supabaseAdmin
        .from("projects")
        .update({
          is_paid: true,
          payment_reference: `test_pay_${Date.now()}`,
        })
        .eq("share_token", shareToken);
    }

    return NextResponse.json({
      unlocked: true,
      projectId,
    });
  } catch {
    return NextResponse.json(
      { error: "Erreur lors de l'initialisation du paiement" },
      { status: 500 }
    );
  }
}
