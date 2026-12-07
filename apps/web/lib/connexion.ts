/**
 * Connexion au site, côté serveur du site (jamais dans le navigateur).
 *
 * Deux modes, comme l'API (variable AUTH_MODE, la même des deux côtés) :
 *   - « demo »    : on choisit un compte de démonstration (local seulement, interdit en production) ;
 *   - « cognito » : la vraie connexion par Amazon Cognito.
 *
 * Comment marche la vraie connexion (le « flux OAuth avec code et PKCE ») :
 *   1. /connexion envoie la personne sur la page de connexion de Cognito, avec un secret à usage unique
 *      (« state » et « code_verifier ») gardé dans un cookie ;
 *   2. la personne se connecte chez Cognito (code par e-mail pour les patients, passkey ou code d'appli pour l'équipe) ;
 *   3. Cognito la renvoie sur /connexion/retour avec un « code » ; le serveur du site échange ce code contre
 *      un jeton d'accès, en prouvant qu'il est bien celui qui a commencé (code_verifier + secret de l'application) ;
 *   4. le jeton est rangé dans un cookie « httpOnly » : le JavaScript de la page ne peut pas le lire
 *      (protection contre le vol de session). À chaque appel, le site le transmet à l'API qui le vérifie.
 */
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";

export type ModeConnexion = "demo" | "cognito";
export type Espace = "patients" | "equipe";

export function modeConnexion(): ModeConnexion {
  const production = process.env.NODE_ENV === "production";
  const mode = process.env.AUTH_MODE ?? (production ? "cognito" : "demo");
  if (mode === "demo" && production) throw new Error("AUTH_MODE=demo est interdit en production");
  if (mode !== "demo" && mode !== "cognito") throw new Error(`AUTH_MODE inconnu : « ${mode} »`);
  return mode;
}

/** Cookies du mode démo (provisoires). */
export const COOKIE_PATIENT_DEMO = "smartrdv_patient_demo";
export const COOKIE_ADMIN_DEMO = "smartrdv_admin_demo";

/** Réglages propres à chaque espace : les patients sur tout le site, l'équipe seulement sous /admin. */
const ESPACES = {
  patients: {
    prefixe: "COGNITO_PATIENTS",
    chemin: "/",
    retour: "/connexion/retour",
    session: "smartrdv_session",
    flux: "smartrdv_connexion",
  },
  equipe: {
    prefixe: "COGNITO_EQUIPE",
    chemin: "/admin",
    retour: "/admin/connexion/retour",
    session: "smartrdv_session_admin",
    flux: "smartrdv_connexion_admin",
  },
} as const;

/** Le jeton d'identité du patient, gardé 30 minutes le temps qu'il remplisse la page d'inscription. */
export const COOKIE_INSCRIPTION = "smartrdv_inscription";

function variable(nom: string): string {
  const valeur = process.env[nom];
  if (!valeur) throw new Error(`${nom} manquante : nécessaire avec AUTH_MODE=cognito (voir docs/aws-cognito.md)`);
  return valeur;
}

function reglages(espace: Espace) {
  const e = ESPACES[espace];
  const site = variable("SITE_URL").replace(/\/$/, "");
  return {
    ...e,
    domaine: variable(`${e.prefixe}_DOMAINE`).replace(/\/$/, ""), // ex. https://connexion.smart-rdv.com
    clientId: variable(`${e.prefixe}_CLIENT_ID`),
    clientSecret: variable(`${e.prefixe}_CLIENT_SECRET`),
    site,
    urlRetour: `${site}${e.retour}`,
    // Cookies seulement en HTTPS dès que le site est en https:// (toujours le cas en production).
    securise: site.startsWith("https://"),
  };
}

/** Une adresse de retour sûre : seulement une page de ce site (jamais « //autre-site.com »). */
export function retourSur(valeur: unknown, parDefaut: string): string {
  const v = typeof valeur === "string" ? valeur : "";
  return v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\") ? v : parDefaut;
}

const base64url = (o: Buffer) => o.toString("base64url");

/** Étape 1 : prépare l'adresse de la page de connexion Cognito et retient les secrets à usage unique. */
export async function debutConnexion(espace: Espace, retour: string): Promise<string> {
  const r = reglages(espace);
  const flux = { state: base64url(randomBytes(32)), verifier: base64url(randomBytes(32)), nonce: base64url(randomBytes(16)), retour };
  (await cookies()).set(r.flux, JSON.stringify(flux), {
    httpOnly: true,
    secure: r.securise,
    sameSite: "lax", // « lax » : le cookie revient bien quand Cognito nous renvoie la personne
    path: r.retour,
    maxAge: 10 * 60,
  });
  const url = new URL(`${r.domaine}/oauth2/authorize`);
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: r.clientId,
    redirect_uri: r.urlRetour,
    scope: "openid email",
    state: flux.state,
    nonce: flux.nonce,
    code_challenge: base64url(createHash("sha256").update(flux.verifier).digest()),
    code_challenge_method: "S256",
    lang: "fr", // pages de connexion Cognito en français
  }).toString();
  return url.toString();
}

