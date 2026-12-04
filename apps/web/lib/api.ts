/**
 * Appels à l'API depuis le serveur du site (Next.js). Le navigateur ne parle jamais directement à l'API :
 * il parle au site, qui appelle l'API. Avantage : pas de problème CORS et, plus tard, le jeton de connexion
 * restera côté serveur.
 */
import { cookies } from "next/headers";

export const API_URL = process.env.API_URL ?? "http://localhost:3000";

/** Cookie du mode démo : quel patient de démonstration est « connecté ». Provisoire, en attendant Cognito. */
export const COOKIE_PATIENT_DEMO = "smartrdv_patient_demo";

/** Cookie du mode démo côté admin. Provisoire : la vraie connexion admin se fera par passkey (Cognito). */
export const COOKIE_ADMIN_DEMO = "smartrdv_admin_demo";

export type ReponseApi<T> = { ok: true; donnees: T } | { ok: false; statut: number; message: string };

export async function patientConnecte(): Promise<string | null> {
  return (await cookies()).get(COOKIE_PATIENT_DEMO)?.value ?? null;
}

export async function adminConnecte(): Promise<string | null> {
  return (await cookies()).get(COOKIE_ADMIN_DEMO)?.value ?? null;
}

export async function appelApi<T>(
  chemin: string,
  options: { methode?: "GET" | "POST"; corps?: unknown; patient?: boolean; admin?: boolean } = {},
): Promise<ReponseApi<T>> {
  const entetes: Record<string, string> = { "content-type": "application/json" };
  if (options.patient) {
    const id = await patientConnecte();
    if (!id) return { ok: false, statut: 401, message: "Connectez-vous pour continuer" };
    entetes["x-patient-id"] = id;
  }
  if (options.admin) {
    const id = await adminConnecte();
    if (!id) return { ok: false, statut: 401, message: "Connectez-vous à l'espace admin" };
    entetes["x-admin-id"] = id;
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
      return { ok: false, statut: reponse.status, message };
    }
    return { ok: true, donnees: corps as T };
  } catch {
    return { ok: false, statut: 503, message: "Le service est momentanément indisponible. Réessayez dans un instant." };
  }
}
