-- Functions the app calls through supabase.rpc(). Each one checks the caller's role itself.

-- Crockford base32 (no I, L, O, U).
create function public.crockford_encode(n bigint, len int) returns text
language plpgsql immutable set search_path = '' as $$
declare
  alphabet constant text := '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  s text := '';
begin
  for i in 1..len loop
    s := substr(alphabet, (n % 32)::int + 1, 1) || s;
    n := n / 32;
  end loop;
  return s;
end $$;

create function public.random_bits(bits int) returns bigint
language sql volatile set search_path = '' as $$
  select (('x' || lpad(encode(extensions.gen_random_bytes(8), 'hex'), 16, '0'))::bit(64)::bigint >> (64 - bits))
         & ((1::bigint << bits) - 1)
$$;

-- ID number PW-XXXX-XXXX: 7 random Crockford symbols (35 bits) + Crockford's mod-37 check symbol.
-- Numbers whose check value would need one of the five extra symbols (*~$=U) are skipped, so the
-- printed ID only ever uses the 32 base symbols. The browser validates with src/lib/idNumber.ts.
create function public.new_id_number() returns text
language plpgsql volatile set search_path = '' as $$
declare
  n bigint; chk int; s text;
begin
  loop
    n := public.random_bits(35);
    chk := (n % 37)::int;
    continue when chk >= 32;
    s := public.crockford_encode(n, 7) || substr('0123456789ABCDEFGHJKMNPQRSTVWXYZ', chk + 1, 1);
    s := 'PW-' || substr(s, 1, 4) || '-' || substr(s, 5, 4);
    exit when not exists (select 1 from public.cards where id_number = s);
  end loop;
  return s;
end $$;

-- 128-bit random token, base64url.
create function public.new_token() returns text
language sql volatile set search_path = '' as $$
  select rtrim(translate(encode(extensions.gen_random_bytes(16), 'base64'), '+/', '-_'), '=')
$$;

create function public.new_join_code() returns text
language plpgsql volatile set search_path = '' as $$
declare s text;
begin
  loop
    s := public.crockford_encode(public.random_bits(40), 8);
    exit when not exists (select 1 from public.organisations where join_code = s);
  end loop;
  return s;
end $$;

create function public.ensure_no_membership() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in' using errcode = '28000'; end if;
  if exists (select 1 from public.memberships where user_id = auth.uid()) then
    raise exception 'already_member' using errcode = 'P0001';
  end if;
end $$;

