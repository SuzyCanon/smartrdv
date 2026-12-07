/**
 * Envoie tout de suite les rappels dus (sans attendre le prochain tour de 15 min).
 * Pratique pour tester en local : pnpm --filter @smartrdv/api rappels:envoyer
 */
import pg from "pg";
import { creerEnvoyeurEmail } from "../notifications/notifications.module.js";
import { adresseSite } from "./rappels.module.js";
import { ServiceRappels } from "./service-rappels.js";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL manquante (adresse de la base PostgreSQL)");
  process.exit(1);
}
const pool = new pg.Pool({ connectionString: url, max: 1 });
try {
  const service = new ServiceRappels(pool, { maintenant: () => new Date() }, creerEnvoyeurEmail(), adresseSite());
  const { envoyes, echecs } = await service.envoyerRappelsDus();
  console.log(`Rappels envoyés : ${envoyes}, en échec : ${echecs}`);
} finally {
  await pool.end();
}
