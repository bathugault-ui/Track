"use client";

import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, CheckCheck, Loader2, MessageCircle, X } from "lucide-react";
import type { ProjectMessage } from "@/lib/types";

export const MESSAGE_MAX = 2000;

interface MessagesSheetProps {
  open: boolean;
  onClose: () => void;
  /** Avec qui on parle : prénom du client, ou nom du studio. */
  title: string;
  /** Titre du projet. */
  subtitle?: string;
  me: "creator" | "client";
  messages: ProjectMessage[];
  loading?: boolean;
  /** Erreur de chargement à afficher au-dessus de la conversation. */
  loadError?: string;
  onSend: (body: string, name: string) => Promise<void>;
  /** Client : demander le prénom avant le premier message. */
  askName?: boolean;
  name?: string;
  onNameChange?: (name: string) => void;
  emptyTitle: string;
  emptyHint: string;
  /** Ligne d'information sous la zone de saisie (ex : « Lucas sera prévenu par e-mail »). */
  note?: React.ReactNode;
  /** En direct : l'autre partie est là (« En ligne », « Écoute la V2 »…). */
  presence?: string | null;
  /** En direct : « Lucas est en train d’écrire… ». */
  typing?: string | null;
  /** Je tape (true) ou j'ai arrêté (false). */
  onTyping?: (on: boolean) => void;
}

const dayKey = (iso: string) => new Date(iso).toDateString();

function dayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const diff = Math.round((new Date(today.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86400000);
  if (diff === 0) return "Aujourd’hui";
  if (diff === 1) return "Hier";
  return d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
}

const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

/**
 * Conversation studio ↔ client, en panneau : plein écran sur téléphone, colonne à droite sur ordinateur.
 * Accessible : rôle dialog, focus piégé, Échap pour fermer, nouveaux messages annoncés (role="log").
 */
export default function MessagesSheet({
  open,
  onClose,
  title,
  subtitle,
  me,
  messages,
  loading,
  loadError,
  onSend,
  askName,
  name = "",
  onNameChange,
  emptyTitle,
  emptyHint,
  note,
  presence,
  typing,
  onTyping,
}: MessagesSheetProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const nameRef = useRef<HTMLInputElement | null>(null);
  const titleId = useId();
  const inputId = useId();
  const nameId = useId();
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const needName = Boolean(askName) && !name.trim();

  // Focus, Échap, piège du focus, défilement de la page bloqué
  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    requestAnimationFrame(() => (needName ? nameRef.current : inputRef.current)?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== "Tab" || !panel) return;
      const items = Array.from(
        panel.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')
      ).filter((el) => el.offsetParent !== null);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previouslyFocused?.focus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, onClose]);

  // Toujours afficher le dernier message
  useLayoutEffect(() => {
    if (open && listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [open, messages.length, loading, typing]);

  // Fermeture : je n'écris plus
  useEffect(() => {
    if (!open) onTyping?.(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Zone de saisie qui grandit avec le texte (5 lignes au plus)
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [draft, open]);

  const groups = useMemo(() => {
    const out: { key: string; label: string; items: ProjectMessage[] }[] = [];
    for (const m of messages) {
      const k = dayKey(m.created_at);
      const g = out[out.length - 1];
      if (g && g.key === k) g.items.push(m);
      else out.push({ key: k, label: dayLabel(m.created_at), items: [m] });
    }
    return out;
  }, [messages]);

  // « Vu » sous mon dernier message lu par l'autre partie
  const lastReadMineId = useMemo(() => {
    const mine = messages.filter((m) => m.author_role === me && !m.pending);
    const last = mine[mine.length - 1];
    return last?.read_at ? last.id : null;
  }, [messages, me]);

  if (!open) return null;

  const send = async () => {
    const body = draft.trim();
    if (!body || sending) return;
    if (needName) {
      setError("Indiquez votre prénom pour que le studio sache qui écrit.");
      nameRef.current?.focus();
      return;
    }
    setSending(true);
    setError("");
    try {
      onTyping?.(false);
      await onSend(body, name.trim());
      setDraft("");
      inputRef.current?.focus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Le message n’est pas parti. Réessayez.");
    } finally {
      setSending(false);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Entrée envoie sur ordinateur ; sur téléphone, Entrée va à la ligne (bouton d'envoi dédié)
    const finePointer = typeof window !== "undefined" && window.matchMedia?.("(pointer: fine)").matches;
    if (e.key === "Enter" && !e.shiftKey && finePointer && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send();
    }
  };

  const remaining = MESSAGE_MAX - draft.length;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full sm:max-w-md h-[100dvh] flex flex-col bg-surface sm:border-l border-stone shadow-xl"
      >
        <div className="shrink-0 flex items-center gap-3 px-4 h-16 border-b border-stone">
          <span className="w-9 h-9 shrink-0 rounded-full bg-alabaster border border-stone grid place-items-center text-sm font-bold text-ink" aria-hidden="true">
            {(title.trim()[0] || "?").toUpperCase()}
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <h2 id={titleId} className="text-base font-bold text-ink truncate">
              {title}
            </h2>
            {presence ? (
              <p className="text-xs text-ink font-semibold truncate inline-flex items-center gap-1.5 max-w-full" role="status">
                <span className="relative flex w-2 h-2 shrink-0" aria-hidden="true">
                  <span className="absolute inset-0 rounded-full bg-emerald-500 motion-safe:animate-ping opacity-60" />
                  <span className="relative w-2 h-2 rounded-full bg-emerald-500" />
                </span>
                <span className="truncate">{presence}</span>
              </p>
            ) : (
              subtitle && <p className="text-xs text-muted truncate">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la conversation"
            className="w-11 h-11 -mr-2 shrink-0 grid place-items-center rounded-full text-muted hover:text-ink hover:bg-alabaster"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div ref={listRef} tabIndex={0} className="flex-1 overflow-y-auto px-4 py-4 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2" role="log" aria-label="Messages" aria-live="polite">
          {loadError && (
            <p role="alert" className="mb-3 px-3 py-2 rounded-xl bg-orange-50 border border-orange-200 text-sm text-orange-800">
              {loadError}
            </p>
          )}
          {loading && messages.length === 0 ? (
            <p className="h-full grid place-items-center text-sm text-muted" role="status">
              <span className="inline-flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Chargement…
              </span>
            </p>
          ) : messages.length === 0 ? (
            <div className="h-full grid place-items-center text-center px-6">
              <div>
                <MessageCircle className="w-8 h-8 mx-auto text-muted" aria-hidden="true" />
                <p className="mt-3 text-base font-semibold text-ink">{emptyTitle}</p>
                <p className="mt-1 text-sm text-muted">{emptyHint}</p>
              </div>
            </div>
          ) : (
            groups.map((g) => (
              <section key={g.key} aria-label={g.label} className="mb-2">
                <p className="my-3 text-center text-xs font-semibold text-muted first-letter:uppercase">{g.label}</p>
                <ul className="space-y-1.5">
                  {g.items.map((m, i) => {
                    const mine = m.author_role === me;
                    const prev = g.items[i - 1];
                    const showName = !mine && (!prev || prev.author_role !== m.author_role || prev.author_name !== m.author_name);
                    return (
                      <li key={m.id} className={`flex flex-col ${mine ? "items-end" : "items-start"}`}>
                        {showName && <span className="mb-0.5 ml-1 text-xs font-semibold text-muted">{m.author_name}</span>}
                        <div
                          className={`max-w-[85%] px-3.5 py-2 rounded-2xl text-[15px] leading-snug whitespace-pre-wrap break-words ${
                            mine ? "bg-ink text-onInk rounded-br-md" : "bg-alabaster text-ink border border-stone rounded-bl-md"
                          } ${m.pending ? "opacity-70" : ""}`}
                        >
                          <span className="sr-only">{mine ? "Vous" : m.author_name} : </span>
                          {m.body}
                        </div>
                        <span className="mt-0.5 mx-1 text-[11px] text-muted inline-flex items-center gap-1">
                          {m.pending ? "Envoi…" : timeLabel(m.created_at)}
                          {m.id === lastReadMineId && (
                            <>
                              <span aria-hidden="true">·</span>
                              <CheckCheck className="w-3.5 h-3.5 text-emeraldDeep" aria-hidden="true" /> Vu
                            </>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))
          )}
          {typing && (
            <div className="mt-2 flex flex-col items-start" role="status">
              <span className="inline-flex items-center gap-1 px-3.5 py-3 rounded-2xl rounded-bl-md bg-alabaster border border-stone" aria-hidden="true">
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className="w-2 h-2 rounded-full bg-muted motion-safe:animate-bounce"
                    style={{ animationDelay: `${i * 150}ms`, animationDuration: "1s" }}
                  />
                ))}
              </span>
              <span className="mt-0.5 mx-1 text-[11px] text-muted">{typing}</span>
            </div>
          )}
        </div>

        <form
          className="shrink-0 border-t border-stone px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          {askName && (needName || !name.trim()) && (
            <div className="mb-2">
              <label htmlFor={nameId} className="block text-sm font-semibold text-ink">
                Votre prénom
              </label>
              <input
                ref={nameRef}
                id={nameId}
                value={name}
                maxLength={80}
                autoComplete="given-name"
                onChange={(e) => onNameChange?.(e.target.value)}
                className="mt-1 w-full min-h-[44px] px-3 rounded-xl bg-surface border border-stoneStrong text-base text-ink"
              />
            </div>
          )}
          <div className="flex items-end gap-2">
            <label htmlFor={inputId} className="sr-only">
              Votre message
            </label>
            <textarea
              ref={inputRef}
              id={inputId}
              rows={1}
              value={draft}
              maxLength={MESSAGE_MAX}
              placeholder="Écrire un message…"
              onChange={(e) => {
                setDraft(e.target.value);
                onTyping?.(e.target.value.trim().length > 0);
              }}
              onBlur={() => onTyping?.(false)}
              onKeyDown={onKeyDown}
              aria-describedby={error ? `${inputId}-err` : undefined}
              className="flex-1 min-h-[44px] max-h-[140px] resize-none px-3.5 py-2.5 rounded-2xl bg-alabaster border border-stoneStrong text-base text-ink placeholder:text-muted"
            />
            <button
              type="submit"
              disabled={!draft.trim() || sending}
              aria-label="Envoyer le message"
              className="w-11 h-11 shrink-0 grid place-items-center rounded-full bg-ink text-onInk disabled:opacity-40 hover:bg-ink/90 transition"
            >
              {sending ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> : <ArrowUp className="w-5 h-5" aria-hidden="true" />}
            </button>
          </div>
          {error && (
            <p id={`${inputId}-err`} role="alert" className="mt-2 text-sm text-vermilionInk">
              {error}
            </p>
          )}
          <div className="mt-1.5 flex items-center justify-between gap-3 text-xs text-muted">
            <span className="min-w-0">{note}</span>
            {remaining < 200 && <span className="shrink-0">{remaining} caractères restants</span>}
          </div>
        </form>
      </div>
    </div>
  );
}

/** Bouton flottant « Messages » avec pastille des non-lus. */
export function MessagesButton({ unread, onClick, label = "Messages", raised = false }: { unread: number; onClick: () => void; label?: string; /** Studio : sur téléphone, c'est l'onglet « Messages » de la barre du bas qui ouvre la conversation. */ raised?: boolean }) {
  // Pendant la saisie (note, réponse, formulaire), le bouton s'efface pour ne pas couvrir « Épingler » ou « Envoyer »
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const update = () => {
      const el = document.activeElement as HTMLElement | null;
      setTyping(!!el && (el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && !["checkbox", "radio", "range", "file"].includes((el as HTMLInputElement).type))));
    };
    const later = () => setTimeout(update, 0);
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", later);
    return () => {
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", later);
    };
  }, []);
  if (typing) return null;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={unread > 0 ? `${label}, ${unread} non lu${unread > 1 ? "s" : ""}` : label}
      className={`fixed z-40 right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] ${raised ? "hidden lg:inline-flex" : "inline-flex"} items-center gap-2 min-h-[52px] pl-4 pr-5 rounded-full bg-ink text-onInk text-[15px] font-semibold shadow-lg shadow-black/20 hover:bg-ink/90 transition`}
    >
      <span className="relative">
        <MessageCircle className="w-5 h-5" aria-hidden="true" />
        {unread > 0 && (
          <span className="absolute -top-2 -right-2.5 min-w-[20px] h-5 px-1 rounded-full bg-vermilion text-white text-xs font-bold grid place-items-center ring-2 ring-ink" aria-hidden="true">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </span>
      {label}
    </button>
  );
}
