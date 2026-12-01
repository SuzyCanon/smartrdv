/** Lectures seules pour l'écran « Mes rendez-vous » du patient. */
import { DELAI_SAISIE_PAIEMENT_MINUTES } from "@smartrdv/shared";
import type pg from "pg";
import type { StatutRendezVous } from "../domaine/regles-reservation.js";

export interface LigneMesRendezVous {
  id: string;
  /** Une garde de 15 min dépassée est affichée « expirée », même si la base ne l'a pas encore notée. */
  statut: StatutRendezVous;
  debut: Date;
  fin: Date;
  creeLe: Date;
  medecin: { id: string; prenom: string; nom: string; specialite: string; ville: string; adresseCabinet: string };
  prestation: string;
  payeAvecCredit: boolean;
  /** Échéance de vérification par l'administrateur, si une référence a été saisie. */
  verificationAvant: Date | null;
}

export class LecturesRendezVousPostgres {
  constructor(private readonly pool: pg.Pool) {}

  async mesRendezVous(patientId: string, maintenant: Date, rendezVousId?: string): Promise<LigneMesRendezVous[]> {
    const r = await this.pool.query(
      `SELECT rv.id,
              CASE WHEN rv.statut = 'en_attente_paiement'
                         AND rv.cree_le <= $2::timestamptz - make_interval(mins => $3)
                   THEN 'reservation_expiree' ELSE rv.statut::text END AS statut,
              c.debut, c.fin, rv.cree_le,
              m.utilisateur_id AS medecin_id, m.prenom, m.nom, s.libelle AS specialite, m.ville, m.adresse_cabinet,
              p.libelle AS prestation,
              EXISTS (SELECT 1 FROM credit cr WHERE cr.utilise_par_rdv_id = rv.id) AS paye_avec_credit,
              pf.echeance AS verification_avant
         FROM rendez_vous rv
         JOIN creneau c     ON c.id = rv.creneau_id
         JOIN medecin m     ON m.utilisateur_id = c.medecin_id
         JOIN specialite s  ON s.id = m.specialite_id
         JOIN prestation p  ON p.id = rv.prestation_id
         LEFT JOIN paiement_frais pf ON pf.rendez_vous_id = rv.id
        WHERE rv.patient_id = $1 AND ($4::uuid IS NULL OR rv.id = $4)
        ORDER BY c.debut DESC
        LIMIT 50`,
      [patientId, maintenant, DELAI_SAISIE_PAIEMENT_MINUTES, rendezVousId ?? null],
    );
    return r.rows.map((l) => ({
      id: l.id,
      statut: l.statut,
      debut: l.debut,
      fin: l.fin,
      creeLe: l.cree_le,
      medecin: {
        id: l.medecin_id,
        prenom: l.prenom,
        nom: l.nom,
        specialite: l.specialite,
        ville: l.ville,
        adresseCabinet: l.adresse_cabinet,
      },
      prestation: l.prestation,
      payeAvecCredit: l.paye_avec_credit,
      verificationAvant: l.verification_avant,
    }));
  }

  async creditsDisponibles(patientId: string): Promise<number> {
    const r = await this.pool.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM credit WHERE patient_id = $1 AND utilise_par_rdv_id IS NULL",
      [patientId],
    );
    return r.rows[0]?.n ?? 0;
  }
}
