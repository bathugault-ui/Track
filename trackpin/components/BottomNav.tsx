"use client";

import React, { useEffect, useState } from "react";
import { Home, ListMusic, MessageCircle, Plus, Users } from "lucide-react";

export type DashSection = "todo" | "projects" | "artists" | "messages";

interface BottomNavProps {
  /** Onglet allumé (null : aucun, par ex. pendant la création d'un projet). */
  active: DashSection | null;
  onSelect: (section: DashSection) => void;
  onNew: () => void;
  /** Pastilles : tâches à faire, messages non lus. */
  todoCount?: number;
  unreadCount?: number;
  /** L'onglet Artistes n'existe qu'à partir du premier projet ou artiste. */
  showArtists?: boolean;
}

/**
 * Barre d'onglets en bas de l'écran (studio, téléphone uniquement) : à portée de pouce.
 * Se cache quand le clavier est ouvert, pour laisser la place au champ en cours de saisie.
 */
export default function BottomNav({ active, onSelect, onNew, todoCount = 0, unreadCount = 0, showArtists = true }: BottomNavProps) {
  const keyboardOpen = useKeyboardOpen();

  const items: { id: DashSection; label: string; Icon: typeof Home; badge?: number; urgent?: boolean }[] = [
    { id: "todo", label: "Accueil", Icon: Home, badge: todoCount },
    { id: "projects", label: "Projets", Icon: ListMusic },
    ...(showArtists ? [{ id: "artists" as const, label: "Artistes", Icon: Users }] : []),
    { id: "messages", label: "Messages", Icon: MessageCircle, badge: unreadCount, urgent: true },
  ];
  // Le bouton « Nouveau » au centre : deux onglets de chaque côté (ou 2 + 1 sans Artistes)
  const half = Math.ceil(items.length / 2);
  const left = items.slice(0, half);
  const right = items.slice(half);

  const tab = (it: (typeof items)[number]) => {
    const on = active === it.id;
    return (
      <li key={it.id} className="min-w-0">
        <button
          type="button"
          onClick={() => onSelect(it.id)}
          aria-current={on ? "page" : undefined}
          aria-label={it.badge ? `${it.label}, ${it.badge} ${it.urgent ? `non lu${it.badge > 1 ? "s" : ""}` : "à faire"}` : it.label}
          data-bottom-tab={it.id}
          className={`w-full h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${on ? "text-ink" : "text-muted hover:text-ink"}`}
        >
          <span
            key={on ? "on" : "off"}
            className={`relative grid place-items-center w-14 h-8 rounded-full transition-colors ${on ? "bg-pop text-jet wv-tab-on" : ""}`}
          >
            <it.Icon className="w-5 h-5" aria-hidden="true" strokeWidth={on ? 2.4 : 2} />
            {it.badge ? (
              <span
                aria-hidden="true"
                className={`absolute -top-1 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full grid place-items-center text-[10px] font-bold ring-2 ring-surface ${
                  it.urgent ? "bg-vermilionDeep text-white" : "bg-ink text-onInk"
                }`}
              >
                {it.badge > 9 ? "9+" : it.badge}
              </span>
            ) : null}
          </span>
          <span className="truncate max-w-full">{it.label}</span>
        </button>
      </li>
    );
  };

  return (
    <nav
      aria-label="Navigation du studio"
      data-bottom-nav=""
      className={`lg:hidden fixed inset-x-0 bottom-0 z-40 bg-surface/95 backdrop-blur border-t border-stone pb-[env(safe-area-inset-bottom)] transition-transform duration-200 ${
        keyboardOpen ? "translate-y-full" : ""
      }`}
    >
      <ul className={`grid ${items.length === 4 ? "grid-cols-5" : "grid-cols-4"} h-16 max-w-md mx-auto px-1`}>
        {left.map(tab)}
        <li className="grid place-items-center">
          <button
            type="button"
            onClick={onNew}
            aria-label="Nouveau projet"
            className="-mt-6 grid place-items-center w-14 h-14 rounded-full bg-pop text-jet shadow-lg shadow-black/20 ring-4 ring-surface hover:bg-popSoft"
          >
            <Plus className="w-7 h-7" aria-hidden="true" strokeWidth={2.5} />
          </button>
        </li>
        {right.map(tab)}
      </ul>
    </nav>
  );
}

/** Vrai quand un champ texte a le focus (le clavier du téléphone est alors ouvert). */
function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const isTyping = (el: Element | null) =>
      el instanceof HTMLTextAreaElement ||
      el instanceof HTMLSelectElement ||
      (el instanceof HTMLInputElement && !["checkbox", "radio", "button", "submit", "range", "file", "color"].includes(el.type)) ||
      (el instanceof HTMLElement && el.isContentEditable);
    const update = () => setOpen(isTyping(document.activeElement));
    const later = () => setTimeout(update, 0);
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", later);
    return () => {
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", later);
    };
  }, []);
  return open;
}
