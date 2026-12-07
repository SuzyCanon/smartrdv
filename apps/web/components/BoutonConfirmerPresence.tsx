"use client";
/** Bouton « Je confirme ma présence » de la page ouverte depuis l'e-mail de rappel. */
import { useActionState } from "react";
import { confirmerPresence, type EtatFormulaire } from "../app/actions";

export function BoutonConfirmerPresence({ jeton }: { jeton: string }) {
  const [etat, action, enCours] = useActionState<EtatFormulaire, FormData>(confirmerPresence, {});
  return (
    <form action={action}>
      <input type="hidden" name="jeton" value={jeton} />
      {etat.erreur && <p className="erreur">{etat.erreur}</p>}
      <button type="submit" disabled={enCours}>
        {enCours ? "Enregistrement…" : "Je confirme ma présence"}
      </button>
    </form>
  );
}
