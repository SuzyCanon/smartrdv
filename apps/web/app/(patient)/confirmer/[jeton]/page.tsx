import Link from "next/link";
import { notFound } from "next/navigation";
import { BoutonConfirmerPresence } from "../../../../components/BoutonConfirmerPresence";
import { appelApi } from "../../../../lib/api";
import { formatJourHeure } from "../../../../lib/format";

type Confirmation = { medecin: string; adresse: string; debut: string; presenceConfirmee: boolean; confirmable: boolean };

// Page ouverte depuis le lien de l'e-mail de rappel : le patient confirme sa présence d'un clic
// (remplace le SMS « OUI » pendant le pilote). Ouvrir la page ne confirme rien : il faut cliquer.
export default async function PageConfirmer({ params }: { params: Promise<{ jeton: string }> }) {
  const { jeton } = await params;
  const reponse = await appelApi<Confirmation>(`/confirmations/${encodeURIComponent(jeton)}`);
  if (!reponse.ok && reponse.statut === 404) notFound();
  if (!reponse.ok) return <p className="erreur">{reponse.message}</p>;
  const c = reponse.donnees;

  return (
    <section className="resume">
      <h1>{formatJourHeure(c.debut)}</h1>
      <p>{c.medecin}</p>
      <p className="discret">{c.adresse}</p>
      {c.presenceConfirmee ? (
        <p className="info ok">Merci ! Votre présence est confirmée. À bientôt.</p>
      ) : c.confirmable ? (
        <>
          <p>Merci de nous dire que vous serez bien là.</p>
          <BoutonConfirmerPresence jeton={jeton} />
        </>
      ) : (
        <p className="info">Ce rendez-vous ne peut plus être confirmé (annulé ou déjà passé).</p>
      )}
      <p className="discret">
        Un empêchement ? <Link href="/mes-rendez-vous">Annulez dans « Mes rendez-vous »</Link> pour libérer la place.
      </p>
    </section>
  );
}
