-- SPIKE: one allocations table shared by holds, appointments and blocks; Postgres refuses overlaps.
-- branch_id null = usable at any branch of the organization (practitioners who work in several branches).
create table bookable_resources (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations, branch_id uuid,
  kind text not null check (kind in ('practitioner','room','equipment')),
  check (kind = 'practitioner' or branch_id is not null),
  unique (organization_id, id),
  foreign key (organization_id, branch_id) references branches (organization_id, id)
);
create table resource_allocations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null, branch_id uuid not null, resource_id uuid not null,
  booking_ref uuid not null,
  source text not null check (source in ('hold','appointment','block')),
  during tstzrange not null check (not isempty(during) and lower_inc(during) and not upper_inc(during)
                                   and not lower_inf(during) and not upper_inf(during)),
  hold_expires_at timestamptz,
  released_at timestamptz,
  check ((source = 'hold') = (hold_expires_at is not null)),
  foreign key (organization_id, branch_id)   references branches (organization_id, id),
  foreign key (organization_id, resource_id) references bookable_resources (organization_id, id),
  constraint no_double_booking exclude using gist (resource_id with =, during with &&) where (released_at is null)
);
alter table bookable_resources enable row level security;
alter table resource_allocations enable row level security;
create policy allocations_read on resource_allocations for select to authenticated
  using (branch_id in (select app.branches_with('visits.read')));
grant select on resource_allocations to authenticated;   -- no direct writes: app.allocate is the only way in

-- SECURITY DEFINER because it must see allocations made at other branches; it therefore authorizes the caller itself.
create function app.allocate(p_branch uuid, p_resources uuid[], p_during tstzrange,
                             p_ref uuid, p_source text, p_hold interval default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_org uuid; v_found int;
begin
  select b.organization_id into v_org from public.branches b
   where b.id = p_branch and (b.id in (select app.branches_with('visits.write')) or b.organization_id = app.worker_org());
  if v_org is null then raise exception 'not allowed to book at this branch' using errcode = '42501'; end if;

  -- Lock resources in a fixed order so bookings that share several resources queue instead of deadlocking.
  perform 1 from public.bookable_resources r
   where r.organization_id = v_org and r.id = any (p_resources)
     and (r.branch_id is null or r.branch_id = p_branch)
   order by r.id for update;
  get diagnostics v_found = row_count;
  if v_found = 0 or v_found <> cardinality(p_resources) then
    raise exception 'unknown resource for this branch' using errcode = '23503'; end if;

  -- now() cannot appear in the constraint, so lapsed holds are released here, under the lock.
  update public.resource_allocations set released_at = clock_timestamp()
   where resource_id = any (p_resources) and released_at is null
     and source = 'hold' and hold_expires_at <= clock_timestamp() and during && p_during;
  insert into public.resource_allocations (organization_id, branch_id, resource_id, booking_ref, source, during, hold_expires_at)
  select v_org, p_branch, r, p_ref, p_source, p_during, clock_timestamp() + p_hold from unnest(p_resources) r;
end $$;
revoke all on function app.allocate from public;
grant execute on function app.allocate to authenticated, app_worker;
