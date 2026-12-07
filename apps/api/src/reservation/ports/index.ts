/**
 * Les « ports » : ce dont les règles de réservation ont besoin, sans dire QUEL outil le fait.
 * Les adaptateurs (dossier ../adaptateurs) branchent les vrais outils dessus.
 */
import type { OperateurMobileMoney } from "@smartrdv/shared";
import type { InfosEmailPaiement } from "../domaine/emails-paiement.js";
import type { StatutPaiement, StatutRendezVous } from "../domaine/regles-reservation.js";

/** Envoyer un SMS : pas utilisé pendant le pilote (tout passe par e-mail), gardé pour plus tard. */
export interface EnvoyeurSms {
  envoyer(telephone: string, message: string): Promise<void>;
}

/** Envoyer un e-mail (résultat du paiement, rappel et confirmation de présence 24 h avant). Amazon SES en production. */
export interface EnvoyeurEmail {
  envoyer(destinataire: string, sujet: string, texte: string): Promise<void>;
}

/** L'heure qu'il est (voir commun/horloge.module.ts). */
export type { Horloge } from "../../commun/horloge.module.js";

export interface CreneauAReserver {
  id: string;
  medecinId: string;
  debut: Date;
  medecinValide: boolean;
}

export interface PrestationAReserver {
  id: string;
  medecinId: string;
  active: boolean;
}

export interface PaiementAVerifier {
  id: string;
  statut: StatutPaiement;
  rendezVousId: string;
  statutRendezVous: StatutRendezVous;
}

export interface RendezVousDuPatient {
  id: string;
  statut: StatutRendezVous;
  creeLe: Date;
  debut: Date;
}

/**
 * Les opérations faites DANS une transaction : soit tout est enregistré, soit rien.
 * Exemple : créer le rendez-vous ET consommer le crédit, jamais l'un sans l'autre.
 */
export interface TransactionReservation {
  /** Bloque le patient le temps de la transaction (évite 3 réservations par double-clic). Faux s'il n'existe pas. */
  verrouillerPatient(patientId: string): Promise<boolean>;
  lireCreneau(creneauId: string): Promise<CreneauAReserver | null>;
  lirePrestation(prestationId: string): Promise<PrestationAReserver | null>;
  /** Libère les créneaux gardés pour un paiement qui n'est jamais arrivé (créés avant `limite`). */
  expirerGardesDepassees(creneauId: string, limite: Date): Promise<void>;
  /** Rendez-vous à venir qui comptent dans la limite de 2 (les gardes expirées ne comptent pas). */
  compterRdvAVenir(patientId: string, maintenant: Date, limiteGarde: Date): Promise<number>;
  /** Prend le plus ancien crédit non utilisé du patient (et le bloque). Null s'il n'en a pas. */
  prendreCreditDisponible(patientId: string): Promise<string | null>;
  creerRendezVous(rdv: {
    creneauId: string;
    patientId: string;
    prestationId: string;
    motif?: string;
    statut: StatutRendezVous;
    creeLe: Date;
  }): Promise<string>;
  utiliserCredit(creditId: string, rendezVousId: string): Promise<void>;
  /** Lit un rendez-vous SEULEMENT s'il appartient à ce patient, et le bloque. */
  lireRendezVousDuPatient(rendezVousId: string, patientId: string): Promise<RendezVousDuPatient | null>;
  referenceDejaUtilisee(operateur: OperateurMobileMoney, reference: string): Promise<boolean>;
  enregistrerPaiement(p: {
    rendezVousId: string;
    operateur: OperateurMobileMoney;
    reference: string;
    soumisLe: Date;
    echeance: Date;
  }): Promise<void>;
  changerStatut(rendezVousId: string, statut: StatutRendezVous, annuleLe?: Date): Promise<void>;
  /** Lit un paiement de frais et son rendez-vous, et bloque les deux le temps de la décision. */
  lirePaiementPourDecision(paiementId: string): Promise<PaiementAVerifier | null>;
  /** Ce qu'il faut pour écrire au patient. Null s'il n'a pas d'adresse e-mail (compte par téléphone seul). */
  lireInfosEmailPaiement(paiementId: string): Promise<(InfosEmailPaiement & { email: string }) | null>;
  enregistrerDecisionPaiement(paiementId: string, statut: "verifie" | "rejete", adminId: string, quand: Date): Promise<void>;
  creerCredit(patientId: string, origine: "annulation_patient_24h", rendezVousOrigineId: string): Promise<void>;
  /** Journal d'audit : jamais de nom, téléphone ni motif dans `details`. */
  journaliser(entree: {
    acteurId: string;
    action: string;
    cibleType: string;
    cibleId: string;
    details: Record<string, unknown>;
  }): Promise<void>;
}

/** Lire et enregistrer les rendez-vous : branché sur PostgreSQL. */
export interface DepotReservation {
  enTransaction<T>(travail: (tx: TransactionReservation) => Promise<T>): Promise<T>;
}
