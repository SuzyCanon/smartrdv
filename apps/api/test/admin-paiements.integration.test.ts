/**
 * Tests d'intégration de l'écran admin « Paiements à vérifier » :
 * vraie API NestJS + vraie base PostgreSQL, appelées en HTTP comme le fera le site.
 */
import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../src/app.module.js";
import { HORLOGE, type Horloge } from "../src/commun/horloge.module.js";
import { EnvoyeurEmailJournal } from "../src/notifications/envoyeur-email-journal.js";
import { ENVOYEUR_EMAIL } from "../src/notifications/notifications.module.js";
import { type BaseDeTest, baseDeTest } from "./aide-base.js";

let base: BaseDeTest;
let app: INestApplication;
let adresse: string;
let emails: EnvoyeurEmailJournal;

// « Maintenant » : le 1er décembre 2026 à 10 h, heure du Cameroun.
const MAINTENANT = new Date("2026-12-01T10:00:00+01:00");

const ids = {
  admin: "00000000-0000-4000-8000-0000000000d1",
  awa: "00000000-0000-4000-8000-0000000000a1",
  brice: "00000000-0000-4000-8000-0000000000a2",
  carine: "00000000-0000-4000-8000-0000000000c1",
  consultation: "00000000-0000-4000-8000-0000000000b1",
  inconnu: "00000000-0000-4000-8000-0000000000ff",
};
const creneau = (n: number) => `00000000-0000-4000-8000-0000000000e${n}`;
const rdv = (n: number) => `00000000-0000-4000-8000-0000000000f${n}`;
const paiement = (n: number) => `00000000-0000-4000-8000-00000000009${n}`;

