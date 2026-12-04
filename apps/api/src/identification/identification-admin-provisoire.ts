/**
 * ⚠️ IDENTIFICATION ADMIN PROVISOIRE, pour le développement et les tests seulement.
 *
 * La vraie connexion admin se fera par passkey (Amazon Cognito), sur une adresse séparée.
 * En attendant, le site envoie l'identifiant de l'administrateur dans l'en-tête « x-admin-id ».
 * Le garde vérifie dans la base que ce compte existe ET a le rôle « admin » : un identifiant de patient
 * est refusé. Comme pour les patients, tout est REFUSÉ en production (NODE_ENV=production).
 */
import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import type pg from "pg";
import { POOL } from "../db/base.module.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface RequeteHttp {
  header(nom: string): string | undefined;
  adminId?: string;
}

@Injectable()
export class GardeAdminProvisoire implements CanActivate {
  constructor(@Inject(POOL) private readonly pool: pg.Pool) {}

  async canActivate(contexte: ExecutionContext): Promise<boolean> {
    if (process.env.NODE_ENV === "production") {
      throw new ServiceUnavailableException("La connexion administrateur n'est pas encore disponible");
    }
    const requete = contexte.switchToHttp().getRequest<RequeteHttp>();
    const id = requete.header("x-admin-id");
    if (!id || !UUID.test(id)) throw new UnauthorizedException("Connexion administrateur requise");
    const resultat = await this.pool.query(
      "SELECT 1 FROM utilisateur WHERE id = $1 AND role = 'admin' AND supprime_le IS NULL",
      [id],
    );
    if (resultat.rowCount !== 1) throw new ForbiddenException("Accès réservé aux administrateurs");
    requete.adminId = id.toLowerCase();
    return true;
  }
}

/** Dans un contrôleur : `@AdminConnecte() adminId: string`. */
export const AdminConnecte = createParamDecorator((_donnees: unknown, contexte: ExecutionContext): string => {
  const requete = contexte.switchToHttp().getRequest<RequeteHttp>();
  if (!requete.adminId) throw new UnauthorizedException("Connexion administrateur requise");
  return requete.adminId;
});
