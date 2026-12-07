/**
 * Envoyeur d'e-mails de production : Amazon SES (Simple Email Service), avec la librairie officielle d'AWS.
 *
 * Réglages (variables d'environnement) :
 *   EMAIL_EXPEDITEUR   adresse d'envoi, sur un domaine vérifié dans SES (ex. « SmartRDV <rdv@smart-rdv.com> »)
 *   EMAIL_REPONSE_A    (facultatif) adresse où arrivent les réponses des patients (ex. support@smart-rdv.com)
 *   AWS_REGION         région AWS de SES (ex. eu-central-1, Francfort, pour rester en Europe / RGPD)
 * Les identifiants AWS ne sont JAMAIS écrits dans le code : en production, ils viennent du rôle
 * attribué au serveur par AWS ; la librairie les trouve toute seule.
 */
import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import type { EnvoyeurEmail } from "../reservation/ports/index.js";

export class EnvoyeurEmailSes implements EnvoyeurEmail {
  constructor(
    private readonly client: Pick<SESv2Client, "send">,
    private readonly expediteur: string,
    private readonly reponseA?: string,
  ) {}

  async envoyer(destinataire: string, sujet: string, texte: string) {
    await this.client.send(
      new SendEmailCommand({
        FromEmailAddress: this.expediteur,
        Destination: { ToAddresses: [destinataire] },
        ReplyToAddresses: this.reponseA ? [this.reponseA] : undefined,
        Content: {
          Simple: {
            Subject: { Data: sujet, Charset: "UTF-8" },
            Body: { Text: { Data: texte, Charset: "UTF-8" } },
          },
        },
      }),
    );
  }
}

export function creerEnvoyeurEmailSes(env: NodeJS.ProcessEnv) {
  const expediteur = env.EMAIL_EXPEDITEUR;
  if (!expediteur) throw new Error("EMAIL_EXPEDITEUR manquante (adresse d'envoi vérifiée dans Amazon SES)");
  if (!env.AWS_REGION) throw new Error("AWS_REGION manquante (région d'Amazon SES, ex. eu-central-1)");
  return new EnvoyeurEmailSes(new SESv2Client({ region: env.AWS_REGION }), expediteur, env.EMAIL_REPONSE_A);
}