beforeAll(async () => {
  base = await baseDeTest();
  await base.db.query(`
    INSERT INTO utilisateur (id, cognito_sub, role, telephone, email) VALUES
      ('${ids.admin}',  'sub-admin',  'admin',   NULL,            'admin@exemple.test'),
      ('${ids.awa}',    'sub-awa',    'patient', '+237650000101', 'awa@exemple.test'),
      ('${ids.brice}',  'sub-brice',  'patient', '+237650000102', NULL),
      ('${ids.carine}', 'sub-carine', 'medecin', '+237690000003', NULL);
    INSERT INTO patient (utilisateur_id, prenom, nom, consentement_le, consentement_version) VALUES
      ('${ids.awa}', 'Awa', 'Démo', now(), 'v1'), ('${ids.brice}', 'Brice', 'Démo', now(), 'v1');
    INSERT INTO specialite (id, libelle) VALUES (1, 'Cardiologie');
    INSERT INTO medecin (utilisateur_id, prenom, nom, specialite_id, numero_onmc, statut, region, ville, adresse_cabinet) VALUES
      ('${ids.carine}', 'Carine', 'Mbarga', 1, 'ONMC-0001', 'valide', 'centre', 'Yaoundé', 'Bastos');
    INSERT INTO prestation (id, medecin_id, libelle, duree_minutes, tarif_fcfa)
      VALUES ('${ids.consultation}', '${ids.carine}', 'Consultation', 30, 15000);
    INSERT INTO creneau (id, medecin_id, debut, fin) VALUES
      ('${creneau(1)}', '${ids.carine}', '2026-12-10 08:00+01', '2026-12-10 08:30+01'),
      ('${creneau(2)}', '${ids.carine}', '2026-12-10 08:30+01', '2026-12-10 09:00+01');
    INSERT INTO rendez_vous (id, creneau_id, patient_id, prestation_id, statut) VALUES
      ('${rdv(1)}', '${creneau(1)}', '${ids.awa}',   '${ids.consultation}', 'paiement_a_verifier'),
      ('${rdv(2)}', '${creneau(2)}', '${ids.brice}', '${ids.consultation}', 'paiement_a_verifier');
    -- Le paiement d'Awa aurait dû être vérifié à 9 h 45 (en retard), celui de Brice avant 11 h 30.
    INSERT INTO paiement_frais (id, rendez_vous_id, operateur, reference, soumis_le, echeance) VALUES
      ('${paiement(1)}', '${rdv(1)}', 'mtn',    'MP241201.0745.A1', '2026-12-01 07:45+01', '2026-12-01 09:45+01'),
      ('${paiement(2)}', '${rdv(2)}', 'orange', 'PP241201.0930.B2', '2026-12-01 09:30+01', '2026-12-01 11:30+01');
    -- Brice a déjà essayé une référence utilisée par quelqu'un d'autre.
    INSERT INTO journal_audit (acteur_id, action, cible_type, cible_id, cree_le)
      VALUES ('${ids.brice}', 'paiement.reference_en_double', 'rendez_vous', '${rdv(2)}', '2026-11-30 12:00+01');
  `);

  process.env.DATABASE_URL = base.url;
  app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0);
  adresse = await app.getUrl();
  app.get<Horloge>(HORLOGE).maintenant = () => MAINTENANT;
  emails = app.get<EnvoyeurEmailJournal>(ENVOYEUR_EMAIL);
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

async function appel(methode: "GET" | "POST", chemin: string, admin?: string) {
  const reponse = await fetch(`${adresse}${chemin}`, {
    method: methode,
    headers: admin ? { "x-admin-id": admin } : {},
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { statut: reponse.status, corps: (await reponse.json()) as any };
}

describe("accès à l'écran admin", () => {
  it("refuse sans identifiant d'admin (401)", async () => {
    expect((await appel("GET", "/admin/paiements")).statut).toBe(401);
  });

  it("refuse un patient qui se fait passer pour un admin (403)", async () => {
    expect((await appel("GET", "/admin/paiements", ids.awa)).statut).toBe(403);
  });

  it("refuse un statut inconnu (400)", async () => {
    expect((await appel("GET", "/admin/paiements?statut=tout", ids.admin)).statut).toBe(400);
  });
});

describe("paiements à vérifier", () => {
  it("liste les paiements, le plus urgent d'abord, avec le téléphone masqué", async () => {
    const r = await appel("GET", "/admin/paiements", ids.admin);
    expect(r.statut).toBe(200);
    expect(r.corps.paiements.map((p: { reference: string }) => p.reference)).toEqual(["MP241201.0745.A1", "PP241201.0930.B2"]);
    const [awa, brice] = r.corps.paiements;
    expect(awa.enRetard).toBe(true);
    expect(brice.enRetard).toBe(false);
    expect(awa.patient).toEqual({ prenom: "Awa", nom: "Démo", telephoneMasque: "+237 6•• •• 01 01" });
    expect(awa.rendezVous.medecin).toBe("Dr Carine Mbarga");
    expect(brice.tentativesEnDouble).toBe(1);
    expect(r.corps.indicateurs).toEqual({ aVerifier: 2, enRetard: 1, refuses30Jours: 0, referencesEnDouble7Jours: 1 });
  });

  it("valider : paiement vérifié, rendez-vous confirmé, décision au journal", async () => {
    const r = await appel("POST", `/admin/paiements/${paiement(1)}/validation`, ids.admin);
    expect(r.statut).toBe(200);
    expect(r.corps).toEqual({ statutPaiement: "verifie", statutRendezVous: "confirme", emailEnvoye: true });

    const { rows } = await base.db.query("SELECT verifie_par, verifie_le FROM paiement_frais WHERE id = $1", [paiement(1)]);
    expect(rows[0].verifie_par).toBe(ids.admin);
    expect(rows[0].verifie_le).toEqual(MAINTENANT);
    const journal = await base.db.query("SELECT acteur_id, cible_id, details FROM journal_audit WHERE action = 'paiement.verifier'");
    expect(journal.rows).toEqual([{ acteur_id: ids.admin, cible_id: paiement(1), details: { rendezVousId: rdv(1) } }]);
  });

  it("valider : Awa reçoit un e-mail de confirmation", () => {
    expect(emails.envoyes).toHaveLength(1);
    expect(emails.envoyes[0]!.destinataire).toBe("awa@exemple.test");
    expect(emails.envoyes[0]!.sujet).toBe("Rendez-vous confirmé : Dr Carine Mbarga, jeudi 10 décembre 2026 à 08:00");
  });

  it("refuse une deuxième décision sur le même paiement (409)", async () => {
    const r = await appel("POST", `/admin/paiements/${paiement(1)}/refus`, ids.admin);
    expect(r.statut).toBe(409);
    expect(r.corps.message).toBe("Ce paiement a déjà été traité par un administrateur.");
  });

  it("refuser : paiement rejeté et créneau de nouveau libre", async () => {
    const r = await appel("POST", `/admin/paiements/${paiement(2)}/refus`, ids.admin);
    // Brice n'a pas d'adresse e-mail : la décision est enregistrée, mais aucun e-mail ne part.
    expect(r.corps).toEqual({ statutPaiement: "rejete", statutRendezVous: "paiement_rejete", emailEnvoye: false });
    expect(emails.envoyes).toHaveLength(1);

    const fiche = await fetch(`${adresse}/medecins/${ids.carine}`).then((x) => x.json());
    expect(JSON.stringify(fiche)).toContain(creneau(2));

    const liste = await appel("GET", "/admin/paiements?statut=rejete", ids.admin);
    expect(liste.corps.paiements.map((p: { id: string }) => p.id)).toEqual([paiement(2)]);
    expect(liste.corps.indicateurs.aVerifier).toBe(0);
    expect(liste.corps.indicateurs.refuses30Jours).toBe(1);
  });

  it("répond 404 pour un paiement inconnu", async () => {
    expect((await appel("POST", `/admin/paiements/${ids.inconnu}/validation`, ids.admin)).statut).toBe(404);
  });
});
