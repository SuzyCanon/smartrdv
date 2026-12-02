/**
 * Règles métier de la réservation. Fonctions « pures » : mêmes entrées = même résultat,
 * sans base de données, sans réseau, sans horloge cachée (on passe « maintenant » en paramètre).
 */
import {
  DELAI_ANNULATION_AVEC_CREDIT_HEURES,
  DELAI_REPONSE_REPORT_HEURES,
  DELAI_SAISIE_PAIEMENT_MINUTES,
  DELAI_VERIFICATION_PAIEMENT_HEURES,
  HEURE_DEBUT_VERIFICATION,
  HEURE_FIN_VERIFICATION,
  MAX_RDV_A_VENIR,
} from "@smartrdv/shared";

const HEURE_MS = 60 * 60 * 1000;

/** Le Cameroun est à UTC+1 toute l'année (pas d'heure d'été). */
const DECALAGE_CAMEROUN_MS = 1 * HEURE_MS;

export type Decision = { autorise: true } | { autorise: false; raison: string };

/** Un patient peut-il prendre un nouveau rendez-vous ? (au plus 2 à venir) */
export function peutReserver(nombreRdvAVenir: number): Decision {
  if (nombreRdvAVenir >= MAX_RDV_A_VENIR) {
    return {
      autorise: false,
      raison: `Vous avez déjà ${MAX_RDV_A_VENIR} rendez-vous à venir. Annulez-en un ou attendez qu'il soit passé.`,
    };
  }
  return { autorise: true };
}

export type AuteurAnnulation = "patient" | "medecin";
export type ConsequenceAnnulation = "credit" | "aucune";

/**
 * Que deviennent les 500 FCFA quand un rendez-vous est annulé ?
 * - annulé par le médecin : toujours un crédit ;
 * - annulé par le patient plus de 24 h avant : un crédit ;
 * - annulé par le patient moins de 24 h avant : rien (frais non remboursables).
 */
export function consequenceAnnulation(
  auteur: AuteurAnnulation,
  debutRdv: Date,
  maintenant: Date,
): ConsequenceAnnulation {
  if (auteur === "medecin") return "credit";
  const heuresAvant = (debutRdv.getTime() - maintenant.getTime()) / HEURE_MS;
  return heuresAvant > DELAI_ANNULATION_AVEC_CREDIT_HEURES ? "credit" : "aucune";
}

/**
 * Heure limite pour qu'un administrateur vérifie une référence de paiement :
 * 2 h de travail, comptées seulement entre 8 h et 20 h (heure du Cameroun).
 * Exemple : soumise à 19 h 30, il reste 30 min ce soir puis 1 h 30 demain, donc 9 h 30.
 */
export function echeanceVerificationPaiement(soumisLe: Date): Date {
  let restantMs = DELAI_VERIFICATION_PAIEMENT_HEURES * HEURE_MS;
  // On travaille en « heure locale » en décalant l'horloge de +1 h.
  let curseur = soumisLe.getTime() + DECALAGE_CAMEROUN_MS;

  while (restantMs > 0) {
    const jour = new Date(curseur);
    const debutJournee = Date.UTC(jour.getUTCFullYear(), jour.getUTCMonth(), jour.getUTCDate(), HEURE_DEBUT_VERIFICATION);
    const finJournee = Date.UTC(jour.getUTCFullYear(), jour.getUTCMonth(), jour.getUTCDate(), HEURE_FIN_VERIFICATION);

    if (curseur < debutJournee) {
      curseur = debutJournee;
    } else if (curseur >= finJournee) {
      curseur = debutJournee + 24 * HEURE_MS; // 8 h le lendemain
    } else {
      const utilisable = Math.min(restantMs, finJournee - curseur);
      curseur += utilisable;
      restantMs -= utilisable;
    }
  }
  return new Date(curseur - DECALAGE_CAMEROUN_MS);
}

/** Un report proposé par le médecin sans réponse du patient pendant 24 h devient une annulation par le médecin. */
export function reportExpire(proposeLe: Date, maintenant: Date): boolean {
  return maintenant.getTime() - proposeLe.getTime() >= DELAI_REPONSE_REPORT_HEURES * HEURE_MS;
}

