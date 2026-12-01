/**
 * Connexion à PostgreSQL partagée par toute l'API.
 * Un « pool » garde quelques connexions ouvertes et les prête aux requêtes, c'est plus rapide.
 */
import { Global, Inject, Module, type OnModuleDestroy } from "@nestjs/common";
import pg from "pg";

export const POOL = Symbol("POOL_POSTGRES");

@Global()
@Module({
  providers: [
    {
      provide: POOL,
      useFactory: () => {
        const url = process.env.DATABASE_URL;
        if (!url) throw new Error("DATABASE_URL manquante (adresse de la base PostgreSQL)");
        return new pg.Pool({ connectionString: url, max: 10 });
      },
    },
  ],
  exports: [POOL],
})
export class BaseModule implements OnModuleDestroy {
  constructor(@Inject(POOL) private readonly pool: pg.Pool) {}

  async onModuleDestroy() {
    await this.pool.end();
  }
}
