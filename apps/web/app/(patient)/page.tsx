import { LIBELLES_REGIONS, REGIONS_CAMEROUN } from "@smartrdv/shared";
import { appelApi } from "../../lib/api";
import type { Specialite } from "../../lib/types";

// Page d'accueil : recherche d'un médecin par spécialité et région.
export default async function Accueil() {
  const specialites = await appelApi<Specialite[]>("/specialites");
  return (
    <section className="accueil">
      <h1>Trouvez un spécialiste près de chez vous</h1>
      <p className="intro">Partout au Cameroun, au cabinet du médecin. Frais de réservation : 500 FCFA.</p>
      {!specialites.ok && <p className="erreur">{specialites.message}</p>}
      <form action="/medecins" method="get" className="recherche">
        <label className="champ">
          Spécialité
          <select name="specialite" required defaultValue="">
            <option value="" disabled>
              Choisir…
            </option>
            {specialites.ok &&
              specialites.donnees.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.libelle}
                </option>
              ))}
          </select>
        </label>
        <label className="champ">
          Région
          <select name="region" required defaultValue="">
            <option value="" disabled>
              Choisir…
            </option>
            {REGIONS_CAMEROUN.map((r) => (
              <option key={r} value={r}>
                {LIBELLES_REGIONS[r]}
              </option>
            ))}
          </select>
        </label>
        <label className="champ">
          Ville (facultatif)
          <input name="ville" placeholder="ex. Yaoundé" maxLength={60} />
        </label>
        <button type="submit" className="principal">
          Rechercher
        </button>
      </form>
    </section>
  );
}
