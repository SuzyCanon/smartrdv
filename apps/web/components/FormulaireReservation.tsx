"use client";
/** Choix de la prestation et du créneau, puis « Réserver ». */
import { useActionState, useState } from "react";
import { type EtatFormulaire, reserver } from "../app/actions";
import { formatFcfa, formatHeure, formatJour, parJour } from "../lib/format";
import type { FicheMedecin } from "../lib/types";

export function FormulaireReservation({
  fiche,
  connecte,
  creditsDisponibles,
}: {
  fiche: FicheMedecin;
  connecte: boolean;
  creditsDisponibles: number;
}) {
  const [etat, action, enCours] = useActionState<EtatFormulaire, FormData>(reserver, {});
  const [creneau, setCreneau] = useState<string | null>(null);
  const jours = parJour(fiche.creneauxLibres);

  if (fiche.creneauxLibres.length === 0) {
    return <p className="vide">Aucun créneau libre dans les 30 prochains jours.</p>;
  }

  return (
    <form action={action} className="reservation">
      <fieldset>
        <legend>1. Prestation</legend>
        {fiche.prestations.map((p, i) => (
          <label key={p.id} className="choix">
            <input type="radio" name="prestationId" value={p.id} defaultChecked={i === 0} required />
            <span>{p.libelle}</span>
            <span className="discret">
              {p.dureeMinutes} min · {formatFcfa(p.tarifFcfa)} payés au cabinet
            </span>
          </label>
        ))}
      </fieldset>

      <fieldset>
        <legend>2. Créneau</legend>
        <div className="jours">
          {jours.map(([cle, creneaux]) => (
            <div key={cle} className="jour">
              <h3>{formatJour(creneaux[0]!.debut)}</h3>
              <div className="heures">
                {creneaux.map((c) => (
                  <label key={c.id} className={`heure${creneau === c.id ? " choisie" : ""}`}>
                    <input type="radio" name="creneauId" value={c.id} required onChange={() => setCreneau(c.id)} />
                    {formatHeure(c.debut)}
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend>3. Motif (facultatif)</legend>
        <textarea name="motif" maxLength={300} rows={2} placeholder="Visible seulement par le médecin" />
      </fieldset>

      {creditsDisponibles > 0 && (
        <label className="choix credit">
          <input type="checkbox" name="utiliserCredit" value="oui" defaultChecked />
          <span>Utiliser 1 de mes {creditsDisponibles} crédit(s) de 500 FCFA</span>
          <span className="discret">Le rendez-vous est confirmé tout de suite, sans paiement.</span>
        </label>
      )}

      {etat.erreur && (
        <p className="erreur" role="alert">
          {etat.erreur}
        </p>
      )}
      <button type="submit" className="principal" disabled={enCours || !creneau}>
        {enCours ? "Réservation…" : connecte ? "Réserver ce créneau" : "Se connecter et réserver"}
      </button>
      <p className="discret">Frais de réservation : 500 FCFA, non remboursables. Le créneau vous est gardé 15 minutes le temps de payer.</p>
    </form>
  );
}
