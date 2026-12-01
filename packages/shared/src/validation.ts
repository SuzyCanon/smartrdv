/**
 * Règles de validation avec Zod : elles vérifient ce que l'utilisateur envoie
 * AVANT qu'on s'en serve. Les mêmes règles tournent dans le navigateur et sur le serveur.
 */
import { z } from "zod";
import { OPERATEURS_MOBILE_MONEY, REGIONS_CAMEROUN } from "./regles.js";

/** Numéro camerounais : +237 suivi de 9 chiffres commençant par 6 (mobile) ou 2 (fixe). Les espaces sont acceptés. */
export const telephoneCameroun = z
  .string()
  .transform((v) => v.replace(/\s+/g, ""))
  .pipe(z.string().regex(/^\+237[62]\d{8}$/, "Numéro camerounais attendu, par exemple +237 6XX XX XX XX"));

/**
 * Référence de transaction Mobile Money saisie par le patient.
 * On reste volontairement souple sur le format (lettres, chiffres, points, tirets, 6 à 40 caractères)
 * car MTN et Orange n'ont pas le même format ; l'administrateur la compare ensuite au relevé.
 */
export const referenceTransaction = z
  .string()
  .trim()
  .toUpperCase()
  .pipe(z.string().regex(/^[A-Z0-9.-]{6,40}$/, "Référence invalide : 6 à 40 lettres ou chiffres"));

export const soumissionPaiement = z.object({
  rendezVousId: z.uuid(),
  operateur: z.enum(OPERATEURS_MOBILE_MONEY),
  reference: referenceTransaction,
});
export type SoumissionPaiement = z.infer<typeof soumissionPaiement>;

export const region = z.enum(REGIONS_CAMEROUN);
