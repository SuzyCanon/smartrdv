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
DELETE FROM utilisateur   WHERE id::text LIKE '00000000-0000-4000-8000-%';

-- Identifiants fixes pour que les exemples (essais.http) fonctionnent : Cardiologie = 1, Pédiatrie = 5...
INSERT INTO specialite (id, libelle) VALUES
  (1, 'Cardiologie'), (2, 'Dermatologie'), (3, 'Gynécologie'), (4, 'Ophtalmologie'), (5, 'Pédiatrie')
ON CONFLICT DO NOTHING;
SELECT setval(pg_get_serial_sequence('specialite', 'id'), (SELECT max(id) FROM specialite));

INSERT INTO utilisateur (id, cognito_sub, role, telephone, email) VALUES
  ('00000000-0000-4000-8000-0000000000a1', 'demo-awa',    'patient', '+237650000101', 'awa@exemple.test'),
  ('00000000-0000-4000-8000-0000000000a2', 'demo-brice',  'patient', '+237650000102', 'brice@exemple.test'),
  ('00000000-0000-4000-8000-0000000000c1', 'demo-carine', 'medecin', '+237690000201', NULL),
  ('00000000-0000-4000-8000-0000000000c2', 'demo-paul',   'medecin', '+237690000202', NULL),
  ('00000000-0000-4000-8000-0000000000c3', 'demo-mireille','medecin','+237690000203', NULL),
  ('00000000-0000-4000-8000-0000000000c4', 'demo-ibrahim','medecin', '+237690000204', NULL);

INSERT INTO patient (utilisateur_id, prenom, nom, consentement_le, consentement_version) VALUES
  ('00000000-0000-4000-8000-0000000000a1', 'Awa', 'Démo', now(), 'v1'),
  ('00000000-0000-4000-8000-0000000000a2', 'Brice', 'Démo', now(), 'v1');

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
