-- Shared weekly settings, annotations, and manual entries only. Bank rows stay in transactions.
create table public.weekly_household_plans (
  household_id uuid primary key references public.households(id) on delete cascade,
  revision integer not null default 1 check (revision > 0),
  body jsonb not null check (jsonb_typeof(body) = 'object' and octet_length(body::text) < 1500000),
  updated_at timestamptz not null default now()
);
alter table public.weekly_household_plans enable row level security;
revoke all on public.weekly_household_plans from public, anon, authenticated;
grant select, insert on public.weekly_household_plans to authenticated;
grant update(body,revision,updated_at) on public.weekly_household_plans to authenticated;
create policy weekly_member_read on public.weekly_household_plans for select to authenticated
  using (household_id in (select public.current_household_ids()));
create policy weekly_member_create on public.weekly_household_plans for insert to authenticated
  with check (household_id in (select public.current_household_ids()));
create policy weekly_member_edit on public.weekly_household_plans for update to authenticated
  using (household_id in (select public.current_household_ids()))
  with check (household_id in (select public.current_household_ids()));
