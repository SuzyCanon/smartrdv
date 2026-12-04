import { LIBELLES_REGIONS, rechercheMedecins } from "@smartrdv/shared";
import Link from "next/link";
import { appelApi } from "../../../lib/api";
import { formatJourHeure } from "../../../lib/format";
import type { MedecinTrouve } from "../../../lib/types";

// Résultats de recherche : /medecins?specialite=1&region=centre&ville=Yaoundé
export default async function Resultats({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const critere = rechercheMedecins.safeParse({
    specialite: params.specialite,
    region: params.region,
    ville: params.ville || undefined,
  });
  if (!critere.success) {
    return (
      <section>
        <p className="erreur">Choisissez une spécialité et une région.</p>
        <Link href="/">Nouvelle recherche</Link>
      </section>
    );
  }
  const query = new URLSearchParams({ specialite: String(critere.data.specialite), region: critere.data.region });
  if (critere.data.ville) query.set("ville", critere.data.ville);
  const resultat = await appelApi<MedecinTrouve[]>(`/medecins?${query}`);

  return (
    <section>
      <p className="fil">
        <Link href="/">← Modifier la recherche</Link>
      </p>
      <h1>
        Région {LIBELLES_REGIONS[critere.data.region]}
        {critere.data.ville ? `, ${critere.data.ville}` : ""}
      </h1>
      {!resultat.ok && <p className="erreur">{resultat.message}</p>}
      {resultat.ok && resultat.donnees.length === 0 && (
        <p className="vide">Aucun médecin trouvé. Essayez sans la ville ou dans une région voisine.</p>
      )}
      {resultat.ok && (
        <ul className="liste-medecins">
          {resultat.donnees.map((m) => (
            <li key={m.id}>
              <Link href={`/medecins/${m.id}`} className="carte-medecin">
                <span className="nom">
                  Dr {m.prenom} {m.nom}
                </span>
                <span>
                  {m.specialite} · {m.ville}
                  {m.noteMoyenne !== null && (
                    <>
                      {" · "}
                      <span className="note">★ {String(m.noteMoyenne).replace(".", ",")}</span>
                    </>
                  )}
                </span>
                <span className="discret">{m.adresseCabinet}</span>
                <span className={m.prochainCreneau ? "prochain" : "discret"}>
                  {m.prochainCreneau ? `Prochain créneau : ${formatJourHeure(m.prochainCreneau)}` : "Pas de créneau libre"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
