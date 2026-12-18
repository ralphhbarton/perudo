-- Perudo schema: rooms, players, bids. All writes go through functions.
create table public.rooms (
  code text primary key,
  host_id uuid not null,
  status text not null default 'lobby',  -- lobby | bidding | reveal | finished
  round int not null default 0,
  turn_id uuid,
  bid_qty int,
  bid_face int,
  bid_by uuid,
  starter_id uuid,
  palifico boolean not null default false,
  next_palifico boolean not null default false,
  use_calza boolean not null default true,
  use_palifico boolean not null default true,
  last_result jsonb,
  winner_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.players (
  room_code text not null references public.rooms(code) on delete cascade,
  id uuid not null,
  name text not null,
  seat int not null default 0,
  dice int[] not null default '{}',
  dice_count int not null default 5,
  palifico_used boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (room_code, id)
);

create table public.bids (
  id bigserial primary key,
  room_code text not null references public.rooms(code) on delete cascade,
  round int not null,
  player_id uuid not null,
  qty int not null,
  face int not null,
  created_at timestamptz not null default now()
);
create index bids_room_round on public.bids(room_code, round);

alter table public.rooms enable row level security;
alter table public.players enable row level security;
alter table public.bids enable row level security;
create policy "read rooms" on public.rooms for select to anon, authenticated using (true);
create policy "read players" on public.players for select to anon, authenticated using (true);
create policy "read bids" on public.bids for select to anon, authenticated using (true);

alter publication supabase_realtime add table public.rooms, public.players, public.bids;

-- ---------- helpers ----------
create or replace function public._roll(n int) returns int[]
language sql volatile set search_path = public as $$
  select coalesce(array_agg(1 + floor(random() * 6)::int), '{}'::int[])
  from generate_series(1, greatest(n, 0));
$$;

create or replace function public._next_alive(p_code text, p_after_seat int) returns uuid
language sql stable set search_path = public as $$
  select id from players
  where room_code = p_code and dice_count > 0
  order by (seat <= p_after_seat), seat
  limit 1;
$$;

create or replace function public._start_round(p_code text) returns void
language plpgsql set search_path = public as $$
begin
  update players set dice = _roll(dice_count) where room_code = p_code;
  update rooms set
    status = 'bidding',
    round = round + 1,
    bid_qty = null, bid_face = null, bid_by = null,
    palifico = next_palifico,
    next_palifico = false,
    turn_id = starter_id,
    updated_at = now()
  where code = p_code;
end $$;

create or replace function public._check_winner(p_code text) returns boolean
language plpgsql set search_path = public as $$
declare v_alive int; v_last uuid;
begin
  select count(*), max(id::text)::uuid into v_alive, v_last
  from players where room_code = p_code and dice_count > 0;
  if v_alive <= 1 then
    update rooms set status = 'finished', winner_id = v_last, turn_id = null, updated_at = now()
    where code = p_code;
    return true;
  end if;
  return false;
end $$;

-- ---------- public actions ----------
create or replace function public.create_room(p_client uuid, p_name text, p_calza boolean default true, p_palifico boolean default true)
returns text language plpgsql security definer set search_path = public as $$
declare v_code text; v_letters text := 'ABCDEFGHJKLMNPQRSTUVWXYZ'; v_name text := left(trim(p_name), 20);
begin
  if v_name is null or v_name = '' then raise exception 'Please enter a name'; end if;
  loop
    v_code := '';
    for i in 1..4 loop
      v_code := v_code || substr(v_letters, 1 + floor(random() * length(v_letters))::int, 1);
    end loop;
    exit when not exists (select 1 from rooms where code = v_code);
  end loop;
  insert into rooms(code, host_id, use_calza, use_palifico) values (v_code, p_client, p_calza, p_palifico);
  insert into players(room_code, id, name, seat) values (v_code, p_client, v_name, 0);
  return v_code;
end $$;

create or replace function public.join_room(p_code text, p_client uuid, p_name text)
returns void language plpgsql security definer set search_path = public as $$
declare v_room rooms; v_name text := left(trim(p_name), 20); v_code text := upper(trim(p_code));
begin
  if v_name is null or v_name = '' then raise exception 'Please enter a name'; end if;
  select * into v_room from rooms where code = v_code for update;
  if not found then raise exception 'No room with code %', v_code; end if;
  if exists (select 1 from players where room_code = v_code and id = p_client) then
    update players set name = v_name where room_code = v_code and id = p_client;
    return;
  end if;
  if v_room.status not in ('lobby', 'finished') then raise exception 'That game has already started'; end if;
  if (select count(*) from players where room_code = v_code) >= 12 then raise exception 'Room is full'; end if;
  insert into players(room_code, id, name, seat)
  values (v_code, p_client, v_name, coalesce((select max(seat) + 1 from players where room_code = v_code), 0));
  update rooms set updated_at = now() where code = v_code;
end $$;

create or replace function public.start_game(p_code text, p_client uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_room rooms; v_starter uuid;
begin
  select * into v_room from rooms where code = p_code for update;
  if not found then raise exception 'Room not found'; end if;
  if v_room.host_id <> p_client then raise exception 'Only the host can start the game'; end if;
  if v_room.status not in ('lobby', 'finished') then raise exception 'Game already running'; end if;
  if (select count(*) from players where room_code = p_code) < 2 then raise exception 'Need at least 2 players'; end if;

  with s as (select id, row_number() over (order by random()) - 1 as rn from players where room_code = p_code)
  update players p set seat = s.rn, dice_count = 5, palifico_used = false, dice = '{}'
  from s where p.room_code = p_code and p.id = s.id;

  select id into v_starter from players where room_code = p_code order by random() limit 1;
  delete from bids where room_code = p_code;
  update rooms set round = 0, starter_id = v_starter, next_palifico = false, palifico = false,
    last_result = null, winner_id = null where code = p_code;
  perform _start_round(p_code);
end $$;

create or replace function public.place_bid(p_code text, p_client uuid, p_qty int, p_face int)
returns void language plpgsql security definer set search_path = public as $$
declare v_room rooms; v_me players; v_total int; q0 int; f0 int; ok boolean;
begin
  select * into v_room from rooms where code = p_code for update;
  if not found or v_room.status <> 'bidding' then raise exception 'No round in progress'; end if;
  if v_room.turn_id is distinct from p_client then raise exception 'It is not your turn'; end if;
  select * into v_me from players where room_code = p_code and id = p_client;
  select sum(dice_count) into v_total from players where room_code = p_code;
  if p_face < 1 or p_face > 6 then raise exception 'Face must be 1 to 6'; end if;
  if p_qty < 1 or p_qty > v_total then raise exception 'Quantity must be between 1 and %', v_total; end if;

  q0 := v_room.bid_qty; f0 := v_room.bid_face;
  if q0 is null then
    ok := v_room.palifico or p_face <> 1;
    if not ok then raise exception 'You cannot open on 1s (pacos)'; end if;
  elsif v_room.palifico then
    if v_me.dice_count = 1 then
      ok := p_qty > q0 or (p_qty = q0 and p_face > f0);
    else
      ok := p_face = f0 and p_qty > q0;
    end if;
    if not ok then raise exception 'Palifico round: keep the face and raise the quantity'; end if;
  else
    if f0 <> 1 and p_face <> 1 then ok := p_qty > q0 or (p_qty = q0 and p_face > f0);
    elsif f0 <> 1 and p_face = 1 then ok := p_qty >= ceil(q0 / 2.0);
    elsif f0 = 1 and p_face = 1 then ok := p_qty > q0;
    else ok := p_qty >= 2 * q0 + 1;
    end if;
    if not ok then raise exception 'That bid is not high enough'; end if;
  end if;

  insert into bids(room_code, round, player_id, qty, face) values (p_code, v_room.round, p_client, p_qty, p_face);
  update rooms set bid_qty = p_qty, bid_face = p_face, bid_by = p_client,
    turn_id = _next_alive(p_code, v_me.seat), updated_at = now()
  where code = p_code;
end $$;

create or replace function public._resolve(p_code text, p_client uuid, p_kind text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_room rooms; v_caller players; v_actual int; v_loser uuid; v_gainer uuid; v_starter uuid;
  v_new_count int; v_alive int; v_snapshot jsonb; v_starter_seat int; v_pal boolean := false;
begin
  select * into v_room from rooms where code = p_code for update;
  if not found or v_room.status <> 'bidding' then raise exception 'No round in progress'; end if;
  if v_room.bid_qty is null then raise exception 'Nobody has bid yet'; end if;
  select * into v_caller from players where room_code = p_code and id = p_client;
  if not found or v_caller.dice_count = 0 then raise exception 'You are not in this round'; end if;

  if p_kind = 'dudo' then
    if v_room.turn_id is distinct from p_client then raise exception 'Only the next player can call Dudo'; end if;
  else
    if not v_room.use_calza then raise exception 'Calza is switched off'; end if;
    if v_room.bid_by = p_client then raise exception 'You cannot call Calza on your own bid'; end if;
  end if;

  select coalesce(sum((select count(*) from unnest(dice) d
          where d = v_room.bid_face or (not v_room.palifico and v_room.bid_face <> 1 and d = 1))), 0)
    into v_actual from players where room_code = p_code;

  select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'dice', dice) order by seat)
    into v_snapshot from players where room_code = p_code and dice_count > 0;

  if p_kind = 'dudo' then
    v_loser := case when v_actual >= v_room.bid_qty then p_client else v_room.bid_by end;
    v_starter := v_loser;
  else
    if v_actual = v_room.bid_qty then
      v_gainer := p_client;
      update players set dice_count = least(5, dice_count + 1) where room_code = p_code and id = p_client;
    else
      v_loser := p_client;
    end if;
    v_starter := p_client;
  end if;

  if v_loser is not null then
    update players set dice_count = dice_count - 1 where room_code = p_code and id = v_loser
    returning dice_count into v_new_count;
  end if;

  if not _check_winner(p_code) then
    select count(*) into v_alive from players where room_code = p_code and dice_count > 0;
    if v_loser is not null and v_new_count = 1 and v_room.use_palifico and v_alive > 2
       and not (select palifico_used from players where room_code = p_code and id = v_loser) then
      v_pal := true;
      update players set palifico_used = true where room_code = p_code and id = v_loser;
    end if;
    if (select dice_count from players where room_code = p_code and id = v_starter) = 0 then
      select seat into v_starter_seat from players where room_code = p_code and id = v_starter;
      v_starter := _next_alive(p_code, v_starter_seat);
    end if;
    update rooms set status = 'reveal', starter_id = v_starter, next_palifico = v_pal, turn_id = null where code = p_code;
  end if;

  update rooms set last_result = jsonb_build_object(
      'kind', p_kind, 'caller', p_client, 'bidder', v_room.bid_by,
      'qty', v_room.bid_qty, 'face', v_room.bid_face, 'actual', v_actual,
      'palifico', v_room.palifico, 'loser', v_loser, 'gainer', v_gainer,
      'next_palifico', v_pal, 'players', v_snapshot),
    updated_at = now()
  where code = p_code;
end $$;

create or replace function public.call_dudo(p_code text, p_client uuid)
returns void language sql security definer set search_path = public as $$ select _resolve(p_code, p_client, 'dudo'); $$;

create or replace function public.call_calza(p_code text, p_client uuid)
returns void language sql security definer set search_path = public as $$ select _resolve(p_code, p_client, 'calza'); $$;

create or replace function public.next_round(p_code text, p_client uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_room rooms;
begin
  select * into v_room from rooms where code = p_code for update;
  if not found or v_room.status <> 'reveal' then return; end if;
  if not exists (select 1 from players where room_code = p_code and id = p_client) then raise exception 'Not in this room'; end if;
  perform _start_round(p_code);
end $$;

create or replace function public.remove_player(p_code text, p_client uuid, p_target uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_room rooms; v_seat int;
begin
  select * into v_room from rooms where code = p_code for update;
  if not found then raise exception 'Room not found'; end if;
  if v_room.host_id <> p_client then raise exception 'Only the host can remove players'; end if;
  if p_target = v_room.host_id then raise exception 'The host cannot remove themselves'; end if;
  if v_room.status in ('lobby', 'finished') then
    delete from players where room_code = p_code and id = p_target;
  else
    select seat into v_seat from players where room_code = p_code and id = p_target;
    update players set dice_count = 0, dice = '{}' where room_code = p_code and id = p_target;
    if not _check_winner(p_code) then
      update rooms set
        turn_id = case when turn_id = p_target then _next_alive(p_code, v_seat) else turn_id end,
        starter_id = case when starter_id = p_target then _next_alive(p_code, v_seat) else starter_id end
      where code = p_code;
    end if;
  end if;
  update rooms set updated_at = now() where code = p_code;
end $$;

revoke all on function public._roll(int), public._next_alive(text, int), public._start_round(text),
  public._check_winner(text), public._resolve(text, uuid, text) from public, anon, authenticated;
grant execute on function public.create_room(uuid, text, boolean, boolean), public.join_room(text, uuid, text),
  public.start_game(text, uuid), public.place_bid(text, uuid, int, int), public.call_dudo(text, uuid),
  public.call_calza(text, uuid), public.next_round(text, uuid), public.remove_player(text, uuid, uuid)
  to anon, authenticated;
