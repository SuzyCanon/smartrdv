/**
 * Vérification des jetons (« tokens ») donnés par Amazon Cognito.
 *
 * Un jeton est un petit texte signé par Cognito qui dit « cette personne s'est bien connectée, son numéro
 * (sub) est ... ». L'API ne croit le jeton que si :
 *   - la signature est bonne (vérifiée avec les clés publiques de Cognito, mises en cache) ;
 *   - il vient du bon annuaire (patients OU équipe) et de la bonne application ;
 *   - il n'a pas expiré.
 * C'est la bibliothèque officielle d'AWS « aws-jwt-verify » qui fait ces contrôles.
 *
 * Deux annuaires (« user pools ») séparés :
 *   - patients : connexion par code reçu par e-mail ;
 *   - équipe   : médecins et admins, vérification en deux étapes obligatoire (passkey, ou mot de passe + code d'appli).
 * Un jeton de patient ne peut donc jamais ouvrir l'espace admin, même si la base était mal remplie.
 */
import { CognitoJwtVerifier } from "aws-jwt-verify";

export type Espace = "patients" | "equipe";

export interface IdentiteJeton {
  /** Numéro unique de la personne chez Cognito (colonne utilisateur.cognito_sub). */
  sub: string;
}

export interface IdentiteAvecEmail extends IdentiteJeton {
  email: string;
}

/** Le « port » : ce dont les gardes ont besoin. */
export interface VerificateurJetons {
  /** Vérifie un jeton d'accès (« access token »). Lève une erreur s'il est faux ou expiré. */
  verifierAcces(jeton: string, espace: Espace): Promise<IdentiteJeton>;
  /** Vérifie un jeton d'identité (« ID token ») de patient et rend son e-mail, s'il est vérifié. */
  verifierIdentitePatient(jeton: string): Promise<IdentiteAvecEmail>;
}

export const VERIFICATEUR_JETONS = Symbol("VERIFICATEUR_JETONS");

function variable(env: NodeJS.ProcessEnv, nom: string): string {
  const valeur = env[nom];
  if (!valeur) throw new Error(`${nom} manquante : nécessaire avec AUTH_MODE=cognito (voir docs/aws-cognito.md)`);
  return valeur;
}

/** Clés publiques au format JWKS (celui que Cognito publie sur Internet). */
export type ClesPubliques = Parameters<ReturnType<typeof CognitoJwtVerifier.create>["cacheJwks"]>[0];

export interface VerificateurCognito extends VerificateurJetons {
  /**
   * Donne les clés publiques à l'avance au lieu de les télécharger chez Cognito.
   * Sert aux tests d'intégration (clés fabriquées pour l'occasion) ; jamais utilisé en production.
   */
  chargerClesPubliques(espace: Espace, cles: ClesPubliques): void;
}

export function creerVerificateurCognito(env: NodeJS.ProcessEnv = process.env): VerificateurCognito {
  const patients = { userPoolId: variable(env, "COGNITO_PATIENTS_POOL_ID"), clientId: variable(env, "COGNITO_PATIENTS_CLIENT_ID") };
  const equipe = { userPoolId: variable(env, "COGNITO_EQUIPE_POOL_ID"), clientId: variable(env, "COGNITO_EQUIPE_CLIENT_ID") };

  const acces = {
    patients: CognitoJwtVerifier.create({ ...patients, tokenUse: "access" }),
    equipe: CognitoJwtVerifier.create({ ...equipe, tokenUse: "access" }),
  };
  const identitePatient = CognitoJwtVerifier.create({ ...patients, tokenUse: "id" });

  return {
    chargerClesPubliques(espace, cles) {
      acces[espace].cacheJwks(cles);
      if (espace === "patients") identitePatient.cacheJwks(cles);
    },
    async verifierAcces(jeton, espace) {
      const contenu = await acces[espace].verify(jeton);
      return { sub: contenu.sub };
    },
    async verifierIdentitePatient(jeton) {
      const contenu = await identitePatient.verify(jeton);
      if (typeof contenu.email !== "string" || contenu.email_verified !== true) {
        throw new Error("Adresse e-mail non vérifiée par Cognito");
      }
      return { sub: contenu.sub, email: contenu.email.toLowerCase() };
    },
  };
}
