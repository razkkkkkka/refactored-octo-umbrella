-- Permission helpers. SECURITY DEFINER so they can read the membership tables without RLS recursion.
-- They return sets, which Postgres evaluates once per query rather than once per row.

create function app.aal() returns text language sql stable set search_path = '' as
$$ select coalesce(auth.jwt() ->> 'aal', 'aal1') $$;

-- Every organization the caller actively belongs to, before two-factor is considered.
-- Only good enough to show the organization's name and ask for the second factor.
create function app.my_orgs() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select m.organization_id from public.organization_members m
  where m.user_id = (select auth.uid()) and m.status = 'active'
$$;

-- True once the person has set up an authenticator app.
create function app.has_second_factor() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select from auth.mfa_factors f where f.user_id = (select auth.uid()) and f.status = 'verified') $$;

-- False as soon as a session is signed out anywhere. The token alone would keep working until it expires.
create function app.session_is_active(session uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (
  select from auth.sessions s
  where s.id = session and s.user_id = (select auth.uid()) and (s.not_after is null or s.not_after > now())) $$;

-- All permissions in force for the caller. The single definition of "is allowed".
create function app.my_grants()
returns table (organization_id uuid, branch_id uuid, permission_key text)
language sql stable security definer set search_path = '' as $$
  select a.organization_id, a.branch_id, rp.permission_key
  from public.organization_members m
  join public.organizations o on o.id = m.organization_id
  join public.member_role_assignments a on a.member_id = m.id
  join public.role_permissions rp on rp.role_id = a.role_id
  left join public.branches b on b.id = a.branch_id
  where m.user_id = (select auth.uid())
    and m.status = 'active'
    and o.status = 'active'
    -- A role limited to an archived branch rests until the branch is restored.
    and b.archived_at is null
    -- Needed if the clinic asks for it, or if the person set it up: a stolen password alone then opens nothing.
    and (app.aal() = 'aal2' or not (o.require_mfa or app.has_second_factor()))
$$;

create function app.orgs_with(p text) returns setof uuid
language sql stable security definer set search_path = '' as
$$ select distinct g.organization_id from app.my_grants() g where g.permission_key = p and g.branch_id is null $$;

create function app.orgs_with_any_scope(p text) returns setof uuid
language sql stable security definer set search_path = '' as
$$ select distinct g.organization_id from app.my_grants() g where g.permission_key = p $$;

-- Clinics where the caller is allowed anything at all.
create function app.orgs_with_access() returns setof uuid
language sql stable security definer set search_path = '' as
$$ select distinct g.organization_id from app.my_grants() g $$;

create function app.branches_with(p text) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select distinct b.id from app.my_grants() g
  join public.branches b on b.organization_id = g.organization_id and (g.branch_id is null or g.branch_id = b.id)
  where g.permission_key = p
$$;

create function app.is_owner(p_org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.organization_members m
    join public.member_role_assignments a on a.member_id = m.id and a.branch_id is null
    join public.roles r on r.id = a.role_id and r.template_key = 'owner'
    where m.organization_id = p_org and m.user_id = (select auth.uid()) and m.status = 'active')
$$;

-- May the caller hand out this role at this scope? Needs members.manage there, and every permission the role carries.
create function app.can_grant_role(p_org uuid, p_role uuid, p_branch uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  with held as (
    select g.permission_key from app.my_grants() g
    where g.organization_id = p_org and (g.branch_id is null or g.branch_id = p_branch))
  select exists (select from held where permission_key = 'members.manage')
    and exists (select from public.roles r where r.id = p_role and r.organization_id = p_org
                and (r.template_key is distinct from 'owner' or (app.is_owner(p_org) and p_branch is null)))
    and not exists (select from public.role_permissions rp
                    where rp.role_id = p_role and rp.permission_key not in (select permission_key from held))
$$;

create function app.is_self(p_member uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select from public.organization_members m where m.id = p_member and m.user_id = (select auth.uid())) $$;

-- Nobody changes a role they have themselves, also while it rests. An owner may: owners hold every permission anyway.
create function app.may_edit_role(p_role uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.roles r
    where r.id = p_role and r.template_key is distinct from 'owner'
      and (app.is_owner(r.organization_id) or not exists (
        select from public.member_role_assignments a
        join public.organization_members m on m.id = a.member_id
        where a.role_id = r.id and m.user_id = (select auth.uid()))))
$$;

create function app.member_is_owner(p_member uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from public.member_role_assignments a
    join public.roles r on r.id = a.role_id and r.template_key = 'owner' where a.member_id = p_member)
$$;

create function app.colleague_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select m.user_id from public.organization_members m
  where m.organization_id in (select app.orgs_with_any_scope('members.read'))
$$;

grant execute on function app.aal(), app.has_second_factor(), app.session_is_active(uuid), app.my_orgs(), app.my_grants(), app.orgs_with(text), app.orgs_with_any_scope(text),
  app.orgs_with_access(), app.may_edit_role(uuid), app.branches_with(text), app.is_owner(uuid), app.can_grant_role(uuid, uuid, uuid), app.is_self(uuid),
  app.member_is_owner(uuid), app.colleague_ids() to authenticated;

alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.branches enable row level security;
alter table public.organization_members enable row level security;
alter table public.permissions enable row level security;
alter table public.roles enable row level security;
alter table public.role_permissions enable row level security;
alter table public.member_role_assignments enable row level security;
alter table public.invitations enable row level security;
alter table public.audit_logs enable row level security;

-- Grants name columns, so identifiers, ownership and status fields cannot be changed by an ordinary update.
grant select on public.profiles, public.organizations, public.branches, public.organization_members, public.permissions,
  public.roles, public.role_permissions, public.member_role_assignments, public.audit_logs to authenticated;
grant update (full_name, avatar_path, locale) on public.profiles to authenticated;
grant update (name, default_currency, default_locale, require_mfa) on public.organizations to authenticated;
grant insert (organization_id, name, code, timezone, phone, address),
      update (name, code, timezone, phone, address, archived_at) on public.branches to authenticated;
grant update (status) on public.organization_members to authenticated;
grant insert (organization_id, name), update (name), delete on public.roles to authenticated;
grant insert (organization_id, role_id, permission_key), delete on public.role_permissions to authenticated;
grant insert (organization_id, member_id, role_id, branch_id), delete on public.member_role_assignments to authenticated;
-- token_hash can be written but never read back.
grant select (id, organization_id, email, role_id, branch_id, invited_by, expires_at, accepted_at, revoked_at, created_at, updated_at),
      insert (organization_id, email, token_hash, role_id, branch_id, invited_by),
      update (revoked_at) on public.invitations to authenticated;

create policy read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or id in (select app.colleague_ids()));
create policy edit_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy read on public.organizations for select to authenticated using (id in (select app.my_orgs()));
-- Requiring two-factor needs a two-factor session, so nobody can lock themselves out by switching it on.
create policy edit on public.organizations for update to authenticated
  using (id in (select app.orgs_with('organization.manage')))
  with check (id in (select app.orgs_with('organization.manage')) and (not require_mfa or app.aal() = 'aal2'));

-- Everyone in a clinic can see that its branches exist; what happens inside a branch is protected on those tables.
create policy read on public.branches for select to authenticated
  using (organization_id in (select app.orgs_with_access()));
create policy add on public.branches for insert to authenticated
  with check (organization_id in (select app.orgs_with('branches.manage')));
create policy edit on public.branches for update to authenticated
  using (organization_id in (select app.orgs_with('branches.manage')))
  with check (organization_id in (select app.orgs_with('branches.manage')));

create policy read on public.organization_members for select to authenticated
  using (user_id = (select auth.uid()) or organization_id in (select app.orgs_with_any_scope('members.read')));
-- Suspension affects every branch, so it needs the permission for the whole organization.
create policy set_status on public.organization_members for update to authenticated
  using (organization_id in (select app.orgs_with('members.manage')) and user_id <> (select auth.uid())
         and (not app.member_is_owner(id) or app.is_owner(organization_id)))
  with check (organization_id in (select app.orgs_with('members.manage')));

create policy read on public.permissions for select to authenticated using (true);

-- Names only. Everyone sees what their own role is called.
create policy read on public.roles for select to authenticated
  using (organization_id in (select app.orgs_with_access()));
create policy add on public.roles for insert to authenticated
  with check (organization_id in (select app.orgs_with('roles.manage')));
create policy edit on public.roles for update to authenticated
  using (organization_id in (select app.orgs_with('roles.manage')) and app.may_edit_role(id))
  with check (organization_id in (select app.orgs_with('roles.manage')));
create policy remove on public.roles for delete to authenticated
  using (organization_id in (select app.orgs_with('roles.manage')) and template_key is null);

create policy read on public.role_permissions for select to authenticated
  using (organization_id in (select app.orgs_with_any_scope('members.read')));
-- Nobody can put a permission into a role, or take one out, that they do not hold across the organization themselves.
create policy add on public.role_permissions for insert to authenticated
  with check (organization_id in (select app.orgs_with('roles.manage'))
              and organization_id in (select app.orgs_with(permission_key)) and app.may_edit_role(role_id));
create policy remove on public.role_permissions for delete to authenticated
  using (organization_id in (select app.orgs_with('roles.manage'))
         and organization_id in (select app.orgs_with(permission_key)) and app.may_edit_role(role_id));

create policy read on public.member_role_assignments for select to authenticated
  using (app.is_self(member_id) or organization_id in (select app.orgs_with_any_scope('members.read')));
create policy add on public.member_role_assignments for insert to authenticated
  with check (not app.is_self(member_id) and app.can_grant_role(organization_id, role_id, branch_id));
create policy remove on public.member_role_assignments for delete to authenticated
  using (not app.is_self(member_id) and app.can_grant_role(organization_id, role_id, branch_id));

create policy read on public.invitations for select to authenticated
  using (organization_id in (select app.orgs_with('members.manage')) or branch_id in (select app.branches_with('members.manage')));
create policy add on public.invitations for insert to authenticated
  with check (invited_by = (select auth.uid()) and app.can_grant_role(organization_id, role_id, branch_id));
create policy revoke on public.invitations for update to authenticated
  using (accepted_at is null and app.can_grant_role(organization_id, role_id, branch_id))
  with check (app.can_grant_role(organization_id, role_id, branch_id));

create policy read on public.audit_logs for select to authenticated
  using (organization_id in (select app.orgs_with('audit.read')));
