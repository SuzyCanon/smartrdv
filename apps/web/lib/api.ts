/**
 * Appels à l'API depuis le serveur du site (Next.js). Le navigateur ne parle jamais directement à l'API :
 * il parle au site, qui appelle l'API. Avantages : pas de problème CORS, et le jeton de connexion
 * reste côté serveur (dans un cookie que le JavaScript de la page ne peut pas lire).
 */
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_ADMIN_DEMO, COOKIE_PATIENT_DEMO, jetonSession, modeConnexion } from "./connexion";

export const API_URL = process.env.API_URL ?? "http://localhost:3000";

export type ReponseApi<T> = { ok: true; donnees: T } | { ok: false; statut: number; message: string; type?: string };

/** L'en-tête qui dit à l'API qui est connecté, ou null si personne. */
async function identite(qui: "patient" | "admin"): Promise<Record<string, string> | null> {
  if (modeConnexion() === "demo") {
    const id = (await cookies()).get(qui === "patient" ? COOKIE_PATIENT_DEMO : COOKIE_ADMIN_DEMO)?.value;
    return id ? { [qui === "patient" ? "x-patient-id" : "x-admin-id"]: id } : null;
  }
  const jeton = await jetonSession(qui === "patient" ? "patients" : "equipe");
  return jeton ? { authorization: `Bearer ${jeton}` } : null;
}

/** Un patient a-t-il une session ouverte ? (Ne dit pas si elle est encore valide : l'API le vérifie.) */
export async function patientConnecte(): Promise<boolean> {
  return (await identite("patient")) !== null;
}

export async function adminConnecte(): Promise<boolean> {
  return (await identite("admin")) !== null;
}

export async function appelApi<T>(
  chemin: string,
  options: { methode?: "GET" | "POST"; corps?: unknown; patient?: boolean; admin?: boolean; jeton?: string } = {},
): Promise<ReponseApi<T>> {
  const entetes: Record<string, string> = { "content-type": "application/json" };
  if (options.jeton) entetes.authorization = `Bearer ${options.jeton}`;
  for (const qui of ["patient", "admin"] as const) {
    if (!options[qui]) continue;
    const entete = await identite(qui);
    if (!entete) return { ok: false, statut: 401, message: "Connectez-vous pour continuer" };
    Object.assign(entetes, entete);
  }
  try {
    const reponse = await fetch(`${API_URL}${chemin}`, {
      method: options.methode ?? "GET",
      headers: entetes,
      body: options.corps === undefined ? undefined : JSON.stringify(options.corps),
      cache: "no-store", // les créneaux changent tout le temps : jamais de copie en cache
    });
    const corps = await reponse.json().catch(() => ({}));
    if (!reponse.ok) {
      const message = typeof corps?.message === "string" ? corps.message : "Une erreur est survenue. Réessayez.";
      return { ok: false, statut: reponse.status, message, type: typeof corps?.type === "string" ? corps.type : undefined };
    }
    return { ok: true, donnees: corps as T };
  } catch {
    return { ok: false, statut: 503, message: "Le service est momentanément indisponible. Réessayez dans un instant." };
  }
}

/**
 * Après un appel « patient » refusé : renvoie vers la connexion (session absente ou expirée)
 * ou vers l'inscription (connecté chez Cognito mais profil pas encore rempli). Ne revient pas dans ces deux cas.
 */
export function exigerPatient(reponse: ReponseApi<unknown>, retour: string) {
  if (reponse.ok) return;
  const r = encodeURIComponent(retour);
  if (reponse.statut === 401) redirect(`/connexion?retour=${r}`);
  if (reponse.type === "profil_a_completer") redirect(`/inscription?retour=${r}`);
}

/** Pareil côté admin. */
export function exigerAdmin(reponse: ReponseApi<unknown>) {
  if (!reponse.ok && reponse.statut === 401) redirect("/admin/connexion");
}
