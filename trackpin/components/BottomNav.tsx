"use client";

import React, { useEffect, useRef, useState } from "react";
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
  /** Raccourcis du bouton + (sinon il crée directement un projet). */
  newActions?: NewAction[];
  /** Lecteur du studio : une fine ligne de progression court sur le haut de la barre pendant l'écoute. */
  audio?: HTMLAudioElement | null;
}

export interface NewAction {
  id: string;
  label: string;
  hint?: string;
  Icon: typeof Home;
  onClick: () => void;
}

/**
 * Barre d'onglets en bas de l'écran (studio, téléphone uniquement) : à portée de pouce.
 * Se cache quand le clavier est ouvert, pour laisser la place au champ en cours de saisie.
 */
export default function BottomNav({ active, onSelect, onNew, todoCount = 0, unreadCount = 0, showArtists = true, newActions, audio }: BottomNavProps) {
  const keyboardOpen = useKeyboardOpen();
  const [menuOpen, setMenuOpen] = useState(false);
  const progress = useAudioProgress(audio);
  const scrolledDown = useScrolledDown();
  // Repli : en descendant dans la page, la barre se réduit au « + » et à l'onglet ouvert
  const collapsed = scrolledDown && !menuOpen;
  const plusRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!menuOpen) return;
    requestAnimationFrame(() => menuRef.current?.querySelector<HTMLButtonElement>("button")?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        plusRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuOpen]);
  useEffect(() => {
    if (keyboardOpen) setMenuOpen(false);
  }, [keyboardOpen]);

  // Nouveau message pendant qu'on est dans l'appli : la pastille fait un petit bond
  const prevUnread = useRef(unreadCount);
  const [bump, setBump] = useState(0);
  useEffect(() => {
    if (unreadCount > prevUnread.current) setBump((n) => n + 1);
    prevUnread.current = unreadCount;
  }, [unreadCount]);

  // fillable : l'icône se remplit légèrement quand l'onglet est ouvert
  const items: { id: DashSection; label: string; Icon: typeof Home; fillable?: boolean; badge?: number; urgent?: boolean }[] = [
    { id: "todo", label: "Accueil", Icon: Home, fillable: true, badge: todoCount },
    { id: "projects", label: "Projets", Icon: ListMusic },
    ...(showArtists ? [{ id: "artists" as const, label: "Artistes", Icon: Users, fillable: true }] : []),
    { id: "messages", label: "Messages", Icon: MessageCircle, fillable: true, badge: unreadCount, urgent: true },
  ];
  // Le bouton « Nouveau » au centre : deux onglets de chaque côté (ou 2 + 1 sans Artistes)
  const half = Math.ceil(items.length / 2);
  const left = items.slice(0, half);
  const right = items.slice(half);

  // Colonnes : onglets de gauche, bouton « Nouveau », onglets de droite
  const cols = items.length + 1;
  const activeCol = (() => {
    const i = items.findIndex((it) => it.id === active);
    if (i < 0) return -1;
    return i < half ? i : i + 1;
  })();

  // Repli : on garde l'onglet ouvert (ou Messages s'il n'y en a pas)
  const keptId: DashSection = active ?? "messages";

  const tab = (it: (typeof items)[number]) => {
    const on = active === it.id;
    if (collapsed && it.id !== keptId) return null;
    return (
      <li key={it.id} className="relative z-10 min-w-0">
        <button
          type="button"
          onClick={() => onSelect(it.id)}
          aria-current={on ? "page" : undefined}
          aria-label={it.badge ? `${it.label}, ${it.badge} ${it.urgent ? `non lu${it.badge > 1 ? "s" : ""}` : "à faire"}` : it.label}
          data-bottom-tab={it.id}
          className={`w-full h-full flex flex-col items-center justify-center gap-0.5 group rounded-full text-[10px] leading-none tracking-[0.01em] transition-colors duration-300 ${
            collapsed ? "text-ink font-medium" : on ? "text-onInk font-semibold" : "text-muted font-medium hover:text-ink"
          }`}
        >
          <span className="relative grid place-items-center h-6">
            <it.Icon
              className="w-[21px] h-[21px] transition-transform duration-200 ease-[cubic-bezier(0.34,1.5,0.64,1)] group-active:scale-[0.86]"
              aria-hidden="true"
              strokeWidth={on ? 2 : 1.75}
              fill={on && it.fillable ? "currentColor" : "none"}
              fillOpacity={on && it.fillable ? 0.2 : 0}
            />
            {it.badge ? (
              <span
                key={it.urgent ? `bump-${bump}` : undefined}
                data-badge={it.id}
                aria-hidden="true"
                className={`${it.urgent && bump ? "wv-bump " : ""}absolute -top-1.5 -right-3 min-w-[18px] h-[18px] px-1 rounded-full grid place-items-center text-[10px] font-bold tabular-nums ring-2 ${
                  on && !collapsed ? "ring-ink" : "ring-surface"
                } ${it.urgent ? "bg-vermilionDeep text-white" : "bg-ink text-onInk"}`}
              >
                {it.badge > 9 ? "9+" : it.badge}
              </span>
            ) : null}
          </span>
          <span className={collapsed ? "sr-only" : "truncate max-w-full"}>{it.label}</span>
        </button>
      </li>
    );
  };

  return (
    <nav
      aria-label="Navigation du studio"
      data-bottom-nav=""
      className={`lg:hidden fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 transition-transform duration-300 ease-out ${
        keyboardOpen ? "translate-y-[calc(100%+2rem)]" : ""
      }`}
    >
      <ul
        data-collapsed={collapsed ? "" : undefined}
        className={`wv-navbar relative grid h-[60px] mx-auto p-1.5 rounded-3xl bg-surface/85 backdrop-blur-xl backdrop-saturate-150 transition-[max-width] duration-[400ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] ${
          collapsed ? "max-w-[7.75rem]" : "max-w-[27rem]"
        }`}
        style={{ gridTemplateColumns: `repeat(${collapsed ? 2 : cols}, minmax(0, 1fr))` }}
      >
        {/* Ligne de lecture : la progression du morceau en cours, sur le haut de la barre */}
        {progress !== null && (
          <li
            aria-hidden="true"
            data-nav-progress=""
            className={`absolute -top-px h-0.5 rounded-full bg-ink/10 overflow-hidden pointer-events-none z-20 ${collapsed ? "inset-x-[18px]" : "inset-x-6"}`}
          >
            <span className="block h-full w-full origin-left rounded-full bg-ink transition-transform duration-300 ease-linear" style={{ transform: `scaleX(${progress})` }} />
          </li>
        )}
        {/* Pastille d'encre de l'onglet ouvert : elle glisse d'un onglet à l'autre */}
        {activeCol >= 0 && !collapsed && (
          <li
            aria-hidden="true"
            data-tab-indicator=""
            className="absolute inset-y-1.5 left-1.5 z-0 transition-transform duration-[450ms] ease-[cubic-bezier(0.34,1.25,0.64,1)]"
            style={{ width: `calc((100% - 0.75rem) / ${cols})`, transform: `translateX(${activeCol * 100}%)` }}
          >
            <span className="block h-full mx-[3px] rounded-[18px] bg-ink" />
          </li>
        )}
        {left.map(tab)}
        <li className="relative z-10 grid place-items-center">
          <button
            ref={plusRef}
            type="button"
            onClick={() => (newActions?.length ? setMenuOpen((o) => !o) : onNew())}
            aria-label={newActions?.length ? "Créer" : "Nouveau projet"}
            aria-expanded={newActions?.length ? menuOpen : undefined}
            aria-controls={newActions?.length && menuOpen ? "new-menu" : undefined}
            className={`wv-navplus grid place-items-center w-10 h-10 rounded-[14px] bg-pop text-jet transition-[rotate,background-color,scale] duration-300 active:scale-90 ${
              menuOpen ? "rotate-45" : "hover:bg-popSoft"
            }`}
          >
            <Plus className="w-5 h-5" aria-hidden="true" strokeWidth={2.25} />
          </button>
        </li>
        {right.map(tab)}
      </ul>
      {menuOpen && newActions?.length ? (
        <>
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            onClick={() => setMenuOpen(false)}
            className="fixed inset-0 -z-10 bg-black/35 backdrop-blur-[2px] cursor-default"
          />
          <div
            ref={menuRef}
            id="new-menu"
            role="group"
            aria-label="Créer"
            className="absolute left-1/2 -translate-x-1/2 bottom-[calc(100%+0.75rem)] w-[min(20rem,calc(100vw-1.5rem))] flex flex-col gap-2"
          >
            {newActions.map((a, i) => (
              <button
                key={a.id}
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  a.onClick();
                }}
                data-new-action={a.id}
                className="wv-fan flex items-center gap-3 min-h-[56px] pl-2 pr-4 py-2 rounded-2xl bg-surface text-left text-ink ring-1 ring-stone shadow-lg hover:bg-alabaster"
                style={{ animationDelay: `${(newActions.length - 1 - i) * 45}ms` }}
              >
                <span aria-hidden="true" className="shrink-0 grid place-items-center w-10 h-10 rounded-xl bg-pop text-jet">
                  <a.Icon className="w-5 h-5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[15px] font-bold leading-tight">{a.label}</span>
                  {a.hint && <span className="block text-xs text-muted truncate">{a.hint}</span>}
                </span>
              </button>
            ))}
          </div>
        </>
      ) : null}
    </nav>
  );
}

/** Avancée du morceau du lecteur du studio (0 à 1), ou null quand rien n'est chargé ni joué. */
function useAudioProgress(audio?: HTMLAudioElement | null) {
  const [progress, setProgress] = useState<number | null>(null);
  useEffect(() => {
    if (!audio) return setProgress(null);
    const update = () => {
      const d = audio.duration;
      const started = !audio.paused || audio.currentTime > 0;
      setProgress(started && d && Number.isFinite(d) ? Math.min(1, audio.currentTime / d) : null);
    };
    update();
    const events = ["play", "pause", "timeupdate", "seeked", "ended", "emptied", "durationchange", "loadedmetadata"];
    events.forEach((e) => audio.addEventListener(e, update));
    return () => events.forEach((e) => audio.removeEventListener(e, update));
  }, [audio]);
  return progress;
}

/** Vrai quand on descend dans la page ; redevient faux dès qu'on remonte ou qu'on revient en haut. */
function useScrolledDown() {
  const [down, setDown] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (y < 80) setDown(false);
      else if (y > last + 6) setDown(true);
      else if (y < last - 6) setDown(false);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return down;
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
