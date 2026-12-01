/**
 * Le parcours de réservation du patient, étape par étape.
 * Ce fichier ORCHESTRE : il lit et écrit via les ports, et demande au domaine (règles pures) ce qui est permis.
 */
import {
  DELAI_SAISIE_PAIEMENT_MINUTES,
  type DemandeReservation,
  FRAIS_RESERVATION_FCFA,
  NUMEROS_MARCHANDS,
  type SaisiePaiement,
} from "@smartrdv/shared";
import { ErreurMetier, type TypeErreurMetier } from "../../commun/erreur-metier.js";
import {
  consequenceAnnulationPatient,
  echeanceVerificationPaiement,
  peutAnnulerPatient,
  peutReserver,
  peutSaisirPaiement,
  type StatutRendezVous,
} from "../domaine/regles-reservation.js";
import type { DepotReservation, Horloge } from "../ports/index.js";

const MINUTE_MS = 60 * 1000;

/** Ce que le patient doit faire pour payer : envoyer 500 FCFA à l'un de ces numéros, avant l'heure limite. */
export interface InstructionsPaiement {
  montantFcfa: number;
  numeros: typeof NUMEROS_MARCHANDS;
  payerAvant: Date;
}

export interface ResultatReservation {
  rendezVousId: string;
  statut: StatutRendezVous;
  /** Absent si le rendez-vous a été payé avec un crédit. */
  paiement?: InstructionsPaiement;
}

type Refus = { refus: { type: TypeErreurMetier; message: string } };

export function instructionsPaiement(creeLe: Date): InstructionsPaiement {
  return {
    montantFcfa: FRAIS_RESERVATION_FCFA,
    numeros: NUMEROS_MARCHANDS,
    payerAvant: new Date(creeLe.getTime() + DELAI_SAISIE_PAIEMENT_MINUTES * MINUTE_MS),
  };
}

export class ServiceReservation {
  constructor(
    private readonly depot: DepotReservation,
    private readonly horloge: Horloge,
  ) {}

  /** Étape 1 : le patient choisit un créneau. Le créneau lui est gardé 15 min (ou confirmé tout de suite s'il paie avec un crédit). */
  async reserver(patientId: string, demande: DemandeReservation): Promise<ResultatReservation> {
    const maintenant = this.horloge.maintenant();
    const limiteGarde = new Date(maintenant.getTime() - DELAI_SAISIE_PAIEMENT_MINUTES * MINUTE_MS);

    return this.depot.enTransaction(async (tx) => {
      if (!(await tx.verrouillerPatient(patientId))) {
        throw new ErreurMetier("interdit", "Seul un compte patient peut prendre rendez-vous");
      }

      const creneau = await tx.lireCreneau(demande.creneauId);
      if (!creneau || !creneau.medecinValide) throw new ErreurMetier("introuvable", "Ce créneau n'existe pas");
      if (creneau.debut.getTime() <= maintenant.getTime()) {
        throw new ErreurMetier("invalide", "Ce créneau est déjà passé");
      }

      const prestation = await tx.lirePrestation(demande.prestationId);
      if (!prestation || !prestation.active || prestation.medecinId !== creneau.medecinId) {
        throw new ErreurMetier("invalide", "Cette prestation n'est pas proposée par ce médecin");
      }

      const limite = peutReserver(await tx.compterRdvAVenir(patientId, maintenant, limiteGarde));
      if (!limite.autorise) throw new ErreurMetier("invalide", limite.raison);

      // Si quelqu'un avait gardé ce créneau sans jamais payer, on le libère maintenant.
      await tx.expirerGardesDepassees(creneau.id, limiteGarde);

      let creditId: string | null = null;
      if (demande.utiliserCredit) {
        creditId = await tx.prendreCreditDisponible(patientId);
        if (!creditId) throw new ErreurMetier("invalide", "Vous n'avez pas de crédit disponible");
      }

      const statut: StatutRendezVous = creditId ? "confirme" : "en_attente_paiement";
      // Si le créneau vient d'être pris par un autre patient, la base refuse ici (voir l'adaptateur).
      const rendezVousId = await tx.creerRendezVous({
        creneauId: creneau.id,
        patientId,
        prestationId: prestation.id,
        motif: demande.motif || undefined,
        statut,
        creeLe: maintenant,
      });

      if (creditId) {
        await tx.utiliserCredit(creditId, rendezVousId);
        return { rendezVousId, statut };
      }
      return { rendezVousId, statut, paiement: instructionsPaiement(maintenant) };
    });
  }

