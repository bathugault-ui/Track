"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Copy,
  Download,
  FileAudio,
  Lock,
  Mail,
  MessageCircle,
  Mic,
  Monitor,
  Send,
  Smartphone,
  Unlock,
} from "lucide-react";
import Dialog from "@/components/Dialog";
import { BrandMark } from "@/components/BrandLogo";
import { generateDeterministicPeaks } from "@/lib/audioUtils";

export type GuideAudience = "studio" | "client";

/* ---------- Petites illustrations (reprennent l'interface réelle, purement décoratives) ---------- */

const frame = "w-full rounded-2xl bg-[#F2F1EC] text-[#0B0B0C] border border-black/10 p-3 shadow-sm";

function MiniWave({ played = 0.35, markers = [] as { at: number; color: string }[], seed = "guide" }) {
  const peaks = useMemo(() => generateDeterministicPeaks(seed, 64), [seed]);
  return (
    <div className="relative h-16 w-full">
      <svg viewBox="0 0 128 40" preserveAspectRatio="none" className="w-full h-full">
        {peaks.map((p, i) => {
          const h = Math.max(2, p * 36);
          return (
            <rect
              key={i}
              x={i * 2}
              y={20 - h / 2}
              width={1.3}
              height={h}
              rx={0.6}
              fill={i / peaks.length < played ? "#10B981" : "#B9B5AC"}
            />
          );
        })}
        <rect x={played * 128 - 0.5} y={1} width={1} height={38} fill="#0B0B0C" />
      </svg>
      {markers.map((m, i) => (
        <span
          key={i}
          className="absolute top-0 -translate-x-1/2 w-3 h-3 rounded-full ring-2 ring-[#F2F1EC]"
          style={{ left: `${m.at * 100}%`, backgroundColor: m.color }}
        />
      ))}
    </div>
  );
}

