-- Rooted database schema for Supabase (Postgres).
-- Run this whole file once in Supabase: SQL Editor -> New query -> paste -> Run.
-- It is safe to re-run: tables use "if not exists" and policies/functions are replaced.
--
-- Model: one FAMILY space -> many PEOPLE (each person exists once) -> RELATIONS between
-- people form one shared family tree. STORIES belong to the person whose life they tell,
-- and link (STORY_PEOPLE) to everyone they mention. Every row is private to family members.

create extension if not exists pgcrypto;

-- ---------- tables ----------
create table if not exists public.families (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 80),
  invite_code text not null unique default upper(substr(md5(gen_random_uuid()::text), 1, 6)),
  created_by  uuid references auth.users(id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now()
);

create table if not exists public.people (
  id             uuid primary key default gen_random_uuid(),
  family_id      uuid not null references public.families(id) on delete cascade,
  name           text not null check (char_length(name) between 1 and 80),
  other_name     text,                       -- e.g. Chinese or Tamil script name
  call_name      text,                       -- what the grandchildren call them: Ah Ma, Atuk, Paati
  aliases        text[] not null default '{}',
  born_year      int check (born_year between 1850 and 2100),
  birthplace     text,
  language       text,                       -- the language they tell stories in
  gender         text not null default 'u' check (gender in ('f','m','u')),
  is_storyteller boolean not null default false,
  portrait_line  text,                       -- one-sentence "who they are", written by the AI
  photo_path     text,
  created_by     uuid default auth.uid(),
  created_at     timestamptz not null default now()
);
create index if not exists people_family on public.people(family_id);

