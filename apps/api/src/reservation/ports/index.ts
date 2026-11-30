/**
 * Les « ports » : ce dont les règles de réservation ont besoin, sans dire QUEL outil le fait.
 * Les adaptateurs (dossier ../adaptateurs) brancheront les vrais outils dessus.
 */

/** Envoyer un SMS (code de connexion, confirmation « OUI » la veille). */
export interface EnvoyeurSms {
  envoyer(telephone: string, message: string): Promise<void>;
}

/** Envoyer un e-mail (rappel 24 h avant) : sera branché sur Amazon SES. */
export interface EnvoyeurEmail {
  envoyer(destinataire: string, sujet: string, texte: string): Promise<void>;
}

/** Lire et enregistrer les rendez-vous : sera branché sur PostgreSQL. */
export interface DepotRendezVous {
  compterRdvAVenir(patientId: string, maintenant: Date): Promise<number>;
}
