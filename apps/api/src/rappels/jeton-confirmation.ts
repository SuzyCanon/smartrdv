/**
 * Le lien secret de confirmation de présence.
 * - 32 octets aléatoires (crypto de Node.js, pas de librairie) : impossible à deviner.
 * - La base ne garde que l'empreinte SHA-256 du jeton, comme pour un mot de passe.
 */
import { createHash, randomBytes } from "node:crypto";

export function hacherJeton(jeton: string): string {
  return createHash("sha256").update(jeton).digest("hex");
}

export function creerJetonConfirmation() {
  const jeton = randomBytes(32).toString("base64url");
  return { jeton, hash: hacherJeton(jeton) };
}

/** Un jeton bien formé : 43 caractères base64url. Refuser le reste évite des requêtes inutiles. */
export function jetonBienForme(jeton: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(jeton);
}
