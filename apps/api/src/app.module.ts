import { Module } from "@nestjs/common";
import { SanteController } from "./sante/sante.controller.js";

/** Le module racine : il rassemble tous les modules de l'API. */
@Module({
  controllers: [SanteController],
})
export class AppModule {}
