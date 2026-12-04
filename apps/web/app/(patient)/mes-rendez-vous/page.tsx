import { DELAI_ANNULATION_AVEC_CREDIT_HEURES } from "@smartrdv/shared";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BoutonAnnuler } from "../../../components/BoutonAnnuler";
import { Statut } from "../../../components/Statut";
import { appelApi } from "../../../lib/api";
import { formatJourHeure } from "../../../lib/format";
import type { RendezVous } from "../../../lib/types";

const ANNULABLES = new Set(["en_attente_paiement", "confirme"]);
const ACTIFS = new Set(["en_attente_paiement", "paiement_a_verifier", "confirme", "report_propose"]);

export default async function MesRendezVous({ searchParams }: { searchParams: Promise<{ annule?: string }> }) {
  const { annule } = await searchParams;
  const reponse = await appelApi<{ rendezVous: RendezVous[]; creditsDisponibles: number }>("/rendez-vous", { patient: true });
  if (!reponse.ok && reponse.statut === 401) redirect("/demo?retour=/mes-rendez-vous");
  if (!reponse.ok) return <p className="erreur">{reponse.message}</p>;

  const { rendezVous, creditsDisponibles } = reponse.donnees;
  const maintenant = Date.now();
  const estAVenir = (r: RendezVous) => ACTIFS.has(r.statut) && new Date(r.debut).getTime() > maintenant;
  const aVenir = rendezVous.filter(estAVenir).reverse();
  const historique = rendezVous.filter((r) => !estAVenir(r));

  return (
    <section>
      <h1>Mes rendez-vous</h1>
      {annule && (
        <p className="succes" role="status">
          {annule === "avec-credit" ? "Rendez-vous annulé. Un crédit de 500 FCFA a été ajouté à votre compte." : "Rendez-vous annulé."}
        </p>
      )}
      <p className="credits">
        Crédits disponibles : <strong>{creditsDisponibles}</strong> × 500 FCFA
      </p>
      {aVenir.length === 0 && (
        <p className="vide">
          Aucun rendez-vous à venir. <Link href="/">Trouver un médecin</Link>
        </p>
      )}
      <ul className="liste-rdv">
        {aVenir.map((r) => {
          const plusDe24h = new Date(r.debut).getTime() - maintenant > DELAI_ANNULATION_AVEC_CREDIT_HEURES * 3600_000;
          return (
            <li key={r.id} className="carte-rdv">
              <Statut statut={r.statut} />
              <Link href={`/rendez-vous/${r.id}`} className="quand">
                {formatJourHeure(r.debut)}
              </Link>
              <span>
                Dr {r.medecin.prenom} {r.medecin.nom} · {r.medecin.specialite} · {r.medecin.ville}
              </span>
              {r.statut === "en_attente_paiement" && (
                <Link href={`/rendez-vous/${r.id}`} className="principal petit">
                  Payer les 500 FCFA
                </Link>
              )}
              {ANNULABLES.has(r.statut) && <BoutonAnnuler rendezVousId={r.id} avecCredit={r.statut === "confirme" && plusDe24h} />}
            </li>
          );
        })}
      </ul>
      {historique.length > 0 && (
        <details>
          <summary>Historique : passés et annulés ({historique.length})</summary>
          <ul className="liste-rdv">
            {historique.map((r) => (
              <li key={r.id} className="carte-rdv passe">
                <Statut statut={r.statut} />
                <span className="quand">{formatJourHeure(r.debut)}</span>
                <span>
                  Dr {r.medecin.prenom} {r.medecin.nom} · {r.medecin.specialite}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
