/**
 * Tests d'intégration du parcours patient, de bout en bout :
 * on démarre la vraie API (NestJS) sur une vraie base PostgreSQL et on l'appelle en HTTP,
 * exactement comme le fera le site.
 */
import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../src/app.module.js";
import { HORLOGE, type Horloge } from "../src/commun/horloge.module.js";
import { type BaseDeTest, baseDeTest } from "./aide-base.js";

let base: BaseDeTest;
let app: INestApplication;
let adresse: string;
let horloge: Horloge;

// « Maintenant » pour les tests : le 1er décembre 2026 à 10 h, heure du Cameroun.
const MAINTENANT = new Date("2026-12-01T10:00:00+01:00");
const MINUTE = 60_000;
let decalage = 0; // pour « avancer le temps »

// Données de démonstration (inventées, jamais de vraies données de patients).
const ids = {
  awa: "00000000-0000-4000-8000-0000000000a1",
  brice: "00000000-0000-4000-8000-0000000000a2",
  carine: "00000000-0000-4000-8000-0000000000c1", // cardiologue validée, Centre
  denis: "00000000-0000-4000-8000-0000000000c2", // cardiologue suspendu, Centre
  consultation: "00000000-0000-4000-8000-0000000000d1",
  inconnu: "00000000-0000-4000-8000-0000000000ff",
};
/** Créneaux de Carine : n° 1 à 5 le 10 décembre, n° 6 le 2 décembre à 9 h (moins de 24 h). */
const creneau = (n: number) => `00000000-0000-4000-8000-0000000000e${n}`;

