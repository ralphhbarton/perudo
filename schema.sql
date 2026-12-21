-- Perudo database: snapshot of the live schema, 21 Dec 2026 (after migration safe_leaving_and_room_snapshot)
--
-- PostgreSQL database dump
--


-- Dumped from database version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)
-- Dumped by pg_dump version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)


--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA public;


--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON SCHEMA public IS 'standard public schema';


--
-- Name: _check_winner(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public._check_winner(p_code text) RETURNS boolean
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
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


--
-- Name: _drop_player(text, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public._drop_player(p_code text, p_target uuid) RETURNS void
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
declare v_room rooms; v_seat int; v_next uuid;
begin
  select * into v_room from rooms where code = p_code for update;
  if exists (select 1 from players where room_code = p_code and id = p_target and dice_count <= 0) then
    update players set left_game = true where room_code = p_code and id = p_target; -- already out: nothing to re-deal
    return;
  end if;
  select seat into v_seat from players where room_code = p_code and id = p_target;
  update players set dice_count = 0, dice = '{}', left_game = true where room_code = p_code and id = p_target;
  if _check_winner(p_code) then
    update rooms set last_result = null, revealed = '{}' where code = p_code;
    return;
  end if;
  v_next := _next_alive(p_code, v_seat);
  if v_room.status = 'reveal' then
    update rooms set starter_id = case when starter_id = p_target then v_next else starter_id end,
      revealed = array_append(revealed, p_target) where code = p_code;
  else
    update rooms set starter_id = case when v_room.turn_id = p_target then v_next else v_room.turn_id end where code = p_code;
    perform _start_round(p_code);
  end if;
end $$;


--
-- Name: _next_alive(text, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public._next_alive(p_code text, p_after_seat integer) RETURNS uuid
    LANGUAGE sql STABLE
    SET search_path TO 'public'
    AS $$
  select id from players
  where room_code = p_code and dice_count > 0
  order by (seat <= p_after_seat), seat
  limit 1;
$$;


--
-- Name: _resolve(text, uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public._resolve(p_code text, p_client uuid, p_kind text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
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


--
-- Name: _roll(integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public._roll(n integer) RETURNS integer[]
    LANGUAGE sql
    SET search_path TO 'public'
    AS $$
  select coalesce(array_agg(1 + floor(random() * 6)::int), '{}'::int[])
  from generate_series(1, greatest(n, 0));
$$;


--
-- Name: _start_round(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public._start_round(p_code text) RETURNS void
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
begin
  update players set dice = _roll(dice_count) where room_code = p_code;
  update rooms set
    status = 'bidding', round = round + 1,
    bid_qty = null, bid_face = null, bid_by = null,
    palifico = next_palifico, next_palifico = false,
    turn_id = starter_id, revealed = '{}', updated_at = now()
  where code = p_code;
end $$;


--
-- Name: _track_out(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public._track_out() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if tg_op = 'DELETE' then
    update rooms set out_order = array_remove(out_order, old.id) where code = old.room_code;
  elsif old.dice_count > 0 and new.dice_count <= 0 then
    update rooms set out_order = array_append(array_remove(out_order, new.id), new.id) where code = new.room_code;
  elsif old.dice_count <= 0 and new.dice_count > 0 then
    update rooms set out_order = array_remove(out_order, new.id) where code = new.room_code;
  end if;
  return null;
end $$;


--
-- Name: call_calza(text, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.call_calza(p_code text, p_client uuid) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$ select _resolve(p_code, p_client, 'calza'); $$;


--
-- Name: call_dudo(text, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.call_dudo(p_code text, p_client uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  update rooms set revealed = '{}' where code = p_code and status = 'bidding';
  perform _resolve(p_code, p_client, 'dudo');
  update rooms set last_result = last_result || jsonb_build_object('id', gen_random_uuid()) where code = p_code and last_result is not null;
end $$;


--
-- Name: claim_host(text, uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.claim_host(p_code text, p_client uuid, p_host uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if not exists (select 1 from players where room_code = p_code and id = p_client and not left_game) then return; end if;
  update rooms set host_id = p_client, updated_at = now() where code = p_code and host_id = p_host;
end $$;


--
-- Name: create_room(uuid, text, boolean, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.create_room(p_client uuid, p_name text, p_calza boolean DEFAULT true, p_palifico boolean DEFAULT true) RETURNS text
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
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


--
-- Name: get_room(text, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_room(p_code text, p_client uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select jsonb_build_object(
    'room', to_jsonb(r),
    'bids', coalesce((select jsonb_agg(jsonb_build_object('player_id', b.player_id, 'qty', b.qty, 'face', b.face) order by b.id)
                      from bids b where b.room_code = r.code and b.round = r.round), '[]'::jsonb),
    'players', coalesce((select jsonb_agg(
        (to_jsonb(p) - 'dice' - 'palifico_used') || jsonb_build_object('dice',
          case when p.id = p_client or exists (select 1 from players m where m.room_code = r.code and m.id = p_client and m.dice_count <= 0 and r.status = 'bidding')
               then to_jsonb(p.dice) else '[]'::jsonb end) order by p.joined_at, p.id)
      from players p where p.room_code = r.code), '[]'::jsonb))
  from rooms r where r.code = p_code;
$$;


--
-- Name: join_room(text, uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.join_room(p_code text, p_client uuid, p_name text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_room rooms; v_name text := left(trim(p_name), 20); v_code text := upper(trim(p_code));
begin
  if v_name is null or v_name = '' then raise exception 'Please enter a name'; end if;
  select * into v_room from rooms where code = v_code for update;
  if not found then raise exception 'No room with code %', v_code; end if;
  if exists (select 1 from players where room_code = v_code and id = p_client) then
    -- someone who left mid-game and comes back between games is dealt in again
    update players set name = v_name, left_game = case when v_room.status in ('lobby', 'finished') then false else left_game end
    where room_code = v_code and id = p_client;
    return;
  end if;
  if v_room.status not in ('lobby', 'finished') then raise exception 'That game has already started'; end if;
  if (select count(*) from players where room_code = v_code) >= 12 then raise exception 'Room is full'; end if;
  insert into players(room_code, id, name, seat)
  values (v_code, p_client, v_name, coalesce((select max(seat) + 1 from players where room_code = v_code), 0));
  update rooms set updated_at = now() where code = v_code;
end $$;


--
-- Name: leave_room(text, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.leave_room(p_code text, p_client uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_room rooms; v_next uuid;
begin
  select * into v_room from rooms where code = p_code for update;
  if not found then return; end if;
  if not exists (select 1 from players where room_code = p_code and id = p_client) then return; end if;
  if v_room.status in ('lobby', 'finished') then
    delete from players where room_code = p_code and id = p_client;
  else
    perform _drop_player(p_code, p_client);
  end if;
  if v_room.host_id = p_client then
    select id into v_next from players where room_code = p_code and id <> p_client and not left_game order by joined_at limit 1;
    if v_next is null then delete from rooms where code = p_code; return; end if;
    update rooms set host_id = v_next where code = p_code;
  end if;
  update rooms set updated_at = now() where code = p_code;
end $$;


--
-- Name: next_round(text, uuid, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.next_round(p_code text, p_client uuid, p_round integer DEFAULT NULL::integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_room rooms;
begin
  select * into v_room from rooms where code = p_code for update;
  if not found or v_room.status <> 'reveal' then return; end if;
  if p_round is not null and p_round <> v_room.round then return; end if;
  if not exists (select 1 from players where room_code = p_code and id = p_client) then raise exception 'Not in this room'; end if;
  perform _start_round(p_code);
end $$;


--
-- Name: place_bid(text, uuid, integer, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.place_bid(p_code text, p_client uuid, p_qty integer, p_face integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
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


--
-- Name: remove_player(text, uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.remove_player(p_code text, p_client uuid, p_target uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_room rooms;
begin
  select * into v_room from rooms where code = p_code for update;
  if not found then raise exception 'Room not found'; end if;
  if v_room.host_id <> p_client then raise exception 'Only the host can remove players'; end if;
  if p_target = v_room.host_id then raise exception 'The host cannot remove themselves'; end if;
  if not exists (select 1 from players where room_code = p_code and id = p_target) then return; end if;
  if v_room.status in ('lobby', 'finished') then
    delete from players where room_code = p_code and id = p_target;
  else
    perform _drop_player(p_code, p_target);
  end if;
  update rooms set updated_at = now() where code = p_code;
end $$;


--
-- Name: reveal_all(text, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.reveal_all(p_code text, p_client uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_room rooms;
begin
  select * into v_room from rooms where code = p_code for update;
  if not found or v_room.last_result is null then return; end if;
  if v_room.host_id <> p_client then raise exception 'Only the host can lift every cup'; end if;
  update rooms set revealed = array(select (x->>'id')::uuid from jsonb_array_elements(last_result->'players') x), updated_at = now()
  where code = p_code;
end $$;


--
-- Name: reveal_cup(text, uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.reveal_cup(p_code text, p_client uuid, p_target uuid DEFAULT NULL::uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_room rooms; v_target uuid := coalesce(p_target, p_client);
begin
  select * into v_room from rooms where code = p_code for update;
  if not found or v_room.status not in ('reveal', 'finished') or v_room.last_result is null then return; end if;
  if v_target <> p_client and v_room.host_id <> p_client then raise exception 'Only the host can lift someone else''s cup'; end if;
  if not (v_room.revealed @> array[v_target]) then
    update rooms set revealed = array_append(revealed, v_target), updated_at = now() where code = p_code;
  end if;
end $$;


--
-- Name: set_look(text, uuid, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_look(p_code text, p_client uuid, p_animal text, p_colour text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
begin
  if p_colour !~ '^#[0-9a-fA-F]{6}$' then raise exception 'Bad colour'; end if;
  update players set animal = left(p_animal, 20), colour = p_colour where room_code = upper(p_code) and id = p_client;
  update rooms set updated_at = now() where code = upper(p_code);
end $_$;


--
-- Name: start_game(text, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.start_game(p_code text, p_client uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_room rooms; v_starter uuid; v_n int; v_dice int;
begin
  select * into v_room from rooms where code = p_code for update;
  if not found then raise exception 'Room not found'; end if;
  if v_room.host_id <> p_client then raise exception 'Only the host can start the game'; end if;
  if v_room.status not in ('lobby', 'finished') then raise exception 'Game already running'; end if;
  -- anyone who left during the last game isn't dealt back in
  delete from players where room_code = p_code and left_game;
  select count(*) into v_n from players where room_code = p_code;
  if v_n < 2 then raise exception 'Need at least 2 players'; end if;
  -- bigger tables get fewer dice each so the total stays sensible
  v_dice := case when v_n <= 6 then 5 when v_n <= 9 then 4 else 3 end;

  with s as (select id, row_number() over (order by random()) - 1 as rn from players where room_code = p_code)
  update players p set seat = s.rn, dice_count = v_dice, palifico_used = false, dice = '{}'
  from s where p.room_code = p_code and p.id = s.id;

  select id into v_starter from players where room_code = p_code order by random() limit 1;
  delete from bids where room_code = p_code;
  update rooms set round = 0, starter_id = v_starter, next_palifico = false, palifico = false,
    last_result = null, winner_id = null, revealed = '{}', start_dice = v_dice where code = p_code;
  perform _start_round(p_code);
end $$;




--
-- Name: bids; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.bids (
    id bigint NOT NULL,
    room_code text NOT NULL,
    round integer NOT NULL,
    player_id uuid NOT NULL,
    qty integer NOT NULL,
    face integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: bids_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.bids_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: bids_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.bids_id_seq OWNED BY public.bids.id;


--
-- Name: players; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.players (
    room_code text NOT NULL,
    id uuid NOT NULL,
    name text NOT NULL,
    seat integer DEFAULT 0 NOT NULL,
    dice integer[] DEFAULT '{}'::integer[] NOT NULL,
    dice_count integer DEFAULT 5 NOT NULL,
    palifico_used boolean DEFAULT false NOT NULL,
    joined_at timestamp with time zone DEFAULT now() NOT NULL,
    animal text DEFAULT 'fox'::text NOT NULL,
    colour text DEFAULT '#e4572e'::text NOT NULL,
    left_game boolean DEFAULT false NOT NULL
);


--
-- Name: rooms; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.rooms (
    code text NOT NULL,
    host_id uuid NOT NULL,
    status text DEFAULT 'lobby'::text NOT NULL,
    round integer DEFAULT 0 NOT NULL,
    turn_id uuid,
    bid_qty integer,
    bid_face integer,
    bid_by uuid,
    starter_id uuid,
    palifico boolean DEFAULT false NOT NULL,
    next_palifico boolean DEFAULT false NOT NULL,
    use_calza boolean DEFAULT true NOT NULL,
    use_palifico boolean DEFAULT true NOT NULL,
    last_result jsonb,
    winner_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    revealed uuid[] DEFAULT '{}'::uuid[] NOT NULL,
    start_dice integer DEFAULT 5 NOT NULL,
    out_order uuid[] DEFAULT '{}'::uuid[] NOT NULL
);


--
-- Name: bids id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bids ALTER COLUMN id SET DEFAULT nextval('public.bids_id_seq'::regclass);


--
-- Name: bids bids_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bids
    ADD CONSTRAINT bids_pkey PRIMARY KEY (id);


--
-- Name: players players_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.players
    ADD CONSTRAINT players_pkey PRIMARY KEY (room_code, id);


--
-- Name: rooms rooms_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rooms
    ADD CONSTRAINT rooms_pkey PRIMARY KEY (code);


--
-- Name: bids_room_round; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX bids_room_round ON public.bids USING btree (room_code, round);


--
-- Name: players track_out; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER track_out AFTER DELETE OR UPDATE OF dice_count ON public.players FOR EACH ROW EXECUTE FUNCTION public._track_out();


--
-- Name: bids bids_room_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bids
    ADD CONSTRAINT bids_room_code_fkey FOREIGN KEY (room_code) REFERENCES public.rooms(code) ON DELETE CASCADE;


--
-- Name: players players_room_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.players
    ADD CONSTRAINT players_room_code_fkey FOREIGN KEY (room_code) REFERENCES public.rooms(code) ON DELETE CASCADE;


--
-- Name: bids; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.bids ENABLE ROW LEVEL SECURITY;

--
-- Name: players; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;

--
-- Name: rooms read rooms; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "read rooms" ON public.rooms FOR SELECT TO anon, authenticated USING (true);


--
-- Name: rooms; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;

--
-- Name: FUNCTION _drop_player(p_code text, p_target uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public._drop_player(p_code text, p_target uuid) FROM PUBLIC;


--
-- Name: FUNCTION _track_out(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public._track_out() FROM PUBLIC;


--
-- Name: FUNCTION claim_host(p_code text, p_client uuid, p_host uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.claim_host(p_code text, p_client uuid, p_host uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.claim_host(p_code text, p_client uuid, p_host uuid) TO anon;
GRANT ALL ON FUNCTION public.claim_host(p_code text, p_client uuid, p_host uuid) TO authenticated;


--
-- Name: FUNCTION get_room(p_code text, p_client uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.get_room(p_code text, p_client uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_room(p_code text, p_client uuid) TO anon;
GRANT ALL ON FUNCTION public.get_room(p_code text, p_client uuid) TO authenticated;


--
-- PostgreSQL database dump complete
--


