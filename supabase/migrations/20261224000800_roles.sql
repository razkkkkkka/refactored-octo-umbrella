-- A role goes only when nobody has it and nobody can still accept it.
-- Deleting locks the role first and an invitation or assignment holds a key share on it, so one always waits for the other.
create function app.check_role_unused() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select from public.member_role_assignments a where a.organization_id = old.organization_id and a.role_id = old.id)
     or exists (select from public.invitations i where i.organization_id = old.organization_id and i.role_id = old.id
                and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()) then
    raise exception 'role is in use' using errcode = 'BC006';
  end if;
  -- An expired invitation could still be sent again. Without its role it cannot.
  update public.invitations set revoked_at = now()
   where organization_id = old.organization_id and role_id = old.id and accepted_at is null and revoked_at is null;
  return old;
end $$;
create trigger check_unused before delete on public.roles for each row execute function app.check_role_unused();

-- How many people have each role, suspended ones included, and how many can still accept it.
-- A function, because someone who edits roles may not see invitations.
create function app.role_usage(p_org uuid) returns table (role_id uuid, members int, invitations int)
language sql stable security definer set search_path = '' as $$
  select r.id,
         (select count(distinct a.member_id)::int from public.member_role_assignments a where a.organization_id = p_org and a.role_id = r.id),
         (select count(*)::int from public.invitations i where i.organization_id = p_org and i.role_id = r.id
          and i.accepted_at is null and i.revoked_at is null and i.expires_at > now())
  from public.roles r
  where r.organization_id = p_org and p_org in (select app.orgs_with('roles.manage'))
$$;
grant execute on function app.role_usage(uuid) to authenticated;
