"use server";
/**
 * Actions serveur : ce que font les formulaires du site quand on clique sur « Réserver », « Envoyer », « Annuler ».
 * Elles tournent sur le serveur du site, vérifient la saisie avec les mêmes règles Zod que l'API, puis appellent l'API.
 */
import { demandeReservation, saisiePaiement } from "@smartrdv/shared";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { appelApi, COOKIE_PATIENT_DEMO } from "../lib/api";

export type EtatFormulaire = { erreur?: string };

export async function reserver(_etat: EtatFormulaire, formulaire: FormData): Promise<EtatFormulaire> {
  const saisie = demandeReservation.safeParse({
    creneauId: formulaire.get("creneauId"),
    prestationId: formulaire.get("prestationId"),
    motif: formulaire.get("motif") || undefined,
    utiliserCredit: formulaire.get("utiliserCredit") === "oui",
  });
  if (!saisie.success) return { erreur: "Choisissez une prestation et un créneau." };

  const reponse = await appelApi<{ rendezVousId: string }>("/rendez-vous", {
    methode: "POST",
    corps: saisie.data,
    patient: true,
  });
  if (!reponse.ok) {
    if (reponse.statut === 401) redirect("/demo");
    return { erreur: reponse.message };
  }
  redirect(`/rendez-vous/${reponse.donnees.rendezVousId}`);
}

export async function envoyerReference(_etat: EtatFormulaire, formulaire: FormData): Promise<EtatFormulaire> {
  const rendezVousId = String(formulaire.get("rendezVousId") ?? "");
  const saisie = saisiePaiement.safeParse({
    operateur: formulaire.get("operateur"),
    reference: formulaire.get("reference"),
  });
  if (!saisie.success) {
    return { erreur: "Choisissez l'opérateur et recopiez la référence du SMS (6 à 40 lettres ou chiffres)." };
  }
  const reponse = await appelApi(`/rendez-vous/${encodeURIComponent(rendezVousId)}/paiement`, {
    methode: "POST",
    corps: saisie.data,
    patient: true,
  });
  if (!reponse.ok) return { erreur: reponse.message };
  redirect(`/rendez-vous/${encodeURIComponent(rendezVousId)}`);
}

export async function annuler(_etat: EtatFormulaire, formulaire: FormData): Promise<EtatFormulaire> {
  const rendezVousId = String(formulaire.get("rendezVousId") ?? "");
  const reponse = await appelApi<{ creditObtenu: boolean }>(`/rendez-vous/${encodeURIComponent(rendezVousId)}/annulation`, {
    methode: "POST",
    patient: true,
  });
  if (!reponse.ok) return { erreur: reponse.message };
  // On recharge la liste pour afficher le nouvel état, avec un message en haut de page.
  redirect(`/mes-rendez-vous?annule=${reponse.donnees.creditObtenu ? "avec-credit" : "sans-credit"}`);
}

/** Mode démo : choisir le patient de démonstration (provisoire, refusé en production). */
export async function choisirPatientDemo(formulaire: FormData) {
  if (process.env.NODE_ENV === "production") redirect("/");
  const id = String(formulaire.get("patient") ?? "");
  const jar = await cookies();
  if (/^[0-9a-f-]{36}$/i.test(id)) {
    jar.set(COOKIE_PATIENT_DEMO, id, { httpOnly: true, sameSite: "lax", path: "/" });
  } else {
    jar.delete(COOKIE_PATIENT_DEMO);
  }
  // On ne renvoie que vers une page du site (jamais vers un autre site : « //exemple.com »).
  const retour = String(formulaire.get("retour") ?? "");
  redirect(retour.startsWith("/") && !retour.startsWith("//") ? retour : "/mes-rendez-vous");
}

/** Le patient clique sur « Je confirme ma présence » depuis le lien de l'e-mail de rappel (pas besoin d'être connecté). */
export async function confirmerPresence(_etat: EtatFormulaire, formulaire: FormData): Promise<EtatFormulaire> {
  const jeton = String(formulaire.get("jeton") ?? "");
  const reponse = await appelApi(`/confirmations/${encodeURIComponent(jeton)}`, { methode: "POST" });
  if (!reponse.ok) return { erreur: reponse.message };
  redirect(`/confirmer/${encodeURIComponent(jeton)}`);
}
