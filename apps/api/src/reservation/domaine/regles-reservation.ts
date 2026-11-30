/**
 * Règles métier de la réservation. Fonctions « pures » : mêmes entrées = même résultat,
 * sans base de données, sans réseau, sans horloge cachée (on passe « maintenant » en paramètre).
 */
import {
  DELAI_ANNULATION_AVEC_CREDIT_HEURES,
  DELAI_REPONSE_REPORT_HEURES,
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
