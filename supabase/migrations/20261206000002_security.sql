-- Row Level Security is the security boundary. The browser never states its own role:
-- every check reads public.memberships for auth.uid().

create function public.my_org() returns uuid
language sql stable security definer set search_path = '' as $$
  select organisation_id from public.memberships where user_id = auth.uid()
$$;

create function public.has_role(org uuid, variadic roles public.member_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships
    where user_id = auth.uid() and organisation_id = org and role = any (roles)
  )
$$;

create function public.my_worker_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.worker_profiles where user_id = auth.uid()
$$;

alter table public.organisations enable row level security;
alter table public.memberships enable row level security;
alter table public.sites enable row level security;
alter table public.trades enable row level security;
alter table public.worker_profiles enable row level security;
alter table public.credential_types enable row level security;
alter table public.requirements enable row level security;
alter table public.credentials enable row level security;
alter table public.cards enable row level security;
alter table public.card_tokens enable row level security;
alter table public.access_events enable row level security;
alter table public.invites enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_log enable row level security;

-- organisations
create policy org_select on public.organisations for select to authenticated using (id = public.my_org());
create policy org_update on public.organisations for update to authenticated
  using (public.has_role(id, 'admin')) with check (public.has_role(id, 'admin'));

-- memberships
create policy mem_select on public.memberships for select to authenticated
  using (user_id = auth.uid() or public.has_role(organisation_id, 'admin', 'manager'));
create policy mem_update on public.memberships for update to authenticated
  using (public.has_role(organisation_id, 'admin') and user_id <> auth.uid())
  with check (public.has_role(organisation_id, 'admin') and user_id <> auth.uid());
create policy mem_delete on public.memberships for delete to authenticated
  using (public.has_role(organisation_id, 'admin') and user_id <> auth.uid());

-- org-wide reference data: everyone in the org reads, admins write
create policy sites_select on public.sites for select to authenticated using (organisation_id = public.my_org());
create policy sites_write on public.sites for all to authenticated
  using (public.has_role(organisation_id, 'admin')) with check (public.has_role(organisation_id, 'admin'));
create policy trades_select on public.trades for select to authenticated using (organisation_id = public.my_org());
create policy trades_write on public.trades for all to authenticated
  using (public.has_role(organisation_id, 'admin')) with check (public.has_role(organisation_id, 'admin'));
create policy ctypes_select on public.credential_types for select to authenticated using (organisation_id = public.my_org());
create policy ctypes_write on public.credential_types for all to authenticated
  using (public.has_role(organisation_id, 'admin')) with check (public.has_role(organisation_id, 'admin'));
create policy req_select on public.requirements for select to authenticated using (organisation_id = public.my_org());
create policy req_write on public.requirements for all to authenticated
  using (public.has_role(organisation_id, 'admin')) with check (public.has_role(organisation_id, 'admin'));

-- worker profiles: staff and the worker themself. Gate checkers get what they need from the verify function.
create policy wp_select on public.worker_profiles for select to authenticated
  using (public.has_role(organisation_id, 'admin', 'manager') or user_id = auth.uid());
create policy wp_insert on public.worker_profiles for insert to authenticated
  with check (public.has_role(organisation_id, 'admin'));
create policy wp_update on public.worker_profiles for update to authenticated
  using (public.has_role(organisation_id, 'admin', 'manager') or user_id = auth.uid())
  with check (public.has_role(organisation_id, 'admin', 'manager') or user_id = auth.uid());
create policy wp_delete on public.worker_profiles for delete to authenticated
  using (public.has_role(organisation_id, 'admin'));

-- A worker editing their own profile cannot change who they are or approve their own photo.
create function public.worker_profiles_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and auth.uid() = old.user_id
     and not public.has_role(old.organisation_id, 'admin', 'manager') then
    new.organisation_id := old.organisation_id;
    new.user_id := old.user_id;
    new.worker_type := old.worker_type;
    if new.photo_path is distinct from old.photo_path then
      new.photo_status := case when new.photo_path is null then null else 'pending'::public.review_status end;
      new.photo_reason := null;
    else
      new.photo_status := old.photo_status;
      new.photo_reason := old.photo_reason;
    end if;
  end if;
  return new;
end $$;
create trigger worker_profiles_guard before update on public.worker_profiles
  for each row execute function public.worker_profiles_guard();

