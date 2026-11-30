/**
 * Tests d'intégration du schéma : on démarre un VRAI PostgreSQL (dans Docker, grâce à Testcontainers),
 * on applique les migrations, puis on vérifie que la base refuse ce qu'elle doit refuser.
 */
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrer } from "../src/db/migrer.js";

let conteneur: StartedPostgreSqlContainer;
let db: pg.Client;

// Données de démonstration (inventées, jamais de vraies données de patients).
const ids = {
  patientA: "00000000-0000-0000-0000-00000000000a",
  patientB: "00000000-0000-0000-0000-00000000000b",
  medecin: "00000000-0000-0000-0000-00000000000c",
  prestation: "00000000-0000-0000-0000-0000000000d1",
  creneau: "00000000-0000-0000-0000-0000000000e1",
};

beforeAll(async () => {
  conteneur = await new PostgreSqlContainer("postgres:17-alpine").start();
  db = new pg.Client({ connectionString: conteneur.getConnectionUri() });
  await db.connect();
  await migrer(db);

  await db.query(`
    INSERT INTO utilisateur (id, cognito_sub, role, telephone) VALUES
      ('${ids.patientA}', 'sub-a', 'patient', '+237650000001'),
      ('${ids.patientB}', 'sub-b', 'patient', '+237650000002'),
      ('${ids.medecin}',  'sub-c', 'medecin', '+237690000003');
    INSERT INTO patient (utilisateur_id, prenom, nom, consentement_le, consentement_version) VALUES
      ('${ids.patientA}', 'Awa', 'Démo', now(), 'v1'),
      ('${ids.patientB}', 'Brice', 'Démo', now(), 'v1');
    INSERT INTO specialite (id, libelle) VALUES (1, 'Cardiologie');
    INSERT INTO medecin (utilisateur_id, prenom, nom, specialite_id, numero_onmc, statut, region, ville, adresse_cabinet)
      VALUES ('${ids.medecin}', 'Carine', 'Démo', 1, 'ONMC-0001', 'valide', 'centre', 'Yaoundé', 'Bastos');
    INSERT INTO prestation (id, medecin_id, libelle, duree_minutes, tarif_fcfa)
      VALUES ('${ids.prestation}', '${ids.medecin}', 'Consultation', 30, 15000);
    INSERT INTO creneau (id, medecin_id, debut, fin)
      VALUES ('${ids.creneau}', '${ids.medecin}', '2026-12-10 10:00+01', '2026-12-10 10:30+01');
  `);
});

afterAll(async () => {
  await db?.end();
  await conteneur?.stop();
});

const nouveauRdv = (patient: string) =>
  db.query(
    "INSERT INTO rendez_vous (creneau_id, patient_id, prestation_id) VALUES ($1, $2, $3) RETURNING id",
    [ids.creneau, patient, ids.prestation],
  );

describe("schéma V1", () => {
  it("ne réapplique pas une migration déjà faite", async () => {
    expect(await migrer(db)).toEqual([]);
  });

  it("refuse un deuxième rendez-vous actif sur le même créneau", async () => {
    await nouveauRdv(ids.patientA);
    await expect(nouveauRdv(ids.patientB)).rejects.toThrow(/un_rdv_actif_par_creneau/);
  });

  it("libère le créneau quand le rendez-vous est annulé", async () => {
    await db.query("UPDATE rendez_vous SET statut = 'annule_patient' WHERE creneau_id = $1", [ids.creneau]);
    await expect(nouveauRdv(ids.patientB)).resolves.toBeDefined();
  });

  it("refuse deux créneaux qui se chevauchent pour le même médecin", async () => {
    await expect(
      db.query("INSERT INTO creneau (medecin_id, debut, fin) VALUES ($1, '2026-12-10 10:15+01', '2026-12-10 10:45+01')", [
        ids.medecin,
      ]),
    ).rejects.toThrow(/conflicting key value|exclusion/);
  });

  it("refuse des frais différents de 500 FCFA et une référence utilisée deux fois", async () => {
    const { rows } = await db.query<{ id: string }>(
      "SELECT id FROM rendez_vous WHERE statut = 'paiement_a_verifier' LIMIT 1",
    );
    const rdv = rows[0]!.id;
    await expect(
      db.query(
        "INSERT INTO paiement_frais (rendez_vous_id, montant_fcfa, operateur, reference, echeance) VALUES ($1, 1000, 'mtn', 'REF123456', now())",
        [rdv],
      ),
    ).rejects.toThrow(/check/i);
    await db.query(
      "INSERT INTO paiement_frais (rendez_vous_id, operateur, reference, echeance) VALUES ($1, 'mtn', 'REF123456', now())",
      [rdv],
    );
    const autre = await db.query<{ id: string }>("SELECT id FROM rendez_vous WHERE id <> $1 LIMIT 1", [rdv]);
    await expect(
      db.query(
        "INSERT INTO paiement_frais (rendez_vous_id, operateur, reference, echeance) VALUES ($1, 'mtn', 'REF123456', now())",
        [autre.rows[0]!.id],
      ),
    ).rejects.toThrow(/duplicate key/);
  });

  it("interdit de modifier ou d'effacer le journal d'audit", async () => {
    await db.query("INSERT INTO journal_audit (acteur_id, action, cible_type, cible_id) VALUES ($1, 'medecin.valider', 'medecin', $2)", [
      ids.medecin,
      ids.medecin,
    ]);
    await expect(db.query("UPDATE journal_audit SET action = 'autre'")).rejects.toThrow(/journal d'audit/);
    await expect(db.query("DELETE FROM journal_audit")).rejects.toThrow(/journal d'audit/);
    await expect(db.query("TRUNCATE journal_audit")).rejects.toThrow(/journal d'audit/);
  });
});
