-- OnePeek owns the Community directory and addresses requests to a signed-in account.
-- Message and attachment delivery still uses the existing OnePeek MLS room and device RPCs.
create table onepeek_private.community_people (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,24}$'),
  display_name text not null check (char_length(display_name) between 1 and 60),
  photo text check (length(photo) <= 65000 and photo ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$'),
  find_by_email boolean not null default false,
  seen_at timestamptz
);
create index community_people_prefix on onepeek_private.community_people (username text_pattern_ops);

create table onepeek_private.community_rooms (
  room_id uuid primary key references public.chat_rooms(id) on delete cascade,
  sender_id uuid not null references onepeek_private.community_people(user_id) on delete cascade,
  recipient_id uuid not null references onepeek_private.community_people(user_id) on delete cascade,
  owner_device uuid not null references public.chat_devices(id) on delete cascade,
  owner_key_hash text not null check (owner_key_hash ~ '^[a-f0-9]{64}$'),
  check (sender_id <> recipient_id)
);
create index community_rooms_sender on onepeek_private.community_rooms (sender_id);
create index community_rooms_recipient on onepeek_private.community_rooms (recipient_id);
alter table public.chat_rooms add column community_addressed boolean not null default false;

alter table onepeek_private.community_people enable row level security;
alter table onepeek_private.community_rooms enable row level security;
revoke all on onepeek_private.community_people, onepeek_private.community_rooms from public, anon, authenticated;

create function onepeek_private.community_account() returns uuid
language plpgsql stable set search_path = '' as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'account_required';
  end if;
  return v_user;
end $$;

create function onepeek_private.community_get_profile()
returns table (username text, display_name text, photo text, find_by_email boolean)
language sql stable security definer set search_path = '' as $$
  select p.username, p.display_name, p.photo, p.find_by_email
    from onepeek_private.community_people p where p.user_id = onepeek_private.community_account()
$$;

create function onepeek_private.community_set_profile(p_username text, p_name text, p_photo text, p_find_email boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid := onepeek_private.community_account();
begin
  if not public.chat_rate_ok('community_profile', v_user::text, 12, interval '1 hour') then raise exception 'rate_limited'; end if;
  insert into onepeek_private.community_people(user_id, username, display_name, photo, find_by_email)
  values (v_user, lower(trim(p_username)), trim(p_name), p_photo, coalesce(p_find_email, false))
  on conflict (user_id) do update set username = excluded.username, display_name = excluded.display_name,
    photo = excluded.photo, find_by_email = excluded.find_by_email;
end $$;

create function onepeek_private.community_people_search(p_query text)
returns table (username text, display_name text, photo text, online boolean)
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := onepeek_private.community_account();
  v_query text := lower(trim(coalesce(p_query, '')));
begin
  if char_length(v_query) > 254 then return; end if;
  if not public.chat_rate_ok('community_search', v_user::text, 100, interval '1 minute') then raise exception 'rate_limited'; end if;
  update onepeek_private.community_people set seen_at = now()
    where user_id = v_user and (seen_at is null or seen_at < now() - interval '15 seconds');
  if not exists (select 1 from onepeek_private.community_people p where p.user_id = v_user) then raise exception 'profile_required'; end if;
  if strpos(v_query, '@') = 1 then v_query := substr(v_query, 2); end if;
  return query
  select p.username, p.display_name, p.photo, coalesce(p.seen_at >= now() - interval '60 seconds', false)
  from onepeek_private.community_people p
  where p.user_id <> v_user and (
    (strpos(v_query, '@') > 0 and p.find_by_email and exists (
      select 1 from auth.users u where u.id = p.user_id and u.email_confirmed_at is not null and lower(u.email) = v_query
    )) or (strpos(v_query, '@') = 0 and (
      (v_query = '' and p.seen_at >= now() - interval '60 seconds')
      or (v_query <> '' and (starts_with(p.username, v_query) or strpos(lower(p.display_name), v_query) > 0))
    ))
  )
  order by starts_with(p.username, v_query) desc, p.username
  limit 35;
end $$;

-- Block shareable invite links for addressed rooms. The recipient joins with their own
-- registered device, and an outsider cannot substitute a device through the link RPCs.
create function onepeek_private.community_guard_invite() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.chat_rooms r where r.id = new.room_id and r.community_addressed) then
    raise exception 'addressed_room';
  end if;
  return new;
