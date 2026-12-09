-- =============================================================================
-- Attribution du chef de projet en une seule transaction.
-- SECURITY INVOKER : les politiques RLS de project_members s'appliquent
-- (seul un facilitateur peut modifier les membres).
-- =============================================================================
create or replace function public.set_project_lead(p_project uuid, p_user uuid)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if not private.is_facilitator() then
    raise exception 'Action réservée aux facilitateurs' using errcode = '42501';
  end if;
  delete from public.project_members
   where project_id = p_project and project_role = 'lead'
     and (p_user is null or user_id <> p_user);
  if p_user is not null then
    insert into public.project_members (project_id, user_id, project_role)
    values (p_project, p_user, 'lead')
    on conflict (project_id, user_id) do update set project_role = 'lead';
  end if;
end;
$$;
revoke execute on function public.set_project_lead(uuid, uuid) from public, anon;
grant execute on function public.set_project_lead(uuid, uuid) to authenticated;
