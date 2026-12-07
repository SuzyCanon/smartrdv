import { describe, expect, it } from "vitest";
import {
  demandeReservation,
  inscriptionPatient,
  rechercheMedecins,
  referenceTransaction,
  saisiePaiement,
  soumissionPaiement,
  telephoneCameroun,
} from "./validation.js";
import { FRAIS_RESERVATION_FCFA, LIBELLES_REGIONS, REGIONS_CAMEROUN } from "./regles.js";

describe("règles du pilote", () => {
  it("les frais de réservation sont de 500 FCFA", () => {
    expect(FRAIS_RESERVATION_FCFA).toBe(500);
  });
  it("la recherche couvre les 10 régions du Cameroun", () => {
    expect(REGIONS_CAMEROUN).toHaveLength(10);
  });
  it("chaque région a un nom à afficher", () => {
    expect(REGIONS_CAMEROUN.every((r) => LIBELLES_REGIONS[r].length > 0)).toBe(true);
  });
});

describe("téléphone camerounais", () => {
  it("accepte un mobile avec ou sans espaces", () => {
    expect(telephoneCameroun.parse("+237 650 00 00 00")).toBe("+237650000000");
    expect(telephoneCameroun.parse("+237690000000")).toBe("+237690000000");
  });
  it("refuse un numéro d'un autre pays ou trop court", () => {
    expect(telephoneCameroun.safeParse("+33612345678").success).toBe(false);
    expect(telephoneCameroun.safeParse("+23765000").success).toBe(false);
  });
});

describe("référence de transaction Mobile Money", () => {
  it("met en majuscules et enlève les espaces autour", () => {
    expect(referenceTransaction.parse("  mp241130.1542.a12345 ")).toBe("MP241130.1542.A12345");
  });
  it("refuse une référence trop courte ou avec des caractères bizarres", () => {
    expect(referenceTransaction.safeParse("123").success).toBe(false);
    expect(referenceTransaction.safeParse("ABC<script>").success).toBe(false);
  });
});

describe("soumission d'un paiement", () => {
  it("exige un opérateur connu (MTN ou Orange)", () => {
    const base = { rendezVousId: "6f1c2b9e-2d4a-4a8e-9b1a-0c2d3e4f5a6b", reference: "ABC123456" };
    expect(soumissionPaiement.safeParse({ ...base, operateur: "mtn" }).success).toBe(true);
    expect(soumissionPaiement.safeParse({ ...base, operateur: "wave" }).success).toBe(false);
  });
});

describe("recherche de médecins", () => {
  it("accepte une spécialité (texte de l'adresse) et une région du Cameroun", () => {
    expect(rechercheMedecins.parse({ specialite: "3", region: "littoral" })).toEqual({ specialite: 3, region: "littoral" });
  });
  it("refuse une région inconnue ou une spécialité manquante", () => {
    expect(rechercheMedecins.safeParse({ specialite: "3", region: "paris" }).success).toBe(false);
    expect(rechercheMedecins.safeParse({ region: "centre" }).success).toBe(false);
  });
});

describe("demande de réservation", () => {
  const base = { creneauId: "6f1c2b9e-2d4a-4a8e-9b1a-0c2d3e4f5a6b", prestationId: "7f1c2b9e-2d4a-4a8e-9b1a-0c2d3e4f5a6b" };
  it("n'utilise pas de crédit par défaut", () => {
    expect(demandeReservation.parse(base).utiliserCredit).toBe(false);
  });
  it("refuse un motif trop long", () => {
    expect(demandeReservation.safeParse({ ...base, motif: "x".repeat(301) }).success).toBe(false);
  });
  it("la saisie de paiement ne demande que l'opérateur et la référence", () => {
    expect(saisiePaiement.parse({ operateur: "orange", reference: "pp241201.0930.b1" })).toEqual({
      operateur: "orange",
      reference: "PP241201.0930.B1",
    });
  });
});

describe("inscription d'un patient", () => {
  const base = { prenom: " Nadia ", nom: "Essomba", consentement: true };

  it("accepte prénom + nom + consentement, et nettoie les espaces", () => {
    expect(inscriptionPatient.parse(base)).toEqual({ prenom: "Nadia", nom: "Essomba", consentement: true });
  });

  it("le téléphone est facultatif mais doit être camerounais", () => {
    expect(inscriptionPatient.parse({ ...base, telephone: "+237 650 00 01 99" }).telephone).toBe("+237650000199");
    expect(inscriptionPatient.safeParse({ ...base, telephone: "12" }).success).toBe(false);
  });

  it("refuse sans consentement (RGPD) ou sans nom", () => {
    expect(inscriptionPatient.safeParse({ ...base, consentement: false }).success).toBe(false);
    expect(inscriptionPatient.safeParse({ ...base, nom: "  " }).success).toBe(false);
  });
});
