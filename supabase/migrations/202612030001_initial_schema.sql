-- Create the devotional data tables and security rules used by Daily Moriah.
-- Apply this file once from the Supabase SQL Editor or with the Supabase CLI.

create table if not exists public.devotionals (
  reading_date date primary key,
  title text not null,
  passage_reference text not null,
  passage_version text not null default 'WEB',
  passage_text text not null,
  blocks jsonb not null default '[]'::jsonb,
  local_passages jsonb not null default '[]'::jsonb,
  prayer text not null default '',
  food_for_thought jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint devotionals_blocks_is_array check (jsonb_typeof(blocks) = 'array'),
  constraint devotionals_local_passages_is_array check (jsonb_typeof(local_passages) = 'array'),
  constraint devotionals_food_for_thought_is_object check (jsonb_typeof(food_for_thought) = 'object')
);

create table if not exists public.daily_verses (
  reference text primary key,
  text text not null
);

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Maintain an update timestamp whenever an editor changes a devotional.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists devotionals_set_updated_at on public.devotionals;
create trigger devotionals_set_updated_at
before update on public.devotionals
for each row execute function public.set_updated_at();

-- Use a narrowly scoped function so write policies can check the admin allow-list.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_users
    where user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

alter table public.devotionals enable row level security;
alter table public.daily_verses enable row level security;
alter table public.admin_users enable row level security;

grant select on public.devotionals to anon, authenticated;
grant insert, update, delete on public.devotionals to authenticated;
grant select on public.daily_verses to anon, authenticated;
grant select on public.admin_users to authenticated;

drop policy if exists "Anyone can read devotionals" on public.devotionals;
create policy "Anyone can read devotionals"
on public.devotionals for select to anon, authenticated
using (true);

drop policy if exists "Admins can add devotionals" on public.devotionals;
create policy "Admins can add devotionals"
on public.devotionals for insert to authenticated
with check ((select public.is_admin()));

drop policy if exists "Admins can edit devotionals" on public.devotionals;
create policy "Admins can edit devotionals"
on public.devotionals for update to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

drop policy if exists "Admins can delete devotionals" on public.devotionals;
create policy "Admins can delete devotionals"
on public.devotionals for delete to authenticated
using ((select public.is_admin()));

drop policy if exists "Anyone can read daily verses" on public.daily_verses;
create policy "Anyone can read daily verses"
on public.daily_verses for select to anon, authenticated
using (true);

drop policy if exists "Admins can read their own membership" on public.admin_users;
create policy "Admins can read their own membership"
on public.admin_users for select to authenticated
using (user_id = (select auth.uid()));

-- Deliberately provide no client insert/update/delete grants or policies on admin_users.
