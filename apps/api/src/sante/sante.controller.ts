import { Controller, Get } from "@nestjs/common";

/** GET /sante : permet à AWS (et à nous) de vérifier que l'API répond. */
@Controller("sante")
export class SanteController {
  @Get()
  verifier() {
    return { statut: "ok" };
  }
}
