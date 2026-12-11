"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { RotateCcw } from "lucide-react";

/**
 * « Annuler » après une action, à la place des fenêtres de confirmation.
 * L'action est appliquée tout de suite à l'écran ; la partie définitive (onCommit)
 * ne part qu'à la fin du délai, sauf si l'utilisateur annule.
 */
export interface UndoOptions {
  message: string;
  /** Remet l'écran comme avant. */
  onUndo?: () => unknown;
  /** Action définitive (suppression en base…), lancée à la fin du délai. */
  onCommit?: () => unknown;
  /** Message si l'action définitive échoue (l'écran est alors rétabli). */
  failMessage?: string;
  duration?: number;
}

interface Item extends UndoOptions {
  id: number;
}

let current: Item | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let seq = 0;
const listeners = new Set<(i: Item | null) => void>();
const emit = () => listeners.forEach((l) => l(current));

function commit(item: Item) {
  if (!item.onCommit) return;
  Promise.resolve()
    .then(() => item.onCommit!())
    .catch(() => {
      void item.onUndo?.();
      showUndo({ message: item.failMessage || "L’action n’a pas pu aboutir : tout est rétabli.", duration: 5000 });
    });
}

/** Termine tout de suite l'action en attente (changement de page, nouvelle action). */
export function flushUndo() {
  if (timer) clearTimeout(timer);
  timer = null;
  const item = current;
  current = null;
  emit();
  if (item) commit(item);
}

export function showUndo(opts: UndoOptions) {
  flushUndo();
  const item: Item = { ...opts, id: ++seq };
  current = item;
  emit();
  timer = setTimeout(() => {
    if (current?.id === item.id) flushUndo();
  }, opts.duration ?? (opts.onUndo ? 6000 : 3500));
}

async function undoNow() {
  if (timer) clearTimeout(timer);
  timer = null;
  const item = current;
  current = null;
  emit();
  await item?.onUndo?.();
}

/** Bandeau en bas de l'écran. À placer une fois par page. */
export function UndoHost() {
  const [item, setItem] = useState<Item | null>(current);
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
    listeners.add(setItem);
    const onHide = () => flushUndo();
    window.addEventListener("pagehide", onHide);
    return () => {
      listeners.delete(setItem);
      window.removeEventListener("pagehide", onHide);
      flushUndo();
    };
  }, []);
  if (!mounted) return null;
  // Rendu dans <body> : un parent flouté (backdrop-blur) casserait le « fixed »
  return createPortal(
    <div data-undo-toast aria-live="polite" className="fixed z-[70] left-4 right-4 bottom-[calc(6rem+env(safe-area-inset-bottom))] lg:bottom-8 flex justify-center pointer-events-none">
      {item && (
        <div key={item.id} className="pointer-events-auto flex items-center gap-2 max-w-md w-full sm:w-auto pl-4 pr-1.5 py-1.5 rounded-full bg-ink text-onInk shadow-lg">
          <p className="min-w-0 flex-1 text-sm font-semibold truncate">{item.message}</p>
          {item.onUndo && (
            <button
              type="button"
              onClick={() => void undoNow()}
              className="shrink-0 inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full bg-pop text-jet text-sm font-bold"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" /> Annuler
            </button>
          )}
        </div>
      )}
    </div>,
    document.body
  );
}
