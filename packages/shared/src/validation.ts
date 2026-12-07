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

/** Ce que le patient saisit sur l'écran de paiement (le rendez-vous est dans l'adresse de la page). */
export const saisiePaiement = soumissionPaiement.omit({ rendezVousId: true });
export type SaisiePaiement = z.infer<typeof saisiePaiement>;

/** Recherche de médecins : la spécialité et la région sont obligatoires, la ville est facultative. */
export const rechercheMedecins = z.object({
  specialite: z.coerce.number().int().positive(),
  region: region,
  ville: z.string().trim().min(2).max(60).optional(),
});
export type RechercheMedecins = z.infer<typeof rechercheMedecins>;

/** Demande de réservation d'un créneau. */
export const demandeReservation = z.object({
  creneauId: z.uuid(),
  prestationId: z.uuid(),
  /** Motif facultatif : c'est une donnée de santé, on limite sa taille et on ne l'écrit jamais dans les journaux. */
  motif: z.string().trim().max(300).optional(),
  /** Payer avec un crédit de 500 FCFA au lieu d'un nouveau paiement Mobile Money. */
  utiliserCredit: z.boolean().default(false),
});
export type DemandeReservation = z.infer<typeof demandeReservation>;

/** Version des conditions d'utilisation acceptées à l'inscription (RGPD : on garde la preuve du consentement). */
export const VERSION_CONDITIONS = "v1";

/** Ce que le patient remplit à sa première connexion (son e-mail vient de Cognito, déjà vérifié). */
export const inscriptionPatient = z.object({
  prenom: z.string().trim().min(1, "Indiquez votre prénom").max(60),
  nom: z.string().trim().min(1, "Indiquez votre nom").max(60),
  telephone: telephoneCameroun.optional(),
  consentement: z.literal(true, "Vous devez accepter les conditions d'utilisation"),
});
export type InscriptionPatient = z.infer<typeof inscriptionPatient>;

/** Ce que le site envoie à l'API pour l'inscription : la saisie + le jeton d'identité Cognito (qui porte l'e-mail vérifié). */
export const demandeInscriptionPatient = inscriptionPatient.extend({ jetonIdentite: z.string().min(1).max(8000) });
export type DemandeInscriptionPatient = z.infer<typeof demandeInscriptionPatient>;
