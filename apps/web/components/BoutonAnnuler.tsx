"use client";
/** Bouton « Annuler » avec une confirmation intégrée (pas de fenêtre du navigateur). */
import { useActionState, useState } from "react";
import { annuler, type EtatFormulaire } from "../app/actions";

export function BoutonAnnuler({ rendezVousId, avecCredit }: { rendezVousId: string; avecCredit: boolean }) {
  const [etat, action, enCours] = useActionState<EtatFormulaire, FormData>(annuler, {});
  const [confirmer, setConfirmer] = useState(false);

  if (!confirmer) {
    return (
      <button type="button" className="secondaire" onClick={() => setConfirmer(true)}>
        Annuler ce rendez-vous
      </button>
    );
  }
  return (
    <form action={action} className="confirmation">
      <input type="hidden" name="rendezVousId" value={rendezVousId} />
      <p>{avecCredit ? "Vous recevrez un crédit de 500 FCFA." : "Moins de 24 h avant : les 500 FCFA ne seront pas rendus."}</p>
      {etat.erreur && <p className="erreur">{etat.erreur}</p>}
      <div className="boutons">
        <button type="submit" className="danger" disabled={enCours}>
          {enCours ? "Annulation…" : "Oui, annuler"}
        </button>
        <button type="button" className="secondaire" onClick={() => setConfirmer(false)}>
          Garder
        </button>
      </div>
    </form>
  );
}
