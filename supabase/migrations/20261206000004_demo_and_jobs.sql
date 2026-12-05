-- Demo sandboxes, scheduled jobs (reminders, retention purge, sandbox purge) and a permanent
-- showcase card for the README QR code. All demo content is fictional.

-- Triggers skip their worker-facing guards while a sandbox is being seeded.
create or replace function public.credentials_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('passwerk.seeding', true) = 'on' then return new; end if;
  if tg_op = 'INSERT' then
    if auth.uid() is not null and not public.has_role(new.organisation_id, 'admin', 'manager') then
      new.status := 'pending'; new.reviewer_id := null; new.reviewed_at := null; new.reason := null;
    end if;
  elsif new.status is distinct from old.status then
    new.reviewer_id := auth.uid();
    new.reviewed_at := now();
    if new.status <> 'rejected' then new.reason := null; end if;
  end if;
  return new;
end $$;

create or replace function public.audit_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r jsonb := to_jsonb(coalesce(new, old));
  diff jsonb;
begin
  if current_setting('passwerk.seeding', true) = 'on' then return coalesce(new, old); end if;
  if tg_op = 'UPDATE' then
    select coalesce(jsonb_object_agg(key, value), '{}') into diff
    from jsonb_each(to_jsonb(new)) where to_jsonb(old) -> key is distinct from value;
    if diff = '{}' then return new; end if;
  else
    diff := r - 'token';
  end if;
  insert into public.audit_log (organisation_id, actor_id, action, target_type, target_id, details)
  values (
    case when tg_table_name = 'organisations' then (r ->> 'id')::uuid else (r ->> 'organisation_id')::uuid end,
    auth.uid(), tg_table_name || '.' || lower(tg_op), tg_table_name,
    coalesce(r ->> 'id', r ->> 'card_id', r ->> 'user_id'), diff
  );
  return coalesce(new, old);
end $$;

-- Each demo visitor (anonymous sign-in) gets their own copy of a small fictional company,
-- so nobody can break the demo for the next person. Purged after 24 hours.
create function public.create_demo_sandbox(p_role public.member_role) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  d constant date := current_date;
  org uuid; site uuid[]; trade uuid[]; ct uuid[];
  wid uuid; cid uuid; i int; day int; k int;
  w record; req record;
  people constant jsonb := '[
    {"n":"Anna Kowalska","t":2,"e":"Kowalski Rusztowania (demo)","y":"contractor","s":"clear"},
    {"n":"Jonas Weber","t":1,"e":"Nordwerk Construction (demo)","y":"employee","s":"expiring_first_aid"},
    {"n":"Lucía Martín","t":3,"e":"Soldaduras Martín (demo)","y":"contractor","s":"expired_hot_work"},
    {"n":"Marco Bianchi","t":4,"e":"Nordwerk Construction (demo)","y":"visitor","s":"clear"},
    {"n":"Élodie Laurent","t":1,"e":"Nordwerk Construction (demo)","y":"employee","s":"clear"},
    {"n":"Tomasz Nowak","t":2,"e":"Kowalski Rusztowania (demo)","y":"contractor","s":"missing_height"},
    {"n":"Sofia Rossi","t":3,"e":"Nordwerk Construction (demo)","y":"employee","s":"pending_hot_work"},
    {"n":"Lukas Becker","t":4,"e":"Becker Bau (demo)","y":"contractor","s":"suspended"},
    {"n":"Mia Schulz","t":1,"e":"Elektro Schulz (demo)","y":"contractor","s":"expiring_licence"},
    {"n":"Pablo García","t":2,"e":"Nordwerk Construction (demo)","y":"employee","s":"photo_pending"}
  ]';
