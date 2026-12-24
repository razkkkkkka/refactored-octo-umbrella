\set ON_ERROR_STOP on
create function pg_temp.ok(c boolean, msg text) returns text language plpgsql as
$$ begin if c is not true then raise exception 'FAIL: %', msg; end if; return 'ok - ' || msg; end $$;
create function pg_temp.fails(q text, state text, msg text) returns text language plpgsql as
$$ declare got text; begin
  begin execute q; exception when others then got := sqlstate; end;
  if got is distinct from state then raise exception 'FAIL: % (wanted %, got %)', msg, state, coalesce(got,'success'); end if;
  return 'ok - ' || msg; end $$;
\set A '00000000-0000-0000-0000-00000000000a'
\set B '00000000-0000-0000-0000-00000000000b'
\set A1 '00000000-0000-0000-0000-0000000000a1'
\set A2 '00000000-0000-0000-0000-0000000000a2'
\set B1 '00000000-0000-0000-0000-0000000000b1'
\set owner '00000000-0000-0000-0000-000000000001'
\set desk '00000000-0000-0000-0000-000000000002'
\set bob '00000000-0000-0000-0000-000000000003'
insert into organizations values (:'A','Clinic A'),(:'B','Clinic B');
insert into branches(id,organization_id,name) values (:'A1',:'A','A1'),(:'A2',:'A','A2'),(:'B1',:'B','B1');
insert into roles(organization_id,key) values (:'A','owner'),(:'A','desk'),(:'B','owner');
insert into role_permissions select organization_id,id,p from roles, unnest(array['visits.read','visits.write']) p;
insert into organization_members(organization_id,user_id) values (:'A',:'owner'),(:'A',:'desk'),(:'B',:'bob');
insert into member_role_assignments(organization_id,member_id,role_id,branch_id)
select m.organization_id,m.id,r.id, case when r.key='desk' then :'A1'::uuid end
from organization_members m join roles r on r.organization_id=m.organization_id
where (m.user_id=:'owner' and r.key='owner') or (m.user_id=:'desk' and r.key='desk') or (m.user_id=:'bob');
insert into visits(organization_id,branch_id,label) values (:'A',:'A1','a1'),(:'A',:'A2','a2'),(:'B',:'B1','b1');

select pg_temp.fails(format('insert into visits(organization_id,branch_id) values (%L,%L)',:'A',:'B1'),'23503','composite FK refuses a row in org A pointing at a branch of org B');
select pg_temp.fails(format('insert into member_role_assignments(organization_id,member_id,role_id) select %L, m.id, r.id from organization_members m, roles r where m.user_id=%L and r.organization_id=%L',:'A',:'desk',:'B'),'23503','a role of org B cannot be assigned in org A');

set role authenticated;
select pg_temp.ok((select count(*) from visits)=0,'no session sees nothing');
select set_config('request.jwt.claim.sub',:'owner',false) \g /dev/null
select pg_temp.ok((select array_agg(label order by label) from visits)='{a1,a2}','owner of A sees both A branches and nothing of B');
select set_config('request.jwt.claim.sub',:'bob',false) \g /dev/null
select pg_temp.ok((select array_agg(label) from visits)='{b1}','owner of B sees only B');
select set_config('request.jwt.claim.sub',:'desk',false) \g /dev/null
select pg_temp.ok((select array_agg(label) from visits)='{a1}','branch-scoped user sees only their branch');
select pg_temp.fails(format('insert into visits(organization_id,branch_id) values (%L,%L)',:'A',:'A2'),'42501','branch-scoped user cannot insert into a sibling branch');
select pg_temp.fails(format('update visits set branch_id=%L where label=''a1''',:'A2'),'42501','branch-scoped user cannot move a row to a sibling branch');
with u as (update visits set label='x' where label='b1' returning 1) select pg_temp.ok((select count(*) from u)=0,'cross-tenant update touches no rows');
reset role;
update organization_members set status='suspended' where user_id=:'desk';
set role authenticated;
select pg_temp.ok((select count(*) from visits)=0,'suspension takes effect on the next query, without a new token');
reset role; set role app_worker;
select pg_temp.ok((select count(*) from visits)=0,'worker without an organization context sees nothing');
begin; select set_config('app.organization_id',:'A',true) \g /dev/null
select pg_temp.ok((select array_agg(label order by label) from visits)='{a1,a2}','worker sees only the organization set for its transaction');
select pg_temp.fails(format('insert into visits(organization_id,branch_id) values (%L,%L)',:'B',:'B1'),'42501','worker cannot write to another organization');
commit;
select pg_temp.ok((select count(*) from visits)=0,'worker context does not leak past its transaction');
reset role;


