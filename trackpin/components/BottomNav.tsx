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
  /** Lecteur du studio : l'onde au-dessus de la barre s'anime pendant la lecture. */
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
  const playing = useAudioPlaying(audio);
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

  const items: { id: DashSection; label: string; Icon: typeof Home; color: string; badge?: number; urgent?: boolean }[] = [
    { id: "todo", label: "Accueil", Icon: Home, color: TAB_COLORS.todo, badge: todoCount },
    { id: "projects", label: "Projets", Icon: ListMusic, color: TAB_COLORS.projects },
    ...(showArtists ? [{ id: "artists" as const, label: "Artistes", Icon: Users, color: TAB_COLORS.artists }] : []),
    { id: "messages", label: "Messages", Icon: MessageCircle, color: TAB_COLORS.messages, badge: unreadCount, urgent: true },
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
  const activeColor = items.find((it) => it.id === active)?.color ?? TAB_COLORS.todo;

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
          className={`w-full h-full flex flex-col items-center justify-center gap-0.5 rounded-full text-[10.5px] leading-none tracking-wide transition-colors duration-300 ${
            collapsed ? "text-white font-semibold" : on ? "text-jet font-bold" : "text-white/70 font-semibold hover:text-white"
          }`}
        >
          <span className="relative grid place-items-center h-6">
            <it.Icon className={`w-[22px] h-[22px] transition-transform duration-300 ${on ? "-translate-y-px" : ""}`} aria-hidden="true" strokeWidth={on ? 2.4 : 2} />
            {it.badge ? (
              <span
                key={it.urgent ? `bump-${bump}` : undefined}
                data-badge={it.id}
                aria-hidden="true"
                className={`${it.urgent && bump ? "wv-bump " : ""}absolute -top-1.5 -right-3 min-w-[18px] h-[18px] px-1 rounded-full grid place-items-center text-[10px] font-bold ring-2 ${
                  on && !collapsed ? "ring-transparent" : "ring-jet"
                } ${it.urgent ? "bg-vermilionDeep text-white" : "bg-white text-jet"}`}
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
        className={`relative grid h-16 mx-auto p-1.5 rounded-[28px] bg-jet/90 backdrop-blur-xl ring-1 ring-white/10 shadow-[0_12px_32px_-8px_rgb(0_0_0/0.45)] transition-[max-width] duration-[400ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] ${
          collapsed ? "max-w-[9.5rem]" : "max-w-md"
        }`}
        style={{ gridTemplateColumns: `repeat(${collapsed ? 2 : cols}, minmax(0, 1fr))` }}
      >
        {/* Onde aux couleurs des onglets : elle court pendant la lecture, s'aplatit à l'arrêt */}
        {!collapsed && (
          <li aria-hidden="true" data-nav-wave={playing ? "on" : "off"} className="wv-navwave absolute left-5 right-5 -top-[9px] h-[18px] z-20 overflow-hidden pointer-events-none">
            <svg viewBox="0 0 400 18" preserveAspectRatio="none">
              <defs>
                <linearGradient id="wv-nav-wave" x1="0" x2="1">
                  <stop offset="0" stopColor={TAB_COLORS.todo} />
                  <stop offset=".33" stopColor={TAB_COLORS.projects} />
                  <stop offset=".66" stopColor={TAB_COLORS.artists} />
                  <stop offset="1" stopColor={TAB_COLORS.messages} />
                </linearGradient>
              </defs>
              <path d={WAVE_PATH} fill="none" stroke="url(#wv-nav-wave)" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
          </li>
        )}
        {/* Pastille de l'onglet actif, à sa couleur : elle glisse d'un onglet à l'autre */}
        {activeCol >= 0 && !collapsed && (
          <li
            aria-hidden="true"
            data-tab-indicator=""
            className="absolute inset-y-1.5 left-1.5 z-0 transition-transform duration-[420ms] ease-[cubic-bezier(0.34,1.4,0.64,1)]"
            style={{ width: `calc((100% - 0.75rem) / ${cols})`, transform: `translateX(${activeCol * 100}%)` }}
          >
            <span
              className="block h-full mx-0.5 rounded-[22px] transition-[background-color,box-shadow] duration-300"
              style={{ backgroundColor: activeColor, boxShadow: `0 0 18px 2px ${activeColor}88` }}
            />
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
            className={`grid place-items-center ${collapsed ? "w-11 h-11" : "w-12 h-12"} rounded-full shadow-md transition-[rotate,background-color] duration-300 ${
              menuOpen ? "bg-pop text-jet rotate-45" : "bg-white text-jet hover:bg-popSoft"
            }`}
          >
            <Plus className="w-6 h-6" aria-hidden="true" strokeWidth={2.75} />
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

/** Couleur de chaque onglet (pastille, onde). */
const TAB_COLORS: Record<DashSection, string> = { todo: "#7DD3FC", projects: "#F2C94C", artists: "#C6F36B", messages: "#FF7A45" };

const WAVE_PATH = Array.from({ length: 81 }, (_, i) => `${i === 0 ? "M" : "L"}${i * 5} ${(9 + Math.sin(i * 0.55) * 6 * (0.5 + 0.5 * Math.sin(i * 0.13))).toFixed(1)}`).join(" ");

/** Vrai pendant la lecture du lecteur du studio. */
function useAudioPlaying(audio?: HTMLAudioElement | null) {
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!audio) return setPlaying(false);
    const update = () => setPlaying(!audio.paused && !audio.ended);
    update();
    const events = ["play", "playing", "pause", "ended", "emptied"];
    events.forEach((e) => audio.addEventListener(e, update));
    return () => events.forEach((e) => audio.removeEventListener(e, update));
  }, [audio]);
  return playing;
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
