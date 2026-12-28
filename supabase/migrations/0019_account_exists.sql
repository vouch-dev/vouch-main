-- 0019_account_exists.sql
-- Let the app detect an existing account so returning users can sign in directly.

create or replace function public.account_exists(p_email text)
returns boolean
language sql
security definer
set search_path = public, extensions
as $$
  select exists (
    select 1 from public.profiles
    where lower(email) = lower(trim(p_email))
  );
$$;

grant execute on function public.account_exists(text) to anon, authenticated;
