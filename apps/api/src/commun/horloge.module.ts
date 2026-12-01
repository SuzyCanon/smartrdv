/**
 * L'horloge de l'API. Toute l'API demande l'heure ici plutôt qu'à `new Date()` :
 * les tests peuvent ainsi « avancer le temps » (par exemple pour vérifier la garde de 15 min).
 */
import { Global, Module } from "@nestjs/common";

export interface Horloge {
  maintenant(): Date;
}

export const HORLOGE = Symbol("HORLOGE");

@Global()
@Module({
  providers: [{ provide: HORLOGE, useValue: { maintenant: () => new Date() } satisfies Horloge }],
  exports: [HORLOGE],
})
export class HorlogeModule {}