-- credentials (certificates): staff and the worker. Gate checkers never see them.
create policy cred_select on public.credentials for select to authenticated
  using (public.has_role(organisation_id, 'admin', 'manager') or worker_id = public.my_worker_id());
create policy cred_insert on public.credentials for insert to authenticated
  with check (public.has_role(organisation_id, 'admin', 'manager')
    or (worker_id = public.my_worker_id() and organisation_id = public.my_org()));
create policy cred_update on public.credentials for update to authenticated
  using (public.has_role(organisation_id, 'admin', 'manager'))
  with check (public.has_role(organisation_id, 'admin', 'manager'));
create policy cred_delete on public.credentials for delete to authenticated
  using (public.has_role(organisation_id, 'admin') or (worker_id = public.my_worker_id() and status = 'pending'));

create function public.credentials_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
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
create trigger credentials_guard before insert or update on public.credentials
  for each row execute function public.credentials_guard();

-- cards: writes only through the card functions below
create policy cards_select on public.cards for select to authenticated
  using (public.has_role(organisation_id, 'admin', 'manager') or worker_id = public.my_worker_id());
create policy tokens_select on public.card_tokens for select to authenticated
  using (public.has_role(organisation_id, 'admin')
    or exists (select 1 from public.cards c where c.id = card_id and c.worker_id = public.my_worker_id()));

-- access log: inserted by the verify Edge Function (service role)
create policy ae_select on public.access_events for select to authenticated
  using (public.has_role(organisation_id, 'admin', 'manager') or checker_id = auth.uid()
    or worker_id = public.my_worker_id());

create policy inv_all on public.invites for all to authenticated
  using (public.has_role(organisation_id, 'admin')) with check (public.has_role(organisation_id, 'admin'));

create policy notif_select on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notif_update on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notif_delete on public.notifications for delete to authenticated using (user_id = auth.uid());

create policy audit_select on public.audit_log for select to authenticated using (public.has_role(organisation_id, 'admin'));

-- Audit trail: one generic trigger records who changed what.
create function public.audit_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r jsonb := to_jsonb(coalesce(new, old));
  diff jsonb;
begin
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

create trigger audit after insert or update on public.cards for each row execute function public.audit_row();
create trigger audit after update of status on public.credentials for each row execute function public.audit_row();
create trigger audit after update of photo_status, trade_id, worker_type on public.worker_profiles for each row execute function public.audit_row();
create trigger audit after insert or update or delete on public.memberships for each row execute function public.audit_row();
create trigger audit after update on public.organisations for each row execute function public.audit_row();
create trigger audit after insert or delete on public.requirements for each row execute function public.audit_row();

-- Storage: private buckets for photos and certificates, public bucket for company logos.
-- Paths: <organisation_id>/<worker_id>/<file> (photos, certificates), <organisation_id>/<file> (logos).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('photos', 'photos', false, 2097152, array['image/jpeg', 'image/png', 'image/webp']),
  ('certificates', 'certificates', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('logos', 'logos', true, 1048576, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create function public.storage_can_read(bucket text, path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when bucket = 'logos' then true
    when bucket in ('photos', 'certificates') then
      public.has_role(((storage.foldername(path))[1])::uuid, 'admin', 'manager')
      or (storage.foldername(path))[2] = public.my_worker_id()::text
    else false end
$$;

create function public.storage_can_write(bucket text, path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when bucket = 'logos' then public.has_role(((storage.foldername(path))[1])::uuid, 'admin')
    when bucket in ('photos', 'certificates') then
      public.has_role(((storage.foldername(path))[1])::uuid, 'admin', 'manager')
      or ((storage.foldername(path))[1] = public.my_org()::text
          and (storage.foldername(path))[2] = public.my_worker_id()::text)
    else false end
$$;

create policy pw_read on storage.objects for select to authenticated
  using (bucket_id in ('photos', 'certificates', 'logos') and public.storage_can_read(bucket_id, name));
create policy pw_insert on storage.objects for insert to authenticated
  with check (bucket_id in ('photos', 'certificates', 'logos') and public.storage_can_write(bucket_id, name));
create policy pw_update on storage.objects for update to authenticated
  using (bucket_id in ('photos', 'certificates', 'logos') and public.storage_can_write(bucket_id, name));
create policy pw_delete on storage.objects for delete to authenticated
  using (bucket_id in ('photos', 'certificates', 'logos') and public.storage_can_write(bucket_id, name));
