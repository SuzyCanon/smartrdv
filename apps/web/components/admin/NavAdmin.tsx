"use client";
/** Menu de l'espace admin. Seuls les écrans déjà construits y figurent (les autres arriveront ensuite). */
import Link from "next/link";
import { usePathname } from "next/navigation";

const ENTREES = [{ href: "/admin/paiements", libelle: "Paiements à vérifier" }];

export function NavAdmin() {
  const chemin = usePathname();
  return (
    <nav aria-label="Menu admin" className="admin-nav">
      {ENTREES.map((e) => (
        <Link key={e.href} href={e.href} aria-current={chemin.startsWith(e.href) ? "page" : undefined}>
          {e.libelle}
        </Link>
      ))}
    </nav>
  );
}
