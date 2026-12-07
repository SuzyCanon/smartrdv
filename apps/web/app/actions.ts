"use server";
/**
 * Actions serveur : ce que font les formulaires du site quand on clique sur « Réserver », « Envoyer », « Annuler ».
 * Elles tournent sur le serveur du site, vérifient la saisie avec les mêmes règles Zod que l'API, puis appellent l'API.
 */
import { demandeReservation, inscriptionPatient, saisiePaiement } from "@smartrdv/shared";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { appelApi, exigerPatient } from "../lib/api";
import { COOKIE_INSCRIPTION, COOKIE_PATIENT_DEMO, finSession, modeConnexion, retourSur } from "../lib/connexion";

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
    // Pas connecté : après la connexion, on revient sur la fiche du médecin.
    const precedente = (await headers()).get("referer");
    exigerPatient(reponse, precedente ? retourSur(new URL(precedente).pathname, "/") : "/");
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
  if (!reponse.ok) {
    exigerPatient(reponse, `/rendez-vous/${rendezVousId}`);
    return { erreur: reponse.message };
  }
  redirect(`/rendez-vous/${encodeURIComponent(rendezVousId)}`);
}

export async function annuler(_etat: EtatFormulaire, formulaire: FormData): Promise<EtatFormulaire> {
  const rendezVousId = String(formulaire.get("rendezVousId") ?? "");
  const reponse = await appelApi<{ creditObtenu: boolean }>(`/rendez-vous/${encodeURIComponent(rendezVousId)}/annulation`, {
    methode: "POST",
    patient: true,
  });
  if (!reponse.ok) {
    exigerPatient(reponse, "/mes-rendez-vous");
    return { erreur: reponse.message };
  }
  // On recharge la liste pour afficher le nouvel état, avec un message en haut de page.
  redirect(`/mes-rendez-vous?annule=${reponse.donnees.creditObtenu ? "avec-credit" : "sans-credit"}`);
}

/**
 * Première connexion : le patient remplit son prénom, son nom et accepte les conditions (RGPD).
 * Son e-mail, lui, vient de Cognito (jeton d'identité gardé 30 minutes dans un cookie).
 */
export type EtatInscription = EtatFormulaire & { valeurs?: { prenom: string; nom: string; telephone: string } };

export async function inscrire(_etat: EtatInscription, formulaire: FormData): Promise<EtatInscription> {
  // On renvoie la saisie avec l'erreur : le formulaire se vide après l'envoi, la personne n'a pas à tout retaper.
  const valeurs = { prenom: String(formulaire.get("prenom") ?? ""), nom: String(formulaire.get("nom") ?? ""), telephone: String(formulaire.get("telephone") ?? "") };
  const saisie = inscriptionPatient.safeParse({
    prenom: valeurs.prenom,
    nom: valeurs.nom,
    telephone: valeurs.telephone || undefined,
    consentement: formulaire.get("consentement") === "oui",
  });
  if (!saisie.success) return { erreur: saisie.error.issues[0]?.message ?? "Vérifiez le formulaire.", valeurs };
  const retour = retourSur(formulaire.get("retour"), "/mes-rendez-vous");

  const jar = await cookies();
  const jetonIdentite = jar.get(COOKIE_INSCRIPTION)?.value;
  if (!jetonIdentite) redirect(`/connexion?retour=${encodeURIComponent(retour)}`);
  const reponse = await appelApi("/moi/patient", { methode: "POST", corps: { ...saisie.data, jetonIdentite }, patient: true });
  if (!reponse.ok && reponse.statut === 401) redirect(`/connexion?retour=${encodeURIComponent(retour)}`);
  if (!reponse.ok) return { erreur: reponse.message, valeurs };
  jar.delete(COOKIE_INSCRIPTION);
  redirect(retour);
}

/** Se déconnecter : ferme la session sur le site, puis chez Cognito. */
export async function seDeconnecter() {
  if (modeConnexion() === "demo") {
    (await cookies()).delete(COOKIE_PATIENT_DEMO);
    redirect("/");
  }
  redirect(await finSession("patients"));
}

/** Mode démo : choisir le patient de démonstration (provisoire, refusé en production). */
export async function choisirPatientDemo(formulaire: FormData) {
  if (modeConnexion() !== "demo") redirect("/connexion");
  const id = String(formulaire.get("patient") ?? "");
  const jar = await cookies();
  if (/^[0-9a-f-]{36}$/i.test(id)) {
    jar.set(COOKIE_PATIENT_DEMO, id, { httpOnly: true, sameSite: "lax", path: "/" });
  } else {
    jar.delete(COOKIE_PATIENT_DEMO);
  }
  // On ne renvoie que vers une page du site (jamais vers un autre site : « //exemple.com »).
  redirect(retourSur(formulaire.get("retour"), "/mes-rendez-vous"));
}

/** Le patient clique sur « Je confirme ma présence » depuis le lien de l'e-mail de rappel (pas besoin d'être connecté). */
export async function confirmerPresence(_etat: EtatFormulaire, formulaire: FormData): Promise<EtatFormulaire> {
  const jeton = String(formulaire.get("jeton") ?? "");
  const reponse = await appelApi(`/confirmations/${encodeURIComponent(jeton)}`, { methode: "POST" });
  if (!reponse.ok) return { erreur: reponse.message };
  redirect(`/confirmer/${encodeURIComponent(jeton)}`);
}
