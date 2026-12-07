/**
 * Les règles du pilote, écrites à UN SEUL endroit.
 * Le site, l'API et plus tard l'application mobile lisent ces valeurs ici.
 */

/** Frais de réservation payés par le patient à SmartRDV (non remboursables, transformés en crédit si le médecin annule). */
export const FRAIS_RESERVATION_FCFA = 500;

/** Un patient ne peut pas avoir plus de 2 rendez-vous à venir en même temps. */
export const MAX_RDV_A_VENIR = 2;

/** Une annulation par le patient plus de 24 h avant donne un crédit. */
export const DELAI_ANNULATION_AVEC_CREDIT_HEURES = 24;

/** Le patient reçoit un e-mail de rappel 24 h avant son rendez-vous (e-mail seulement, pas de SMS). */
export const DELAI_RAPPEL_HEURES = 24;

/** Un administrateur vérifie la référence de paiement dans les 2 h (entre 8 h et 20 h). */
export const DELAI_VERIFICATION_PAIEMENT_HEURES = 2;
export const HEURE_DEBUT_VERIFICATION = 8;
export const HEURE_FIN_VERIFICATION = 20;

/** Sans réponse du patient à un report proposé par le médecin pendant 24 h, c'est une annulation par le médecin. */
export const DELAI_REPONSE_REPORT_HEURES = 24;

/** Les 10 régions du Cameroun couvertes par la recherche. */
export const REGIONS_CAMEROUN = [
  "adamaoua",
  "centre",
  "est",
  "extreme_nord",
  "littoral",
  "nord",
  "nord_ouest",
  "ouest",
  "sud",
  "sud_ouest",
] as const;
export type Region = (typeof REGIONS_CAMEROUN)[number];

export const OPERATEURS_MOBILE_MONEY = ["mtn", "orange"] as const;
export type OperateurMobileMoney = (typeof OPERATEURS_MOBILE_MONEY)[number];

/**
 * Après avoir choisi un créneau, le patient a 15 minutes pour envoyer les 500 FCFA et saisir la référence.
 * Pendant ce temps, le créneau lui est gardé ; ensuite il est libéré pour les autres patients.
 */
export const DELAI_SAISIE_PAIEMENT_MINUTES = 15;

/**
 * Numéros marchands SmartRDV où le patient envoie les frais.
 * FICTIFS pour l'instant : à remplacer par les vrais numéros MTN et Orange avant le lancement.
 */
export const NUMEROS_MARCHANDS: Record<OperateurMobileMoney, { numero: string; fictif: boolean }> = {
  mtn: { numero: "+237 650 00 00 00", fictif: true },
  orange: { numero: "+237 690 00 00 00", fictif: true },
};

/** Noms des régions tels qu'on les affiche aux patients. */
export const LIBELLES_REGIONS: Record<Region, string> = {
  adamaoua: "Adamaoua",
  centre: "Centre",
  est: "Est",
  extreme_nord: "Extrême-Nord",
  littoral: "Littoral",
  nord: "Nord",
  nord_ouest: "Nord-Ouest",
  ouest: "Ouest",
  sud: "Sud",
  sud_ouest: "Sud-Ouest",
};
