-- Secure per-player credentials for authenticated in-game actions.
-- Run once in Supabase SQL Editor before deploying the matching application commit.
alter table public.players
  add column if not exists player_token_hash text;

create unique index if not exists players_player_token_hash_idx
  on public.players (player_token_hash)
  where player_token_hash is not null;
