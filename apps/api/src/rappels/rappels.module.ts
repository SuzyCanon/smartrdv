/**
 * Lance l'envoi des rappels à intervalles réguliers, à l'intérieur de l'API,
 * et reçoit les confirmations de présence (lien de l'e-mail).
 * Réglage : RAPPELS_INTERVALLE_MINUTES (15 par défaut ; 0 = arrêté, par exemple pour les tests).
 * Pas de librairie de planification : un simple minuteur de Node.js suffit pour le pilote.
 */
import { Inject, Logger, Module, type OnApplicationBootstrap, type OnModuleDestroy } from "@nestjs/common";
import type pg from "pg";
import { HORLOGE, type Horloge } from "../commun/horloge.module.js";
import { POOL } from "../db/base.module.js";
import { ENVOYEUR_EMAIL } from "../notifications/notifications.module.js";
import type { EnvoyeurEmail } from "../reservation/ports/index.js";
import { ConfirmationController } from "./confirmation.controller.js";
import { ServiceRappels } from "./service-rappels.js";

export function intervalleRappelsMinutes(env: NodeJS.ProcessEnv = process.env): number {
  const valeur = Number(env.RAPPELS_INTERVALLE_MINUTES ?? 15);
  if (!Number.isFinite(valeur) || valeur < 0) throw new Error("RAPPELS_INTERVALLE_MINUTES doit être un nombre positif ou 0");
  return valeur;
}

/** Adresse du site pour le lien de confirmation. En local : le site Next.js sur le port 3001. */
export function adresseSite(env: NodeJS.ProcessEnv = process.env): string {
  const adresse = env.SITE_URL ?? (env.NODE_ENV === "production" ? undefined : "http://localhost:3001");
  if (!adresse) throw new Error("SITE_URL manquante (adresse du site, pour les liens des e-mails)");
  return adresse.replace(/\/$/, "");
}

@Module({
  controllers: [ConfirmationController],
  providers: [
    {
      provide: ServiceRappels,
      inject: [POOL, HORLOGE, ENVOYEUR_EMAIL],
      useFactory: (pool: pg.Pool, horloge: Horloge, email: EnvoyeurEmail) => new ServiceRappels(pool, horloge, email, adresseSite()),
    },
  ],
  exports: [ServiceRappels],
})
export class RappelsModule implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger("Rappels");
  private minuteur?: NodeJS.Timeout;
  private enCours = false;

  constructor(@Inject(ServiceRappels) private readonly service: ServiceRappels) {}

  onApplicationBootstrap() {
    const minutes = intervalleRappelsMinutes();
    if (minutes === 0) return;
    this.minuteur = setInterval(() => void this.tour(), minutes * 60_000);
    this.minuteur.unref(); // le minuteur n'empêche pas l'API de s'arrêter
  }

  onModuleDestroy() {
    clearInterval(this.minuteur);
  }

  private async tour() {
    if (this.enCours) return; // le tour précédent n'est pas fini : on attend le suivant
    this.enCours = true;
    try {
      await this.service.envoyerRappelsDus();
    } catch (erreur) {
      this.logger.error(`Tour de rappels en échec : ${(erreur as Error).message}`);
    } finally {
      this.enCours = false;
    }
  }
}
