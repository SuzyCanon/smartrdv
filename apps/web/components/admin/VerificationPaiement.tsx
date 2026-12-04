"use client";
/**
 * Les 4 points à retrouver dans le relevé du compte marchand. « Valider » reste grisé tant qu'ils ne sont
 * pas tous cochés : l'admin ne peut pas valider « de mémoire ».
 */
import { useActionState, useState } from "react";
import { deciderPaiement, type EtatDecision } from "../../app/actions-admin";

export function VerificationPaiement({ paiementId, points }: { paiementId: string; points: string[] }) {
  const [etat, action, enCours] = useActionState<EtatDecision, FormData>(deciderPaiement, {});
  const [coches, setCoches] = useState<Set<number>>(new Set());
  const [confirmerRefus, setConfirmerRefus] = useState(false);
  const tout = coches.size === points.length;

  const basculer = (i: number) =>
    setCoches((avant) => {
      const apres = new Set(avant);
      if (apres.has(i)) apres.delete(i);
      else apres.add(i);
      return apres;
    });

  return (
    <form action={action} className="verification">
      <input type="hidden" name="paiementId" value={paiementId} />
      <fieldset>
        <legend>À retrouver dans le relevé</legend>
        {points.map((texte, i) => (
          <label key={texte} className="choix">
            <input type="checkbox" name="controle" value={i} checked={coches.has(i)} onChange={() => basculer(i)} />
            <span>{texte}</span>
          </label>
        ))}
      </fieldset>
      {!tout && <p className="discret">Cochez les 4 points pour pouvoir valider.</p>}
      {etat.erreur && <p className="erreur">{etat.erreur}</p>}
      {confirmerRefus ? (
        <div className="confirmation">
          <p>Le patient perd ce créneau, qui redevient libre pour les autres. Confirmez-vous le refus ?</p>
          <div className="boutons">
            <button type="submit" name="decision" value="refuser" className="danger" disabled={enCours}>
              {enCours ? "Enregistrement…" : "Oui, refuser"}
            </button>
            <button type="button" className="secondaire" onClick={() => setConfirmerRefus(false)}>
              Retour
            </button>
          </div>
        </div>
      ) : (
        <div className="boutons">
          <button type="submit" name="decision" value="valider" className="principal" disabled={!tout || enCours}>
            {enCours ? "Enregistrement…" : "Valider le paiement"}
          </button>
          <button type="button" className="danger" onClick={() => setConfirmerRefus(true)}>
            Refuser : paiement introuvable
          </button>
        </div>
      )}
    </form>
  );
}
