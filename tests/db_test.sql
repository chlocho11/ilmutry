-- Local test of supabase/schema.sql on plain Postgres, with a minimal stand-in for Supabase auth.
\set ON_ERROR_STOP 1
create schema if not exists auth;
create table if not exists auth.users(id uuid primary key);
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
do $$ begin if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if; end $$;
grant usage on schema public, auth to authenticated;
\i supabase/schema.sql
\i supabase/schema.sql
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'),('00000000-0000-0000-0000-00000000000b'),('00000000-0000-0000-0000-00000000000c');

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select name from create_family('Lim family','Tess') \gset
select id as fid, invite_code as code from families \gset
insert into people(id,family_id,name,call_name,born_year,gender,is_storyteller) values
 ('10000000-0000-0000-0000-000000000001',:'fid','Tan Siew Lan','Ah Ma',1945,'f',true),
 ('10000000-0000-0000-0000-000000000002',:'fid','Lim Ah Chai','Ah Kong',1943,'m',false),
 ('10000000-0000-0000-0000-000000000003',:'fid','Ah Kong','Ah Kong',null,'u',false),
 ('10000000-0000-0000-0000-000000000004',:'fid','Papa',null,1970,'m',false);
-- spouse inserted backwards gets normalised; duplicate is rejected by unique
insert into relations(family_id,a,b,kind) values (:'fid','10000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','spouse');
insert into relations(family_id,a,b,kind) values (:'fid','10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000004','parent');
insert into relations(family_id,a,b,kind) values (:'fid','10000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000004','parent');
insert into stories(id,family_id,person_id,year,title) values ('20000000-0000-0000-0000-000000000001',:'fid','10000000-0000-0000-0000-000000000001',1968,'Meeting Ah Kong');
insert into story_people values ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000003','your Ah Kong');
insert into traits(family_id,person_id,en) values (:'fid','10000000-0000-0000-0000-000000000003','Shy');
select a<b as spouse_normalised from relations where kind='spouse';

-- merge the duplicate "Ah Kong" (…03) into Lim Ah Chai (…02)
select merge_people('10000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000003');
select count(*) = 3 as people_left from people;
select count(*) = 2 as parent_rows, bool_and(a in ('10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002')) as repointed from relations where kind='parent';
select person_id = '10000000-0000-0000-0000-000000000002' as mention_moved from story_people;
select aliases from people where id='10000000-0000-0000-0000-000000000002';
select count(*) = 1 as trait_moved from traits where person_id='10000000-0000-0000-0000-000000000002';

-- user B cannot see anything until joining with the code
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select count(*) = 0 as hidden_before_join from people;
select join_family(:'code','Cousin Hao') is not null as joined;
select count(*) = 3 as visible_after_join from people;
-- user C still sees nothing and cannot write into the family
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
select count(*) = 0 as stranger_sees_nothing from stories;
do $$ begin
  insert into people(family_id,name) select id,'x' from families;  -- sees no families, inserts nothing
  begin
    insert into people(family_id,name) values ((select '00000000-0000-0000-0000-000000000000'::uuid),'hack');
    raise exception 'stranger insert should have failed';
  exception when others then if sqlerrm like 'stranger%' then raise; end if; end;
end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$
declare draft jsonb; family public.families; child uuid:=gen_random_uuid(); mom uuid:=gen_random_uuid();
  cid uuid:=gen_random_uuid(); sid uuid:=gen_random_uuid(); conversation jsonb; chapters jsonb;
begin
  draft:=jsonb_build_object('requestId',gen_random_uuid(),'name','Second book','selfId',child,
    'people',jsonb_build_array(jsonb_build_object('id',child,'name','Jia'),jsonb_build_object('id',mom,'name','Mama')),
    'relations',jsonb_build_array(jsonb_build_object('a',mom,'b',child,'kind','parent')));
  family:=create_family_tree(draft);
  perform create_family_tree(draft);
  if (select count(*) from people where family_id=family.id)<>2 then raise exception 'Duplicate setup'; end if;
  perform save_tree_person(family.id,jsonb_build_object('id',child,'name','Jia Hui'),mom,null);
  begin
    perform save_tree_person(family.id,jsonb_build_object('id',mom,'name','Mama'),child,null);
    raise exception 'Cycle was accepted';
  exception when others then if sqlerrm not like 'A descendant%' then raise; end if; end;
  conversation:=jsonb_build_object('id',cid,'family_id',family.id,'person_id',mom,'title','The market','status','open',
    'turns','[]'::jsonb,'recording_paths','[]'::jsonb,'unfinished_topics','[]'::jsonb,'started_at',now(),'updated_at',now());
  perform save_story_conversation(conversation);
  chapters:=jsonb_build_array(jsonb_build_object('id',sid,'title','The market','original','Before dawn','recording_paths',jsonb_build_array('clip-a','clip-b')));
  perform save_conversation_chapters(conversation,chapters);
  perform save_conversation_chapters(conversation,chapters);
  if (select count(*) from stories where id=sid)<>1 or not exists(select 1 from conversations where id=cid and status='saved' and chapter_id=sid)
    then raise exception 'Repeat save failed'; end if;
  if (select cardinality(recording_paths) from stories where id=sid)<>2 then raise exception 'Missing recordings'; end if;
  conversation:=conversation || jsonb_build_object('updated_at',now()+interval '1 second','turns','[{"role":"user","text":"First device"}]'::jsonb);
  perform save_story_conversation(conversation);
  begin
    perform save_story_conversation(conversation || jsonb_build_object('updated_at',now()+interval '1 hour','turns','[{"role":"user","text":"Second device"}]'::jsonb));
    raise exception 'A later clock replaced an existing turn';
  exception when others then if sqlerrm not like '%updated on another device%' then raise; end if; end;
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',true);
  if exists(select 1 from conversations where id=cid) then raise exception 'Private call was visible'; end if;
end $$;
select 'ALL DB TESTS PASSED' as result;
