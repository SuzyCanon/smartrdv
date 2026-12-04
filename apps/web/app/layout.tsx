import type { ReactNode } from "react";
import "./globals.css";
import { inter, manrope } from "../lib/polices";

export const metadata = {
  title: "SmartRDV",
  description: "Prenez rendez-vous chez un médecin spécialiste au Cameroun",
};

export const viewport = { width: "device-width", initialScale: 1, themeColor: "#0B7A78" };

// Cadre commun à tout le site. Chaque espace (patient, admin) ajoute sa propre navigation.
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" className={`${manrope.variable} ${inter.variable}`}>
      <body>{children}</body>
    </html>
  );
}
