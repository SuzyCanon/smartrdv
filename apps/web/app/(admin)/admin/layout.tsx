import type { ReactNode } from "react";
import Link from "next/link";
import { SymboleLogo } from "../../../components/Logo";
import { NavAdmin } from "../../../components/admin/NavAdmin";
import { adminConnecte } from "../../../lib/api";

export const metadata = { title: "SmartRDV · Admin" };

// Espace admin : menu bleu ciel à gauche (maquette « ProNav »), contenu à droite.
export default async function LayoutAdmin({ children }: { children: ReactNode }) {
  const admin = await adminConnecte();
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
          {admin ? (
            <>
              <strong>Admin de démonstration</strong>
              <Link href="/admin/demo">Changer</Link>
            </>
          ) : (
            <Link href="/admin/demo">Se connecter</Link>
          )}
        </div>
      </aside>
      <main className="admin-contenu">{children}</main>
    </div>
  );
}
