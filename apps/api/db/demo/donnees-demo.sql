-- =====================================================================
-- Données de DÉMONSTRATION pour essayer le site en local. Tout est inventé.
-- Ne JAMAIS lancer sur la base de production (le script refuse si NODE_ENV=production).
-- Peut être relancé : il efface d'abord les anciennes données de démo.
-- =====================================================================

-- Nettoyage des anciennes données de démo (identifiants en 00000000-0000-4000-8000-…)
DELETE FROM credit        WHERE patient_id::text LIKE '00000000-0000-4000-8000-%';
DELETE FROM paiement_frais WHERE rendez_vous_id IN (SELECT id FROM rendez_vous WHERE patient_id::text LIKE '00000000-0000-4000-8000-%');
DELETE FROM rendez_vous   WHERE patient_id::text LIKE '00000000-0000-4000-8000-%';
DELETE FROM creneau       WHERE medecin_id::text LIKE '00000000-0000-4000-8000-%';
DELETE FROM prestation    WHERE medecin_id::text LIKE '00000000-0000-4000-8000-%';
DELETE FROM medecin       WHERE utilisateur_id::text LIKE '00000000-0000-4000-8000-%';
DELETE FROM patient       WHERE utilisateur_id::text LIKE '00000000-0000-4000-8000-%';
-- Les comptes cités dans le journal d'audit sont gardés : ce journal ne peut jamais être effacé.
DELETE FROM utilisateur   WHERE id::text LIKE '00000000-0000-4000-8000-%'
  AND id NOT IN (SELECT acteur_id FROM journal_audit WHERE acteur_id IS NOT NULL);

-- Identifiants fixes pour que les exemples (essais.http) fonctionnent : Cardiologie = 1, Pédiatrie = 5...
INSERT INTO specialite (id, libelle) VALUES
  (1, 'Cardiologie'), (2, 'Dermatologie'), (3, 'Gynécologie'), (4, 'Ophtalmologie'), (5, 'Pédiatrie')
ON CONFLICT DO NOTHING;
SELECT setval(pg_get_serial_sequence('specialite', 'id'), (SELECT max(id) FROM specialite));

INSERT INTO utilisateur (id, cognito_sub, role, telephone, email) VALUES
  ('00000000-0000-4000-8000-0000000000a1', 'demo-awa',    'patient', '+237650000101', 'awa@exemple.test'),
  ('00000000-0000-4000-8000-0000000000a2', 'demo-brice',  'patient', '+237650000102', 'brice@exemple.test'),
  ('00000000-0000-4000-8000-0000000000a3', 'demo-chantal','patient', '+237650000103', 'chantal@exemple.test'),
  ('00000000-0000-4000-8000-0000000000a4', 'demo-herve',  'patient', '+237650000104', 'herve@exemple.test'),
  ('00000000-0000-4000-8000-0000000000c1', 'demo-carine', 'medecin', '+237690000201', NULL),
  ('00000000-0000-4000-8000-0000000000c2', 'demo-paul',   'medecin', '+237690000202', NULL),
  ('00000000-0000-4000-8000-0000000000c3', 'demo-mireille','medecin','+237690000203', NULL),
  ('00000000-0000-4000-8000-0000000000c4', 'demo-ibrahim','medecin', '+237690000204', NULL),
  ('00000000-0000-4000-8000-0000000000d1', 'demo-admin',  'admin',   NULL,            'admin@exemple.test')
