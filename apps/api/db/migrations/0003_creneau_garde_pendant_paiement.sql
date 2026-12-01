-- =====================================================================
-- Un créneau « en attente de paiement » est gardé pour le patient : personne d'autre ne peut le prendre.
-- On refait donc l'index « un seul rendez-vous actif par créneau » en y ajoutant ce statut.
-- =====================================================================
DROP INDEX un_rdv_actif_par_creneau;
CREATE UNIQUE INDEX un_rdv_actif_par_creneau ON rendez_vous (creneau_id)
  WHERE statut IN ('en_attente_paiement', 'paiement_a_verifier', 'confirme', 'report_propose');

-- Le statut par défaut d'un nouveau rendez-vous devient « en attente de paiement ».
ALTER TABLE rendez_vous ALTER COLUMN statut SET DEFAULT 'en_attente_paiement';

-- Pour retrouver vite les créneaux libres d'un médecin.
CREATE INDEX creneau_par_medecin ON creneau (medecin_id, debut);
