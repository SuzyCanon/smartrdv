
const MESSAGES: Record<string, string> = {
  annulee: "La connexion a été annulée.",
  expiree: "Le lien de connexion a expiré.",
  technique: "La connexion n'a pas abouti à cause d'un souci technique.",
};

// Page affichée quand la connexion n'a pas abouti. Seuls nos propres messages s'affichent (jamais un texte venu de l'adresse).
export default async function EchecConnexion({ searchParams }: { searchParams: Promise<{ raison?: string }> }) {
  const { raison } = await searchParams;
  return (
    <section>
      <h1>Connexion impossible</h1>
      <p className="erreur">{MESSAGES[raison ?? ""] ?? MESSAGES.technique}</p>
      <p>
        <a href="/connexion" className="bouton-ciel">
          Réessayer
        </a>
      </p>
    </section>
  );
}
