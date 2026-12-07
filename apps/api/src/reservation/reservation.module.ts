/** Assemble le module réservation : on branche ici les adaptateurs PostgreSQL sur les ports. */
import { Module } from "@nestjs/common";
import type pg from "pg";
import { POOL } from "../db/base.module.js";
import { GardeAdminProvisoire } from "../identification/identification-admin-provisoire.js";
import { GardePatientProvisoire } from "../identification/identification-provisoire.js";
import { DepotReservationPostgres } from "./adaptateurs/depot-reservation-postgres.js";
import { LecturesAdminPostgres } from "./adaptateurs/lectures-admin-postgres.js";
import { LecturesRendezVousPostgres } from "./adaptateurs/lectures-rendez-vous-postgres.js";
import { AdminPaiementsController } from "./api/admin-paiements.controller.js";
import { ReservationController } from "./api/reservation.controller.js";
import { ServicePaiementsAdmin } from "./application/service-paiements-admin.js";
import { ServiceReservation } from "./application/service-reservation.js";
import { HORLOGE, type Horloge } from "../commun/horloge.module.js";
import { ENVOYEUR_EMAIL } from "../notifications/notifications.module.js";
import type { EnvoyeurEmail } from "./ports/index.js";

@Module({
  controllers: [ReservationController, AdminPaiementsController],
  providers: [
    GardePatientProvisoire,
    GardeAdminProvisoire,
    { provide: LecturesAdminPostgres, inject: [POOL], useFactory: (pool: pg.Pool) => new LecturesAdminPostgres(pool) },
    {
      provide: ServicePaiementsAdmin,
      inject: [POOL, HORLOGE, ENVOYEUR_EMAIL],
      useFactory: (pool: pg.Pool, horloge: Horloge, email: EnvoyeurEmail) =>
        new ServicePaiementsAdmin(new DepotReservationPostgres(pool), horloge, email),
    },
    { provide: LecturesRendezVousPostgres, inject: [POOL], useFactory: (pool: pg.Pool) => new LecturesRendezVousPostgres(pool) },
    {
      provide: ServiceReservation,
      inject: [POOL, HORLOGE],
      useFactory: (pool: pg.Pool, horloge: Horloge) => new ServiceReservation(new DepotReservationPostgres(pool), horloge),
    },
  ],
})
export class ReservationModule {}
