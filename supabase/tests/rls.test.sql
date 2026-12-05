-- Row Level Security checks. Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

-- Two companies. A: admin, checker, worker (with account). B: admin and a worker.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin-a@example.com'),
  ('00000000-0000-0000-0000-0000000000a2', 'checker-a@example.com'),
  ('00000000-0000-0000-0000-0000000000a3', 'worker-a@example.com'),
  ('00000000-0000-0000-0000-0000000000b1', 'admin-b@example.com');
select set_config('passwerk.seeding', 'on', true);
insert into public.organisations (id, name) values
  ('10000000-0000-0000-0000-00000000000a', 'Company A'), ('10000000-0000-0000-0000-00000000000b', 'Company B');
insert into public.memberships (user_id, organisation_id, role) values
  ('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'admin'),
  ('00000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', 'checker'),
  ('00000000-0000-0000-0000-0000000000a3', '10000000-0000-0000-0000-00000000000a', 'worker'),
  ('00000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', 'admin');
insert into public.worker_profiles (id, organisation_id, user_id, full_name) values
  ('20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a3', 'Worker A'),
  ('20000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', null, 'Other worker A'),
  ('20000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000b', null, 'Worker B');
insert into public.credential_types (id, organisation_id, name) values
  ('30000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', 'Induction');
insert into public.credentials (organisation_id, worker_id, credential_type_id, issued_on, status) values
  ('10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-0000000000a2', '30000000-0000-0000-0000-00000000000a', current_date, 'approved');
insert into public.cards (id, organisation_id, worker_id, id_number, valid_until) values
  ('40000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000a', 'PW-AAAA-AAA1', current_date + 365),
  ('40000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-0000000000a2', 'PW-AAAA-AAA2', current_date + 365),
  ('40000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000b', '20000000-0000-0000-0000-00000000000b', 'PW-BBBB-BBB1', current_date + 365);
insert into public.card_tokens (card_id, organisation_id, token) values
  ('40000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', 'tokenAtokenAtokenAtok1'),
  ('40000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', 'tokenAtokenAtokenAtok2'),
  ('40000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000b', 'tokenBtokenBtokenBtok1');
select set_config('passwerk.seeding', 'off', true);

create function pg_temp.act_as(uid text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

-- Not signed in: nothing.
set local role anon;
select is_empty('select 1 from public.worker_profiles', 'anon sees no worker profiles');
select is_empty('select 1 from public.card_tokens', 'anon sees no card tokens');
select is_empty('select 1 from public.organisations', 'anon sees no companies');

-- Admin A: own company only.
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a1');
select is((select count(*)::int from public.worker_profiles), 2, 'admin A sees the two workers of A');
select is((select count(*)::int from public.card_tokens), 2, 'admin A sees the tokens of A only');
select is((select count(*)::int from public.organisations), 1, 'admin A sees only company A');
with u as (update public.organisations set name = 'Hijacked' where id = '10000000-0000-0000-0000-00000000000b' returning 1)
select is((select count(*)::int from u), 0, 'admin A cannot rename company B');

-- Checker A: no certificates, profiles or tokens.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a2');
select is_empty('select 1 from public.credentials', 'checker sees no certificates');
select is_empty('select 1 from public.worker_profiles', 'checker sees no worker profiles');
select is_empty('select 1 from public.card_tokens', 'checker sees no card tokens');

-- Worker A: themself, their own card token, not colleagues.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a3');
select results_eq('select full_name from public.worker_profiles', $$values ('Worker A'::text)$$, 'worker sees only their own profile');
select results_eq('select token from public.card_tokens', $$values ('tokenAtokenAtokenAtok1'::text)$$, 'worker sees only their own token');
select is_empty('select 1 from public.credentials where worker_id <> public.my_worker_id()', 'worker sees no colleague certificates');
insert into public.credentials (organisation_id, worker_id, credential_type_id, issued_on, status)
values ('10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-00000000000a', current_date, 'approved');
select is((select status::text from public.credentials where worker_id = '20000000-0000-0000-0000-00000000000a'), 'pending', 'a worker cannot approve their own upload');
select throws_ok(
  $$insert into public.memberships (user_id, organisation_id, role) values ('00000000-0000-0000-0000-0000000000a3', '10000000-0000-0000-0000-00000000000b', 'admin')$$,
  '42501', null, 'a worker cannot make themself admin of another company');

-- Admin B: nothing of A.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000b1');
select is((select count(*)::int from public.credentials), 0, 'admin B sees no certificates of A');

select * from finish();
rollback;