-- Sign-up: creating a company makes the first admin.
create function public.create_organisation(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare org uuid;
begin
  perform public.ensure_no_membership();
  insert into public.organisations (name, join_code) values (trim(p_name), public.new_join_code()) returning id into org;
  insert into public.memberships (user_id, organisation_id, role, display_name) values (auth.uid(), org, 'admin', auth.jwt() ->> 'email');
  return org;
end $$;

-- Public lookups for the join page (only the company name leaves the database).
create function public.lookup_join_code(p_code text) returns text
language sql stable security definer set search_path = '' as $$
  select name from public.organisations where join_code = upper(trim(p_code))
$$;

create function public.lookup_invite(p_token text) returns table (organisation text, role public.member_role, email text)
language sql stable security definer set search_path = '' as $$
  select o.name, i.role, i.email from public.invites i join public.organisations o on o.id = i.organisation_id
  where i.token = p_token and i.accepted_at is null and i.expires_at > now()
$$;

create function public.join_with_code(p_code text, p_full_name text, p_locale text default 'en') returns uuid
language plpgsql security definer set search_path = '' as $$
declare org uuid; wid uuid;
begin
  perform public.ensure_no_membership();
  select id into org from public.organisations where join_code = upper(trim(p_code));
  if org is null then raise exception 'invalid_code' using errcode = 'P0001'; end if;
  insert into public.memberships (user_id, organisation_id, role, display_name) values (auth.uid(), org, 'worker', trim(p_full_name));
  insert into public.worker_profiles (organisation_id, user_id, full_name, email, locale)
  values (org, auth.uid(), trim(p_full_name), auth.jwt() ->> 'email', coalesce(p_locale, 'en'))
  returning id into wid;
  return wid;
end $$;

create function public.accept_invite(p_token text, p_full_name text, p_locale text default 'en') returns public.member_role
language plpgsql security definer set search_path = '' as $$
declare inv public.invites;
begin
  perform public.ensure_no_membership();
  select * into inv from public.invites
  where token = p_token and accepted_at is null and expires_at > now() for update;
  if inv.id is null then raise exception 'invalid_invite' using errcode = 'P0001'; end if;
  insert into public.memberships (user_id, organisation_id, role, display_name)
  values (auth.uid(), inv.organisation_id, inv.role, coalesce(nullif(trim(p_full_name), ''), auth.jwt() ->> 'email'));
  if inv.role = 'worker' then
    insert into public.worker_profiles (organisation_id, user_id, full_name, email, locale)
    values (inv.organisation_id, auth.uid(), trim(p_full_name), auth.jwt() ->> 'email', coalesce(p_locale, inv.locale));
  end if;
  update public.invites set accepted_at = now(), accepted_by = auth.uid() where id = inv.id;
  return inv.role;
end $$;

create function public.regenerate_join_code() returns text
language plpgsql security definer set search_path = '' as $$
declare code text := public.new_join_code();
begin
  if not public.has_role(public.my_org(), 'admin') then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.organisations set join_code = code where id = public.my_org();
  return code;
end $$;

-- Card lifecycle: issue, suspend / reactivate, revoke, reissue. All steps land in audit_log
-- through the cards trigger; token rotation is logged explicitly because tokens are not audited.
create function public.issue_card(p_worker_id uuid, p_valid_until date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare org uuid; cid uuid;
begin
  select organisation_id into org from public.worker_profiles where id = p_worker_id;
  if org is null or not public.has_role(org, 'admin') then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_valid_until <= current_date then raise exception 'invalid_date' using errcode = 'P0001'; end if;
  insert into public.cards (organisation_id, worker_id, id_number, valid_until)
  values (org, p_worker_id, public.new_id_number(), p_valid_until) returning id into cid;
  insert into public.card_tokens (card_id, organisation_id, token) values (cid, org, public.new_token());
  return cid;
end $$;

create function public.set_card_status(p_card_id uuid, p_status public.card_status) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.cards;
begin
  select * into c from public.cards where id = p_card_id for update;
  if c.id is null or not public.has_role(c.organisation_id, 'admin') then raise exception 'forbidden' using errcode = '42501'; end if;
  if c.status = 'revoked' then raise exception 'card_revoked' using errcode = 'P0001'; end if;
  update public.cards set status = p_status where id = p_card_id;
  if p_status = 'revoked' then delete from public.card_tokens where card_id = p_card_id; end if;
end $$;

-- Reissue (lost or damaged card): same ID number, new QR token. The old QR stops working at once.
create function public.reissue_card(p_card_id uuid, p_valid_until date default null) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.cards;
begin
  select * into c from public.cards where id = p_card_id for update;
  if c.id is null or not public.has_role(c.organisation_id, 'admin') then raise exception 'forbidden' using errcode = '42501'; end if;
  if c.status = 'revoked' then raise exception 'card_revoked' using errcode = 'P0001'; end if;
  delete from public.card_tokens where card_id = p_card_id;
  insert into public.card_tokens (card_id, organisation_id, token) values (p_card_id, c.organisation_id, public.new_token());
  update public.cards set status = 'active', issued_at = now(), valid_until = coalesce(p_valid_until, c.valid_until)
  where id = p_card_id;
  insert into public.audit_log (organisation_id, actor_id, action, target_type, target_id, details)
  values (c.organisation_id, auth.uid(), 'cards.reissue', 'cards', p_card_id::text, '{"token":"rotated"}');
end $$;

-- Data rights: export everything about me as JSON.
create function public.export_my_data() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'exported_at', now(),
    'account', (select jsonb_build_object('id', u.id, 'email', u.email, 'created_at', u.created_at) from auth.users u where u.id = auth.uid()),
    'memberships', (select coalesce(jsonb_agg(to_jsonb(m)), '[]') from public.memberships m where m.user_id = auth.uid()),
    'worker_profile', (select to_jsonb(w) from public.worker_profiles w where w.user_id = auth.uid()),
    'credentials', (select coalesce(jsonb_agg(to_jsonb(c)), '[]') from public.credentials c where c.worker_id = public.my_worker_id()),
    'cards', (select coalesce(jsonb_agg(to_jsonb(c)), '[]') from public.cards c where c.worker_id = public.my_worker_id()),
    'access_events_about_me', (select coalesce(jsonb_agg(to_jsonb(e)), '[]') from public.access_events e where e.worker_id = public.my_worker_id()),
    'access_events_i_logged', (select coalesce(jsonb_agg(to_jsonb(e)), '[]') from public.access_events e where e.checker_id = auth.uid()),
    'notifications', (select coalesce(jsonb_agg(to_jsonb(n)), '[]') from public.notifications n where n.user_id = auth.uid())
  )
$$;

-- Delete my account. The worker profile, certificates and cards go with it; access-log rows keep
-- their time and result but lose the link to the person. The last admin of a company with other
-- members must hand over first.
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare m public.memberships;
begin
  if auth.uid() is null then raise exception 'not_signed_in' using errcode = '28000'; end if;
  select * into m from public.memberships where user_id = auth.uid();
  if m.role = 'admin' and not exists (
    select 1 from public.memberships where organisation_id = m.organisation_id and role = 'admin' and user_id <> auth.uid()
  ) then
    if exists (select 1 from public.memberships where organisation_id = m.organisation_id and user_id <> auth.uid()) then
      raise exception 'last_admin' using errcode = 'P0001';
    end if;
    delete from public.organisations where id = m.organisation_id;
  end if;
  delete from public.worker_profiles where user_id = auth.uid();
  delete from auth.users where id = auth.uid();
end $$;

-- Who can call what (functions are executable by PUBLIC by default).
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.lookup_join_code(text), public.lookup_invite(text) to anon, authenticated;
grant execute on function
  public.my_org(), public.has_role(uuid, public.member_role[]), public.my_worker_id(),
  public.create_organisation(text), public.join_with_code(text, text, text), public.accept_invite(text, text, text),
  public.regenerate_join_code(), public.issue_card(uuid, date), public.set_card_status(uuid, public.card_status),
  public.reissue_card(uuid, date), public.export_my_data(), public.delete_my_account(),
  public.storage_can_read(text, text), public.storage_can_write(text, text)
to authenticated;
