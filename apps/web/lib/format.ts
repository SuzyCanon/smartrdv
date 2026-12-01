/** Affichage des dates et montants, toujours à l'heure du Cameroun (UTC+1), en français. */
const FUSEAU = "Africa/Douala";

/** « Mercredi 2 décembre » : majuscule seulement au début, comme en français. */
export const formatJour = (iso: string) => {
  const texte = new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU, weekday: "long", day: "numeric", month: "long" }).format(
    new Date(iso),
  );
  return texte.charAt(0).toUpperCase() + texte.slice(1);
};

export const formatHeure = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

export const formatJourHeure = (iso: string) => `${formatJour(iso)} à ${formatHeure(iso)}`;

export const formatFcfa = (montant: number) => `${new Intl.NumberFormat("fr-FR").format(montant)} FCFA`;

/** Regroupe des créneaux par jour (clé = date du Cameroun « AAAA-MM-JJ »), dans l'ordre. */
export function parJour<T extends { debut: string }>(creneaux: T[]): [string, T[]][] {
  const groupes = new Map<string, T[]>();
  for (const c of creneaux) {
    const cle = new Intl.DateTimeFormat("en-CA", { timeZone: FUSEAU }).format(new Date(c.debut));
    groupes.set(cle, [...(groupes.get(cle) ?? []), c]);
  }
  return [...groupes.entries()];
}

export const LIBELLES_STATUTS: Record<string, { texte: string; ton: "attente" | "ok" | "fin" | "alerte" }> = {
  en_attente_paiement: { texte: "En attente de votre paiement", ton: "attente" },
  paiement_a_verifier: { texte: "Paiement en cours de vérification", ton: "attente" },
  confirme: { texte: "Confirmé", ton: "ok" },
  report_propose: { texte: "Le médecin propose un autre créneau", ton: "alerte" },
  annule_patient: { texte: "Annulé par vous", ton: "fin" },
  annule_medecin: { texte: "Annulé par le médecin", ton: "alerte" },
  paiement_rejete: { texte: "Paiement non trouvé", ton: "alerte" },
  reservation_expiree: { texte: "Expiré (paiement non reçu à temps)", ton: "fin" },
  honore: { texte: "Terminé", ton: "fin" },
  absent: { texte: "Absent", ton: "fin" },
};
