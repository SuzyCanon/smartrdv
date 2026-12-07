/**
 * Choisit QUEL outil envoie les e-mails, selon la variable EMAIL_MODE :
 *   - « journal » (par défaut hors production) : l'e-mail est affiché dans le terminal de l'API ;
 *   - « ses » : Amazon SES (voir envoyeur-email-ses.ts pour les réglages).
 * Le reste de l'API ne connaît que le port EnvoyeurEmail : changer d'outil ne touche qu'ici.
 */
import { Global, Module } from "@nestjs/common";
import { EnvoyeurEmailJournal } from "./envoyeur-email-journal.js";
import { creerEnvoyeurEmailSes } from "./envoyeur-email-ses.js";

export const ENVOYEUR_EMAIL = Symbol("ENVOYEUR_EMAIL");

export function creerEnvoyeurEmail(env: NodeJS.ProcessEnv = process.env) {
  const mode = env.EMAIL_MODE ?? (env.NODE_ENV === "production" ? "ses" : "journal");
  if (mode === "journal") {
    if (env.NODE_ENV === "production") {
      throw new Error("EMAIL_MODE=journal est interdit en production : les e-mails des patients finiraient dans les journaux");
    }
    return new EnvoyeurEmailJournal();
  }
  if (mode === "ses") return creerEnvoyeurEmailSes(env);
  throw new Error(`EMAIL_MODE inconnu : « ${mode} » (valeurs possibles : journal, ses)`);
}

@Global()
@Module({
  providers: [{ provide: ENVOYEUR_EMAIL, useFactory: () => creerEnvoyeurEmail() }],
  exports: [ENVOYEUR_EMAIL],
})
export class NotificationsModule {}
