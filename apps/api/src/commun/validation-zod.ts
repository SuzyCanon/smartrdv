/**
 * Vérifie le corps ou les paramètres d'une requête avec une règle Zod du paquet commun.
 * Si la saisie est mauvaise, l'API répond 400 avec la liste des champs à corriger.
 */
import { BadRequestException, type PipeTransform } from "@nestjs/common";

/** Ce dont on a besoin d'un schéma Zod (on évite ainsi d'ajouter Zod aux dépendances de l'API). */
interface Schema<T> {
  safeParse(valeur: unknown):
    | { success: true; data: T }
    | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } };
}

export class ValidationZod<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: Schema<T>) {}

  transform(valeur: unknown): T {
    const resultat = this.schema.safeParse(valeur);
    if (!resultat.success) {
      throw new BadRequestException({
        type: "saisie_invalide",
        message: "Certaines informations sont invalides",
        champs: resultat.error.issues.map((i) => ({ champ: i.path.map(String).join("."), message: i.message })),
      });
    }
    return resultat.data;
  }
}
