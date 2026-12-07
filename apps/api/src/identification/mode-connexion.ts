/**
 * Deux façons de reconnaître qui appelle l'API, choisies par la variable AUTH_MODE :
 *   - « demo »    : pour tester en LOCAL sans compte AWS. Le site envoie l'identifiant du compte de démonstration
 *                   dans un en-tête (x-patient-id, x-admin-id). N'importe qui pourrait tricher : INTERDIT en production.
 *   - « cognito » : la vraie connexion. Le site envoie le jeton (« token ») donné par Amazon Cognito après la connexion,
 *                   et l'API vérifie sa signature avant d'y croire.
 * Sans réglage : « cognito » en production, « demo » ailleurs.
 */
export type ModeConnexion = "demo" | "cognito";

export function modeConnexion(env: NodeJS.ProcessEnv = process.env): ModeConnexion {
  const production = env.NODE_ENV === "production";
  const mode = env.AUTH_MODE ?? (production ? "cognito" : "demo");
  if (mode === "demo") {
    if (production) throw new Error("AUTH_MODE=demo est interdit en production : n'importe qui pourrait se faire passer pour un autre");
    return "demo";
  }
  if (mode === "cognito") return "cognito";
  throw new Error(`AUTH_MODE inconnu : « ${mode} » (valeurs possibles : demo, cognito)`);
}

/** Clé d'injection NestJS du mode choisi au démarrage. */
export const MODE_CONNEXION = Symbol("MODE_CONNEXION");
