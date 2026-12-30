-- Start a room only if its settings and waiting status are still unchanged.
-- This prevents a stale host start request from overwriting a newer room state.
create or replace function public.start_room_if_unchanged(
  p_room_id uuid,
  p_expected_settings jsonb,
  p_new_settings jsonb
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rows integer;
begin
  update public.rooms
     set status = 'playing',
         join_open = false,
         settings = p_new_settings
   where id = p_room_id
     and status = 'waiting'
     and settings is not distinct from p_expected_settings;

  get diagnostics v_rows = row_count;
  return v_rows = 1;
end;
$$;

revoke all on function public.start_room_if_unchanged(uuid, jsonb, jsonb) from public;
revoke all on function public.start_room_if_unchanged(uuid, jsonb, jsonb) from anon;
revoke all on function public.start_room_if_unchanged(uuid, jsonb, jsonb) from authenticated;
grant execute on function public.start_room_if_unchanged(uuid, jsonb, jsonb) to service_role;
