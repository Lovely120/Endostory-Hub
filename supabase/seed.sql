-- =============================================================================
-- Seed de DÉVELOPPEMENT LOCAL uniquement (exécuté par `supabase db reset`,
-- jamais par `supabase db push`). Crée un compte facilitateur pour démarrer.
--   Email : facilitateur@endostory.local   Mot de passe : EndoStory2026!
-- En production, utiliser supabase/bootstrap_facilitator.sql.
-- =============================================================================
do $$
declare v_id uuid := gen_random_uuid();
begin
  if exists (select 1 from auth.users where email = 'facilitateur@endostory.local') then return; end if;
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change, email_change_token_new)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated',
    'facilitateur@endostory.local', extensions.crypt('EndoStory2026!', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', '{"first_name":"Facilitatrice","last_name":"EndoStory"}',
    now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_id, v_id::text,
    jsonb_build_object('sub', v_id::text, 'email', 'facilitateur@endostory.local', 'email_verified', true),
    'email', now(), now(), now());
  update public.profiles set role = 'facilitator', job_title = 'Facilitatrice' where id = v_id;
end $$;
