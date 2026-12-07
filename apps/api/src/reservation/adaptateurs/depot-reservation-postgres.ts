/**
 * Adaptateur PostgreSQL du port DepotReservation : les requêtes SQL du parcours de réservation.
 * Toutes les valeurs passent par des paramètres ($1, $2...) : jamais de texte collé dans le SQL,
 * ce qui empêche les injections SQL.
 */
import type { OperateurMobileMoney } from "@smartrdv/shared";
import type pg from "pg";
import { ErreurMetier } from "../../commun/erreur-metier.js";
import type { StatutPaiement, StatutRendezVous } from "../domaine/regles-reservation.js";
import type { DepotReservation, TransactionReservation } from "../ports/index.js";

/** Statuts qui « occupent » un créneau et comptent dans la limite de 2 rendez-vous à venir. */
export const STATUTS_ACTIFS_SQL = `('en_attente_paiement', 'paiement_a_verifier', 'confirme', 'report_propose')`;

/** Vrai si l'erreur PostgreSQL vient de la contrainte d'unicité `contrainte`. */
function violeContrainte(erreur: unknown, contrainte: string): boolean {
  const e = erreur as { code?: string; constraint?: string };
  return e?.code === "23505" && e.constraint === contrainte;
}

class TransactionPostgres implements TransactionReservation {
  constructor(private readonly client: pg.PoolClient) {}

  async verrouillerPatient(patientId: string) {
    const resultat = await this.client.query("SELECT 1 FROM patient WHERE utilisateur_id = $1 FOR UPDATE", [patientId]);
    return resultat.rowCount === 1;
  }

  async lireCreneau(creneauId: string) {
    const resultat = await this.client.query<{ id: string; medecin_id: string; debut: Date; valide: boolean }>(
      `SELECT c.id, c.medecin_id, c.debut, (m.statut = 'valide') AS valide
         FROM creneau c JOIN medecin m ON m.utilisateur_id = c.medecin_id
        WHERE c.id = $1`,
      [creneauId],
    );
    const ligne = resultat.rows[0];
    return ligne ? { id: ligne.id, medecinId: ligne.medecin_id, debut: ligne.debut, medecinValide: ligne.valide } : null;
  }

  async lirePrestation(prestationId: string) {
    const resultat = await this.client.query<{ id: string; medecin_id: string; active: boolean }>(
      "SELECT id, medecin_id, active FROM prestation WHERE id = $1",
      [prestationId],
    );
    const ligne = resultat.rows[0];
    return ligne ? { id: ligne.id, medecinId: ligne.medecin_id, active: ligne.active } : null;
  }

  async expirerGardesDepassees(creneauId: string, limite: Date) {
    await this.client.query(
      `UPDATE rendez_vous SET statut = 'reservation_expiree'
        WHERE creneau_id = $1 AND statut = 'en_attente_paiement' AND cree_le <= $2`,
      [creneauId, limite],
    );
  }

  async compterRdvAVenir(patientId: string, maintenant: Date, limiteGarde: Date) {
    const resultat = await this.client.query<{ n: number }>(
      `SELECT count(*)::int AS n
         FROM rendez_vous rv JOIN creneau c ON c.id = rv.creneau_id
        WHERE rv.patient_id = $1
          AND c.debut > $2
          AND rv.statut IN ${STATUTS_ACTIFS_SQL}
          AND NOT (rv.statut = 'en_attente_paiement' AND rv.cree_le <= $3)`,
      [patientId, maintenant, limiteGarde],
    );
    return resultat.rows[0]?.n ?? 0;
  }

  async prendreCreditDisponible(patientId: string) {
    const resultat = await this.client.query<{ id: string }>(
      `SELECT id FROM credit
        WHERE patient_id = $1 AND utilise_par_rdv_id IS NULL
        ORDER BY cree_le LIMIT 1 FOR UPDATE`,
      [patientId],
    );
    return resultat.rows[0]?.id ?? null;
  }

