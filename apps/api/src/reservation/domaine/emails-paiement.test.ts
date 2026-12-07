import { describe, expect, it } from "vitest";
import { dateEnClair, emailPaiementRefuse, emailPaiementValide, type InfosEmailPaiement } from "./emails-paiement.js";

const infos: InfosEmailPaiement = {
  prenom: "Awa",
  medecin: "Dr Carine Mbarga",
  adresseCabinet: "Bastos, rue 1.750",
  ville: "Yaoundé",
  debut: new Date("2026-12-10T07:00:00Z"), // 8 h à Yaoundé
  operateur: "mtn",
  reference: "MP241201.0745.A1",
};

describe("e-mails après la vérification du paiement", () => {
  it("affiche l'heure du Cameroun, pas celle du serveur", () => {
    expect(dateEnClair(infos.debut)).toBe("jeudi 10 décembre 2026 à 08:00");
  });

  it("paiement validé : confirme le rendez-vous avec le médecin, la date et l'adresse", () => {
    const { sujet, texte } = emailPaiementValide(infos);
    expect(sujet).toBe("Rendez-vous confirmé : Dr Carine Mbarga, jeudi 10 décembre 2026 à 08:00");
    expect(texte).toContain("Bonjour Awa,");
    expect(texte).toContain("500 FCFA (MTN Mobile Money, référence MP241201.0745.A1)");
    expect(texte).toContain("Bastos, rue 1.750, Yaoundé");
    expect(texte).toContain("confirmer votre présence");
  });

  it("paiement refusé : dit que le créneau est libéré et ce que le patient peut faire", () => {
    const { sujet, texte } = emailPaiementRefuse({ ...infos, operateur: "orange" });
    expect(sujet).toBe("Paiement non trouvé : votre rendez-vous n'est pas confirmé");
    expect(texte).toContain("Orange Money, référence MP241201.0745.A1");
    expect(texte).toContain("le créneau a été libéré");
    expect(texte).toContain("reprenez un rendez-vous");
    expect(texte).toContain("répondez à cet e-mail");
  });
});
