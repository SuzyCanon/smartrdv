import { describe, expect, it } from "vitest";
import { referenceTransaction, soumissionPaiement, telephoneCameroun } from "./validation.js";
import { FRAIS_RESERVATION_FCFA, REGIONS_CAMEROUN } from "./regles.js";

describe("règles du pilote", () => {
  it("les frais de réservation sont de 500 FCFA", () => {
    expect(FRAIS_RESERVATION_FCFA).toBe(500);
  });
  it("la recherche couvre les 10 régions du Cameroun", () => {
    expect(REGIONS_CAMEROUN).toHaveLength(10);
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
