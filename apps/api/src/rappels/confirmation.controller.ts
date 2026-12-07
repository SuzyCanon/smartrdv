/**
 * Confirmation de présence depuis le lien de l'e-mail de rappel (pas besoin d'être connecté : le lien suffit).
 *   GET  /confirmations/:jeton   ce que le site affiche (médecin, date, déjà confirmé ?)
 *   POST /confirmations/:jeton   le patient clique sur « Je confirme ma présence »
 * On confirme seulement sur un clic (POST), jamais à la simple ouverture du lien :
 * certaines messageries ouvrent les liens toutes seules pour les analyser.
 */
import { Controller, Get, HttpCode, Inject, NotFoundException, Param, Post } from "@nestjs/common";
import type pg from "pg";
import { ErreurMetier } from "../commun/erreur-metier.js";
import { HORLOGE, type Horloge } from "../commun/horloge.module.js";
import { POOL } from "../db/base.module.js";
import { hacherJeton, jetonBienForme } from "./jeton-confirmation.js";

const LIEN_INVALIDE = "Ce lien de confirmation n'est pas valide.";

@Controller("confirmations")
export class ConfirmationController {
  constructor(
    @Inject(POOL) private readonly pool: pg.Pool,
    @Inject(HORLOGE) private readonly horloge: Horloge,
  ) {}

  private async lire(jeton: string, client: pg.Pool | pg.PoolClient = this.pool, verrou = "") {
    if (!jetonBienForme(jeton)) throw new NotFoundException(LIEN_INVALIDE);
    const { rows } = await client.query(
      `SELECT rv.id, rv.statut, rv.oui_recu_le, c.debut, m.prenom AS medecin_prenom, m.nom AS medecin_nom,
              m.adresse_cabinet, m.ville
         FROM rendez_vous rv
         JOIN creneau c ON c.id = rv.creneau_id
         JOIN medecin m ON m.utilisateur_id = c.medecin_id
        WHERE rv.confirmation_jeton_hash = $1 ${verrou}`,
      [hacherJeton(jeton)],
    );
    const ligne = rows[0];
    if (!ligne) throw new NotFoundException(LIEN_INVALIDE);
    return ligne;
  }

  private vue(ligne: { statut: string; oui_recu_le: Date | null; debut: Date; medecin_prenom: string; medecin_nom: string; adresse_cabinet: string; ville: string }) {
    const maintenant = this.horloge.maintenant();
    return {
      medecin: `Dr ${ligne.medecin_prenom} ${ligne.medecin_nom}`,
      adresse: `${ligne.adresse_cabinet}, ${ligne.ville}`,
      debut: ligne.debut,
      presenceConfirmee: ligne.oui_recu_le !== null,
      // « confirmable » : rendez-vous toujours confirmé et pas encore commencé.
      confirmable: ligne.statut === "confirme" && ligne.debut.getTime() > maintenant.getTime(),
    };
  }

  @Get(":jeton")
  async afficher(@Param("jeton") jeton: string) {
    return this.vue(await this.lire(jeton));
  }

  @Post(":jeton")
  @HttpCode(200)
  async confirmer(@Param("jeton") jeton: string) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const ligne = await this.lire(jeton, client, "FOR UPDATE OF rv");
      const vue = this.vue(ligne);
      if (!vue.confirmable) throw new ErreurMetier("conflit", "Ce rendez-vous ne peut plus être confirmé (annulé ou déjà passé).");
      if (!vue.presenceConfirmee) {
        const maintenant = this.horloge.maintenant();
        await client.query("UPDATE rendez_vous SET oui_recu_le = $2 WHERE id = $1", [ligne.id, maintenant]);
        await client.query(
          `INSERT INTO journal_audit (acteur_id, action, cible_type, cible_id, details)
           SELECT patient_id, 'rendez_vous.presence_confirmee', 'rendez_vous', id, '{"canal":"email"}'::jsonb
             FROM rendez_vous WHERE id = $1`,
          [ligne.id],
        );
      }
      await client.query("COMMIT");
      return { ...vue, presenceConfirmee: true };
    } catch (erreur) {
      await client.query("ROLLBACK");
      throw erreur;
    } finally {
      client.release();
    }
  }
}
