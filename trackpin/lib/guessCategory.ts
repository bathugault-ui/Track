import type { CommentCategory } from "@/lib/types";

/** Mots qui trahissent le sujet d'une note (comparés sans accents ni majuscules). */
const RULES: { category: CommentCategory; words: string[] }[] = [
  {
    category: "approved",
    words: ["parfait", "j aime", "jaime", "j adore", "super", "top", "genial", "nickel", "garde", "a garder", "valide", "love", "magnifique", "trop bien", "excellent", "👍", "🔥", "❤"],
  },
  {
    category: "vocal",
    words: ["voix", "vocal", "voc", "chant", "chanteur", "chanteuse", "lead", "choeur", "chœur", "backs", "back", "harmonie", "souffle", "sifflante", "sibilance", "auto-tune", "autotune", "tune", "couplet chante", "rap", "flow", "prise de voix", "doublage", "ad lib", "adlib"],
  },
  {
    category: "arrangement",
    words: ["basse", "bass", "808", "kick", "grosse caisse", "caisse claire", "snare", "clap", "batterie", "drums", "drum", "charley", "hi-hat", "hihat", "hat", "cymbale", "guitare", "piano", "synthe", "synth", "pad", "nappe", "instru", "beat", "sample", "clavier", "cordes", "violon", "cuivres", "percu", "melodie", "arpege", "riff"],
  },
  {
    category: "mix",
    words: ["fort", "volume", "niveau", "reverb", "reverbe", "delay", "echo", "compress", "eq", "aigu", "grave", "medium", "boueux", "sature", "distorsion", "panoramique", "stereo", "mono", "master", "mix", "fade", "balance"],
  },
];

const norm = (s: string) =>
  ` ${s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[’']/g, " ")
    .replace(/[^\p{L}\p{N}\p{Extended_Pictographic}-]+/gu, " ")} `;

/**
 * Devine le sujet d'une note d'après son texte (« la voix est trop forte » → Voix).
 * Renvoie null si rien de parlant : on garde alors le choix en cours.
 * Le sujet précis (voix, instru) l'emporte sur le mix ; un compliment l'emporte sur tout.
 */
export function guessCategory(text: string): CommentCategory | null {
  const t = norm(text);
  if (t.trim().length < 3 && !/\p{Extended_Pictographic}/u.test(t)) return null;
  const hit = (w: string) => {
    const n = norm(w).trim();
    return /\p{Extended_Pictographic}/u.test(n) ? t.includes(n) : t.includes(` ${n} `) || t.includes(` ${n}s `);
  };
  // Un compliment explicite, sans demande (« pas », « trop », « plus », « moins ») : à garder
  const asks = /\b(pas|trop|plus|moins|manque|baisser|monter|enlever|retirer)\b/.test(t);
  if (!asks && RULES[0].words.some(hit)) return "approved";
  for (const rule of RULES.slice(1)) if (rule.words.some(hit)) return rule.category;
  return null;
}
