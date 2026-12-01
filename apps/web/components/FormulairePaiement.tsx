"use client";
/** Écran de paiement : numéros où envoyer 500 FCFA, compte à rebours de 15 min, saisie de la référence. */
import { useActionState, useEffect, useState } from "react";
import { envoyerReference, type EtatFormulaire } from "../app/actions";
import { formatFcfa, formatHeure } from "../lib/format";
import type { InstructionsPaiement } from "../lib/types";

function useMinutesRestantes(limite: string) {
  const [reste, setReste] = useState(() => new Date(limite).getTime() - Date.now());
  useEffect(() => {
    const minuterie = setInterval(() => setReste(new Date(limite).getTime() - Date.now()), 1000);
    return () => clearInterval(minuterie);
  }, [limite]);
  return Math.max(0, reste);
}

export function FormulairePaiement({ rendezVousId, paiement }: { rendezVousId: string; paiement: InstructionsPaiement }) {
  const [etat, action, enCours] = useActionState<EtatFormulaire, FormData>(envoyerReference, {});
  const reste = useMinutesRestantes(paiement.payerAvant);
  const mm = Math.floor(reste / 60000);
  const ss = String(Math.floor((reste % 60000) / 1000)).padStart(2, "0");

  return (
    <div className="paiement">
      <p className={`minuteur${reste < 3 * 60000 ? " urgent" : ""}`}>
        Créneau gardé encore <strong>{reste > 0 ? `${mm}:${ss}` : "0:00"}</strong> (jusqu'à {formatHeure(paiement.payerAvant)})
      </p>

      <ol className="etapes">
        <li>
          Envoyez <strong>{formatFcfa(paiement.montantFcfa)}</strong> à SmartRDV :
          <ul className="numeros">
            <li>
              <span className="op mtn">MTN MoMo</span> <strong>{paiement.numeros.mtn.numero}</strong>
            </li>
            <li>
              <span className="op orange">Orange Money</span> <strong>{paiement.numeros.orange.numero}</strong>
            </li>
          </ul>
          {(paiement.numeros.mtn.fictif || paiement.numeros.orange.fictif) && (
            <p className="avertissement">Numéros fictifs (pilote) : n'envoyez pas d'argent réel.</p>
          )}
        </li>
        <li>Recopiez la référence de transaction reçue par SMS :</li>
      </ol>

      <form action={action}>
        <input type="hidden" name="rendezVousId" value={rendezVousId} />
        <fieldset className="operateurs">
          <legend>Opérateur utilisé</legend>
          <label className="choix">
            <input type="radio" name="operateur" value="mtn" required /> MTN MoMo
          </label>
          <label className="choix">
            <input type="radio" name="operateur" value="orange" required /> Orange Money
          </label>
        </fieldset>
        <label className="champ">
          Référence de transaction
          <input name="reference" required minLength={6} maxLength={40} autoComplete="off" placeholder="ex. MP241201.1030.A12345" />
        </label>
        {etat.erreur && (
          <p className="erreur" role="alert">
            {etat.erreur}
          </p>
        )}
        <button type="submit" className="principal" disabled={enCours || reste === 0}>
          {enCours ? "Envoi…" : "Envoyer la référence"}
        </button>
      </form>
      <p className="discret">Un administrateur vérifie la référence dans les 2 heures (entre 8 h et 20 h). Vous recevrez une confirmation.</p>
    </div>
  );
}
