import { describe, expect, it } from "vitest";
import { SendEmailCommand } from "@aws-sdk/client-sesv2";
import { EnvoyeurEmailJournal } from "./envoyeur-email-journal.js";
import { EnvoyeurEmailSes } from "./envoyeur-email-ses.js";
import { creerEnvoyeurEmail } from "./notifications.module.js";

describe("choix de l'envoyeur d'e-mails", () => {
  it("en local, sans réglage : mode journal (rien ne part sur Internet)", () => {
    expect(creerEnvoyeurEmail({})).toBeInstanceOf(EnvoyeurEmailJournal);
  });

  it("refuse le mode journal en production (données personnelles dans les journaux)", () => {
    expect(() => creerEnvoyeurEmail({ NODE_ENV: "production", EMAIL_MODE: "journal" })).toThrow(/interdit en production/);
  });

  it("refuse une valeur inconnue", () => {
    expect(() => creerEnvoyeurEmail({ EMAIL_MODE: "pigeon" })).toThrow(/EMAIL_MODE inconnu/);
  });
});

describe("Amazon SES", () => {
  it("en production, SES par défaut ; refuse de démarrer sans adresse d'envoi ni région", () => {
    expect(() => creerEnvoyeurEmail({ NODE_ENV: "production" })).toThrow(/EMAIL_EXPEDITEUR/);
    expect(() => creerEnvoyeurEmail({ EMAIL_MODE: "ses", EMAIL_EXPEDITEUR: "rdv@smartrdv.test" })).toThrow(/AWS_REGION/);
    expect(
      creerEnvoyeurEmail({ EMAIL_MODE: "ses", EMAIL_EXPEDITEUR: "rdv@smartrdv.test", AWS_REGION: "eu-central-1" }),
    ).toBeInstanceOf(EnvoyeurEmailSes);
  });

  it("envoie un e-mail texte en UTF-8, avec l'adresse de réponse", async () => {
    const envois: SendEmailCommand[] = [];
    const client = { send: async (c: SendEmailCommand) => void envois.push(c) };
    await new EnvoyeurEmailSes(client as never, "SmartRDV <rdv@smartrdv.test>", "support@smartrdv.test").envoyer(
      "awa@exemple.test",
      "Rendez-vous confirmé",
      "Bonjour Awa",
    );
    expect(envois[0]!.input).toEqual({
      FromEmailAddress: "SmartRDV <rdv@smartrdv.test>",
      Destination: { ToAddresses: ["awa@exemple.test"] },
      ReplyToAddresses: ["support@smartrdv.test"],
      Content: {
        Simple: {
          Subject: { Data: "Rendez-vous confirmé", Charset: "UTF-8" },
          Body: { Text: { Data: "Bonjour Awa", Charset: "UTF-8" } },
        },
      },
    });
  });
});
