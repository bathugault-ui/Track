"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Archive, ArrowLeft, Check, Copy, ExternalLink, Loader2, Mail, RefreshCw, RotateCcw, Send } from "lucide-react";
import { BrandMark } from "@/components/BrandLogo";
import ThemeToggle from "@/components/ThemeToggle";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { ROUTES, loginUrl } from "@/lib/routes";
import { FEEDBACK_KINDS } from "@/lib/feedback";
import { NUDGES, NUDGES_PER_RUN, pendingNudges, STAGES, STORAGE_KINDS, storageLevel, type AdminApplication, type AdminFeedback, type AdminNudge, type AdminOverview, type AdminStorage, type AdminTester } from "@/lib/adminTypes";
import { inviteMessage, roleLabel, volumeLabel } from "@/lib/betaApply";
import { nudgeEmail } from "@/lib/betaNudgeEmail";

const H = 3600_000;

function since(iso: string | null) {
  if (!iso) return "jamais";
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return "à l’instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `il y a ${h} h`;
  const d = Math.round(h / 24);
  if (d === 1) return "hier";
  if (d < 30) return `il y a ${d} j`;
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

/* ---------- Données de démonstration (aperçu sans compte) ---------- */

function demoOverview(): AdminOverview {
  const at = (hoursAgo: number) => new Date(Date.now() - hoursAgo * H).toISOString();
  const t = (o: Partial<AdminTester> & Pick<AdminTester, "id" | "email" | "stage">): AdminTester => ({
    created_at: at(72),
    last_sign_in_at: at(5),
    beta: true,
    studio_name: "",
    is_admin: false,
    projects: 0,
    versions: 0,
    client_opens: 0,
    client_notes: 0,
    client_messages: 0,
    studio_replies: 0,
    approved: 0,
    paid: 0,
    last_activity: at(5),
    nudge: null,
    ...o,
  });
  return {
    generated_at: new Date().toISOString(),
    feedback_ready: true,
    storage: {
      limit_bytes: 1024 ** 3,
      used_bytes: 391 * 1024 ** 2,
      by_kind: [
        { kind: "mixes", bytes: 232 * 1024 ** 2, files: 9 },
        { kind: "masters", bytes: 111 * 1024 ** 2, files: 5 },
        { kind: "ecoutes", bytes: 47 * 1024 ** 2, files: 9 },
        { kind: "vocal", bytes: 1024 ** 2, files: 5 },
      ],
      by_user: [
        { user_id: "0", bytes: 268 * 1024 ** 2, files: 17 },
        { user_id: "1", bytes: 98 * 1024 ** 2, files: 8 },
        { user_id: "2", bytes: 25 * 1024 ** 2, files: 3 },
      ],
    },
    testers: [
      t({ id: "1", email: "lea.mix@exemple.fr", studio_name: "Studio Lumen", stage: "valide", projects: 3, versions: 7, client_opens: 14, client_notes: 9, client_messages: 4, studio_replies: 11, approved: 2, paid: 1, last_activity: at(1), created_at: at(120) }),
      t({ id: "2", email: "karim.beats@exemple.fr", studio_name: "KB Prod", stage: "retours", projects: 2, versions: 3, client_opens: 5, client_notes: 6, studio_replies: 3, last_activity: at(6), created_at: at(96) }),
      t({ id: "3", email: "nina.son@exemple.fr", stage: "client", projects: 1, versions: 1, client_opens: 2, last_activity: at(30), created_at: at(80) }),
      t({ id: "4", email: "theo.studio@exemple.fr", studio_name: "Théo Rec", stage: "projet", projects: 1, versions: 1, last_activity: at(100), created_at: at(110), nudge: "sans-client" }),
      t({ id: "5", email: "maxime.ing@exemple.fr", stage: "inscrit", last_activity: at(70), created_at: at(70), last_sign_in_at: at(70), nudge: "sans-projet" }),
      t({ id: "6", email: "sarah.voc@exemple.fr", stage: "retours", projects: 1, versions: 2, client_opens: 3, client_notes: 2, last_activity: at(200), created_at: at(260), nudge: "inactif" }),
      t({ id: "0", email: "vous@exemple.fr", studio_name: "Votre studio", is_admin: true, stage: "valide", projects: 9, versions: 14, client_opens: 30, client_notes: 12, approved: 3, paid: 2, beta: false, last_activity: at(0.2), created_at: at(900) }),
    ],
    invite_url: "https://trackpin-seven.vercel.app/installer/exemple",
    nudges: {
      ready: true,
      enabled: false,
      log: [{ user_id: "4", kind: "sans-projet", status: "sent", error: null, sent_at: at(60) }],
    },
    applications_ready: true,
    applications: [
      { id: "a1", created_at: at(1), name: "Yanis Prod", email: "yanis.prod@exemple.fr", role: "beatmaker", handle: "@yanisprod", volume: "4-10", current_tool: "Vocaux WhatsApp", message: "Mes clients m’envoient des vocaux de 5 min, je perds tout.", status: "new", invited_at: null, joined: false, source: "client" },
      { id: "a2", created_at: at(6), name: "Sarah Mix", email: "sarah.mix@exemple.fr", role: "inge", handle: "https://instagram.com/sarahmix", volume: "10+", current_tool: "Messages (Insta, SMS…)", message: "", status: "new", invited_at: null, joined: false },
      { id: "a3", created_at: at(30), name: "DJ Malik", email: "malik@exemple.fr", role: "les-deux", handle: "", volume: "1-3", current_tool: "E-mail", message: "", status: "invited", invited_at: at(26), joined: true },
      { id: "a4", created_at: at(80), name: "Tom", email: "tom@exemple.fr", role: "artiste", handle: "", volume: "", current_tool: "", message: "Je suis rappeur, pas ingé.", status: "archived", invited_at: null, joined: false },
    ],
    feedback: [
      {
        id: "f1", user_id: "2", email: "karim.beats@exemple.fr", kind: "bug", status: "new", created_at: at(2), page: "/dashboard",
        message: "Sur iPhone, quand j’enregistre une note vocale longue, la barre de temps sort de l’écran.",
        context: { appareil: "mobile", écran: "390×844", vue: "projet", projet: "Freestyle 3" }, screenshot_url: null,
      },
      {
        id: "f2", user_id: "1", email: "lea.mix@exemple.fr", kind: "idea", status: "new", created_at: at(20), page: "/dashboard",
        message: "Ce serait top de pouvoir comparer la V2 et la V3 au même endroit du morceau, en un clic.",
        context: { appareil: "ordinateur", écran: "1440×900", vue: "projet", projet: "Nuit Blanche" }, screenshot_url: null,
      },
      {
        id: "f3", user_id: "1", email: "lea.mix@exemple.fr", kind: "love", status: "done", created_at: at(50), page: "/dashboard",
        message: "Mon client a adoré pouvoir laisser ses notes en vocal. Fini les WhatsApp de 3 minutes !",
        context: { appareil: "mobile", vue: "tableau de bord" }, screenshot_url: null,
      },
    ],
  };
}

/* ---------- Jauge de stockage ---------- */

const mo = (bytes: number) =>
  bytes >= 1024 ** 3
    ? `${(bytes / 1024 ** 3).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} Go`
    : `${(bytes / 1024 ** 2).toLocaleString("fr-FR", { maximumFractionDigits: bytes < 10 * 1024 ** 2 ? 1 : 0 })} Mo`;

function StorageGauge({ storage, testers }: { storage: AdminStorage; testers: AdminTester[] }) {
  const pct = storage.limit_bytes ? Math.min(100, (storage.used_bytes / storage.limit_bytes) * 100) : 0;
  const level = storageLevel(storage.used_bytes, storage.limit_bytes);
  const left = Math.max(0, storage.limit_bytes - storage.used_bytes);
  const bar = level === "full" ? "bg-vermilionDeep" : level === "warn" ? "bg-amber-500" : "bg-emerald-600";
  const who = (id: string | null) => {
    const t = testers.find((x) => x.id === id);
    if (!t) return "Fichiers sans studio";
    return `${t.studio_name || t.email}${t.is_admin ? " (vous)" : ""}`;
  };
  return (
    <section aria-labelledby="storage-title" className="mt-8">
      <h2 id="storage-title" className="text-sm font-bold uppercase tracking-wide text-muted">
        Stockage des fichiers
      </h2>
      <div className="mt-3 rounded-2xl border border-stone bg-surface p-4">
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-display text-3xl leading-none">{mo(storage.used_bytes)}</span>
          <span className="text-sm text-muted">sur {mo(storage.limit_bytes)} · {Math.round(pct)} % · reste {mo(left)}</span>
        </p>
        <div
          role="meter"
          aria-label="Stockage utilisé"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(pct)}
          aria-valuetext={`${mo(storage.used_bytes)} sur ${mo(storage.limit_bytes)}`}
          className="mt-3 h-3 rounded-full bg-stone overflow-hidden"
        >
          <div data-storage-bar="" className={`h-full rounded-full ${bar}`} style={{ width: `${Math.max(pct, 1)}%` }} />
        </div>
        {level !== "ok" && (
          <p role="status" className={`mt-3 px-3 py-2 rounded-xl text-sm font-semibold ${level === "full" ? "bg-orange-50 text-vermilionInk border border-orange-200" : "bg-amber-50 text-amber-900 border border-amber-200"}`}>
            {level === "full"
              ? "Presque plein : les prochains dépôts vont échouer. Supprimez des projets ou d’anciennes versions, ou passez à Supabase Pro (100 Go)."
              : "Plus de 70 % utilisés : pensez à faire le ménage ou à prévoir Supabase Pro (100 Go)."}
          </p>
        )}
        <p className="mt-3 text-sm text-muted">Partagé par tous les studios. Un projet supprimé ou une version supprimée libère sa place aussitôt.</p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <h3 className="text-sm font-semibold">Par type de fichier</h3>
            <ul className="mt-2 space-y-1.5 text-sm">
              {storage.by_kind.map((k) => (
                <li key={k.kind} className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate">{STORAGE_KINDS[k.kind]}</span>
                  <span className="shrink-0 font-mono tabular-nums">{mo(k.bytes)}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-semibold">Par studio</h3>
            <ul className="mt-2 space-y-2 text-sm">
              {storage.by_user.map((u) => {
                const share = storage.used_bytes ? (u.bytes / storage.used_bytes) * 100 : 0;
                return (
                  <li key={u.user_id || "none"}>
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate">{who(u.user_id)}</span>
                      <span className="shrink-0 font-mono tabular-nums">
                        {mo(u.bytes)} <span className="text-muted">· {u.files} fichier{u.files > 1 ? "s" : ""}</span>
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-stone overflow-hidden" aria-hidden="true">
                      <div className="h-full rounded-full bg-ink" style={{ width: `${Math.max(share, 1)}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- Page ---------- */

type Tab = "candidatures" | "testeurs" | "avis";

type Load = { state: "loading" } | { state: "login" } | { state: "denied" } | { state: "error"; message: string } | { state: "ready"; data: AdminOverview };

export default function AdminPage() {
  const demo = !isSupabaseConfigured;
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [tab, setTab] = useState<Tab>("testeurs");
  const [filter, setFilter] = useState<"tous" | "relancer" | "actifs">("tous");
  const [fbFilter, setFbFilter] = useState<"new" | "all">("new");
  const [refreshing, setRefreshing] = useState(false);

  const token = useCallback(async () => (supabase ? (await supabase.auth.getSession()).data.session?.access_token ?? null : null), []);

  const fetchData = useCallback(async () => {
    if (demo) {
      setLoad((prev) => (prev.state === "ready" ? prev : { state: "ready", data: demoOverview() }));
      return;
    }
    const tk = await token();
    if (!tk) return setLoad({ state: "login" });
    try {
      const res = await fetch("/api/admin/overview", { headers: { Authorization: `Bearer ${tk}` }, cache: "no-store" });
      if (res.status === 401) return setLoad({ state: "login" });
      if (res.status === 403) return setLoad({ state: "denied" });
      const body = await res.json();
      if (!res.ok) return setLoad({ state: "error", message: body.error || "Chargement impossible." });
      setLoad({ state: "ready", data: body as AdminOverview });
    } catch {
      setLoad({ state: "error", message: "Connexion impossible. Réessayez." });
    }
  }, [demo, token]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const refresh = async () => {
    setRefreshing(true);
    await fetchData();
    setRefreshing(false);
  };

  const setStatus = async (f: AdminFeedback, status: "new" | "done") => {
    if (load.state !== "ready") return;
    const prev = load.data;
    setLoad({ state: "ready", data: { ...prev, feedback: prev.feedback.map((x) => (x.id === f.id ? { ...x, status } : x)) } });
    if (demo) return;
    const tk = await token();
    const res = await fetch("/api/admin/feedback", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tk}` },
      body: JSON.stringify({ id: f.id, status }),
    }).catch(() => null);
    if (!res?.ok) setLoad({ state: "ready", data: prev });
  };

  const setAppStatus = async (a: AdminApplication, status: AdminApplication["status"]) => {
    if (load.state !== "ready") return;
    const prev = load.data;
    const invited_at = status === "invited" ? new Date().toISOString() : null;
    setLoad({ state: "ready", data: { ...prev, applications: (prev.applications || []).map((x) => (x.id === a.id ? { ...x, status, invited_at } : x)) } });
    if (demo) return;
    const tk = await token();
    const res = await fetch("/api/admin/applications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tk}` },
      body: JSON.stringify({ id: a.id, status }),
    }).catch(() => null);
    if (!res?.ok) setLoad({ state: "ready", data: prev });
  };

  type NudgeResult = { ok: true; text: string } | { ok: false; text: string };
  const setNudges = (fn: (n: NonNullable<AdminOverview["nudges"]>) => NonNullable<AdminOverview["nudges"]>) =>
    setLoad((cur) => (cur.state === "ready" && cur.data.nudges ? { state: "ready", data: { ...cur.data, nudges: fn(cur.data.nudges) } } : cur));

  const toggleNudges = async (enabled: boolean): Promise<NudgeResult> => {
    setNudges((n) => ({ ...n, enabled }));
    if (demo) return { ok: true, text: enabled ? "Relances activées." : "Relances coupées." };
    const tk = await token();
    const res = await fetch("/api/admin/nudges", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tk}` },
      body: JSON.stringify({ enabled }),
    }).catch(() => null);
    if (!res?.ok) {
      setNudges((n) => ({ ...n, enabled: !enabled }));
      return { ok: false, text: "Réglage impossible. Réessayez." };
    }
    return { ok: true, text: enabled ? "Relances activées : prochain passage vers 18 h." : "Relances coupées." };
  };

  const runNudgesNow = async (): Promise<NudgeResult> => {
    if (load.state !== "ready") return { ok: false, text: "Rechargez la page." };
    if (demo) {
      await new Promise((r) => setTimeout(r, 900));
      const todo = pendingNudges(load.data.testers, load.data.nudges?.log || []).slice(0, NUDGES_PER_RUN);
      const now = new Date().toISOString();
      setNudges((n) => ({ ...n, log: [...todo.map((t) => ({ user_id: t.id, kind: t.nudge, status: "sent" as const, error: null, sent_at: now })), ...n.log] }));
      return { ok: true, text: `${todo.length} relance${todo.length > 1 ? "s" : ""} envoyée${todo.length > 1 ? "s" : ""}.` };
    }
    const tk = await token();
    const res = await fetch("/api/admin/nudges", { method: "POST", headers: { Authorization: `Bearer ${tk}` } }).catch(() => null);
    const body = (await res?.json().catch(() => ({}))) as { sent?: number; failed?: number; errors?: string[]; error?: string } | undefined;
    await fetchData();
    if (!res?.ok || !body) return { ok: false, text: body?.error || "Envoi impossible. Réessayez." };
    const sent = body.sent || 0;
    if (body.failed) return { ok: false, text: `${sent} envoyée${sent > 1 ? "s" : ""}, ${body.failed} en échec : ${body.errors?.[0] || "erreur"}` };
    return { ok: true, text: sent ? `${sent} relance${sent > 1 ? "s" : ""} envoyée${sent > 1 ? "s" : ""}.` : "Personne à relancer pour l’instant." };
  };

  const sendInvite = async (a: AdminApplication): Promise<{ ok: true } | { ok: false; error: string }> => {
    if (load.state !== "ready") return { ok: false, error: "Rechargez la page." };
    let invited_at = new Date().toISOString();
    if (demo) {
      await new Promise((r) => setTimeout(r, 900));
    } else {
      const tk = await token();
      const res = await fetch("/api/admin/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${tk}` },
        body: JSON.stringify({ id: a.id }),
      }).catch(() => null);
      if (!res) return { ok: false, error: "Connexion impossible. Réessayez." };
      const body = (await res.json().catch(() => ({}))) as { error?: string; invited_at?: string };
      if (!res.ok) return { ok: false, error: body.error || "Envoi impossible." };
      invited_at = body.invited_at || invited_at;
    }
    setLoad((cur) =>
      cur.state === "ready"
        ? { state: "ready", data: { ...cur.data, applications: (cur.data.applications || []).map((x) => (x.id === a.id ? { ...x, status: "invited", invited_at } : x)) } }
        : cur,
    );
    return { ok: true };
  };

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="border-b border-stone bg-canvas/90 backdrop-blur md:sticky md:top-0 z-30">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center gap-3">
          <Link
            href={ROUTES.dashboard}
            aria-label="Retour au studio"
            className="inline-flex items-center justify-center w-11 h-11 -ml-2 rounded-full text-muted hover:text-ink hover:bg-alabaster"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </Link>
          <BrandMark size={32} />
          <div className="leading-tight min-w-0">
            <h1 className="font-display text-2xl leading-none">Suivi bêta</h1>
            <p className="text-xs text-muted truncate">{demo ? "Exemple de démonstration" : "Visible par vous seul"}</p>
          </div>
          <div className="ml-auto flex items-center gap-1">
            {load.state === "ready" && (
              <button
                type="button"
                onClick={refresh}
                aria-label="Actualiser"
                className="inline-flex items-center justify-center w-11 h-11 rounded-full text-muted hover:text-ink hover:bg-alabaster"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} aria-hidden="true" />
              </button>
            )}
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main id="contenu" className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
        {load.state === "loading" && <p className="text-muted">Chargement…</p>}
        {load.state === "login" && (
          <p className="text-base">
            Connectez-vous pour voir le suivi.{" "}
            <Link href={loginUrl("/admin")} className="font-semibold underline underline-offset-2">
              Se connecter
            </Link>
          </p>
        )}
        {load.state === "denied" && <p className="text-base">Cette page est réservée au propriétaire de .wave.</p>}
        {load.state === "error" && (
          <p role="alert" className="text-base text-vermilionInk font-semibold">
            {load.message}
          </p>
        )}
        {load.state === "ready" && (
          <Overview
            data={load.data}
            tab={tab}
            setTab={setTab}
            filter={filter}
            setFilter={setFilter}
            fbFilter={fbFilter}
            setFbFilter={setFbFilter}
            onStatus={setStatus}
            onAppStatus={setAppStatus}
            onSendInvite={sendInvite}
            onToggleNudges={toggleNudges}
            onRunNudges={runNudgesNow}
          />
        )}
      </main>
    </div>
  );
}

