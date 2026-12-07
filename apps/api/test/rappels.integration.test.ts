/** Tests d'intégration du rappel par e-mail 24 h avant : vraie base PostgreSQL, faux envoyeur d'e-mails. */
import { Logger } from "@nestjs/common";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { EnvoyeurEmail } from "../src/reservation/ports/index.js";
import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "../src/app.module.js";
import { HORLOGE, type Horloge } from "../src/commun/horloge.module.js";
import { ServiceRappels } from "../src/rappels/service-rappels.js";
import { type BaseDeTest, baseDeTest } from "./aide-base.js";

let base: BaseDeTest;
let pool: pg.Pool;
let app: INestApplication;
let adresse: string;

// « Maintenant » : le 9 décembre 2026 à 10 h, heure du Cameroun.
const MAINTENANT = new Date("2026-12-09T10:00:00+01:00");
const horloge = { maintenant: () => MAINTENANT };
const SITE = "http://site.test";
let lienAwa = "";

const ids = {
  awa: "00000000-0000-4000-8000-0000000000a1",
  brice: "00000000-0000-4000-8000-0000000000a2",
  carine: "00000000-0000-4000-8000-0000000000c1",
  consultation: "00000000-0000-4000-8000-0000000000b1",
};
const creneau = (n: number) => `00000000-0000-4000-8000-0000000000e${n}`;
const rdv = (n: number) => `00000000-0000-4000-8000-0000000000f${n}`;

beforeAll(async () => {
  vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
  vi.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
  base = await baseDeTest();
  await base.db.query(`
    INSERT INTO utilisateur (id, cognito_sub, role, telephone, email) VALUES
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
      ('${creneau(1)}', '${ids.carine}', '2026-12-10 08:00+01', '2026-12-10 08:30+01'), -- dans 22 h
      ('${creneau(2)}', '${ids.carine}', '2026-12-10 11:00+01', '2026-12-10 11:30+01'), -- dans 25 h : trop tôt
      ('${creneau(3)}', '${ids.carine}', '2026-12-09 15:00+01', '2026-12-09 15:30+01'), -- dans 5 h, mais pas confirmé
      ('${creneau(4)}', '${ids.carine}', '2026-12-09 16:00+01', '2026-12-09 16:30+01'), -- Brice, sans e-mail
      ('${creneau(5)}', '${ids.carine}', '2026-12-09 09:00+01', '2026-12-09 09:30+01'); -- déjà passé
    INSERT INTO rendez_vous (id, creneau_id, patient_id, prestation_id, statut) VALUES
      ('${rdv(1)}', '${creneau(1)}', '${ids.awa}',   '${ids.consultation}', 'confirme'),
      ('${rdv(2)}', '${creneau(2)}', '${ids.awa}',   '${ids.consultation}', 'confirme'),
      ('${rdv(3)}', '${creneau(3)}', '${ids.awa}',   '${ids.consultation}', 'paiement_a_verifier'),
      ('${rdv(4)}', '${creneau(4)}', '${ids.brice}', '${ids.consultation}', 'confirme'),
      ('${rdv(5)}', '${creneau(5)}', '${ids.awa}',   '${ids.consultation}', 'confirme');
  `);
  pool = new pg.Pool({ connectionString: base.url, max: 2 });
  process.env.DATABASE_URL = base.url;
  app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0);
  adresse = await app.getUrl();
});

afterAll(async () => {
  await app?.close();
  await pool?.end();
  await base?.arreter();
});

