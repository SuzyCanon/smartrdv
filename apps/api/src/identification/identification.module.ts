/**
 * Module « identification » : qui appelle l'API ?
 * Il choisit le mode au démarrage (demo ou cognito, voir mode-connexion.ts) et fournit les gardes à toute l'API.
 * En mode cognito, une variable manquante arrête l'API dès le démarrage : mieux vaut une panne visible
 * qu'une API qui refuse tout le monde en silence.
 */
import { Global, Module } from "@nestjs/common";
import { CompteController } from "./compte.controller.js";
import { GardeAdmin, GardePatient } from "./gardes.js";
import { MODE_CONNEXION, modeConnexion } from "./mode-connexion.js";
import { creerVerificateurCognito, VERIFICATEUR_JETONS, type VerificateurJetons } from "./verificateur-jetons.js";

/** En mode démo, aucun jeton n'est accepté : on ne contacte jamais AWS. */
const verificateurDemo: VerificateurJetons = {
  verifierAcces: () => Promise.reject(new Error("Pas de jeton en mode démo")),
  verifierIdentitePatient: () => Promise.reject(new Error("Pas de jeton en mode démo")),
};

@Global()
@Module({
  controllers: [CompteController],
  providers: [
    { provide: MODE_CONNEXION, useFactory: () => modeConnexion() },
    {
      provide: VERIFICATEUR_JETONS,
      inject: [MODE_CONNEXION],
      useFactory: (mode: string) => (mode === "cognito" ? creerVerificateurCognito() : verificateurDemo),
    },
    GardePatient,
    GardeAdmin,
  ],
  exports: [MODE_CONNEXION, VERIFICATEUR_JETONS, GardePatient, GardeAdmin],
})
export class IdentificationModule {}
