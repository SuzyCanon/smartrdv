/** Retour de Cognito après la connexion d'un membre de l'équipe. L'API vérifiera ensuite qu'il a bien le rôle admin. */
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { finConnexion } from "../../../../../lib/connexion";

export async function GET(requete: NextRequest) {
  const resultat = await finConnexion("equipe", requete.nextUrl.searchParams);
  if (!resultat.ok) redirect("/admin/deconnecte?echec=1");
  redirect("/admin/paiements");
}
