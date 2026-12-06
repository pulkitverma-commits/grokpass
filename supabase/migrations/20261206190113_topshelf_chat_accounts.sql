-- Chat Securely uses the existing OnePeek accounts and MLS chats.
alter table public.chat_invites add column requires_account boolean not null default false;

create table public.topshelf_chat_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null check (username ~ '^[a-z0-9_]{3,24}$'),
  avatar text not null default 'iris' check (avatar in ('iris', 'ocean', 'moss', 'sunset')),
  photo text check (length(photo) <= 65000 and photo ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$')
);
alter table public.topshelf_chat_profiles enable row level security;
revoke all on public.topshelf_chat_profiles from public, anon, authenticated;
grant select, insert, update on public.topshelf_chat_profiles to authenticated;

create policy topshelf_chat_profile_owner on public.topshelf_chat_profiles for all to authenticated
  using (user_id = (select auth.uid()) and not coalesce((select (auth.jwt() ->> 'is_anonymous')::boolean), false))
  with check (user_id = (select auth.uid()) and not coalesce((select (auth.jwt() ->> 'is_anonymous')::boolean), false));

-- Reuse the existing ownership and membership checks, and mark the new invite
-- as account-only in the same transaction.
create function public.chat_create_topshelf_invite(p_room uuid, p_token text, p_expires_s int,
  p_max_uses int, p_requires_approval boolean)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'account_required';
  end if;
  v_id := public.chat_create_invite(p_room, p_token, p_expires_s, p_max_uses, p_requires_approval);
  update public.chat_invites set requires_account = true where id = v_id and created_by = auth.uid();
  return v_id;
end $$;
revoke all on function public.chat_create_topshelf_invite(uuid,text,int,int,boolean) from public, anon, authenticated;
grant execute on function public.chat_create_topshelf_invite(uuid,text,int,int,boolean) to authenticated;

-- Keep existing invites and redemption rules intact. Reject guest accounts
-- before consuming an account-only invite or creating a pending membership.
create schema if not exists onepeek_private;
revoke all on schema onepeek_private from public, anon, authenticated;

create function onepeek_private.redeem_chat_invite(p_token text, p_device uuid, p_key_package bytea,
  p_access_code text, p_topshelf boolean)
returns table (joined_room uuid, error text) language plpgsql security invoker set search_path = public, extensions as $$
declare i chat_invites%rowtype; r chat_rooms%rowtype;
begin
  perform chat_my_device(p_device);
  if octet_length(p_key_package) not between 64 and 4096 then raise exception 'bad_key_package'; end if;
  if not chat_rate_ok('invite_redeem', auth.uid()::text, 10, interval '10 minutes') then
    return query select null::uuid, 'rate_limited'; return;
  end if;
  select * into i from chat_invites where token_hash = digest(p_token, 'sha256') for update;
  if found then select * into r from chat_rooms where id = i.room_id; end if;
  if i.id is null or i.revoked_at is not null or i.expires_at <= now() or i.uses >= i.max_uses
     or r.state <> 'active' or r.expires_at <= now() then
    perform chat_log('invite_invalid', i.room_id, p_device);
    return query select null::uuid, 'invite_invalid'; return;
  end if;
  if i.requires_account and not p_topshelf then
    return query select null::uuid, 'topshelf_required'; return;
  end if;
  if (i.requires_account or p_topshelf) and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    return query select null::uuid, 'account_required'; return;
  end if;
  if r.access_code_hash is not null then
    if not chat_rate_ok('access_code', i.room_id::text || auth.uid()::text, 5, interval '15 minutes')
       or not chat_rate_ok('access_code_room', i.room_id::text, 30, interval '15 minutes') then
      return query select null::uuid, 'rate_limited'; return;
    end if;
    if p_access_code is null or crypt(p_access_code, r.access_code_hash) <> r.access_code_hash then
      perform chat_log('access_code_wrong', r.id, p_device);
      return query select null::uuid, 'access_code_wrong'; return;
    end if;
  end if;
  update chat_invites set uses = uses + 1 where id = i.id;
  insert into chat_members(room_id, device_id, user_id, state, key_package)
  values (r.id, p_device, auth.uid(), 'pending', p_key_package)
  on conflict (room_id, device_id) do nothing;
  perform chat_ping(r.id, 'join_request', jsonb_build_object('device', p_device, 'approval', i.requires_approval));
  perform chat_log('invite_redeemed', r.id, p_device);
  return query select r.id, null::text;
end $$;

revoke all on function onepeek_private.redeem_chat_invite(text,uuid,bytea,text,boolean) from public, anon, authenticated;

create or replace function public.chat_redeem_invite(p_token text, p_device uuid, p_key_package bytea, p_access_code text default null)
returns table (joined_room uuid, error text) language sql security definer set search_path = '' as $$
  select * from onepeek_private.redeem_chat_invite(p_token, p_device, p_key_package, p_access_code, false)
$$;

create function public.chat_redeem_topshelf_invite(p_token text, p_device uuid, p_key_package bytea, p_access_code text default null)
returns table (joined_room uuid, error text) language sql security definer set search_path = '' as $$
  select * from onepeek_private.redeem_chat_invite(p_token, p_device, p_key_package, p_access_code, true)
$$;
revoke all on function public.chat_redeem_topshelf_invite(text,uuid,bytea,text) from public, anon, authenticated;
grant execute on function public.chat_redeem_topshelf_invite(text,uuid,bytea,text) to authenticated;
