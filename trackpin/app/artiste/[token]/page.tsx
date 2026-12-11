"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ChevronRight, Headphones, MessageSquare, Music2 } from "lucide-react";
import { StudioFooter, StudioHeader } from "@/components/StudioBrand";
import { brandStyle, type StudioBrand } from "@/lib/brand";
import { artistStatus, type ArtistSpaceProject, type ArtistStatusTone } from "@/lib/artists";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

interface Space {
  name: string;
  studio: StudioBrand;
  projects: ArtistSpaceProject[];
}

const DEMO_SPACE: Space = {
  name: "Lucas",
  studio: { name: "Studio Lumen", tagline: "Mixage & mastering", contact: "contact@studio-lumen.fr", accent: "#4F46E5" },
  projects: [
    {
      title: "Nuit Blanche — Mix Master V2",
      share_token: "demo",
      created_at: "2026-12-02T10:00:00Z",
      price_cents: 15000,
      currency: "eur",
      is_paid: false,
      has_master: false,
      approved_at: null,
      approved_version: null,
      feedback_sent_version: null,
      versions: 2,
      last_version: "V2 · Corrections",
      last_version_at: "2026-12-10T18:00:00Z",
      open_notes: 1,
      unread_from_studio: 1,
    },
    {
      title: "Sable Rouge — Mix final",
      share_token: "demo",
      created_at: "2026-11-21T10:00:00Z",
      price_cents: 12000,
      currency: "eur",
      is_paid: false,
      has_master: true,
      approved_at: "2026-12-05T10:00:00Z",
      approved_version: "V3 · Final",
      feedback_sent_version: null,
      versions: 3,
      last_version: "V3 · Final",
      last_version_at: "2026-12-04T10:00:00Z",
      open_notes: 0,
      unread_from_studio: 0,
    },
    {
      title: "Lettre à Paris — Démo",
      share_token: "demo",
      created_at: "2026-10-12T10:00:00Z",
      price_cents: 8000,
      currency: "eur",
      is_paid: true,
      has_master: true,
      approved_at: "2026-10-20T10:00:00Z",
      approved_version: "V2",
      feedback_sent_version: null,
      versions: 2,
      last_version: "V2",
      last_version_at: "2026-10-18T10:00:00Z",
      open_notes: 0,
      unread_from_studio: 0,
    },
  ],
};

const TONE: Record<ArtistStatusTone, string> = {
  action: "bg-pop text-jet",
  pay: "bg-amber-100 text-amber-900",
  wait: "bg-alabaster text-ink",
  done: "bg-emerald-100 text-emerald-900",
};

const dateFr = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long" }) : "";

