"use client";

import { useEffect, useId, useState } from "react";
import { Mail } from "lucide-react";
import { supabase } from "@/lib/supabase";

interface EmailStatus {
  has_email: boolean;
  masked: string | null;
  by_client: boolean;
  notify: boolean;
}

const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 254;

/**
 * Cloche « Me prévenir » : le client laisse lui-même son adresse e-mail.
 * L'adresse saisie par le studio n'est jamais montrée en clair ni remplaçable d'ici.
 */
export default function ClientEmailField({ token, demo }: { token: string; demo?: boolean }) {
  const id = useId();
  const [status, setStatus] = useState<EmailStatus | null>(demo ? { has_email: false, masked: null, by_client: false, notify: true } : null);
  const [editing, setEditing] = useState(false);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  useEffect(() => {
    if (demo || !supabase) return;
    let alive = true;
    supabase.rpc("get_shared_email_status", { p_token: token }).then(({ data }) => {
      if (alive && data) setStatus(data as EmailStatus);
    });
    return () => {
      alive = false;
    };
  }, [token, demo]);

  const save = async (value: string | null) => {
    setError("");
    setInfo("");
    const clean = value?.trim().toLowerCase() || null;
    if (clean && !isEmail(clean)) {
      setError("Cette adresse ne semble pas valide (ex : prenom@gmail.com).");
      return;
    }
    setBusy(true);
    try {
      let next: EmailStatus;
      if (demo || !supabase) {
        next = {
          has_email: Boolean(clean),
          masked: clean ? `${clean[0]}•••@${clean.split("@")[1]}` : null,
          by_client: Boolean(clean),
          notify: true,
        };
      } else {
        const { data, error: err } = await supabase.rpc("set_shared_client_email", { p_token: token, p_email: clean });
        if (err || !data) throw new Error(err?.message || "");
        next = data as EmailStatus;
      }
      setStatus(next);
      setEditing(false);
      setEmail("");
      setInfo(clean ? `C’est noté : les nouveautés arriveront aussi à ${next.masked}.` : "Adresse retirée : plus d’e-mails pour ce projet.");
    } catch {
      setError("L’adresse n’a pas pu être enregistrée. Réessayez dans un instant.");
    } finally {
      setBusy(false);
    }
  };

  const fromStudio = status?.has_email && !status.by_client;
  const showForm = status && (!status.has_email || (status.by_client && editing));

  return (
    <section aria-labelledby={`${id}-t`} className="mt-4 pt-4 border-t border-stone">
      <h3 id={`${id}-t`} className="flex items-center gap-2 text-sm font-bold text-ink">
        <Mail className="w-4 h-4 text-muted" aria-hidden="true" />
        Ou par e-mail
      </h3>
      {!status && <p className="mt-1 text-sm text-muted">Chargement…</p>}
      {status && status.has_email && !editing && (
        <div className="mt-1 text-sm text-muted">
          <p>
            Les nouveautés arrivent à <span className="font-semibold text-ink">{status.masked}</span>
            {fromStudio ? " (adresse donnée par le studio)." : "."}
            {!status.notify && " Les e-mails sont en pause pour ce projet."}
          </p>
          {status.by_client && (
            <div className="mt-1 flex flex-wrap gap-x-3">
              <button type="button" onClick={() => setEditing(true)} className="min-h-[44px] font-semibold text-ink underline underline-offset-2">
                Changer l’adresse
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void save(null)}
                className="min-h-[44px] font-semibold text-ink underline underline-offset-2 disabled:opacity-50"
              >
                Ne plus recevoir d’e-mails
              </button>
            </div>
          )}
          {fromStudio && <p className="mt-1">Pour la changer, écrivez au studio.</p>}
        </div>
      )}
      {showForm && (
        <form
          className="mt-2"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void save(email);
          }}
        >
          <label htmlFor={`${id}-e`} className="block text-sm text-muted mb-1">
            Votre adresse e-mail (uniquement pour ce projet)
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              id={`${id}-e`}
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="prenom@gmail.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${id}-err` : undefined}
              className="flex-1 min-w-[12rem] min-h-[44px] px-3 rounded-xl bg-surface border border-stoneStrong text-ink placeholder:text-muted"
            />
            <button
              type="submit"
              disabled={busy || !email.trim()}
              className="min-h-[44px] px-4 rounded-full bg-ink text-onInk text-sm font-semibold disabled:opacity-40"
            >
              {busy ? "Enregistrement…" : "M’avertir par e-mail"}
            </button>
          </div>
          {editing && (
            <button type="button" onClick={() => setEditing(false)} className="mt-1 min-h-[44px] text-sm font-semibold text-muted underline underline-offset-2">
              Annuler
            </button>
          )}
        </form>
      )}
      {error && (
        <p id={`${id}-err`} role="alert" className="mt-2 text-sm font-semibold text-red-700">
          {error}
        </p>
      )}
      <p role="status" className={info ? "mt-2 text-sm text-ink" : "sr-only"}>
        {info}
      </p>
    </section>
  );
}
