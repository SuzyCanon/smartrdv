/**
 * Le compte du patient connecté.
 *   GET  /moi/patient   suis-je inscrit chez SmartRDV ? (après la connexion Cognito)
 *   POST /moi/patient   première connexion : créer le profil (prénom, nom, consentement RGPD)
 *
 * Pourquoi une inscription en plus de Cognito ? Cognito garde seulement l'e-mail et la façon de se connecter.
 * Le prénom, le nom et la preuve du consentement (RGPD) sont chez nous, dans PostgreSQL.
 */
import { Body, ConflictException, Controller, Get, Inject, NotFoundException, Post, Req, UnauthorizedException } from "@nestjs/common";
import { type DemandeInscriptionPatient, demandeInscriptionPatient, VERSION_CONDITIONS } from "@smartrdv/shared";
import type pg from "pg";
import { ValidationZod } from "../commun/validation-zod.js";
import { POOL } from "../db/base.module.js";
import { lireJeton, type RequeteHttp, UUID } from "./gardes.js";
import { MODE_CONNEXION, type ModeConnexion } from "./mode-connexion.js";
import { VERIFICATEUR_JETONS, type VerificateurJetons } from "./verificateur-jetons.js";

@Controller("moi")
export class CompteController {
  constructor(
    @Inject(POOL) private readonly pool: pg.Pool,
    @Inject(MODE_CONNEXION) private readonly mode: ModeConnexion,
    @Inject(VERIFICATEUR_JETONS) private readonly verificateur: VerificateurJetons,
  ) {}

  @Get("patient")
  async monProfil(@Req() requete: RequeteHttp): Promise<{ inscrit: boolean; prenom?: string }> {
    // Mode démo : par l'id du compte de démo. Mode cognito : par le « sub » du jeton vérifié.
    const id = this.mode === "demo" ? (requete.header("x-patient-id") ?? "") : null;
    const sub = this.mode === "cognito" ? (await lireJeton(requete, "patients", this.verificateur)).sub : null;
    if (id !== null && !UUID.test(id)) throw new UnauthorizedException("Connectez-vous pour continuer");
    const resultat = await this.pool.query<{ prenom: string }>(
      `SELECT p.prenom FROM utilisateur u JOIN patient p ON p.utilisateur_id = u.id
       WHERE (u.id = $1::uuid OR u.cognito_sub = $2) AND u.role = 'patient' AND u.supprime_le IS NULL`,
      [id, sub],
    );
    const ligne = resultat.rows[0];
    return ligne ? { inscrit: true, prenom: ligne.prenom } : { inscrit: false };
  }

  @Post("patient")
  async inscrire(
    @Req() requete: RequeteHttp,
    @Body(new ValidationZod(demandeInscriptionPatient)) demande: DemandeInscriptionPatient,
  ): Promise<{ inscrit: true }> {
    if (this.mode === "demo") throw new NotFoundException("Pas d'inscription en mode démo : utilisez les patients de démonstration");
    const acces = await lireJeton(requete, "patients", this.verificateur);
    // Le jeton d'identité porte l'e-mail VÉRIFIÉ par Cognito (le patient a reçu un code à cette adresse).
    const identite = await this.verificateur.verifierIdentitePatient(demande.jetonIdentite).catch(() => {
      throw new UnauthorizedException("Votre session a expiré. Reconnectez-vous.");
    });
    if (identite.sub !== acces.sub) throw new UnauthorizedException("Votre session a expiré. Reconnectez-vous.");

    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const cree = await client.query<{ id: string }>(
        `INSERT INTO utilisateur (cognito_sub, role, email, telephone) VALUES ($1, 'patient', $2, $3)
         ON CONFLICT (cognito_sub) DO NOTHING RETURNING id`,
        [acces.sub, identite.email, demande.telephone ?? null],
      );
      const id = cree.rows[0]?.id;
      if (!id) {
        // Déjà inscrit (double clic, deux onglets...) : rien à refaire, ce n'est pas une erreur.
        await client.query("ROLLBACK");
        return { inscrit: true };
      }
      await client.query(
        `INSERT INTO patient (utilisateur_id, prenom, nom, consentement_le, consentement_version) VALUES ($1, $2, $3, now(), $4)`,
        [id, demande.prenom, demande.nom, VERSION_CONDITIONS],
      );
      await client.query("COMMIT");
      return { inscrit: true };
    } catch (erreur) {
      await client.query("ROLLBACK");
      // 23505 = valeur déjà utilisée (contrainte UNIQUE) : même e-mail ou même téléphone qu'un autre compte.
      if ((erreur as { code?: string }).code === "23505") {
        const champ = (erreur as { constraint?: string }).constraint?.includes("telephone") ? "numéro de téléphone" : "adresse e-mail";
        throw new ConflictException(`Ce ${champ} est déjà utilisé par un autre compte. Écrivez-nous pour le récupérer.`);
      }
      throw erreur;
    } finally {
      client.release();
    }
  }
}