/** Espace d'un artiste : tous ses projets avec le studio, sur un seul lien. */
export default function ArtistSpacePage() {
  const params = useParams<{ token: string }>();
  const token = params?.token || "";
  const demo = !isSupabaseConfigured || token === "demo";
  const [space, setSpace] = useState<Space | null>(demo ? DEMO_SPACE : null);
  const [state, setState] = useState<"loading" | "ready" | "missing">(demo ? "ready" : "loading");

  useEffect(() => {
    if (demo || !supabase) return;
    let alive = true;
    (async () => {
      const { data, error } = await supabase!.rpc("get_artist_space", { p_token: token });
      if (!alive) return;
      if (error || !data) return setState("missing");
      const d = data as { artist: { name: string }; studio: Record<string, string | null> | null; projects: ArtistSpaceProject[] };
      const st = d.studio || {};
      setSpace({
        name: d.artist.name,
        studio: {
          name: st.name || "Studio",
          tagline: st.tagline,
          contact: st.contact,
          accent: st.accent,
          logo_url: st.logo_path ? supabase!.storage.from("studio-logos").getPublicUrl(st.logo_path).data.publicUrl : null,
        },
        projects: d.projects || [],
      });
      setState("ready");
    })();
    return () => {
      alive = false;
    };
  }, [demo, token]);

  if (state === "missing") {
    return (
      <main className="min-h-screen grid place-items-center px-6 text-center">
        <div>
          <h1 className="font-display uppercase text-3xl text-ink">Lien introuvable</h1>
          <p className="mt-2 text-muted">Ce lien n’existe plus. Demandez le nouveau lien de votre espace à votre studio.</p>
        </div>
      </main>
    );
  }
  if (!space) {
    return (
      <div className="min-h-screen grid place-items-center px-6" role="status">
        <p className="text-muted">Chargement de votre espace…</p>
      </div>
    );
  }

  const statuses = space.projects.map((p) => artistStatus(p));
  const toListen = statuses.filter((s) => s.tone === "action").length;
  const toPay = statuses.filter((s) => s.tone === "pay").length;
  const unread = space.projects.reduce((n, p) => n + (p.unread_from_studio || 0), 0);

  return (
    <div className="min-h-screen flex flex-col" style={brandStyle(space.studio.accent)}>
      <a href="#contenu" className="sr-only focus:not-sr-only focus:absolute focus:m-2 focus:p-2 focus:bg-surface focus:rounded">
        Aller au contenu
      </a>
      <StudioHeader studio={space.studio} />
      <main id="contenu" className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 pt-6 sm:pt-10 pb-24">
        <p className="text-sm font-semibold text-brandText">Votre espace avec {space.studio.name}</p>
        <h1 className="mt-1 font-display uppercase text-4xl sm:text-5xl leading-none text-ink break-words">Espace de {space.name}</h1>
        <p className="mt-3 text-muted">Tous vos projets au même endroit. Gardez ce lien : il ne change pas.</p>

        {(toListen > 0 || toPay > 0 || unread > 0) && (
          <ul className="mt-5 flex flex-wrap gap-2" aria-label="En attente de votre part">
            {toListen > 0 && (
              <li className="inline-flex items-center gap-1.5 rounded-full bg-pop text-jet px-3 py-1.5 text-sm font-semibold">
                <Headphones className="w-4 h-4" aria-hidden="true" /> {toListen} à écouter
              </li>
            )}
            {unread > 0 && (
              <li className="inline-flex items-center gap-1.5 rounded-full bg-surface border border-stone text-ink px-3 py-1.5 text-sm font-semibold">
                <MessageSquare className="w-4 h-4" aria-hidden="true" /> {unread} message{unread > 1 ? "s" : ""} du studio
              </li>
            )}
            {toPay > 0 && (
              <li className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 text-amber-900 px-3 py-1.5 text-sm font-semibold">
                {toPay} à régler
              </li>
            )}
          </ul>
        )}

        <h2 className="mt-8 text-sm font-semibold text-muted">
          {space.projects.length} projet{space.projects.length > 1 ? "s" : ""}
        </h2>
        {space.projects.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-dashed border-stoneStrong p-6 text-center text-muted">
            Aucun projet pour l’instant : le studio vous enverra le premier ici.
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {space.projects.map((p, i) => {
              const st = statuses[i];
              return (
                <li key={`${p.share_token}-${i}`}>
                  <Link
                    href={`/share/${p.share_token}`}
                    className="group flex items-center gap-3 rounded-2xl bg-surface border border-stone p-4 hover:border-stoneStrong transition"
                  >
                    <span aria-hidden="true" className="shrink-0 w-11 h-11 rounded-xl bg-brand/15 text-brandText grid place-items-center">
                      <Music2 className="w-5 h-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-ink truncate">{p.title}</span>
                      <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${TONE[st.tone]}`}>{st.label}</span>
                        {p.last_version_at && <span>Mis à jour le {dateFr(p.last_version_at)}</span>}
                        {p.unread_from_studio > 0 && (
                          <span className="inline-flex items-center gap-1 font-semibold text-ink">
                            <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" /> {p.unread_from_studio} nouveau{p.unread_from_studio > 1 ? "x" : ""}
                          </span>
                        )}
                      </span>
                    </span>
                    <ChevronRight className="w-5 h-5 text-muted group-hover:text-ink shrink-0" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </main>
      <StudioFooter studio={space.studio} />
    </div>
  );
}
