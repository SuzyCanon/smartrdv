import { notFound } from "next/navigation";
import { modeConnexion } from "../../../../lib/connexion";
import { choisirAdminDemo } from "../../../actions-admin";

/**
 * Mode démo (développement seulement) : « se connecter » comme administrateur.
 * Remplacé plus tard par la connexion par passkey (Amazon Cognito). Page introuvable en production.
 */
export default function DemoAdmin() {
  if (modeConnexion() !== "demo") notFound();
  return (
    <section className="admin-etroit">
      <h1>Mode démo</h1>
      <p className="intro">La connexion par passkey arrive plus tard. En attendant, utilisez l&apos;admin de démonstration.</p>
      <form action={choisirAdminDemo} className="demo">
        <button name="admin" value="00000000-0000-4000-8000-0000000000d1" className="principal">
          Continuer en tant qu&apos;admin de démonstration
        </button>
        <button name="admin" value="" className="secondaire">
          Se déconnecter
        </button>
      </form>
    </section>
  );
}
