-- 0023: the public inbox list is newest first by time and pages by the id of the last row. Rolled back after the run.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = pg_catalog, public, extensions;
select extensions.plan(6);

create temp table t0023 on commit drop as select gen_random_uuid() as receiver_id, gen_random_uuid() as a_id, gen_random_uuid() as b_id, gen_random_uuid() as c_id;
insert into auth.users(id, is_anonymous) select receiver_id, true from t0023;
insert into auth.users(id, is_anonymous) select a_id, true from t0023;
insert into auth.users(id, is_anonymous) select b_id, true from t0023;
insert into auth.users(id, is_anonymous) select c_id, true from t0023;

select set_config('request.jwt.claims', (select jsonb_build_object('sub', a_id, 'role', 'authenticated')::text from t0023), true);
select public.invite_partner('t0023-a', null, (select receiver_id::text from t0023));
select set_config('request.jwt.claims', (select jsonb_build_object('sub', b_id, 'role', 'authenticated')::text from t0023), true);
select public.invite_partner('t0023-b', null, (select receiver_id::text from t0023));
select set_config('request.jwt.claims', (select jsonb_build_object('sub', c_id, 'role', 'authenticated')::text from t0023), true);
select public.invite_partner('t0023-c', null, (select receiver_id::text from t0023));
-- Spread the rows in time so the order is not a tie, and make the id order disagree with the time order.
update public.inbox set version = version + 1, created_at = now() - (random() * interval '1 hour') - interval '1 minute' where owner_user_id = (select receiver_id from t0023);
grant select on t0023 to authenticated;

set local role authenticated;
select set_config('request.jwt.claims', (select jsonb_build_object('sub', receiver_id, 'role', 'authenticated')::text from t0023), true);
create temp table page1 on commit drop as select v, ord from jsonb_array_elements(public.list_partner_inbox(null)) with ordinality t(v, ord);
select extensions.is((select count(*)::int from page1), 3, 'all three pending invitations are listed');
select extensions.ok((select bool_and(a >= b) from (select (v->>'createdAt')::timestamptz a, lead((v->>'createdAt')::timestamptz) over (order by ord) b from page1) s where b is not null), 'newest first');
select extensions.is((select count(*)::int from jsonb_array_elements(public.list_partner_inbox((select v->>'id' from page1 where ord = 1)))), 2, 'the cursor returns only rows after it');
select extensions.is((select count(*)::int from jsonb_array_elements(public.list_partner_inbox((select v->>'id' from page1 where ord = 3)))), 0, 'the cursor at the last row returns nothing');
select extensions.is(public.list_partner_inbox('not-a-uuid')->>'messageKey', 'INVALID_INPUT', 'a malformed cursor is rejected');
select extensions.is(public.list_partner_inbox(gen_random_uuid()::text)->>'messageKey', 'NOT_MEMBER', 'a cursor that is not the caller''s row is rejected');

select * from extensions.finish();
rollback;
