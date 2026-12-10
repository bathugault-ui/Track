import type { Metadata } from "next";
import LegalPage, { L, Section } from "@/components/LegalPage";
import { LEGAL, PROCESSORS, isNonProfessional } from "@/lib/legal";

export const metadata: Metadata = { title: "Mentions légales · TrackPin" };

export default function MentionsLegales() {
  const host = PROCESSORS[0];
  const data = PROCESSORS[1];
  const contact = LEGAL.contactEmail ? (
    <a className="underline underline-offset-2" href={`mailto:${LEGAL.contactEmail}`}>
      {LEGAL.contactEmail}
    </a>
  ) : (
    <L field="contactEmail" />
  );
  return (
    <LegalPage title="Mentions légales">
      <Section title="Éditeur du site">
        {isNonProfessional() ? (
          <>
            <p>
              TrackPin est édité par <strong><L field="publisher" /></strong> (pseudonyme), particulier agissant à titre non
              professionnel.
            </p>
            <p>
              Conformément à l’article 6, III-2 de la loi n° 2004-575 du 21 juin 2004 pour la confiance dans l’économie numérique,
              l’éditeur a choisi de ne pas rendre publics son nom et son adresse : ces informations ont été communiquées à l’hébergeur
              ci-dessous, qui peut les transmettre sur demande de l’autorité judiciaire.
            </p>
            <p>
              Contact : {contact}
              <br />
              Directeur de la publication : <L field="publicationDirector" />
            </p>
          </>
        ) : (
          <>
            <p>
              <L field="publisher" /> · <L field="legalForm" />
              <br />
              SIRET : <L field="siret" />
              <br />
              Adresse : <L field="address" />
              <br />
              Contact : {contact}
              <br />
              TVA : <L field="vat" fallback="TVA non applicable, article 293 B du CGI" />
            </p>
            <p>
              Directeur de la publication : <L field="publicationDirector" />
            </p>
          </>
        )}
      </Section>

      <Section title="Hébergement">
        <p>
          Site hébergé par <strong>{host.name}</strong>, {host.address} ({host.url}).
        </p>
        <p>
          Données et fichiers audio hébergés par <strong>{data.name}</strong>, {data.address} ({data.url}), sur des serveurs situés dans
          l’Union européenne (Paris).
        </p>
      </Section>

      <Section title="Propriété intellectuelle">
        <p>
          La marque TrackPin, le site et son code sont la propriété de l’éditeur. Les morceaux, fichiers audio, logos et textes déposés
          par les studios restent la propriété de leurs auteurs ou ayants droit : TrackPin ne s’en attribue aucun droit.
        </p>
      </Section>

      <Section title="Signaler un contenu">
        <p>
          Pour signaler un contenu illicite (contrefaçon, atteinte aux droits d’un artiste…), écrivez à l’adresse de contact ci-dessus
          en précisant le lien concerné. Il sera examiné et, si nécessaire, retiré rapidement.
        </p>
      </Section>
    </LegalPage>
  );
}
