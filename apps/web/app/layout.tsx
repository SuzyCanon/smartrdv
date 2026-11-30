import type { ReactNode } from "react";

export const metadata = {
  title: "SmartRDV",
  description: "Prenez rendez-vous chez un médecin spécialiste au Cameroun",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
