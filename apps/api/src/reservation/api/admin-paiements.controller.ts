/**
 * Écran admin « Paiements à vérifier ».
 *   GET  /admin/paiements?statut=a_verifier|verifie|rejete   liste + indicateurs
 *   POST /admin/paiements/:id/validation                     le paiement est dans le relevé
 *   POST /admin/paiements/:id/refus                          le paiement est introuvable
 */
import { BadRequestException, Controller, Get, HttpCode, Inject, Param, ParseUUIDPipe, Post, Query, UseGuards } from "@nestjs/common";
import { HORLOGE, type Horloge } from "../../commun/horloge.module.js";
import { AdminConnecte, GardeAdminProvisoire } from "../../identification/identification-admin-provisoire.js";
import { LecturesAdminPostgres } from "../adaptateurs/lectures-admin-postgres.js";
import { ServicePaiementsAdmin } from "../application/service-paiements-admin.js";
import type { StatutPaiement } from "../domaine/regles-reservation.js";

const STATUTS: StatutPaiement[] = ["a_verifier", "verifie", "rejete"];

@Controller("admin/paiements")
@UseGuards(GardeAdminProvisoire)
export class AdminPaiementsController {
  constructor(
    @Inject(ServicePaiementsAdmin) private readonly service: ServicePaiementsAdmin,
    @Inject(LecturesAdminPostgres) private readonly lectures: LecturesAdminPostgres,
    @Inject(HORLOGE) private readonly horloge: Horloge,
  ) {}

  @Get()
  async lister(@Query("statut") statut: string | undefined) {
    const choisi = (statut ?? "a_verifier") as StatutPaiement;
    if (!STATUTS.includes(choisi)) throw new BadRequestException("Statut inconnu");
    const maintenant = this.horloge.maintenant();
    const [paiements, indicateurs] = await Promise.all([
      this.lectures.paiements(choisi, maintenant),
      this.lectures.indicateurs(maintenant),
    ]);
    return { paiements, indicateurs };
  }

  @Post(":id/validation")
  @HttpCode(200)
  valider(@AdminConnecte() adminId: string, @Param("id", ParseUUIDPipe) id: string) {
    return this.service.decider(adminId, id, "valider");
  }

  @Post(":id/refus")
  @HttpCode(200)
  refuser(@AdminConnecte() adminId: string, @Param("id", ParseUUIDPipe) id: string) {
    return this.service.decider(adminId, id, "refuser");
  }
}
