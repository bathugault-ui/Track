"use client";

import { isSupabaseConfigured, supabase } from "@/lib/supabase";

/** État des notifications sur cet appareil. */
export type PushState =
  | "loading"
  | "unsupported" // navigateur sans notifications
  | "ios-install" // iPhone / iPad : il faut d'abord ajouter l'app à l'écran d'accueil
  | "denied" // refusées dans les réglages du téléphone
  | "off"
  | "on"
  | "unconfigured"; // le serveur n'a pas encore ses clés

const VAPID = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "";

export const isIOS = () =>
  typeof navigator !== "undefined" &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

export const isStandalone = () =>
  typeof window !== "undefined" &&
  (window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true);

const supported = () =>
  typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

export async function registerServiceWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return null;
  try {
    return await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  } catch {
    return null;
  }
}

export async function getPushState(): Promise<PushState> {
  if (!supported()) return isIOS() && !isStandalone() ? "ios-install" : "unsupported";
  if (isIOS() && !isStandalone()) return "ios-install";
  if (!VAPID) return "unconfigured";
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === "granted" ? "on" : "off";
}

function keyToBytes(base64: string) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function authHeaders() {
  const { data } = await supabase!.auth.getSession();
  return { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token || ""}` };
}

const deviceName = () => {
  const ua = navigator.userAgent;
  const os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Mac/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : "Appareil";
  return `${os}${isStandalone() ? " · app" : ""}`;
};

/** Demande l'autorisation, abonne l'appareil et l'enregistre côté serveur. */
export async function enablePush(): Promise<PushState> {
  if (!isSupabaseConfigured || !supabase) throw new Error("Connectez-vous pour activer les notifications.");
  const reg = (await registerServiceWorker()) || (await navigator.serviceWorker.ready);
  await navigator.serviceWorker.ready;
  const permission = await Notification.requestPermission();
  if (permission === "denied") return "denied";
  if (permission !== "granted") return "off";
  const sub =
    (await reg.pushManager.getSubscription()) ||
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(VAPID) }));
  const res = await fetch("/api/push", {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify({ subscription: sub.toJSON(), device: deviceName() }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "L’activation a échoué. Réessayez.");
  }
  return "on";
}

export async function disablePush(): Promise<PushState> {
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    if (isSupabaseConfigured && supabase) {
      await fetch("/api/push", { method: "DELETE", headers: await authHeaders(), body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => null);
    }
    await sub.unsubscribe().catch(() => null);
  }
  return "off";
}

export async function testPush() {
  const res = await fetch("/api/push", { method: "POST", headers: await authHeaders(), body: JSON.stringify({ test: true }) });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "La notification d’essai n’est pas partie.");
  }
}
