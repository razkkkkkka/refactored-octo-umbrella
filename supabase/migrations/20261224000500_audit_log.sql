-- Writes the audit entry in the same transaction as the change.
-- Trigger arguments name personal columns: the log records that they changed, never their content.
create function app.audit() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) else '{}' end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) else '{}' end;
  r jsonb := case when tg_op = 'DELETE' then o else n end;
  c jsonb;
  v_org uuid := case when tg_table_name = 'organizations' then r ->> 'id' else r ->> 'organization_id' end;
  v_actor uuid := (select auth.uid());
begin
  select coalesce(jsonb_object_agg(k, case when k = any (tg_argv) then '"[personal]"'::jsonb
                                           else jsonb_build_object('from', o -> k, 'to', n -> k) end), '{}')
    into c
    from jsonb_object_keys(o || n) k
   where o -> k is distinct from n -> k
     and k not in ('id', 'organization_id', 'created_at', 'updated_at', 'token_hash');
  if tg_op = 'UPDATE' and c = '{}' then return null; end if;

  insert into public.audit_logs (organization_id, branch_id, actor_type, actor_id, action, entity_type, entity_id, changes, request_id)
  values (v_org,
          case when tg_table_name = 'branches' then (r ->> 'id')::uuid else (r ->> 'branch_id')::uuid end,
          case when session_user = 'platform_app' then 'platform' when v_actor is null then 'system' else 'user' end,
          v_actor, tg_table_name || '.' || lower(tg_op), tg_table_name,
          coalesce(r ->> 'id', r ->> 'role_id')::uuid, c, nullif(current_setting('app.request_id', true), ''));
  return null;
end $$;

create trigger audit after insert or update or delete on public.organizations for each row execute function app.audit();
create trigger audit after insert or update or delete on public.branches for each row execute function app.audit('phone', 'address');
create trigger audit after insert or update or delete on public.organization_members for each row execute function app.audit();
create trigger audit after insert or update or delete on public.roles for each row execute function app.audit();
create trigger audit after insert or update or delete on public.role_permissions for each row execute function app.audit();
create trigger audit after insert or update or delete on public.member_role_assignments for each row execute function app.audit();
create trigger audit after insert or update or delete on public.invitations for each row execute function app.audit('email');

-- No role we use has update or delete. This also stops a mistake made with the database owner's account.
create function app.audit_is_append_only() returns trigger language plpgsql set search_path = '' as
$$ begin raise exception 'audit log entries cannot be changed' using errcode = '42501'; end $$;
create trigger append_only before update or delete on public.audit_logs for each row execute function app.audit_is_append_only();
create trigger append_only_truncate before truncate on public.audit_logs for each statement execute function app.audit_is_append_only();
