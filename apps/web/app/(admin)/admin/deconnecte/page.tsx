
// Après la déconnexion (ou une connexion qui n'a pas abouti) : on ne relance pas la connexion automatiquement.
export default async function Deconnecte({ searchParams }: { searchParams: Promise<{ echec?: string }> }) {
  const { echec } = await searchParams;
  return (
    <section className="admin-etroit">
      <h1>{echec ? "Connexion impossible" : "Vous êtes déconnecté"}</h1>
      {echec && <p className="erreur">La connexion n&apos;a pas abouti (annulée, expirée ou souci technique).</p>}
      <p>
        <a href="/admin/connexion" className="principal">
          Se connecter
        </a>
      </p>
    </section>
  );
}
