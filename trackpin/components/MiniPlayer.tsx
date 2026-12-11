"use client";

import React, { useEffect, useState } from "react";
import { Pause, Play, X } from "lucide-react";
import type { PlayerHandle } from "@/components/StudioPlayer";
import { EqBars } from "@/components/Motion";

interface MiniPlayerProps {
  player: PlayerHandle;
  title: string;
  /** Ouvre le lecteur plein écran du projet (reprend au même endroit). */
  onOpen: () => void;
  /** Arrêter l'écoute et fermer le mini-lecteur. */
  onClose: () => void;
}

const clock = (s: number) => {
  if (!Number.isFinite(s) || s < 0) s = 0;
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
};

/**
 * Mini-lecteur du studio : l'écoute continue quand on quitte un projet (comme dans une appli musicale).
 * Il pilote le lecteur du projet resté ouvert en arrière-plan : même son, mêmes réglages.
 */
export default function MiniPlayer({ player, title, onOpen, onClose }: MiniPlayerProps) {
  const { audio } = player;
  const [playing, setPlaying] = useState(!audio.paused);
  const [time, setTime] = useState(audio.currentTime);
  const [duration, setDuration] = useState(audio.duration || 0);

  useEffect(() => {
    const sync = () => {
      setPlaying(!audio.paused);
      setTime(audio.currentTime);
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    };
    const events = ["play", "pause", "timeupdate", "ended", "durationchange", "loadedmetadata"];
    events.forEach((e) => audio.addEventListener(e, sync));
    sync();
    return () => events.forEach((e) => audio.removeEventListener(e, sync));
  }, [audio]);

  const pct = duration > 0 ? Math.min(100, (time / duration) * 100) : 0;
  const version = player.versionLabel();

  return (
    <section
      aria-label="Lecture en cours"
      data-mini-player=""
      className="wv-in fixed z-40 inset-x-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] lg:inset-x-auto lg:right-4 lg:bottom-4 lg:w-96"
    >
      <div className="relative max-w-md mx-auto flex items-center gap-2 pl-3 pr-1.5 py-1.5 rounded-2xl bg-jet/90 backdrop-blur-xl ring-1 ring-white/10 text-white shadow-[0_12px_32px_-8px_rgb(0_0_0/0.45)] overflow-hidden">
        <button type="button" onClick={onOpen} className="min-w-0 flex-1 flex items-center gap-3 min-h-[44px] text-left rounded-xl">
          <span aria-hidden="true" className="shrink-0 grid place-items-center w-9 h-9 rounded-lg bg-pop text-jet">
            {playing ? <EqBars /> : <Play className="w-4 h-4" />}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-bold">{title}</span>
            <span className="block truncate text-xs text-white/70">
              {version ? `${version} · ` : ""}
              <span className="font-mono tabular-nums">
                {clock(time)} / {clock(duration)}
              </span>
              <span className="sr-only"> · Ouvrir le lecteur</span>
            </span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => void player.toggle()}
          aria-label={playing ? "Mettre en pause" : "Reprendre la lecture"}
          className="shrink-0 grid place-items-center w-11 h-11 rounded-full bg-white text-jet hover:bg-popSoft"
        >
          {playing ? <Pause className="w-5 h-5" aria-hidden="true" /> : <Play className="w-5 h-5 ml-0.5" aria-hidden="true" />}
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Arrêter et fermer le mini-lecteur"
          className="shrink-0 grid place-items-center w-11 h-11 rounded-full text-white/70 hover:text-white"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
        <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[3px] bg-white/15">
          <span data-mini-progress="" className="block h-full bg-pop transition-[width] duration-200 ease-linear" style={{ width: `${pct}%` }} />
        </span>
      </div>
    </section>
  );
}
