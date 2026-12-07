import { Module } from "@nestjs/common";
import { APP_FILTER } from "@nestjs/core";
import { AnnuaireModule } from "./annuaire/annuaire.module.js";
import { FiltreErreurMetier } from "./commun/erreur-metier.js";
import { HorlogeModule } from "./commun/horloge.module.js";
import { IdentificationModule } from "./identification/identification.module.js";
import { BaseModule } from "./db/base.module.js";
import { NotificationsModule } from "./notifications/notifications.module.js";
import { RappelsModule } from "./rappels/rappels.module.js";
import { ReservationModule } from "./reservation/reservation.module.js";
import { SanteController } from "./sante/sante.controller.js";

/** Le module racine : il rassemble tous les modules de l'API. */
@Module({
  imports: [BaseModule, HorlogeModule, IdentificationModule, NotificationsModule, AnnuaireModule, ReservationModule, RappelsModule],
  controllers: [SanteController],
  providers: [{ provide: APP_FILTER, useClass: FiltreErreurMetier }],
})
export class AppModule {}
