import crypto from "crypto";
import { NextResponse } from "next/server";
import { isAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";

export async function POST(req: Request) {
  const rawBody = await req.text();
  const secret = process.env.LEMONSQUEEZY_WEBHOOK_SECRET;

  if (secret) {
    const signature = req.headers.get("x-signature") || "";
    const digest = crypto
      .createHmac("sha256", secret)
      .update(rawBody)
      .digest("hex");

    if (signature !== digest) {
      return NextResponse.json({ error: "Signature invalide" }, { status: 401 });
    }
  }

  try {
    const payload = JSON.parse(rawBody);
    const eventName = payload?.meta?.event_name;
    const customData = payload?.meta?.custom_data || {};
    const shareToken = customData.share_token;

    if (
      eventName === "order_created" &&
      shareToken &&
      isAdminConfigured &&
      supabaseAdmin
    ) {
      await supabaseAdmin
        .from("projects")
        .update({
          is_paid: true,
          payment_reference: String(payload?.data?.id || "ls_order"),
        })
        .eq("share_token", shareToken);
    }

    return NextResponse.json({ received: true });
  } catch {
    return NextResponse.json({ error: "Payload invalide" }, { status: 400 });
  }
}
