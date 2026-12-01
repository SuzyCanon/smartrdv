-- =====================================================================
-- SmartRDV : schéma de base de données du pilote (V1 = prise de rendez-vous)
-- Base : PostgreSQL. Les montants sont en FCFA (nombres entiers, pas de centimes).
-- Les heures sont stockées avec fuseau (timestamptz) ; l'affichage se fait à l'heure du Cameroun.
--
-- Hors pilote (volontairement absent) : notes privées des médecins, historique patient,
-- téléconsultation, visites à domicile, paiement automatique Mobile Money.
-- =====================================================================

-- btree_gist : extension standard de PostgreSQL (disponible sur AWS RDS) qui permet
-- d'interdire que deux créneaux d'un même médecin se chevauchent.
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- ---------- Listes de valeurs autorisées ----------
CREATE TYPE role_utilisateur   AS ENUM ('patient', 'medecin', 'admin');
CREATE TYPE region_cameroun    AS ENUM ('adamaoua', 'centre', 'est', 'extreme_nord', 'littoral',
                                        'nord', 'nord_ouest', 'ouest', 'sud', 'sud_ouest');
CREATE TYPE statut_medecin     AS ENUM ('en_attente', 'valide', 'refuse', 'suspendu');
CREATE TYPE statut_rendez_vous AS ENUM (
  'paiement_a_verifier',  -- le patient a saisi sa référence, un admin doit la vérifier (2 h, 8 h-20 h)
  'confirme',             -- paiement vérifié (ou payé par crédit)
  'report_propose',       -- le médecin propose un autre créneau, le patient a 24 h pour répondre
  'annule_patient',
  'annule_medecin',
  'paiement_rejete',      -- référence introuvable sur le relevé marchand
  'honore',               -- le rendez-vous a eu lieu
  'absent'                -- le patient n'est pas venu
);
CREATE TYPE operateur_mm       AS ENUM ('mtn', 'orange');
CREATE TYPE statut_paiement    AS ENUM ('a_verifier', 'verifie', 'rejete');
CREATE TYPE origine_credit     AS ENUM ('annulation_medecin', 'annulation_patient_24h', 'report_sans_reponse', 'geste_admin');
CREATE TYPE statut_report      AS ENUM ('propose', 'accepte', 'refuse', 'expire');
CREATE TYPE statut_avis        AS ENUM ('en_moderation', 'publie', 'rejete');
CREATE TYPE statut_remboursement AS ENUM ('demande', 'accepte', 'refuse');

