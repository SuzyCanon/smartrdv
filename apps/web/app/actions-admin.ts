"use server";
/**
 * Actions serveur de l'espace admin : valider ou refuser un paiement de 500 FCFA.
 * Comme côté patient, le navigateur parle au site, et le site appelle l'API avec l'identité de l'admin.
 */
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { appelApi, exigerAdmin } from "../lib/api";
import { COOKIE_ADMIN_DEMO, finSession, modeConnexion } from "../lib/connexion";

export type EtatDecision = { erreur?: string };

export async function deciderPaiement(_etat: EtatDecision, formulaire: FormData): Promise<EtatDecision> {
  const paiementId = String(formulaire.get("paiementId") ?? "");
  const decision = formulaire.get("decision");
  if (decision !== "valider" && decision !== "refuser") return { erreur: "Décision inconnue." };
  // Le bouton « Valider » n'est actif qu'avec les 4 cases cochées ; on le revérifie ici, côté serveur.
  if (decision === "valider" && formulaire.getAll("controle").length !== 4) {
    return { erreur: "Cochez les 4 points pour pouvoir valider." };
  }

  const chemin = `/admin/paiements/${encodeURIComponent(paiementId)}/${decision === "valider" ? "validation" : "refus"}`;
  const reponse = await appelApi<{ emailEnvoye: boolean }>(chemin, { methode: "POST", admin: true });
  if (!reponse.ok) {
    exigerAdmin(reponse);
    return { erreur: reponse.message };
  }
  revalidatePath("/admin/paiements");
  // « email=non » : le patient n'a pas d'adresse e-mail, ou l'envoi a échoué. L'admin doit le prévenir autrement.
  const email = reponse.donnees.emailEnvoye ? "oui" : "non";
  redirect(`/admin/paiements?fait=${decision === "valider" ? "valide" : "refuse"}&email=${email}`);
}

/** Se déconnecter de l'espace admin (sur le site, puis chez Cognito). */
export async function seDeconnecterAdmin() {
  if (modeConnexion() === "demo") {
    (await cookies()).delete({ name: COOKIE_ADMIN_DEMO, path: "/admin" });
    redirect("/admin/demo");
  }
  redirect(await finSession("equipe"));
}

/** Mode démo : « se connecter » comme l'admin de démonstration (refusé en production). */
export async function choisirAdminDemo(formulaire: FormData) {
  if (modeConnexion() !== "demo") redirect("/admin/connexion");
  const id = String(formulaire.get("admin") ?? "");
  const jar = await cookies();
  if (/^[0-9a-f-]{36}$/i.test(id)) {
    jar.set(COOKIE_ADMIN_DEMO, id, { httpOnly: true, sameSite: "lax", path: "/admin" });
    redirect("/admin/paiements");
  }
  jar.delete({ name: COOKIE_ADMIN_DEMO, path: "/admin" });
  redirect("/admin/demo");
}
