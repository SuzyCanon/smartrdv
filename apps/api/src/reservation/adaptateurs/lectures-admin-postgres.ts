/** Lectures seules pour l'écran admin « Paiements à vérifier ». */
import type pg from "pg";
import { verificationEnRetard, type StatutPaiement } from "../domaine/regles-reservation.js";

export interface LignePaiementAdmin {
  id: string;
  statut: StatutPaiement;
  operateur: "mtn" | "orange";
  reference: string;
  montantFcfa: number;
  soumisLe: Date;
  echeance: Date;
  enRetard: boolean;
  /** Nombre de fois où ce patient a tenté une référence déjà utilisée (journal d'audit). */
  tentativesEnDouble: number;
  patient: { prenom: string; nom: string; telephoneMasque: string | null };
  rendezVous: { id: string; debut: Date; medecin: string };
}

/** « +237650000101 » devient « +237 6•• •• 01 01 » : assez pour reconnaître, pas pour recopier. */
export function masquerTelephone(telephone: string | null): string | null {
  if (!telephone) return null;
  const n = telephone.replace("+237", "");
  return `+237 ${n.slice(0, 1)}•• •• ${n.slice(5, 7)} ${n.slice(7, 9)}`;
}

export class LecturesAdminPostgres {
  constructor(private readonly pool: pg.Pool) {}

  async paiements(statut: StatutPaiement, maintenant: Date): Promise<LignePaiementAdmin[]> {
    const resultat = await this.pool.query(
      `SELECT pf.id, pf.statut, pf.operateur, pf.reference, pf.montant_fcfa, pf.soumis_le, pf.echeance,
              p.prenom, p.nom, u.telephone,
              rv.id AS rdv_id, c.debut, m.prenom AS medecin_prenom, m.nom AS medecin_nom,
              (SELECT count(*)::int FROM journal_audit j
                WHERE j.action = 'paiement.reference_en_double' AND j.acteur_id = rv.patient_id) AS tentatives
         FROM paiement_frais pf
         JOIN rendez_vous rv ON rv.id = pf.rendez_vous_id
         JOIN creneau c      ON c.id = rv.creneau_id
         JOIN medecin m      ON m.utilisateur_id = c.medecin_id
         JOIN patient p      ON p.utilisateur_id = rv.patient_id
         JOIN utilisateur u  ON u.id = rv.patient_id
        WHERE pf.statut = $1
        ORDER BY CASE WHEN $1 = 'a_verifier' THEN pf.echeance END ASC, pf.soumis_le DESC
        LIMIT 100`,
      [statut],
    );
    return resultat.rows.map((ligne) => ({
      id: ligne.id,
      statut: ligne.statut,
      operateur: ligne.operateur,
      reference: ligne.reference,
      montantFcfa: ligne.montant_fcfa,
      soumisLe: ligne.soumis_le,
      echeance: ligne.echeance,
      enRetard: ligne.statut === "a_verifier" && verificationEnRetard(ligne.echeance, maintenant),
      tentativesEnDouble: ligne.tentatives,
      patient: { prenom: ligne.prenom, nom: ligne.nom, telephoneMasque: masquerTelephone(ligne.telephone) },
      rendezVous: { id: ligne.rdv_id, debut: ligne.debut, medecin: `Dr ${ligne.medecin_prenom} ${ligne.medecin_nom}` },
    }));
  }

  /** Les chiffres en haut de l'écran. */
  async indicateurs(maintenant: Date) {
    const resultat = await this.pool.query<{ a_verifier: number; en_retard: number; refuses_30j: number; doublons_7j: number }>(
      `SELECT
         (SELECT count(*)::int FROM paiement_frais WHERE statut = 'a_verifier') AS a_verifier,
         (SELECT count(*)::int FROM paiement_frais WHERE statut = 'a_verifier' AND echeance < $1) AS en_retard,
         (SELECT count(*)::int FROM paiement_frais WHERE statut = 'rejete' AND verifie_le > $1::timestamptz - interval '30 days') AS refuses_30j,
         (SELECT count(*)::int FROM journal_audit WHERE action = 'paiement.reference_en_double'
            AND cree_le > $1::timestamptz - interval '7 days') AS doublons_7j`,
      [maintenant],
    );
    const ligne = resultat.rows[0]!;
    return {
      aVerifier: ligne.a_verifier,
      enRetard: ligne.en_retard,
      refuses30Jours: ligne.refuses_30j,
      referencesEnDouble7Jours: ligne.doublons_7j,
    };
  }
}
