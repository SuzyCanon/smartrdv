import { Module } from "@nestjs/common";
import { AnnuaireController } from "./annuaire.controller.js";
import { AnnuaireService } from "./annuaire.service.js";

@Module({ controllers: [AnnuaireController], providers: [AnnuaireService] })
export class AnnuaireModule {}
