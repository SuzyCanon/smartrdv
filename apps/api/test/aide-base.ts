/**
 * Donne une base PostgreSQL vide et migrée pour un fichier de tests.
 * - Par défaut : un vrai PostgreSQL dans Docker (Testcontainers), comme dans la CI.
 * - Sans Docker : mettez TEST_DATABASE_URL=postgres://utilisateur:motdepasse@localhost:5432/postgres
 *   et chaque fichier de tests crée (puis efface) sa propre base sur ce serveur.
 */
import { randomUUID } from "node:crypto";
import { PostgreSqlContainer } from "@testcontainers/postgresql";
import pg from "pg";
import { migrer } from "../src/db/migrer.js";

export interface BaseDeTest {
  url: string;
  db: pg.Client;
  arreter(): Promise<void>;
}

export async function baseDeTest(): Promise<BaseDeTest> {
  let url: string;
  let nettoyer: () => Promise<void>;

  const serveur = process.env.TEST_DATABASE_URL;
  if (serveur) {
    const nom = `test_${randomUUID().replaceAll("-", "")}`;
    const admin = new pg.Client({ connectionString: serveur });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${nom}`); // nom généré ici, pas une saisie extérieure
    const u = new URL(serveur);
    u.pathname = `/${nom}`;
    url = u.toString();
    nettoyer = async () => {
      await admin.query(`DROP DATABASE IF EXISTS ${nom} WITH (FORCE)`);
      await admin.end();
    };
  } else {
    const conteneur = await new PostgreSqlContainer("postgres:17-alpine").start();
    url = conteneur.getConnectionUri();
    nettoyer = async () => {
      await conteneur.stop();
    };
  }

  const db = new pg.Client({ connectionString: url });
  await db.connect();
  await migrer(db);
  return {
    url,
    db,
    async arreter() {
      await db.end();
      await nettoyer();
    },
  };
}
