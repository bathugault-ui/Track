"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, RefreshCw, XCircle } from "lucide-react";
import type { DiagnosticCheck, DiagnosticResult } from "@/lib/diagnostic";

const STATUS = {
  ok: { Icon: CheckCircle2, color: "text-emeraldDeep", label: "OK" },
  warn: { Icon: AlertTriangle, color: "text-amber-700", label: "À surveiller" },
  error: { Icon: XCircle, color: "text-vermilionInk", label: "À corriger" },
} as const;

const GROUPS: DiagnosticCheck["group"][] = ["Supabase", "Stockage", "Paiement", "E-mails", "Application"];

export default function DiagnosticReport({
  result,
  loading,
  onRefresh,
}: {
  result: DiagnosticResult | null;
  loading: boolean;
  onRefresh: () => void;
}) {
  const errors = result?.checks.filter((c) => c.status === "error").length ?? 0;
  const warns = result?.checks.filter((c) => c.status === "warn").length ?? 0;
  const ready = result && errors === 0;

  return (
    <div className="space-y-5">
      <section
        aria-live="polite"
        className={`p-5 rounded-3xl border shadow-card ${
          !result ? "bg-surface border-stone" : ready ? "bg-emerald-50 border-emerald-200" : "bg-orange-50 border-orange-200"
        }`}
      >
        <p className="text-sm font-semibold text-muted">Mise en ligne</p>
        <h1 className="mt-1 text-2xl font-extrabold text-ink">
          {!result ? "Vérification…" : ready ? "Prêt à encaisser" : `${errors} point${errors > 1 ? "s" : ""} à corriger`}
        </h1>
        {result && (
          <p className="mt-1 text-sm text-ink">
            {ready
              ? warns
                ? `Tout fonctionne. ${warns} remarque${warns > 1 ? "s" : ""} à lire ci-dessous.`
                : "Tout fonctionne."
              : "Suivez les consignes sous chaque point rouge, puis relancez la vérification."}
          </p>
        )}
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="mt-4 inline-flex items-center gap-2 min-h-[48px] px-5 rounded-full bg-ink text-onInk text-sm font-semibold hover:bg-ink/90 disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          {loading ? "Vérification…" : "Relancer la vérification"}
        </button>
        {result && (
          <p className="mt-2 text-xs text-muted">
            Environnement : {result.environment} · {new Date(result.checkedAt).toLocaleTimeString("fr-FR")}
          </p>
        )}
      </section>

      {result &&
        GROUPS.map((group) => {
          const items = result.checks.filter((c) => c.group === group);
          if (!items.length) return null;
          return (
            <section key={group} className="bg-surface rounded-3xl border border-stone shadow-card p-5">
              <h2 className="text-base font-bold text-ink">{group}</h2>
              <ul className="mt-3 divide-y divide-stone">
                {items.map((c) => {
                  const { Icon, color, label } = STATUS[c.status];
                  return (
                    <li key={c.id} className="py-3 flex gap-3">
                      <Icon className={`w-5 h-5 mt-0.5 shrink-0 ${color}`} aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink">
                          {c.label} <span className="sr-only">: {label}</span>
                        </p>
                        <p className="text-sm text-muted break-words">{c.detail}</p>
                        {c.fix && c.status !== "ok" && (
                          <p className="mt-1.5 text-sm text-ink bg-alabaster border border-stone rounded-xl px-3 py-2 break-words">
                            {c.fix}
                          </p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
    </div>
  );
}
