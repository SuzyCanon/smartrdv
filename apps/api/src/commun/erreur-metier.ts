/**
 * Une erreur « métier » : la demande est comprise mais refusée par une règle (créneau pris, délai dépassé...).
 * Le domaine ne connaît pas HTTP : c'est le filtre ci-dessous qui choisit le code de réponse.
 *
 * Et l'erreur 500 ? Elle n'est PAS une erreur métier : c'est un imprévu (bug, base de données injoignable...).
 * On ne la lève donc jamais volontairement. Toute erreur qui n'est pas une ErreurMetier (ni une erreur HTTP de NestJS)
 * passe par le filtre par défaut de NestJS, qui :
 *  - répond 500 avec un message neutre (« Internal server error »), sans détails techniques
 *    qui pourraient aider un attaquant (noms de tables, requêtes SQL...) ;
 *  - écrit l'erreur complète dans les journaux du serveur, pour que nous puissions la corriger.
 */
import { type ArgumentsHost, Catch, type ExceptionFilter } from "@nestjs/common";

/** Le strict nécessaire de la réponse HTTP d'Express (évite d'ajouter ses types aux dépendances). */
interface ReponseHttp {
  status(code: number): { json(corps: unknown): void };
}

export type TypeErreurMetier = "introuvable" | "conflit" | "interdit" | "invalide";

export class ErreurMetier extends Error {
  constructor(
    readonly type: TypeErreurMetier,
    message: string,
  ) {
    super(message);
    this.name = "ErreurMetier";
  }
}

const CODES_HTTP: Record<TypeErreurMetier, number> = {
  introuvable: 404, // n'existe pas (ou n'appartient pas à ce patient)
  conflit: 409, // déjà pris, déjà utilisé
  interdit: 403,
  invalide: 422, // compris, mais contraire à une règle
};

@Catch(ErreurMetier)
export class FiltreErreurMetier implements ExceptionFilter {
  catch(erreur: ErreurMetier, hote: ArgumentsHost) {
    const reponse = hote.switchToHttp().getResponse<ReponseHttp>();
    reponse.status(CODES_HTTP[erreur.type]).json({ type: erreur.type, message: erreur.message });
  }
}