describe("rappel par e-mail 24 h avant", () => {
  it("si l'envoi échoue, rien n'est noté : le rappel sera réessayé", async () => {
    const envoyer = vi.fn<EnvoyeurEmail["envoyer"]>(async () => {
      throw new Error("SES indisponible");
    });
    expect(await new ServiceRappels(pool, horloge, { envoyer }, SITE).envoyerRappelsDus()).toEqual({ envoyes: 0, echecs: 1 });
    const { rows } = await base.db.query("SELECT rappel_envoye_le FROM rendez_vous WHERE id = $1", [rdv(1)]);
    expect(rows[0].rappel_envoye_le).toBeNull();
  });

  it("envoie seulement aux rendez-vous confirmés des prochaines 24 h, avec une adresse e-mail", async () => {
    const envoyer = vi.fn<EnvoyeurEmail["envoyer"]>(async () => undefined);
    expect(await new ServiceRappels(pool, horloge, { envoyer }, SITE).envoyerRappelsDus()).toEqual({ envoyes: 1, echecs: 0 });
    expect(envoyer).toHaveBeenCalledWith(
      "awa@exemple.test",
      "Rappel : rendez-vous jeudi 10 décembre 2026 à 08:00 avec Dr Carine Mbarga",
      expect.stringContaining("Motif   : Consultation"),
    );
    lienAwa = /http:\/\/site\.test\/confirmer\/(\S+)/.exec(envoyer.mock.calls[0]![2])![1]!;
    const { rows } = await base.db.query("SELECT id FROM rendez_vous WHERE rappel_envoye_le IS NOT NULL");
    expect(rows).toEqual([{ id: rdv(1) }]);
  });

  it("n'envoie jamais deux fois le même rappel", async () => {
    const envoyer = vi.fn<EnvoyeurEmail["envoyer"]>(async () => undefined);
    expect(await new ServiceRappels(pool, horloge, { envoyer }, SITE).envoyerRappelsDus()).toEqual({ envoyes: 0, echecs: 0 });
    expect(envoyer).not.toHaveBeenCalled();
  });

  it("le lendemain, le rendez-vous suivant reçoit son rappel à son tour", async () => {
    const envoyer = vi.fn<EnvoyeurEmail["envoyer"]>(async () => undefined);
    const plusTard = { maintenant: () => new Date("2026-12-09T12:00:00+01:00") };
    expect(await new ServiceRappels(pool, plusTard, { envoyer }, SITE).envoyerRappelsDus()).toEqual({ envoyes: 1, echecs: 0 });
    expect(envoyer.mock.calls[0]![1]).toContain("11:00");
  });
});

describe("confirmation de présence par le lien de l'e-mail", () => {
  const appel = async (methode: "GET" | "POST", jeton: string) => {
    const r = await fetch(`${adresse}/confirmations/${jeton}`, { method: methode });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { statut: r.status, corps: (await r.json()) as any };
  };

  beforeAll(() => {
    app.get<Horloge>(HORLOGE).maintenant = () => MAINTENANT;
  });

  it("ouvrir le lien ne confirme rien tout seul", async () => {
    const r = await appel("GET", lienAwa);
    expect(r.statut).toBe(200);
    expect(r.corps).toMatchObject({ medecin: "Dr Carine Mbarga", adresse: "Bastos, Yaoundé", presenceConfirmee: false, confirmable: true });
  });

  it("cliquer sur « Je confirme » note la présence et l'écrit au journal", async () => {
    const r = await appel("POST", lienAwa);
    expect(r.statut).toBe(200);
    expect(r.corps.presenceConfirmee).toBe(true);
    const { rows } = await base.db.query("SELECT oui_recu_le FROM rendez_vous WHERE id = $1", [rdv(1)]);
    expect(rows[0].oui_recu_le).toEqual(MAINTENANT);
    const journal = await base.db.query("SELECT details FROM journal_audit WHERE action = 'rendez_vous.presence_confirmee'");
    expect(journal.rows).toEqual([{ details: { canal: "email" } }]);
  });

  it("cliquer deux fois ne change rien (pas de deuxième ligne au journal)", async () => {
    expect((await appel("POST", lienAwa)).statut).toBe(200);
    const journal = await base.db.query("SELECT count(*)::int AS n FROM journal_audit WHERE action = 'rendez_vous.presence_confirmee'");
    expect(journal.rows[0].n).toBe(1);
  });

  it("un lien inventé ou mal formé répond 404", async () => {
    expect((await appel("GET", "a".repeat(43))).statut).toBe(404);
    expect((await appel("POST", "pas-un-jeton")).statut).toBe(404);
  });

  it("un rendez-vous annulé ne peut plus être confirmé (409)", async () => {
    await base.db.query("UPDATE rendez_vous SET statut = 'annule_patient', oui_recu_le = NULL WHERE id = $1", [rdv(1)]);
    expect((await appel("POST", lienAwa)).statut).toBe(409);
  });
});
