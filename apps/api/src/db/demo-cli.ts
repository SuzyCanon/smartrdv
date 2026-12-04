/** Charge les données de démonstration (db/demo/donnees-demo.sql) dans la base DATABASE_URL. Refusé en production. */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import pg from "pg";

if (process.env.NODE_ENV === "production") {
  console.error("Refusé : pas de données de démonstration en production");
  process.exit(1);
}
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL manquante (adresse de la base PostgreSQL)");
  process.exit(1);
}
const sql = await readFile(join(import.meta.dirname, "..", "..", "db", "demo", "donnees-demo.sql"), "utf8");
const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query("BEGIN");
  await client.query(sql);
  await client.query("COMMIT");
  console.log("Données de démonstration chargées (patients : Awa, Brice, Chantal, Hervé ; admin : admin@exemple.test)");
} catch (erreur) {
  await client.query("ROLLBACK");
  throw erreur;
} finally {
  await client.end();
}