  async creerRendezVous(rdv: {
    creneauId: string;
    patientId: string;
    prestationId: string;
    motif?: string;
    statut: StatutRendezVous;
    creeLe: Date;
  }) {
    try {
      const resultat = await this.client.query<{ id: string }>(
        `INSERT INTO rendez_vous (creneau_id, patient_id, prestation_id, motif, statut, cree_le)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [rdv.creneauId, rdv.patientId, rdv.prestationId, rdv.motif ?? null, rdv.statut, rdv.creeLe],
      );
      return resultat.rows[0]!.id;
    } catch (erreur) {
      if (violeContrainte(erreur, "un_rdv_actif_par_creneau")) {
        throw new ErreurMetier("conflit", "Ce créneau vient d'être pris. Choisissez-en un autre.");
      }
      throw erreur;
    }
  }

  async utiliserCredit(creditId: string, rendezVousId: string) {
    await this.client.query("UPDATE credit SET utilise_par_rdv_id = $2 WHERE id = $1", [creditId, rendezVousId]);
  }

  async lireRendezVousDuPatient(rendezVousId: string, patientId: string) {
    const resultat = await this.client.query<{ id: string; statut: StatutRendezVous; cree_le: Date; debut: Date }>(
      `SELECT rv.id, rv.statut, rv.cree_le, c.debut
         FROM rendez_vous rv JOIN creneau c ON c.id = rv.creneau_id
        WHERE rv.id = $1 AND rv.patient_id = $2
        FOR UPDATE OF rv`,
      [rendezVousId, patientId],
    );
    const ligne = resultat.rows[0];
    return ligne ? { id: ligne.id, statut: ligne.statut, creeLe: ligne.cree_le, debut: ligne.debut } : null;
  }

  async referenceDejaUtilisee(operateur: OperateurMobileMoney, reference: string) {
    const resultat = await this.client.query("SELECT 1 FROM paiement_frais WHERE operateur = $1 AND reference = $2", [
      operateur,
      reference,
    ]);
    return (resultat.rowCount ?? 0) > 0;
  }

  async enregistrerPaiement(p: {
    rendezVousId: string;
    operateur: OperateurMobileMoney;
    reference: string;
    soumisLe: Date;
    echeance: Date;
  }) {
    try {
      await this.client.query(
        `INSERT INTO paiement_frais (rendez_vous_id, operateur, reference, soumis_le, echeance)
         VALUES ($1, $2, $3, $4, $5)`,
        [p.rendezVousId, p.operateur, p.reference, p.soumisLe, p.echeance],
      );
    } catch (erreur) {
      // Deux patients envoient la même référence à la même seconde : la base refuse le second.
      if (violeContrainte(erreur, "paiement_frais_operateur_reference_key")) {
        throw new ErreurMetier("conflit", "Cette référence a déjà été utilisée.");
      }
      throw erreur;
    }
  }

  async changerStatut(rendezVousId: string, statut: StatutRendezVous, annuleLe?: Date) {
    await this.client.query("UPDATE rendez_vous SET statut = $2, annule_le = COALESCE($3, annule_le) WHERE id = $1", [
      rendezVousId,
      statut,
      annuleLe ?? null,
    ]);
  }

  async lirePaiementPourDecision(paiementId: string) {
    const resultat = await this.client.query<{ id: string; statut: StatutPaiement; rendez_vous_id: string; statut_rdv: StatutRendezVous }>(
      `SELECT pf.id, pf.statut, pf.rendez_vous_id, rv.statut AS statut_rdv
         FROM paiement_frais pf JOIN rendez_vous rv ON rv.id = pf.rendez_vous_id
        WHERE pf.id = $1
        FOR UPDATE OF pf, rv`,
      [paiementId],
    );
    const ligne = resultat.rows[0];
    return ligne
      ? { id: ligne.id, statut: ligne.statut, rendezVousId: ligne.rendez_vous_id, statutRendezVous: ligne.statut_rdv }
      : null;
  }

  async lireInfosEmailPaiement(paiementId: string) {
    const resultat = await this.client.query(
      `SELECT u.email, p.prenom, m.prenom AS medecin_prenom, m.nom AS medecin_nom, m.adresse_cabinet, m.ville,
              c.debut, pf.operateur, pf.reference
         FROM paiement_frais pf
         JOIN rendez_vous rv ON rv.id = pf.rendez_vous_id
         JOIN creneau c      ON c.id = rv.creneau_id
         JOIN medecin m      ON m.utilisateur_id = c.medecin_id
         JOIN patient p      ON p.utilisateur_id = rv.patient_id
         JOIN utilisateur u  ON u.id = rv.patient_id
        WHERE pf.id = $1 AND u.email IS NOT NULL AND u.supprime_le IS NULL`,
      [paiementId],
    );
    const ligne = resultat.rows[0];
    return ligne
      ? {
          email: ligne.email as string,
          prenom: ligne.prenom as string,
          medecin: `Dr ${ligne.medecin_prenom} ${ligne.medecin_nom}`,
          adresseCabinet: ligne.adresse_cabinet as string,
          ville: ligne.ville as string,
          debut: ligne.debut as Date,
          operateur: ligne.operateur as "mtn" | "orange",
          reference: ligne.reference as string,
        }
      : null;
  }

  async enregistrerDecisionPaiement(paiementId: string, statut: "verifie" | "rejete", adminId: string, quand: Date) {
    await this.client.query("UPDATE paiement_frais SET statut = $2, verifie_par = $3, verifie_le = $4 WHERE id = $1", [
      paiementId,
      statut,
      adminId,
      quand,
    ]);
  }

  async creerCredit(patientId: string, origine: "annulation_patient_24h", rendezVousOrigineId: string) {
    await this.client.query("INSERT INTO credit (patient_id, origine, rendez_vous_origine_id) VALUES ($1, $2, $3)", [
      patientId,
      origine,
      rendezVousOrigineId,
    ]);
  }

  async journaliser(e: { acteurId: string; action: string; cibleType: string; cibleId: string; details: Record<string, unknown> }) {
    await this.client.query(
      "INSERT INTO journal_audit (acteur_id, action, cible_type, cible_id, details) VALUES ($1, $2, $3, $4, $5)",
      [e.acteurId, e.action, e.cibleType, e.cibleId, JSON.stringify(e.details)],
    );
  }
}

export class DepotReservationPostgres implements DepotReservation {
  constructor(private readonly pool: pg.Pool) {}

  async enTransaction<T>(travail: (tx: TransactionReservation) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const resultat = await travail(new TransactionPostgres(client));
      await client.query("COMMIT");
      return resultat;
    } catch (erreur) {
      await client.query("ROLLBACK");
      throw erreur;
    } finally {
      client.release();
    }
  }
}
