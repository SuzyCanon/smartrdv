import type { ReactNode } from "react";
import Link from "next/link";
import "./globals.css";
import { patientConnecte } from "../lib/api";

export const metadata = {
  title: "SmartRDV",
  description: "Prenez rendez-vous chez un médecin spécialiste au Cameroun",
};

export const viewport = { width: "device-width", initialScale: 1, themeColor: "#0b6e4f" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const patient = await patientConnecte();
  return (
    <html lang="fr">
      <body>
        <header className="entete">
          <Link href="/" className="logo">
            Smart<span>RDV</span>
          </Link>
          <nav>
            <Link href="/">Rechercher</Link>
            <Link href="/mes-rendez-vous">Mes rendez-vous</Link>
          </nav>
        </header>
        {process.env.NODE_ENV !== "production" && (
          <p className="bandeau-demo">
            Mode démo : {patient ? "patient de démonstration connecté" : "aucun patient connecté"} ·{" "}
            <Link href="/demo">changer</Link>
          </p>
        )}
        <main>{children}</main>
      </body>
    </html>
  );
}
