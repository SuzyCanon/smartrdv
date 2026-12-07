-- =====================================================================
-- Rappel par e-mail 24 h avant le rendez-vous.
-- On note QUAND le rappel est parti : ainsi il n'est jamais envoyé deux fois,
-- même si l'API redémarre ou si plusieurs copies de l'API tournent en même temps.
-- =====================================================================
ALTER TABLE rendez_vous ADD COLUMN rappel_envoye_le timestamptz;

-- Pour trouver vite les rendez-vous confirmés qui attendent encore leur rappel.
CREATE INDEX rdv_rappel_a_envoyer ON rendez_vous (creneau_id)
  WHERE statut = 'confirme' AND rappel_envoye_le IS NULL;

-- Confirmation de présence par e-mail (remplace le SMS « OUI » pendant le pilote).
-- L'e-mail de rappel contient un lien secret ; on garde seulement son empreinte (hachage SHA-256),
-- jamais le lien lui-même : quelqu'un qui lirait la base ne pourrait pas confirmer à la place du patient.
-- La date de confirmation va dans la colonne existante oui_recu_le.
ALTER TABLE rendez_vous ADD COLUMN confirmation_jeton_hash text UNIQUE;
