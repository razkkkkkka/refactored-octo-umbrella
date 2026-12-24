create function app.touch_updated_at() returns trigger language plpgsql set search_path = '' as
$$ begin new.updated_at := now(); return new; end $$;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (length(full_name) <= 120),
  avatar_path text,
  locale text not null default 'id' check (locale in ('id', 'en')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 2 and 120),
  slug text not null unique check (
    slug ~ '^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$' and slug !~ '--'
    -- First path segments the application uses itself.
    and slug not in ('api', 'app', 'admin', 'platform', 'auth', 'sign-in', 'sign-up', 'login', 'logout',
                     'invite', 'invitations', 'onboarding', 'dev', 'two-factor', 'forgot-password', 'reset-password', 'account', 'settings', 'help', 'support', 'static', 'www')),
  status text not null default 'active' check (status in ('active', 'suspended', 'closed')),
  default_currency char(3) not null default 'IDR' check (default_currency ~ '^[A-Z]{3}$'),
  default_locale text not null default 'id' check (default_locale in ('id', 'en')),
  require_mfa boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.branches (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  name text not null check (length(btrim(name)) between 1 and 120),
  code text not null check (code ~ '^[A-Z0-9]{2,8}$'),
  timezone text not null,
  phone text check (phone ~ '^\+[1-9][0-9]{6,14}$'),
  address text check (length(address) <= 500),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, code)
);

create table public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  user_id uuid not null references public.profiles (id) on delete restrict,
  status text not null default 'active' check (status in ('active', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, user_id)
);
create index organization_members_user_id_idx on public.organization_members (user_id);

-- The catalogue of things a role can allow. Changed by migrations only.
create table public.permissions (
  key text primary key check (key ~ '^[a-z_]+\.[a-z_]+$'),
  description text not null
);

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  -- Set for the roles every clinic starts with; null for roles a clinic adds.
  template_key text,
  name text not null check (length(btrim(name)) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, template_key)
);
create unique index roles_organization_name_idx on public.roles (organization_id, lower(name));

create table public.role_permissions (
  organization_id uuid not null,
  role_id uuid not null,
  permission_key text not null references public.permissions (key),
  primary key (role_id, permission_key),
  foreign key (organization_id, role_id) references public.roles (organization_id, id) on delete cascade
);
create index role_permissions_org_role_idx on public.role_permissions (organization_id, role_id);
create index role_permissions_permission_idx on public.role_permissions (permission_key);

create table public.member_role_assignments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  member_id uuid not null,
  role_id uuid not null,
  branch_id uuid,  -- null: the whole organization
  created_at timestamptz not null default now(),
  foreign key (organization_id, member_id) references public.organization_members (organization_id, id),
  foreign key (organization_id, role_id) references public.roles (organization_id, id),
  foreign key (organization_id, branch_id) references public.branches (organization_id, id),
  unique nulls not distinct (member_id, role_id, branch_id)
);
create index member_role_assignments_org_member_idx on public.member_role_assignments (organization_id, member_id);
create index member_role_assignments_org_role_idx on public.member_role_assignments (organization_id, role_id);
create index member_role_assignments_org_branch_idx on public.member_role_assignments (organization_id, branch_id);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  email text not null check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  -- SHA-256 of the token in the emailed link. The token itself is never stored.
  token_hash bytea not null unique check (length(token_hash) = 32),
  role_id uuid,  -- null: the role was deleted after this invitation had ended
  branch_id uuid,
  invited_by uuid not null references public.profiles (id),
  expires_at timestamptz not null default now() + interval '7 days'
    check (expires_at <= created_at + interval '7 days'),
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- An invitation that can still be accepted always has a role.
  check (role_id is not null or accepted_at is not null or revoked_at is not null),
  foreign key (organization_id, role_id) references public.roles (organization_id, id) on delete set null (role_id),
  foreign key (organization_id, branch_id) references public.branches (organization_id, id)
);
create unique index invitations_one_open_idx on public.invitations (organization_id, email)
  where accepted_at is null and revoked_at is null;
create index invitations_org_role_idx on public.invitations (organization_id, role_id);
create index invitations_org_branch_idx on public.invitations (organization_id, branch_id);
create index invitations_invited_by_idx on public.invitations (invited_by);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations (id),
  branch_id uuid,
  occurred_at timestamptz not null default now(),
  actor_type text not null check (actor_type in ('user', 'ai', 'system', 'platform')),
  actor_id uuid,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  changes jsonb not null default '{}',
  request_id text,
  foreign key (organization_id, branch_id) references public.branches (organization_id, id)
);
create index audit_logs_org_time_idx on public.audit_logs (organization_id, occurred_at desc, id desc);
create index audit_logs_org_branch_idx on public.audit_logs (organization_id, branch_id);

create trigger touch before update on public.profiles for each row execute function app.touch_updated_at();
create trigger touch before update on public.organizations for each row execute function app.touch_updated_at();
create trigger touch before update on public.branches for each row execute function app.touch_updated_at();
create trigger touch before update on public.organization_members for each row execute function app.touch_updated_at();
create trigger touch before update on public.roles for each row execute function app.touch_updated_at();
create trigger touch before update on public.invitations for each row execute function app.touch_updated_at();

insert into public.permissions (key, description) values
  ('organization.manage', 'Change clinic details and security settings'),
  ('branches.manage', 'Add, edit and archive branches'),
  ('members.read', 'See the team'),
  ('members.manage', 'Invite, suspend and assign roles to team members'),
  ('roles.manage', 'Create roles and choose what they allow'),
  ('audit.read', 'See the activity log');
