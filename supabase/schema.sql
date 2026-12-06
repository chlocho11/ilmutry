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
alter table public.families add column if not exists zh text;
alter table public.families add column if not exists cover_colour text not null default '#5e2c26';
alter table public.people add column if not exists relation_label text;
alter table public.stories add column if not exists recording_paths text[] not null default '{}';
alter table public.stories add column if not exists told_by text;

create table if not exists public.conversations (
  id uuid primary key,
  family_id uuid not null references public.families(id) on delete cascade,
  person_id uuid not null references public.people(id) on delete cascade,
  chapter_id uuid references public.stories(id) on delete set null,
  status text not null check(status in ('open','saved')), title text, summary text,
  turns jsonb not null default '[]', unfinished_topics text[] not null default '{}',
  recording_paths text[] not null default '{}', started_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists conversations_person on public.conversations(family_id,person_id,updated_at desc);
alter table public.conversations enable row level security;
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
  foreach t in array array['stories','story_people','traits','memories','chats','conversations'] loop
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
  foreach t in array array['people','relations','stories','traits','memories','chats','conversations'] loop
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
  if exists(select 1 from public.family_members where person_id=p_keep) and exists(select 1 from public.family_members where person_id=p_drop)
    then raise exception 'These cards are linked to different accounts'; end if;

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
  update public.conversations  set person_id = p_keep where person_id = p_drop;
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
  public.story_people, public.traits, public.memories, public.chats, public.conversations to authenticated;
revoke update on public.family_members from authenticated;
grant update(display_name,person_id) on public.family_members to authenticated;

create or replace function public.check_book_reference() returns trigger language plpgsql as $$
begin
  if tg_table_name='family_members' then
    if new.person_id is not null then
      perform pg_advisory_xact_lock(hashtextextended(new.person_id::text,0));
      if exists(select 1 from public.family_members where family_id=new.family_id and person_id=new.person_id and user_id<>new.user_id)
        then raise exception 'That card is already linked to another family member'; end if;
    end if;
    if new.person_id is not null and not exists (select 1 from public.people where id=new.person_id and family_id=new.family_id)
      then raise exception 'Choose someone in this family'; end if;
  elsif new.chapter_id is not null and not exists (select 1 from public.stories where id=new.chapter_id and person_id=new.person_id and family_id=new.family_id)
    then raise exception 'Chapter belongs to another storyteller'; end if;
  return new;
end $$;
drop trigger if exists member_person_book on public.family_members;
create trigger member_person_book before insert or update on public.family_members for each row execute function public.check_book_reference();
drop trigger if exists conversation_chapter_book on public.conversations;
create trigger conversation_chapter_book before insert or update on public.conversations for each row execute function public.check_book_reference();

-- One transaction creates the book, the reviewed people, their links and the user's own card.
create or replace function public.create_family_tree(draft jsonb) returns public.families
language plpgsql security definer set search_path=public as $$
declare fid uuid:=(draft->>'requestId')::uuid; own uuid:=(draft->>'selfId')::uuid; f public.families;
  colour text; p jsonb; r jsonb; colours text[]:=array['#5e2c26','#1f3a4a','#3d3a1e','#3a2448','#24402f'];
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  perform pg_advisory_xact_lock(hashtextextended(fid::text,0));
  select * into f from public.families where id=fid;
  if found then
    if f.created_by is distinct from auth.uid() then raise exception 'Invalid family'; end if;
    return f;
  end if;
  select colours[1+(count(*)%5)::integer] into colour from public.family_members where user_id=auth.uid();
  insert into public.families(id,name,zh,cover_colour) values(fid,trim(draft->>'name'),draft->>'zh',colour) returning * into f;
  for p in select value from jsonb_array_elements(draft->'people') loop
    insert into public.people(id,family_id,name,call_name,other_name,born_year,gender,relation_label,is_storyteller)
      values((p->>'id')::uuid,fid,trim(p->>'name'),p->>'call_name',p->>'other_name',(p->>'born_year')::int,coalesce(p->>'gender','u'),p->>'relation_label',true);
  end loop;
  if not exists(select 1 from public.people where id=own and family_id=fid) then raise exception 'Your card is missing'; end if;
  for r in select value from jsonb_array_elements(draft->'relations') loop
    insert into public.relations(family_id,a,b,kind) values(fid,(r->>'a')::uuid,(r->>'b')::uuid,r->>'kind');
  end loop;
  insert into public.family_members(family_id,user_id,person_id,role,display_name)
    select fid,auth.uid(),own,'owner',coalesce(call_name,name) from public.people where id=own;
  return f;
end $$;

create or replace function public.save_tree_person(fid uuid, fields jsonb, parent_id uuid, spouse_id uuid) returns public.people
language plpgsql set search_path=public as $$
declare pid uuid:=coalesce((fields->>'id')::uuid,gen_random_uuid()); p public.people;
begin
  if not public.is_member(fid) then raise exception 'Book unavailable'; end if;
  perform pg_advisory_xact_lock(hashtextextended(fid::text,0));
  insert into public.people(id,family_id,name,call_name,other_name,born_year,gender,relation_label,is_storyteller,birthplace,language)
    values(pid,fid,trim(fields->>'name'),fields->>'call_name',fields->>'other_name',(fields->>'born_year')::int,
      coalesce(fields->>'gender','u'),fields->>'relation_label',true,fields->>'birthplace',fields->>'language')
    on conflict(id) do update set name=excluded.name,call_name=excluded.call_name,other_name=excluded.other_name,
      born_year=excluded.born_year,gender=excluded.gender,relation_label=excluded.relation_label,
      birthplace=coalesce(excluded.birthplace,people.birthplace),language=coalesce(excluded.language,people.language)
    where people.family_id=fid returning * into p;
  if not found then raise exception 'Invalid person'; end if;
  if spouse_id is not null and exists(select 1 from public.relations where family_id=fid and kind='spouse'
    and spouse_id in (a,b) and pid not in (a,b)) then raise exception 'That person already has a spouse'; end if;
  delete from public.relations where family_id=fid and ((kind='parent' and b=pid) or (kind='spouse' and pid in (a,b)));
  if parent_id is not null then
    if exists(with recursive descendants(id) as (select pid union select r.b from public.relations r join descendants d on d.id=r.a where r.kind='parent' and r.family_id=fid)
      select 1 from descendants where id=parent_id) then raise exception 'A descendant cannot be a parent'; end if;
    insert into public.relations(family_id,a,b,kind) values(fid,parent_id,pid,'parent');
  end if;
  if spouse_id is not null then insert into public.relations(family_id,a,b,kind) values(fid,pid,spouse_id,'spouse'); end if;
  return p;
end $$;

create or replace function public.save_story_conversation(record jsonb) returns public.conversations
language plpgsql set search_path=public as $$
declare c public.conversations; prior public.conversations; turn jsonb; matched int:=0;
begin
  select * into c from jsonb_populate_record(null::public.conversations,record);
  perform pg_advisory_xact_lock(hashtextextended(c.id::text,0));
  select * into prior from public.conversations where id=c.id for update;
  if found then
    for turn in select value from jsonb_array_elements(c.turns) loop
      if (prior.turns->matched->>'role')=turn->>'role' and (prior.turns->matched->>'text')=turn->>'text' then matched:=matched+1; end if;
    end loop;
    if matched<>jsonb_array_length(prior.turns) or not prior.recording_paths <@ c.recording_paths then
      raise exception 'This conversation was updated on another device';
    end if;
  end if;
  insert into public.conversations select c.* on conflict(id) do update set
    chapter_id=excluded.chapter_id,status=excluded.status,title=excluded.title,summary=excluded.summary,
    turns=excluded.turns,unfinished_topics=excluded.unfinished_topics,recording_paths=excluded.recording_paths,updated_at=excluded.updated_at
    where conversations.family_id=excluded.family_id and conversations.person_id=excluded.person_id and conversations.updated_at<=excluded.updated_at
    returning * into c;
  if not found then raise exception 'Conversation was updated on another device'; end if;
  return c;
end $$;

create or replace function public.save_conversation_chapters(conversation jsonb, chapters jsonb) returns setof public.stories
language plpgsql set search_path=public as $$
declare c jsonb; s public.stories; first_id uuid; sid uuid; fid uuid:=(conversation->>'family_id')::uuid; pid uuid:=(conversation->>'person_id')::uuid;
begin
  if not public.is_member(fid) or jsonb_array_length(chapters)=0 then raise exception 'Choose a chapter in your book'; end if;
  for c in select value from jsonb_array_elements(chapters) loop
    sid:=coalesce((c->>'id')::uuid,gen_random_uuid());
    select * into s from public.stories where id=sid for update;
    if found and (s.family_id<>fid or s.person_id<>pid) then raise exception 'Invalid chapter'; end if;
    select * into s from jsonb_populate_record(s,c);
    insert into public.stories(id,family_id,person_id,year,approx,is_today,title,place,scene,original,en,ms,summary,ask,status,audio_path,photo_path,recording_paths,chat_id,told_by)
      values(sid,fid,pid,s.year,coalesce(s.approx,false),coalesce(s.is_today,false),s.title,s.place,coalesce(s.scene,'generic'),s.original,s.en,s.ms,s.summary,
        coalesce(s.ask,'[]'),coalesce(s.status,'published'),s.audio_path,s.photo_path,coalesce(s.recording_paths,'{}'),s.chat_id,s.told_by)
      on conflict(id) do update set year=excluded.year,approx=excluded.approx,is_today=excluded.is_today,title=excluded.title,place=excluded.place,
        scene=excluded.scene,original=excluded.original,en=excluded.en,ms=excluded.ms,summary=excluded.summary,ask=excluded.ask,status=excluded.status,
        audio_path=excluded.audio_path,photo_path=excluded.photo_path,recording_paths=excluded.recording_paths,chat_id=excluded.chat_id,told_by=excluded.told_by
      where stories.family_id=fid and stories.person_id=pid returning * into s;
    if not found then raise exception 'Invalid chapter'; end if;
    first_id:=coalesce(first_id,sid);return next s;
  end loop;
  perform public.save_story_conversation(conversation || jsonb_build_object('chapter_id',first_id,'status','saved','updated_at',now()));
end $$;
revoke all on function public.create_family_tree(jsonb),public.save_tree_person(uuid,jsonb,uuid,uuid),public.save_story_conversation(jsonb),public.save_conversation_chapters(jsonb,jsonb) from public;
grant execute on function public.create_family_tree(jsonb),public.save_tree_person(uuid,jsonb,uuid,uuid),public.save_story_conversation(jsonb),public.save_conversation_chapters(jsonb,jsonb) to authenticated;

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
