-- Serialize player joins per room so team capacity cannot be exceeded
-- by simultaneous requests. The service role is the only caller.

create or replace function public.join_room_player(
  p_code text,
  p_team_id uuid,
  p_name text,
  p_player_token_hash text
)
returns table (
  player_id uuid,
  display_name text,
  team_id uuid,
  team_name text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room_id uuid;
  v_room_status text;
  v_join_open boolean;
  v_capacity integer;
  v_team_name text;
  v_player_count integer;
  v_player_id uuid;
begin
  -- A room-level lock serializes joins across all teams and also coordinates
  -- with the host's waiting -> playing transition.
  select r.id, r.status, r.join_open
    into v_room_id, v_room_status, v_join_open
    from public.rooms r
   where r.code = upper(trim(p_code))
   for update;

  if not found then
    raise exception 'ROOM_NOT_FOUND' using errcode = 'P0001';
  end if;

  if not v_join_open or v_room_status <> 'waiting' then
    raise exception 'JOIN_CLOSED' using errcode = 'P0001';
  end if;

  select t.capacity, t.name
    into v_capacity, v_team_name
    from public.teams t
   where t.id = p_team_id
     and t.room_id = v_room_id;

  if not found then
    raise exception 'TEAM_NOT_FOUND' using errcode = 'P0001';
  end if;

  select count(*)::integer
    into v_player_count
    from public.players p
   where p.team_id = p_team_id;

  if v_player_count >= v_capacity then
    raise exception 'TEAM_FULL' using errcode = 'P0001';
  end if;

  insert into public.players (room_id, team_id, display_name, player_token_hash)
  values (v_room_id, p_team_id, left(trim(p_name), 24), p_player_token_hash)
  returning id into v_player_id;

  return query
  select v_player_id, left(trim(p_name), 24), p_team_id, v_team_name;
end;
$$;

revoke all on function public.join_room_player(text, uuid, text, text) from public;
revoke all on function public.join_room_player(text, uuid, text, text) from anon;
revoke all on function public.join_room_player(text, uuid, text, text) from authenticated;
grant execute on function public.join_room_player(text, uuid, text, text) to service_role;
