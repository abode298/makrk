-- مكرك: إعدادات الجلسات والانضمام للفرق
-- شغّل هذا الملف مرة واحدة في Supabase SQL Editor.

alter table public.rooms
  add column if not exists host_token_hash text,
  add column if not exists settings jsonb not null default '{}'::jsonb,
  add column if not exists join_open boolean not null default true;

alter table public.teams
  add column if not exists capacity integer not null default 2
    check (capacity between 1 and 20);

create index if not exists rooms_code_idx on public.rooms (code);
create index if not exists teams_room_id_idx on public.teams (room_id);
create index if not exists players_team_id_idx on public.players (team_id);
