import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { FormulairePaiement } from "../../../../components/FormulairePaiement";
import { Statut } from "../../../../components/Statut";
import { appelApi } from "../../../../lib/api";
import { formatHeure, formatJourHeure } from "../../../../lib/format";
import type { RendezVous } from "../../../../lib/types";

// Un rendez-vous : écran de paiement s'il attend les 500 FCFA, sinon son état.
export default async function PageRendezVous({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const rdv = await appelApi<RendezVous>(`/rendez-vous/${encodeURIComponent(id)}`, { patient: true });
  if (!rdv.ok && rdv.statut === 401) redirect("/demo");
  if (!rdv.ok && (rdv.statut === 404 || rdv.statut === 400)) notFound();
  if (!rdv.ok) return <p className="erreur">{rdv.message}</p>;
  const r = rdv.donnees;

  return (
    <section>
      <p className="fil">
        <Link href="/mes-rendez-vous">← Mes rendez-vous</Link>
      </p>
      <div className="resume">
        <Statut statut={r.statut} />
        <h1>{formatJourHeure(r.debut)}</h1>
        <p>
          Dr {r.medecin.prenom} {r.medecin.nom} · {r.medecin.specialite}
        </p>
        <p className="discret">
          {r.prestation} · {r.medecin.adresseCabinet}, {r.medecin.ville}
        </p>
      </div>

      {r.statut === "en_attente_paiement" && r.paiement && <FormulairePaiement rendezVousId={r.id} paiement={r.paiement} />}

      {r.statut === "paiement_a_verifier" && (
        <p className="info">
          Merci ! Votre référence est enregistrée. Un administrateur la vérifie avant{" "}
          <strong>{r.verificationAvant ? formatHeure(r.verificationAvant) : "2 h"}</strong>
          {r.verificationAvant ? ` (${formatJourHeure(r.verificationAvant)})` : ""}.
        </p>
      )}
      {r.statut === "confirme" && (
        <p className="info ok">
          Rendez-vous confirmé{r.payeAvecCredit ? " (payé avec un crédit)" : ""}. Vous recevrez un rappel par e-mail la veille et
          un SMS à confirmer en répondant « OUI ».
        </p>
      )}
      {r.statut === "reservation_expiree" && (
        <p className="info">
          Le paiement n'a pas été reçu dans les 15 minutes : le créneau a été libéré.{" "}
          <Link href={`/medecins/${r.medecin.id}`}>Choisir un autre créneau</Link>
        </p>
      )}
    </section>
  );
}