begin
  perform public.ensure_no_membership();
  if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true then
    raise exception 'demo_only' using errcode = '42501';
  end if;
  if p_role not in ('admin', 'checker', 'worker') then raise exception 'invalid_role' using errcode = 'P0001'; end if;
  perform set_config('passwerk.seeding', 'on', true);

  insert into public.organisations (name, accent, lost_card_contact, join_code, is_sandbox)
  values ('Nordwerk Construction (demo)', '#2F5BFF', 'security@nordwerk.example', public.new_join_code(), true)
  returning id into org;

  with s as (
    insert into public.sites (organisation_id, name, address) values
      (org, 'Harbour Bridge', 'Kaiweg 4, Hamburg (demo)'),
      (org, 'Riverside Plant', 'Uferstraße 12, Köln (demo)'),
      (org, 'City Arena', 'Arenaplatz 1, München (demo)')
    returning id, name)
  select array_agg(id order by name) into site from s;  -- City Arena, Harbour Bridge, Riverside Plant

  with t as (
    insert into public.trades (organisation_id, name) values
      (org, 'Electrician'), (org, 'Scaffolder'), (org, 'Welder'), (org, 'General labour')
    returning id, name)
  select array_agg(id order by case name when 'Electrician' then 1 when 'Scaffolder' then 2 when 'Welder' then 3 else 4 end)
  into trade from t;

  with c as (
    insert into public.credential_types (organisation_id, name, category, validity_months, evidence_required) values
      (org, 'Site safety induction', 'Safety', 12, false),
      (org, 'First aid', 'Safety', 36, true),
      (org, 'Working at height', 'Training', 24, true),
      (org, 'Electrical licence', 'Licence', 60, true),
      (org, 'Hot work permit', 'Permit', 12, true)
    returning id, name)
  select array_agg(id order by case name when 'Site safety induction' then 1 when 'First aid' then 2
    when 'Working at height' then 3 when 'Electrical licence' then 4 else 5 end) into ct from c;

  -- Induction everywhere; first aid for everyone at Riverside Plant; trade-specific credentials everywhere.
  insert into public.requirements (organisation_id, site_id, trade_id, credential_type_id)
  select org, s, t, ct[1] from unnest(site) s, unnest(trade) t
  union all select org, site[3], t, ct[2] from unnest(trade) t
  union all select org, s, trade[2], ct[3] from unnest(site) s
  union all select org, s, trade[1], ct[4] from unnest(site) s
  union all select org, s, trade[3], ct[5] from unnest(site) s;

  i := 0;
  for w in select * from jsonb_to_recordset(people) as x(n text, t int, e text, y text, s text) loop
    i := i + 1;
    insert into public.worker_profiles (organisation_id, full_name, trade_id, employer, worker_type, photo_path, photo_status, locale)
    values (org, w.n, trade[w.t], w.e, w.y::public.worker_type, 'demo/portraits/p' || i || '.svg',
      case when w.s = 'photo_pending' then 'pending' else 'approved' end::public.review_status, 'en')
    returning id into wid;

    for req in select distinct credential_type_id from public.requirements where trade_id = trade[w.t] loop
      insert into public.credentials (organisation_id, worker_id, credential_type_id, issued_on, expires_on, file_path, status, reviewed_at)
      values (org, wid, req.credential_type_id, d - 200, d + 300 + i * 7, 'demo/certificate.svg', 'approved', now() - interval '190 days');
    end loop;

    case w.s
      when 'expiring_first_aid' then update public.credentials set expires_on = d + 12 where worker_id = wid and credential_type_id = ct[2];
      when 'expired_hot_work' then update public.credentials set expires_on = d - 5 where worker_id = wid and credential_type_id = ct[5];
      when 'missing_height' then delete from public.credentials where worker_id = wid and credential_type_id = ct[3];
      when 'pending_hot_work' then update public.credentials set status = 'pending', reviewed_at = null, issued_on = d - 3, expires_on = d + 360
        where worker_id = wid and credential_type_id = ct[5];
      when 'expiring_licence' then update public.credentials set expires_on = d + 25 where worker_id = wid and credential_type_id = ct[4];
      else null;
    end case;

    insert into public.cards (organisation_id, worker_id, id_number, status, valid_until, issued_at)
    values (org, wid, public.new_id_number(), case when w.s = 'suspended' then 'suspended' else 'active' end::public.card_status,
      d + 365, now() - interval '180 days')
    returning id into cid;
    insert into public.card_tokens (card_id, organisation_id, token) values (cid, org, public.new_token());

    -- A week of access log. Blocked and suspended workers show up as refusals.
    for day in 0..6 loop
      continue when (i + day) % 4 = 0;
      k := 1 + (i + day) % 3;
      if w.s in ('expired_hot_work', 'missing_height', 'suspended') then
        if day in (0, 2) then
          insert into public.access_events (organisation_id, site_id, worker_id, card_id, checker_name, direction, result, reasons, created_at)
          values (org, site[k], wid, cid, 'Gate team (demo)', 'in', case when w.s = 'suspended' then 'suspended' else 'blocked' end,
            case w.s
              when 'expired_hot_work' then jsonb_build_array(jsonb_build_object('code', 'expired', 'credential', 'Hot work permit', 'date', d - 5))
              when 'missing_height' then jsonb_build_array(jsonb_build_object('code', 'missing', 'credential', 'Working at height'))
              else '[{"code":"card_suspended"}]'::jsonb end,
            (d - day) + time '07:00' + make_interval(mins => (i * 7) % 50));
        end if;
        continue;
      end if;
      continue when w.s = 'pending_hot_work';
      insert into public.access_events (organisation_id, site_id, worker_id, card_id, checker_name, direction, result, reasons, created_at)
      values (org, site[k], wid, cid, 'Gate team (demo)', 'in', case when w.s like 'expiring%' then 'expiring' else 'clear' end, '[]',
        (d - day) + time '06:45' + make_interval(mins => (i * 11 + day * 5) % 70));
      if day > 0 then
        insert into public.access_events (organisation_id, site_id, worker_id, card_id, checker_name, direction, result, reasons, created_at)
        values (org, site[k], wid, cid, 'Gate team (demo)', 'out', case when w.s like 'expiring%' then 'expiring' else 'clear' end, '[]',
          (d - day) + time '16:00' + make_interval(mins => (i * 13 + day * 3) % 80));
      end if;
    end loop;

    if p_role = 'worker' and i = 1 then
      update public.worker_profiles set user_id = auth.uid() where id = wid;
    end if;
  end loop;

  insert into public.memberships (user_id, organisation_id, role, display_name) values (auth.uid(), org, p_role, 'Demo visitor');

  if p_role = 'admin' then
    insert into public.notifications (organisation_id, user_id, kind, payload)
    select org, auth.uid(), 'credential_expiring',
      jsonb_build_object('credential', ty.name, 'worker', wp.full_name, 'expires_on', c.expires_on, 'days', c.expires_on - d)
    from public.credentials c join public.worker_profiles wp on wp.id = c.worker_id join public.credential_types ty on ty.id = c.credential_type_id
    where c.organisation_id = org and c.expires_on between d and d + 30;
    insert into public.notifications (organisation_id, user_id, kind, payload)
    values (org, auth.uid(), 'reviews_pending', '{"count":2}');
  elsif p_role = 'worker' then
    insert into public.notifications (organisation_id, user_id, kind, payload)
    values (org, auth.uid(), 'card_issued', '{}');
  end if;

  perform set_config('passwerk.seeding', 'off', true);
  return org;
