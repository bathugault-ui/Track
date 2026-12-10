"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Check, ImagePlus, Play, Trash2 } from "lucide-react";
import Dialog from "@/components/Dialog";
import { StudioLogo } from "@/components/StudioBrand";
import { ACCENT_PRESETS, DEFAULT_ACCENT, brandStyle, isHexColor, wasAdjusted, type StudioBrand } from "@/lib/brand";

export interface StudioSavePayload {
  name: string;
  tagline: string;
  contact: string;
  payment_info: string;
  accent: string;
  /** Nouveau logo à envoyer, ou "remove" pour le retirer. */
  logo?: File | "remove";
}

interface StudioSettingsProps {
  open: boolean;
  onClose: () => void;
  studio: StudioBrand;
  onSave: (payload: StudioSavePayload) => Promise<void>;
}

const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];
const PREVIEW_BARS = [0.35, 0.6, 0.45, 0.8, 0.55, 0.9, 0.4, 0.7, 0.5, 0.85, 0.3, 0.65, 0.75, 0.45, 0.6, 0.35, 0.8, 0.5, 0.7, 0.4];

export default function StudioSettings({ open, onClose, studio, onSave }: StudioSettingsProps) {
  const [name, setName] = useState(studio.name);
  const [tagline, setTagline] = useState(studio.tagline || "");
  const [contact, setContact] = useState(studio.contact || "");
  const [paymentInfo, setPaymentInfo] = useState(studio.payment_info || "");
  const [accent, setAccent] = useState(isHexColor(studio.accent) ? studio.accent : DEFAULT_ACCENT);
  const [logo, setLogo] = useState<File | "remove" | undefined>();
  const [logoPreview, setLogoPreview] = useState<string | null>(studio.logo_url || null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Chaque ouverture repart des valeurs enregistrées
  useEffect(() => {
    if (!open) return;
    setName(studio.name);
    setTagline(studio.tagline || "");
    setContact(studio.contact || "");
    setPaymentInfo(studio.payment_info || "");
    setAccent(isHexColor(studio.accent) ? studio.accent : DEFAULT_ACCENT);
    setLogo(undefined);
    setLogoPreview(studio.logo_url || null);
    setError("");
  }, [open, studio]);

  useEffect(() => {
    if (!(logo instanceof File)) return;
    const url = URL.createObjectURL(logo);
    setLogoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [logo]);

  const preview: StudioBrand = useMemo(
    () => ({ name: name.trim() || "Votre studio", tagline, contact, accent, logo_url: logoPreview }),
    [name, tagline, contact, accent, logoPreview]
  );
  const isPreset = ACCENT_PRESETS.some((p) => p.hex.toLowerCase() === accent.toLowerCase());

  const pickLogo = (file: File | undefined) => {
    if (!file) return;
    if (!LOGO_TYPES.includes(file.type)) {
      setError("Logo : choisissez une image PNG, JPEG ou WebP.");
      return;
    }
    if (file.size > 1024 * 1024) {
      setError("Logo : 1 Mo maximum. Exportez-le plus petit (512 × 512 px suffit).");
      return;
    }
    setError("");
    setLogo(file);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Indiquez le nom de votre studio.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSave({ name: name.trim(), tagline: tagline.trim(), contact: contact.trim(), payment_info: paymentInfo.trim(), accent, logo });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "L’enregistrement a échoué.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title="Ma page client" description="Votre nom, votre logo et votre couleur, sur chaque lien envoyé à vos clients.">
      <form onSubmit={submit} className="space-y-5">
        {/* Aperçu en direct */}
        <div style={brandStyle(accent)} aria-label="Aperçu de la page client" role="img" className="rounded-2xl border border-stone overflow-hidden bg-alabaster">
          <div className="h-1.5 bg-brand" />
          <div className="bg-surface px-3 py-2.5 flex items-center gap-3 border-b border-stone">
            <StudioLogo studio={preview} />
            <div className="leading-tight min-w-0">
              <span className="block font-bold text-ink truncate">{preview.name}</span>
              <span className="block text-xs text-muted truncate">{tagline || "Espace d’écoute et de validation"}</span>
            </div>
          </div>
          <div className="p-3 flex items-center gap-3">
            <span className="w-11 h-11 rounded-xl bg-brandStrong text-white grid place-items-center shrink-0">
              <Play className="w-5 h-5 ml-0.5" />
            </span>
            <span className="flex-1 flex items-center gap-[3px] h-10">
              {PREVIEW_BARS.map((h, i) => (
                <span key={i} className={`flex-1 rounded-sm ${i < 9 ? "bg-brand" : "bg-stoneStrong/40"}`} style={{ height: `${h * 100}%` }} />
              ))}
            </span>
          </div>
        </div>

        <div>
          <label htmlFor="studio-name" className="block text-sm font-semibold text-ink mb-1.5">
            Nom du studio
          </label>
          <input
            id="studio-name"
            required
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="organization"
            className="w-full min-h-[48px] px-3.5 rounded-xl bg-surface border border-stoneStrong"
          />
        </div>

        <div>
          <label htmlFor="studio-tagline" className="block text-sm font-semibold text-ink mb-1.5">
            Phrase d’accroche <span className="font-normal text-muted">(facultatif)</span>
          </label>
          <input
            id="studio-tagline"
            maxLength={120}
            value={tagline}
            placeholder="Ex : Mixage & mastering à Lyon"
            onChange={(e) => setTagline(e.target.value)}
            className="w-full min-h-[48px] px-3.5 rounded-xl bg-surface border border-stoneStrong placeholder:text-muted"
          />
        </div>

        <div>
          <label htmlFor="studio-contact" className="block text-sm font-semibold text-ink mb-1.5">
            Contact affiché au client <span className="font-normal text-muted">(facultatif)</span>
          </label>
          <input
            id="studio-contact"
            maxLength={120}
            value={contact}
            placeholder="contact@monstudio.fr ou monstudio.fr"
            inputMode="email"
            autoCapitalize="none"
            onChange={(e) => setContact(e.target.value)}
            className="w-full min-h-[48px] px-3.5 rounded-xl bg-surface border border-stoneStrong placeholder:text-muted"
          />
        </div>

        <div>
          <label htmlFor="studio-payment-info" className="block text-sm font-semibold text-ink">
            Comment vous régler <span className="font-normal text-muted">(projets payants)</span>
          </label>
          <p id="studio-payment-info-hint" className="mt-0.5 mb-1.5 text-sm text-muted">
            Montré au client tant que le master n’est pas payé. Vous débloquez ensuite avec « Marquer comme payé ».
          </p>
          <textarea
            id="studio-payment-info"
            maxLength={400}
            rows={3}
            value={paymentInfo}
            aria-describedby="studio-payment-info-hint"
            placeholder={"Virement : FR76 1234 5678 9012 3456 7890 123\nPayPal : paypal.me/monstudio"}
            onChange={(e) => setPaymentInfo(e.target.value)}
            className="w-full px-3.5 py-3 rounded-xl bg-surface border border-stoneStrong placeholder:text-muted text-base"
          />
        </div>

        <fieldset>
          <legend className="block text-sm font-semibold text-ink mb-2">Couleur</legend>
          <div className="flex flex-wrap gap-2">
            {ACCENT_PRESETS.map((p) => {
              const selected = p.hex.toLowerCase() === accent.toLowerCase();
              return (
                <label
                  key={p.hex}
                  title={p.name}
                  className={`relative w-12 h-12 rounded-xl cursor-pointer grid place-items-center border-2 transition has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink ${
                    selected ? "border-ink" : "border-transparent"
                  }`}
                >
                  <input type="radio" name="studio-accent" value={p.hex} checked={selected} onChange={() => setAccent(p.hex)} className="sr-only" />
                  <span className="w-9 h-9 rounded-lg grid place-items-center" style={{ backgroundColor: p.hex }}>
                    {selected && <Check className="w-5 h-5 text-white drop-shadow" aria-hidden="true" />}
                  </span>
                  <span className="sr-only">{p.name}</span>
                </label>
              );
            })}
            <label
              className={`relative min-h-[48px] px-3 rounded-full cursor-pointer flex items-center gap-2 border-2 text-sm font-semibold text-ink has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink ${
                !isPreset ? "border-ink" : "border-stone"
              }`}
            >
              <input type="color" value={accent} onChange={(e) => setAccent(e.target.value)} className="w-8 h-8 rounded-md border-0 bg-transparent cursor-pointer" />
              Autre
            </label>
          </div>
          {wasAdjusted(accent) && (
            <p className="mt-2 text-sm text-muted">Couleur claire : elle est assombrie sur les boutons pour rester lisible.</p>
          )}
        </fieldset>

        <div>
          <span id="studio-logo-label" className="block text-sm font-semibold text-ink mb-1.5">
            Logo <span className="font-normal text-muted">(facultatif)</span>
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 min-h-[48px] px-4 rounded-full border border-stoneStrong bg-surface text-sm font-semibold text-ink cursor-pointer hover:bg-alabaster has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink">
              <ImagePlus className="w-4 h-4" aria-hidden="true" />
              {logoPreview ? "Changer le logo" : "Choisir une image"}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                aria-labelledby="studio-logo-label"
                className="sr-only"
                onChange={(e) => {
                  pickLogo(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
            {logoPreview && (
              <button
                type="button"
                onClick={() => {
                  setLogo("remove");
                  setLogoPreview(null);
                }}
                className="inline-flex items-center gap-2 min-h-[48px] px-4 rounded-full text-sm font-semibold text-muted hover:text-ink"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" /> Retirer
              </button>
            )}
          </div>
          <p className="mt-1 text-sm text-muted">PNG, JPEG ou WebP, carré de préférence, 1 Mo maximum. Sans logo, vos initiales s’affichent.</p>
        </div>

        {error && (
          <p role="alert" className="text-sm text-vermilionInk bg-orange-50 border border-orange-200 rounded-xl px-3.5 py-3">
            {error}
          </p>
        )}

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <button type="button" onClick={onClose} className="min-h-[48px] px-5 rounded-full border border-stone text-sm font-semibold text-ink">
            Annuler
          </button>
          <button type="submit" disabled={saving} className="min-h-[48px] px-6 rounded-full bg-ink text-onInk text-sm font-bold hover:bg-ink/90 disabled:opacity-60">
            {saving ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
