-- Open invitations to a branch end when it is archived. Restoring the branch does not bring them back.
create function app.revoke_invitations_on_archive() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.invitations set revoked_at = now()
   where organization_id = new.organization_id and branch_id = new.id and accepted_at is null and revoked_at is null;
  return null;
end $$;
create trigger revoke_invitations after update of archived_at on public.branches
  for each row when (new.archived_at is not null and old.archived_at is null) execute function app.revoke_invitations_on_archive();

create function app.check_invitation() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_archived timestamptz;
begin
  -- The lock makes a simultaneous archiving wait, so that it finds and cancels this invitation.
  select archived_at into v_archived from public.branches
   where organization_id = new.organization_id and id = new.branch_id for share;
  if v_archived is not null then raise exception 'branch is archived' using errcode = 'BC005'; end if;
  -- An expired invitation must not stand in the way of a new one.
  update public.invitations set revoked_at = now()
   where organization_id = new.organization_id and email = new.email
     and accepted_at is null and revoked_at is null and expires_at <= now();
  return new;
end $$;
create trigger check_invitation before insert on public.invitations for each row execute function app.check_invitation();

-- Email addresses belong to Auth. Only people who manage members see those of their own clinic's members.
create function app.member_emails(p_org uuid) returns table (member_id uuid, email text)
language sql stable security definer set search_path = '' as $$
  select m.id, lower(u.email) from public.organization_members m join auth.users u on u.id = m.user_id
  where m.organization_id = p_org and p_org in (select app.orgs_with_any_scope('members.manage'))
$$;

-- What an invitation offers, shown before accepting. Empty in every case that accept_invitation refuses.
create function app.invitation_preview(p_token_hash bytea) returns table (organization_name text, role_name text, branch_name text)
language sql stable security definer set search_path = '' as $$
  select o.name, r.name, b.name from public.invitations i
  join public.organizations o on o.id = i.organization_id
  join public.roles r on r.id = i.role_id
  left join public.branches b on b.id = i.branch_id
  where i.token_hash = p_token_hash and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
    and i.email = app.verified_email()
    and not exists (select from public.organization_members m
                    where m.organization_id = i.organization_id and m.user_id = (select auth.uid()) and m.status = 'suspended')
$$;

-- For sign-up by invitation only. The visitor has no account yet, so this asks for both the token and the address it was sent to.
create function app.is_invited(p_token_hash bytea, p_email text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from public.invitations i
    where i.token_hash = p_token_hash and i.email = p_email
      and i.accepted_at is null and i.revoked_at is null and i.expires_at > now())
$$;

grant execute on function app.member_emails(uuid), app.invitation_preview(bytea), app.is_invited(bytea, text) to authenticated;