/** Les statuts d'un rendez-vous (mêmes valeurs que dans la base de données). */
export type StatutRendezVous =
  | "en_attente_paiement"
  | "paiement_a_verifier"
  | "confirme"
  | "report_propose"
  | "annule_patient"
  | "annule_medecin"
  | "paiement_rejete"
  | "reservation_expiree"
  | "honore"
  | "absent";

/**
 * Le patient a choisi un créneau mais n'a pas saisi sa référence de paiement :
 * au-delà de 15 minutes, la réservation expire et le créneau est rendu aux autres.
 */
export function reservationExpiree(creeLe: Date, maintenant: Date): boolean {
  return maintenant.getTime() - creeLe.getTime() >= DELAI_SAISIE_PAIEMENT_MINUTES * 60 * 1000;
}

/** Le patient peut-il saisir sa référence de paiement pour ce rendez-vous ? */
export function peutSaisirPaiement(statut: StatutRendezVous, creeLe: Date, maintenant: Date): Decision {
  if (statut === "paiement_a_verifier") {
    return { autorise: false, raison: "Une référence a déjà été envoyée pour ce rendez-vous. Elle est en cours de vérification." };
  }
  if (statut !== "en_attente_paiement") {
    return { autorise: false, raison: "Ce rendez-vous n'attend pas de paiement." };
  }
  if (reservationExpiree(creeLe, maintenant)) {
    return {
      autorise: false,
      raison: `Le délai de ${DELAI_SAISIE_PAIEMENT_MINUTES} minutes est dépassé et le créneau a été libéré. Choisissez un nouveau créneau.`,
    };
  }
  return { autorise: true };
}

/**
 * Le patient peut-il annuler ? Pas pendant la vérification du paiement (2 h au plus) :
 * on ne sait pas encore si les 500 FCFA ont vraiment été reçus, donc on ne peut pas donner de crédit.
 */
export function peutAnnulerPatient(statut: StatutRendezVous, debutRdv: Date, maintenant: Date): Decision {
  if (debutRdv.getTime() <= maintenant.getTime()) {
    return { autorise: false, raison: "Ce rendez-vous est déjà commencé ou passé." };
  }
  if (statut === "paiement_a_verifier") {
    return {
      autorise: false,
      raison: "Votre paiement est en cours de vérification. Vous pourrez annuler dès qu'il sera confirmé.",
    };
  }
  if (statut !== "en_attente_paiement" && statut !== "confirme") {
    return { autorise: false, raison: "Ce rendez-vous ne peut plus être annulé." };
  }
  return { autorise: true };
}

/**
 * Que gagne le patient qui annule lui-même ?
 * Rien s'il n'avait pas encore payé ; sinon la règle des 24 h (voir consequenceAnnulation).
 */
export function consequenceAnnulationPatient(
  statut: StatutRendezVous,
  debutRdv: Date,
  maintenant: Date,
): ConsequenceAnnulation {
  if (statut !== "confirme") return "aucune";
  return consequenceAnnulation("patient", debutRdv, maintenant);
}

/** États d'un paiement de frais (mêmes valeurs que dans la base). */
export type StatutPaiement = "a_verifier" | "verifie" | "rejete";

/**
 * Un administrateur peut-il valider ou refuser ce paiement ?
 * Seulement s'il attend une vérification ET que le rendez-vous attend toujours ce paiement.
 * (Une décision déjà prise ne se change pas ici : en cas d'erreur, on passe par un remboursement.)
 */
export function peutDeciderPaiement(statutPaiement: StatutPaiement, statutRdv: StatutRendezVous): Decision {
  if (statutPaiement !== "a_verifier") {
    return { autorise: false, raison: "Ce paiement a déjà été traité par un administrateur." };
  }
  if (statutRdv !== "paiement_a_verifier") {
    return { autorise: false, raison: "Ce rendez-vous n'attend plus de vérification de paiement." };
  }
  return { autorise: true };
}

/** Le délai de vérification (2 h entre 8 h et 20 h) est-il dépassé ? Sert à mettre la ligne en avant. */
export function verificationEnRetard(echeance: Date, maintenant: Date): boolean {
  return maintenant.getTime() > echeance.getTime();
}
