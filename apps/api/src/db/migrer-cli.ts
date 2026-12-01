/** Lance les migrations sur la base indiquée par la variable d'environnement DATABASE_URL. */
import pg from "pg";
import { migrer } from "./migrer.js";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL manquante (adresse de la base PostgreSQL)");
  process.exit(1);
}
const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  const faites = await migrer(client);
  console.log(faites.length ? `Migrations appliquées : ${faites.join(", ")}` : "Base déjà à jour");
} finally {
  await client.end();
}
