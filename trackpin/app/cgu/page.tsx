import type { Metadata } from "next";
import LegalPage, { L, Section } from "@/components/LegalPage";
import { isNonProfessional } from "@/lib/legal";

export const metadata: Metadata = { title: "Conditions d’utilisation · TrackPin" };

export default function CGU() {
  return (
    <LegalPage
      title="Conditions d’utilisation"
      intro="Ces conditions s’appliquent aux studios qui créent un compte TrackPin et aux clients qui ouvrent un lien d’écoute."
    >
      <Section title="1. Le service">
        <p>
          TrackPin permet à un studio (ingé son, beatmaker, studio d’enregistrement) de faire écouter ses mixs à ses clients, de recevoir
          des notes horodatées, d’obtenir une validation et de livrer le master après règlement. Le client n’a pas besoin de compte.
        </p>
      </Section>

      <Section title="2. Bêta gratuite">
        <p>
          Pendant la bêta, le service est gratuit pour les studios. Il peut évoluer, et une offre payante pourra être proposée : vous en
          serez informé au moins 30 jours à l’avance, sans engagement de votre part.
        </p>
      </Section>

      <Section title="3. Compte du studio">
        <p>
          Vous êtes responsable de la confidentialité de votre mot de passe et de l’usage de votre compte. Les liens d’écoute sont privés :
          toute personne qui possède un lien peut l’ouvrir, partagez-le uniquement avec votre client.
        </p>
      </Section>

      <Section title="4. Contenus">
        <p>
          Vous garantissez détenir les droits nécessaires sur les fichiers que vous déposez (morceaux, voix, samples, logo). Vous restez
          propriétaire de vos contenus ; vous autorisez seulement TrackPin à les stocker et à les diffuser à vos clients pour fournir le
          service. Sont interdits les contenus illicites, contrefaisants ou portant atteinte aux droits d’autrui.
        </p>
      </Section>

      <Section title="5. Paiement des masters">
        <p>
          Le vendeur du master est le studio : il fixe son prix et encaisse le paiement directement sur son propre compte Stripe. Il reste
          seul responsable de sa TVA, de ses factures et des éventuels remboursements. TrackPin fournit l’outil et ne détient jamais
          l’argent ; une commission éventuelle est indiquée au studio avant qu’il active ses paiements. Le master est mis à disposition du
          client dès la confirmation du paiement.
        </p>
        <p>
          Les services de paiement des studios sont fournis par Stripe et soumis à l’
          <a href="https://stripe.com/fr/legal/connect-account" className="underline underline-offset-2" target="_blank" rel="noopener noreferrer">
            Accord sur les comptes connectés Stripe
          </a>
          , qui inclut les Conditions d’utilisation de Stripe. En activant ses paiements, le studio accepte ces conditions et autorise
          TrackPin à transmettre à Stripe les informations nécessaires à son compte.
        </p>
        <p>
          Le master étant un contenu numérique fourni immédiatement après paiement, le client accepte, en réglant, que sa livraison commence
          aussitôt et renonce à son droit de rétractation (article L221-28 du Code de la consommation).
        </p>
      </Section>

      <Section title="6. E-mails au client">
        <p>
          Le studio qui renseigne l’adresse e-mail de son client s’engage à l’avoir obtenue de lui pour le suivi de son projet. Chaque
          e-mail contient un lien de désabonnement, que le studio ne peut pas annuler.
        </p>
      </Section>

      <Section title="7. Disponibilité et responsabilité">
        <p>
          Nous faisons le maximum pour que TrackPin reste disponible et vos fichiers en sécurité, sans pouvoir garantir une disponibilité
          totale. Gardez toujours une copie de vos fichiers originaux. Notre responsabilité est limitée aux dommages directs et prouvés.
        </p>
      </Section>

      <Section title="8. Fin d’utilisation">
        <p>
          Vous pouvez arrêter d’utiliser TrackPin et demander la suppression de votre compte à tout moment. Un compte qui ne respecte pas
          ces conditions peut être suspendu.
        </p>
      </Section>

      <Section title="9. Droit applicable">
        <p>
          Ces conditions sont soumises au droit français. En cas de litige, une solution amiable sera recherchée avant toute action
          {isNonProfessional() ? "" : " ; le consommateur peut recourir gratuitement à un médiateur de la consommation"}. Éditeur :{" "}
          <L field="publisher" />
          {isNonProfessional() ? " (pseudonyme), particulier éditant TrackPin à titre non professionnel" : ""}. Contact :{" "}
          <L field="contactEmail" />.
        </p>
      </Section>
    </LegalPage>
  );
}
