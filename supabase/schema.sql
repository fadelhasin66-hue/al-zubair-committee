-- لجنة شباب الزبير الأولى | Supabase PostgreSQL
-- Apply in a new Supabase project after reviewing the deployment checklist.
create extension if not exists pgcrypto;

create table if not exists public.committee_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_committee_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.committee_admins a
    where a.user_id = auth.uid()
  );
$$;

create table if not exists public.seasons (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  starts_on date,
  ends_on date,
  status text not null default 'draft' check (status in ('draft','active','completed','archived')),
  created_at timestamptz not null default now()
);

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  short_name text,
  logo_path text,
  primary_color text,
  founded_year integer check (founded_year between 1850 and 2100),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  team_id uuid references public.teams(id) on delete set null,
  full_name text not null,
  birth_date date,
  position text,
  shirt_number integer check (shirt_number between 1 and 99),
  photo_path text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists players_team_id_idx on public.players(team_id);

create table if not exists public.competitions (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons(id) on delete cascade,
  name text not null,
  competition_type text not null default 'league' check (competition_type in ('league','cup','friendly','other')),
  format text not null default 'groups_final',
  status text not null default 'draft' check (status in ('draft','active','completed','archived')),
  created_at timestamptz not null default now()
);

create table if not exists public.competition_groups (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions(id) on delete cascade,
  name text not null,
  group_order integer not null default 1,
  unique (competition_id, name),
  unique (competition_id, group_order)
);

create table if not exists public.competition_teams (
  competition_id uuid not null references public.competitions(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete restrict,
  group_id uuid references public.competition_groups(id) on delete set null,
  primary key (competition_id, team_id)
);

create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions(id) on delete cascade,
  group_id uuid references public.competition_groups(id) on delete set null,
  home_team_id uuid not null references public.teams(id) on delete restrict,
  away_team_id uuid not null references public.teams(id) on delete restrict,
  kickoff_at timestamptz,
  venue text,
  round_number integer check (round_number is null or round_number > 0),
  home_score integer check (home_score is null or home_score >= 0),
  away_score integer check (away_score is null or away_score >= 0),
  status text not null default 'scheduled' check (status in ('scheduled','live','completed','postponed','cancelled')),
  is_final boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  check (home_team_id <> away_team_id),
  check ((home_score is null and away_score is null) or (home_score is not null and away_score is not null))
);
create index if not exists matches_competition_idx on public.matches(competition_id, kickoff_at);

-- Match goals and assists: one row per goal, optional assisting player.
create table if not exists public.match_goals (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete restrict,
  scorer_player_id uuid not null references public.players(id) on delete restrict,
  assist_player_id uuid references public.players(id) on delete set null,
  minute integer check (minute is null or minute between 1 and 130),
  created_at timestamptz not null default now(),
  check (assist_player_id is null or assist_player_id <> scorer_player_id)
);
create index if not exists match_goals_match_id_idx on public.match_goals(match_id);
create index if not exists match_goals_scorer_idx on public.match_goals(scorer_player_id);
create index if not exists match_goals_assist_idx on public.match_goals(assist_player_id);
alter table public.match_goals enable row level security;
drop policy if exists "Public read match goals" on public.match_goals;
create policy "Public read match goals" on public.match_goals
for select to anon, authenticated using (
  exists (select 1 from public.matches m join public.competitions c on c.id=m.competition_id
    where m.id=match_id and c.status in ('active','completed'))
);
drop policy if exists "Admins manage match goals" on public.match_goals;
create policy "Admins manage match goals" on public.match_goals
for all to authenticated using (public.is_committee_admin())
with check (public.is_committee_admin());


create table if not exists public.news (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  image_path text,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.official_decisions (
  id uuid primary key default gen_random_uuid(),
  decision_number text,
  title text not null,
  body text not null,
  issued_on date,
  attachment_path text,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  created_at timestamptz not null default now()
);

-- Enable row-level security on every application table.
alter table public.committee_admins enable row level security;
alter table public.seasons enable row level security;
alter table public.teams enable row level security;
alter table public.players enable row level security;
alter table public.competitions enable row level security;
alter table public.competition_groups enable row level security;
alter table public.competition_teams enable row level security;
alter table public.matches enable row level security;
alter table public.news enable row level security;
alter table public.official_decisions enable row level security;

-- Public visitors can read active/public information only.
create policy "Admins read admin roster" on public.committee_admins
for select to authenticated using (user_id = auth.uid() or public.is_committee_admin());

create policy "Public read active seasons" on public.seasons
for select to anon, authenticated using (status in ('active','completed'));

create policy "Public read active teams" on public.teams
for select to anon, authenticated using (is_active);

create policy "Public read active players" on public.players
for select to anon, authenticated using (is_active);

create policy "Public read active competitions" on public.competitions
for select to anon, authenticated using (status in ('active','completed'));

create policy "Public read groups" on public.competition_groups
for select to anon, authenticated using (
  exists (select 1 from public.competitions c where c.id = competition_id and c.status in ('active','completed'))
);

create policy "Public read competition teams" on public.competition_teams
for select to anon, authenticated using (
  exists (select 1 from public.competitions c where c.id = competition_id and c.status in ('active','completed'))
);

create policy "Public read matches" on public.matches
for select to anon, authenticated using (
  exists (select 1 from public.competitions c where c.id = competition_id and c.status in ('active','completed'))
);

create policy "Public read published news" on public.news
for select to anon, authenticated using (status = 'published');

create policy "Public read published decisions" on public.official_decisions
for select to anon, authenticated using (status = 'published');

-- Administrators may manage application records. No public write policies exist.
create policy "Admins manage seasons" on public.seasons for all to authenticated
using (public.is_committee_admin()) with check (public.is_committee_admin());
create policy "Admins manage teams" on public.teams for all to authenticated
using (public.is_committee_admin()) with check (public.is_committee_admin());
create policy "Admins manage players" on public.players for all to authenticated
using (public.is_committee_admin()) with check (public.is_committee_admin());
create policy "Admins manage competitions" on public.competitions for all to authenticated
using (public.is_committee_admin()) with check (public.is_committee_admin());
create policy "Admins manage groups" on public.competition_groups for all to authenticated
using (public.is_committee_admin()) with check (public.is_committee_admin());
create policy "Admins manage competition teams" on public.competition_teams for all to authenticated
using (public.is_committee_admin()) with check (public.is_committee_admin());
create policy "Admins manage matches" on public.matches for all to authenticated
using (public.is_committee_admin()) with check (public.is_committee_admin());
create policy "Admins manage news" on public.news for all to authenticated
using (public.is_committee_admin()) with check (public.is_committee_admin());
create policy "Admins manage decisions" on public.official_decisions for all to authenticated
using (public.is_committee_admin()) with check (public.is_committee_admin());

grant usage on schema public to anon, authenticated;
grant select on public.seasons, public.teams, public.players, public.competitions,
  public.competition_groups, public.competition_teams, public.matches, public.news,
  public.official_decisions to anon, authenticated;
grant select on public.committee_admins to authenticated;
grant insert, update, delete on public.seasons, public.teams, public.players,
  public.competitions, public.competition_groups, public.competition_teams,
  public.matches, public.news, public.official_decisions to authenticated;