-- The clinic app's login role has no access of its own; it must switch role inside a transaction.
set session authorization clinic_app;
select pg_temp.fails('select * from visits','42501','clinic_app login role alone cannot read tenant tables');
begin; set local role authenticated; select set_config('request.jwt.claim.sub',:'bob',true) \g /dev/null
select pg_temp.ok((select array_agg(label) from visits)='{b1}','clinic_app inside a user transaction sees only that user''s tenant');
commit;
select pg_temp.fails('select * from visits','42501','role and identity are gone once the transaction ends');
reset session authorization; set role platform_app;
select pg_temp.fails('select * from visits','42501','the Super Admin role has no grant on tenant records');
reset role;

\set R1 '00000000-0000-0000-0000-0000000000c1'
\set R2 '00000000-0000-0000-0000-0000000000c2'
insert into bookable_resources(id,organization_id,branch_id,kind) values (:'R1',:'A',null,'practitioner'),(:'R2',:'A',:'A1','room');
create function pg_temp.book(b uuid, r uuid[], h1 int, h2 int, src text default 'appointment', hold interval default null) returns void language sql as
$$ select app.allocate(b, r, tstzrange('2027-01-04 00:00+00'::timestamptz + h1*interval '30 min','2027-01-04 00:00+00'::timestamptz + h2*interval '30 min'), gen_random_uuid(), src, hold) $$;
set role authenticated; select set_config('request.jwt.claim.sub',:'owner',false) \g /dev/null
select pg_temp.book(:'A1',array[:'R1',:'R2']::uuid[],18,20) \g /dev/null
select pg_temp.fails(format('select pg_temp.book(%L,array[%L]::uuid[],19,21)',:'A1',:'R1'),'23P01','overlapping booking is refused by the database');
select pg_temp.fails(format('select pg_temp.book(%L,array[%L]::uuid[],19,21)',:'A2',:'R1'),'23P01','a practitioner busy at one branch cannot be booked at another');
select pg_temp.fails(format('select pg_temp.book(%L,array[%L]::uuid[],30,31)',:'A2',:'R2'),'23503','a room cannot be booked from a branch it is not in');
select pg_temp.book(:'A1',array[:'R1']::uuid[],20,22) \g /dev/null
select pg_temp.ok(true,'back-to-back booking is allowed');
select pg_temp.book(:'A2',array[:'R1']::uuid[],24,26,'hold','10 minutes') \g /dev/null
select pg_temp.fails(format('select pg_temp.book(%L,array[%L]::uuid[],24,26)',:'A1',:'R1'),'23P01','a live hold blocks the slot');
select pg_temp.fails(format('insert into resource_allocations(organization_id,branch_id,resource_id,booking_ref,source,during) values (%L,%L,%L,gen_random_uuid(),''block'',''[2027-01-05,2027-01-06)'')',:'A',:'A1',:'R1'),'42501','allocations cannot be written around the booking function');
select set_config('request.jwt.claim.sub',:'bob',false) \g /dev/null
select pg_temp.fails(format('select pg_temp.book(%L,array[%L]::uuid[],40,41)',:'A1',:'R1'),'42501','a user of org B cannot book into org A');
reset role;
update resource_allocations set hold_expires_at=clock_timestamp()-interval '1 second' where source='hold';
set role authenticated; select set_config('request.jwt.claim.sub',:'owner',false) \g /dev/null
select pg_temp.book(:'A1',array[:'R1']::uuid[],24,26) \g /dev/null
select pg_temp.ok(true,'an expired hold from another branch no longer blocks the slot');
