-- Visitor counters for Al-Zubair First Youth Committee
-- Run once in Supabase SQL Editor.
create table if not exists public.site_visitors (
  visitor_id uuid primary key,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

alter table public.site_visitors enable row level security;

drop policy if exists "Public can register and refresh own visitor session" on public.site_visitors;
create policy "Public can register and refresh own visitor session"
on public.site_visitors
for insert
to anon, authenticated
with check (true);

drop policy if exists "Public can refresh visitor heartbeat" on public.site_visitors;
create policy "Public can refresh visitor heartbeat"
on public.site_visitors
for update
to anon, authenticated
using (true)
with check (true);

drop policy if exists "Committee admins can read visitor totals" on public.site_visitors;
create policy "Committee admins can read visitor totals"
on public.site_visitors
for select
to authenticated
using (public.is_committee_admin());

grant insert, update on public.site_visitors to anon, authenticated;
grant select on public.site_visitors to authenticated;
