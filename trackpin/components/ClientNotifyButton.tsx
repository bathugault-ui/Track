"use client";

import { useState } from "react";
import { BellRing } from "lucide-react";
import Dialog from "@/components/Dialog";
import PhoneNotifications from "@/components/PhoneNotifications";
import ClientEmailField from "@/components/ClientEmailField";

/** Cloche de la page d'écoute : le client est prévenu sur son téléphone ou son ordinateur. */
export default function ClientNotifyButton({
  token,
  studioName,
  projectTitle,
  demo,
}: {
  token: string;
  studioName: string;
  projectTitle: string;
  demo?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Me prévenir des nouveautés"
        className="inline-flex items-center justify-center gap-2 min-h-[44px] min-w-[44px] px-2.5 rounded-full text-sm font-semibold text-ink hover:bg-surface transition"
      >
        <BellRing className="w-5 h-5" aria-hidden="true" />
        <span className="hidden sm:inline">Me prévenir</span>
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Me prévenir"
        description={`Soyez prévenu dès que ${studioName} envoie une nouvelle version, vous répond ou livre le master.`}
      >
        <PhoneNotifications
          clientToken={token}
          appLabel={projectTitle}
          demo={demo}
          description="Nouvelle version, réponse à vos notes, message, master prêt : même navigateur fermé."
          fake={{ title: `${studioName} · ${projectTitle}`, body: "Nouvelle version prête : V3 · à écouter" }}
          enabledInfo="C’est activé. Une notification d’essai arrive."
        />
        <ClientEmailField token={token} demo={demo} />
        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="min-h-[44px] px-5 rounded-full bg-ink text-onInk text-sm font-semibold hover:bg-ink/90"
          >
            Fermer
          </button>
        </div>
      </Dialog>
    </>
  );
}
