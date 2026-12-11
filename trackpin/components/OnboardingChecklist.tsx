"use client";

import React from "react";
import { Check, PlayCircle, X } from "lucide-react";

export interface OnboardingStep {
  id: string;
  title: string;
  text: string;
  done: boolean;
  action?: { label: string; onClick: () => void };
}

interface Props {
  steps: OnboardingStep[];
  /** Premier passage (aucun projet) : grand titre de bienvenue. */
  welcome?: boolean;
  onExample?: () => void;
  onHide: () => void;
}

/** « Bien démarrer » : les 4 étapes pour faire valider un premier mix, cochées automatiquement. */
export default function OnboardingChecklist({ steps, welcome = false, onExample, onHide }: Props) {
  const done = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done);
  return (
    <section aria-labelledby="onboarding-title" className="mb-6 rounded-2xl border border-stone bg-surface p-4 sm:p-6">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          {welcome ? (
            <>
              <h1 id="onboarding-title" className="font-display uppercase text-4xl sm:text-5xl leading-[0.95] text-ink">
                Bienvenue sur <span className="normal-case">.wave</span>
              </h1>
              <p className="mt-2 text-base text-muted">4 étapes pour faire valider votre premier mix par un client.</p>
            </>
          ) : (
            <>
              <h2 id="onboarding-title" className="text-base font-bold text-ink">
                Bien démarrer
              </h2>
              <p className="text-sm text-muted">
                {done} étape{done > 1 ? "s" : ""} sur {steps.length}
                {next ? ` · prochaine : ${next.title.toLowerCase()}` : ""}
              </p>
            </>
          )}
        </div>
        {!welcome && (
          <button
            type="button"
            onClick={onHide}
            aria-label="Masquer « Bien démarrer »"
            className="inline-flex w-11 h-11 -mr-2 -mt-2 shrink-0 items-center justify-center rounded-full text-muted hover:text-ink hover:bg-canvas"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="mt-3 h-1.5 rounded-full bg-stone overflow-hidden" aria-hidden="true">
        <div className="h-full rounded-full bg-ink transition-all" style={{ width: `${(done / steps.length) * 100}%` }} />
      </div>

      <ol className="mt-4 space-y-2">
        {steps.map((s, i) => {
          const isNext = s.id === next?.id;
          return (
            <li
              key={s.id}
              className={`flex items-start gap-3 rounded-xl p-3 ${isNext ? "bg-canvas border border-stoneStrong/60" : ""}`}
              aria-current={isNext ? "step" : undefined}
            >
              <span
                aria-hidden="true"
                className={`mt-0.5 inline-flex w-7 h-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                  s.done ? "bg-ink text-onInk" : isNext ? "border-2 border-ink text-ink" : "border border-stoneStrong text-muted"
                }`}
              >
                {s.done ? <Check className="w-4 h-4" /> : i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className={`text-sm font-semibold ${s.done ? "text-muted line-through decoration-1" : "text-ink"}`}>
                  {s.title}
                  {s.done && <span className="sr-only"> (fait)</span>}
                </p>
                {!s.done && <p className="text-sm text-muted">{s.text}</p>}
                {!s.done && isNext && s.action && (
                  <button
                    type="button"
                    onClick={s.action.onClick}
                    className="mt-2 inline-flex items-center min-h-[44px] px-4 rounded-full bg-pop text-jet text-sm font-bold hover:bg-popSoft"
                  >
                    {s.action.label}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {(onExample || welcome) && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
          {onExample && (
            <button type="button" onClick={onExample} className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-semibold text-ink underline underline-offset-2">
              <PlayCircle className="w-4 h-4" aria-hidden="true" /> Explorer un projet d’exemple
            </button>
          )}
          {welcome && (
            <button type="button" onClick={onHide} className="min-h-[44px] text-sm font-semibold text-muted underline underline-offset-2">
              Je connais déjà
            </button>
          )}
        </div>
      )}
    </section>
  );
}
