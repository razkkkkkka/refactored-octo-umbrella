-- SPIKE: tenancy, branch-scoped roles, set-based RLS. Patterns to carry into Phase 1 migrations.
create schema app;
grant usage on schema app to authenticated, app_worker;

create table organizations (id uuid primary key default gen_random_uuid(), name text not null);
create table branches (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations,
  name text not null,
  unique (organization_id, id)
);
create table roles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations,
  key text not null,
  unique (organization_id, id), unique (organization_id, key)
);
create table role_permissions (
  organization_id uuid not null, role_id uuid not null, permission_key text not null,
  primary key (role_id, permission_key),
  foreign key (organization_id, role_id) references roles (organization_id, id) on delete cascade
);
create table organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations,
  user_id uuid not null,
  status text not null default 'active' check (status in ('active','suspended')),
  unique (organization_id, id), unique (organization_id, user_id)
);
create index on organization_members (user_id) where status = 'active';
-- branch_id null = the role applies to the whole organization
create table member_role_assignments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null, member_id uuid not null, role_id uuid not null, branch_id uuid,
  foreign key (organization_id, member_id) references organization_members (organization_id, id) on delete cascade,
  foreign key (organization_id, role_id)   references roles (organization_id, id) on delete cascade,
  foreign key (organization_id, branch_id) references branches (organization_id, id) on delete cascade,
  unique nulls not distinct (member_id, role_id, branch_id)
);

-- Organizations where the caller holds a permission organization-wide.
create function app.orgs_with(p text) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select distinct a.organization_id
  from public.organization_members m
  join public.member_role_assignments a on a.member_id = m.id
  join public.role_permissions rp on rp.role_id = a.role_id
  where m.user_id = (select auth.uid()) and m.status = 'active'
    and a.branch_id is null and rp.permission_key = p
$$;
-- Branches where the caller holds a permission; organization-wide grants expand to every branch.
create function app.branches_with(p text) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select distinct b.id
  from public.organization_members m
  join public.member_role_assignments a on a.member_id = m.id
  join public.role_permissions rp on rp.role_id = a.role_id
  join public.branches b on b.organization_id = a.organization_id
       and (a.branch_id is null or b.id = a.branch_id)
  where m.user_id = (select auth.uid()) and m.status = 'active' and rp.permission_key = p
$$;
create function app.worker_org() returns uuid language sql stable as
  $$ select nullif(current_setting('app.organization_id', true), '')::uuid $$;
revoke all on function app.orgs_with(text), app.branches_with(text) from public;
grant execute on function app.orgs_with(text), app.branches_with(text) to authenticated;

-- A representative branch-owned table.
create table visits (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null, branch_id uuid not null, label text,
  foreign key (organization_id, branch_id) references branches (organization_id, id)
);
create index on visits (branch_id);
alter table visits enable row level security; alter table visits force row level security;
create policy visits_read on visits for select to authenticated
  using (branch_id in (select app.branches_with('visits.read')));
create policy visits_insert on visits for insert to authenticated
  with check (branch_id in (select app.branches_with('visits.write')));
create policy visits_update on visits for update to authenticated
  using (branch_id in (select app.branches_with('visits.write')))
  with check (branch_id in (select app.branches_with('visits.write')));
create policy visits_worker on visits for all to app_worker
  using (organization_id = (select app.worker_org()))
  with check (organization_id = (select app.worker_org()));
grant select, insert, update, delete on visits to authenticated, app_worker;
