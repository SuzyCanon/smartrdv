/** Assemble le module réservation : on branche ici les adaptateurs PostgreSQL sur les ports. */
import { Module } from "@nestjs/common";
import type pg from "pg";
import { POOL } from "../db/base.module.js";
import { GardePatientProvisoire } from "../identification/identification-provisoire.js";
import { DepotReservationPostgres } from "./adaptateurs/depot-reservation-postgres.js";
import { LecturesRendezVousPostgres } from "./adaptateurs/lectures-rendez-vous-postgres.js";
import { ReservationController } from "./api/reservation.controller.js";
import { ServiceReservation } from "./application/service-reservation.js";
import { HORLOGE, type Horloge } from "../commun/horloge.module.js";

@Module({
  controllers: [ReservationController],
  providers: [
    GardePatientProvisoire,
    { provide: LecturesRendezVousPostgres, inject: [POOL], useFactory: (pool: pg.Pool) => new LecturesRendezVousPostgres(pool) },
    {
      provide: ServiceReservation,
      inject: [POOL, HORLOGE],
      useFactory: (pool: pg.Pool, horloge: Horloge) => new ServiceReservation(new DepotReservationPostgres(pool), horloge),
    },
  ],
})
export class ReservationModule {}
