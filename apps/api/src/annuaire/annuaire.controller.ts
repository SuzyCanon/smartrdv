/**
 * GET /specialites           liste des spécialités
 * GET /medecins?specialite=&region=&ville=   recherche
 * GET /medecins/:id          fiche, prestations, créneaux libres, avis publiés
 */
import { Controller, Get, Inject, Param, ParseUUIDPipe, Query } from "@nestjs/common";
import { type RechercheMedecins, rechercheMedecins } from "@smartrdv/shared";
import { HORLOGE, type Horloge } from "../commun/horloge.module.js";
import { ErreurMetier } from "../commun/erreur-metier.js";
import { ValidationZod } from "../commun/validation-zod.js";
import { AnnuaireService } from "./annuaire.service.js";

@Controller()
export class AnnuaireController {
  constructor(
    @Inject(AnnuaireService) private readonly annuaire: AnnuaireService,
    @Inject(HORLOGE) private readonly horloge: Horloge,
  ) {}

  @Get("specialites")
  specialites() {
    return this.annuaire.specialites();
  }

  @Get("medecins")
  rechercher(@Query(new ValidationZod(rechercheMedecins)) critere: RechercheMedecins) {
    return this.annuaire.rechercher(critere, this.horloge.maintenant());
  }

  @Get("medecins/:id")
  async fiche(@Param("id", ParseUUIDPipe) id: string) {
    const fiche = await this.annuaire.fiche(id, this.horloge.maintenant());
    if (!fiche) throw new ErreurMetier("introuvable", "Médecin introuvable");
    return fiche;
  }
}
