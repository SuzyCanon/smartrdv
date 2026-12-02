import { describe, expect, it } from "vitest";
import {
  consequenceAnnulation,
  consequenceAnnulationPatient,
  echeanceVerificationPaiement,
  peutAnnulerPatient,
  peutDeciderPaiement,
  peutReserver,
  peutSaisirPaiement,
  reportExpire,
  reservationExpiree,
  verificationEnRetard,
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

describe("créneau gardé 15 minutes pendant le paiement", () => {
  const choisi = cmr("2026-12-01T10:00:00");
  it("n'est pas expiré à 14 min 59", () => {
    expect(reservationExpiree(choisi, cmr("2026-12-01T10:14:59"))).toBe(false);
  });
  it("expire à 15 min", () => {
    expect(reservationExpiree(choisi, cmr("2026-12-01T10:15:00"))).toBe(true);
  });
  it("accepte la référence dans les 15 minutes", () => {
    expect(peutSaisirPaiement("en_attente_paiement", choisi, cmr("2026-12-01T10:05:00"))).toEqual({ autorise: true });
  });
  it("refuse la référence après 15 minutes", () => {
    const d = peutSaisirPaiement("en_attente_paiement", choisi, cmr("2026-12-01T10:20:00"));
    expect(d.autorise).toBe(false);
    if (!d.autorise) expect(d.raison).toContain("15 minutes");
  });
  it("refuse une deuxième référence pour le même rendez-vous", () => {
    expect(peutSaisirPaiement("paiement_a_verifier", choisi, cmr("2026-12-01T10:05:00")).autorise).toBe(false);
  });
  it("refuse une référence pour un rendez-vous annulé", () => {
    expect(peutSaisirPaiement("annule_patient", choisi, cmr("2026-12-01T10:05:00")).autorise).toBe(false);
  });
});

describe("annulation par le patient", () => {
  const debut = cmr("2026-12-10T10:00:00");
  const avant = cmr("2026-12-05T10:00:00");
  it("est possible si le rendez-vous est confirmé ou pas encore payé", () => {
    expect(peutAnnulerPatient("confirme", debut, avant)).toEqual({ autorise: true });
    expect(peutAnnulerPatient("en_attente_paiement", debut, avant)).toEqual({ autorise: true });
  });
  it("attend la fin de la vérification du paiement", () => {
    const d = peutAnnulerPatient("paiement_a_verifier", debut, avant);
    expect(d.autorise).toBe(false);
    if (!d.autorise) expect(d.raison).toContain("vérification");
  });
  it("est impossible pour un rendez-vous passé ou déjà annulé", () => {
    expect(peutAnnulerPatient("confirme", debut, cmr("2026-12-10T10:00:00")).autorise).toBe(false);
    expect(peutAnnulerPatient("annule_medecin", debut, avant).autorise).toBe(false);
  });
  it("donne un crédit seulement si les frais avaient été payés et plus de 24 h avant", () => {
    expect(consequenceAnnulationPatient("confirme", debut, avant)).toBe("credit");
    expect(consequenceAnnulationPatient("confirme", debut, cmr("2026-12-09T12:00:00"))).toBe("aucune");
    expect(consequenceAnnulationPatient("en_attente_paiement", debut, avant)).toBe("aucune");
  });
});

describe("vérification d'un paiement par un administrateur", () => {
  it("est possible pour un paiement à vérifier dont le rendez-vous l'attend", () => {
    expect(peutDeciderPaiement("a_verifier", "paiement_a_verifier")).toEqual({ autorise: true });
  });
  it("est impossible pour un paiement déjà validé ou refusé", () => {
    expect(peutDeciderPaiement("verifie", "confirme").autorise).toBe(false);
    expect(peutDeciderPaiement("rejete", "paiement_rejete").autorise).toBe(false);
  });
  it("est impossible si le rendez-vous n'attend plus ce paiement", () => {
    const d = peutDeciderPaiement("a_verifier", "annule_medecin");
    expect(d.autorise).toBe(false);
    if (!d.autorise) expect(d.raison).toContain("n'attend plus");
  });
  it("signale une vérification en retard après l'échéance", () => {
    const echeance = cmr("2026-12-01T12:00:00");
    expect(verificationEnRetard(echeance, cmr("2026-12-01T11:59:00"))).toBe(false);
    expect(verificationEnRetard(echeance, cmr("2026-12-01T12:01:00"))).toBe(true);
  });
});
