import { notFound } from "next/navigation";
import { modeConnexion } from "../../../lib/connexion";
import { choisirPatientDemo } from "../../actions";

/**
 * Mode démo (développement seulement) : choisir le patient « connecté ».
 * Remplacé plus tard par la vraie connexion par e-mail (Amazon Cognito). Page introuvable en production.
 */
const PATIENTS_DEMO = [
  { id: "00000000-0000-4000-8000-0000000000a1", nom: "Awa (a un crédit de 500 FCFA)" },
  { id: "00000000-0000-4000-8000-0000000000a2", nom: "Brice" },
];

export default async function Demo({ searchParams }: { searchParams: Promise<{ retour?: string }> }) {
  if (modeConnexion() !== "demo") notFound();
  const { retour } = await searchParams;
  return (
    <section>
      <h1>Mode démo</h1>
      <p className="intro">La connexion par e-mail arrive bientôt. En attendant, choisissez un patient de démonstration.</p>
      <form action={choisirPatientDemo} className="demo">
        <input type="hidden" name="retour" value={retour ?? "/mes-rendez-vous"} />
        {PATIENTS_DEMO.map((p) => (
          <button key={p.id} name="patient" value={p.id} className="principal">
            Continuer en tant que {p.nom}
          </button>
        ))}
        <button name="patient" value="" className="secondaire">
          Se déconnecter
        </button>
      </form>
    </section>
  );
}
