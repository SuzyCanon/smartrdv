/**
 * Envoyeur d'e-mails pour le développement : il n'envoie RIEN sur Internet.
 * Il affiche l'e-mail dans le terminal de l'API, pour que l'on puisse tester sans compte Amazon.
 * Interdit en production (voir notifications.module.ts) : le terminal garderait des données personnelles.
 */
import { Logger } from "@nestjs/common";
import type { EnvoyeurEmail } from "../reservation/ports/index.js";

export class EnvoyeurEmailJournal implements EnvoyeurEmail {
  private readonly logger = new Logger("E-mail (mode journal, rien n'est envoyé)");

  /** Les derniers e-mails « envoyés », gardés en mémoire (utile pour les tests). */
  readonly envoyes: { destinataire: string; sujet: string; texte: string }[] = [];

  async envoyer(destinataire: string, sujet: string, texte: string) {
    this.envoyes.push({ destinataire, sujet, texte });
    if (this.envoyes.length > 50) this.envoyes.shift();
    this.logger.log(`\nÀ : ${destinataire}\nSujet : ${sujet}\n\n${texte}\n`);
  }
}