-- Un compte gardé (cité dans le journal d'audit) reçoit quand même la bonne adresse e-mail de démo.
ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email;

INSERT INTO patient (utilisateur_id, prenom, nom, consentement_le, consentement_version) VALUES
  ('00000000-0000-4000-8000-0000000000a1', 'Awa', 'Démo', now(), 'v1'),
  ('00000000-0000-4000-8000-0000000000a2', 'Brice', 'Démo', now(), 'v1'),
  ('00000000-0000-4000-8000-0000000000a3', 'Chantal', 'Démo', now(), 'v1'),
  ('00000000-0000-4000-8000-0000000000a4', 'Hervé', 'Démo', now(), 'v1');

INSERT INTO medecin (utilisateur_id, prenom, nom, specialite_id, numero_onmc, statut, region, ville, adresse_cabinet, presentation)
SELECT v.id::uuid, v.prenom, v.nom, s.id, v.onmc, 'valide', v.region::region_cameroun, v.ville, v.adresse, v.presentation
FROM (VALUES
  ('00000000-0000-4000-8000-0000000000c1', 'Carine',  'Mbarga', 'Cardiologie', 'DEMO-001', 'centre',   'Yaoundé', 'Bastos, rue 1.750', 'Cardiologue, 12 ans d''expérience. Consultations et électrocardiogrammes.'),
  ('00000000-0000-4000-8000-0000000000c2', 'Paul',    'Ngono',  'Cardiologie', 'DEMO-002', 'centre',   'Yaoundé', 'Mvan, face pharmacie', NULL),
  ('00000000-0000-4000-8000-0000000000c3', 'Mireille','Ekotto', 'Pédiatrie',   'DEMO-003', 'littoral', 'Douala',  'Akwa, boulevard de la Liberté', 'Pédiatre. Suivi des nourrissons et des enfants.'),
  ('00000000-0000-4000-8000-0000000000c4', 'Ibrahim', 'Bello',  'Ophtalmologie','DEMO-004','nord',     'Garoua',  'Quartier Roumdé Adjia', NULL)
) AS v(id, prenom, nom, specialite, onmc, region, ville, adresse, presentation)
JOIN specialite s ON s.libelle = v.specialite;

INSERT INTO prestation (medecin_id, libelle, duree_minutes, tarif_fcfa)
SELECT utilisateur_id, p.libelle, 30, p.tarif
FROM medecin, (VALUES ('Première consultation', 20000), ('Consultation de suivi', 15000)) AS p(libelle, tarif)
WHERE utilisateur_id::text LIKE '00000000-0000-4000-8000-%';

-- Créneaux de 30 min, du lundi au vendredi, de 8 h à 12 h (heure du Cameroun), pour les 14 prochains jours.
INSERT INTO creneau (medecin_id, debut, fin)
SELECT m.utilisateur_id,
       (j::date + time '08:00' + n * interval '30 minutes') AT TIME ZONE 'Africa/Douala',
       (j::date + time '08:00' + (n + 1) * interval '30 minutes') AT TIME ZONE 'Africa/Douala'
FROM medecin m,
     generate_series(current_date + 1, current_date + 14, interval '1 day') AS j,
     generate_series(0, 7) AS n  -- 8 créneaux : 8 h, 8 h 30… 11 h 30
WHERE m.utilisateur_id::text LIKE '00000000-0000-4000-8000-%'
  AND extract(isodow FROM j) < 6;

-- Awa a déjà un crédit de 500 FCFA (comme si le médecin avait annulé un rendez-vous).
INSERT INTO credit (patient_id, origine) VALUES ('00000000-0000-4000-8000-0000000000a1', 'geste_admin');

-- Deux paiements à vérifier pour l'écran admin (/admin/paiements) :
-- Chantal chez le Dr Mbarga (MTN, reçu il y a 25 min) et Hervé chez le Dr Ekotto (Orange, délai de 2 h dépassé).
-- (Awa reste libre pour essayer le parcours de réservation ; Brice a un seul rendez-vous, voir la fin du fichier.)
WITH demandes (patient_id, medecin_id, rang, operateur, reference, soumis_il_y_a) AS (VALUES
  ('00000000-0000-4000-8000-0000000000a3'::uuid, '00000000-0000-4000-8000-0000000000c1'::uuid, 9, 'mtn'::operateur_mm,    'MP' || to_char(now(), 'YYMMDD') || '.DEMO.4521', interval '25 minutes'),
  ('00000000-0000-4000-8000-0000000000a4'::uuid, '00000000-0000-4000-8000-0000000000c3'::uuid, 4, 'orange'::operateur_mm, 'PP' || to_char(now(), 'YYMMDD') || '.DEMO.7788', interval '130 minutes')
), rdv AS (
  INSERT INTO rendez_vous (creneau_id, patient_id, prestation_id, statut)
  SELECT (SELECT id FROM creneau WHERE medecin_id = d.medecin_id ORDER BY debut OFFSET d.rang LIMIT 1),
         d.patient_id,
         (SELECT id FROM prestation WHERE medecin_id = d.medecin_id AND libelle = 'Première consultation'),
         'paiement_a_verifier'
  FROM demandes d
  RETURNING id, patient_id
)
INSERT INTO paiement_frais (rendez_vous_id, operateur, reference, soumis_le, echeance)
SELECT rdv.id, d.operateur, d.reference, now() - d.soumis_il_y_a, now() - d.soumis_il_y_a + interval '2 hours'
FROM rdv JOIN demandes d ON d.patient_id = rdv.patient_id;

-- Rappel par e-mail : Brice a un rendez-vous CONFIRMÉ dans 20 h chez le Dr Ngono,
-- pour que « rappels:envoyer » ait un rappel à envoyer. Le créneau est fait sur mesure
-- (on enlève d'abord le créneau de démo du Dr Ngono qui le chevaucherait).
DELETE FROM creneau
 WHERE medecin_id = '00000000-0000-4000-8000-0000000000c2'
   AND tstzrange(debut, fin) && tstzrange(date_trunc('hour', now() + interval '20 hours'),
                                          date_trunc('hour', now() + interval '20 hours') + interval '30 minutes');
WITH c AS (
  INSERT INTO creneau (medecin_id, debut, fin)
  VALUES ('00000000-0000-4000-8000-0000000000c2',
          date_trunc('hour', now() + interval '20 hours'),
          date_trunc('hour', now() + interval '20 hours') + interval '30 minutes')
  RETURNING id
)
INSERT INTO rendez_vous (creneau_id, patient_id, prestation_id, statut)
SELECT c.id, '00000000-0000-4000-8000-0000000000a2',
       (SELECT id FROM prestation WHERE medecin_id = '00000000-0000-4000-8000-0000000000c2' AND libelle = 'Consultation de suivi'),
       'confirme'
FROM c;