end $$;
create trigger community_guard_invite before insert on public.chat_invites
  for each row execute function onepeek_private.community_guard_invite();

create function onepeek_private.community_create(p_device uuid, p_recipient text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := onepeek_private.community_account();
  v_peer uuid;
  v_room uuid;
  v_hash text;
begin
  perform public.chat_my_device(p_device);
  if not exists (select 1 from onepeek_private.community_people p where p.user_id = v_user) then raise exception 'profile_required'; end if;
  select p.user_id into v_peer from onepeek_private.community_people p where p.username = lower(trim(p_recipient));
  if v_peer is null or v_peer = v_user then raise exception 'recipient_unavailable'; end if;
  -- Serialize an addressed pair so concurrent requests cannot create two pending threads.
  perform pg_advisory_xact_lock(hashtextextended(least(v_user, v_peer)::text || greatest(v_user, v_peer)::text, 0));
  if exists (
    select 1 from onepeek_private.community_rooms c join public.chat_rooms r on r.id = c.room_id
    where ((c.sender_id = v_user and c.recipient_id = v_peer) or (c.sender_id = v_peer and c.recipient_id = v_user))
      and r.state = 'active' and r.expires_at > now()
  ) then raise exception 'community_room_exists'; end if;
  select encode(extensions.digest(d.signature_pub, 'sha256'), 'hex') into v_hash
    from public.chat_devices d where d.id = p_device and d.owner = v_user and d.revoked_at is null;
  v_room := public.chat_create_room(p_device, 'quick', 60, 'on_open', 604800, null);
  update public.chat_rooms set community_addressed = true where id = v_room;
  insert into onepeek_private.community_rooms(room_id, sender_id, recipient_id, owner_device, owner_key_hash)
  values (v_room, v_user, v_peer, p_device, v_hash);
  return v_room;
end $$;

create function onepeek_private.community_room_list()
returns table (room_id uuid, username text, display_name text, photo text, incoming boolean, membership text)
language sql stable security definer set search_path = '' as $$
  with caller as (select onepeek_private.community_account() as id)
  select c.room_id, p.username, p.display_name, p.photo, c.recipient_id = caller.id, m.state
  from caller join onepeek_private.community_rooms c on caller.id in (c.sender_id, c.recipient_id)
  join public.chat_rooms r on r.id = c.room_id and r.state = 'active' and r.expires_at > now()
  join onepeek_private.community_people p on p.user_id = case when c.sender_id = caller.id then c.recipient_id else c.sender_id end
  left join lateral (
    select member.state from public.chat_members member
    where member.room_id = c.room_id and member.user_id = c.recipient_id and member.state <> 'removed'
    limit 1
  ) m on true
  order by r.created_at desc limit 75
$$;

create function onepeek_private.community_accept(p_room uuid, p_device uuid, p_package bytea)
returns table (owner_device uuid, owner_key_hash text)
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := onepeek_private.community_account();
  v_room onepeek_private.community_rooms%rowtype;
  v_member public.chat_members%rowtype;
begin
  perform public.chat_my_device(p_device);
  if p_package is null or octet_length(p_package) not between 64 and 4096 then raise exception 'bad_key_package'; end if;
  select c.* into v_room from onepeek_private.community_rooms c join public.chat_rooms r on r.id = c.room_id
  where c.room_id = p_room and c.recipient_id = v_user and r.state = 'active' and r.expires_at > now()
  for update of c;
  if v_room.room_id is null then raise exception 'room_unavailable'; end if;
  select m.* into v_member from public.chat_members m where m.room_id = p_room and m.user_id = v_user;
  if found then
    if v_member.device_id <> p_device or v_member.state = 'removed'
      or (v_member.state = 'pending' and v_member.key_package <> p_package) then
      raise exception 'already_joined';
    end if;
    return query select v_room.owner_device, v_room.owner_key_hash;
    return;
  end if;
  insert into public.chat_members(room_id, device_id, user_id, state, key_package)
  values (p_room, p_device, v_user, 'pending', p_package);
  perform public.chat_ping(p_room, 'join_request', jsonb_build_object('device', p_device));
  return query select v_room.owner_device, v_room.owner_key_hash;
end $$;

create function onepeek_private.community_decline(p_room uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid := onepeek_private.community_account();
begin
  perform 1 from onepeek_private.community_rooms c where c.room_id = p_room and c.recipient_id = v_user for update;
  if not found or exists (select 1 from public.chat_members m where m.room_id = p_room and m.user_id = v_user) then
    raise exception 'room_unavailable';
  end if;
  update public.chat_rooms set state = 'burned', burned_at = now() where id = p_room and state = 'active';
  perform public.chat_ping(p_room, 'burned', '{}'::jsonb);
end $$;

-- PostgREST only exposes the invoker wrappers. Definers are kept in a private schema and
-- enforce account/room membership from auth.uid() even when called through a SQL client.
grant usage on schema onepeek_private to authenticated;
revoke all on function onepeek_private.community_account(), onepeek_private.community_guard_invite(),
  onepeek_private.community_get_profile(), onepeek_private.community_set_profile(text,text,text,boolean),
  onepeek_private.community_people_search(text), onepeek_private.community_create(uuid,text),
  onepeek_private.community_room_list(), onepeek_private.community_accept(uuid,uuid,bytea), onepeek_private.community_decline(uuid)
from public, anon, authenticated;
grant execute on function onepeek_private.community_get_profile(), onepeek_private.community_set_profile(text,text,text,boolean),
  onepeek_private.community_people_search(text), onepeek_private.community_create(uuid,text),
  onepeek_private.community_room_list(), onepeek_private.community_accept(uuid,uuid,bytea), onepeek_private.community_decline(uuid) to authenticated;

create function public.topshelf_community_profile()
returns table (username text, display_name text, photo text, find_by_email boolean)
language sql stable set search_path = '' as $$ select * from onepeek_private.community_get_profile() $$;
create function public.topshelf_community_set_profile(p_username text, p_name text, p_photo text, p_find_email boolean)
returns void language sql set search_path = '' as $$
  select onepeek_private.community_set_profile(p_username, p_name, p_photo, p_find_email)
$$;
create function public.topshelf_community_people(p_query text default '')
returns table (username text, display_name text, photo text, online boolean)
language sql set search_path = '' as $$ select * from onepeek_private.community_people_search(p_query) $$;
create function public.topshelf_community_create(p_device uuid, p_recipient text)
returns uuid language sql set search_path = '' as $$ select onepeek_private.community_create(p_device, p_recipient) $$;
create function public.topshelf_community_rooms()
returns table (room_id uuid, username text, display_name text, photo text, incoming boolean, membership text)
language sql stable set search_path = '' as $$ select * from onepeek_private.community_room_list() $$;
create function public.topshelf_community_accept(p_room uuid, p_device uuid, p_package bytea)
returns table (owner_device uuid, owner_key_hash text)
language sql set search_path = '' as $$ select * from onepeek_private.community_accept(p_room, p_device, p_package) $$;
create function public.topshelf_community_decline(p_room uuid)
returns void language sql set search_path = '' as $$ select onepeek_private.community_decline(p_room) $$;

revoke all on function public.topshelf_community_profile(), public.topshelf_community_set_profile(text,text,text,boolean),
  public.topshelf_community_people(text), public.topshelf_community_create(uuid,text),
  public.topshelf_community_rooms(), public.topshelf_community_accept(uuid,uuid,bytea), public.topshelf_community_decline(uuid)
from public, anon, authenticated;
grant execute on function public.topshelf_community_profile(), public.topshelf_community_set_profile(text,text,text,boolean),
  public.topshelf_community_people(text), public.topshelf_community_create(uuid,text),
  public.topshelf_community_rooms(), public.topshelf_community_accept(uuid,uuid,bytea), public.topshelf_community_decline(uuid) to authenticated;
