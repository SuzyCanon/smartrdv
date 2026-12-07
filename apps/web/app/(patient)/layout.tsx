import type { ReactNode } from "react";
import Link from "next/link";
import { SymboleLogo } from "../../components/Logo";
import { seDeconnecter } from "../actions";
import { patientConnecte } from "../../lib/api";
import { modeConnexion } from "../../lib/connexion";

// Espace patient : en-tête blanc de la maquette (logo, « Santé », liens) et contenu centré.
export default async function LayoutPatient({ children }: { children: ReactNode }) {
  const patient = await patientConnecte();
  const demo = modeConnexion() === "demo";
  return (
    <>
      <header className="entete">
        <div className="entete-interieur">
          <Link href="/" className="marque">
            <SymboleLogo />
            <span className="nom-marque">
              Smart<span>RDV</span>
            </span>
            <span className="badge-secteur">Santé</span>
          </Link>
          <nav aria-label="Navigation principale" className="nav-patient">
            <Link href="/">Trouver un médecin</Link>
            <Link href="/mes-rendez-vous">Mes rendez-vous</Link>
          </nav>
          {/* Un simple <a> (pas <Link>) : <Link> visite la page en avance, ce qui lancerait une connexion pour rien. */}
          {!patient ? (
            <a href="/connexion" className="bouton-ciel">
              Se connecter
            </a>
          ) : (
            !demo && (
              <form action={seDeconnecter}>
                <button type="submit" className="bouton-ciel">
                  Se déconnecter
                </button>
              </form>
            )
          )}
        </div>
      </header>
      {demo && (
        <p className="bandeau-demo">
          Mode démo : {patient ? "patient de démonstration connecté" : "aucun patient connecté"} · <Link href="/demo">changer</Link> · <Link href="/admin">espace admin</Link>
        </p>
      )}
      <main className="contenu">{children}</main>
    </>
  );
}