const Illus = {
  upload: () => (
    <div className={frame}>
      <div className="grid place-items-center gap-1 h-20 rounded-xl border-2 border-dashed border-[#45A6EA] bg-[#45A6EA]/10">
        <FileAudio className="w-7 h-7 text-[#1E7FC2]" />
        <span className="text-xs font-semibold">Nuit Blanche - 92bpm.wav</span>
      </div>
      <div className="mt-2 grid grid-cols-[1fr_auto] gap-2 text-xs">
        <span className="px-2.5 py-2 rounded-lg bg-white border border-black/10">
          Titre : <b>Nuit Blanche</b>
        </span>
        <span className="px-2.5 py-2 rounded-lg bg-white border border-black/10">
          <b>92</b> BPM
        </span>
      </div>
    </div>
  ),
  share: () => (
    <div className={frame}>
      <p className="text-xs font-bold uppercase tracking-wide text-[#5E5D58]">Votre lien est prêt</p>
      <div className="mt-2 grid grid-cols-4 gap-2 text-[11px] font-semibold text-center">
        {[
          { label: "WhatsApp", bg: "#25D366", icon: <MessageCircle className="w-5 h-5 text-white" /> },
          { label: "SMS", bg: "#34C759", icon: <MessageCircle className="w-5 h-5 text-white" /> },
          { label: "E-mail", bg: "#45A6EA", icon: <Mail className="w-5 h-5 text-white" /> },
          { label: "Copier", bg: "#0B0B0C", icon: <Copy className="w-5 h-5 text-white" /> },
        ].map((b) => (
          <span key={b.label} className="flex flex-col items-center gap-1">
            <span className="grid place-items-center w-11 h-11 rounded-full" style={{ backgroundColor: b.bg }}>
              {b.icon}
            </span>
            {b.label}
          </span>
        ))}
      </div>
    </div>
  ),
  note: () => (
    <div className={frame}>
      <MiniWave played={0.42} markers={[{ at: 0.42, color: "#EC4899" }]} seed="note" />
      <div className="mt-2 flex items-start gap-2">
        <span className="shrink-0 px-2 py-1 rounded-md bg-[#0B0B0C] text-white font-mono text-[11px]">00:42.3</span>
        <span className="flex-1 px-3 py-2 rounded-2xl rounded-tl-md bg-white border border-black/10 text-xs">
          La voix est un peu en retrait sur le refrain
        </span>
        <span className="grid place-items-center w-8 h-8 shrink-0 rounded-full bg-[#FF7A45] text-white">
          <Mic className="w-4 h-4" />
        </span>
      </div>
    </div>
  ),
  send: () => (
    <div className={frame}>
      <MiniWave
        played={0.7}
        markers={[
          { at: 0.18, color: "#EC4899" },
          { at: 0.42, color: "#2563EB" },
          { at: 0.66, color: "#10B981" },
        ]}
        seed="send"
      />
      <span className="mt-2 flex items-center justify-center gap-2 h-11 rounded-full bg-[#0B0B0C] text-white text-sm font-semibold">
        <Send className="w-4 h-4" /> Envoyer mes 3 retours
      </span>
    </div>
  ),
  versions: () => (
    <div className={frame}>
      <div className="flex items-center gap-1.5 text-xs font-semibold">
        {["V1", "V2", "V3"].map((v, i) => (
          <span key={v} className={`px-3 py-1.5 rounded-full ${i === 2 ? "bg-[#0B0B0C] text-white" : "bg-white border border-black/10"}`}>
            {v}
          </span>
        ))}
        <span className="ml-auto px-2 py-1 rounded-full bg-[#C6F36B] text-[11px]">Tour 2 sur 3</span>
      </div>
      <div className="mt-2 space-y-1.5 text-xs">
        <p className="w-fit max-w-[85%] px-3 py-2 rounded-2xl rounded-bl-md bg-white border border-black/10">Voix trop en retrait ?</p>
        <p className="w-fit max-w-[85%] ml-auto px-3 py-2 rounded-2xl rounded-br-md bg-[#1E6FA8] text-white">Corrigé dans la V3 👌</p>
      </div>
    </div>
  ),
  approve: () => (
    <div className={frame}>
      <MiniWave played={1} seed="approve" />
      <span className="mt-2 flex items-center justify-center gap-2 h-11 rounded-full bg-[#10B981] text-white text-sm font-bold">
        <BadgeCheck className="w-5 h-5" /> Je valide ce mix
      </span>
    </div>
  ),
  pay: ({ side = "client" }: { side?: "client" | "studio" }) => (
    <div className={frame}>
      <div className="flex items-center gap-3">
        <span className="grid place-items-center w-10 h-10 rounded-xl bg-[#F2C94C]">
          <Lock className="w-5 h-5" />
        </span>
        <span className="flex-1 text-sm">
          <b>Master HD</b>
          <br />
          <span className="text-[#5E5D58] text-xs">Sans bip, qualité studio</span>
        </span>
        <span className="font-display text-2xl">150 €</span>
      </div>
      {side === "client" ? (
        <p className="mt-2 px-3 py-2 rounded-xl bg-[#F4F3EF] font-mono text-[11px] leading-snug text-[#3D3C38]">
          Virement : FR76 3000 6000 0112…
          <br />
          PayPal : paypal.me/studiolumen
        </p>
      ) : (
        <p className="mt-2 px-3 py-2 rounded-xl bg-[#F4F3EF] text-[11px] leading-snug text-[#3D3C38]">
          💸 Lucas : « J’ai réglé 150 €, pouvez-vous débloquer le master ? »
        </p>
      )}
      <div className="mt-2 grid grid-cols-2 gap-2 text-xs font-semibold">
        <span className="flex items-center justify-center gap-1.5 h-10 rounded-full bg-[#0B0B0C] text-white whitespace-nowrap">
          {side === "client" ? (
            <>
              <Unlock className="w-4 h-4" /> J’ai payé
            </>
          ) : (
            <>
              <BadgeCheck className="w-4 h-4" /> Marquer payé
            </>
          )}
        </span>
        <span className="flex items-center justify-center gap-1.5 h-10 rounded-full border border-black/15">
          <Download className="w-4 h-4" /> Télécharger
        </span>
      </div>
    </div>
  ),
  daw: () => (
    <div className="w-full rounded-2xl bg-[#1B1B1F] text-white border border-white/10 p-3 shadow-sm">
      <div className="flex justify-between font-mono text-[10px] text-white/50">
        <span>1</span>
        <span>9</span>
        <span>17</span>
        <span>25</span>
        <span>33</span>
      </div>
      <div className="relative mt-1 h-14 rounded-md bg-[#2A2A30] overflow-hidden">
        <div className="absolute inset-y-2 left-2 right-2 rounded bg-[#45A6EA]/35" />
        {[
          { at: 18, c: "#EC4899", t: "Voix" },
          { at: 47, c: "#2563EB", t: "Basse" },
          { at: 76, c: "#10B981", t: "Fin" },
        ].map((m) => (
          <span key={m.t} className="absolute top-0 bottom-0" style={{ left: `${m.at}%` }}>
            <span className="absolute inset-y-0 w-px" style={{ backgroundColor: m.c }} />
            <span className="absolute top-0 left-1 px-1 rounded text-[9px] font-bold text-white" style={{ backgroundColor: m.c }}>
              {m.t}
            </span>
          </span>
        ))}
      </div>
      <p className="mt-1.5 text-[11px] text-white/60">Marqueurs importés dans votre MAO</p>
    </div>
  ),
  notif: ({ title, body }: { title: string; body: string }) => (
    <div className="w-full rounded-2xl bg-gradient-to-br from-[#4B2582] to-[#45A6EA] p-3">
      <div className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-[#F2F1EC]/95 text-[#0B0B0C] shadow-lg">
        <BrandMark size={34} />
        <span className="min-w-0 text-xs leading-snug">
          <b>{title}</b> <span className="text-[#5E5D58]">· maintenant</span>
          <br />
          {body}
        </span>
      </div>
      <div className="mt-3 flex justify-center gap-3 text-white text-[11px] font-semibold">
        <span className="inline-flex items-center gap-1">
          <Smartphone className="w-4 h-4" /> Téléphone
        </span>
        <span className="inline-flex items-center gap-1">
          <Monitor className="w-4 h-4" /> Ordinateur
        </span>
      </div>
    </div>
  ),
};

/* ---------- Contenu des diaporamas ---------- */

interface Slide {
  title: string;
  text: string;
  art: React.ReactNode;
}

function slidesFor(audience: GuideAudience, studioName: string): Slide[] {
  if (audience === "client") {
    return [
      { title: "Écoutez", text: "Lancez la lecture. S’il y a plusieurs versions, passez de l’une à l’autre pour comparer.", art: <Illus.versions /> },
      {
        title: "Glissez sur l’onde pour noter",
        text: "Placez-vous à l’endroit précis du morceau, puis écrivez votre remarque ou enregistrez un message vocal. Pour être pile au bon moment, éloignez le doigt de l’onde en glissant : le déplacement devient 10 fois plus fin.",
        art: <Illus.note />,
      },
      { title: "Envoyez vos retours", text: `Un seul bouton : ${studioName} reçoit toutes vos notes d’un coup et vous répond ici.`, art: <Illus.send /> },
      { title: "Validez le mix", text: "Quand tout vous convient, validez la version finale. Aucun compte à créer.", art: <Illus.approve /> },
      {
        title: "Réglez, téléchargez",
        text: `Payez ${studioName} directement (virement, PayPal…) avec les coordonnées affichées, puis touchez « J’ai payé ». Dès qu’il confirme, le bip disparaît et le master se télécharge.`,
        art: <Illus.pay side="client" />,
      },
      {
        title: "Restez prévenu",
        text: "Touchez la cloche en haut : une notification à chaque nouvelle version ou réponse. Sur iPhone, ajoutez d’abord l’écoute à l’écran d’accueil.",
        art: <Illus.notif title={`${studioName} · Nuit Blanche`} body="Nouvelle version prête : V3 · à écouter" />,
      },
    ];
  }
  return [
    {
      title: "Déposez votre mix",
      text: "« Nouveau projet », puis choisissez le fichier : le titre et le BPM se remplissent seuls. Ajoutez un prix pour être payé avant de livrer.",
      art: <Illus.upload />,
    },
    {
      title: "Envoyez le lien",
      text: "WhatsApp, SMS, e-mail ou copier : votre client écoute dans son navigateur, sans compte ni appli à installer.",
      art: <Illus.share />,
    },
    {
      title: "Des notes à la seconde près",
      text: "Le client touche l’onde au bon moment et écrit ou parle. Fini les « vers la 2e minute, le truc là ».",
      art: <Illus.note />,
    },
    {
      title: "Répondez, livrez la suite",
      text: "Répondez à chaque note, envoyez la version suivante. Les tours de révision sont comptés pour vous.",
      art: <Illus.versions />,
    },
    {
      title: "Notes dans votre MAO",
      text: "Exportez les notes en marqueurs (MIDI ou script Reaper) : elles tombent pile au bon endroit dans votre session.",
      art: <Illus.daw />,
    },
    {
      title: "Validé, payé, livré",
      text: "Le client valide puis vous paie directement, avec les coordonnées de « Ma page client ». Argent reçu ? « Marquer comme payé » : le master se débloque et il est prévenu.",
      art: <Illus.pay side="studio" />,
    },
    {
      title: "Ne ratez rien",
      text: "Installez .wave sur votre téléphone et activez les notifications dans « Alertes » : notes, messages, validation, paiement.",
      art: <Illus.notif title=".wave · Nuit Blanche" body="Lucas a envoyé ses retours · tour 1 sur 2" />,
    },
  ];
}

/* ---------- Diaporama ---------- */

export default function GuideSlideshow({
  open,
  onClose,
  audience,
  studioName = "Le studio",
}: {
  open: boolean;
  onClose: () => void;
  audience: GuideAudience;
  studioName?: string;
}) {
  const slides = useMemo(() => slidesFor(audience, studioName), [audience, studioName]);
  const [index, setIndex] = useState(0);
  const trackRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) setIndex(0);
  }, [open]);

  const goTo = (i: number) => {
    const next = Math.max(0, Math.min(slides.length - 1, i));
    setIndex(next);
    const el = trackRef.current;
    if (el) el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
  };

  const onScroll = () => {
    const el = trackRef.current;
    if (!el || !el.clientWidth) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    if (i !== index) setIndex(i);
  };

  const last = index === slides.length - 1;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Mode d’emploi"
      description={audience === "client" ? "Votre écoute en 6 étapes." : ".wave en 7 étapes."}
    >
      <div
        role="region"
        aria-roledescription="diaporama"
        aria-label="Mode d’emploi"
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") {
            e.preventDefault();
            goTo(index + 1);
          } else if (e.key === "ArrowLeft") {
            e.preventDefault();
            goTo(index - 1);
          }
        }}
      >
        <div
          ref={trackRef}
          onScroll={onScroll}
          tabIndex={0}
          aria-label="Étapes : faites glisser ou utilisez les flèches"
          className="rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 flex overflow-x-auto snap-x snap-mandatory scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden -mx-1"
        >
          {slides.map((s, i) => (
            <section
              key={s.title}
              role="group"
              aria-roledescription="diapositive"
              aria-label={`${i + 1} sur ${slides.length} : ${s.title}`}
              aria-hidden={i !== index}
              className="w-full shrink-0 snap-center px-1"
            >
              <div aria-hidden="true">{s.art}</div>
              <p className="mt-4 text-xs font-bold uppercase tracking-wide text-muted">
                Étape {i + 1} sur {slides.length}
              </p>
              <h3 className="mt-0.5 font-display uppercase text-3xl leading-none text-ink">{s.title}</h3>
              <p className="mt-2 text-base text-muted">{s.text}</p>
            </section>
          ))}
        </div>

        <div className="mt-5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => goTo(index - 1)}
            disabled={index === 0}
            aria-label="Étape précédente"
            className="grid place-items-center w-11 h-11 rounded-full border border-stone text-ink disabled:opacity-30"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>
          <div className="flex items-center gap-0.5 min-w-0">
            {slides.map((s, i) => (
              <button
                key={s.title}
                type="button"
                onClick={() => goTo(i)}
                aria-label={`Aller à l’étape ${i + 1} : ${s.title}`}
                aria-current={i === index ? "step" : undefined}
                className="grid place-items-center w-5 h-11"
              >
                <span className={`block h-2 rounded-full transition-all ${i === index ? "w-5 bg-ink" : "w-2 bg-stoneStrong"}`} />
              </button>
            ))}
          </div>
          {last ? (
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 whitespace-nowrap min-h-[44px] px-5 rounded-full bg-pop text-jet text-sm font-bold hover:bg-popSoft"
            >
              C’est parti
            </button>
          ) : (
            <button
              type="button"
              onClick={() => goTo(index + 1)}
              aria-label="Étape suivante"
              className="grid place-items-center w-11 h-11 rounded-full bg-ink text-onInk"
            >
              <ArrowRight className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </Dialog>
  );
}
