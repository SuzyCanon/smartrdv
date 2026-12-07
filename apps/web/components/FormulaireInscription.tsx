"use client";
/** Première connexion : prénom, nom, téléphone (facultatif) et consentement (RGPD). */
import { useActionState } from "react";
import { type EtatInscription, inscrire } from "../app/actions";

export function FormulaireInscription({ retour }: { retour: string }) {
  const [etat, action, enCours] = useActionState<EtatInscription, FormData>(inscrire, {});
  return (
    <form action={action} className="formulaire">
      <input type="hidden" name="retour" value={retour} />
      <label className="champ">
        Prénom
        <input name="prenom" defaultValue={etat.valeurs?.prenom} required maxLength={60} autoComplete="given-name" />
      </label>
      <label className="champ">
        Nom
        <input name="nom" defaultValue={etat.valeurs?.nom} required maxLength={60} autoComplete="family-name" />
      </label>
      <label className="champ">
        Téléphone (facultatif, pour que le cabinet puisse vous joindre)
        <input name="telephone" defaultValue={etat.valeurs?.telephone} type="tel" autoComplete="tel" placeholder="+237 6XX XX XX XX" />
      </label>
      <label className="choix">
        <input type="checkbox" name="consentement" value="oui" required />
        <span>
          J&apos;accepte les conditions d&apos;utilisation, et que SmartRDV utilise mes informations pour gérer mes
          rendez-vous. Je peux demander leur suppression à tout moment.
        </span>
      </label>
      {etat.erreur && (
        <p className="erreur" role="alert">
          {etat.erreur}
        </p>
      )}
      <button type="submit" className="principal" disabled={enCours}>
        {enCours ? "Enregistrement…" : "Continuer"}
      </button>
    </form>
  );
}
