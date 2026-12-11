import React from "react";

/** Forme du médiator .wave (pointe en bas), dans un carré de 24 × 31. */
export const PICK_PATH = "M4 2.2Q12 -0.6 20 2.2Q24.6 3.9 23.2 8.6L14.3 27.6Q12 31.4 9.7 27.6L0.8 8.6Q-0.6 3.9 4 2.2Z";

/**
 * Épingle-médiator posée sur la forme d'onde : sa pointe indique l'instant de la note.
 * Une note fraîche « tombe et se plante », avec une onde qui se propage autour.
 */
export function PickPin({
  color,
  resolved = false,
  fresh = false,
  width = 16,
  className = "",
}: {
  color: string;
  resolved?: boolean;
  fresh?: boolean;
  width?: number;
  className?: string;
}) {
  return (
    <span className={`relative inline-grid place-items-center ${className}`} aria-hidden="true">
      {fresh && <span className="wv-pin-ripple" style={{ borderColor: color }} />}
      <svg viewBox="-1.5 -1.5 27 34" width={width} height={(width * 34) / 27} className={`block drop-shadow-sm ${fresh ? "wv-plant" : ""}`}>
        <path d={PICK_PATH} fill={color} stroke="rgb(var(--c-surface))" strokeWidth="2" paintOrder="stroke" strokeLinejoin="round" />
        {resolved ? (
          <path className="wv-check" d="M7.2 9.6l3.3 3.3 6.3-6.6" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        ) : (
          <path d="M5.5 6.4c2-1.6 4.2-2.1 6.5-2.1" stroke="rgb(255 255 255 / 0.55)" strokeWidth="1.8" strokeLinecap="round" fill="none" />
        )}
      </svg>
    </span>
  );
}

/** Médiator plein, à la couleur du texte : icône des boutons « Épingler ». */
export function PickIcon({ className = "w-4 h-5" }: { className?: string }) {
  return (
    <svg viewBox="-1 -1 26 33" className={className} aria-hidden="true">
      <path d={PICK_PATH} fill="currentColor" />
    </svg>
  );
}
