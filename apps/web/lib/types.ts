/** Formes des réponses de l'API (voir apps/api). */
import type { OperateurMobileMoney } from "@smartrdv/shared";

export interface Specialite {
  id: number;
  libelle: string;
}

export interface MedecinTrouve {
  id: string;
  prenom: string;
  nom: string;
  specialite: string;
  region: string;
  ville: string;
  adresseCabinet: string;
  prochainCreneau: string | null;
  noteMoyenne: number | null;
}

export interface FicheMedecin extends Omit<MedecinTrouve, "prochainCreneau" | "noteMoyenne"> {
  presentation: string | null;
  prestations: { id: string; libelle: string; dureeMinutes: number; tarifFcfa: number }[];
  creneauxLibres: { id: string; debut: string; fin: string }[];
  avis: { note: number; commentaire: string | null; creeLe: string }[];
}

export interface InstructionsPaiement {
  montantFcfa: number;
  numeros: Record<OperateurMobileMoney, { numero: string; fictif: boolean }>;
  payerAvant: string;
}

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

export interface RendezVous {
  id: string;
  statut: StatutRendezVous;
  debut: string;
  fin: string;
  creeLe: string;
  medecin: { id: string; prenom: string; nom: string; specialite: string; ville: string; adresseCabinet: string };
  prestation: string;
  payeAvecCredit: boolean;
  verificationAvant: string | null;
  paiement?: InstructionsPaiement;
}

export type StatutPaiement = "a_verifier" | "verifie" | "rejete";

export interface PaiementAdmin {
  id: string;
  statut: StatutPaiement;
  operateur: OperateurMobileMoney;
  reference: string;
  montantFcfa: number;
  soumisLe: string;
  echeance: string;
  enRetard: boolean;
  tentativesEnDouble: number;
  patient: { prenom: string; nom: string; telephoneMasque: string | null };
  rendezVous: { id: string; debut: string; medecin: string };
}

export interface IndicateursPaiements {
  aVerifier: number;
  enRetard: number;
  refuses30Jours: number;
  referencesEnDouble7Jours: number;
}
