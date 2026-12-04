/**
 * Vérification manuelle des frais de 500 FCFA par un administrateur (écran « Paiements à vérifier »).
 * L'administrateur cherche la référence dans le relevé du compte marchand MTN ou Orange, puis :
 * - valide : le paiement est « vérifié » et le rendez-vous « confirmé » ;
 * - refuse : le paiement est « rejeté » et le rendez-vous « paiement rejeté », ce qui libère le créneau.
 * Chaque décision est écrite dans le journal d'audit (qui, quoi, quand).
 */
import { ErreurMetier } from "../../commun/erreur-metier.js";
import { peutDeciderPaiement, type StatutRendezVous } from "../domaine/regles-reservation.js";
import type { DepotReservation, Horloge } from "../ports/index.js";

export type DecisionAdmin = "valider" | "refuser";

export class ServicePaiementsAdmin {
  constructor(
    private readonly depot: DepotReservation,
    private readonly horloge: Horloge,
  ) {}

  async decider(
    adminId: string,
    paiementId: string,
    decision: DecisionAdmin,
  ): Promise<{ statutPaiement: "verifie" | "rejete"; statutRendezVous: StatutRendezVous }> {
    const maintenant = this.horloge.maintenant();
    return this.depot.enTransaction(async (tx) => {
      const paiement = await tx.lirePaiementPourDecision(paiementId);
      if (!paiement) throw new ErreurMetier("introuvable", "Paiement introuvable");

      const autorisation = peutDeciderPaiement(paiement.statut, paiement.statutRendezVous);
      if (!autorisation.autorise) throw new ErreurMetier("conflit", autorisation.raison);

      const statutPaiement = decision === "valider" ? "verifie" : "rejete";
      const statutRendezVous: StatutRendezVous = decision === "valider" ? "confirme" : "paiement_rejete";
      await tx.enregistrerDecisionPaiement(paiement.id, statutPaiement, adminId, maintenant);
      await tx.changerStatut(paiement.rendezVousId, statutRendezVous);
      await tx.journaliser({
        acteurId: adminId,
        action: decision === "valider" ? "paiement.verifier" : "paiement.rejeter",
        cibleType: "paiement_frais",
        cibleId: paiement.id,
        details: { rendezVousId: paiement.rendezVousId },
      });
      return { statutPaiement, statutRendezVous };
    });
  }
}
