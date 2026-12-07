/** « Se connecter » (patients) : envoie vers la page de connexion de Cognito (code reçu par e-mail). */
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { debutConnexion, modeConnexion, retourSur } from "../../../lib/connexion";

export async function GET(requete: NextRequest) {
  const retour = retourSur(requete.nextUrl.searchParams.get("retour"), "/mes-rendez-vous");
  if (modeConnexion() === "demo") redirect(`/demo?retour=${encodeURIComponent(retour)}`);
  redirect(await debutConnexion("patients", retour));
}
