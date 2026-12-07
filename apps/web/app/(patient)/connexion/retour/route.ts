/**
 * Retour de Cognito après la connexion d'un patient.
 * Première connexion ? On l'envoie remplir son profil (prénom, nom, consentement). Sinon, on le ramène où il allait.
 */
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { appelApi } from "../../../../lib/api";
import { finConnexion, garderJetonInscription } from "../../../../lib/connexion";

export async function GET(requete: NextRequest) {
  const resultat = await finConnexion("patients", requete.nextUrl.searchParams);
  if (!resultat.ok) redirect(`/connexion/echec?raison=${resultat.raison}`);

  const profil = await appelApi<{ inscrit: boolean }>("/moi/patient", { jeton: resultat.jetonAcces });
  if (!profil.ok) redirect("/connexion/echec?raison=technique");
  if (!profil.donnees.inscrit) {
    await garderJetonInscription(resultat.jetonIdentite);
    redirect(`/inscription?retour=${encodeURIComponent(resultat.retour)}`);
  }
  redirect(resultat.retour);
}
