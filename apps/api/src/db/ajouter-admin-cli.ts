/**
 * Relie un compte de l'annuaire Cognito « équipe » à un administrateur SmartRDV.
 *   pnpm --filter @smartrdv/api db:ajouter-admin -- <sub> <email>
 * <sub> : le « sub » de la personne, visible dans la console Cognito (Utilisateurs > la personne > « sub »).
 * Pourquoi à la main ? Personne ne doit pouvoir devenir admin tout seul : c'est vous qui décidez.
 * Le fichier .env (DATABASE_URL) dit sur quelle base on travaille : vérifiez-le avant.
 */
import pg from "pg";

const [sub, email] = process.argv.slice(2).filter((a) => a !== "--");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
if (!sub || !UUID.test(sub) || !email?.includes("@")) {
  console.error("Usage : pnpm --filter @smartrdv/api db:ajouter-admin -- <sub Cognito> <email>");
  process.exit(1);
}
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL manquante (adresse de la base PostgreSQL)");
  process.exit(1);
}
const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  const r = await client.query(
    `INSERT INTO utilisateur (cognito_sub, role, email) VALUES ($1, 'admin', $2)
     ON CONFLICT (cognito_sub) DO NOTHING RETURNING id`,
    [sub.toLowerCase(), email.trim().toLowerCase()],
  );
  console.log(r.rowCount ? `Administrateur ajouté (id ${r.rows[0].id}).` : "Ce compte Cognito est déjà relié à un utilisateur : rien n'a changé.");
} finally {
  await client.end();
}