create table if not exists public.family_members (
  family_id    uuid not null references public.families(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  role         text not null default 'member' check (role in ('owner','member')),
  display_name text,
  person_id    uuid references public.people(id) on delete set null,  -- "this is me" in the tree
  joined_at    timestamptz not null default now(),
  primary key (family_id, user_id)
);
create index if not exists family_members_user on public.family_members(user_id);

-- kind = 'parent' means a is the parent of b. 'spouse' and 'sibling' are stored with a < b.
create table if not exists public.relations (
  id         uuid primary key default gen_random_uuid(),
  family_id  uuid not null references public.families(id) on delete cascade,
  a          uuid not null references public.people(id) on delete cascade,
  b          uuid not null references public.people(id) on delete cascade,
  kind       text not null check (kind in ('parent','spouse','sibling')),
  created_at timestamptz not null default now(),
  check (a <> b),
  unique (a, b, kind)
);
create index if not exists relations_family on public.relations(family_id);

create table if not exists public.stories (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references public.families(id) on delete cascade,
  person_id   uuid not null references public.people(id) on delete cascade,  -- whose life
  year        int check (year between 1850 and 2100),
  approx      boolean not null default false,
  is_today    boolean not null default false,
  title       text not null check (char_length(title) between 1 and 120),
  place       text,
  scene       text not null default 'generic',
  original    text,      -- their own words, original language
  en          text,
  ms          text,
  summary     text,
  ask         jsonb not null default '[]'::jsonb,   -- follow-up questions for next time
  status      text not null default 'published' check (status in ('draft','published')),
  audio_path  text,      -- storage path of their real voice
  photo_path  text,
  chat_id     uuid,
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists stories_family on public.stories(family_id);
create index if not exists stories_person on public.stories(person_id);

create table if not exists public.story_people (
  story_id  uuid not null references public.stories(id) on delete cascade,
  person_id uuid not null references public.people(id) on delete cascade,
  mention   text,        -- how the story referred to them ("your Ah Kong")
  primary key (story_id, person_id)
);

create table if not exists public.traits (
  id         uuid primary key default gen_random_uuid(),
  family_id  uuid not null references public.families(id) on delete cascade,
  person_id  uuid not null references public.people(id) on delete cascade,
  zh         text,
  en         text not null,
  why        text,
  story_id   uuid references public.stories(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.memories (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references public.families(id) on delete cascade,
  person_id   uuid not null references public.people(id) on delete cascade,
  author_name text,
  body        text not null check (char_length(body) between 1 and 2000),
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now()
);

create table if not exists public.chats (
  id         uuid primary key default gen_random_uuid(),
  family_id  uuid not null references public.families(id) on delete cascade,
  person_id  uuid not null references public.people(id) on delete cascade,
  messages   jsonb not null default '[]'::jsonb,
  status     text not null default 'open' check (status in ('open','done')),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- helpers ----------
create or replace function public.is_member(fid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.family_members where family_id = fid and user_id = auth.uid());
$$;

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists stories_touch on public.stories;
create trigger stories_touch before update on public.stories for each row execute function public.touch_updated_at();
drop trigger if exists chats_touch on public.chats;
create trigger chats_touch before update on public.chats for each row execute function public.touch_updated_at();

-- Relations: both people must be in the row's family; symmetric kinds are stored once (a < b).
create or replace function public.relations_normalise() returns trigger language plpgsql as $$
declare t uuid;
begin
  if (select count(*) from public.people where id in (new.a, new.b) and family_id = new.family_id) <> 2 then
    raise exception 'both people must belong to the same family';
  end if;
  if new.kind in ('spouse','sibling') and new.a > new.b then t := new.a; new.a := new.b; new.b := t; end if;
  return new;
end $$;
drop trigger if exists relations_normalise on public.relations;
create trigger relations_normalise before insert or update on public.relations for each row execute function public.relations_normalise();

-- Stories, links, traits, memories and chats may only point at people of the same family.
create or replace function public.same_family_person() returns trigger language plpgsql as $$
declare fid uuid;
begin
  if tg_table_name = 'story_people' then
    select family_id into fid from public.stories where id = new.story_id;
  else
    fid := new.family_id;
  end if;
  if not exists (select 1 from public.people where id = new.person_id and family_id = fid) then
    raise exception 'person is not in this family';
  end if;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['stories','story_people','traits','memories','chats'] loop
    execute format('drop trigger if exists %I_same_family on public.%I', t, t);
    execute format('create trigger %I_same_family before insert or update on public.%I for each row execute function public.same_family_person()', t, t);
  end loop;
end $$;

-- ---------- row level security ----------
alter table public.families       enable row level security;
alter table public.family_members enable row level security;
alter table public.people         enable row level security;
alter table public.relations      enable row level security;
alter table public.stories        enable row level security;
alter table public.story_people   enable row level security;
alter table public.traits         enable row level security;
alter table public.memories       enable row level security;
alter table public.chats          enable row level security;

drop policy if exists fam_read on public.families;
create policy fam_read on public.families for select to authenticated using (public.is_member(id));
drop policy if exists fam_update on public.families;
create policy fam_update on public.families for update to authenticated
  using (exists (select 1 from public.family_members m where m.family_id = id and m.user_id = auth.uid() and m.role = 'owner'));

drop policy if exists mem_read on public.family_members;
create policy mem_read on public.family_members for select to authenticated using (public.is_member(family_id));
drop policy if exists mem_update_self on public.family_members;
create policy mem_update_self on public.family_members for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists mem_leave on public.family_members;
create policy mem_leave on public.family_members for delete to authenticated using (user_id = auth.uid());

do $$ declare t text; begin
  foreach t in array array['people','relations','stories','traits','memories','chats'] loop
    execute format('drop policy if exists %I_all on public.%I', t, t);
    execute format('create policy %I_all on public.%I for all to authenticated using (public.is_member(family_id)) with check (public.is_member(family_id))', t, t);
  end loop;
end $$;

drop policy if exists story_people_all on public.story_people;
create policy story_people_all on public.story_people for all to authenticated
  using (exists (select 1 from public.stories s where s.id = story_id and public.is_member(s.family_id)))
  with check (exists (select 1 from public.stories s where s.id = story_id and public.is_member(s.family_id)));

-- ---------- RPCs ----------
-- Create a family and become its owner.
create or replace function public.create_family(p_name text, p_display text default null) returns public.families
language plpgsql security definer set search_path = public as $$
declare f public.families;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  insert into public.families(name, created_by) values (coalesce(nullif(trim(p_name),''),'Our family'), auth.uid()) returning * into f;
  insert into public.family_members(family_id, user_id, role, display_name) values (f.id, auth.uid(), 'owner', p_display);
  return f;
end $$;

-- Join with the 6-letter invite code a relative shared.
create or replace function public.join_family(p_code text, p_display text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare fid uuid;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  select id into fid from public.families where invite_code = upper(trim(p_code));
  if fid is null then raise exception 'invite code not found'; end if;
  insert into public.family_members(family_id, user_id, display_name) values (fid, auth.uid(), p_display)
    on conflict (family_id, user_id) do nothing;
  return fid;
end $$;

-- Merge a duplicate person into the one we keep: every story, mention, relation, trait,
-- memory and chat moves over, names become aliases, then the duplicate is deleted.
create or replace function public.merge_people(p_keep uuid, p_drop uuid) returns void
language plpgsql security definer set search_path = public as $$
declare fid uuid;
begin
  select family_id into fid from public.people where id = p_keep;
  if fid is null or not public.is_member(fid) then raise exception 'not allowed'; end if;
  if not exists (select 1 from public.people where id = p_drop and family_id = fid) then raise exception 'people must be in the same family'; end if;
  if p_keep = p_drop then return; end if;

  update public.stories set person_id = p_keep where person_id = p_drop;
  insert into public.story_people(story_id, person_id, mention)
    select story_id, p_keep, mention from public.story_people where person_id = p_drop
    on conflict do nothing;
  delete from public.story_people where person_id = p_drop;

  insert into public.relations(family_id, a, b, kind)
    select family_id,
           case when a = p_drop then p_keep else a end,
           case when b = p_drop then p_keep else b end, kind
    from public.relations
    where (a = p_drop or b = p_drop)
      and (case when a = p_drop then p_keep else a end) <> (case when b = p_drop then p_keep else b end)
    on conflict do nothing;
  delete from public.relations where a = p_drop or b = p_drop;

  update public.traits         set person_id = p_keep where person_id = p_drop;
  update public.memories       set person_id = p_keep where person_id = p_drop;
  update public.chats          set person_id = p_keep where person_id = p_drop;
  update public.family_members set person_id = p_keep where person_id = p_drop;

  update public.people k set
    aliases = array(select distinct x from unnest(k.aliases || d.aliases || array[d.name, d.call_name, d.other_name]) x
                    where x is not null and x <> '' and x <> k.name),
    other_name     = coalesce(k.other_name, d.other_name),
    call_name      = coalesce(k.call_name, d.call_name),
    born_year      = coalesce(k.born_year, d.born_year),
    birthplace     = coalesce(k.birthplace, d.birthplace),
    language       = coalesce(k.language, d.language),
    gender         = case when k.gender = 'u' then d.gender else k.gender end,
    is_storyteller = k.is_storyteller or d.is_storyteller,
    photo_path     = coalesce(k.photo_path, d.photo_path)
  from public.people d where k.id = p_keep and d.id = p_drop;

  delete from public.people where id = p_drop;
end $$;

-- New random invite code (owner only).
create or replace function public.new_invite_code(p_family uuid) returns text
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if not exists (select 1 from public.family_members where family_id = p_family and user_id = auth.uid() and role = 'owner') then
    raise exception 'only the owner can do this';
  end if;
  c := upper(substr(md5(gen_random_uuid()::text), 1, 6));
  update public.families set invite_code = c where id = p_family;
  return c;
end $$;

revoke all on function public.create_family(text, text), public.join_family(text, text), public.merge_people(uuid, uuid), public.new_invite_code(uuid) from public;
grant execute on function public.create_family(text, text), public.join_family(text, text), public.merge_people(uuid, uuid), public.new_invite_code(uuid), public.is_member(uuid) to authenticated;
grant select, insert, update, delete on public.families, public.family_members, public.people, public.relations, public.stories,
  public.story_people, public.traits, public.memories, public.chats to authenticated;

-- ---------- storage: private bucket "media", files kept under <family_id>/... ----------
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public) values ('media', 'media', false) on conflict (id) do nothing;
    execute 'drop policy if exists media_rw on storage.objects';
    execute $p$create policy media_rw on storage.objects for all to authenticated
      using (bucket_id = 'media' and public.is_member(((storage.foldername(name))[1])::uuid))
      with check (bucket_id = 'media' and public.is_member(((storage.foldername(name))[1])::uuid))$p$;
  end if;
end $$;