-- ---------- Comptes ----------
-- La connexion elle-même (code SMS, e-mail, MFA du médecin, passkey de l'admin) est gérée
-- par Amazon Cognito. Ici on garde seulement le lien vers ce compte (cognito_sub).
CREATE TABLE utilisateur (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cognito_sub   text UNIQUE NOT NULL,
  role          role_utilisateur NOT NULL,
  telephone     text UNIQUE CHECK (telephone ~ '^\+237[62][0-9]{8}$'),
  email         text UNIQUE,
  langue        text NOT NULL DEFAULT 'fr' CHECK (langue IN ('fr', 'en')),
  cree_le       timestamptz NOT NULL DEFAULT now(),
  supprime_le   timestamptz,  -- RGPD : effacement à la demande (les données sont anonymisées)
  CHECK (telephone IS NOT NULL OR email IS NOT NULL)
);

CREATE TABLE patient (
  utilisateur_id      uuid PRIMARY KEY REFERENCES utilisateur(id),
  prenom              text NOT NULL,
  nom                 text NOT NULL,
  consentement_le     timestamptz NOT NULL,  -- RGPD : date d'acceptation des conditions
  consentement_version text NOT NULL
);

-- Les proches : un patient peut réserver pour un membre de sa famille.
CREATE TABLE proche (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id  uuid NOT NULL REFERENCES patient(utilisateur_id),
  prenom      text NOT NULL,
  nom         text NOT NULL,
  lien        text NOT NULL,           -- enfant, parent, conjoint...
  cree_le     timestamptz NOT NULL DEFAULT now()
);

-- ---------- Médecins ----------
CREATE TABLE specialite (
  id       smallserial PRIMARY KEY,
  libelle  text UNIQUE NOT NULL
);

CREATE TABLE medecin (
  utilisateur_id   uuid PRIMARY KEY REFERENCES utilisateur(id),
  prenom           text NOT NULL,
  nom              text NOT NULL,
  specialite_id    smallint NOT NULL REFERENCES specialite(id),
  numero_onmc      text UNIQUE NOT NULL,     -- inscription à l'Ordre national des médecins du Cameroun
  statut           statut_medecin NOT NULL DEFAULT 'en_attente',
  region           region_cameroun NOT NULL,
  ville            text NOT NULL,
  adresse_cabinet  text NOT NULL,
  presentation     text,
  valide_par       uuid REFERENCES utilisateur(id),  -- l'admin qui a validé le dossier
  valide_le        timestamptz
);
CREATE INDEX medecin_recherche ON medecin (region, ville, specialite_id) WHERE statut = 'valide';

-- Justificatif ONMC envoyé à l'inscription. Le fichier est dans S3 (chiffré) ; ici, seulement sa clé.
CREATE TABLE justificatif_medecin (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  medecin_id   uuid NOT NULL REFERENCES medecin(utilisateur_id),
  cle_s3       text NOT NULL,
  televerse_le timestamptz NOT NULL DEFAULT now()
);

-- Prestations proposées (au cabinet uniquement pendant le pilote).
CREATE TABLE prestation (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  medecin_id     uuid NOT NULL REFERENCES medecin(utilisateur_id),
  libelle        text NOT NULL,
  duree_minutes  smallint NOT NULL CHECK (duree_minutes BETWEEN 5 AND 240),
  tarif_fcfa     integer NOT NULL CHECK (tarif_fcfa >= 0),  -- payé au cabinet, pas via SmartRDV
  active         boolean NOT NULL DEFAULT true
);

-- Créneaux de disponibilité du médecin.
CREATE TABLE creneau (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  medecin_id  uuid NOT NULL REFERENCES medecin(utilisateur_id),
  debut       timestamptz NOT NULL,
  fin         timestamptz NOT NULL,
  CHECK (fin > debut),
  -- Deux créneaux d'un même médecin ne peuvent pas se chevaucher.
  EXCLUDE USING gist (medecin_id WITH =, tstzrange(debut, fin) WITH &&)
);

-- ---------- Rendez-vous ----------
CREATE TABLE rendez_vous (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creneau_id     uuid NOT NULL REFERENCES creneau(id),
  patient_id     uuid NOT NULL REFERENCES patient(utilisateur_id),
  proche_id      uuid REFERENCES proche(id),   -- rempli si le rendez-vous est pour un proche
  prestation_id  uuid NOT NULL REFERENCES prestation(id),
  motif          text,                          -- facultatif (donnée de santé sensible)
  statut         statut_rendez_vous NOT NULL DEFAULT 'paiement_a_verifier',
  oui_recu_le    timestamptz,                   -- réponse « OUI » au SMS de la veille
  annule_le      timestamptz,
  cree_le        timestamptz NOT NULL DEFAULT now()
);
-- Garantie la plus importante : un créneau ne peut avoir qu'UN rendez-vous actif.
-- Même si deux patients cliquent en même temps, la base refuse le second.
CREATE UNIQUE INDEX un_rdv_actif_par_creneau ON rendez_vous (creneau_id)
  WHERE statut IN ('paiement_a_verifier', 'confirme', 'report_propose');
CREATE INDEX rdv_par_patient ON rendez_vous (patient_id, statut);
-- (La limite de 2 rendez-vous à venir par patient est vérifiée par l'API, voir le domaine réservation.)

-- ---------- Crédits (500 FCFA réutilisables) ----------
CREATE TABLE credit (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id              uuid NOT NULL REFERENCES patient(utilisateur_id),
  montant_fcfa            integer NOT NULL DEFAULT 500 CHECK (montant_fcfa = 500),
  origine                 origine_credit NOT NULL,
  rendez_vous_origine_id  uuid REFERENCES rendez_vous(id),
  utilise_par_rdv_id      uuid UNIQUE REFERENCES rendez_vous(id),  -- un crédit ne sert qu'une fois
  cree_le                 timestamptz NOT NULL DEFAULT now()
);

-- ---------- Paiement des frais (vérifié à la main par un admin) ----------
CREATE TABLE paiement_frais (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rendez_vous_id   uuid UNIQUE NOT NULL REFERENCES rendez_vous(id),
  montant_fcfa     integer NOT NULL DEFAULT 500 CHECK (montant_fcfa = 500),
  operateur        operateur_mm NOT NULL,
  reference        text NOT NULL CHECK (reference ~ '^[A-Z0-9.-]{6,40}$'),
  statut           statut_paiement NOT NULL DEFAULT 'a_verifier',
  soumis_le        timestamptz NOT NULL DEFAULT now(),
  echeance         timestamptz NOT NULL,          -- 2 h ouvrées (8 h-20 h) après la soumission
  verifie_par      uuid REFERENCES utilisateur(id),
  verifie_le       timestamptz,
  -- Une même référence ne peut pas servir deux fois (contre les fraudes).
  UNIQUE (operateur, reference)
);
CREATE INDEX paiements_a_verifier ON paiement_frais (echeance) WHERE statut = 'a_verifier';

-- Remboursement en espèces : uniquement en cas d'erreur de paiement.
CREATE TABLE demande_remboursement (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  paiement_id  uuid NOT NULL REFERENCES paiement_frais(id),
  motif        text NOT NULL,
  statut       statut_remboursement NOT NULL DEFAULT 'demande',
  traite_par   uuid REFERENCES utilisateur(id),
  traite_le    timestamptz,
  cree_le      timestamptz NOT NULL DEFAULT now()
);

-- ---------- Report proposé par le médecin ----------
CREATE TABLE demande_report (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rendez_vous_id      uuid NOT NULL REFERENCES rendez_vous(id),
  nouveau_creneau_id  uuid NOT NULL REFERENCES creneau(id),
  statut              statut_report NOT NULL DEFAULT 'propose',
  propose_le          timestamptz NOT NULL DEFAULT now(),
  expire_le           timestamptz NOT NULL,   -- 24 h sans réponse = annulation par le médecin + crédit
  repondu_le          timestamptz
);

-- ---------- Avis (seulement après un rendez-vous honoré) ----------
CREATE TABLE avis (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rendez_vous_id  uuid UNIQUE NOT NULL REFERENCES rendez_vous(id),  -- un avis par rendez-vous
  note            smallint NOT NULL CHECK (note BETWEEN 1 AND 5),
  commentaire     text CHECK (char_length(commentaire) <= 1000),
  statut          statut_avis NOT NULL DEFAULT 'en_moderation',
  modere_par      uuid REFERENCES utilisateur(id),
  cree_le         timestamptz NOT NULL DEFAULT now()
);

-- ---------- Journal d'audit (actions des admins et des médecins) ----------
-- On peut y AJOUTER des lignes, jamais les modifier ni les effacer.
CREATE TABLE journal_audit (
  id          bigserial PRIMARY KEY,
  acteur_id   uuid REFERENCES utilisateur(id),
  action      text NOT NULL,          -- ex. 'medecin.valider', 'paiement.verifier', 'medecin.suspendre'
  cible_type  text NOT NULL,
  cible_id    text NOT NULL,
  details     jsonb NOT NULL DEFAULT '{}'::jsonb,  -- jamais de téléphone, nom ou motif ici
  cree_le     timestamptz NOT NULL DEFAULT now()
);

CREATE FUNCTION journal_audit_lecture_seule() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Le journal d''audit ne peut pas être modifié ni effacé';
END;
$$;
CREATE TRIGGER journal_audit_protege
  BEFORE UPDATE OR DELETE ON journal_audit
  FOR EACH ROW EXECUTE FUNCTION journal_audit_lecture_seule();
CREATE TRIGGER journal_audit_pas_de_vidage
  BEFORE TRUNCATE ON journal_audit
  FOR EACH STATEMENT EXECUTE FUNCTION journal_audit_lecture_seule();
