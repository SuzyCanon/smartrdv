/**
 * Le texte des e-mails envoyés au patient quand un administrateur a vérifié sa référence de paiement.
 * Fonctions « pures » (pas de base, pas de réseau) : faciles à tester et à relire.
 * Texte brut seulement (pas de HTML) : lisible partout, même sur un petit téléphone.
 */
import { FRAIS_RESERVATION_FCFA } from "@smartrdv/shared";

export interface InfosEmailPaiement {
  prenom: string;
  medecin: string;
  adresseCabinet: string;
  ville: string;
  debut: Date;
  operateur: "mtn" | "orange";
  reference: string;
}

const FUSEAU = "Africa/Douala";
const NOM_OPERATEUR = { mtn: "MTN Mobile Money", orange: "Orange Money" } as const;

/** « jeudi 10 décembre 2026 à 08:00 », toujours à l'heure du Cameroun, quel que soit le serveur. */
export function dateEnClair(date: Date): string {
  const jour = new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU, dateStyle: "full" }).format(date);
  const heure = new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU, hour: "2-digit", minute: "2-digit" }).format(date);
  return `${jour} à ${heure}`;
}

export function emailPaiementValide(i: InfosEmailPaiement) {
  return {
    sujet: `Rendez-vous confirmé : ${i.medecin}, ${dateEnClair(i.debut)}`,
    texte: [
      `Bonjour ${i.prenom},`,
      "",
      `Nous avons bien reçu vos frais de réservation de ${FRAIS_RESERVATION_FCFA} FCFA (${NOM_OPERATEUR[i.operateur]}, référence ${i.reference}).`,
      "Votre rendez-vous est confirmé :",
      "",
      `  Médecin : ${i.medecin}`,
      `  Date    : ${dateEnClair(i.debut)}`,
      `  Adresse : ${i.adresseCabinet}, ${i.ville}`,
      "",
      "La veille, vous recevrez un e-mail de rappel : cliquez sur le lien pour confirmer votre présence.",
      "Un empêchement ? Annulez plus de 24 h avant dans « Mes rendez-vous » : les frais deviennent un crédit pour un prochain rendez-vous.",
      "",
      "L'équipe SmartRDV",
    ].join("\n"),
  };
}

export function emailPaiementRefuse(i: InfosEmailPaiement) {
  return {
    sujet: "Paiement non trouvé : votre rendez-vous n'est pas confirmé",
    texte: [
      `Bonjour ${i.prenom},`,
      "",
      `Nous n'avons pas trouvé votre paiement de ${FRAIS_RESERVATION_FCFA} FCFA (${NOM_OPERATEUR[i.operateur]}, référence ${i.reference}) sur le compte SmartRDV.`,
      `Votre rendez-vous avec ${i.medecin} du ${dateEnClair(i.debut)} n'est donc pas confirmé, et le créneau a été libéré.`,
      "",
      "Que faire ?",
      `  1. Vérifiez la référence dans le SMS de confirmation envoyé par ${NOM_OPERATEUR[i.operateur]} : une erreur de saisie arrive vite.`,
      "  2. Si vous n'avez pas encore payé : reprenez un rendez-vous sur SmartRDV, payez, puis saisissez la référence exacte.",
      "  3. Si l'argent a bien quitté votre compte : répondez à cet e-mail en joignant le SMS de l'opérateur. Après vérification, nous vous remboursons.",
      "",
      "L'équipe SmartRDV",
    ].join("\n"),
  };
}
