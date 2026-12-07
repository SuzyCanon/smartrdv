/** « Se connecter » (équipe) : page de connexion Cognito de l'annuaire « équipe » (passkey, ou mot de passe + code d'appli). */
import { redirect } from "next/navigation";
import { debutConnexion, modeConnexion } from "../../../../lib/connexion";

export async function GET() {
  if (modeConnexion() === "demo") redirect("/admin/demo");
  redirect(await debutConnexion("equipe", "/admin/paiements"));
}