  /** Étape 2 : le patient a envoyé les 500 FCFA et saisit la référence reçue par SMS de MTN ou Orange. */
  async saisirPaiement(
    patientId: string,
    rendezVousId: string,
    saisie: SaisiePaiement,
  ): Promise<{ statut: StatutRendezVous; verificationAvant: Date }> {
    const maintenant = this.horloge.maintenant();

    // Certains refus doivent quand même ENREGISTRER quelque chose (créneau libéré, alerte fraude) :
    // on les renvoie comme résultat pour que la transaction soit validée, puis on lève l'erreur après.
    const resultat = await this.depot.enTransaction(async (tx): Promise<Refus | { statut: StatutRendezVous; verificationAvant: Date }> => {
      const rdv = await tx.lireRendezVousDuPatient(rendezVousId, patientId);
      if (!rdv) throw new ErreurMetier("introuvable", "Rendez-vous introuvable");

      const decision = peutSaisirPaiement(rdv.statut, rdv.creeLe, maintenant);
      if (!decision.autorise) {
        if (rdv.statut === "en_attente_paiement") await tx.changerStatut(rdv.id, "reservation_expiree");
        return { refus: { type: "invalide", message: decision.raison } };
      }

      if (await tx.referenceDejaUtilisee(saisie.operateur, saisie.reference)) {
        // Signalé dans le journal d'audit : l'administrateur verra la tentative.
        await tx.journaliser({
          acteurId: patientId,
          action: "paiement.reference_en_double",
          cibleType: "rendez_vous",
          cibleId: rdv.id,
          details: { operateur: saisie.operateur, reference: saisie.reference },
        });
        return {
          refus: {
            type: "conflit",
            message: "Cette référence a déjà été utilisée. Vérifiez le SMS de votre opérateur ou contactez-nous.",
          },
        };
      }

      const verificationAvant = echeanceVerificationPaiement(maintenant);
      await tx.enregistrerPaiement({
        rendezVousId: rdv.id,
        operateur: saisie.operateur,
        reference: saisie.reference,
        soumisLe: maintenant,
        echeance: verificationAvant,
      });
      await tx.changerStatut(rdv.id, "paiement_a_verifier");
      return { statut: "paiement_a_verifier", verificationAvant };
    });

    if ("refus" in resultat) throw new ErreurMetier(resultat.refus.type, resultat.refus.message);
    return resultat;
  }

  /** Le patient annule. Crédit de 500 FCFA s'il avait payé et annule plus de 24 h avant. */
  async annuler(patientId: string, rendezVousId: string): Promise<{ statut: StatutRendezVous; creditObtenu: boolean }> {
    const maintenant = this.horloge.maintenant();
    return this.depot.enTransaction(async (tx) => {
      const rdv = await tx.lireRendezVousDuPatient(rendezVousId, patientId);
      if (!rdv) throw new ErreurMetier("introuvable", "Rendez-vous introuvable");

      const decision = peutAnnulerPatient(rdv.statut, rdv.debut, maintenant);
      if (!decision.autorise) throw new ErreurMetier("invalide", decision.raison);

      const consequence = consequenceAnnulationPatient(rdv.statut, rdv.debut, maintenant);
      await tx.changerStatut(rdv.id, "annule_patient", maintenant);
      if (consequence === "credit") await tx.creerCredit(patientId, "annulation_patient_24h", rdv.id);
      return { statut: "annule_patient", creditObtenu: consequence === "credit" };
    });
  }
}
