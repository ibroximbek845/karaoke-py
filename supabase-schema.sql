-- Karaoke creator accounts: profiles, followers, follows and profile likes.
-- This schema has already been applied to the connected Supabase project.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  display_name text not null default 'New creator',
  avatar_url text,
  bio text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  constraint no_self_follow check (follower_id <> following_id)
);
create table if not exists public.profile_likes (
  liker_id uuid not null references public.profiles(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (liker_id, profile_id),
  constraint no_self_like check (liker_id <> profile_id)
);
create index if not exists follows_following_idx on public.follows(following_id);
create index if not exists profile_likes_profile_idx on public.profile_likes(profile_id);

create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  suggested_name text;
  safe_username text;
begin
  suggested_name := coalesce(nullif(new.raw_user_meta_data->>'name',''), nullif(split_part(coalesce(new.email,''),'@',1),''), 'creator');
  safe_username := lower(regexp_replace(suggested_name, '[^a-zA-Z0-9_]', '', 'g'));
  if safe_username = '' then safe_username := 'creator'; end if;
  insert into public.profiles(id,username,display_name,avatar_url)
  values(new.id, safe_username || '_' || substr(replace(new.id::text,'-',''),1,5), suggested_name, new.raw_user_meta_data->>'picture')
  on conflict(id) do nothing;
  return new;
end;
$$;
revoke all on function private.handle_new_user() from public, anon, authenticated;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function private.handle_new_user();

alter table public.profiles enable row level security;
alter table public.follows enable row level security;
alter table public.profile_likes enable row level security;

drop policy if exists "Profiles are viewable by everyone" on public.profiles;
create policy "Profiles are viewable by everyone" on public.profiles for select to anon, authenticated using(true);
drop policy if exists "Users can insert their own profile" on public.profiles;
create policy "Users can insert their own profile" on public.profiles for insert to authenticated with check((select auth.uid())=id);
drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile" on public.profiles for update to authenticated using((select auth.uid())=id) with check((select auth.uid())=id);

drop policy if exists "Follows are publicly readable" on public.follows;
create policy "Follows are publicly readable" on public.follows for select to anon, authenticated using(true);
drop policy if exists "Users manage their own follows" on public.follows;
create policy "Users manage their own follows" on public.follows for insert to authenticated with check((select auth.uid())=follower_id);
drop policy if exists "Users unfollow themselves" on public.follows;
create policy "Users unfollow themselves" on public.follows for delete to authenticated using((select auth.uid())=follower_id);

drop policy if exists "Profile likes are publicly readable" on public.profile_likes;
create policy "Profile likes are publicly readable" on public.profile_likes for select to anon, authenticated using(true);
drop policy if exists "Users can like profiles" on public.profile_likes;
create policy "Users can like profiles" on public.profile_likes for insert to authenticated with check((select auth.uid())=liker_id);
drop policy if exists "Users can remove their own likes" on public.profile_likes;
create policy "Users can remove their own likes" on public.profile_likes for delete to authenticated using((select auth.uid())=liker_id);

grant select on public.profiles,public.follows,public.profile_likes to anon,authenticated;
grant insert,update on public.profiles to authenticated;
grant insert,delete on public.follows,public.profile_likes to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('profile-avatars','profile-avatars',true,2097152,array['image/png','image/jpeg','image/webp'])
on conflict(id) do update set public=true,file_size_limit=2097152,allowed_mime_types=array['image/png','image/jpeg','image/webp'];
drop policy if exists "Avatar images are public" on storage.objects;
create policy "Avatar images are public" on storage.objects for select to anon,authenticated using(bucket_id='profile-avatars');
drop policy if exists "Users upload their own avatar" on storage.objects;
create policy "Users upload their own avatar" on storage.objects for insert to authenticated with check(bucket_id='profile-avatars' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Users update their own avatar" on storage.objects;
create policy "Users update their own avatar" on storage.objects for update to authenticated using(bucket_id='profile-avatars' and (storage.foldername(name))[1]=(select auth.uid())::text) with check(bucket_id='profile-avatars' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Users delete their own avatar" on storage.objects;
create policy "Users delete their own avatar" on storage.objects for delete to authenticated using(bucket_id='profile-avatars' and (storage.foldername(name))[1]=(select auth.uid())::text);

-- Restrict the pre-existing RLS automation helper from being called as a public RPC.
revoke all on function public.rls_auto_enable() from public, anon, authenticated;
