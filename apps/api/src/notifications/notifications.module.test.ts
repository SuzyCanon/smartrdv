import { describe, expect, it } from "vitest";
import { EnvoyeurEmailJournal } from "./envoyeur-email-journal.js";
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
