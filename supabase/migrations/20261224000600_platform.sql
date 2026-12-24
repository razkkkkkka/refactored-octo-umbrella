-- Super Admin is a mode of the same application (ADR-4) with its own database role.
-- platform_app has no grant on clinic tables: it sees organizations through the view below and nothing inside them.
create schema platform;
grant usage on schema platform to platform_app;

create table platform.staff (
  user_id uuid primary key references public.profiles (id) on delete restrict,
  status text not null default 'active' check (status in ('active', 'suspended')),
  created_at timestamptz not null default now()
);
alter table platform.staff enable row level security;

-- Platform mode always needs the second factor.
create function app.is_platform_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select app.aal() = 'aal2'
     and exists (select from platform.staff s where s.user_id = (select auth.uid()) and s.status = 'active')
$$;
-- Lets the interface offer the mode switch, and ask for the second factor, before it is granted.
create function app.can_enter_platform_mode() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select from platform.staff s where s.user_id = (select auth.uid()) and s.status = 'active') $$;
grant execute on function app.is_platform_staff(), app.aal() to platform_app;
grant execute on function app.can_enter_platform_mode() to authenticated;

create policy read on platform.staff for select to platform_app using ((select app.is_platform_staff()));
grant select on platform.staff to platform_app;

-- Totals only: no names of people, no contact details, no clinic records.
create view platform.organization_overview with (security_barrier) as
select o.id, o.name, o.slug, o.status, o.created_at,
       (select count(*)::int from public.branches b where b.organization_id = o.id and b.archived_at is null) as active_branches,
       (select count(*)::int from public.organization_members m where m.organization_id = o.id and m.status = 'active') as active_members
from public.organizations o
where (select app.is_platform_staff());
grant select on platform.organization_overview to platform_app;
