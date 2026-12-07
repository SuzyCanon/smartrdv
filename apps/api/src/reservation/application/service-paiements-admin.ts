/**
 * Vérification manuelle des frais de 500 FCFA par un administrateur (écran « Paiements à vérifier »).
 * L'administrateur cherche la référence dans le relevé du compte marchand MTN ou Orange, puis :
 * - valide : le paiement est « vérifié » et le rendez-vous « confirmé » ;
 * - refuse : le paiement est « rejeté » et le rendez-vous « paiement rejeté », ce qui libère le créneau.
 * Chaque décision est écrite dans le journal d'audit (qui, quoi, quand).
 * Ensuite, le patient reçoit un e-mail avec le résultat (s'il a une adresse e-mail).
 */
import { Logger } from "@nestjs/common";
import { ErreurMetier } from "../../commun/erreur-metier.js";
import { emailPaiementRefuse, emailPaiementValide } from "../domaine/emails-paiement.js";
import { peutDeciderPaiement, type StatutRendezVous } from "../domaine/regles-reservation.js";
import type { DepotReservation, EnvoyeurEmail, Horloge } from "../ports/index.js";

export type DecisionAdmin = "valider" | "refuser";

export class ServicePaiementsAdmin {
  private readonly logger = new Logger("ServicePaiementsAdmin");

  constructor(
    private readonly depot: DepotReservation,
    private readonly horloge: Horloge,
    private readonly envoyeurEmail: EnvoyeurEmail,
  ) {}

  async decider(
    adminId: string,
    paiementId: string,
    decision: DecisionAdmin,
  ): Promise<{ statutPaiement: "verifie" | "rejete"; statutRendezVous: StatutRendezVous; emailEnvoye: boolean }> {
    const maintenant = this.horloge.maintenant();
    const { resultat, email } = await this.depot.enTransaction(async (tx) => {
      const paiement = await tx.lirePaiementPourDecision(paiementId);
      if (!paiement) throw new ErreurMetier("introuvable", "Paiement introuvable");

      const autorisation = peutDeciderPaiement(paiement.statut, paiement.statutRendezVous);
      if (!autorisation.autorise) throw new ErreurMetier("conflit", autorisation.raison);

      const statutPaiement: "verifie" | "rejete" = decision === "valider" ? "verifie" : "rejete";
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
      return { resultat: { statutPaiement, statutRendezVous }, email: await tx.lireInfosEmailPaiement(paiement.id) };
    });

    // L'e-mail part APRÈS l'enregistrement : la décision est sûre même si l'envoi échoue.
    // Si l'envoi échoue, l'admin le voit (emailEnvoye = false) ; on ne réessaie pas encore automatiquement.
    let emailEnvoye = false;
    if (email) {
      const message = decision === "valider" ? emailPaiementValide(email) : emailPaiementRefuse(email);
      try {
        await this.envoyeurEmail.envoyer(email.email, message.sujet, message.texte);
        emailEnvoye = true;
      } catch (erreur) {
        // Pas d'adresse ni de nom dans ce message : les journaux ne doivent pas garder de données personnelles.
        this.logger.error(`E-mail non envoyé pour le paiement ${paiementId} : ${(erreur as Error).message}`);
      }
    }
    return { ...resultat, emailEnvoye };
  }
}
