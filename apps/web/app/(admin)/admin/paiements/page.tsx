import Link from "next/link";
import { redirect } from "next/navigation";
import { VerificationPaiement } from "../../../../components/admin/VerificationPaiement";
import { appelApi } from "../../../../lib/api";
import { formatFcfa, formatHeure, formatJourHeure } from "../../../../lib/format";
import type { IndicateursPaiements, PaiementAdmin, StatutPaiement } from "../../../../lib/types";

/**
 * Écran admin « Paiements à vérifier » (maquette AdmPaiements).
 * À gauche la liste des paiements, à droite le paiement choisi avec les 4 points à cocher.
 */
const ONGLETS: { statut: StatutPaiement; libelle: string }[] = [
  { statut: "a_verifier", libelle: "À vérifier" },
  { statut: "verifie", libelle: "Validés" },
  { statut: "rejete", libelle: "Refusés" },
];
const PUCES: Record<StatutPaiement, { texte: string; ton: string }> = {
  a_verifier: { texte: "À vérifier", ton: "attente" },
  verifie: { texte: "Validé", ton: "ok" },
  rejete: { texte: "Refusé", ton: "alerte" },
};
const OPERATEURS = { mtn: "MTN MoMo", orange: "Orange Money" } as const;

/** « il y a 25 min », « il y a 3 h » */
function ilYa(iso: string) {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (minutes < 60) return `il y a ${minutes} min`;
  if (minutes < 48 * 60) return `il y a ${Math.floor(minutes / 60)} h`;
  return `il y a ${Math.floor(minutes / 1440)} jours`;
}

export default async function PaiementsAVerifier({
  searchParams,
}: {
  searchParams: Promise<{ statut?: string; id?: string; fait?: string; email?: string }>;
}) {
  const { statut: statutDemande, id, fait, email } = await searchParams;
  const statut = ONGLETS.some((o) => o.statut === statutDemande) ? (statutDemande as StatutPaiement) : "a_verifier";

  const reponse = await appelApi<{ paiements: PaiementAdmin[]; indicateurs: IndicateursPaiements }>(
    `/admin/paiements?statut=${statut}`,
    { admin: true },
  );
  if (!reponse.ok && reponse.statut === 401) redirect("/admin/demo");

  return (
    <>
      <h1>Paiements à vérifier</h1>
      <p className="intro">
        Chaque patient a payé 500 FCFA et saisi la référence de sa transaction. Retrouvez-la dans le relevé du compte
        marchand, puis validez ou refusez. Délai : 2 h, de 8 h à 20 h.
      </p>

      {fait === "valide" && <p className="succes">Paiement validé : le rendez-vous est confirmé.</p>}
      {fait === "refuse" && <p className="info">Paiement refusé : le créneau est de nouveau libre.</p>}
      {fait && email === "oui" && <p className="info">Le patient a reçu un e-mail avec le résultat.</p>}
      {fait && email === "non" && (
        <p className="erreur">
          Aucun e-mail n&apos;a pu être envoyé au patient (pas d&apos;adresse e-mail, ou envoi en échec). Prévenez-le par
          téléphone.
        </p>
      )}

      {!reponse.ok ? (
        <p className="erreur">{reponse.message}</p>
      ) : (
        <Contenu {...reponse.donnees} statut={statut} choisiId={id} />
      )}
    </>
  );
}

