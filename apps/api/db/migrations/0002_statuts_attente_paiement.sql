-- =====================================================================
-- Deux nouveaux statuts pour le parcours de réservation du patient :
--   en_attente_paiement  : le patient a choisi un créneau, il a 15 min pour payer et saisir la référence ;
--   reservation_expiree  : il ne l'a pas fait à temps, le créneau est rendu aux autres patients.
-- PostgreSQL interdit d'utiliser une nouvelle valeur dans la même transaction que son ajout :
-- l'index qui s'en sert est donc dans le fichier suivant (0003).
-- =====================================================================
ALTER TYPE statut_rendez_vous ADD VALUE IF NOT EXISTS 'en_attente_paiement' BEFORE 'paiement_a_verifier';
ALTER TYPE statut_rendez_vous ADD VALUE IF NOT EXISTS 'reservation_expiree';
