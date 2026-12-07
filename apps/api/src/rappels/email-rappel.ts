/**
 * Le texte de l'e-mail de rappel envoyé au patient 24 h avant son rendez-vous.
 * Il demande aussi de confirmer sa présence (remplace le SMS « OUI » pendant le pilote).
 * Texte brut, comme les autres e-mails.
 */
import { DELAI_ANNULATION_AVEC_CREDIT_HEURES, FRAIS_RESERVATION_FCFA } from "@smartrdv/shared";
import { dateEnClair } from "../reservation/domaine/emails-paiement.js";

export interface InfosRappel {
  prenom: string;
  medecin: string;
  prestation: string;
  adresseCabinet: string;
  ville: string;
  debut: Date;
  lienConfirmation: string;
}

export function emailRappel(i: InfosRappel) {
  return {
    sujet: `Rappel : rendez-vous ${dateEnClair(i.debut)} avec ${i.medecin}`,
    texte: [
      `Bonjour ${i.prenom},`,
      "",
      "Nous vous rappelons votre rendez-vous :",
      "",
      `  Médecin : ${i.medecin}`,
      `  Motif   : ${i.prestation}`,
      `  Date    : ${dateEnClair(i.debut)}`,
      `  Adresse : ${i.adresseCabinet}, ${i.ville}`,
      "",
      "Merci de confirmer votre présence en ouvrant ce lien :",
      `  ${i.lienConfirmation}`,
      "",
      "Pensez à arriver quelques minutes en avance.",
      `Un empêchement ? Annulez dans « Mes rendez-vous » pour libérer la place. À moins de ${DELAI_ANNULATION_AVEC_CREDIT_HEURES} h, les frais de ${FRAIS_RESERVATION_FCFA} FCFA ne sont pas transformés en crédit.`,
      "",
      "L'équipe SmartRDV",
    ].join("\n"),
  };
}
