"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

/**
 * Présence en direct entre le studio et le client d’un projet (Supabase Realtime « broadcast », sans table) :
 * « en ligne », « écoute la V2 à 1:23 », « écrit une note à 0:42 », « est en train d'écrire… »,
 * et signal instantané quand un message ou une note part (l'autre côté recharge tout de suite).
 * Le canal porte le lien d'écoute secret : seuls le studio et son client le connaissent.
 */

export type LiveRole = "creator" | "client";
export type LiveActivity = "here" | "listening" | "writing-note" | "away";

export interface LivePeer {
  role: LiveRole;
  name: string;
  activity: LiveActivity;
  /** Version écoutée (V1, V2…). */
  version?: string;
  /** Position dans le morceau, en secondes. */
  at?: number;
}

export interface LiveTyping {
  name: string;
  where: "message" | "note";
  at?: number;
}

export type LiveSignal = "message" | "read" | "note" | "paid";

interface Options {
  token: string | null | undefined;
  role: LiveRole;
  name: string;
  enabled: boolean;
  /** Signal reçu de l'autre côté (nouveau message, message lu, nouvelle note). */
  onSignal?: (signal: LiveSignal) => void;
}

const TYPING_TTL = 6000;
const TYPING_EVERY = 2500;
/** Chacun redit « je suis là » toutes les 10 s ; sans nouvelle depuis 25 s, l'autre est parti. */
const HEARTBEAT = 10000;
const PEER_TTL = 25000;

export function useLiveRoom({ token, role, name, enabled, onSignal }: Options) {
  const [peer, setPeer] = useState<LivePeer | null>(null);
  const [typing, setTyping] = useState<LiveTyping | null>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const readyRef = useRef(false);
  const meRef = useRef<LivePeer>({ role, name, activity: "here" });
  const typingTimer = useRef<number | null>(null);
  const lastSeen = useRef(0);
  const lastTypingSent = useRef(0);
  const iAmTyping = useRef(false);
  const onSignalRef = useRef(onSignal);
  onSignalRef.current = onSignal;

  meRef.current.name = name;
  meRef.current.role = role;

  const send = useCallback(
    (event: string, payload: Record<string, unknown>) => {
      const ch = channelRef.current;
      if (!ch || !readyRef.current) return;
      void ch.send({ type: "broadcast", event, payload: { ...payload, role } });
    },
    [role]
  );

  const announce = useCallback(() => send("state", { ...meRef.current }), [send]);

  useEffect(() => {
    if (!enabled || !token || !supabase) return;
    const ch = supabase.channel(`wave:${token}`, { config: { broadcast: { self: false } } });
    channelRef.current = ch;

    ch.on("broadcast", { event: "state" }, ({ payload }) => {
      const p = payload as LivePeer;
      if (!p || p.role === role) return;
      lastSeen.current = Date.now();
      if (p.activity === "away") {
        setPeer(null);
        setTyping(null);
      } else setPeer({ role: p.role, name: p.name, activity: p.activity, version: p.version, at: p.at });
    })
      .on("broadcast", { event: "hello" }, ({ payload }) => {
        if ((payload as { role?: LiveRole })?.role === role) return;
        announce();
      })
      .on("broadcast", { event: "bye" }, ({ payload }) => {
        if ((payload as { role?: LiveRole })?.role === role) return;
        setPeer(null);
        setTyping(null);
      })
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        const p = payload as LiveTyping & { role: LiveRole; on: boolean };
        if (!p || p.role === role) return;
        lastSeen.current = Date.now();
        if (typingTimer.current) window.clearTimeout(typingTimer.current);
        if (p.on) {
          setTyping({ name: p.name, where: p.where, at: p.at });
          typingTimer.current = window.setTimeout(() => setTyping(null), TYPING_TTL);
        } else setTyping(null);
      })
      .on("broadcast", { event: "signal" }, ({ payload }) => {
        const p = payload as { role: LiveRole; signal: LiveSignal };
        if (!p || p.role === role) return;
        if (p.signal === "message") setTyping(null);
        onSignalRef.current?.(p.signal);
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          readyRef.current = true;
          announce();
          send("hello", {});
        }
      });

    const beat = window.setInterval(() => {
      if (document.visibilityState === "visible") announce();
      if (lastSeen.current && Date.now() - lastSeen.current > PEER_TTL) {
        lastSeen.current = 0;
        setPeer(null);
        setTyping(null);
      }
    }, HEARTBEAT);

    // Application en arrière-plan : « absent » ; de retour : présent
    const onVisibility = () => {
      if (document.visibilityState === "hidden") send("state", { ...meRef.current, activity: "away" });
      else {
        announce();
        send("hello", {});
      }
    };
    const onLeave = () => send("bye", {});
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onLeave);

    return () => {
      send("bye", {});
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onLeave);
      window.clearInterval(beat);
      readyRef.current = false;
      channelRef.current = null;
      if (typingTimer.current) window.clearTimeout(typingTimer.current);
      setPeer(null);
      setTyping(null);
      void supabase!.removeChannel(ch);
    };
  }, [enabled, token, role, announce, send]);

  /** Ce que je fais en ce moment (écoute, note en cours…). N'envoie que les changements. */
  const setActivity = useCallback(
    (next: { activity: LiveActivity; version?: string; at?: number }) => {
      const cur = meRef.current;
      const at = next.at === undefined ? undefined : Math.round(next.at);
      if (cur.activity === next.activity && cur.version === next.version && cur.at === at) return;
      meRef.current = { ...cur, activity: next.activity, version: next.version, at };
      announce();
    },
    [announce]
  );

  /** À appeler à chaque frappe : envoie « est en train d'écrire » au plus toutes les 2,5 s. */
  const setTypingState = useCallback(
    (on: boolean, where: "message" | "note" = "message", at?: number) => {
      const now = Date.now();
      if (on) {
        if (iAmTyping.current && now - lastTypingSent.current < TYPING_EVERY) return;
        iAmTyping.current = true;
        lastTypingSent.current = now;
        send("typing", { on: true, where, at, name: meRef.current.name });
      } else if (iAmTyping.current) {
        iAmTyping.current = false;
        send("typing", { on: false, where, name: meRef.current.name });
      }
    },
    [send]
  );

  const signal = useCallback((s: LiveSignal) => send("signal", { signal: s }), [send]);

  return { peer, typing, setActivity, setTyping: setTypingState, signal };
}

/** « V2 · Master Final » → « V2 ». */
export const shortVersion = (v?: string) => (v || "").split(" · ")[0].trim();

export function describePeer(peer: LivePeer | null, typing: LiveTyping | null, fmt: (s: number) => string): string | null {
  if (!peer && !typing) return null;
  const who = typing?.name || peer?.name || "";
  if (typing?.where === "note" || peer?.activity === "writing-note") {
    const at = typing?.at ?? peer?.at;
    return `${who} écrit une note${at !== undefined ? ` à ${fmt(at)}` : ""}…`;
  }
  if (typing?.where === "message") return `${who} est en train d’écrire…`;
  if (peer?.activity === "listening") return `${who} écoute ${peer.version ? `la ${shortVersion(peer.version)}` : "le mix"} en ce moment${peer.at !== undefined ? ` · ${fmt(peer.at)}` : ""}`;
  return `${who} est en ligne`;
}
