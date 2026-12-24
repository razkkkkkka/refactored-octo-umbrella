-- Rules that must hold whoever makes the change. Error codes BC0xx are mapped to messages in packages/domain.

create function app.create_profile() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, locale)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120),
          case when new.raw_user_meta_data ->> 'locale' in ('id', 'en') then new.raw_user_meta_data ->> 'locale' else 'id' end);
  return new;
end $$;
create trigger create_profile after insert on auth.users for each row execute function app.create_profile();

create function app.check_branch() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select from pg_catalog.pg_timezone_names where name = new.timezone and (name like '%/%' or name = 'UTC')) then
    raise exception 'unknown time zone' using errcode = 'BC003';
  end if;
  if tg_op = 'UPDATE' and new.archived_at is not null and old.archived_at is null then
    -- Serializes archiving within one organization, so two requests cannot archive the last two branches.
    -- "No key": every row that refers to the organization holds a key share on it, and waiting for those would deadlock.
    perform 1 from public.organizations where id = new.organization_id for no key update;
    if not exists (select from public.branches b
                   where b.organization_id = new.organization_id and b.id <> new.id and b.archived_at is null) then
      raise exception 'an organization needs one active branch' using errcode = 'BC002';
    end if;
  end if;
  return new;
end $$;
create trigger check_branch before insert or update on public.branches for each row execute function app.check_branch();

-- Checked at commit, so ownership can be handed over within one transaction.
create function app.require_owner() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.organizations where id = old.organization_id for no key update;
  if not exists (
    select from public.member_role_assignments a
    join public.roles r on r.id = a.role_id and r.template_key = 'owner'
    join public.organization_members m on m.id = a.member_id and m.status = 'active'
    where a.organization_id = old.organization_id and a.branch_id is null) then
    raise exception 'an organization needs one active owner' using errcode = 'BC001';
  end if;
  return null;
end $$;
create constraint trigger require_owner after update or delete on public.organization_members
  deferrable initially deferred for each row execute function app.require_owner();
create constraint trigger require_owner after update or delete on public.member_role_assignments
  deferrable initially deferred for each row execute function app.require_owner();

-- A suspended person's open invitations stop working too.
create function app.revoke_invitations_on_suspend() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.invitations set revoked_at = now()
   where organization_id = new.organization_id and invited_by = new.user_id and accepted_at is null and revoked_at is null;
  return null;
end $$;
create trigger revoke_invitations after update of status on public.organization_members
  for each row when (new.status = 'suspended' and old.status = 'active') execute function app.revoke_invitations_on_suspend();

-- Null for an unconfirmed address, and for a session that still owes its second factor.
create function app.verified_email() returns text language sql stable security definer set search_path = '' as $$
  select lower(u.email) from auth.users u
  where u.id = (select auth.uid()) and u.email_confirmed_at is not null
    and (app.aal() = 'aal2' or not app.has_second_factor())
$$;

create function app.create_organization(
  p_name text, p_slug text, p_currency text, p_locale text, p_branch_name text, p_branch_code text, p_timezone text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_org uuid; v_member uuid;
begin
  if app.verified_email() is null then raise exception 'verified account required' using errcode = '42501'; end if;

  insert into public.organizations (name, slug, default_currency, default_locale)
  values (btrim(p_name), p_slug, p_currency, p_locale) returning id into v_org;
  insert into public.branches (organization_id, name, code, timezone) values (v_org, btrim(p_branch_name), p_branch_code, p_timezone);

  -- Named in the clinic's language, because clinics can rename them.
  insert into public.roles (organization_id, template_key, name)
  select v_org, t.key, case p_locale when 'en' then t.en else t.id end
  from (values ('owner', 'Pemilik', 'Owner'), ('admin', 'Admin', 'Admin'), ('manager', 'Manajer', 'Manager'),
               ('receptionist', 'Resepsionis', 'Receptionist'), ('therapist', 'Terapis', 'Therapist'),
               ('finance', 'Keuangan', 'Finance'), ('marketing', 'Pemasaran', 'Marketing')) as t (key, id, en);
  insert into public.role_permissions (organization_id, role_id, permission_key)
  select v_org, r.id, p.key from public.roles r cross join public.permissions p
  where r.organization_id = v_org and (
    r.template_key in ('owner', 'admin') or p.key = 'members.read'
    or (r.template_key = 'manager' and p.key = 'members.manage'));

  insert into public.organization_members (organization_id, user_id) values (v_org, (select auth.uid())) returning id into v_member;
  insert into public.member_role_assignments (organization_id, member_id, role_id)
  select v_org, v_member, r.id from public.roles r where r.organization_id = v_org and r.template_key = 'owner';
  return v_org;
end $$;

-- One error for unknown, expired, used, revoked and wrong-person links, so a link reveals nothing.
create function app.accept_invitation(p_token_hash bytea) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v public.invitations; v_member uuid; v_status text;
begin
  select * into v from public.invitations where token_hash = p_token_hash for update;
  if v.id is null or v.accepted_at is not null or v.revoked_at is not null or v.expires_at <= now()
     or v.email is distinct from app.verified_email() then
    raise exception 'invitation not valid' using errcode = 'BC004';
  end if;
  select id, status into v_member, v_status from public.organization_members
   where organization_id = v.organization_id and user_id = (select auth.uid());
  -- An invitation is not a way around a suspension.
  if v_status = 'suspended' then raise exception 'invitation not valid' using errcode = 'BC004'; end if;
  if v_member is null then
    insert into public.organization_members (organization_id, user_id)
    values (v.organization_id, (select auth.uid())) returning id into v_member;
  end if;
  insert into public.member_role_assignments (organization_id, member_id, role_id, branch_id)
  values (v.organization_id, v_member, v.role_id, v.branch_id) on conflict do nothing;
  update public.invitations set accepted_at = now() where id = v.id;
  return v.organization_id;
end $$;

grant execute on function app.create_organization(text, text, text, text, text, text, text),
  app.accept_invitation(bytea) to authenticated;
