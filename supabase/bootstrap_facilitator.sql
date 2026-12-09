-- =============================================================================
-- Procédure serveur d'amorçage du PREMIER facilitateur (production).
-- À exécuter UNE fois depuis le SQL Editor Supabase (rôle postgres), après avoir
-- créé le compte dans Authentication > Users > "Invite user".
-- Les facilitateurs suivants sont promus depuis l'application (page Équipe),
-- via l'Edge Function admin-users qui vérifie que l'appelant est facilitateur.
-- =============================================================================
update public.profiles
   set role = 'facilitator'
 where lower(email) = lower('remplacer-par-votre-email@exemple.com');
