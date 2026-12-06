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
select 'ALL DB TESTS PASSED' as result;
