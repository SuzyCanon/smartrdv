/**
 * Points d'entrée HTTP du parcours de réservation (côté patient).
 *   POST /rendez-vous                     choisir un créneau
 *   GET  /rendez-vous                     mes rendez-vous + mes crédits
 *   GET  /rendez-vous/:id                 un rendez-vous (écran de paiement)
 *   POST /rendez-vous/:id/paiement        saisir la référence Mobile Money
 *   POST /rendez-vous/:id/annulation      annuler
 */
import { Body, Controller, Get, HttpCode, Inject, Param, ParseUUIDPipe, Post, UseGuards } from "@nestjs/common";
import { type DemandeReservation, demandeReservation, type SaisiePaiement, saisiePaiement } from "@smartrdv/shared";
import { ErreurMetier } from "../../commun/erreur-metier.js";
import { ValidationZod } from "../../commun/validation-zod.js";
import { GardePatientProvisoire, PatientConnecte } from "../../identification/identification-provisoire.js";
import { LecturesRendezVousPostgres } from "../adaptateurs/lectures-rendez-vous-postgres.js";
import { instructionsPaiement, ServiceReservation } from "../application/service-reservation.js";
import { HORLOGE, type Horloge } from "../../commun/horloge.module.js";

@Controller("rendez-vous")
@UseGuards(GardePatientProvisoire)
export class ReservationController {
  constructor(
    @Inject(ServiceReservation) private readonly service: ServiceReservation,
    @Inject(LecturesRendezVousPostgres) private readonly lectures: LecturesRendezVousPostgres,
    @Inject(HORLOGE) private readonly horloge: Horloge,
  ) {}

  @Post()
  reserver(
    @PatientConnecte() patientId: string,
    @Body(new ValidationZod(demandeReservation)) demande: DemandeReservation,
  ) {
    return this.service.reserver(patientId, demande);
  }

  @Get()
  async mesRendezVous(@PatientConnecte() patientId: string) {
    const maintenant = this.horloge.maintenant();
    const [rendezVous, creditsDisponibles] = await Promise.all([
      this.lectures.mesRendezVous(patientId, maintenant),
      this.lectures.creditsDisponibles(patientId),
    ]);
    return { rendezVous, creditsDisponibles };
  }

  @Get(":id")
  async unRendezVous(@PatientConnecte() patientId: string, @Param("id", ParseUUIDPipe) id: string) {
    const [rdv] = await this.lectures.mesRendezVous(patientId, this.horloge.maintenant(), id);
    if (!rdv) throw new ErreurMetier("introuvable", "Rendez-vous introuvable");
    return {
      ...rdv,
      paiement: rdv.statut === "en_attente_paiement" ? instructionsPaiement(rdv.creeLe) : undefined,
    };
  }

  @Post(":id/paiement")
  @HttpCode(200)
  saisirPaiement(
    @PatientConnecte() patientId: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Body(new ValidationZod(saisiePaiement)) saisie: SaisiePaiement,
  ) {
    return this.service.saisirPaiement(patientId, id, saisie);
  }

  @Post(":id/annulation")
  @HttpCode(200)
  annuler(@PatientConnecte() patientId: string, @Param("id", ParseUUIDPipe) id: string) {
    return this.service.annuler(patientId, id);
  }
}
