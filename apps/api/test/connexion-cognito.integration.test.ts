/**
 * Tests d'intégration de la vraie connexion (AUTH_MODE=cognito), sans compte AWS :
 * on fabrique nos propres clés et nos propres jetons, signés comme le ferait Cognito,
 * et on donne la clé publique à l'API à la place de celle d'Amazon.
 */
import "reflect-metadata";
import { generateKeyPairSync, type KeyObject, sign } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../src/app.module.js";
import { VERIFICATEUR_JETONS, type VerificateurCognito } from "../src/identification/verificateur-jetons.js";
import { type BaseDeTest, baseDeTest } from "./aide-base.js";

const POOLS = {
  patients: { id: "eu-central-1_TestPatients", client: "client-patients" },
  equipe: { id: "eu-central-1_TestEquipe", client: "client-equipe" },
};
const issuer = (pool: string) => `https://cognito-idp.eu-central-1.amazonaws.com/${pool}`;

function paireDeCles(kid: string) {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  return { privee: privateKey, jwks: { keys: [{ ...publicKey.export({ format: "jwk" }), kty: "RSA", kid, alg: "RS256", use: "sig" }] } };
}
const cles = { patients: paireDeCles("cle-patients"), equipe: paireDeCles("cle-equipe"), pirate: paireDeCles("cle-patients") };

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
function jeton(cle: KeyObject, kid: string, contenu: Record<string, unknown>) {
  const debut = `${b64({ alg: "RS256", kid, typ: "JWT" })}.${b64(contenu)}`;
  return `${debut}.${sign("sha256", Buffer.from(debut), cle).toString("base64url")}`;
}
const maintenant = () => Math.floor(Date.now() / 1000);

function acces(espace: "patients" | "equipe", sub: string, options: { cle?: KeyObject; expire?: boolean } = {}) {
  const pool = POOLS[espace];
  return jeton(options.cle ?? cles[espace].privee, `cle-${espace}`, {
    sub,
    iss: issuer(pool.id),
    client_id: pool.client,
    token_use: "access",
    scope: "openid email",
    iat: maintenant() - 60,
    exp: options.expire ? maintenant() - 10 : maintenant() + 3600,
  });
}
function identite(sub: string, email: string, verifie = true) {
  return jeton(cles.patients.privee, "cle-patients", {
    sub,
    email,
    email_verified: verifie,
    iss: issuer(POOLS.patients.id),
    aud: POOLS.patients.client,
    token_use: "id",
    iat: maintenant() - 60,
    exp: maintenant() + 3600,
  });
}

let base: BaseDeTest;
let app: INestApplication;
let adresse: string;

beforeAll(async () => {
  base = await baseDeTest();
  await base.db.query(`
    INSERT INTO utilisateur (id, cognito_sub, role, email) VALUES
      ('00000000-0000-4000-8000-0000000000d1', 'sub-admin', 'admin', 'admin@exemple.test'),
      ('00000000-0000-4000-8000-0000000000a1', 'sub-awa', 'patient', 'awa@exemple.test');
    INSERT INTO patient (utilisateur_id, prenom, nom, consentement_le, consentement_version)
      VALUES ('00000000-0000-4000-8000-0000000000a1', 'Awa', 'Démo', now(), 'v1');
  `);
  Object.assign(process.env, {
    DATABASE_URL: base.url,
    AUTH_MODE: "cognito",
    COGNITO_PATIENTS_POOL_ID: POOLS.patients.id,
    COGNITO_PATIENTS_CLIENT_ID: POOLS.patients.client,
    COGNITO_EQUIPE_POOL_ID: POOLS.equipe.id,
    COGNITO_EQUIPE_CLIENT_ID: POOLS.equipe.client,
  });
  app = await NestFactory.create(AppModule, { logger: false });
  const verificateur = app.get<VerificateurCognito>(VERIFICATEUR_JETONS);
  verificateur.chargerClesPubliques("patients", cles.patients.jwks);
  verificateur.chargerClesPubliques("equipe", cles.equipe.jwks);
  await app.listen(0);
  adresse = await app.getUrl();
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
  delete process.env.AUTH_MODE;
});

