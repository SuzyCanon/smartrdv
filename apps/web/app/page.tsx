import { FRAIS_RESERVATION_FCFA } from "@smartrdv/shared";

// Page d'accueil provisoire : elle prouve que le site lit bien les règles du paquet commun.
export default function Accueil() {
  return (
    <main style={{ fontFamily: "system-ui, sans-serif", padding: 24 }}>
      <h1>SmartRDV</h1>
      <p>Prenez rendez-vous chez un médecin spécialiste, partout au Cameroun.</p>
      <p>Frais de réservation : {FRAIS_RESERVATION_FCFA} FCFA.</p>
    </main>
  );
}
