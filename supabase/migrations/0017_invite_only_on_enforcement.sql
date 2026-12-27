-- 0017_invite_only_on_enforcement.sql
-- Make invite-only ON by default and enforce it on the server.
-- Removing an email from public.invites blocks that user, even if already signed in.
-- Report filing stays off (no change to report triggers/policies beyond invite checks).

-- 1. Ensure the settings table exists.
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null
);
alter table public.app_settings enable row level security;

-- 2. Invite-only is ON for the pilot.
insert into public.app_settings (key, value)
values ('invite_only', 'true'::jsonb)
on conflict (key) do update set value = 'true'::jsonb, updated_at = now();

-- 3. is_invite_only (idempotent).
create or replace function public.is_invite_only()
returns boolean
language sql
security definer
set search_path = public, extensions
as $$
  select coalesce((select (value #>> '{}')::boolean from public.app_settings where key = 'invite_only'), true);
$$;
grant execute on function public.is_invite_only() to anon, authenticated;

-- 4. Is the current user still on the invite list?
create or replace function public.is_invited()
returns boolean
language sql
security definer
set search_path = public, extensions
as $$
  select case
    when not public.is_invite_only() then true
    when auth.uid() is null then false
    else exists (
      select 1
      from public.invites i
      join public.profiles p on lower(p.email) = lower(i.email)
      where p.id = auth.uid()
    )
  end;
$$;
grant execute on function public.is_invited() to anon, authenticated;

-- 5. handle_new_user: invite-only enforced; consent required.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_invite public.invites%rowtype;
  v_role text := 'buyer';
  v_consented timestamptz;
  v_invite_only boolean;
begin
  v_invite_only := public.is_invite_only();
  v_consented := nullif(new.raw_user_meta_data->>'consented_at', '');

  if v_consented is null then
    raise exception 'Consent is required to sign up.';
  end if;

  if v_invite_only then
    select * into v_invite
    from public.invites
    where lower(email) = lower(new.email);

    if not found then
      raise exception 'Email is not on the pilot invite list.';
    end if;

    if v_invite.role in ('buyer', 'seller', 'admin') then
      v_role := v_invite.role;
    end if;
    if v_role = 'admin' and not exists (select 1 from public.invites where lower(email)=lower(new.email) and role='admin') then
      v_role := 'buyer';
    end if;

    update public.invites
    set used_at = coalesce(used_at, now())
    where lower(email) = lower(new.email);
  else
    v_role := coalesce(new.raw_user_meta_data->>'role', 'buyer');
    if v_role not in ('buyer', 'seller') then
      v_role := 'buyer';
    end if;
  end if;

  insert into public.profiles (id, email, role, display_name, consented_at)
  values (new.id, new.email, v_role, new.email, v_consented)
  on conflict (id) do nothing;

  return new;
exception when others then
  raise exception 'Database error saving new user: %', sqlerrm;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- 6. check_invite respects the setting.
create or replace function public.check_invite(p_email text)
returns table(role text, used_at timestamptz)
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not public.is_invite_only() then
    return query select 'buyer'::text, null::timestamptz;
    return;
  end if;
  return query
    select i.role, i.used_at
    from public.invites i
    where lower(i.email) = lower(trim(p_email));
end;
$$;
grant execute on function public.check_invite(text) to anon, authenticated;

-- 7. Admin-only invite revoke. Removing an invite blocks that user.
create or replace function public.revoke_invite(p_email text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') then
    raise exception 'Only admins can revoke invites.';
  end if;
  delete from public.invites where lower(email) = lower(trim(p_email));
end;
$$;
grant execute on function public.revoke_invite(text) to authenticated;

-- 8. Server-side write gate: uninvited signed-in users cannot write.
create or replace function public.enforce_invited_write()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  -- Service role and anonymous (no session) are handled by RLS / other checks.
  if auth.uid() is null then
    return coalesce(new, old);
  end if;
  if not public.is_invited() then
    raise exception 'Not on the pilot invite list.';
  end if;
  return coalesce(new, old);
end;
$$;

do $$
declare t text;
begin
  foreach t in array array[
    'profiles','sellers','confirmations','reports','posts','report_replies',
    'report_evidence','post_replies','post_helpful','post_reports',
    'moderation_queue','audit_log','payment_identifiers','seller_verifications',
    'app_settings'
  ] loop
    execute format('drop trigger if exists enforce_invited_write on public.%I', t);
    execute format(
      'create trigger enforce_invited_write before insert or update or delete on public.%I for each row execute function public.enforce_invited_write()',
      t
    );
  end loop;
end;
$$;

-- 9. Private reads: uninvited users get no rows.
drop policy if exists "profiles select" on public.profiles;
create policy "profiles select" on public.profiles
for select using (
  public.is_invited() and (auth.uid() = id or public.is_admin())
);

drop policy if exists "owners manage payment identifiers" on public.payment_identifiers;
create policy "owners manage payment identifiers" on public.payment_identifiers
for all using (
  public.is_invited() and auth.uid() in (select owner_id from public.sellers where id = seller_id)
) with check (
  public.is_invited() and auth.uid() in (select owner_id from public.sellers where id = seller_id)
);

drop policy if exists "confirmations readable by buyer or seller owner" on public.confirmations;
create policy "confirmations readable by buyer or seller owner" on public.confirmations
for select using (
  public.is_invited() and (
    auth.uid() = buyer_id
    or auth.uid() in (select owner_id from public.sellers where id = seller_id)
  )
);

drop policy if exists "reports readable by reporter or seller owner or admin" on public.reports;
create policy "reports readable by reporter or seller owner or admin" on public.reports
for select using (
  public.is_invited() and (
    auth.uid() = reporter_id
    or auth.uid() in (select owner_id from public.sellers where id = seller_id)
    or public.is_admin()
  )
);

-- report_evidence: keep existing policy names from 0012.
drop policy if exists "evidence readable by reporter or admin" on public.report_evidence;
create policy "evidence readable by reporter or admin" on public.report_evidence
for select using (
  public.is_invited() and (
    auth.uid() in (select reporter_id from public.reports where id = report_id)
    or public.is_admin()
  )
);

-- report_replies private-ish: reporter or seller owner.
drop policy if exists "replies readable by reporter or seller owner" on public.report_replies;
create policy "replies readable by reporter or seller owner" on public.report_replies
for select using (
  public.is_invited() and (
    auth.uid() in (
      select reporter_id from public.reports where id = report_id
      union
      select owner_id from public.sellers where id = (select seller_id from public.reports where id = report_id)
    )
    or public.is_admin()
  )
);

-- audit_log: staff only.
drop policy if exists "staff read audit" on public.audit_log;
create policy "staff read audit" on public.audit_log
for select using (
  public.is_invited() and public.is_admin()
);

-- moderation_queue: staff only.
drop policy if exists "staff read moderation queue" on public.moderation_queue;
create policy "staff read moderation queue" on public.moderation_queue
for select using (
  public.is_invited() and public.is_admin()
);

-- app_settings: admins only, and invited.
drop policy if exists "admins manage settings" on public.app_settings;
create policy "admins manage settings" on public.app_settings
for all using (
  public.is_invited() and auth.uid() in (select id from public.profiles where role = 'admin')
) with check (
  public.is_invited() and auth.uid() in (select id from public.profiles where role = 'admin')
);

-- storage: evidence objects readable/insertable only by invited reporters/admins.
drop policy if exists "evidence objects readable by reporter or admin" on storage.objects;
create policy "evidence objects readable by reporter or admin" on storage.objects
for select using (
  bucket_id = 'evidence'
  and public.is_invited()
  and (
    public.is_admin()
    or exists (
      select 1 from public.report_evidence re
      join public.reports r on r.id = re.report_id
      where re.storage_path = storage.objects.name
        and (r.reporter_id = auth.uid() or public.is_admin())
    )
  )
);

drop policy if exists "evidence objects insertable by reporter" on storage.objects;
create policy "evidence objects insertable by reporter" on storage.objects
for insert with check (
  bucket_id = 'evidence'
  and public.is_invited()
  and auth.uid() is not null
);
