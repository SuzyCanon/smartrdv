/**
 * ⚠️ IDENTIFICATION PROVISOIRE, pour le développement et les tests seulement.
 *
 * La vraie connexion (e-mail ou code SMS) sera faite par Amazon Cognito dans une prochaine étape.
 * En attendant, le site envoie l'identifiant du patient dans l'en-tête « x-patient-id ».
 * N'importe qui pourrait se faire passer pour un autre : c'est pourquoi ce garde REFUSE TOUT
 * quand l'API tourne en production (NODE_ENV=production).
 */
import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";

/** Le strict nécessaire de la requête HTTP d'Express. */
interface RequeteHttp {
  header(nom: string): string | undefined;
  patientId?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class GardePatientProvisoire implements CanActivate {
  canActivate(contexte: ExecutionContext): boolean {
    if (process.env.NODE_ENV === "production") {
      throw new ServiceUnavailableException("La connexion des patients n'est pas encore disponible");
    }
    const requete = contexte.switchToHttp().getRequest<RequeteHttp>();
    const id = requete.header("x-patient-id");
    if (!id || !UUID.test(id)) throw new UnauthorizedException("Connectez-vous pour continuer");
    requete.patientId = id.toLowerCase();
    return true;
  }
}

/** Dans un contrôleur : `@PatientConnecte() patientId: string`. */
export const PatientConnecte = createParamDecorator((_donnees: unknown, contexte: ExecutionContext): string => {
  const requete = contexte.switchToHttp().getRequest<RequeteHttp>();
  if (!requete.patientId) throw new UnauthorizedException("Connectez-vous pour continuer");
  return requete.patientId;
});
