import { describe, expect, it } from "vitest";
import {
  consequenceAnnulation,
  echeanceVerificationPaiement,
  peutReserver,
  reportExpire,
} from "./regles-reservation.js";

/** Petite aide : une date à l'heure du Cameroun (UTC+1). */
const cmr = (iso: string) => new Date(`${iso}+01:00`);

describe("limite de 2 rendez-vous à venir", () => {
  it("autorise un patient qui a 0 ou 1 rendez-vous à venir", () => {
    expect(peutReserver(0)).toEqual({ autorise: true });
    expect(peutReserver(1)).toEqual({ autorise: true });
  });
  it("refuse un 3e rendez-vous et explique pourquoi", () => {
    const decision = peutReserver(2);
    expect(decision.autorise).toBe(false);
    if (!decision.autorise) expect(decision.raison).toContain("2 rendez-vous");
  });
});

describe("annulation et crédit de 500 FCFA", () => {
  const debut = cmr("2026-12-10T10:00:00");

  it("donne toujours un crédit quand le médecin annule, même au dernier moment", () => {
    expect(consequenceAnnulation("medecin", debut, cmr("2026-12-10T09:30:00"))).toBe("credit");
  });
  it("donne un crédit au patient qui annule plus de 24 h avant", () => {
    expect(consequenceAnnulation("patient", debut, cmr("2026-12-09T09:59:00"))).toBe("credit");
  });
  it("ne donne rien au patient qui annule 24 h avant ou moins", () => {
    expect(consequenceAnnulation("patient", debut, cmr("2026-12-09T10:00:00"))).toBe("aucune");
    expect(consequenceAnnulation("patient", debut, cmr("2026-12-10T08:00:00"))).toBe("aucune");
  });
});

describe("délai de vérification du paiement (2 h, entre 8 h et 20 h)", () => {
  it("en pleine journée : 2 h plus tard", () => {
    expect(echeanceVerificationPaiement(cmr("2026-12-01T10:15:00"))).toEqual(cmr("2026-12-01T12:15:00"));
  });
  it("à 19 h 30 : 30 min ce soir + 1 h 30 demain = 9 h 30", () => {
    expect(echeanceVerificationPaiement(cmr("2026-12-01T19:30:00"))).toEqual(cmr("2026-12-02T09:30:00"));
  });
  it("la nuit (23 h) : 10 h le lendemain", () => {
    expect(echeanceVerificationPaiement(cmr("2026-12-01T23:00:00"))).toEqual(cmr("2026-12-02T10:00:00"));
  });
  it("tôt le matin (6 h) : 10 h le même jour", () => {
    expect(echeanceVerificationPaiement(cmr("2026-12-01T06:00:00"))).toEqual(cmr("2026-12-01T10:00:00"));
  });
});

describe("report proposé par le médecin", () => {
  const propose = cmr("2026-12-01T10:00:00");
  it("n'est pas expiré avant 24 h", () => {
    expect(reportExpire(propose, cmr("2026-12-02T09:59:00"))).toBe(false);
  });
  it("expire au bout de 24 h sans réponse", () => {
    expect(reportExpire(propose, cmr("2026-12-02T10:00:00"))).toBe(true);
  });
});
