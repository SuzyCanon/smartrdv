/** Le service de décision, testé avec une fausse base et un faux envoyeur d'e-mails (pas de PostgreSQL). */
import { Logger } from "@nestjs/common";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { DepotReservation, EnvoyeurEmail, TransactionReservation } from "../ports/index.js";
import { ServicePaiementsAdmin } from "./service-paiements-admin.js";

beforeAll(() => {
  vi.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
});

function fausseBase(avecEmail: boolean): DepotReservation {
  const tx = {
    lirePaiementPourDecision: async () => ({
      id: "p1",
      statut: "a_verifier",
      rendezVousId: "r1",
      statutRendezVous: "paiement_a_verifier",
    }),
    enregistrerDecisionPaiement: async () => undefined,
    changerStatut: async () => undefined,
    journaliser: async () => undefined,
    lireInfosEmailPaiement: async () =>
      avecEmail
        ? {
            email: "awa@exemple.test",
            prenom: "Awa",
            medecin: "Dr Carine Mbarga",
            adresseCabinet: "Bastos",
            ville: "Yaoundé",
            debut: new Date("2026-12-10T07:00:00Z"),
            operateur: "mtn" as const,
            reference: "MP1",
          }
        : null,
  } as unknown as TransactionReservation;
  return { enTransaction: (travail) => travail(tx) };
}
const horloge = { maintenant: () => new Date("2026-12-01T09:00:00Z") };

describe("ServicePaiementsAdmin : e-mail au patient", () => {
  it("refus : envoie l'e-mail « paiement non trouvé »", async () => {
    const envoyer = vi.fn<EnvoyeurEmail["envoyer"]>(async () => undefined);
    const r = await new ServicePaiementsAdmin(fausseBase(true), horloge, { envoyer }).decider("admin", "p1", "refuser");
    expect(r).toEqual({ statutPaiement: "rejete", statutRendezVous: "paiement_rejete", emailEnvoye: true });
    expect(envoyer).toHaveBeenCalledWith("awa@exemple.test", "Paiement non trouvé : votre rendez-vous n'est pas confirmé", expect.any(String));
  });

  it("si l'envoi échoue, la décision reste enregistrée et l'admin le sait (emailEnvoye = false)", async () => {
    const envoyer = vi.fn<EnvoyeurEmail["envoyer"]>(async () => {
      throw new Error("SES indisponible");
    });
    const r = await new ServicePaiementsAdmin(fausseBase(true), horloge, { envoyer }).decider("admin", "p1", "valider");
    expect(r).toEqual({ statutPaiement: "verifie", statutRendezVous: "confirme", emailEnvoye: false });
  });

  it("patient sans adresse e-mail : rien n'est envoyé", async () => {
    const envoyer = vi.fn<EnvoyeurEmail["envoyer"]>(async () => undefined);
    const r = await new ServicePaiementsAdmin(fausseBase(false), horloge, { envoyer }).decider("admin", "p1", "valider");
    expect(r.emailEnvoye).toBe(false);
    expect(envoyer).not.toHaveBeenCalled();
  });
});
