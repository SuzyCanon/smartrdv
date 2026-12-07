import { describe, expect, it } from "vitest";
import { emailRappel } from "./email-rappel.js";
import { creerJetonConfirmation, hacherJeton, jetonBienForme } from "./jeton-confirmation.js";
import { adresseSite, intervalleRappelsMinutes } from "./rappels.module.js";

describe("e-mail de rappel", () => {
  it("donne le médecin, le motif, la date à l'heure du Cameroun et l'adresse", () => {
    const { sujet, texte } = emailRappel({
      prenom: "Brice",
      medecin: "Dr Paul Ngono",
      prestation: "Consultation de suivi",
      adresseCabinet: "Mvan, face pharmacie",
      ville: "Yaoundé",
      debut: new Date("2026-12-10T07:30:00Z"),
      lienConfirmation: "http://localhost:3001/confirmer/abc",
    });
    expect(sujet).toBe("Rappel : rendez-vous jeudi 10 décembre 2026 à 08:30 avec Dr Paul Ngono");
    expect(texte).toContain("Bonjour Brice,");
    expect(texte).toContain("Motif   : Consultation de suivi");
    expect(texte).toContain("Mvan, face pharmacie, Yaoundé");
    expect(texte).toContain("confirmer votre présence en ouvrant ce lien :\n  http://localhost:3001/confirmer/abc");
    expect(texte).toContain("À moins de 24 h, les frais de 500 FCFA ne sont pas transformés en crédit");
  });
});

describe("réglage RAPPELS_INTERVALLE_MINUTES", () => {
  it("15 min par défaut, 0 pour arrêter", () => {
    expect(intervalleRappelsMinutes({})).toBe(15);
    expect(intervalleRappelsMinutes({ RAPPELS_INTERVALLE_MINUTES: "0" })).toBe(0);
  });

  it("refuse une valeur qui n'est pas un nombre positif", () => {
    expect(() => intervalleRappelsMinutes({ RAPPELS_INTERVALLE_MINUTES: "vite" })).toThrow();
    expect(() => intervalleRappelsMinutes({ RAPPELS_INTERVALLE_MINUTES: "-5" })).toThrow();
  });
});

describe("lien de confirmation", () => {
  it("le jeton est aléatoire et la base n'en garde que l'empreinte", () => {
    const a = creerJetonConfirmation();
    const b = creerJetonConfirmation();
    expect(a.jeton).not.toBe(b.jeton);
    expect(jetonBienForme(a.jeton)).toBe(true);
    expect(a.hash).toBe(hacherJeton(a.jeton));
    expect(a.hash).not.toContain(a.jeton);
  });

  it("refuse un jeton mal formé", () => {
    expect(jetonBienForme("abc")).toBe(false);
    expect(jetonBienForme("../../etc/passwd")).toBe(false);
  });

  it("adresse du site : localhost:3001 en local, obligatoire en production", () => {
    expect(adresseSite({})).toBe("http://localhost:3001");
    expect(adresseSite({ SITE_URL: "https://smartrdv.cm/" })).toBe("https://smartrdv.cm");
    expect(() => adresseSite({ NODE_ENV: "production" })).toThrow(/SITE_URL/);
  });
});
