import { describe, expect, it } from "vitest";
import { modeConnexion } from "./mode-connexion.js";
import { creerVerificateurCognito } from "./verificateur-jetons.js";

describe("choix du mode de connexion", () => {
  it("en local, sans réglage : mode démo (pas besoin de compte AWS)", () => {
    expect(modeConnexion({})).toBe("demo");
  });

  it("en production, sans réglage : la vraie connexion Cognito", () => {
    expect(modeConnexion({ NODE_ENV: "production" })).toBe("cognito");
  });

  it("refuse le mode démo en production", () => {
    expect(() => modeConnexion({ NODE_ENV: "production", AUTH_MODE: "demo" })).toThrow(/interdit en production/);
  });

  it("refuse une valeur inconnue", () => {
    expect(() => modeConnexion({ AUTH_MODE: "sms" })).toThrow(/AUTH_MODE inconnu/);
  });

  it("en mode cognito, une variable manquante arrête tout de suite l'API", () => {
    expect(() => creerVerificateurCognito({ COGNITO_PATIENTS_POOL_ID: "eu-central-1_abc" })).toThrow(/COGNITO_PATIENTS_CLIENT_ID manquante/);
  });
});
