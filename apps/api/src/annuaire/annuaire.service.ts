/**
 * Annuaire des médecins : recherche par spécialité et région, fiche du médecin et créneaux libres.
 * Lecture seule et publique (pas besoin d'être connecté pour chercher).
 * Seuls les médecins « validés » par un administrateur apparaissent (pas les suspendus).
 */
import { Inject, Injectable } from "@nestjs/common";
import { DELAI_SAISIE_PAIEMENT_MINUTES, type RechercheMedecins } from "@smartrdv/shared";
import type pg from "pg";
import { POOL } from "../db/base.module.js";

/** On montre les créneaux libres des 30 prochains jours. */
export const JOURS_CRENEAUX_VISIBLES = 30;

/**
 * Un créneau est libre s'il n'a aucun rendez-vous actif.
 * Une garde de paiement de plus de 15 min ne bloque plus le créneau.
 * ($1 = maintenant, $2 = durée de la garde en minutes)
 */
const CRENEAU_LIBRE_SQL = `NOT EXISTS (
  SELECT 1 FROM rendez_vous rv
   WHERE rv.creneau_id = c.id
     AND (rv.statut IN ('paiement_a_verifier', 'confirme', 'report_propose')
          OR (rv.statut = 'en_attente_paiement' AND rv.cree_le > $1::timestamptz - make_interval(mins => $2))))`;

@Injectable()
export class AnnuaireService {
  constructor(@Inject(POOL) private readonly pool: pg.Pool) {}

  async specialites() {
    const resultat = await this.pool.query<{ id: number; libelle: string }>("SELECT id, libelle FROM specialite ORDER BY libelle");
    return resultat.rows;
  }

  async rechercher(critere: RechercheMedecins, maintenant: Date) {
    const resultat = await this.pool.query(
      `SELECT m.utilisateur_id AS id, m.prenom, m.nom, s.libelle AS specialite, m.region, m.ville, m.adresse_cabinet,
              (SELECT min(c.debut) FROM creneau c
                WHERE c.medecin_id = m.utilisateur_id AND c.debut > $1 AND ${CRENEAU_LIBRE_SQL}) AS prochain_creneau,
              (SELECT round(avg(a.note), 1)::float FROM avis a
                 JOIN rendez_vous rv ON rv.id = a.rendez_vous_id JOIN creneau c ON c.id = rv.creneau_id
                WHERE c.medecin_id = m.utilisateur_id AND a.statut = 'publie') AS note_moyenne
         FROM medecin m JOIN specialite s ON s.id = m.specialite_id
        WHERE m.statut = 'valide' AND m.specialite_id = $3 AND m.region = $4
          AND ($5::text IS NULL OR lower(m.ville) = lower($5))
        ORDER BY prochain_creneau NULLS LAST, m.nom
        LIMIT 50`,
      [maintenant, DELAI_SAISIE_PAIEMENT_MINUTES, critere.specialite, critere.region, critere.ville ?? null],
    );
    return resultat.rows.map((ligne) => ({
      id: ligne.id,
      prenom: ligne.prenom,
      nom: ligne.nom,
      specialite: ligne.specialite,
      region: ligne.region,
      ville: ligne.ville,
      adresseCabinet: ligne.adresse_cabinet,
      prochainCreneau: ligne.prochain_creneau,
      noteMoyenne: ligne.note_moyenne,
    }));
  }

  async fiche(medecinId: string, maintenant: Date) {
    const medecin = await this.pool.query(
      `SELECT m.utilisateur_id AS id, m.prenom, m.nom, s.libelle AS specialite, m.region, m.ville,
              m.adresse_cabinet, m.presentation
         FROM medecin m JOIN specialite s ON s.id = m.specialite_id
        WHERE m.utilisateur_id = $1 AND m.statut = 'valide'`,
      [medecinId],
    );
    const ligne = medecin.rows[0];
    if (!ligne) return null;

    const [prestations, creneaux, avis] = await Promise.all([
      this.pool.query(
        `SELECT id, libelle, duree_minutes AS "dureeMinutes", tarif_fcfa AS "tarifFcfa"
           FROM prestation WHERE medecin_id = $1 AND active ORDER BY libelle`,
        [medecinId],
      ),
      this.pool.query(
        `SELECT c.id, c.debut, c.fin FROM creneau c
          WHERE c.medecin_id = $3 AND c.debut > $1 AND c.debut < $1::timestamptz + make_interval(days => $4)
            AND ${CRENEAU_LIBRE_SQL}
          ORDER BY c.debut LIMIT 200`,
        [maintenant, DELAI_SAISIE_PAIEMENT_MINUTES, medecinId, JOURS_CRENEAUX_VISIBLES],
      ),
      this.pool.query(
        `SELECT a.note, a.commentaire, a.cree_le AS "creeLe" FROM avis a
           JOIN rendez_vous rv ON rv.id = a.rendez_vous_id JOIN creneau c ON c.id = rv.creneau_id
          WHERE c.medecin_id = $1 AND a.statut = 'publie'
          ORDER BY a.cree_le DESC LIMIT 10`,
        [medecinId],
      ),
    ]);

    return {
      id: ligne.id,
      prenom: ligne.prenom,
      nom: ligne.nom,
      specialite: ligne.specialite,
      region: ligne.region,
      ville: ligne.ville,
      adresseCabinet: ligne.adresse_cabinet,
      presentation: ligne.presentation,
      prestations: prestations.rows,
      creneauxLibres: creneaux.rows,
      avis: avis.rows,
    };
  }
}