function Overview({
  data,
  tab,
  setTab,
  filter,
  setFilter,
  fbFilter,
  setFbFilter,
  onStatus,
  onAppStatus,
  onSendInvite,
  onToggleNudges,
  onRunNudges,
}: {
  data: AdminOverview;
  tab: Tab;
  setTab: (t: Tab) => void;
  filter: "tous" | "relancer" | "actifs";
  setFilter: (f: "tous" | "relancer" | "actifs") => void;
  fbFilter: "new" | "all";
  setFbFilter: (f: "new" | "all") => void;
  onStatus: (f: AdminFeedback, s: "new" | "done") => void;
  onAppStatus: (a: AdminApplication, s: AdminApplication["status"]) => void;
  onSendInvite: SendInvite;
  onToggleNudges: (enabled: boolean) => Promise<{ ok: boolean; text: string }>;
  onRunNudges: () => Promise<{ ok: boolean; text: string }>;
}) {
  const apps = data.applications || [];
  const newApps = apps.filter((a) => a.status === "new").length;
  const testers = data.testers.filter((t) => !t.is_admin);
  const me = data.testers.filter((t) => t.is_admin);
  const order = STAGES.map((s) => s.id);
  const reached = (stage: AdminTester["stage"]) => testers.filter((t) => order.indexOf(t.stage) >= order.indexOf(stage)).length;
  const active7 = testers.filter((t) => t.last_activity && Date.now() - new Date(t.last_activity).getTime() < 7 * 24 * H).length;
  const toNudge = testers.filter((t) => t.nudge).length;
  const newFb = data.feedback.filter((f) => f.status === "new").length;

  const list = useMemo(() => {
    const base = filter === "relancer" ? testers.filter((t) => t.nudge) : filter === "actifs" ? testers.filter((t) => t.last_activity && Date.now() - new Date(t.last_activity).getTime() < 7 * 24 * H) : testers;
    return [...base, ...(filter === "tous" ? me : [])];
  }, [filter, testers, me]);

  const fbList = fbFilter === "new" ? data.feedback.filter((f) => f.status === "new") : data.feedback;

  return (
    <>
      <section aria-labelledby="funnel-title">
        <h2 id="funnel-title" className="text-sm font-bold uppercase tracking-wide text-muted">
          Parcours des testeurs
        </h2>
        <ol className="mt-3 grid grid-cols-2 sm:grid-cols-5 gap-2">
          {STAGES.map((s, i) => {
            const n = reached(s.id);
            const pct = testers.length ? Math.round((n / testers.length) * 100) : 0;
            return (
              <li key={s.id} className={`rounded-2xl border border-stone bg-surface p-3 ${i === 0 ? "col-span-2 sm:col-span-1" : ""}`}>
                <p className="font-display text-3xl leading-none">{n}</p>
                <p className="mt-1 text-sm font-semibold leading-snug">{s.label}</p>
                {i > 0 && (
                  <div className="mt-2 h-1.5 rounded-full bg-stone overflow-hidden" aria-hidden="true">
                    <div className="h-full rounded-full bg-ink" style={{ width: `${pct}%` }} />
                  </div>
                )}
                {i > 0 && <p className="mt-1 text-xs text-muted">{pct} % des inscrits</p>}
              </li>
            );
          })}
        </ol>
        <p className="mt-3 text-sm text-muted">
          {active7} actif{active7 > 1 ? "s" : ""} ces 7 derniers jours · {toNudge} à relancer · votre compte n’est pas compté
        </p>
      </section>

      {data.storage && <StorageGauge storage={data.storage} testers={data.testers} />}

      <div role="tablist" aria-label="Sections" className="mt-8 flex gap-1 rounded-full border border-stone bg-surface p-1 w-full sm:w-auto sm:inline-flex">
        {(
          [
            ["candidatures", `Candidatures${newApps ? ` (${newApps})` : ""}`],
            ["testeurs", `Testeurs (${testers.length})`],
            ["avis", `Avis${newFb ? ` (${newFb})` : ""}`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            role="tab"
            type="button"
            id={`tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`panel-${id}`}
            onClick={() => setTab(id)}
            className={`flex-1 sm:flex-none min-h-[44px] px-3 sm:px-4 rounded-full text-sm font-semibold whitespace-nowrap transition ${tab === id ? "bg-ink text-onInk" : "text-muted hover:text-ink"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "candidatures" ? (
        <Applications apps={apps} ready={data.applications_ready !== false} inviteUrl={data.invite_url || null} onStatus={onAppStatus} onSend={onSendInvite} />
      ) : tab === "testeurs" ? (
        <section id="panel-testeurs" role="tabpanel" aria-labelledby="tab-testeurs" className="mt-4">
          {data.nudges && <AutoNudges nudges={data.nudges} testers={testers} onToggle={onToggleNudges} onRun={onRunNudges} />}
          <div role="group" aria-label="Filtrer les testeurs" className="mt-4 flex flex-wrap gap-2">
            {(
              [
                ["tous", "Tous"],
                ["relancer", `À relancer (${toNudge})`],
                ["actifs", `Actifs 7 j (${active7})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={filter === id}
                onClick={() => setFilter(id)}
                className={`min-h-[40px] px-3.5 rounded-full border text-sm font-semibold ${filter === id ? "border-ink bg-ink text-onInk" : "border-stone text-ink hover:border-stoneStrong"}`}
              >
                {label}
              </button>
            ))}
          </div>
          {list.length === 0 ? (
            <p className="mt-4 text-muted">{filter === "relancer" ? "Personne à relancer pour l’instant." : "Aucun testeur pour l’instant : partagez votre lien d’invitation."}</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {list.map((t) => (
                <TesterCard key={t.id} t={t} sent={(data.nudges?.log || []).find((n) => n.user_id === t.id && n.status === "sent")} />
              ))}
            </ul>
          )}
        </section>
      ) : (
        <section id="panel-avis" role="tabpanel" aria-labelledby="tab-avis" className="mt-4">
          {!data.feedback_ready && <p className="text-sm text-vermilionInk font-semibold">La table des avis n’existe pas encore dans la base.</p>}
          <div role="group" aria-label="Filtrer les avis" className="flex gap-2">
            {(
              [
                ["new", `À traiter (${newFb})`],
                ["all", `Tous (${data.feedback.length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={fbFilter === id}
                onClick={() => setFbFilter(id)}
                className={`min-h-[40px] px-3.5 rounded-full border text-sm font-semibold ${fbFilter === id ? "border-ink bg-ink text-onInk" : "border-stone text-ink hover:border-stoneStrong"}`}
              >
                {label}
              </button>
            ))}
          </div>
          {fbList.length === 0 ? (
            <p className="mt-4 text-muted">{fbFilter === "new" ? "Tout est traité 🎉" : "Aucun avis pour l’instant."}</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {fbList.map((f) => (
                <FeedbackCard key={f.id} f={f} onStatus={onStatus} />
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  );
}

/* ---------- Candidatures (/testeur) ---------- */

type SendInvite = (a: AdminApplication) => Promise<{ ok: true } | { ok: false; error: string }>;

function Applications({
  apps,
  ready,
  inviteUrl,
  onStatus,
  onSend,
}: {
  apps: AdminApplication[];
  ready: boolean;
  inviteUrl: string | null;
  onStatus: (a: AdminApplication, s: AdminApplication["status"]) => void;
  onSend: SendInvite;
}) {
  const [filter, setFilter] = useState<AdminApplication["status"]>("new");
  const [copied, setCopied] = useState<string | null>(null);
  const [sending, setSending] = useState<Record<string, "sending" | "sent" | { error: string }>>({});

  const send = async (a: AdminApplication) => {
    setSending((s) => ({ ...s, [a.id]: "sending" }));
    const r = await onSend(a);
    setSending((s) => ({ ...s, [a.id]: r.ok ? "sent" : { error: r.error } }));
  };
  const count = (s: AdminApplication["status"]) => apps.filter((a) => a.status === s).length;
  const list = apps.filter((a) => a.status === filter);
  const formUrl =
    typeof window !== "undefined" && /^https?:$/.test(window.location.protocol) ? `${window.location.origin}/testeur` : "https://trackpin-seven.vercel.app/testeur";

  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied((c) => (c === key ? null : c)), 2000);
    } catch {
      /* presse-papiers indisponible */
    }
  };

  return (
    <section id="panel-candidatures" role="tabpanel" aria-labelledby="tab-candidatures" className="mt-4">
      {!ready && <p className="text-sm text-vermilionInk font-semibold">La table des candidatures n’existe pas encore dans la base.</p>}
      <div className="flex flex-wrap items-center gap-2 p-3 rounded-2xl border border-stone bg-surface">
        <p className="min-w-0 flex-1 text-sm">
          <span className="font-semibold">Page à partager :</span> <span className="text-muted break-all">{formUrl}</span>
        </p>
        <button
          type="button"
          onClick={() => copy("form", formUrl)}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full border border-stone text-sm font-semibold hover:border-stoneStrong"
        >
          {copied === "form" ? <Check className="w-4 h-4" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />}
          {copied === "form" ? "Copié" : "Copier"}
        </button>
      </div>

      <div role="group" aria-label="Filtrer les candidatures" className="mt-4 flex flex-wrap gap-2">
        {(
          [
            ["new", `À traiter (${count("new")})`],
            ["invited", `Invitées (${count("invited")})`],
            ["archived", `Archivées (${count("archived")})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={filter === id}
            onClick={() => setFilter(id)}
            className={`min-h-[40px] px-3.5 rounded-full border text-sm font-semibold ${filter === id ? "border-ink bg-ink text-onInk" : "border-stone text-ink hover:border-stoneStrong"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <p className="mt-4 text-muted">{filter === "new" ? "Aucune nouvelle candidature. Partagez la page /testeur !" : "Rien ici pour l’instant."}</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {list.map((a) => {
            const msg = inviteUrl ? inviteMessage(a.name, inviteUrl) : null;
            const st = sending[a.id];
            const mailto = msg ? `mailto:${a.email}?subject=${encodeURIComponent(msg.subject)}&body=${encodeURIComponent(msg.body)}` : `mailto:${a.email}`;
            const handleUrl = /^https?:\/\//i.test(a.handle)
              ? a.handle
              : /^@?[A-Za-z0-9._]{2,30}$/.test(a.handle)
              ? `https://instagram.com/${a.handle.replace(/^@/, "")}`
              : null;
            const details = [roleLabel(a.role), a.volume && `${volumeLabel(a.volume)} projets/mois`, a.current_tool && `retours : ${a.current_tool}`].filter(Boolean).join(" · ");
            return (
              <li key={a.id} className="rounded-2xl border border-stone bg-surface p-4" data-application>
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <p className="font-semibold text-base">{a.name}</p>
                  <p className="text-xs text-muted">{since(a.created_at)}</p>
                  {a.joined && <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-700 text-white">Inscrit</span>}
                  {a.source === "client" && <span className="text-xs font-bold px-2 py-0.5 rounded-full border border-stoneStrong text-ink">Via une page client</span>}
                </div>
                <p className="mt-0.5 text-sm text-muted">{details}</p>
                <p className="mt-1 text-sm break-all">
                  {a.email}
                  {a.handle && (
                    <>
                      {" · "}
                      {handleUrl ? (
                        <a href={handleUrl} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2">
                          {a.handle}
                        </a>
                      ) : (
                        a.handle
                      )}
                    </>
                  )}
                </p>
                {a.message && <p className="mt-2 text-sm text-ink border-l-2 border-stoneStrong pl-3">{a.message}</p>}
                {a.status === "invited" && a.invited_at && <p className="mt-2 text-xs text-muted">Invité {since(a.invited_at)}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  {inviteUrl && (
                    <button
                      type="button"
                      onClick={() => void send(a)}
                      disabled={st === "sending"}
                      data-send-invite
                      className={`inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full text-sm font-semibold disabled:opacity-70 ${
                        a.status === "invited" ? "border border-stone hover:border-stoneStrong" : "bg-ink text-onInk hover:bg-ink/90"
                      }`}
                    >
                      {st === "sending" ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      ) : st === "sent" ? (
                        <Check className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Send className="w-4 h-4" aria-hidden="true" />
                      )}
                      {st === "sending" ? "Envoi…" : st === "sent" ? "Invitation envoyée" : a.status === "invited" ? "Renvoyer l’invitation" : "Envoyer l’invitation"}
                    </button>
                  )}
                  {msg && (
                    <button
                      type="button"
                      onClick={() => {
                        void copy(a.id, msg.body);
                        if (a.status === "new") onStatus(a, "invited");
                      }}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full border border-stone text-sm font-semibold hover:border-stoneStrong"
                    >
                      {copied === a.id ? <Check className="w-4 h-4" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />}
                      {copied === a.id ? "Message copié" : "Copier le message (DM)"}
                    </button>
                  )}
                  {a.status === "new" ? (
                    <button
                      type="button"
                      onClick={() => onStatus(a, "archived")}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full border border-stone text-sm font-semibold text-muted hover:text-ink"
                    >
                      <Archive className="w-4 h-4" aria-hidden="true" /> Archiver
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onStatus(a, "new")}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full border border-stone text-sm font-semibold text-muted hover:text-ink"
                    >
                      <RotateCcw className="w-4 h-4" aria-hidden="true" /> Remettre à traiter
                    </button>
                  )}
                </div>
                <p aria-live="polite" className="text-sm">
                  {st === "sent" && <span className="mt-2 block text-muted">E-mail envoyé à {a.email} depuis .wave.</span>}
                  {st && typeof st === "object" && (
                    <span className="mt-2 block text-vermilionInk font-semibold">
                      {st.error}{" "}
                      <a href={mailto} onClick={() => a.status === "new" && onStatus(a, "invited")} className="underline underline-offset-2">
                        Ouvrir dans mon app Mail
                      </a>
                    </span>
                  )}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <span className={n ? "text-ink" : "text-muted"}>
      <strong className="font-semibold">{n}</strong> {label}
    </span>
  );
}

const NUDGE_SHORT: Record<string, string> = { "sans-projet": "Pas de projet", "sans-client": "Lien pas envoyé", inactif: "Inactif 7 j", stop: "Ne veut plus de rappels" };

function AutoNudges({
  nudges,
  testers,
  onToggle,
  onRun,
}: {
  nudges: NonNullable<AdminOverview["nudges"]>;
  testers: AdminTester[];
  onToggle: (enabled: boolean) => Promise<{ ok: boolean; text: string }>;
  onRun: () => Promise<{ ok: boolean; text: string }>;
}) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const pending = pendingNudges(testers, nudges.log);
  const emailOf = new Map(testers.map((t) => [t.id, t.email]));
  const done = nudges.log;
  const demoStop = "https://trackpin-seven.vercel.app/api/beta-nudges/stop?…";
  const appUrl = typeof window !== "undefined" && /^https?:$/.test(window.location.protocol) ? window.location.origin : "https://trackpin-seven.vercel.app";

  const act = async (fn: () => Promise<{ ok: boolean; text: string }>) => {
    setBusy(true);
    setResult(null);
    setResult(await fn());
    setBusy(false);
  };

  return (
    <div className="rounded-2xl border border-stone bg-surface p-4" data-auto-nudges>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 id="nudges-title" className="text-base font-bold">Relances automatiques</h2>
          <p className="mt-0.5 text-sm text-muted">
            Chaque jour vers 18 h, .wave écrit aux testeurs bloqués. Une seule relance par étape, jamais à vous, et un lien pour ne plus en recevoir.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={nudges.enabled}
          aria-labelledby="nudges-title"
          disabled={!nudges.ready || busy}
          onClick={() => void act(() => onToggle(!nudges.enabled))}
          className={`relative shrink-0 w-14 h-8 rounded-full transition disabled:opacity-50 ${nudges.enabled ? "bg-emeraldDeep" : "bg-stoneStrong"}`}
        >
          <span aria-hidden="true" className={`absolute top-1 left-1 w-6 h-6 rounded-full bg-white shadow transition-transform ${nudges.enabled ? "translate-x-6" : ""}`} />
        </button>
      </div>
      {!nudges.ready && <p className="mt-2 text-sm font-semibold text-vermilionInk">La table des relances n’existe pas encore dans la base.</p>}
      <p className={`mt-2 text-sm font-semibold ${nudges.enabled ? "text-emeraldDeep" : "text-muted"}`}>{nudges.enabled ? "Activées" : "Coupées : rien ne part tout seul"}</p>

      <h3 className="mt-4 text-sm font-bold">
        {pending.length ? `${pending.length} relance${pending.length > 1 ? "s" : ""} en attente` : "Personne à relancer pour l’instant"}
      </h3>
      {pending.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {pending.map((t) => {
            const mail = nudgeEmail(t.nudge, appUrl, demoStop);
            const open = preview === t.id;
            return (
              <li key={t.id} className="rounded-xl bg-canvas px-3 py-2">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">{t.email}</span>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800">{NUDGE_SHORT[t.nudge]}</span>
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setPreview(open ? null : t.id)}
                    className="min-h-[36px] px-2 text-sm font-semibold underline underline-offset-2"
                  >
                    {open ? "Masquer" : "Voir l’e-mail"}
                  </button>
                </div>
                {open && (
                  <div className="mt-2 rounded-lg border border-stone bg-surface p-3 text-sm">
                    <p className="font-bold">{mail.subject}</p>
                    <p className="mt-1 whitespace-pre-line text-ink">{mail.text.split("\n—\n")[0].trim()}</p>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {pending.length > 0 && (
          <button
            type="button"
            disabled={busy || !nudges.ready}
            onClick={() => void act(onRun)}
            data-run-nudges
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full bg-ink text-onInk text-sm font-bold disabled:opacity-60"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Send className="w-4 h-4" aria-hidden="true" />}
            {busy ? "Envoi…" : `Envoyer maintenant (${Math.min(pending.length, NUDGES_PER_RUN)})`}
          </button>
        )}
        <p aria-live="polite" className={`text-sm font-semibold ${result && !result.ok ? "text-vermilionInk" : "text-emeraldDeep"}`}>
          {result?.text}
        </p>
      </div>

      {done.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer min-h-[40px] flex items-center text-sm font-semibold">Historique ({done.length})</summary>
          <ul className="mt-1 space-y-1">
            {done.map((n: AdminNudge, i) => (
              <li key={`${n.user_id}-${n.kind}-${i}`} className="flex flex-wrap gap-x-2 text-sm">
                <span className="min-w-0 truncate font-semibold">{emailOf.get(n.user_id) || "Compte supprimé"}</span>
                <span className="text-muted">
                  {NUDGE_SHORT[n.kind]} · {since(n.sent_at)}
                </span>
                {n.status === "failed" && <span className="font-semibold text-vermilionInk">échec{n.error ? ` : ${n.error}` : ""}</span>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function TesterCard({ t, sent }: { t: AdminTester; sent?: AdminNudge }) {
  const stage = STAGES.find((s) => s.id === t.stage)!;
  const nudge = t.nudge ? NUDGES[t.nudge] : null;
  const mailto = nudge ? `mailto:${t.email}?subject=${encodeURIComponent(nudge.subject)}&body=${encodeURIComponent(nudge.body)}` : `mailto:${t.email}`;
  return (
    <li className="rounded-2xl border border-stone bg-surface p-4">
      <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-semibold" title={t.email}>
            {t.email}
            {t.is_admin && <span className="ml-2 text-xs font-semibold text-muted">(vous)</span>}
          </p>
          <p className="text-sm text-muted truncate">
            {t.studio_name || "Studio sans nom"} · inscrit {since(t.created_at)}
            {!t.beta && !t.is_admin ? " · hors invitation" : ""}
          </p>
        </div>
        <span className="shrink-0 rounded-full border border-stone bg-canvas px-2.5 py-1 text-xs font-bold">
          {STAGES.indexOf(stage) + 1}/5 · {stage.short}
        </span>
      </div>
      <p className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-sm">
        <Stat n={t.projects} label={t.projects > 1 ? "projets" : "projet"} />
        <Stat n={t.versions} label={t.versions > 1 ? "versions" : "version"} />
        <Stat n={t.client_opens} label={t.client_opens > 1 ? "visites client" : "visite client"} />
        <Stat n={t.client_notes + t.client_messages} label="retours client" />
        {t.paid > 0 && <Stat n={t.paid} label="payé" />}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted">Dernière activité {since(t.last_activity)}</span>
        {sent && <span className="text-xs font-semibold text-emeraldDeep">Relancé {since(sent.sent_at)}</span>}
        {nudge && (
          <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-semibold text-amber-800">{nudge.label}</span>
        )}
        {!t.is_admin && (
          <a
            href={mailto}
            className={`ml-auto inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full text-sm font-bold ${
              nudge ? "bg-ink text-onInk hover:opacity-90" : "border border-stone text-ink hover:bg-canvas"
            }`}
          >
            <Mail className="w-4 h-4" aria-hidden="true" />
            {nudge ? "Relancer" : "Écrire"}
            <span className="sr-only"> {t.email}</span>
          </a>
        )}
      </div>
    </li>
  );
}

function FeedbackCard({ f, onStatus }: { f: AdminFeedback; onStatus: (f: AdminFeedback, s: "new" | "done") => void }) {
  const kind = FEEDBACK_KINDS.find((k) => k.id === f.kind) || FEEDBACK_KINDS[3];
  const ctx = [f.context["projet"], f.context["vue"], f.context["appareil"], f.context["écran"]].filter(Boolean).join(" · ");
  const reply = `mailto:${f.email}?subject=${encodeURIComponent(`Ton avis sur .wave`)}&body=${encodeURIComponent(`Salut ! Merci pour ton retour :\n\n« ${f.message.slice(0, 300)} »\n\n`)}`;
  return (
    <li className={`rounded-2xl border border-stone bg-surface p-4 ${f.status === "done" ? "opacity-70" : ""}`}>
      <div className="flex items-center gap-2">
        <span className="text-lg" aria-hidden="true">
          {kind.emoji}
        </span>
        <p className="min-w-0 flex-1 truncate text-sm">
          <strong className="font-semibold">{kind.label}</strong> <span className="text-muted">· {f.email || "testeur"} · {since(f.created_at)}</span>
        </p>
        {f.status === "done" && (
          <span className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-muted">
            <Check className="w-3.5 h-3.5" aria-hidden="true" /> Traité
          </span>
        )}
      </div>
      <p className="mt-2 whitespace-pre-wrap text-base">{f.message}</p>
      {ctx && <p className="mt-2 text-xs text-muted">{ctx}</p>}
      {f.screenshot_url && (
        <a href={f.screenshot_url} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-start gap-2 text-sm font-semibold underline underline-offset-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={f.screenshot_url} alt="Capture d’écran jointe à l’avis" className="h-28 w-auto rounded-lg border border-stone" />
          <span className="inline-flex items-center gap-1">
            Agrandir <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
        </a>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {f.email && (
          <a href={reply} className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full border border-stone text-sm font-bold hover:bg-canvas">
            <Mail className="w-4 h-4" aria-hidden="true" /> Répondre
          </a>
        )}
        {f.status === "new" ? (
          <button
            type="button"
            onClick={() => onStatus(f, "done")}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full bg-ink text-onInk text-sm font-bold hover:opacity-90"
          >
            <Check className="w-4 h-4" aria-hidden="true" /> Marquer traité
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onStatus(f, "new")}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full border border-stone text-sm font-semibold hover:bg-canvas"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" /> Rouvrir
          </button>
        )}
      </div>
    </li>
  );
}
