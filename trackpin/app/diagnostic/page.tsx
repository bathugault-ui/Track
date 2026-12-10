"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import DiagnosticReport from "@/components/DiagnosticReport";
import type { DiagnosticResult } from "@/lib/diagnostic";

export default function DiagnosticPage() {
  const [result, setResult] = useState<DiagnosticResult | null>(null);
  const [loading, setLoading] = useState(true);

  const run = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      setResult(await res.json());
    } catch {
      setResult(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    run();
  }, [run]);

  return (
    <main className="max-w-2xl mx-auto px-4 py-6 sm:py-10">
      <Link href="/dashboard" className="inline-flex items-center gap-2 min-h-[44px] text-sm font-semibold text-ink">
        <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Retour au studio
      </Link>
      <div className="mt-3">
        <DiagnosticReport result={result} loading={loading} onRefresh={run} />
      </div>
    </main>
  );
}
