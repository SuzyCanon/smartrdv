/**
 * Envoie les e-mails de rappel 24 h avant chaque rendez-vous confirmé.
 * L'e-mail contient aussi le lien « Je confirme ma présence » (remplace le SMS « OUI » pendant le pilote).
 *
 * Comment : toutes les 15 min (réglable), on cherche les rendez-vous confirmés qui commencent
 * dans les prochaines 24 h et dont le rappel n'est pas encore parti, on envoie l'e-mail,
 * puis on note l'heure d'envoi (colonne rappel_envoye_le) pour ne jamais l'envoyer deux fois.
 *
 * - « FOR UPDATE SKIP LOCKED » : si deux copies de l'API tournent, chacune prend des rendez-vous
 *   différents ; personne ne reçoit deux rappels.
 * - Si un envoi échoue, rien n'est noté : le rappel sera réessayé au tour suivant.
 * - Un patient sans adresse e-mail n'est pas concerné (compte par téléphone seul).
 */
import { Logger } from "@nestjs/common";
import { DELAI_RAPPEL_HEURES } from "@smartrdv/shared";
import type pg from "pg";
import { creerJetonConfirmation } from "./jeton-confirmation.js";
import type { EnvoyeurEmail, Horloge } from "../reservation/ports/index.js";
import { emailRappel } from "./email-rappel.js";

/** Nombre maximum de rappels par tour : évite de bloquer la base trop longtemps. */
const RAPPELS_PAR_TOUR = 50;

export class ServiceRappels {
  private readonly logger = new Logger("Rappels");

  constructor(
    private readonly pool: pg.Pool,
    private readonly horloge: Horloge,
    private readonly envoyeurEmail: EnvoyeurEmail,
    /** Adresse du site, pour fabriquer le lien de confirmation (ex. https://smart-rdv.com). */
    private readonly adresseSite: string,
  ) {}

  /** Un « tour » : envoie les rappels dus maintenant. Renvoie le nombre d'e-mails partis. */
  async envoyerRappelsDus(): Promise<{ envoyes: number; echecs: number }> {
    const maintenant = this.horloge.maintenant();
    const limite = new Date(maintenant.getTime() + DELAI_RAPPEL_HEURES * 3_600_000);
    const client = await this.pool.connect();
    let envoyes = 0;
    let echecs = 0;
    try {
      await client.query("BEGIN");
      const { rows } = await client.query(
        `SELECT rv.id, u.email, p.prenom, m.prenom AS medecin_prenom, m.nom AS medecin_nom,
                m.adresse_cabinet, m.ville, c.debut, pr.libelle AS prestation
           FROM rendez_vous rv
           JOIN creneau c      ON c.id = rv.creneau_id
           JOIN medecin m      ON m.utilisateur_id = c.medecin_id
           JOIN prestation pr  ON pr.id = rv.prestation_id
           JOIN patient p      ON p.utilisateur_id = rv.patient_id
           JOIN utilisateur u  ON u.id = rv.patient_id
          WHERE rv.statut = 'confirme' AND rv.rappel_envoye_le IS NULL
            AND c.debut > $1 AND c.debut <= $2
            AND u.email IS NOT NULL AND u.supprime_le IS NULL
          ORDER BY c.debut
          LIMIT ${RAPPELS_PAR_TOUR}
          FOR UPDATE OF rv SKIP LOCKED`,
        [maintenant, limite],
      );
      for (const ligne of rows) {
        const jeton = creerJetonConfirmation();
        const message = emailRappel({
          lienConfirmation: `${this.adresseSite}/confirmer/${jeton.jeton}`,
          prenom: ligne.prenom,
          medecin: `Dr ${ligne.medecin_prenom} ${ligne.medecin_nom}`,
          prestation: ligne.prestation,
          adresseCabinet: ligne.adresse_cabinet,
          ville: ligne.ville,
          debut: ligne.debut,
        });
        try {
          await this.envoyeurEmail.envoyer(ligne.email, message.sujet, message.texte);
          await client.query("UPDATE rendez_vous SET rappel_envoye_le = $2, confirmation_jeton_hash = $3 WHERE id = $1", [
            ligne.id,
            maintenant,
            jeton.hash,
          ]);
          envoyes++;
        } catch (erreur) {
          echecs++;
          // Pas d'adresse ni de nom ici : les journaux ne gardent pas de données personnelles.
          this.logger.error(`Rappel non envoyé pour le rendez-vous ${ligne.id} : ${(erreur as Error).message}`);
        }
      }
      await client.query("COMMIT");
    } catch (erreur) {
      await client.query("ROLLBACK");
      throw erreur;
    } finally {
      client.release();
    }
    if (envoyes || echecs) this.logger.log(`Rappels : ${envoyes} envoyé(s), ${echecs} en échec`);
    return { envoyes, echecs };
  }
}
