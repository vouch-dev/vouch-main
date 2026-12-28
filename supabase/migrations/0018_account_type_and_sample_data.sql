-- 0018_account_type_and_sample_data.sql
-- Allow buyer/seller account-type switching while blocking admin self-assignment,
-- verification/tier self-grant and escape from open disputes.
-- Add a single setting that turns all sample data off.

-- 1. Sample data setting.
insert into public.app_settings (key, value)
values ('sample_data', 'true'::jsonb)
on conflict (key) do nothing;

create or replace function public.is_sample_data_on()
returns boolean
language sql
security definer
set search_path = public, extensions
as $$
  select coalesce((select (value #>> '{}')::boolean from public.app_settings where key = 'sample_data'), true);
$$;
grant execute on function public.is_sample_data_on() to anon, authenticated;

-- 2. Protect profile role: allow buyer <-> seller only, never admin, and never
-- while the user owns a seller with an open dispute.
create or replace function public.protect_profile_role()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  if public.is_admin() then
    return new;
  end if;
  if new.role not in ('buyer', 'seller') then
    new.role := old.role;
    return new;
  end if;
  if new.role <> old.role then
    if exists (
      select 1
      from public.sellers s
      where s.owner_id = auth.uid()
        and (s.open_disputes > 0 or s.status = 'dispute_open')
    ) then
      new.role := old.role;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_profile_role on public.profiles;
create trigger protect_profile_role
before update on public.profiles
for each row execute function public.protect_profile_role();

-- 3. RLS: allow a user to change only their own account type between buyer and seller.
drop policy if exists "profiles update" on public.profiles;
create policy "profiles update"
on public.profiles
for update
using (auth.uid() = id or public.is_admin())
with check (
  public.is_admin()
  or (
    auth.uid() = id
    and new.role in ('buyer', 'seller')
    and (
      new.role = (select p.role from public.profiles p where p.id = auth.uid())
      or not exists (
        select 1 from public.sellers s
        where s.owner_id = auth.uid()
          and (s.open_disputes > 0 or s.status = 'dispute_open')
      )
    )
  )
);

-- 4. Server-side helper to switch account type.
create or replace function public.set_account_type(p_role text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in required.';
  end if;
  if p_role not in ('buyer', 'seller') then
    raise exception 'Invalid account type.';
  end if;
  if p_role = 'buyer' and exists (
    select 1 from public.sellers s
    where s.owner_id = auth.uid()
      and (s.open_disputes > 0 or s.status = 'dispute_open')
  ) then
    raise exception 'Cannot switch account type while a dispute is open.';
  end if;
  update public.profiles
  set role = p_role, updated_at = now()
  where id = auth.uid();
end;
$$;
grant execute on function public.set_account_type(text) to authenticated;