end $$;

-- Demo only: a few ID numbers the demo gate checker can try with manual lookup.
create function public.demo_id_numbers() returns setof text
language sql stable security definer set search_path = '' as $$
  select c.id_number from public.cards c join public.organisations o on o.id = c.organisation_id
  where o.id = public.my_org() and o.is_sandbox and c.status <> 'revoked' order by c.id_number limit 4
$$;

-- In-app reminders at 30 days, 7 days and on expiry (to the worker and to the company's admins
-- and managers). Bucketed, so a missed run catches up without sending duplicates.
create function public.send_expiry_reminders() returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  with due as (
    select c.id, c.organisation_id, c.expires_on, (c.expires_on - current_date) as days,
      case when c.expires_on <= current_date then 0 when c.expires_on - current_date <= 7 then 7 else 30 end as bucket,
      w.full_name, w.user_id as worker_user, ty.name as credential
    from public.credentials c
    join public.worker_profiles w on w.id = c.worker_id
    join public.credential_types ty on ty.id = c.credential_type_id
    join public.organisations o on o.id = c.organisation_id and not o.is_sandbox
    where c.status = 'approved' and c.expires_on - current_date between -1 and 30
  ), recipients as (
    select due.*, due.worker_user as recipient from due where due.worker_user is not null
    union
    select due.*, m.user_id from due join public.memberships m
      on m.organisation_id = due.organisation_id and m.role in ('admin', 'manager')
  )
  insert into public.notifications (organisation_id, user_id, kind, payload, dedupe_key)
  select organisation_id, recipient,
    case when bucket = 0 then 'credential_expired' else 'credential_expiring' end,
    jsonb_build_object('credential_id', id, 'credential', credential, 'worker', full_name, 'expires_on', expires_on, 'days', days),
    'exp:' || id || ':' || bucket
  from recipients
  on conflict (user_id, dedupe_key) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- Access-log retention (per company, default 12 months).
