import { redirect } from "next/navigation";
import { FormulaireInscription } from "../../../components/FormulaireInscription";
import { modeConnexion, retourSur } from "../../../lib/connexion";

// Première connexion d'un patient : compléter son profil. Son e-mail est déjà vérifié par Cognito.
export default async function Inscription({ searchParams }: { searchParams: Promise<{ retour?: string }> }) {
  if (modeConnexion() === "demo") redirect("/demo");
  const { retour } = await searchParams;
  return (
    <section>
      <h1>Bienvenue sur SmartRDV</h1>
      <p className="intro">Encore une étape : dites-nous comment vous appeler. Ces informations sont transmises au médecin avec votre rendez-vous.</p>
      <FormulaireInscription retour={retourSur(retour, "/mes-rendez-vous")} />
    </section>
  );
}