/** Lit le contenu d'un jeton sans vérifier la signature (l'API, elle, la vérifie). */
function contenuJeton(jeton: string): Record<string, unknown> {
  try {
    return JSON.parse(Buffer.from(jeton.split(".")[1] ?? "", "base64url").toString("utf8"));
  } catch {
    return {};
  }
}

/** Pourquoi la connexion a échoué (la page /connexion/echec affiche le message correspondant). */
export type RaisonEchec = "annulee" | "expiree" | "technique";

export type ResultatConnexion =
  | { ok: true; jetonAcces: string; jetonIdentite: string; retour: string }
  | { ok: false; raison: RaisonEchec };

/** Étape 3 : Cognito nous renvoie un code ; on l'échange contre les jetons et on ouvre la session. */
export async function finConnexion(espace: Espace, parametres: URLSearchParams): Promise<ResultatConnexion> {
  const r = reglages(espace);
  const jar = await cookies();
  const brut = jar.get(r.flux)?.value;
  jar.delete({ name: r.flux, path: r.retour });
  if (parametres.get("error")) return { ok: false, raison: "annulee" };

  let flux: { state?: string; verifier?: string; nonce?: string; retour?: string } = {};
  try {
    flux = JSON.parse(brut ?? "{}");
  } catch {
    /* cookie abîmé : traité comme absent */
  }
  const code = parametres.get("code");
  // Le « state » doit être celui que NOUS avons créé : sinon quelqu'un essaie de nous faire ouvrir sa session à lui.
  if (!code || !flux.state || !flux.verifier || parametres.get("state") !== flux.state) {
    return { ok: false, raison: "expiree" };
  }

  const reponse = await fetch(`${r.domaine}/oauth2/token`, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      authorization: `Basic ${Buffer.from(`${r.clientId}:${r.clientSecret}`).toString("base64")}`,
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: r.clientId,
      code,
      redirect_uri: r.urlRetour,
      code_verifier: flux.verifier,
    }),
    cache: "no-store",
  }).catch(() => null);
  if (!reponse?.ok) return { ok: false, raison: "technique" };
  const jetons = (await reponse.json()) as { access_token?: string; id_token?: string; expires_in?: number };
  if (!jetons.access_token || !jetons.id_token) return { ok: false, raison: "technique" };
  if (contenuJeton(jetons.id_token).nonce !== flux.nonce) return { ok: false, raison: "expiree" };

  jar.set(r.session, jetons.access_token, {
    httpOnly: true,
    secure: r.securise,
    sameSite: "lax",
    path: r.chemin,
    maxAge: jetons.expires_in ?? 3600, // la session dure autant que le jeton (réglé dans Cognito)
  });
  return { ok: true, jetonAcces: jetons.access_token, jetonIdentite: jetons.id_token, retour: retourSur(flux.retour, "/") };
}

/** Le jeton d'accès de la session en cours (mode cognito), ou null. */
export async function jetonSession(espace: Espace): Promise<string | null> {
  return (await cookies()).get(ESPACES[espace].session)?.value ?? null;
}

/** Ferme la session sur le site, puis rend l'adresse de déconnexion de Cognito (qui ferme aussi la session chez lui). */
export async function finSession(espace: Espace): Promise<string> {
  const r = reglages(espace);
  const jar = await cookies();
  jar.delete({ name: r.session, path: r.chemin });
  if (espace === "patients") jar.delete(COOKIE_INSCRIPTION);
  const url = new URL(`${r.domaine}/logout`);
  url.search = new URLSearchParams({ client_id: r.clientId, logout_uri: `${r.site}${espace === "equipe" ? "/admin/deconnecte" : "/"}` }).toString();
  return url.toString();
}

export async function garderJetonInscription(jetonIdentite: string) {
  (await cookies()).set(COOKIE_INSCRIPTION, jetonIdentite, {
    httpOnly: true,
    secure: reglages("patients").securise,
    sameSite: "lax",
    path: "/",
    maxAge: 30 * 60,
  });
}

/**
 * Lien vers la page Cognito « Ajouter une passkey » (membres de l'équipe déjà connectés).
 * Une passkey se crée seulement APRÈS une 1re connexion (mot de passe + code d'appli) : c'est une règle de Cognito.
 * L'adresse de retour (/admin/paiements) doit figurer dans les « URL de rappel » de l'application Cognito.
 */
export function lienAjoutPasskey(): string {
  const r = reglages("equipe");
  const url = new URL(`${r.domaine}/passkeys/add`);
  url.search = new URLSearchParams({ client_id: r.clientId, redirect_uri: `${r.site}/admin/paiements` }).toString();
  return url.toString();
}
