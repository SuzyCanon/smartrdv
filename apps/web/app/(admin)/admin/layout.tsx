import type { ReactNode } from "react";
import Link from "next/link";
import { SymboleLogo } from "../../../components/Logo";
import { NavAdmin } from "../../../components/admin/NavAdmin";
import { seDeconnecterAdmin } from "../../actions-admin";
import { adminConnecte } from "../../../lib/api";
import { lienAjoutPasskey, modeConnexion } from "../../../lib/connexion";

export const metadata = { title: "SmartRDV · Admin" };

// Espace admin : menu bleu ciel à gauche (maquette « ProNav »), contenu à droite.
export default async function LayoutAdmin({ children }: { children: ReactNode }) {
  const admin = await adminConnecte();
  const demo = modeConnexion() === "demo";
  return (
    <div className="admin">
      <aside className="admin-menu">
        <Link href="/admin/paiements" className="marque">
          <SymboleLogo clair="#FFFFFF" />
          <span className="nom-marque">
            Smart<span>RDV</span>
          </span>
          <span className="badge-admin">Admin</span>
        </Link>
        <NavAdmin />
        <div className="admin-utilisateur">
          {admin && demo && (
            <>
              <strong>Admin de démonstration</strong>
              <Link href="/admin/demo">Changer</Link>
            </>
          )}
          {admin && !demo && <a href={lienAjoutPasskey()}>Ajouter une passkey</a>}
          {admin && !demo && (
            <form action={seDeconnecterAdmin}>
              <button type="submit" className="lien">
                Se déconnecter
              </button>
            </form>
          )}
          {!admin && <a href="/admin/connexion">Se connecter</a>}
        </div>
      </aside>
      <main className="admin-contenu">{children}</main>
    </div>
  );
}
