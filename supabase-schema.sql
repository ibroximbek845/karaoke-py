-- VibeStudio Pro account and profile foundation
-- Run this file in Supabase SQL Editor.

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

-- Profile likes are a simple first version of the profile's received-like counter.
-- Video-specific likes can be connected when videos are published/stored online.
create table if not exists public.profile_likes (
  liker_id uuid not null references public.profiles(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (liker_id, profile_id),
  constraint no_self_like check (liker_id <> profile_id)
);

create index if not exists follows_following_idx on public.follows(following_id);
create index if not exists profile_likes_profile_idx on public.profile_likes(profile_id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  suggested_name text;
begin
  suggested_name := coalesce(
    nullif(new.raw_user_meta_data->>'name', ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'creator'
  );

  insert into public.profiles (id, username, display_name, avatar_url)
  values (
    new.id,
    lower(regexp_replace(suggested_name, '[^a-zA-Z0-9_]', '', 'g')) || '_' || substr(replace(new.id::text, '-', ''), 1, 5),
    suggested_name,
    new.raw_user_meta_data->>'picture'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.follows enable row level security;
alter table public.profile_likes enable row level security;

drop policy if exists "Profiles are viewable by everyone" on public.profiles;
create policy "Profiles are viewable by everyone" on public.profiles
  for select using (true);

drop policy if exists "Users can insert their own profile" on public.profiles;
create policy "Users can insert their own profile" on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "Follows are publicly readable" on public.follows;
create policy "Follows are publicly readable" on public.follows
  for select using (true);

drop policy if exists "Users manage their own follows" on public.follows;
create policy "Users manage their own follows" on public.follows
  for insert with check (auth.uid() = follower_id);

drop policy if exists "Users unfollow themselves" on public.follows;
create policy "Users unfollow themselves" on public.follows
  for delete using (auth.uid() = follower_id);

drop policy if exists "Profile likes are publicly readable" on public.profile_likes;
create policy "Profile likes are publicly readable" on public.profile_likes
  for select using (true);

drop policy if exists "Users can like profiles" on public.profile_likes;
create policy "Users can like profiles" on public.profile_likes
  for insert with check (auth.uid() = liker_id);

drop policy if exists "Users can remove their own likes" on public.profile_likes;
create policy "Users can remove their own likes" on public.profile_likes
  for delete using (auth.uid() = liker_id);

-- Public avatar bucket. Only authenticated users may upload/update their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-avatars', 'profile-avatars', true, 2097152, array['image/png','image/jpeg','image/webp'])
on conflict (id) do nothing;

drop policy if exists "Avatar images are public" on storage.objects;
create policy "Avatar images are public" on storage.objects
  for select using (bucket_id = 'profile-avatars');

drop policy if exists "Users upload their own avatar" on storage.objects;
create policy "Users upload their own avatar" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'profile-avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users update their own avatar" on storage.objects;
create policy "Users update their own avatar" on storage.objects
  for update to authenticated
  using (bucket_id = 'profile-avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'profile-avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users delete their own avatar" on storage.objects;
create policy "Users delete their own avatar" on storage.objects
  for delete to authenticated
  using (bucket_id = 'profile-avatars' and (storage.foldername(name))[1] = auth.uid()::text);