beforeAll(async () => {
  base = await baseDeTest();
  await base.db.query(`
    INSERT INTO utilisateur (id, cognito_sub, role, telephone, email) VALUES
      ('${ids.awa}',    'sub-awa',    'patient', '+237650000001', 'awa@exemple.test'),
      ('${ids.brice}',  'sub-brice',  'patient', '+237650000002', 'brice@exemple.test'),
      ('${ids.carine}', 'sub-carine', 'medecin', '+237690000003', NULL),
      ('${ids.denis}',  'sub-denis',  'medecin', '+237690000004', NULL);
    INSERT INTO patient (utilisateur_id, prenom, nom, consentement_le, consentement_version) VALUES
      ('${ids.awa}', 'Awa', 'Démo', now(), 'v1'), ('${ids.brice}', 'Brice', 'Démo', now(), 'v1');
    INSERT INTO specialite (id, libelle) VALUES (1, 'Cardiologie'), (2, 'Pédiatrie');
    INSERT INTO medecin (utilisateur_id, prenom, nom, specialite_id, numero_onmc, statut, region, ville, adresse_cabinet) VALUES
      ('${ids.carine}', 'Carine', 'Démo', 1, 'ONMC-0001', 'valide',   'centre', 'Yaoundé', 'Bastos'),
      ('${ids.denis}',  'Denis',  'Démo', 1, 'ONMC-0002', 'suspendu', 'centre', 'Yaoundé', 'Mvan');
    INSERT INTO prestation (id, medecin_id, libelle, duree_minutes, tarif_fcfa)
      VALUES ('${ids.consultation}', '${ids.carine}', 'Consultation', 30, 15000);
    INSERT INTO creneau (id, medecin_id, debut, fin) VALUES
      ('${creneau(1)}', '${ids.carine}', '2026-12-10 08:00+01', '2026-12-10 08:30+01'),
      ('${creneau(2)}', '${ids.carine}', '2026-12-10 08:30+01', '2026-12-10 09:00+01'),
      ('${creneau(3)}', '${ids.carine}', '2026-12-10 09:00+01', '2026-12-10 09:30+01'),
      ('${creneau(4)}', '${ids.carine}', '2026-12-10 09:30+01', '2026-12-10 10:00+01'),
      ('${creneau(5)}', '${ids.carine}', '2026-12-10 10:00+01', '2026-12-10 10:30+01'),
      ('${creneau(6)}', '${ids.carine}', '2026-12-02 09:00+01', '2026-12-02 09:30+01'),
      ('${creneau(7)}', '${ids.carine}', '2026-11-30 09:00+01', '2026-11-30 09:30+01');
  `);

  process.env.DATABASE_URL = base.url;
  app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0);
  adresse = await app.getUrl();
  horloge = app.get(HORLOGE);
  horloge.maintenant = () => new Date(MAINTENANT.getTime() + decalage);
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

beforeEach(() => {
  decalage = 0;
});

/** Appelle l'API comme le ferait le site. */
async function appel(methode: "GET" | "POST", chemin: string, options: { patient?: string; corps?: unknown } = {}) {
  const reponse = await fetch(`${adresse}${chemin}`, {
    method: methode,
    headers: {
      "content-type": "application/json",
      ...(options.patient ? { "x-patient-id": options.patient } : {}),
    },
    body: options.corps === undefined ? undefined : JSON.stringify(options.corps),
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { statut: reponse.status, corps: (await reponse.json()) as any };
}

const reserver = (patient: string, n: number, extra: Record<string, unknown> = {}) =>
  appel("POST", "/rendez-vous", { patient, corps: { creneauId: creneau(n), prestationId: ids.consultation, ...extra } });

describe("recherche de médecins", () => {
  it("liste les spécialités", async () => {
    const r = await appel("GET", "/specialites");
    expect(r.corps.map((s: { libelle: string }) => s.libelle)).toEqual(["Cardiologie", "Pédiatrie"]);
  });

  it("trouve les médecins validés par spécialité et région, pas les suspendus", async () => {
    const r = await appel("GET", "/medecins?specialite=1&region=centre");
    expect(r.statut).toBe(200);
    expect(r.corps.map((m: { prenom: string }) => m.prenom)).toEqual(["Carine"]);
    expect(new Date(r.corps[0].prochainCreneau)).toEqual(new Date("2026-12-02T09:00:00+01:00"));
  });

  it("ne trouve personne dans une autre région ou une autre ville", async () => {
    expect((await appel("GET", "/medecins?specialite=1&region=littoral")).corps).toEqual([]);
    expect((await appel("GET", "/medecins?specialite=1&region=centre&ville=Douala")).corps).toEqual([]);
  });

  it("refuse une région inconnue", async () => {
    const r = await appel("GET", "/medecins?specialite=1&region=paris");
    expect(r.statut).toBe(400);
    expect(r.corps.champs[0].champ).toBe("region");
  });

  it("montre la fiche, les prestations et seulement les créneaux à venir", async () => {
    const r = await appel("GET", `/medecins/${ids.carine}`);
    expect(r.corps.prestations).toHaveLength(1);
    expect(r.corps.creneauxLibres.map((c: { id: string }) => c.id)).not.toContain(creneau(7));
    expect(r.corps.creneauxLibres).toHaveLength(6);
  });

  it("ne montre pas la fiche d'un médecin suspendu", async () => {
    expect((await appel("GET", `/medecins/${ids.denis}`)).statut).toBe(404);
  });
});

describe("parcours de réservation", () => {
  it("demande d'être connecté", async () => {
    expect((await appel("GET", "/rendez-vous")).statut).toBe(401);
  });

  it("refuse un compte qui n'est pas un patient", async () => {
    expect((await reserver(ids.inconnu, 1)).statut).toBe(403);
  });

  it("garde le créneau 15 min, avec les numéros (fictifs) où envoyer 500 FCFA", async () => {
    const r = await reserver(ids.awa, 1);
    expect(r.statut).toBe(201);
    expect(r.corps.statut).toBe("en_attente_paiement");
    expect(r.corps.paiement.montantFcfa).toBe(500);
    expect(r.corps.paiement.numeros.mtn.fictif).toBe(true);
    expect(new Date(r.corps.paiement.payerAvant)).toEqual(new Date(MAINTENANT.getTime() + 15 * MINUTE));

    // Le créneau n'apparaît plus comme libre pour les autres.
    const fiche = await appel("GET", `/medecins/${ids.carine}`);
    expect(fiche.corps.creneauxLibres.map((c: { id: string }) => c.id)).not.toContain(creneau(1));
    // Et un autre patient ne peut pas le prendre.
    expect((await reserver(ids.brice, 1)).statut).toBe(409);
  });

  it("enregistre la référence et donne l'heure limite de vérification (2 h entre 8 h et 20 h)", async () => {
    const { corps: rdv } = await reserver(ids.awa, 2);
    decalage = 5 * MINUTE;
    const r = await appel("POST", `/rendez-vous/${rdv.rendezVousId}/paiement`, {
      patient: ids.awa,
      corps: { operateur: "mtn", reference: " mp241201.1005.a1 " },
    });
    expect(r.statut).toBe(200);
    expect(r.corps.statut).toBe("paiement_a_verifier");
    expect(new Date(r.corps.verificationAvant)).toEqual(new Date("2026-12-01T12:05:00+01:00"));

    const enBase = await base.db.query("SELECT reference FROM paiement_frais WHERE rendez_vous_id = $1", [rdv.rendezVousId]);
    expect(enBase.rows[0].reference).toBe("MP241201.1005.A1");
  });

  it("refuse un 3e rendez-vous à venir", async () => {
    const r = await reserver(ids.awa, 3);
    expect(r.statut).toBe(422);
    expect(r.corps.message).toContain("2 rendez-vous");
  });

  it("refuse une référence déjà utilisée et la signale dans le journal d'audit", async () => {
    const { corps: rdv } = await reserver(ids.brice, 3);
    const r = await appel("POST", `/rendez-vous/${rdv.rendezVousId}/paiement`, {
      patient: ids.brice,
      corps: { operateur: "mtn", reference: "MP241201.1005.A1" },
    });
    expect(r.statut).toBe(409);
    const journal = await base.db.query("SELECT acteur_id, details FROM journal_audit WHERE action = 'paiement.reference_en_double'");
    expect(journal.rows).toHaveLength(1);
    expect(journal.rows[0].acteur_id).toBe(ids.brice);
    expect(journal.rows[0].details).toEqual({ operateur: "mtn", reference: "MP241201.1005.A1" });
  });

  it("un patient ne voit ni ne touche les rendez-vous d'un autre", async () => {
    const { rows } = await base.db.query("SELECT id FROM rendez_vous WHERE patient_id = $1 LIMIT 1", [ids.awa]);
    expect((await appel("GET", `/rendez-vous/${rows[0].id}`, { patient: ids.brice })).statut).toBe(404);
    expect((await appel("POST", `/rendez-vous/${rows[0].id}/annulation`, { patient: ids.brice })).statut).toBe(404);
  });

  it("libère le créneau si la référence n'est pas saisie dans les 15 min", async () => {
    const { rows } = await base.db.query(
      "SELECT id FROM rendez_vous WHERE patient_id = $1 AND statut = 'en_attente_paiement'",
      [ids.brice],
    );
    decalage = 16 * MINUTE;
    const r = await appel("POST", `/rendez-vous/${rows[0].id}/paiement`, {
      patient: ids.brice,
      corps: { operateur: "orange", reference: "PP241201.1016.B2" },
    });
    expect(r.statut).toBe(422);
    expect(r.corps.message).toContain("15 minutes");
    expect((await appel("GET", `/rendez-vous/${rows[0].id}`, { patient: ids.brice })).corps.statut).toBe("reservation_expiree");
    // Le créneau n°3 est de nouveau libre.
    const fiche = await appel("GET", `/medecins/${ids.carine}`);
    expect(fiche.corps.creneauxLibres.map((c: { id: string }) => c.id)).toContain(creneau(3));
  });

  it("un créneau gardé puis abandonné peut être pris par un autre patient", async () => {
    // Awa avait gardé le créneau n°1 sans payer ; 16 min plus tard Brice le prend.
    decalage = 16 * MINUTE;
    const r = await reserver(ids.brice, 1);
    expect(r.statut).toBe(201);
  });
});

describe("annulation et crédit", () => {
  it("attend la vérification du paiement avant d'autoriser l'annulation", async () => {
    const { rows } = await base.db.query(
      "SELECT id FROM rendez_vous WHERE patient_id = $1 AND statut = 'paiement_a_verifier'",
      [ids.awa],
    );
    const r = await appel("POST", `/rendez-vous/${rows[0].id}/annulation`, { patient: ids.awa });
    expect(r.statut).toBe(422);
  });

  it("donne un crédit au patient qui annule un rendez-vous payé plus de 24 h avant, puis le crédit sert une fois", async () => {
    // L'administrateur a vérifié le paiement d'Awa (écran admin : prochaine étape).
    await base.db.query(
      "UPDATE rendez_vous SET statut = 'confirme' WHERE patient_id = $1 AND statut = 'paiement_a_verifier'",
      [ids.awa],
    );
    const { rows } = await base.db.query("SELECT id FROM rendez_vous WHERE patient_id = $1 AND statut = 'confirme'", [ids.awa]);
    const annulation = await appel("POST", `/rendez-vous/${rows[0].id}/annulation`, { patient: ids.awa });
    expect(annulation.corps).toEqual({ statut: "annule_patient", creditObtenu: true });
    expect((await appel("GET", "/rendez-vous", { patient: ids.awa })).corps.creditsDisponibles).toBe(1);

    const avecCredit = await reserver(ids.awa, 4, { utiliserCredit: true });
    expect(avecCredit.statut).toBe(201);
    expect(avecCredit.corps.statut).toBe("confirme");
    expect(avecCredit.corps.paiement).toBeUndefined();

    const liste = await appel("GET", "/rendez-vous", { patient: ids.awa });
    expect(liste.corps.creditsDisponibles).toBe(0);
    expect(liste.corps.rendezVous.find((r: { id: string }) => r.id === avecCredit.corps.rendezVousId).payeAvecCredit).toBe(true);
    // Plus de crédit : la demande suivante est refusée.
    expect((await reserver(ids.awa, 5, { utiliserCredit: true })).statut).toBe(422);
  });

  it("ne donne pas de crédit si le patient annule moins de 24 h avant", async () => {
    // Le n°6 est demain à 9 h (dans 23 h). Awa n'a qu'un rendez-vous à venir (le n°4) : elle peut réserver.
    const { corps: rdv } = await reserver(ids.awa, 6, { utiliserCredit: false });
    await base.db.query("UPDATE rendez_vous SET statut = 'confirme' WHERE id = $1", [rdv.rendezVousId]);
    const r = await appel("POST", `/rendez-vous/${rdv.rendezVousId}/annulation`, { patient: ids.awa });
    expect(r.corps).toEqual({ statut: "annule_patient", creditObtenu: false });
  });

  it("si deux patients cliquent en même temps sur le même créneau, un seul l'obtient", async () => {
    await base.db.query(
      `INSERT INTO creneau (id, medecin_id, debut, fin) VALUES ('${creneau(8)}', '${ids.carine}', '2026-12-11 08:00+01', '2026-12-11 08:30+01')`,
    );
    await base.db.query("UPDATE rendez_vous SET statut = 'honore' WHERE patient_id = $1", [ids.brice]); // libère sa limite
    const resultats = await Promise.all([reserver(ids.awa, 8), reserver(ids.brice, 8)]);
    expect(resultats.map((r) => r.statut).sort()).toEqual([201, 409]);
  });

  it("refuse un créneau passé", async () => {
    expect((await reserver(ids.brice, 7)).statut).toBe(422);
  });
});
