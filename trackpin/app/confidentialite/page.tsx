import type { Metadata } from "next";
import LegalPage, { L, Section } from "@/components/LegalPage";
import { LEGAL, PROCESSORS, isNonProfessional } from "@/lib/legal";

export const metadata: Metadata = { title: "Confidentialité · TrackPin" };

const cell = "py-2 pr-3 align-top border-b border-stone";

export default function Confidentialite() {
  return (
    <LegalPage
      title="Politique de confidentialité"
      intro="TrackPin collecte le strict nécessaire pour faire écouter, valider et livrer des mixs. Aucune donnée n’est vendue ni utilisée pour de la publicité."
    >
      <Section title="Responsable du traitement">
        <p>
          {isNonProfessional() ? (
            <>
              <L field="publisher" /> (pseudonyme de l’éditeur, particulier). Contact : <L field="contactEmail" />.
            </>
          ) : (
            <>
              <L field="publisher" />, <L field="address" />. Contact : <L field="contactEmail" />.
            </>
          )}
        </p>
        <p>
          Pour les données des clients d’un studio (nom, notes, adresse e-mail), le <strong>studio</strong> décide de leur usage et en
          est responsable ; TrackPin agit pour son compte, comme sous-traitant.
        </p>
      </Section>

      <Section title="Données collectées et pourquoi">
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Tableau des données collectées">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="text-muted">
                <th scope="col" className={cell}>Qui</th>
                <th scope="col" className={cell}>Données</th>
                <th scope="col" className={cell}>Pourquoi</th>
                <th scope="col" className={cell}>Conservation</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className={cell}>Studio</td>
                <td className={cell}>E-mail, mot de passe (chiffré), nom du studio, logo, couleur, contact</td>
                <td className={cell}>Créer et gérer le compte (exécution du contrat)</td>
                <td className={cell}>Jusqu’à la suppression du compte</td>
              </tr>
              <tr>
                <td className={cell}>Studio</td>
                <td className={cell}>Fichiers audio, versions, masters, notes</td>
                <td className={cell}>Fournir le service d’écoute et de livraison</td>
                <td className={cell}>Jusqu’à la suppression du projet ou du compte</td>
              </tr>
              <tr>
                <td className={cell}>Studio</td>
                <td className={cell}>
                  Compte de paiement : identifiant Stripe, pays, état de vérification. Identité et IBAN sont saisis chez Stripe, jamais
                  chez TrackPin
                </td>
                <td className={cell}>Verser au studio les paiements de ses clients (exécution du contrat)</td>
                <td className={cell}>Jusqu’à la suppression du compte</td>
              </tr>
              <tr>
                <td className={cell}>Client du studio</td>
                <td className={cell}>Nom saisi, notes, messages, validation (nom, date, version)</td>
                <td className={cell}>Échanger avec le studio et garder la preuve de validation</td>
                <td className={cell}>Durée du projet</td>
              </tr>
              <tr>
                <td className={cell}>Client du studio</td>
                <td className={cell}>Date d’ouverture du lien et versions écoutées (sans adresse IP ni appareil)</td>
                <td className={cell}>Indiquer au studio si son envoi a été vu (intérêt légitime du suivi de la commande)</td>
                <td className={cell}>Durée du projet</td>
              </tr>
              <tr>
                <td className={cell}>Client du studio</td>
                <td className={cell}>Adresse e-mail (fournie par le studio)</td>
                <td className={cell}>Prévenir des nouvelles versions, réponses et du master prêt</td>
                <td className={cell}>Durée du projet ; désabonnement en un clic dans chaque e-mail</td>
              </tr>
              <tr>
                <td className={cell}>Client du studio</td>
                <td className={cell}>Paiement</td>
                <td className={cell}>Régler le master : traité par Stripe, TrackPin ne voit jamais la carte bancaire</td>
                <td className={cell}>Référence de commande, durée légale comptable</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Cookies et stockage">
        <p>
          Aucun cookie publicitaire ni de mesure d’audience. Le navigateur garde seulement la session de connexion du studio, le thème
          choisi (clair ou sombre) et, côté client, le prénom saisi pour la messagerie : ils sont indispensables au fonctionnement et
          ne demandent pas de consentement.
        </p>
      </Section>

      <Section title="Prestataires">
        <ul className="list-disc pl-5 space-y-1">
          {PROCESSORS.map((p) => (
            <li key={p.name}>
              <strong>{p.name}</strong> : {p.role} ({p.where})
            </li>
          ))}
        </ul>
        <p>
          Les transferts hors de l’Union européenne sont encadrés par les clauses contractuelles types de la Commission européenne (ou le
          cadre UE–États-Unis de protection des données) proposées par ces prestataires.
        </p>
      </Section>

      <Section title="Vos droits">
        <p>
          Vous pouvez accéder à vos données, les corriger, les supprimer, vous opposer à leur traitement, en limiter l’usage ou les
          récupérer : écrivez à <L field="contactEmail" />. Réponse sous un mois au plus.
        </p>
        <p>
          Client d’un studio : adressez-vous d’abord au studio, ou à nous, nous transmettrons. Vous pouvez aussi saisir la CNIL
          (www.cnil.fr).
        </p>
        {!LEGAL.contactEmail && <p className="text-sm text-muted">Adresse de contact à compléter avant la mise en ligne.</p>}
      </Section>
    </LegalPage>
  );
}
