-- Custom admin-created paragraphs for MAKRK
create table if not exists public.game_paragraphs (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 80),
  description text not null default '',
  position integer not null default 12,
  game_mode text not null default 'teams' check (game_mode in ('teams','individual','both')),
  duration_seconds integer,
  rounds integer,
  points integer,
  rules text not null default '',
  content jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists game_paragraphs_position_idx on public.game_paragraphs(position, created_at);