create function public.purge_access_log() returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  delete from public.access_events e using public.organisations o
  where o.id = e.organisation_id and e.created_at < now() - make_interval(months => o.retention_months);
  get diagnostics n = row_count;
  return n;
end $$;

create function public.purge_sandboxes() returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  delete from public.organisations where is_sandbox and created_at < now() - interval '24 hours';
  get diagnostics n = row_count;
  delete from auth.users where is_anonymous and created_at < now() - interval '24 hours';
  return n;
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.lookup_join_code(text), public.lookup_invite(text) to anon, authenticated;
grant execute on function
  public.my_org(), public.has_role(uuid, public.member_role[]), public.my_worker_id(),
  public.create_organisation(text), public.join_with_code(text, text, text), public.accept_invite(text, text, text),
  public.regenerate_join_code(), public.issue_card(uuid, date), public.set_card_status(uuid, public.card_status),
  public.reissue_card(uuid, date), public.export_my_data(), public.delete_my_account(),
  public.storage_can_read(text, text), public.storage_can_write(text, text), public.create_demo_sandbox(public.member_role), public.demo_id_numbers()
to authenticated;

create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('passwerk-reminders', '15 6 * * *', 'select public.send_expiry_reminders()');
select cron.schedule('passwerk-access-log-retention', '30 3 * * *', 'select public.purge_access_log()');
select cron.schedule('passwerk-sandbox-purge', '7 * * * *', 'select public.purge_sandboxes()');

-- Permanent showcase card behind the sample QR in the README. Fictional person, never expires.
do $$
declare org uuid; tr uuid; ty uuid; wid uuid; cid uuid;
begin
  perform set_config('passwerk.seeding', 'on', true);
  insert into public.organisations (name, accent, lost_card_contact)
  values ('Passwerk Showcase (demo)', '#2F5BFF', 'hello@passwerk.example') returning id into org;
  insert into public.sites (organisation_id, name) values (org, 'Showcase Site');
  insert into public.trades (organisation_id, name) values (org, 'Site engineer') returning id into tr;
  insert into public.credential_types (organisation_id, name, category, evidence_required)
  values (org, 'Site safety induction', 'Safety', false) returning id into ty;
  insert into public.requirements (organisation_id, site_id, trade_id, credential_type_id)
  select org, id, tr, ty from public.sites where organisation_id = org;
  insert into public.worker_profiles (organisation_id, full_name, trade_id, employer, worker_type, photo_path, photo_status)
  values (org, 'Alex Example', tr, 'Passwerk Showcase (demo)', 'employee', 'demo/portraits/p5.svg', 'approved') returning id into wid;
  insert into public.credentials (organisation_id, worker_id, credential_type_id, issued_on, status)
  values (org, wid, ty, date '2026-01-05', 'approved');
  insert into public.cards (organisation_id, worker_id, id_number, valid_until)
  values (org, wid, 'PW-7K4M-2Q9Z', date '2030-12-31') returning id into cid;
  insert into public.card_tokens (card_id, organisation_id, token) values (cid, org, 's7ozav1SNFDk-voyLwixAA');
  perform set_config('passwerk.seeding', 'off', true);
end $$;
