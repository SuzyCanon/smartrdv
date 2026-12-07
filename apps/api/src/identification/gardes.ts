/**
 * Les « gardes » : elles tournent AVANT chaque point d'entrée protégé et décident qui a le droit d'entrer.
 *
 * Mode « cognito » (production) : le site envoie « Authorization: Bearer <jeton Cognito> ».
 *   1. on vérifie le jeton (signature, annuaire, expiration) ;
 *   2. on cherche dans la base le compte lié à ce jeton (colonne cognito_sub) et on vérifie son rôle.
 * Mode « demo » (local seulement) : le site envoie l'identifiant du compte de démo dans x-patient-id / x-admin-id.
 */
import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import type pg from "pg";
import { POOL } from "../db/base.module.js";
import { MODE_CONNEXION, type ModeConnexion } from "./mode-connexion.js";
import { type Espace, type IdentiteJeton, VERIFICATEUR_JETONS, type VerificateurJetons } from "./verificateur-jetons.js";

/** Le strict nécessaire de la requête HTTP d'Express. */
export interface RequeteHttp {
  header(nom: string): string | undefined;
  utilisateurId?: string;
  jeton?: IdentiteJeton;
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Lit « Authorization: Bearer xxx » et vérifie le jeton. Toute erreur devient un simple 401, sans détail. */
export async function lireJeton(requete: RequeteHttp, espace: Espace, verificateur: VerificateurJetons): Promise<IdentiteJeton> {
  const entete = requete.header("authorization") ?? "";
  const [type, jeton] = entete.split(" ");
  if (type !== "Bearer" || !jeton) throw new UnauthorizedException("Connectez-vous pour continuer");
  try {
    return await verificateur.verifierAcces(jeton, espace);
  } catch {
    throw new UnauthorizedException("Votre session a expiré. Reconnectez-vous.");
  }
}

type Role = "patient" | "medecin" | "admin";

abstract class GardeRole implements CanActivate {
  protected abstract readonly role: Role;
  protected abstract readonly espace: Espace;
  protected abstract readonly enteteDemo: string;
  protected abstract readonly messageRefus: string;

  constructor(
    @Inject(POOL) private readonly pool: pg.Pool,
    @Inject(MODE_CONNEXION) private readonly mode: ModeConnexion,
    @Inject(VERIFICATEUR_JETONS) private readonly verificateur: VerificateurJetons,
  ) {}

  async canActivate(contexte: ExecutionContext): Promise<boolean> {
    const requete = contexte.switchToHttp().getRequest<RequeteHttp>();
    // En mode démo on cherche le compte par son id ; en mode cognito par son « sub » (et l'id est alors NULL).
    let id: string | null = null;
    let sub: string | null = null;
    if (this.mode === "demo") {
      id = requete.header(this.enteteDemo) ?? null;
      if (!id || !UUID.test(id)) throw new UnauthorizedException("Connectez-vous pour continuer");
    } else {
      const jeton = await lireJeton(requete, this.espace, this.verificateur);
      requete.jeton = jeton;
      sub = jeton.sub;
    }
    const resultat = await this.pool.query<{ id: string }>(
      `SELECT id FROM utilisateur
       WHERE (id = $1::uuid OR cognito_sub = $2) AND role = $3 AND supprime_le IS NULL`,
      [id, sub, this.role],
    );
    const ligne = resultat.rows[0];
    if (!ligne) {
      // Patient connecté chez Cognito mais pas encore inscrit chez nous : le site lui montre la page d'inscription.
      if (this.role === "patient" && this.mode === "cognito") {
        throw new ForbiddenException({ type: "profil_a_completer", message: "Complétez votre profil pour continuer" });
      }
      throw new ForbiddenException(this.messageRefus);
    }
    requete.utilisateurId = ligne.id;
    return true;
  }
}

@Injectable()
export class GardePatient extends GardeRole {
  protected readonly role = "patient";
  protected readonly espace = "patients";
  protected readonly enteteDemo = "x-patient-id";
  protected readonly messageRefus = "Accès réservé aux patients";
}

@Injectable()
export class GardeAdmin extends GardeRole {
  protected readonly role = "admin";
  protected readonly espace = "equipe";
  protected readonly enteteDemo = "x-admin-id";
  protected readonly messageRefus = "Accès réservé aux administrateurs";
}

/** L'identifiant (utilisateur.id) de la personne reconnue par la garde. */
const utilisateurConnecte = createParamDecorator((_donnees: unknown, contexte: ExecutionContext): string => {
  const requete = contexte.switchToHttp().getRequest<RequeteHttp>();
  if (!requete.utilisateurId) throw new UnauthorizedException("Connectez-vous pour continuer");
  return requete.utilisateurId;
});

/** Dans un contrôleur protégé par GardePatient : `@PatientConnecte() patientId: string`. */
export const PatientConnecte = utilisateurConnecte;
/** Dans un contrôleur protégé par GardeAdmin : `@AdminConnecte() adminId: string`. */
export const AdminConnecte = utilisateurConnecte;