async function appel(methode: "GET" | "POST", chemin: string, entetes: Record<string, string> = {}, corps?: unknown) {
  const reponse = await fetch(`${adresse}${chemin}`, {
    method: methode,
    headers: { "content-type": "application/json", ...entetes },
    body: corps === undefined ? undefined : JSON.stringify(corps),
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { statut: reponse.status, corps: (await reponse.json()) as any };
}
const bearer = (j: string) => ({ authorization: `Bearer ${j}` });

describe("patients", () => {
  it("un patient inscrit voit ses rendez-vous", async () => {
    const r = await appel("GET", "/rendez-vous", bearer(acces("patients", "sub-awa")));
    expect(r.statut).toBe(200);
  });

  it("l'en-tête de démo ne marche plus (401)", async () => {
    expect((await appel("GET", "/rendez-vous", { "x-patient-id": "00000000-0000-4000-8000-0000000000a1" })).statut).toBe(401);
  });

  it("refuse un jeton expiré, ou signé par une autre clé (401)", async () => {
    expect((await appel("GET", "/rendez-vous", bearer(acces("patients", "sub-awa", { expire: true })))).statut).toBe(401);
    expect((await appel("GET", "/rendez-vous", bearer(acces("patients", "sub-awa", { cle: cles.pirate.privee })))).statut).toBe(401);
  });

  it("un nouveau patient doit d'abord compléter son profil (403 profil_a_completer)", async () => {
    const r = await appel("GET", "/rendez-vous", bearer(acces("patients", "sub-nouveau")));
    expect(r.statut).toBe(403);
    expect(r.corps.type).toBe("profil_a_completer");
    expect((await appel("GET", "/moi/patient", bearer(acces("patients", "sub-nouveau")))).corps).toEqual({ inscrit: false });
  });

  it("inscription : crée le compte avec l'e-mail vérifié par Cognito et la preuve du consentement", async () => {
    const saisie = { prenom: " Nadia ", nom: "Essomba", telephone: "+237 650 00 01 99", consentement: true };
    const r = await appel("POST", "/moi/patient", bearer(acces("patients", "sub-nouveau")), {
      ...saisie,
      jetonIdentite: identite("sub-nouveau", "Nadia@Exemple.test"),
    });
    expect(r.statut).toBe(201);
    const ligne = await base.db.query(
      `SELECT u.email, u.telephone, p.prenom, p.consentement_version FROM utilisateur u JOIN patient p ON p.utilisateur_id = u.id
       WHERE u.cognito_sub = 'sub-nouveau'`,
    );
    expect(ligne.rows[0]).toEqual({ email: "nadia@exemple.test", telephone: "+237650000199", prenom: "Nadia", consentement_version: "v1" });
    expect((await appel("GET", "/moi/patient", bearer(acces("patients", "sub-nouveau")))).corps).toEqual({ inscrit: true, prenom: "Nadia" });
    expect((await appel("GET", "/rendez-vous", bearer(acces("patients", "sub-nouveau")))).statut).toBe(200);
  });

  it("inscription : refuse un jeton d'identité d'une autre personne, ou sans e-mail vérifié (401)", async () => {
    const saisie = { prenom: "Eve", nom: "X", consentement: true };
    const autre = await appel("POST", "/moi/patient", bearer(acces("patients", "sub-eve")), { ...saisie, jetonIdentite: identite("sub-awa", "awa@exemple.test") });
    expect(autre.statut).toBe(401);
    const nonVerifie = await appel("POST", "/moi/patient", bearer(acces("patients", "sub-eve")), { ...saisie, jetonIdentite: identite("sub-eve", "eve@exemple.test", false) });
    expect(nonVerifie.statut).toBe(401);
  });

  it("inscription : refuse sans consentement (400) ; une 2e inscription ne change rien", async () => {
    const sansConsentement = await appel("POST", "/moi/patient", bearer(acces("patients", "sub-eve")), {
      prenom: "Eve", nom: "X", consentement: false, jetonIdentite: identite("sub-eve", "eve@exemple.test"),
    });
    expect(sansConsentement.statut).toBe(400);
    const deuxFois = await appel("POST", "/moi/patient", bearer(acces("patients", "sub-awa")), {
      prenom: "Awa", nom: "Démo", consentement: true, jetonIdentite: identite("sub-awa", "awa@exemple.test"),
    });
    expect(deuxFois.statut).toBe(201);
    const awa = await base.db.query("SELECT count(*)::int AS n FROM patient WHERE prenom = 'Awa'");
    expect(awa.rows[0].n).toBe(1);
  });
});

describe("admins", () => {
  it("un admin de l'annuaire « équipe » ouvre l'écran des paiements", async () => {
    expect((await appel("GET", "/admin/paiements", bearer(acces("equipe", "sub-admin")))).statut).toBe(200);
  });

  it("un jeton de l'annuaire « patients » n'ouvre jamais l'espace admin (401), même avec le même numéro", async () => {
    expect((await appel("GET", "/admin/paiements", bearer(acces("patients", "sub-admin")))).statut).toBe(401);
  });

  it("un membre de l'équipe sans rôle admin est refusé (403)", async () => {
    expect((await appel("GET", "/admin/paiements", bearer(acces("equipe", "sub-inconnu")))).statut).toBe(403);
  });
});
