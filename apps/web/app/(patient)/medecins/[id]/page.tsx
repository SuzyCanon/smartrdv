import Link from "next/link";
import { notFound } from "next/navigation";
import { FormulaireReservation } from "../../../../components/FormulaireReservation";
import { appelApi, exigerPatient, patientConnecte } from "../../../../lib/api";
import type { FicheMedecin } from "../../../../lib/types";

// Fiche d'un médecin et réservation d'un créneau.
export default async function Fiche({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const fiche = await appelApi<FicheMedecin>(`/medecins/${encodeURIComponent(id)}`);
  if (!fiche.ok && (fiche.statut === 404 || fiche.statut === 400)) notFound();
  if (!fiche.ok) return <p className="erreur">{fiche.message}</p>;

  const connecte = await patientConnecte();
  const mesRdv = connecte ? await appelApi<{ creditsDisponibles: number }>("/rendez-vous", { patient: true }) : null;
  // Connecté chez Cognito mais pas encore inscrit : on l'envoie compléter son profil.
  if (mesRdv && !mesRdv.ok && mesRdv.type === "profil_a_completer") exigerPatient(mesRdv, `/medecins/${id}`);
  const m = fiche.donnees;

  return (
    <section>
      <p className="fil">
        <Link href="/">← Nouvelle recherche</Link>
      </p>
      <div className="fiche">
        <h1>
          Dr {m.prenom} {m.nom}
        </h1>
        <p>
          {m.specialite} · {m.ville}
        </p>
        <p className="discret">{m.adresseCabinet}</p>
        {m.presentation && <p>{m.presentation}</p>}
      </div>
      <FormulaireReservation
        fiche={m}
        connecte={connecte}
        creditsDisponibles={mesRdv?.ok ? mesRdv.donnees.creditsDisponibles : 0}
      />
      {m.avis.length > 0 && (
        <div className="avis">
          <h2>Avis de patients</h2>
          {m.avis.map((a, i) => (
            <blockquote key={i}>
              <span aria-label={`${a.note} sur 5`}>{"★".repeat(a.note)}</span> {a.commentaire}
            </blockquote>
          ))}
        </div>
      )}
    </section>
  );
}
