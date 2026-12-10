/**
 * Informations légales de l'éditeur de .wave.
 * À compléter avant la mise en vente : tant qu'un champ est vide, les pages légales
 * l'affichent surligné « à compléter » (et /diagnostic le signale).
 */
export const LEGAL = {
  /**
   * « particulier » : éditeur non professionnel sous pseudonyme (art. 6, III-2 de la LCEN) ;
   * son identité est communiquée à l'hébergeur, ni SIRET ni adresse ne sont publiés.
   * Passer à « professionnel » dès la création d'une micro-entreprise ou d'une société.
   */
  status: "particulier" as "particulier" | "professionnel",
  /** Nom et prénom (entreprise individuelle / micro-entreprise), raison sociale, ou pseudonyme pour un particulier. */
  publisher: "Tisba",
  /** Ex : « Micro-entreprise », « SAS au capital de 1 000 € ». */
  legalForm: "",
  /** SIRET (14 chiffres) ou RCS. */
  siret: "",
  /** Adresse postale complète (ou adresse de domiciliation). */
  address: "",
  /** E-mail de contact affiché publiquement. */
  contactEmail: "pointwave12@gmail.com",
  /** Directeur de la publication (souvent le même que l'éditeur). */
  publicationDirector: "Tisba",
  /** TVA intracommunautaire, si l'entreprise en a un (sinon : « TVA non applicable, art. 293 B du CGI »). */
  vat: "",
  /** Date de dernière mise à jour des documents. */
  updatedAt: "10 décembre 2026",
} as const;

export type LegalField = Exclude<keyof typeof LEGAL, "status">;

export const isNonProfessional = () => LEGAL.status === "particulier";

/** Champs obligatoires encore vides. */
export const missingLegalFields = () =>
  ((isNonProfessional()
    ? ["publisher", "contactEmail", "publicationDirector"]
    : ["publisher", "legalForm", "siret", "address", "contactEmail", "publicationDirector"]) as LegalField[]).filter((k) => !LEGAL[k]);

/** Prestataires (sous-traitants au sens du RGPD). */
export const PROCESSORS = [
  {
    name: "Vercel Inc.",
    role: "Hébergement du site et des pages",
    where: "États-Unis (réseau mondial)",
    address: "440 N Barranca Ave #4133, Covina, CA 91723, États-Unis",
    url: "https://vercel.com",
  },
  {
    name: "Supabase Inc.",
    role: "Base de données, comptes et fichiers audio",
    where: "Union européenne (serveurs à Paris)",
    address: "970 Toa Payoh North #07-04, Singapour 318992",
    url: "https://supabase.com",
  },
  {
    name: "Stripe Payments Europe, Ltd.",
    role: "Paiement des masters et comptes de paiement des studios (vérification d'identité, versements)",
    where: "Union européenne (Irlande)",
    address: "1 Grand Canal Street Lower, Grand Canal Dock, Dublin, D02 H210, Irlande",
    url: "https://stripe.com/fr",
  },
  {
    name: "Resend",
    role: "Envoi des e-mails au client",
    where: "États-Unis",
    address: "",
    url: "https://resend.com",
  },
] as const;

export const LEGAL_ROUTES = {
  notice: "/mentions-legales",
  privacy: "/confidentialite",
  terms: "/cgu",
} as const;
