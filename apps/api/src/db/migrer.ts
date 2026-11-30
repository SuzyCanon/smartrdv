/**
 * Applique les fichiers SQL de db/migrations, dans l'ordre de leur nom (0001, 0002...).
 * Chaque fichier n'est appliqué qu'une fois : on note son nom dans la table migrations_appliquees.
 * Si un fichier échoue, tout ce fichier est annulé (transaction).
 */
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Client } from "pg";

export const DOSSIER_MIGRATIONS = join(import.meta.dirname, "..", "..", "db", "migrations");

export async function migrer(client: Client, dossier = DOSSIER_MIGRATIONS): Promise<string[]> {
  await client.query(
    `CREATE TABLE IF NOT EXISTS migrations_appliquees (
       nom text PRIMARY KEY,
       appliquee_le timestamptz NOT NULL DEFAULT now()
     )`,
  );
  const dejaFaites = new Set(
    (await client.query<{ nom: string }>("SELECT nom FROM migrations_appliquees")).rows.map((r) => r.nom),
  );
  const fichiers = (await readdir(dossier)).filter((f) => f.endsWith(".sql")).sort();
  const appliquees: string[] = [];

  for (const fichier of fichiers) {
    if (dejaFaites.has(fichier)) continue;
    const sql = await readFile(join(dossier, fichier), "utf8");
    await client.query("BEGIN");
    try {
      await client.query(sql);
      await client.query("INSERT INTO migrations_appliquees (nom) VALUES ($1)", [fichier]);
      await client.query("COMMIT");
      appliquees.push(fichier);
    } catch (erreur) {
      await client.query("ROLLBACK");
      throw new Error(`La migration ${fichier} a échoué`, { cause: erreur });
    }
  }
  return appliquees;
}