function Contenu({
  paiements,
  indicateurs,
  statut,
  choisiId,
}: {
  paiements: PaiementAdmin[];
  indicateurs: IndicateursPaiements;
  statut: StatutPaiement;
  choisiId?: string;
}) {
  const choisi = paiements.find((p) => p.id === choisiId) ?? paiements[0];
  return (
    <>
      <div className="indicateurs">
        <div className="indicateur">
          <span className="libelle">Références à vérifier</span>
          <strong>{indicateurs.aVerifier}</strong>
          <span className={indicateurs.enRetard > 0 ? "retard" : "discret"}>
            {indicateurs.enRetard > 0 ? `dont ${indicateurs.enRetard} en retard` : "aucune en retard"}
          </span>
        </div>
        <div className="indicateur">
          <span className="libelle">Refusées</span>
          <strong>{indicateurs.refuses30Jours}</strong>
          <span className="discret">sur 30 jours</span>
        </div>
        <div className="indicateur">
          <span className="libelle">Références en double</span>
          <strong>{indicateurs.referencesEnDouble7Jours}</strong>
          <span className="discret">tentatives sur 7 jours</span>
        </div>
      </div>

      <nav className="onglets" aria-label="Filtrer les paiements">
        {ONGLETS.map((o) => (
          <Link key={o.statut} href={`/admin/paiements?statut=${o.statut}`} aria-current={o.statut === statut ? "page" : undefined}>
            {o.libelle}
          </Link>
        ))}
      </nav>

      {paiements.length === 0 ? (
        <p className="vide">
          {statut === "a_verifier" ? "Aucun paiement à vérifier pour le moment." : "Aucun paiement dans cette liste."}
        </p>
      ) : (
        <div className="admin-grille">
          <ul className="liste-paiements">
            {paiements.map((p) => (
              <li key={p.id}>
                <Link
                  href={`/admin/paiements?statut=${statut}&id=${p.id}`}
                  className="dossier"
                  aria-current={p.id === choisi?.id ? "true" : undefined}
                >
                  <span className="ligne">
                    <strong>
                      {p.patient.prenom} {p.patient.nom}
                    </strong>
                    <span className={`statut ${PUCES[p.statut].ton}`}>{PUCES[p.statut].texte}</span>
                  </span>
                  <span className="discret">
                    RDV {formatJourHeure(p.rendezVous.debut)} · {p.rendezVous.medecin}
                  </span>
                  <span className="discret">
                    {OPERATEURS[p.operateur]} · reçue {ilYa(p.soumisLe)}
                    {p.enRetard && <span className="retard"> · en retard</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {choisi && <Detail paiement={choisi} />}
        </div>
      )}
    </>
  );
}

function Detail({ paiement: p }: { paiement: PaiementAdmin }) {
  const puce = PUCES[p.statut];
  return (
    <section className="detail-paiement" aria-label="Paiement choisi">
      <div className="ligne">
        <h2>
          {p.patient.prenom} {p.patient.nom} · {formatFcfa(p.montantFcfa)}
        </h2>
        <span className={`statut ${puce.ton}`}>{puce.texte}</span>
      </div>
      <p className="discret">
        RDV {formatJourHeure(p.rendezVous.debut)} · {p.rendezVous.medecin}
        {p.patient.telephoneMasque && <> · {p.patient.telephoneMasque}</>}
      </p>

      {p.tentativesEnDouble > 0 && (
        <p className="erreur">
          Attention : ce patient a déjà saisi {p.tentativesEnDouble === 1 ? "une référence" : `${p.tentativesEnDouble} références`}{" "}
          déjà utilisée{p.tentativesEnDouble > 1 ? "s" : ""} par quelqu&apos;un d&apos;autre. Vérifiez avec attention.
        </p>
      )}
      {p.statut === "a_verifier" && p.enRetard && (
        <p className="avertissement">À traiter en priorité : le délai de 2 h est dépassé.</p>
      )}

      <div className="saisie-patient">
        <span className="libelle">Saisi par le patient</span>
        <span className={`op ${p.operateur}`}>{OPERATEURS[p.operateur]}</span>
        <span className="libelle">Référence</span>
        <strong className="reference">{p.reference}</strong>
        <span className="discret">Envoyée à {formatHeure(p.soumisLe)} · {ilYa(p.soumisLe)}</span>
      </div>

      {p.statut === "a_verifier" ? (
        <VerificationPaiement
          key={p.id}
          paiementId={p.id}
          points={[
            `Référence ${p.reference} trouvée`,
            `Montant reçu : ${formatFcfa(p.montantFcfa)}`,
            `Reçue sur le compte ${OPERATEURS[p.operateur]}`,
            `Date et heure proches de ${formatHeure(p.soumisLe)}`,
          ]}
        />
      ) : (
        <p className="info">Décision déjà prise.</p>
      )}
      <p className="discret note-bas">
        Chaque décision est enregistrée dans le journal d&apos;audit (qui, quoi, quand). Le patient voit le résultat dans « Mes
        rendez-vous ».
      </p>
    </section>
  );
}
