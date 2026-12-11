/** Types d'avis proposés aux testeurs. */
export const FEEDBACK_KINDS = [
  { id: "bug", label: "Un bug", emoji: "🐞", hint: "Qu’avez-vous fait, et que s’est-il passé ?" },
  { id: "idea", label: "Une idée", emoji: "💡", hint: "Qu’est-ce qui vous ferait gagner du temps ?" },
  { id: "love", label: "J’aime", emoji: "❤️", hint: "Qu’est-ce qui vous plaît le plus ?" },
  { id: "other", label: "Autre", emoji: "💬", hint: "Dites-nous tout." },
] as const;

export type FeedbackKind = (typeof FEEDBACK_KINDS)[number]["id"];
