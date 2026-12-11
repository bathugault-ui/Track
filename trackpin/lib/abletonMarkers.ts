/**
 * Notes du client → repères (locators) dans une session Ableton Live (.als).
 *
 * On part du vrai fichier du studio (XML compressé en gzip) : on ajoute les repères
 * dans la liste <Locators> du set, sans rien toucher d'autre, puis on recompresse.
 * L'original n'est jamais modifié : le studio enregistre une copie.
 */
import type { TrackComment } from "@/lib/types";

/** Préfixe des repères ajoutés par .wave (permet de les remplacer au prochain export). */
export const WAVE_PREFIX = "◆ ";

export interface AlsMarker {
  sec: number;
  name: string;
}

const clock = (sec: number) => {
  const t = Math.max(0, Math.floor(sec));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
};

/** Notes encore ouvertes, dans l'ordre du morceau : « ◆ 0:32 Lucas : Plus fort ». */
export function markersFromComments(comments: TrackComment[]): AlsMarker[] {
  return comments
    .filter((c) => !c.parent_id && !c.resolved)
    .sort((a, b) => a.timestamp_sec - b.timestamp_sec)
    .map((c) => {
      const text = (c.content || (c.voice_path ? "note vocale" : "note")).replace(/\s+/g, " ").trim();
      const name = `${WAVE_PREFIX}${clock(c.timestamp_sec)} ${c.author_name} : ${text}`;
      return { sec: c.timestamp_sec, name: name.length > 90 ? `${name.slice(0, 89)}…` : name };
    });
}

const isGzip = (b: Uint8Array) => b.length > 2 && b[0] === 0x1f && b[1] === 0x8b;

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

/** Lit un .als (gzip, ou XML brut pour les très vieux sets). */
export async function readAls(file: Blob): Promise<string> {
  const raw = new Uint8Array(await file.arrayBuffer());
  const xml = isGzip(raw) ? await pipe(raw, new DecompressionStream("gzip")) : raw;
  const text = new TextDecoder("utf-8").decode(xml);
  if (!/<Ableton[\s>]/.test(text) || !/<LiveSet[\s>]/.test(text)) throw new Error("Ce fichier n’est pas une session Ableton Live (.als).");
  return text;
}

export async function writeAls(xml: string): Promise<Blob> {
  const gz = await pipe(new TextEncoder().encode(xml), new CompressionStream("gzip"));
  return new Blob([gz as BlobPart], { type: "application/octet-stream" });
}

/** Tempo du set (curseur du tempo principal), sinon null. */
export function alsTempo(xml: string): number | null {
  const m = xml.match(/<Tempo>[\s\S]*?<Manual Value="([\d.]+)"/);
  const v = m ? Number(m[1]) : NaN;
  return v >= 20 && v <= 999 ? v : null;
}

const attr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Ajoute les repères (remplace ceux d'un export précédent de .wave, garde ceux du studio).
 * Le temps des repères est en temps (beats) au tempo du set ; startSec décale si le mix
 * ne commence pas au début de l'arrangement.
 */
export function addLocators(xml: string, markers: AlsMarker[], bpm: number, startSec = 0): { xml: string; added: number } {
  const block = /<Locators>(\s*)<Locators(\s*\/>|>([\s\S]*?)<\/Locators>)(\s*)<\/Locators>/;
  const m = xml.match(block);
  if (!m) throw new Error("Liste des repères introuvable dans cette session.");
  const inner = m[3] || "";
  // Repères existants : on garde ceux du studio, on retire les anciens repères .wave
  const existing = inner.match(/<Locator Id="\d+">[\s\S]*?<\/Locator>/g) || [];
  const kept = existing.filter((l) => !l.includes(`Value="${WAVE_PREFIX}`));
  const ids = existing.map((l) => Number(l.match(/Id="(\d+)"/)?.[1] || 0));
  let next = ids.length ? Math.max(...ids) + 1 : 0;
  const beatsPerSec = bpm / 60;
  const added = markers.map((mk) => {
    const beats = Math.max(0, (mk.sec + startSec) * beatsPerSec);
    return (
      `<Locator Id="${next++}">` +
      `<LomId Value="0" />` +
      `<Time Value="${Number(beats.toFixed(4))}" />` +
      `<Name Value="${attr(mk.name)}" />` +
      `<Annotation Value="" />` +
      `<IsSongStart Value="false" />` +
      `</Locator>`
    );
  });
  const all = [...kept, ...added];
  const replaced = `<Locators>${m[1]}<Locators>${all.join("")}</Locators>${m[4]}</Locators>`;
  return { xml: xml.replace(block, replaced), added: added.length };
}

/** Nom de la copie : « Nuit Blanche.als » → « Nuit Blanche + notes.als ». */
export const copyName = (name: string) => name.replace(/(\s\+ notes)?\.als$/i, "") + " + notes.als";
