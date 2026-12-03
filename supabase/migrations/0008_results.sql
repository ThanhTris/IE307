-- 0008_results: Chốt kết quả, canonical result/writer và Top 3.
-- Bản gộp theo chức năng, xem ADR-032. Bộ migration cũ nằm ở supabase/archive/migrations-2026-11/.
-- Định nghĩa cuối cùng đến từ: 0001_core_schema, 0004_access_policies, 0023_finalize, 0024_history_integration, 0032_canonical_result_storage, 0035_gm20_canonical_writer, 0048_canonical_podium_tiebreak, 0050_preference_ranking, 0051_multi_label_filters, 0055_lobby_ready, 0058_gm42_history_participants, 0064_gm49_delete_account.

begin;
set local check_function_bodies = off;

-- FUNCTION: gm06_canonical.check_history()
CREATE FUNCTION gm06_canonical.check_history() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare h gm06_canonical.histories%rowtype; at_time timestamptz; viewer uuid;
begin
 select * into h from gm06_canonical.histories where history_id=new.history_id;
 if not found then return null; end if;
 select finalized_at into at_time from gm06_canonical.results where result_id=h.result_id;
 select user_id into viewer from gm06_canonical.history_audience where history_id=h.history_id limit 1;
 if not gm06_canonical.history_visible(h.history_id,viewer,at_time) then
  raise sqlstate '23514' using message='GM06_CANONICAL_HISTORY_CONSENT';
 end if;
 return null;
end $$;

-- FUNCTION: gm06_canonical.check_member_count()
CREATE FUNCTION gm06_canonical.check_member_count() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare key uuid; expected int; scored int; fingerprint text; actual text;
begin
 key:=new.result_id;
 select member_count,scored_r1_count,member_fingerprint into expected,scored,fingerprint from gm06_canonical.results where result_id=key for update;
 select encode(sha256(convert_to(key::text||':'||coalesce(string_agg(user_id::text,',' order by user_id),''),'UTF8')),'hex')
 into actual from gm06_canonical.result_members where result_id=key;
 if found and ((select count(*) from gm06_canonical.result_members where result_id=key)<>expected or actual<>fingerprint or (select count(*) from gm06_canonical.result_members where result_id=key and r1_accepted)<>scored) then
  raise sqlstate '23514' using message='GM06_CANONICAL_MEMBER_COUNT';
 end if;
 return null;
end $$;

-- FUNCTION: gm06_canonical.history_receipt()
CREATE FUNCTION gm06_canonical.history_receipt() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog'
    AS $$
begin
 new.write_xid:=pg_current_xact_id();
 insert into gm06_canonical.history_receipts values(new.result_id,new.scope,new.owner_user_id);
 return new;
end $$;

-- FUNCTION: gm06_canonical.history_visible(uuid, uuid, timestamp with time zone)
CREATE FUNCTION gm06_canonical.history_visible(key uuid, viewer uuid, at_time timestamp with time zone) RETURNS boolean
    LANGUAGE sql STABLE
    SET search_path TO 'pg_catalog'
    AS $$
 select exists(select 1 from gm06_canonical.histories h join gm06_canonical.results r using(result_id)
 where h.history_id=key and isfinite(at_time) and at_time>=r.finalized_at
 and h.expires_at>at_time and r.retain_until>at_time and h.expires_at<=r.retain_until
 and exists(select 1 from gm06_canonical.history_audience a where a.history_id=h.history_id and a.user_id=viewer)
 and (select count(*) from gm06_canonical.history_audience a where a.history_id=h.history_id)=
   case when h.scope='personal' then 1 else r.member_count-coalesce((
     select x.deleted_count from gm49_private.history_redactions x where x.history_id=h.history_id),0) end
 and not exists(select 1 from gm06_canonical.history_audience a
  left join public.consents c on c.id=a.consent_id
  where a.history_id=h.history_id and (c.id is null or c.user_id<>a.user_id or
   c.scope<>h.scope||'_history' or not c.enabled or c.revoked_at is not null or
   c.granted_at is null or c.granted_at>r.finalized_at or
   (c.room_id is not null and c.room_id<>r.room_ref_id) or
   (c.expires_at is not null and (c.expires_at<=at_time or c.expires_at<h.expires_at)) or
   (h.scope='personal' and a.user_id<>h.owner_user_id) or
   exists(select 1 from gm21_private.settings s where s.user_id=a.user_id and s.scope=h.scope and not s.enabled))))
$$;

-- FUNCTION: gm06_canonical.immutable()
CREATE FUNCTION gm06_canonical.immutable() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog'
    AS $$
begin raise sqlstate '23514' using message='GM06_CANONICAL_IMMUTABLE'; end $$;

-- FUNCTION: gm06_canonical.keep_consent()
CREATE FUNCTION gm06_canonical.keep_consent() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog'
    AS $$
begin
 if exists(select 1 from auth.users where id=old.user_id) and exists(select 1 from gm06_canonical.history_audience a where a.consent_id=old.id and
  gm06_canonical.history_visible(a.history_id,a.user_id,statement_timestamp())) then return null; end if;
 return old;
end $$;

-- FUNCTION: gm06_canonical.keep_reference()
CREATE FUNCTION gm06_canonical.keep_reference() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog'
    AS $$
begin
 if (tg_table_name='result_refs' and exists(select 1 from gm06_canonical.results where result_id=old.id)) or
    (tg_table_name='room_refs' and exists(select 1 from gm06_canonical.results where room_ref_id=old.id)) then return null; end if;
 return old;
end $$;

-- FUNCTION: gm06_canonical.latest_price(text, uuid)
CREATE FUNCTION gm06_canonical.latest_price(release_id text, dish uuid) RETURNS jsonb
    LANGUAGE sql STABLE
    SET search_path TO 'pg_catalog'
    AS $$
 with latest as (select * from gm06_canonical.price_observations where catalogue_id=release_id and dish_id=dish
  and observed_at=(select max(observed_at) from gm06_canonical.price_observations where catalogue_id=release_id and dish_id=dish))
 select case when count(*)=1 then (select case when amount is null then null else
  jsonb_build_object('amount',amount,'currency',currency,'unit',unit,'sourceRef',source_ref,'servingSize',serving_size,'observedAt',observed_at) end from latest limit 1) else null end from latest
$$;

-- FUNCTION: gm06_canonical.preference_guard()
CREATE FUNCTION gm06_canonical.preference_guard() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog'
    AS $$
begin
 if tg_op='UPDATE' and (new.user_id<>old.user_id or new.version<>old.version+1 or new.updated_at<old.updated_at) then
  raise sqlstate '23514' using message='GM06_CANONICAL_PREFERENCE_VERSION';
 end if;
 if tg_table_name='room_preferences' then
  if tg_op='UPDATE' and new.room_id<>old.room_id then raise sqlstate '23514' using message='GM06_CANONICAL_PREFERENCE_ID'; end if;
  perform 1 from public.rooms where id=new.room_id and state='LOBBY' for update;
  if not found or not exists(select 1 from public.members where room_id=new.room_id and user_id=new.user_id and left_at is null) then
   raise sqlstate '23514' using message='GM06_CANONICAL_PREFERENCE_ROOM';
  end if;
 end if;
 return new;
end $$;

-- FUNCTION: gm06_canonical.price_guard()
CREATE FUNCTION gm06_canonical.price_guard() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog'
    AS $$
begin
 perform 1 from dish_v3_private.catalogues c where c.id=new.catalogue_id and exists(
  select 1 from jsonb_array_elements(c.cards) d where d->>'dishId'=new.dish_id::text) for key share;
 if not found then raise sqlstate '23503' using message='GM06_CANONICAL_PRICE_DISH'; end if;
 return new;
end $$;

-- FUNCTION: gm06_canonical.register_result()
CREATE FUNCTION gm06_canonical.register_result() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog'
    AS $$
declare release dish_v3_private.catalogues%rowtype;
begin
 new.write_xid:=pg_current_xact_id();
 select * into release from dish_v3_private.catalogues where id=new.catalogue_id for key share;
 if not found or release.source_sha<>new.catalogue_sha or exists(
  select 1 from jsonb_array_elements(new.locked_pool) d where not exists(
   select 1 from jsonb_array_elements(release.cards) c where c->>'dishId'=d->>'dishId' and c->>'name'=d->>'name')) then
  raise sqlstate '23514' using message='GM06_CANONICAL_CATALOGUE_MISMATCH';
 end if;
 -- The shared PK rejects collision with any legacy result reference, atomically.
 insert into gm17_private.result_refs values(new.result_id);
 return new;
end $$;

-- FUNCTION: gm06_canonical.same_transaction()
CREATE FUNCTION gm06_canonical.same_transaction() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog'
    AS $$
declare parent_xid xid8;
begin
 if tg_table_name='result_members' then
  select write_xid into parent_xid from gm06_canonical.results where result_id=new.result_id;
 else
  select write_xid into parent_xid from gm06_canonical.histories where history_id=new.history_id;
 end if;
 if parent_xid is distinct from pg_current_xact_id() then
  raise sqlstate '23514' using message='GM06_CANONICAL_ATOMIC_CHILD';
 end if;
 return new;
end $$;

-- FUNCTION: gm06_canonical.unique_uuids(uuid[])
CREATE FUNCTION gm06_canonical.unique_uuids(ids uuid[]) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $$
 select ids is not null and array_position(ids,null) is null
 and cardinality(ids)=(select count(distinct x) from unnest(ids) x)
$$;

-- FUNCTION: gm06_canonical.valid_card(jsonb)
CREATE FUNCTION gm06_canonical.valid_card(c jsonb) RETURNS boolean
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $$
declare k text; a jsonb; v jsonb;
begin
 if jsonb_typeof(c) is distinct from 'object' or
 (select array_agg(key order by key) from jsonb_object_keys(c) key) is distinct from
 array['artwork','categoryIds','categoryLabels','cuisineIds','cuisineLabels','description','dishId','flavor','mealSlots','name','priceReference','roundDishId','temperature'] then return false; end if;
 if jsonb_typeof(c->'dishId')<>'string' or gm19_private.uuid_or_null(c->>'dishId') is null or (c->>'dishId')::uuid::text<>c->>'dishId' or
 jsonb_typeof(c->'roundDishId')<>'string' or gm19_private.uuid_or_null(c->>'roundDishId') is null or (c->>'roundDishId')::uuid::text<>c->>'roundDishId' or
 jsonb_typeof(c->'name')<>'string' or length(btrim(c->>'name')) not between 1 and 256 then return false; end if;
 if c->'description'<>'null'::jsonb and (jsonb_typeof(c->'description')<>'string' or length(c->>'description')>2000) then return false; end if;
 foreach k in array array['categoryIds','categoryLabels','cuisineIds','cuisineLabels','mealSlots'] loop
  a:=c->k;
  if jsonb_typeof(a)<>'array' or jsonb_array_length(a)>100 or
    (select count(*)<>count(distinct value) from jsonb_array_elements(a)) then return false; end if;
  for v in select * from jsonb_array_elements(a) loop
   if jsonb_typeof(v)<>'string' then return false; end if;
   if k in('categoryIds','cuisineIds') and gm19_private.uuid_or_null(v#>>'{}') is null then return false; end if;
   if k in('categoryLabels','cuisineLabels') and length(btrim(v#>>'{}')) not between 1 and 80 then return false; end if;
   if k='mealSlots' and v#>>'{}' not in('breakfast','lunch','dinner','snack') then return false; end if;
  end loop;
 end loop;
 if c->'temperature'<>'null'::jsonb and c->>'temperature' not in('hot','warm','cold','ambient','unknown') then return false; end if;
 -- Closed nested display objects. No raw evidence, location, seed or ballot data.
 if c->'flavor'<>'null'::jsonb and not gm06_private.json_matches(c->'flavor',
 '{"type":"object","required":["spicy","salty","sweet","sour"],"properties":{"spicy":{"type":"object","required":["present","intensity"],"properties":{"present":{"type":["boolean","null"]},"intensity":{"enum":["none","low","medium","high","unknown"]}},"additionalProperties":false},"salty":{"type":"object","required":["present","intensity"],"properties":{"present":{"type":["boolean","null"]},"intensity":{"enum":["none","low","medium","high","unknown"]}},"additionalProperties":false},"sweet":{"type":"object","required":["present","intensity"],"properties":{"present":{"type":["boolean","null"]},"intensity":{"enum":["none","low","medium","high","unknown"]}},"additionalProperties":false},"sour":{"type":"object","required":["present","intensity"],"properties":{"present":{"type":["boolean","null"]},"intensity":{"enum":["none","low","medium","high","unknown"]}},"additionalProperties":false}},"additionalProperties":false}'::jsonb) then return false; end if;
 if not gm06_private.flavor_valid(nullif(c->'flavor','null'::jsonb)) then return false; end if;
 if c->'artwork'<>'null'::jsonb and not gm06_private.json_matches(c->'artwork',
 '{"type":"object","properties":{"uri":{"type":"string","minLength":1,"maxLength":2000},"altText":{"type":"string","minLength":1,"maxLength":300},"attribution":{"type":["string","null"],"maxLength":500}},"required":["uri","altText","attribution"],"additionalProperties":false}'::jsonb) then return false; end if;
 return gm06_canonical.valid_price(c->'priceReference') is true;
end $$;

-- FUNCTION: gm06_canonical.valid_preferences(uuid[], uuid[], text, jsonb, jsonb)
CREATE FUNCTION gm06_canonical.valid_preferences(cuisines uuid[], categories uuid[], temperature text, flavor jsonb, budget jsonb) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $_$
 select coalesce(gm06_canonical.unique_uuids(cuisines) and cardinality(cuisines)<=100
 and gm06_canonical.unique_uuids(categories) and cardinality(categories)<=100
 and (temperature is null or temperature in('hot','warm','cold','ambient','unknown'))
 and (flavor='null'::jsonb or gm06_private.json_matches(flavor,
 '{"type":"object","required":["spicy","salty","sweet","sour"],"properties":{"spicy":{"type":"object","required":["present","intensity"],"properties":{"present":{"type":["boolean","null"]},"intensity":{"enum":["none","low","medium","high","unknown"]}},"additionalProperties":false},"salty":{"type":"object","required":["present","intensity"],"properties":{"present":{"type":["boolean","null"]},"intensity":{"enum":["none","low","medium","high","unknown"]}},"additionalProperties":false},"sweet":{"type":"object","required":["present","intensity"],"properties":{"present":{"type":["boolean","null"]},"intensity":{"enum":["none","low","medium","high","unknown"]}},"additionalProperties":false},"sour":{"type":"object","required":["present","intensity"],"properties":{"present":{"type":["boolean","null"]},"intensity":{"enum":["none","low","medium","high","unknown"]}},"additionalProperties":false},"fatty":{"type":"object","required":["present","intensity"],"properties":{"present":{"type":["boolean","null"]},"intensity":{"enum":["none","low","medium","high","unknown"]}},"additionalProperties":false}},"additionalProperties":false}'::jsonb))
 and gm06_private.flavor_valid(nullif(flavor,'null'::jsonb))
 and (budget='null'::jsonb or gm06_private.json_matches(budget,
 '{"type":"object","properties":{"maximum":{"type":"number","minimum":0},"currency":{"type":"string","pattern":"^[A-Z]{3}$"},"unit":{"type":"string","enum":["portion","item","person","group","kg","menu_item_unspecified"]}},"required":["maximum","currency","unit"],"additionalProperties":false}'::jsonb)),false)
$_$;

-- FUNCTION: gm06_canonical.valid_price(jsonb)
CREATE FUNCTION gm06_canonical.valid_price(p jsonb) RETURNS boolean
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $_$
begin
 if p is null then return false; end if;
 if p='null'::jsonb then return true; end if;
 if jsonb_typeof(p) is distinct from 'object' or
 (select array_agg(k order by k) from jsonb_object_keys(p) k) is distinct from
 array['amount','currency','observedAt','servingSize','sourceRef','unit'] then return false; end if;
 if p->'amount'<>'null'::jsonb and (jsonb_typeof(p->'amount')<>'number' or (p->>'amount')::numeric<0) then return false; end if;
 if p->'currency'<>'null'::jsonb and (jsonb_typeof(p->'currency')<>'string' or p->>'currency'!~'^[A-Z]{3}$') then return false; end if;
 if p->'unit'<>'null'::jsonb and (jsonb_typeof(p->'unit')<>'string' or p->>'unit' not in('portion','item','person','group','kg','menu_item_unspecified')) then return false; end if;
 if p->'sourceRef'<>'null'::jsonb and (jsonb_typeof(p->'sourceRef')<>'string' or length(btrim(p->>'sourceRef')) not between 1 and 500) then return false; end if;
 if p->'servingSize'<>'null'::jsonb and (jsonb_typeof(p->'servingSize')<>'string' or length(p->>'servingSize')>160) then return false; end if;
 if jsonb_typeof(p->'observedAt') is distinct from 'string' then return false; end if;
 return coalesce( p->>'observedAt'~'^\d{4}-\d\d-\d\dT.*(Z|[+-]\d\d:\d\d)$'
 and isfinite((p->>'observedAt')::timestamptz),false);
exception when invalid_datetime_format or datetime_field_overflow or invalid_text_representation then return false;
end $_$;

-- FUNCTION: gm06_canonical.valid_terminal(jsonb, jsonb, uuid, text, text, integer, integer)
CREATE FUNCTION gm06_canonical.valid_terminal(pool jsonb, podium jsonb, winner uuid, status text, reason text, round_no integer, scored integer) RETURNS boolean
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $_$
declare c jsonb; p jsonb; previous_score int; dense int:=0; score int; winners int:=0;
begin
 if status is null or status not in('DECIDED','NO_CONSENSUS') or reason is null or round_no is null or round_no not in(1,2) or scored is null or scored not between 1 and 20 then return false; end if;
 if jsonb_typeof(pool) is distinct from 'array' or jsonb_array_length(pool) not between 5 and 20 or
    jsonb_typeof(podium) is distinct from 'array' then return false; end if;
 for c in select * from jsonb_array_elements(pool) loop
  if gm06_canonical.valid_card(c) is not true then return false; end if;
 end loop;
 if (select count(*)<>count(distinct value->>'dishId') or count(*)<>count(distinct value->>'roundDishId') from jsonb_array_elements(pool)) then return false; end if;
 if status='NO_CONSENSUS' then
  return winner is null and jsonb_array_length(podium)=0 and
   ((reason='EMPTY_INTERSECTION' and round_no=1) or (reason='ALL_REMOVED' and round_no=2));
 end if;
 if status<>'DECIDED' or winner is null or jsonb_array_length(podium) not between 1 and 3 or
 not ((reason='UNANIMOUS_WANT' and round_no=1) or (reason='ACCEPTABLE_FINAL' and round_no=2)) then return false; end if;
 if (select count(*)<>count(distinct value->>'dishId') from jsonb_array_elements(podium)) then return false; end if;
 for p in select * from jsonb_array_elements(podium) loop
  if jsonb_typeof(p)<>'object' or (select array_agg(k order by k) from jsonb_object_keys(p) k) is distinct from array['dishId','isWinner','rank','score'] or
    jsonb_typeof(p->'dishId')<>'string' or gm19_private.uuid_or_null(p->>'dishId') is null or
    jsonb_typeof(p->'isWinner')<>'boolean' or jsonb_typeof(p->'score')<>'number' or
    p->>'score'!~'^(0|[1-9][0-9]*)$' or length(p->>'score')>2 or
    jsonb_typeof(p->'rank')<>'number' or p->>'rank'!~'^[1-3]$' then return false; end if;
  score:=(p->>'score')::int;
  if score>2*scored or (previous_score is not null and score>previous_score) then return false; end if;
  if previous_score is null or score<previous_score then dense:=dense+1; end if;
  if (p->>'rank')::int<>dense or not exists(select 1 from jsonb_array_elements(pool) d where d->>'dishId'=p->>'dishId') then return false; end if;
  if (p->>'isWinner')::boolean then
   if (p->>'dishId')::uuid<>winner or dense<>1 then return false; end if;
   winners:=winners+1;
  elsif (p->>'dishId')::uuid=winner then return false;
  end if;
  previous_score:=score;
 end loop;
 return winners=1;
end $_$;

-- FUNCTION: gm20_canonical_private.apply_tiebreak(uuid, jsonb, text)
CREATE FUNCTION gm20_canonical_private.apply_tiebreak(room_key uuid, decision jsonb, seed_value text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare winner uuid; podium jsonb; winner_wants integer; ballots integer; tier text;
begin
 ballots:=(decision->>'round1BallotCount')::integer;
 winner:=dish_v4_private.pick_winner(room_key,decision->'candidateIds',seed_value);
 select jsonb_agg(jsonb_build_object('dishId',q.id,'score',q.score,'rank',q.rank,'isWinner',q.id=winner::text) order by q.ord) into podium
  from (
   select s.id,s.score,
    dense_rank() over(order by s.score desc) rank,
    row_number() over(order by s.score desc,s.wants desc,s.pace asc nulls last,(s.id=winner::text) desc,s.id collate "C") ord
   from (
    select e.value id,
     coalesce((select sum(case b.votes->>e.value when 'WANT' then 2 when 'OK' then 1 else 0 end)
      from dish_v4_private.ballots b where b.room_id=room_key and b.round=1),0)::integer score,
     (select count(*) from dish_v4_private.ballots b where b.room_id=room_key and b.round=1 and b.votes->>e.value='WANT')::integer wants,
     dish_v4_private.pace_ms(room_key,e.value) pace
    from jsonb_array_elements_text(decision->'eligibleIds') e
   ) s
  ) q where q.ord<=3;
 select count(*) into winner_wants from dish_v4_private.ballots b where b.room_id=room_key and b.round=1 and b.votes->>winner::text='WANT';
 tier:=case when winner_wants=ballots then 'PERFECT' when winner_wants*2>ballots then 'CONSENSUS' else 'COMPROMISE' end;
 return decision||jsonb_build_object('winnerId',winner::text,'topDishes',podium,'matchTier',tier);
end $$;

-- FUNCTION: gm20_canonical_private.atomic_child()
CREATE FUNCTION gm20_canonical_private.atomic_child() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog'
    AS $$
begin
 if not exists(select 1 from gm06_canonical.results r where r.result_id=new.result_id and r.write_xid=pg_current_xact_id()) then
  raise sqlstate '23514' using message='GM20_ATOMIC_CHILD'; end if;
 if tg_table_name='result_round_rows' then
  if not exists(select 1 from gm06_canonical.results r cross join lateral jsonb_array_elements(r.locked_pool) d where r.result_id=new.result_id and d.value->>'dishId'=new.dish_id::text) then
   raise sqlstate '23514' using message='GM20_ROW_MAPPING'; end if;
 end if;
 return new;
end $$;

-- FUNCTION: gm20_canonical_private.canonical_card(jsonb)
CREATE FUNCTION gm20_canonical_private.canonical_card(card jsonb) RETURNS jsonb
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $$
declare result jsonb:=case when jsonb_typeof(card->'flavor')='object' then jsonb_set(card-'origin','{flavor}',(card->'flavor')-'fatty') else card-'origin' end; price jsonb:=card->'priceReference'; art jsonb:=card->'artwork';
begin
 if price<>'null'::jsonb then result:=jsonb_set(result,'{priceReference}',(price-'checkedAt')||jsonb_build_object('observedAt',price->'checkedAt')); end if;
 if art<>'null'::jsonb then result:=jsonb_set(result,'{artwork}',art||jsonb_build_object('attribution',coalesce(art->'attribution','null'::jsonb))); end if;
 if gm06_canonical.valid_card(result) is not true then raise sqlstate '23514' using message='GM20_CARD_ADAPTER'; end if;
 return result;
end $$;

-- FUNCTION: gm20_canonical_private.dispatch(text, jsonb)
CREATE FUNCTION gm20_canonical_private.dispatch(command text, payload jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $_$
declare caller uuid; room_key uuid; r public.rooms%rowtype; s dish_v4_private.sessions%rowtype; c dish_v3_private.catalogues%rowtype;
 request_key text; signature text; old_ack gm20_canonical_private.request_acks%rowtype; answer jsonb; keys text[]; name_value text; room_code text; seed_value text;
 count_value integer; available integer; meal text; desired timestamptz; pref jsonb; consent_value boolean; pool_value jsonb; pool_changed boolean;
 ballot_value jsonb; active_pool jsonb; actual_round integer; pool_version_value bigint; expected bigint; current_revision bigint;
 accepted integer; roster_count integer; result_key uuid; history_key uuid; history_rows jsonb;
 mutating boolean; status_value integer:=400;
begin
 caller:=gm19_private.require_auth();
 if jsonb_typeof(payload) is distinct from 'object' or payload->>'contractVersion'<>'dish-session-v4/roadmap-v2/GM-07.B-supplement' then return dish_v4_private.fail('UNSUPPORTED_CONTRACT_VERSION'); end if;
 if command not in('create','previewJoin','join','snapshot','updateSettings','updatePreferences','getDefaultPreferences','updateDefaultPreferences','start','submit','waiting','finalize','cancel','leave','result','history','deleteHistory') then return dish_v4_private.fail('INVALID_INPUT'); end if;
 keys:=case command
  when 'create' then array['contractVersion','requestId','displayName','settings','preferences']
  when 'previewJoin' then array['contractVersion','requestId','code']
  when 'join' then array['contractVersion','requestId','code','displayName']
  when 'snapshot' then array['contractVersion','roomId']
  when 'updateSettings' then array['contractVersion','requestId','roomId','expectedVersion','settings']
  when 'updatePreferences' then array['contractVersion','requestId','roomId','expectedVersion','preferences']
  when 'getDefaultPreferences' then array['contractVersion']
  when 'updateDefaultPreferences' then array['contractVersion','requestId','expectedRevision','preferences']
  when 'start' then array['contractVersion','requestId','roomId','expectedVersion']
  when 'submit' then array['contractVersion','requestId','roomId','expectedVersion','round','poolVersion','votes']
  when 'waiting' then array['contractVersion','requestId','roomId','expectedVersion','round','poolVersion']
  when 'finalize' then array['contractVersion','requestId','roomId','expectedVersion']
  when 'cancel' then array['contractVersion','requestId','roomId','expectedVersion']
  when 'leave' then array['contractVersion','requestId','roomId','expectedVersion']
  when 'result' then array['contractVersion','roomId']
  when 'history' then array['contractVersion']
  else array['contractVersion','requestId','historyId'] end;
 if exists(select 1 from jsonb_object_keys(payload) k where not k=any(keys)) then return dish_v4_private.fail('UNSUPPORTED_FIELD'); end if;
 if not gm19_private.allow_call('dish_v4_'||command,case when command in('snapshot','history','result','previewJoin') then 120 else 60 end) then return dish_v4_private.fail('RATE_LIMITED','{}',429); end if;
 update gm06_private.reference_epoch set epoch=epoch+1 where singleton;
 perform set_config('dish_v4.writer','on',true);
 mutating:=command not in('snapshot','result','history','previewJoin','getDefaultPreferences');
 if mutating then
  request_key:=payload->>'requestId';
  if jsonb_typeof(payload->'requestId') is distinct from 'string' or request_key is null or request_key !~ '^[A-Za-z0-9_-]{1,128}$' then return dish_v4_private.fail('INVALID_INPUT'); end if;
  signature:=gm19_private.hash_payload(payload);
  select * into old_ack from gm20_canonical_private.request_acks a where a.user_id=caller and a.request_id=request_key;
  if found then
   if old_ack.payload_hash<>signature then return dish_v4_private.fail('REQUEST_ID_REUSED','{}',409); end if;
   return old_ack.response;
  end if;
 end if;

 if command='create' then
  if not(select allow_new_sessions from gm20_canonical_private.configuration where singleton) then return dish_v4_private.fail('UNSUPPORTED_CONTRACT_VERSION'); end if;
  if not exists(select 1 from dish_v4_private.runtime where last_tick>clock_timestamp()-interval '15 seconds') then return dish_v4_private.fail('WORKER_NOT_READY','{}',503); end if;
  if jsonb_typeof(payload->'settings') is distinct from 'object' or not(payload->'settings' ?& array['dishCount','mealSlot','desiredAt'])
    or jsonb_typeof(payload->'preferences') is distinct from 'object'
    or not dish_v4_private.valid_preferences(payload->'preferences') then return dish_v4_private.fail('INVALID_INPUT'); end if;
  if jsonb_typeof(payload->'settings'->'dishCount') is distinct from 'number' or (payload->'settings'->>'dishCount')::numeric<>trunc((payload->'settings'->>'dishCount')::numeric) or (payload->'settings'->>'dishCount')::numeric not between 5 and 20 then return dish_v4_private.fail('INVALID_INPUT'); end if;
  count_value:=(payload->'settings'->>'dishCount')::numeric::integer; meal:=payload->'settings'->>'mealSlot'; name_value:=btrim(payload->>'displayName'); pref:=payload->'preferences';
  if exists(select 1 from jsonb_object_keys(payload->'settings') k where k not in('dishCount','mealSlot','desiredAt'))
    or meal is null or meal not in('breakfast','lunch','dinner','snack') or name_value is null or length(name_value) not between 1 and 24 or name_value~'[[:cntrl:]]' then return dish_v4_private.fail('INVALID_INPUT'); end if;
  desired:=null;
  if payload->'settings' ? 'desiredAt' and jsonb_typeof(payload->'settings'->'desiredAt') not in('string','null') then return dish_v4_private.fail('INVALID_INPUT'); end if;
  if payload->'settings'->>'desiredAt' is not null then begin desired:=(payload->'settings'->>'desiredAt')::timestamptz; exception when others then return dish_v4_private.fail('INVALID_INPUT'); end; end if;
  select * into c from dish_v3_private.catalogues where active;
  if not found then return dish_v4_private.fail('CATALOGUE_NOT_READY','{}',503); end if;
  select count(*) into available from jsonb_array_elements(c.cards) d where d.value->'mealSlots' ? meal;
  if available<count_value then return dish_v4_private.fail('INSUFFICIENT_DISHES',jsonb_build_object('available',available,'requested',count_value),409); end if;
  room_key:=gen_random_uuid(); seed_value:=encode(extensions.gen_random_bytes(4),'hex');
  pool_value:=dish_v4_private.ranked_pool(c.cards,count_value,meal,seed_value,'[]'::jsonb);
  loop room_code:=gm19_private.code(); exit when not exists(select 1 from public.rooms where code=room_code); end loop;
  insert into public.rooms(id,code,host_user_id,state,created_at,updated_at,expires_at,meal_slot,time_hint,budget,avoid_recent,
   anchor_id,coverage_id,radius_m,desired_at,timezone,service_mode,catalogue_version,dataset_version,eligibility_version,context_version,pool_version,
   policy_version,pool_seed,roster_user_ids,consent_snapshot,version)
  values(room_key,room_code,caller,'LOBBY',clock_timestamp(),clock_timestamp(),clock_timestamp()+interval '60 minutes',meal,null,null,false,
   null,null,null,desired,'UTC',null,'1.0.0',null,'dish-only-v4',1,1,'dish-decision-v4',encode(extensions.gen_random_bytes(16),'hex'),array[caller],
   jsonb_build_array(jsonb_build_object('userId',caller,'historyConsent',false)),1);
  insert into public.members(id,room_id,user_id,nickname,ready,history_consent,joined_at,left_at,version)
   values(gen_random_uuid(),room_key,caller,name_value,false,false,clock_timestamp(),null,1);
  insert into dish_v4_private.sessions(room_id,contract_version,policy_version,catalogue_id,catalogue_sha,requested_count,meal_slot,desired_at,settings,initial_pool,pool_seed)
   values(room_key,'dish-session-v4/roadmap-v2/GM-07.B','dish-decision-v4/ADR-019-30PCT-MIN1',c.id,c.source_sha,count_value,meal,desired,payload->'settings',pool_value,seed_value);
  insert into gm20_canonical_private.sessions(room_id) values(room_key);
  insert into dish_v4_private.room_preferences(room_id,user_id,preferences,revision) values(room_key,caller,pref,1);
  answer:=jsonb_build_object('ok',true,'data',jsonb_build_object('roomId',room_key::text,'code',room_code,'version',1,'expiresAt',(select expires_at from public.rooms where id=room_key)));
 elsif command='previewJoin' then
  if jsonb_typeof(payload->'requestId') is distinct from 'string' or payload->>'requestId' !~ '^[A-Za-z0-9_-]{1,128}$' then return dish_v4_private.fail('INVALID_INPUT'); end if;
  if payload->>'code' is null or payload->>'code' !~ '^[A-HJ-NP-Z2-9]{6}$' then return dish_v4_private.fail('INVALID_INPUT'); end if;
  select room_ref.id into room_key from public.rooms room_ref where room_ref.code=payload->>'code' and room_ref.policy_version='dish-decision-v4' and exists(select 1 from gm20_canonical_private.sessions capability where capability.room_id=room_ref.id);
  if room_key is null then return dish_v4_private.fail('ROOM_NOT_FOUND','{}',404); end if;
  select * into r from public.rooms where id=room_key;
  answer:=jsonb_build_object('ok',true,'data',jsonb_strip_nulls(jsonb_build_object('joinable',r.state='LOBBY' and r.expires_at>clock_timestamp() and (select count(*) from public.members where room_id=r.id and left_at is null)<20,
   'roomState',r.state,'memberCount',(select count(*) from public.members where room_id=r.id and left_at is null),'memberLimit',20,
   'mealSlot',r.meal_slot,'dishCount',(select requested_count from dish_v4_private.sessions where room_id=r.id),
   'reasonCode',case when r.expires_at<=clock_timestamp() or r.state='EXPIRED' then 'ROOM_EXPIRED'
     when r.state in('DECIDED','NO_CONSENSUS','CANCELLED') then 'ROOM_TERMINAL'
     when r.state<>'LOBBY' then 'ROOM_LOCKED'
     when (select count(*) from public.members where room_id=r.id and left_at is null)>=20 then 'ROOM_FULL' else null end)));
 elsif command='join' then
  if payload->>'code' is null or payload->>'code' !~ '^[A-HJ-NP-Z2-9]{6}$' then return dish_v4_private.fail('INVALID_INPUT'); end if;
  select id into room_key from public.rooms where code=payload->>'code' and policy_version='dish-decision-v4' and exists(select 1 from gm20_canonical_private.sessions capability where capability.room_id=public.rooms.id);
  if room_key is null then return dish_v4_private.fail('ROOM_NOT_FOUND','{}',404); end if;
  answer:=dish_v4_private.admit_member(room_key,caller,payload->>'displayName');
  elsif command='history' then
   select coalesce(jsonb_agg(jsonb_build_object('historyId',h.history_id::text,'roomId',z.room_ref_id::text,'resultId',z.result_id::text,
    'scope',h.scope,'createdAt',z.finalized_at,'expiresAt',h.expires_at,'finalizedAt',z.finalized_at,'desiredAt',z.planned_meal_at,
    'memberCount',z.member_count,'round1BallotCount',z.scored_r1_count,'result',gm20_canonical_private.result_projection(z.result_id)) order by z.finalized_at desc,h.history_id),'[]'::jsonb)
    into history_rows from gm06_canonical.histories h join gm06_canonical.results z using(result_id)
    where exists(select 1 from gm20_canonical_private.result_round_rows m where m.result_id=z.result_id)
     and gm06_canonical.history_visible(h.history_id,caller,clock_timestamp());
   answer:=jsonb_build_object('ok',true,'data',jsonb_build_object('items',history_rows));
 elsif command='deleteHistory' then
  begin history_key:=(payload->>'historyId')::uuid; exception when others then return dish_v4_private.fail('INVALID_INPUT'); end;
  delete from gm06_canonical.histories h where h.history_id=history_key and gm06_canonical.history_visible(h.history_id,caller,clock_timestamp())
   and exists(select 1 from gm20_canonical_private.result_round_rows m where m.result_id=h.result_id);
  answer:=jsonb_build_object('ok',true,'data',jsonb_build_object('accepted',true));
  elsif command='getDefaultPreferences' then
   select jsonb_build_object('revision',coalesce(p.revision,0),'preferences',coalesce(p.preferences,dish_v4_private.empty_preferences()))
    into answer from (select caller user_id) u left join dish_v4_private.default_preferences p on p.user_id=u.user_id;
   answer:=jsonb_build_object('ok',true,'data',answer);
 elsif command='updateDefaultPreferences' then
  if jsonb_typeof(payload->'expectedRevision') is distinct from 'number' or (payload->>'expectedRevision')::numeric<0 or trunc((payload->>'expectedRevision')::numeric)<>(payload->>'expectedRevision')::numeric or not dish_v4_private.valid_preferences(payload->'preferences') then return dish_v4_private.fail('INVALID_INPUT'); end if;
  expected:=(payload->>'expectedRevision')::bigint;
  select revision into current_revision from dish_v4_private.default_preferences where user_id=caller for update;
  if coalesce(current_revision,0)<>expected then return dish_v4_private.fail('VERSION_CONFLICT','{}',409); end if;
  insert into dish_v4_private.default_preferences(user_id,preferences,revision) values(caller,payload->'preferences',expected+1)
   on conflict(user_id) do update set preferences=excluded.preferences,revision=excluded.revision,updated_at=clock_timestamp();
   answer:=jsonb_build_object('ok',true,'data',jsonb_build_object('accepted',true,'revision',expected+1,'preferences',payload->'preferences'));
 else
  begin room_key:=(payload->>'roomId')::uuid; exception when others then return dish_v4_private.fail('INVALID_INPUT'); end;
  if not exists(select 1 from gm20_canonical_private.sessions capability where capability.room_id=room_key) then return dish_v4_private.fail('CONTRACT_MISMATCH','{}',409); end if;
  if command='snapshot' or command='result' then
   if not exists(select 1 from public.rooms where id=room_key and policy_version='dish-decision-v4') then return dish_v4_private.fail('CONTRACT_MISMATCH','{}',409); end if;
   if not exists(select 1 from public.members where room_id=room_key and user_id=caller and left_at is null) then return dish_v4_private.fail('NOT_MEMBER','{}',403); end if;
    if exists(select 1 from public.rooms where id=room_key and state='EXPIRED')
      or exists(select 1 from public.rooms where id=room_key and expires_at<=clock_timestamp() and state in('LOBBY','ROUND_1','WAITING_1','ROUND_2','WAITING_2')) then return dish_v4_private.fail('ROOM_EXPIRED','{}',410); end if;
   if command='snapshot' then answer:=jsonb_build_object('ok',true,'data',gm20_canonical_private.view(room_key,caller));
    else select gm20_canonical_private.result_projection(capability.result_id) into answer from gm20_canonical_private.sessions capability where capability.room_id=room_key;
    if answer is null then return dish_v4_private.fail('RESULT_NOT_READY','{}',409); end if; answer:=jsonb_build_object('ok',true,'data',answer); end if;
  else
   select * into r from public.rooms where id=room_key and policy_version='dish-decision-v4' for update;
   select * into s from dish_v4_private.sessions where room_id=room_key for update;
   if not found or r.id is null then return dish_v4_private.fail('ROOM_NOT_FOUND','{}',404); end if;
   if not exists(select 1 from public.members where room_id=room_key and user_id=caller and left_at is null) then return dish_v4_private.fail('NOT_MEMBER','{}',403); end if;
   if r.state='EXPIRED' then return dish_v4_private.fail('ROOM_EXPIRED','{}',410); end if;
   if r.expires_at<=clock_timestamp() and r.state in('LOBBY','ROUND_1','WAITING_1','ROUND_2','WAITING_2') then update public.rooms set state='EXPIRED',version=version+1,updated_at=clock_timestamp() where id=room_key; return dish_v4_private.fail('ROOM_EXPIRED','{}',410); end if;
   if command in('updateSettings','start','cancel','finalize') and r.host_user_id<>caller then return dish_v4_private.fail('NOT_HOST','{}',403); end if;
   if command in('updateSettings','updatePreferences','start','cancel','leave','finalize') then
   if jsonb_typeof(payload->'expectedVersion') is distinct from 'number' or (payload->>'expectedVersion')::numeric<>r.version then return dish_v4_private.fail('VERSION_CONFLICT','{}',409); end if;
   end if;
   if command in('submit','waiting') then
    if jsonb_typeof(payload->'expectedVersion') is distinct from 'number'
      or (payload->>'expectedVersion')::numeric<>trunc((payload->>'expectedVersion')::numeric)
      or (payload->>'expectedVersion')::bigint<1 or (payload->>'expectedVersion')::bigint>r.version then return dish_v4_private.fail('VERSION_CONFLICT','{}',409); end if;
   end if;
   if command='updateSettings' then
    if r.state<>'LOBBY' then return dish_v4_private.fail('ROOM_LOCKED','{}',409); end if;
     if jsonb_typeof(payload->'settings') is distinct from 'object' or not(payload->'settings' ?& array['dishCount','mealSlot','desiredAt'])
       or exists(select 1 from jsonb_object_keys(payload->'settings') k where k not in('dishCount','mealSlot','desiredAt'))
       or jsonb_typeof(payload->'settings'->'dishCount') is distinct from 'number' or (payload->'settings'->>'dishCount')::numeric<>trunc((payload->'settings'->>'dishCount')::numeric) or (payload->'settings'->>'dishCount')::numeric not between 5 and 20 then return dish_v4_private.fail('INVALID_INPUT'); end if;
     count_value:=(payload->'settings'->>'dishCount')::numeric::integer; meal:=payload->'settings'->>'mealSlot';
     if meal is null or meal not in('breakfast','lunch','dinner','snack') then return dish_v4_private.fail('INVALID_INPUT'); end if;
     desired:=null;
     if payload->'settings' ? 'desiredAt' and jsonb_typeof(payload->'settings'->'desiredAt') not in('string','null') then return dish_v4_private.fail('INVALID_INPUT'); end if;
     if payload->'settings'->>'desiredAt' is not null then begin desired:=(payload->'settings'->>'desiredAt')::timestamptz; exception when others then return dish_v4_private.fail('INVALID_INPUT'); end; end if;
    select * into c from dish_v3_private.catalogues where id=s.catalogue_id;
    select count(*) into available from jsonb_array_elements(c.cards) d where d.value->'mealSlots' ? meal;
    if available<count_value then return dish_v4_private.fail('INSUFFICIENT_DISHES',jsonb_build_object('available',available,'requested',count_value),409); end if;
    -- Time-only/equivalent settings do not request a new draw. The pinned seed
    -- is independent of room-version/time edits. Catalogue is
    -- pinned at create; preference ranking remains UNSUPPORTED in this wire.
    pool_value:=s.initial_pool;
    if s.requested_count is distinct from count_value or s.meal_slot is distinct from meal then
     pool_value:=dish_v4_private.ranked_pool(c.cards,count_value,meal,s.pool_seed,'[]'::jsonb);
    end if;
    -- Generated row IDs and ordering are not a content change. If all cards
    -- are the same, retain the original IDs AND order rather than re-keying.
    pool_changed:=(select jsonb_agg(value-'roundDishId' order by value->>'dishId' collate "C") from jsonb_array_elements(pool_value))
     is distinct from (select jsonb_agg(value-'roundDishId' order by value->>'dishId' collate "C") from jsonb_array_elements(s.initial_pool));
    if not pool_changed then pool_value:=s.initial_pool; end if;
     update dish_v4_private.sessions set requested_count=count_value,meal_slot=meal,desired_at=desired,settings=payload->'settings',initial_pool=pool_value where room_id=room_key;
    update public.rooms set meal_slot=meal,desired_at=desired,version=version+1,
     pool_version=pool_version+case when pool_changed then 1 else 0 end,updated_at=clock_timestamp() where id=room_key;
     answer:=jsonb_build_object('ok',true,'data',jsonb_build_object('accepted',true,'version',r.version+1,
      'poolVersion',r.pool_version+case when pool_changed then 1 else 0 end,'settings',payload->'settings'));
   elsif command='updatePreferences' then
    if r.state<>'LOBBY' then return dish_v4_private.fail('ROOM_LOCKED','{}',409); end if;
     pref:=payload->'preferences'; if not dish_v4_private.valid_preferences(pref) then return dish_v4_private.fail('INVALID_INPUT'); end if;
    insert into dish_v4_private.room_preferences(room_id,user_id,preferences,revision) values(room_key,caller,pref,1)
     on conflict(room_id,user_id) do update set preferences=excluded.preferences,revision=dish_v4_private.room_preferences.revision+1,updated_at=clock_timestamp();
    update public.rooms set version=version+1,updated_at=clock_timestamp() where id=room_key;
     answer:=jsonb_build_object('ok',true,'data',jsonb_build_object('accepted',true,'version',r.version+1,'poolVersion',r.pool_version));
   elsif command='start' then
    if r.state<>'LOBBY' then return dish_v4_private.fail('INVALID_ROOM_STATE','{}',409); end if;
    if not exists(select 1 from dish_v4_private.runtime where last_tick>clock_timestamp()-interval '15 seconds') then return dish_v4_private.fail('WORKER_NOT_READY','{}',503); end if;
     perform gm21_private.prepare_consents(room_key,r.version);
     select count(*) into roster_count from public.members where room_id=room_key and left_at is null;
    if roster_count<2 then return dish_v4_private.fail('NOT_ENOUGH_MEMBERS','{}',409); end if;
    select array_agg(user_id order by joined_at,user_id),jsonb_agg(jsonb_build_object('userId',user_id::text,'historyConsent',history_consent) order by joined_at,user_id)
     into s.roster,s.consent_snapshot from public.members where room_id=room_key and left_at is null;
    update dish_v4_private.sessions set roster=s.roster,consent_snapshot=s.consent_snapshot where room_id=room_key;
    -- ADR-024: soft preference ranking over the locked roster, equal weight per member, same seed and count.
    select * into c from dish_v3_private.catalogues where id=s.catalogue_id;
    pool_value:=dish_v4_private.ranked_pool(c.cards,s.requested_count,s.meal_slot,s.pool_seed,
     (select coalesce(jsonb_agg(p.preferences order by p.user_id),'[]'::jsonb) from dish_v4_private.room_preferences p where p.room_id=room_key and p.user_id=any(s.roster)));
    pool_changed:=(select jsonb_agg(value-'roundDishId' order by value->>'dishId' collate "C") from jsonb_array_elements(pool_value))
     is distinct from (select jsonb_agg(value-'roundDishId' order by value->>'dishId' collate "C") from jsonb_array_elements(s.initial_pool));
    if pool_changed then update dish_v4_private.sessions set initial_pool=pool_value where room_id=room_key; end if;
    update public.rooms set state='ROUND_1',pool_version=pool_version+case when pool_changed then 1 else 0 end,locked_at=clock_timestamp(),evaluated_at=clock_timestamp(),roster_user_ids=s.roster,consent_snapshot=s.consent_snapshot,
     version=version+1,updated_at=clock_timestamp() where id=room_key;
    answer:=jsonb_build_object('ok',true,'data',gm20_canonical_private.view(room_key,caller));
   elsif command in('submit','waiting') then
    if r.state not in('ROUND_1','WAITING_1','ROUND_2','WAITING_2') then return dish_v4_private.fail('INVALID_ROOM_STATE','{}',409); end if;
    if jsonb_typeof(payload->'round') is distinct from 'number' or (payload->>'round')::integer<>s.round
      or jsonb_typeof(payload->'poolVersion') is distinct from 'number' or (payload->>'poolVersion')::bigint<>r.pool_version then return dish_v4_private.fail('VERSION_CONFLICT','{}',409); end if;
    if s.waiting_started_at is not null and s.waiting_started_at+interval '60 seconds'<=clock_timestamp() then
     perform dish_v4_private.finish(room_key,'TIMEOUT');
     select * into r from public.rooms where id=room_key; select * into s from dish_v4_private.sessions where room_id=room_key;
      if r.state not in('ROUND_1','WAITING_1','ROUND_2','WAITING_2') or s.round<>(payload->>'round')::integer then return dish_v4_private.fail('VERSION_CONFLICT','{}',409); end if;
    end if;
    active_pool:=dish_v4_private.current_pool(s);
    if command='submit' then
     ballot_value:=payload->'votes';
      ballot_value:=dish_v4_private.normalize_votes(ballot_value,active_pool,s.round);
      if ballot_value is null then return dish_v4_private.fail('INCOMPLETE_BALLOT'); end if;
      if s.round=2 and (select count(*) from jsonb_each_text(ballot_value) where value='REMOVE')>greatest(1,(3*jsonb_array_length(active_pool)+9)/10) then return dish_v4_private.fail('REMOVE_LIMIT','{}',409); end if;
     select votes into pref from dish_v4_private.ballots where room_id=room_key and user_id=caller and round=s.round;
     if found and pref is distinct from ballot_value then return dish_v4_private.fail('ALREADY_SUBMITTED','{}',409); end if;
     if not found then
      insert into dish_v4_private.ballots(room_id,user_id,round,votes) values(room_key,caller,s.round,ballot_value);
      update public.rooms set version=version+1,updated_at=clock_timestamp() where id=room_key;
     end if;
     select count(*) into accepted from dish_v4_private.ballots where room_id=room_key and round=s.round;
     if accepted=cardinality(s.roster) then perform dish_v4_private.finish(room_key,'ALL'); end if;
    else
     if not exists(select 1 from dish_v4_private.ballots where room_id=room_key and user_id=caller and round=s.round) then return dish_v4_private.fail('INCOMPLETE_BALLOT'); end if;
      update dish_v4_private.ballots set entered_waiting_at=clock_timestamp() where room_id=room_key and user_id=caller and round=s.round and entered_waiting_at is null;
      update dish_v4_private.sessions set waiting_started_at=coalesce(waiting_started_at,clock_timestamp()) where room_id=room_key;
      update public.rooms set state=case when s.round=1 then 'WAITING_1' else 'WAITING_2' end,version=version+1,updated_at=clock_timestamp()
       where id=room_key and state in('ROUND_1','ROUND_2');
     select count(*) into accepted from dish_v4_private.ballots where room_id=room_key and round=s.round;
     if accepted=cardinality(s.roster) then perform dish_v4_private.finish(room_key,'ALL'); end if;
    end if;
    answer:=jsonb_build_object('ok',true,'data',gm20_canonical_private.view(room_key,caller));
   elsif command='finalize' then
    if r.state in('ROUND_1','ROUND_2') then return dish_v4_private.fail('NOT_READY','{}',409); end if;
    if r.state not in('WAITING_1','WAITING_2') then return dish_v4_private.fail('INVALID_ROOM_STATE','{}',409); end if;
    if s.waiting_started_at is null then return dish_v4_private.fail('NOT_READY','{}',409); end if;
    select count(*) into accepted from dish_v4_private.ballots where room_id=room_key and round=s.round;
    if accepted<=cardinality(s.roster)/2 then return dish_v4_private.fail('NOT_READY','{}',409); end if;
    perform dish_v4_private.finish(room_key,'HOST');
    answer:=jsonb_build_object('ok',true,'data',gm20_canonical_private.view(room_key,caller));
    elsif command='cancel' then
    if r.state<>'LOBBY' then return dish_v4_private.fail('INVALID_ROOM_STATE','{}',409); end if;
    update public.rooms set state='CANCELLED',version=version+1,updated_at=clock_timestamp() where id=room_key;
     answer:=jsonb_build_object('ok',true,'data',jsonb_build_object('accepted',true));
   elsif command='leave' then
    if r.state<>'LOBBY' or r.host_user_id=caller then return dish_v4_private.fail('INVALID_ROOM_STATE','{}',409); end if;
    update public.members set left_at=clock_timestamp(),version=version+1 where room_id=room_key and user_id=caller and left_at is null;
    update public.rooms set roster_user_ids=array_remove(roster_user_ids,caller),version=version+1,updated_at=clock_timestamp() where id=room_key;
     answer:=jsonb_build_object('ok',true,'data',jsonb_build_object('accepted',true));
   else return dish_v4_private.fail('INVALID_INPUT');
   end if;
  end if;
 end if;
 if answer is null then return dish_v4_private.fail('INVALID_INPUT'); end if;
  if mutating and answer->>'ok'='true' then
   if room_key is not null then
    select * into r from public.rooms where id=room_key;
    if command='submit' then
     select * into s from dish_v4_private.sessions where room_id=room_key;
     select accepted_at into desired from dish_v4_private.ballots where room_id=room_key and user_id=caller and round=(payload->>'round')::integer;
     answer:=jsonb_build_object('ok',true,'data',jsonb_build_object('accepted',true,'round',(payload->>'round')::integer,'poolVersion',(payload->>'poolVersion')::bigint,'submittedAt',desired));
    elsif command='waiting' then
     select min(entered_waiting_at) into desired from dish_v4_private.ballots where room_id=room_key and round=(payload->>'round')::integer and entered_waiting_at is not null;
     answer:=jsonb_build_object('ok',true,'data',jsonb_build_object('accepted',true,'round',(payload->>'round')::integer,'poolVersion',(payload->>'poolVersion')::bigint,'waitingStartedAt',desired,'deadline',desired+interval '60 seconds'));
    elsif command='finalize' then
     select * into s from dish_v4_private.sessions where room_id=room_key;
     if r.state='ROUND_2' then
      answer:=jsonb_build_object('ok',true,'data',jsonb_build_object('accepted',true,'outcome','ROUND_ADVANCED','state','ROUND_2','round',2));
     else
      answer:=jsonb_build_object('ok',true,'data',jsonb_build_object('accepted',true,'outcome','TERMINAL','state',r.state,'round',s.round,'resultId',(select capability.result_id::text from gm20_canonical_private.sessions capability where capability.room_id=room_key),'finalizedAt',s.finalized_at));
     end if;
    end if;
    answer:=answer||jsonb_build_object('roomId',room_key::text,'version',r.version,'state',r.state);
   end if;
   insert into gm20_canonical_private.request_acks(user_id,request_id,payload_hash,response,expires_at)
    values(caller,request_key,signature,answer,clock_timestamp()+interval '24 hours');
   answer:=answer||jsonb_build_object('requestId',request_key);
  end if;
 return answer;
exception
 when sqlstate 'PT401' then return dish_v4_private.fail('AUTH_REQUIRED','{}',401);
 when invalid_text_representation or numeric_value_out_of_range then return dish_v4_private.fail('INVALID_INPUT');
 when unique_violation then return dish_v4_private.fail('CONFLICT','{}',409);
end $_$;

-- FUNCTION: gm20_canonical_private.evaluate_v4(jsonb)
CREATE FUNCTION gm20_canonical_private.evaluate_v4(input jsonb) RETURNS jsonb
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $_$
declare roster jsonb; pool jsonb; r1 jsonb; r2 jsonb; eligible jsonb; unanimous jsonb; remaining jsonb; scored jsonb; selected jsonb; candidates jsonb;
 person record; ballot jsonb; scope jsonb; allowed text[]; n int; round_no int; cap int; phase int; best int; wants int; winner text; base jsonb;
begin
 if jsonb_typeof(input) is distinct from 'object' then raise sqlstate '22023' using message='GM20_INVALID_INPUT'; end if;
 if (select array_agg(key order by key) from jsonb_object_keys(input) key) is distinct from array['policyVersion','pool','roster','round','round1','round2','seed']
 or input->>'policyVersion' is distinct from 'dish-decision-v4/ADR-019-30PCT-MIN1'
 or input->'round' is null or input->'round' not in('1'::jsonb,'2'::jsonb)
 or jsonb_typeof(input->'seed') is distinct from 'string' or input->>'seed' !~ '^[0-9a-f]{8}$'
 then raise sqlstate '22023' using message='GM20_INVALID_INPUT'; end if;
 roster:=input->'roster';pool:=input->'pool';r1:=input->'round1';r2:=input->'round2';round_no:=(input->>'round')::numeric::int;
 if gm20_private.valid_ids(roster) is not true or gm20_private.valid_ids(pool) is not true
 or jsonb_typeof(r1) is distinct from 'object' or jsonb_typeof(r2) is distinct from 'object'
 then raise sqlstate '22023' using message='GM20_INVALID_INPUT'; end if;
 if jsonb_array_length(roster) not between 2 and 20 or jsonb_array_length(pool) not between 5 and 20
 then raise sqlstate '22023' using message='GM20_INVALID_INPUT'; end if;
 select jsonb_agg(value order by value collate "C") into pool from jsonb_array_elements_text(pool);
 for phase in 1..2 loop
  if phase=1 then ballot:=r1;scope:=pool;allowed:=array['WANT','OK','NO'];
  else
   select count(*) into n from jsonb_each(r1);
   select coalesce(jsonb_agg(p.value order by p.value collate "C"),'[]'::jsonb) into eligible from jsonb_array_elements_text(pool) p
    where not exists(select 1 from jsonb_each(r1) b where b.value->>p.value='NO');
   select coalesce(jsonb_agg(p.value order by p.value collate "C"),'[]'::jsonb) into unanimous from jsonb_array_elements_text(eligible) p
    where not exists(select 1 from jsonb_each(r1) b where b.value->>p.value<>'WANT');
   cap:=case when round_no=2 then case when jsonb_array_length(eligible)=0 then 0 else greatest(1,(3*jsonb_array_length(eligible)+9)/10) end else null end;
   if round_no=2 and (n=0 or jsonb_array_length(eligible)=0 or jsonb_array_length(unanimous)>0)
   then raise sqlstate '22023' using message='GM20_INVALID_INPUT'; end if;
   ballot:=r2;scope:=case when round_no=2 then eligible else '[]'::jsonb end;allowed:=array['KEEP','REMOVE'];
   if round_no=1 and r2<>'{}'::jsonb then raise sqlstate '22023' using message='GM20_INVALID_INPUT'; end if;
  end if;
  for person in select * from jsonb_each(ballot) loop
   if not roster ? person.key or jsonb_typeof(person.value)<>'object' then raise sqlstate '22023' using message='GM20_INVALID_INPUT'; end if;
   if (select count(*) from jsonb_each(person.value))<>jsonb_array_length(scope)
   or exists(select 1 from jsonb_each(person.value) v where not scope ? v.key or jsonb_typeof(v.value)<>'string' or not(v.value#>>'{}'=any(allowed)))
   or (phase=2 and (select count(*) from jsonb_each(person.value) v where v.value='"REMOVE"'::jsonb)>cap)
   then raise sqlstate '22023' using message='GM20_INVALID_INPUT'; end if;
  end loop;
 end loop;
 base:=jsonb_build_object('policyVersion','dish-decision-v4/ADR-019-30PCT-MIN1','evaluatorVersion','1.0.0','round1BallotCount',n,
  'removalCap',cap,'winnerId',null,'reasonCode',null,'matchTier',null,'scoreVersion',null,'rankingVersion',null,'topDishes','[]'::jsonb);
 if n=0 then return base||jsonb_build_object('status','WAITING','eligibleIds','[]'::jsonb,'candidateIds','[]'::jsonb); end if;
 if jsonb_array_length(eligible)=0 then return base||jsonb_build_object('status','NO_CONSENSUS','eligibleIds','[]'::jsonb,'candidateIds','[]'::jsonb,'reasonCode','EMPTY_INTERSECTION','matchTier','NO_CONSENSUS'); end if;
 if round_no=1 and jsonb_array_length(unanimous)=0 then return base||jsonb_build_object('status','ROUND_2','eligibleIds',eligible,'candidateIds',eligible); end if;
 if round_no=2 and r2='{}'::jsonb then return base||jsonb_build_object('status','WAITING','eligibleIds',eligible,'candidateIds','[]'::jsonb); end if;
 select coalesce(jsonb_agg(p.value order by p.value collate "C"),'[]'::jsonb) into remaining from jsonb_array_elements_text(eligible) p
  where round_no=1 or not exists(select 1 from jsonb_each(r2) b where b.value->>p.value='REMOVE');
 if jsonb_array_length(remaining)=0 then return base||jsonb_build_object('status','NO_CONSENSUS','eligibleIds','[]'::jsonb,'candidateIds','[]'::jsonb,'reasonCode','ALL_REMOVED','matchTier','NO_CONSENSUS'); end if;
 select jsonb_agg(jsonb_build_object('dishId',id,'score',score) order by score desc,id collate "C"),max(score) into scored,best from (
  select p.value id,(select sum(case b.value->>p.value when 'WANT' then 2 when 'OK' then 1 else 0 end)::int from jsonb_each(r1) b) score from jsonb_array_elements_text(remaining) p) q;
 select jsonb_agg(value->>'dishId' order by value->>'dishId' collate "C") into candidates from jsonb_array_elements(scored) where (value->>'score')::int=best;
 winner:=gm20_private.select_winner(candidates,input->>'seed');
 select jsonb_agg(value order by ord) into selected from jsonb_array_elements(scored) with ordinality t(value,ord) where ord<=3;
 if not exists(select 1 from jsonb_array_elements(selected) where value->>'dishId'=winner) then
  select jsonb_agg(value order by ord) into selected from jsonb_array_elements(scored) with ordinality t(value,ord) where ord<=2 or value->>'dishId'=winner;
 end if;
 select jsonb_agg(value||jsonb_build_object('rank',rank,'isWinner',value->>'dishId'=winner) order by (value->>'score')::int desc,value->>'dishId' collate "C") into selected from (
  select value,dense_rank() over(order by (value->>'score')::int desc) rank from jsonb_array_elements(selected)) q;
 select count(*) into wants from jsonb_each(r1) b where b.value->>winner='WANT';
 return base||jsonb_build_object('status','DECIDED','eligibleIds',remaining,'candidateIds',candidates,'winnerId',winner,'topDishes',selected,
  'reasonCode',case when round_no=1 then 'UNANIMOUS_WANT' else 'ACCEPTABLE_FINAL' end,'matchTier',case when wants=n then 'PERFECT' when wants*2>n then 'CONSENSUS' else 'COMPROMISE' end,
  'scoreVersion','want2-ok1-round1-v1','rankingVersion','score-desc-dense-rank-v1');
end $_$;

-- FUNCTION: gm20_canonical_private.finish(uuid, text)
CREATE FUNCTION gm20_canonical_private.finish(room_key uuid, source text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare r public.rooms%rowtype; s dish_v4_private.sessions%rowtype; cap gm20_canonical_private.sessions%rowtype;
 count_current int; count_waiting int; roster_count int; input jsonb; decision jsonb; pool jsonb; seed_value text; key uuid;
 stamp timestamptz:=clock_timestamp(); fingerprint text; locked jsonb;
begin
 update gm06_private.reference_epoch set epoch=epoch+1 where singleton;
 select * into r from public.rooms where id=room_key for update;
 select * into s from dish_v4_private.sessions where room_id=room_key for update;
 select * into cap from gm20_canonical_private.sessions where room_id=room_key for update;
 if not found then return null; end if;
 stamp:=clock_timestamp();
 if cap.result_id is not null then return cap.result_id; end if;
 if r.state not in('ROUND_1','WAITING_1','ROUND_2','WAITING_2') or r.expires_at<=stamp then return null; end if;
 select count(*),count(entered_waiting_at) into count_current,count_waiting from dish_v4_private.ballots where room_id=room_key and round=s.round;
 roster_count:=cardinality(s.roster);
 if count_current=0 then return null; end if;
 if source='ALL' and(count_current<>roster_count or count_waiting<>roster_count) then return null; end if;
 if source='HOST' and(gm19_private.require_auth()<>r.host_user_id or count_current<=roster_count/2 or s.waiting_started_at is null or r.state not in('WAITING_1','WAITING_2')) then return null; end if;
 if source='TIMEOUT' and(s.waiting_started_at is null or s.waiting_started_at+interval '60 seconds'>stamp) then return null; end if;
 if source not in('ALL','HOST','TIMEOUT') then raise sqlstate '22023' using message='GM20_INVALID_FINALIZE_SOURCE'; end if;
 input:=jsonb_build_object('policyVersion',s.policy_version,'roster',to_jsonb(s.roster),
  'pool',(select jsonb_agg(value->>'dishId') from jsonb_array_elements(s.initial_pool)), 'round',s.round,
  'round1',coalesce((select jsonb_object_agg(user_id::text,votes) from dish_v4_private.ballots where room_id=room_key and round=1),'{}'::jsonb),
  'round2',coalesce((select jsonb_object_agg(user_id::text,votes) from dish_v4_private.ballots where room_id=room_key and round=2),'{}'::jsonb),'seed','00000000');
 decision:=gm20_canonical_private.evaluate_v4(input);
 if decision->>'status'='WAITING' then return null; end if;
 perform set_config('dish_v4.writer','on',true);
 if decision->>'status'='ROUND_2' then
  select jsonb_agg(jsonb_set(value,'{roundDishId}',to_jsonb(gen_random_uuid()::text)) order by value->>'dishId' collate "C") into pool
   from jsonb_array_elements(s.initial_pool) where decision->'eligibleIds' ? (value->>'dishId');
  update dish_v4_private.sessions set round=2,round_pool=pool,waiting_started_at=null where room_id=room_key;
  update public.rooms set state='ROUND_2',version=version+1,pool_version=pool_version+1,updated_at=stamp where id=room_key;
  return null;
 end if;
 -- Independent secure terminal seed, generated only when a terminal result is written.
 seed_value:=encode(extensions.gen_random_bytes(4),'hex');
 decision:=gm20_canonical_private.evaluate_v4(jsonb_set(input,'{seed}',to_jsonb(seed_value)));
 if decision->>'status'='DECIDED' then decision:=gm20_canonical_private.apply_tiebreak(room_key,decision,seed_value); end if;
 key:=gen_random_uuid();
 select encode(sha256(convert_to(key::text||':'||string_agg(u::text,',' order by u),'UTF8')),'hex') into fingerprint from unnest(s.roster) u;
 select jsonb_agg(gm20_canonical_private.canonical_card(value) order by ord) into locked from jsonb_array_elements(s.initial_pool) with ordinality t(value,ord);
 -- Canonical's register_result trigger is the ONLY shared registry insert.
 insert into gm06_canonical.results(result_id,room_ref_id,catalogue_id,catalogue_sha,storage_version,policy_version,score_version,ranking_version,status,reason,terminal_round,winner_dish_id,locked_pool,top_dishes,member_count,member_fingerprint,scored_r1_count,meal_slot,planned_meal_at,finalized_at,retain_until)
 values(key,room_key,s.catalogue_id,s.catalogue_sha,'GM06.3',s.policy_version,'want2-ok1-round1-v1','score-desc-dense-rank-v1',decision->>'status',decision->>'reasonCode',s.round,(decision->>'winnerId')::uuid,locked,decision->'topDishes',roster_count,fingerprint,(decision->>'round1BallotCount')::int,s.meal_slot,s.desired_at,stamp,stamp+interval '30 days');
 insert into gm06_canonical.result_members select key,u,exists(select 1 from dish_v4_private.ballots b where b.room_id=room_key and b.round=1 and b.user_id=u) from unnest(s.roster) u;
 insert into gm20_canonical_private.result_round_rows select key,(value->>'dishId')::uuid,(value->>'roundDishId')::uuid from jsonb_array_elements(dish_v4_private.current_pool(s));
 insert into gm20_canonical_private.selection_secrets values(key,seed_value,'u32-murmur3-rejection-v1');
 perform gm20_canonical_private.save_history(room_key,key,s.roster,s.consent_snapshot,r.locked_at,stamp);
 insert into gm20_canonical_private.terminal_outbox(result_id,room_ref_id,status,contract_version,created_at,expires_at)
  values(key,room_key,decision->>'status',cap.contract_version,stamp,stamp+interval '7 days');
 insert into gm20_canonical_private.outbox_audience select key,u from unnest(s.roster) u;
 update gm20_canonical_private.sessions set result_id=key where room_id=room_key;
 update dish_v4_private.sessions set finalized_at=stamp where room_id=room_key;
 update public.rooms set state=decision->>'status',version=version+1,updated_at=stamp where id=room_key;
 return key;
end $$;

-- FUNCTION: gm20_canonical_private.result_projection(uuid)
CREATE FUNCTION gm20_canonical_private.result_projection(key uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
 select jsonb_build_object('contractVersion','dish-session-v4/roadmap-v2/GM-07.B-supplement','resultId',r.result_id::text,'policyVersion',r.policy_version,
  'status',r.status,'reasonCode',r.reason,'round',r.terminal_round,'finalizedAt',r.finalized_at,'round1BallotCount',r.scored_r1_count,
  'winner',(select gm20_canonical_private.wire_card(c.value,m.round_dish_id) from jsonb_array_elements(r.locked_pool) c join gm20_canonical_private.result_round_rows m on m.result_id=r.result_id and m.dish_id=(c.value->>'dishId')::uuid where m.dish_id=r.winner_dish_id),
  'scoreVersion',case when r.status='DECIDED' then r.score_version else null end,'rankingVersion',case when r.status='DECIDED' then r.ranking_version else null end,
  'topDishes',coalesce((select jsonb_agg(jsonb_build_object('dish',gm20_canonical_private.wire_card(c.value,m.round_dish_id),'score',p.value->'score','rank',p.value->'rank','isWinner',p.value->'isWinner') order by p.ord)
   from jsonb_array_elements(r.top_dishes) with ordinality p(value,ord) join lateral jsonb_array_elements(r.locked_pool) c on c.value->>'dishId'=p.value->>'dishId'
   join gm20_canonical_private.result_round_rows m on m.result_id=r.result_id and m.dish_id=(p.value->>'dishId')::uuid),'[]'::jsonb))
 from gm06_canonical.results r where r.result_id=key and r.retain_until>statement_timestamp()
$$;

-- FUNCTION: gm20_canonical_private.save_history(uuid, uuid, uuid[], jsonb, timestamp with time zone, timestamp with time zone)
CREATE FUNCTION gm20_canonical_private.save_history(room_key uuid, result_key uuid, roster uuid[], snapshot jsonb, locked_at timestamp with time zone, stamp timestamp with time zone) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
begin
 perform gm20_canonical_private.save_history_before_gm42(room_key,result_key,roster,snapshot,locked_at,stamp);
 insert into gm42_private.history_names(history_id,participants)
 select h.history_id,n.participants
 from gm06_canonical.histories h cross join gm42_private.locked_names n
 where h.result_id=result_key and h.scope='group' and n.room_id=room_key
   and cardinality(n.consent_ids)=cardinality(roster)
   and not exists(select 1 from gm06_canonical.history_audience a where a.history_id=h.history_id
    and not (a.consent_id=any(n.consent_ids)));
end $$;

-- FUNCTION: gm20_canonical_private.save_history_before_gm42(uuid, uuid, uuid[], jsonb, timestamp with time zone, timestamp with time zone)
CREATE FUNCTION gm20_canonical_private.save_history_before_gm42(room_key uuid, result_key uuid, roster uuid[], snapshot jsonb, locked_at timestamp with time zone, stamp timestamp with time zone) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare scope_value text; person uuid; granted jsonb; consent_key uuid; until_time timestamptz; expiry timestamptz; hid uuid;
begin
 perform 1 from public.consents c where c.user_id=any(roster) order by c.id for update;
 foreach scope_value in array array['personal','group'] loop
  granted:='{}';expiry:=stamp+interval '30 days';
  foreach person in array roster loop
   consent_key:=null;until_time:=null;
   if exists(select 1 from jsonb_array_elements(snapshot) d where d.value->>'userId'=person::text and d.value->>(scope_value||'HistoryConsent')='true')
   and dish_v4_private.has_locked_history_consent(room_key,person,scope_value,locked_at) then
    select c.id,c.expires_at into consent_key,until_time from public.consents c
     where c.user_id=person and c.scope=scope_value||'_history' and (c.room_id=room_key or(c.room_id is null and not c.retention_detached))
      and c.enabled and c.revoked_at is null and c.granted_at<=locked_at and(c.expires_at is null or c.expires_at>stamp)
      and exists(select 1 from gm21_private.settings st where st.user_id=person and st.scope=scope_value and st.enabled)
     order by (c.room_id=room_key) desc nulls last,c.id limit 1;
   end if;
   if consent_key is null then continue; end if;
   granted:=granted||jsonb_build_object(person::text,consent_key::text);
   if scope_value='personal' then
    hid:=gen_random_uuid();
    insert into gm06_canonical.histories(history_id,result_id,scope,owner_user_id,expires_at)
     values(hid,result_key,'personal',person,least(stamp+interval '30 days',coalesce(until_time,'infinity'::timestamptz)));
    insert into gm06_canonical.history_audience values(hid,result_key,person,consent_key);
   else expiry:=least(expiry,coalesce(until_time,'infinity'::timestamptz)); end if;
  end loop;
  if scope_value='group' and (select count(*) from jsonb_each(granted))=cardinality(roster) then
   hid:=gen_random_uuid();
   insert into gm06_canonical.histories(history_id,result_id,scope,owner_user_id,expires_at) values(hid,result_key,'group',null,expiry);
   insert into gm06_canonical.history_audience select hid,result_key,key::uuid,(value#>>'{}')::uuid from jsonb_each(granted);
  end if;
 end loop;
end $$;

-- FUNCTION: gm20_canonical_private.view(uuid, uuid)
CREATE FUNCTION gm20_canonical_private.view(room_key uuid, caller uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
 select q.v||jsonb_build_object('members',coalesce((
   select jsonb_agg(m.value||jsonb_build_object('ready',coalesce(x.user_id=r.host_user_id or x.ready,false)) order by m.ordinality)
   from jsonb_array_elements(q.v->'members') with ordinality m
   left join public.members x on x.room_id=room_key and x.user_id::text=m.value->>'userId' and x.left_at is null),'[]'::jsonb))
 from (select gm20_canonical_private.view_before_ready(room_key,caller) v) q
 join public.rooms r on r.id=room_key
$$;

-- FUNCTION: gm20_canonical_private.view_before_ready(uuid, uuid)
CREATE FUNCTION gm20_canonical_private.view_before_ready(room_key uuid, caller uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
 select dish_v4_private.view(room_key,caller)||jsonb_build_object('contractVersion',c.contract_version,'result',gm20_canonical_private.result_projection(c.result_id))
 from gm20_canonical_private.sessions c where c.room_id=room_key
$$;

-- FUNCTION: gm20_canonical_private.wire_card(jsonb, uuid)
CREATE FUNCTION gm20_canonical_private.wire_card(card jsonb, row_key uuid) RETURNS jsonb
    LANGUAGE sql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $$
 select jsonb_set(card,'{roundDishId}',to_jsonb(row_key::text))||jsonb_build_object('priceReference',
 case when card->'priceReference'='null'::jsonb then 'null'::jsonb else ((card->'priceReference')-'observedAt')||jsonb_build_object('checkedAt',card->'priceReference'->'observedAt') end)
$$;

-- FUNCTION: gm20_private.complete(jsonb, jsonb, jsonb)
CREATE FUNCTION gm20_private.complete(m jsonb, roster jsonb, pool jsonb) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $$
 select not exists(select 1 from jsonb_array_elements_text(roster) r cross join jsonb_array_elements_text(pool) p where m->r.value->>p.value is null or m->r.value->>p.value='UNSET')
$$;

-- FUNCTION: gm20_private.decide(jsonb)
CREATE FUNCTION gm20_private.decide(input jsonb) RETURNS jsonb
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $_$
declare evaluated jsonb;
begin
 if jsonb_typeof(input) is distinct from 'object' then return gm20_private.invalid(gm20_private.issue('INVALID_INPUT','')); end if;
 if jsonb_typeof(input->'seed') is distinct from 'string' or input->>'seed' !~ '^[0-9a-f]{8}$' then return gm20_private.invalid(gm20_private.issue('INVALID_INPUT','/seed')); end if;
 evaluated:=gm20_private.evaluate(input-'seed');
 if evaluated->>'status'='DECISION_READY' then return evaluated||jsonb_build_object('status','DECISION_SELECTED','winnerId',gm20_private.select_winner(evaluated->'candidateIds',input->>'seed')); end if;
 return evaluated;
end $_$;

-- FUNCTION: gm20_private.engine_input(uuid, integer)
CREATE FUNCTION gm20_private.engine_input(room_key uuid, round_value integer) RETURNS jsonb
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
 select jsonb_build_object('policyVersion',r.policy_version,'roster',r.roster_user_ids,'pool',(select jsonb_agg(choice_id::text order by choice_id::text collate "C") from public.round_dishes where room_id=r.id and round=1),'round',round_value,'round1',coalesce((select jsonb_object_agg(user_id::text,ballot) from (select m.user_id,jsonb_object_agg(rd.choice_id::text,v.value) ballot from public.submissions s join public.members m on m.id=s.member_id join public.votes v on v.submission_id=s.id join public.round_dishes rd on rd.id=v.round_dish_id where s.room_id=r.id and s.round=1 group by m.user_id) b),'{}'::jsonb)) || case when round_value=2 then jsonb_build_object('round2',coalesce((select jsonb_object_agg(user_id::text,ballot) from (select m.user_id,jsonb_object_agg(rd.choice_id::text,v.value) ballot from public.submissions s join public.members m on m.id=s.member_id join public.votes v on v.submission_id=s.id join public.round_dishes rd on rd.id=v.round_dish_id where s.room_id=r.id and s.round=2 group by m.user_id) b),'{}'::jsonb)) else '{}'::jsonb end from public.rooms r where r.id=room_key
$$;

-- FUNCTION: gm20_private.error(text, integer, uuid, text)
CREATE FUNCTION gm20_private.error(code text, status integer, room uuid DEFAULT NULL::uuid, request_id text DEFAULT NULL::text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
begin
 perform set_config('response.status',status::text,true);
 return jsonb_strip_nulls(jsonb_build_object('ok',false,'messageKey',code,'requestId',request_id,'roomId',room,'error',jsonb_build_object('messageKey',code),'retryAfterSeconds',case when status=429 then 60 else null end));
end $$;

-- FUNCTION: gm20_private.evaluate(jsonb)
CREATE FUNCTION gm20_private.evaluate(input jsonb) RETURNS jsonb
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $$
declare issues jsonb:='[]'; k text; roster jsonb; pool jsonb; m jsonb; a jsonb; u jsonb; s jsonb; top_ids jsonb; w integer; n integer; best integer; base jsonb:=jsonb_build_object('policyVersion','decision-v2');
begin
 if jsonb_typeof(input) is distinct from 'object' then return gm20_private.invalid(gm20_private.issue('INVALID_INPUT','')); end if;
 for k in select jsonb_object_keys(input) loop
  if not k=any(array['policyVersion','roster','pool','round','round1','round2']) then issues:=issues||gm20_private.issue('INVALID_INPUT','/'||gm20_private.pointer(k)); end if;
 end loop;
 if input->'policyVersion' is distinct from '"decision-v2"'::jsonb then issues:=issues||gm20_private.issue('INVALID_INPUT','/policyVersion'); end if;
 if input->'round' is null or input->'round' not in ('1'::jsonb,'2'::jsonb) then issues:=issues||gm20_private.issue('INVALID_INPUT','/round'); end if;
 if not gm20_private.valid_ids(input->'roster') then issues:=issues||gm20_private.issue('INVALID_INPUT','/roster'); end if;
 if not gm20_private.valid_ids(input->'pool') then issues:=issues||gm20_private.issue('INVALID_INPUT','/pool'); end if;
 if jsonb_array_length(issues)>0 then return gm20_private.invalid(issues); end if;
 roster:=input->'roster'; select jsonb_agg(value order by value collate "C") into pool from jsonb_array_elements_text(input->'pool'); m:=input->'round1';
 issues:=gm20_private.matrix_issues(m,roster,pool,array['WANT','OK','NO','UNSET'],'/round1');
 if input ? 'round2' then
  if input->'round'<>'2'::jsonb then issues:=issues||gm20_private.issue('INVALID_INPUT','/round2'); end if;
  issues:=issues||gm20_private.matrix_issues(input->'round2',roster,pool,array['KEEP','REMOVE','UNSET'],'/round2');
 end if;
 if jsonb_array_length(issues)>0 then return gm20_private.invalid(issues); end if;
 if not gm20_private.complete(m,roster,pool) then return base||jsonb_build_object('status','WAITING','candidateIds','[]'::jsonb,'waitingRound',1,'reasonCode','INCOMPLETE_BALLOT'); end if;
 select coalesce(jsonb_agg(p.value order by p.value collate "C"),'[]') into u from jsonb_array_elements_text(pool) p where not exists(select 1 from jsonb_array_elements_text(roster) r where m->r.value->>p.value<>'WANT');
 select coalesce(jsonb_agg(p.value order by p.value collate "C"),'[]') into a from jsonb_array_elements_text(pool) p where not exists(select 1 from jsonb_array_elements_text(roster) r where m->r.value->>p.value='NO');
 if input->'round'='2'::jsonb and (jsonb_array_length(u)>0 or jsonb_array_length(a)=0) then return gm20_private.invalid(gm20_private.issue('INVALID_INPUT','/round')); end if;
 if jsonb_array_length(u)>0 then return base||jsonb_build_object('status','DECISION_READY','candidateIds',u,'reasonCode','UNANIMOUS_WANT','matchTier','PERFECT'); end if;
 if jsonb_array_length(a)=0 then return base||jsonb_build_object('status','NO_CONSENSUS','candidateIds','[]'::jsonb,'reasonCode','EMPTY_INTERSECTION','matchTier','NO_CONSENSUS'); end if;
 if input->'round'='1'::jsonb then return base||jsonb_build_object('status','ROUND_2','candidateIds',a); end if;
 m:=coalesce(input->'round2','{}'); issues:=gm20_private.matrix_issues(m,roster,a,array['KEEP','REMOVE','UNSET'],'/round2');
 if jsonb_array_length(issues)>0 then return gm20_private.invalid(issues); end if;
 if not gm20_private.complete(m,roster,a) then return base||jsonb_build_object('status','WAITING','candidateIds','[]'::jsonb,'waitingRound',2,'reasonCode','INCOMPLETE_BALLOT'); end if;
 select coalesce(jsonb_agg(p.value order by p.value collate "C"),'[]') into s from jsonb_array_elements_text(a) p where not exists(select 1 from jsonb_array_elements_text(roster) r where m->r.value->>p.value<>'KEEP');
 if jsonb_array_length(s)=0 then return base||jsonb_build_object('status','NO_CONSENSUS','candidateIds','[]'::jsonb,'reasonCode','ALL_REMOVED','matchTier','NO_CONSENSUS'); end if;
 select max((select count(*) from jsonb_array_elements_text(roster) r where input->'round1'->r.value->>p.value='WANT')) into best from jsonb_array_elements_text(s) p;
 select jsonb_agg(p.value order by p.value collate "C") into top_ids from jsonb_array_elements_text(s) p where (select count(*) from jsonb_array_elements_text(roster) r where input->'round1'->r.value->>p.value='WANT')=best;
 n:=jsonb_array_length(roster); w:=best;
 return base||jsonb_build_object('status','DECISION_READY','candidateIds',top_ids,'reasonCode','ACCEPTABLE_FINAL','matchTier',case when w=n then 'PERFECT' when 2*w>n then 'CONSENSUS' else 'COMPROMISE' end);
end $$;

-- FUNCTION: gm20_private.finalize(uuid, integer)
CREATE FUNCTION gm20_private.finalize(room_key uuid, round_value integer) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare r public.rooms%rowtype; evaluated jsonb; old_row public.round_dishes%rowtype; new_id uuid; result_key uuid; winner uuid; choice text; seed text; event_key uuid; person uuid; now_at timestamptz:=clock_timestamp(); pos integer:=0;
begin
 select * into r from public.rooms where id=room_key for update;
 if r.state not in ('ROUND_1','ROUND_2') then raise exception 'Private finalize state invariant'; end if;
 evaluated:=gm20_private.evaluate(gm20_private.engine_input(room_key,round_value));
 if evaluated->>'status'='WAITING' then return null; end if;
 if evaluated->>'status'='ROUND_2' then
  for old_row in select * from public.round_dishes where room_id=room_key and round=1 and evaluated->'candidateIds' ? choice_id::text order by ordinal loop
   new_id:=gen_random_uuid();
   insert into public.round_dishes(id,room_id,round,choice_id,dish_id,variant,offering_id,venue_id,ordinal,dataset_version,schedule_id,schedule_version,effective_profile,price,pool_version,version)
   values(new_id,room_key,2,old_row.choice_id,old_row.dish_id,old_row.variant,old_row.offering_id,old_row.venue_id,pos,old_row.dataset_version,old_row.schedule_id,old_row.schedule_version,old_row.effective_profile,old_row.price,r.pool_version+1,1);
   insert into gm19_private.pool_snapshots select new_id,jsonb_set(projection,'{roundDishId}',to_jsonb(new_id::text)) from gm19_private.pool_snapshots where round_dish_id=old_row.id;
   pos:=pos+1;
  end loop;
  update public.rooms set state='ROUND_2',pool_version=pool_version+1,version=version+1,updated_at=now_at where id=room_key;
  return null;
 end if;
 if evaluated->>'status' not in ('DECISION_READY','NO_CONSENSUS') then raise exception 'Private decision invariant'; end if;
 result_key:=gen_random_uuid();
 if evaluated->>'status'='DECISION_READY' then
  seed:=encode(extensions.gen_random_bytes(4),'hex'); choice:=gm20_private.select_winner(evaluated->'candidateIds',seed);
  select id into strict winner from public.round_dishes where room_id=room_key and round=round_value and choice_id=choice::uuid;
 end if;
 insert into public.results(id,room_id,winner_round_dish_id,reason_code,match_tier,policy_version,tied_choice_ids,finalized_at,version)
 values(result_key,room_key,winner,evaluated->>'reasonCode',evaluated->>'matchTier',r.policy_version,array(select value::uuid from jsonb_array_elements_text(evaluated->'candidateIds')),now_at,1);
 if seed is not null then insert into gm20_private.decision_seeds values(result_key,seed,'u32-murmur3-rejection-v1'); end if;
 perform gm20_private.write_history(room_key,result_key);
 event_key:=gen_random_uuid();
 insert into public.events(id,kind,room_id,invitation_id,result_id,recipient_user_ids,dedupe_key,created_at,expires_at,version)
 values(event_key,'ROOM_RESULT_READY',room_key,null,result_key,r.roster_user_ids,'gm20-result:'||result_key,now_at,now_at+interval '7 days',1);
 foreach person in array r.roster_user_ids loop
  insert into public.inbox(id,owner_user_id,event_id,read_at,created_at,expires_at,version) values(gen_random_uuid(),person,event_key,null,now_at,now_at+interval '7 days',1);
 end loop;
 update public.rooms set state=case when winner is null then 'NO_CONSENSUS' else 'DECIDED' end,version=version+1,updated_at=now_at where id=room_key;
 return result_key;
end $$;

-- FUNCTION: gm20_private.group_key(uuid[])
CREATE FUNCTION gm20_private.group_key(users uuid[]) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO 'pg_catalog', 'extensions'
    AS $$
 select encode(extensions.digest(convert_to('gm21-group-v1:'||(select string_agg(u::text,',' order by u::text collate "C") from (select distinct unnest(users) u) ids),'UTF8'),'sha256'),'hex')
$$;

-- FUNCTION: gm20_private.invalid(jsonb)
CREATE FUNCTION gm20_private.invalid(issues jsonb) RETURNS jsonb
    LANGUAGE sql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $$
 select jsonb_build_object('policyVersion','decision-v2','status','INVALID_INPUT','candidateIds','[]'::jsonb,'issues',
 (select jsonb_agg(value order by (value->>'path') collate "C",(value->>'code') collate "C") from jsonb_array_elements(issues)))
$$;

-- FUNCTION: gm20_private.issue(text, text)
CREATE FUNCTION gm20_private.issue(code text, path text) RETURNS jsonb
    LANGUAGE sql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $$ select jsonb_build_array(jsonb_build_object('code',code,'path',path)) $$;

-- FUNCTION: gm20_private.matrix_issues(jsonb, jsonb, jsonb, text[], text)
CREATE FUNCTION gm20_private.matrix_issues(m jsonb, roster jsonb, pool jsonb, allowed text[], path text) RETURNS jsonb
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $$
declare person record; item record; issues jsonb:='[]'; p text;
begin
 if jsonb_typeof(m) is distinct from 'object' then return gm20_private.issue('INVALID_INPUT',path); end if;
 for person in select * from jsonb_each(m) loop
  p:=path||'/'||gm20_private.pointer(person.key);
  if not roster ? person.key then issues:=issues||gm20_private.issue('NOT_MEMBER',p); end if;
  if jsonb_typeof(person.value)<>'object' then issues:=issues||gm20_private.issue('INVALID_INPUT',p); continue; end if;
  for item in select * from jsonb_each(person.value) loop
   if not pool ? item.key then issues:=issues||gm20_private.issue('INVALID_DISH',p||'/'||gm20_private.pointer(item.key)); end if;
   if jsonb_typeof(item.value)<>'string' or not (item.value#>>'{}'=any(allowed)) then issues:=issues||gm20_private.issue('INVALID_INPUT',p||'/'||gm20_private.pointer(item.key)); end if;
  end loop;
 end loop;
 return issues;
end $$;

-- FUNCTION: gm20_private.pointer(text)
CREATE FUNCTION gm20_private.pointer(s text) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $$ select replace(replace(s,'~','~0'),'/','~1') $$;

-- FUNCTION: gm20_private.select_winner(jsonb, text)
CREATE FUNCTION gm20_private.select_winner(ids jsonb, seed text) RETURNS text
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $_$
declare x bigint; counter bigint; draw bigint; bound bigint; lim bigint; sorted jsonb;
begin
 if not gm20_private.valid_ids(ids) or seed is null or seed !~ '^[0-9a-f]{8}$' then raise exception 'Invalid private selection input'; end if;
 select jsonb_agg(value order by value collate "C") into sorted from jsonb_array_elements_text(ids);
 bound:=jsonb_array_length(sorted); lim:=4294967296-(4294967296%bound); counter:=('x'||seed)::bit(32)::bigint;
 loop
  x:=counter; x:=mod(((x # (x>>16))::numeric * 2246822507),4294967296)::bigint;
  x:=mod(((x # (x>>13))::numeric * 3266489909),4294967296)::bigint;
  draw:=x # (x>>16); counter:=(counter+1)%4294967296; exit when draw<lim;
 end loop;
 return sorted->>(draw%bound)::integer;
end $_$;

-- FUNCTION: gm20_private.valid_ids(jsonb)
CREATE FUNCTION gm20_private.valid_ids(ids jsonb) RETURNS boolean
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $$
begin
 if jsonb_typeof(ids) is distinct from 'array' or jsonb_array_length(ids)=0 then return false; end if;
 return not exists(select 1 from jsonb_array_elements(ids) where jsonb_typeof(value)<>'string' or btrim(value#>>'{}',E' \t\r\n')='')
 and (select count(*)=count(distinct value) from jsonb_array_elements(ids));
end $$;

-- FUNCTION: gm20_private.wire_id(jsonb)
CREATE FUNCTION gm20_private.wire_id(value jsonb) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $$
 select coalesce(jsonb_typeof(value)='string' and length(value#>>'{}') between 1 and 128 and value#>>'{}' !~ '[[:cntrl:]]',false)
$$;

-- FUNCTION: gm20_private.write_history(uuid, uuid)
CREATE FUNCTION gm20_private.write_history(room_key uuid, result_key uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare r public.rooms%rowtype; result_row public.results%rowtype; card jsonb; person uuid; c public.consents%rowtype; cs uuid[]:='{}'; until_at timestamptz; opted boolean; all_opted boolean:=true;
begin
 update gm06_private.reference_epoch set epoch=epoch+1 where singleton;
 if exists(select 1 from gm21_private.recordings where result_id=result_key) then return; end if;
 select * into r from public.rooms where id=room_key for update;
 select * into result_row from public.results where id=result_key;
 if result_row.room_id is distinct from room_key or result_row.finalized_at>clock_timestamp() or result_row.finalized_at+interval '30 days'<=statement_timestamp() then return; end if;
 insert into gm21_private.recordings values(result_key,result_row.finalized_at+interval '30 days') on conflict do nothing;
 if result_row.winner_round_dish_id is null then return; end if;
 select projection into card from gm19_private.pool_snapshots where round_dish_id=result_row.winner_round_dish_id;
 -- Lock consent rows before evaluating them. Reference epoch serializes writers.
 perform 1 from public.consents where user_id=any(r.roster_user_ids) and (room_id=r.id or (room_id is null and not retention_detached)) order by id for update;
 until_at:=result_row.finalized_at+interval '30 days';
 foreach person in array r.roster_user_ids loop
  select coalesce(bool_or(value->>'historyConsent'='true'),false) into opted from jsonb_array_elements(r.consent_snapshot) where value->>'userId'=person::text;
  if opted then
   select * into c from public.consents where user_id=person and not exists(select 1 from gm21_private.settings st where st.user_id=person and st.scope='personal' and not st.enabled) and scope='personal_history' and (room_id=r.id or (room_id is null and not retention_detached)) and enabled and revoked_at is null and granted_at<=result_row.finalized_at and (expires_at is null or expires_at>result_row.finalized_at) order by (room_id=r.id) desc nulls last limit 1;
   if found then
    insert into public.histories(id,scope,owner_user_id,member_user_ids,group_key,result_id,dish_id,dish_name,meal_slot,match_tier,finalized_at,expires_at,consent_ids,version)
    values(gen_random_uuid(),'personal',person,array[person],gm20_private.group_key(array[person]),result_key,(card->>'dishId')::uuid,card->>'name',r.meal_slot,result_row.match_tier,result_row.finalized_at,least(result_row.finalized_at+interval '30 days',coalesce(c.expires_at,'infinity')),array[c.id],1) on conflict on constraint histories_unique_1 do nothing;
   end if;
  end if;
  select * into c from public.consents where user_id=person and not exists(select 1 from gm21_private.settings st where st.user_id=person and st.scope='group' and not st.enabled) and scope='group_history' and (room_id=r.id or (room_id is null and not retention_detached)) and enabled and revoked_at is null and granted_at<=result_row.finalized_at and (expires_at is null or expires_at>result_row.finalized_at) order by (room_id=r.id) desc nulls last limit 1;
  if not opted or not found then all_opted:=false; else cs:=array_append(cs,c.id); until_at:=least(until_at,coalesce(c.expires_at,'infinity')); end if;
 end loop;
 if all_opted then
  insert into public.histories(id,scope,owner_user_id,member_user_ids,group_key,result_id,dish_id,dish_name,meal_slot,match_tier,finalized_at,expires_at,consent_ids,version)
  values(gen_random_uuid(),'group',null,r.roster_user_ids,gm20_private.group_key(r.roster_user_ids),result_key,(card->>'dishId')::uuid,card->>'name',r.meal_slot,result_row.match_tier,result_row.finalized_at,until_at,cs,1) on conflict on constraint histories_unique_1 do nothing;
 end if;
end $$;


SET default_tablespace = '';

-- TABLE: gm06_canonical.account_preferences
CREATE TABLE gm06_canonical.account_preferences (
    user_id uuid NOT NULL,
    cuisine_ids uuid[] NOT NULL,
    category_ids uuid[] NOT NULL,
    temperature text,
    flavor jsonb NOT NULL,
    budget jsonb NOT NULL,
    avoid_recent boolean NOT NULL,
    version bigint NOT NULL,
    updated_at timestamp with time zone NOT NULL,
    CONSTRAINT account_preferences_check CHECK ((gm06_canonical.valid_preferences(cuisine_ids, category_ids, temperature, flavor, budget) IS TRUE)),
    CONSTRAINT account_preferences_updated_at_check CHECK (isfinite(updated_at)),
    CONSTRAINT account_preferences_version_check CHECK ((version > 0))
);

ALTER TABLE ONLY gm06_canonical.account_preferences FORCE ROW LEVEL SECURITY;

-- TABLE: gm06_canonical.histories
CREATE TABLE gm06_canonical.histories (
    history_id uuid NOT NULL,
    result_id uuid NOT NULL,
    write_xid xid8 DEFAULT pg_current_xact_id() NOT NULL,
    scope text NOT NULL,
    owner_user_id uuid,
    expires_at timestamp with time zone NOT NULL,
    CONSTRAINT histories_check CHECK ((((scope = 'personal'::text) AND (owner_user_id IS NOT NULL)) OR ((scope = 'group'::text) AND (owner_user_id IS NULL)))),
    CONSTRAINT histories_expires_at_check CHECK (isfinite(expires_at)),
    CONSTRAINT histories_scope_check CHECK ((scope = ANY (ARRAY['personal'::text, 'group'::text])))
);

ALTER TABLE ONLY gm06_canonical.histories FORCE ROW LEVEL SECURITY;

-- TABLE: gm06_canonical.history_audience
CREATE TABLE gm06_canonical.history_audience (
    history_id uuid NOT NULL,
    result_id uuid NOT NULL,
    user_id uuid NOT NULL,
    consent_id uuid NOT NULL
);

ALTER TABLE ONLY gm06_canonical.history_audience FORCE ROW LEVEL SECURITY;

-- TABLE: gm06_canonical.history_receipts
CREATE TABLE gm06_canonical.history_receipts (
    result_id uuid NOT NULL,
    scope text NOT NULL,
    owner_user_id uuid,
    CONSTRAINT history_receipts_check CHECK ((((scope = 'personal'::text) AND (owner_user_id IS NOT NULL)) OR ((scope = 'group'::text) AND (owner_user_id IS NULL)))),
    CONSTRAINT history_receipts_scope_check CHECK ((scope = ANY (ARRAY['personal'::text, 'group'::text])))
);

ALTER TABLE ONLY gm06_canonical.history_receipts FORCE ROW LEVEL SECURITY;

-- TABLE: gm06_canonical.price_observations
CREATE TABLE gm06_canonical.price_observations (
    observation_id uuid NOT NULL,
    catalogue_id text NOT NULL,
    dish_id uuid NOT NULL,
    amount numeric,
    currency text,
    unit text,
    source_ref text,
    serving_size text,
    observed_at timestamp with time zone,
    CONSTRAINT price_observations_amount_check CHECK (((amount >= (0)::numeric) AND (amount <= '1000000000'::numeric))),
    CONSTRAINT price_observations_currency_check CHECK ((currency ~ '^[A-Z]{3}$'::text)),
    CONSTRAINT price_observations_observed_at_check CHECK (isfinite(observed_at)),
    CONSTRAINT price_observations_serving_size_check CHECK ((length(serving_size) <= 160)),
    CONSTRAINT price_observations_source_ref_check CHECK (((length(btrim(source_ref)) >= 1) AND (length(btrim(source_ref)) <= 500))),
    CONSTRAINT price_observations_unit_check CHECK ((unit = ANY (ARRAY['portion'::text, 'item'::text, 'person'::text, 'group'::text, 'kg'::text, 'menu_item_unspecified'::text])))
);

ALTER TABLE ONLY gm06_canonical.price_observations FORCE ROW LEVEL SECURITY;

-- TABLE: gm06_canonical.result_members
CREATE TABLE gm06_canonical.result_members (
    result_id uuid NOT NULL,
    user_id uuid NOT NULL,
    r1_accepted boolean NOT NULL
);

ALTER TABLE ONLY gm06_canonical.result_members FORCE ROW LEVEL SECURITY;

-- TABLE: gm06_canonical.results
CREATE TABLE gm06_canonical.results (
    result_id uuid NOT NULL,
    write_xid xid8 DEFAULT pg_current_xact_id() NOT NULL,
    room_ref_id uuid NOT NULL,
    catalogue_id text NOT NULL,
    catalogue_sha text NOT NULL,
    storage_version text NOT NULL,
    policy_version text NOT NULL,
    score_version text NOT NULL,
    ranking_version text NOT NULL,
    status text NOT NULL,
    reason text NOT NULL,
    terminal_round integer NOT NULL,
    winner_dish_id uuid,
    locked_pool jsonb NOT NULL,
    top_dishes jsonb NOT NULL,
    member_count integer NOT NULL,
    member_fingerprint text NOT NULL,
    scored_r1_count integer NOT NULL,
    meal_slot text NOT NULL,
    planned_meal_at timestamp with time zone,
    finalized_at timestamp with time zone NOT NULL,
    retain_until timestamp with time zone NOT NULL,
    CONSTRAINT results_catalogue_sha_check CHECK ((catalogue_sha ~ '^[a-f0-9]{64}$'::text)),
    CONSTRAINT results_check CHECK (((scored_r1_count >= 1) AND (scored_r1_count <= member_count))),
    CONSTRAINT results_check1 CHECK (((retain_until > finalized_at) AND (retain_until <= (finalized_at + '30 days'::interval)))),
    CONSTRAINT results_check2 CHECK ((gm06_canonical.valid_terminal(locked_pool, top_dishes, winner_dish_id, status, reason, terminal_round, scored_r1_count) IS TRUE)),
    CONSTRAINT results_finalized_at_check CHECK (isfinite(finalized_at)),
    CONSTRAINT results_meal_slot_check CHECK ((meal_slot = ANY (ARRAY['breakfast'::text, 'lunch'::text, 'dinner'::text, 'snack'::text]))),
    CONSTRAINT results_member_count_check CHECK (((member_count >= 2) AND (member_count <= 20))),
    CONSTRAINT results_member_fingerprint_check CHECK ((member_fingerprint ~ '^[a-f0-9]{64}$'::text)),
    CONSTRAINT results_planned_meal_at_check CHECK (isfinite(planned_meal_at)),
    CONSTRAINT results_policy_version_check CHECK ((policy_version = 'dish-decision-v4/ADR-019-30PCT-MIN1'::text)),
    CONSTRAINT results_ranking_version_check CHECK ((ranking_version = 'score-desc-dense-rank-v1'::text)),
    CONSTRAINT results_retain_until_check CHECK (isfinite(retain_until)),
    CONSTRAINT results_score_version_check CHECK ((score_version = 'want2-ok1-round1-v1'::text)),
    CONSTRAINT results_status_check CHECK ((status = ANY (ARRAY['DECIDED'::text, 'NO_CONSENSUS'::text]))),
    CONSTRAINT results_storage_version_check CHECK ((storage_version = 'GM06.3'::text)),
    CONSTRAINT results_terminal_round_check CHECK ((terminal_round = ANY (ARRAY[1, 2])))
);

ALTER TABLE ONLY gm06_canonical.results FORCE ROW LEVEL SECURITY;

-- TABLE: gm06_canonical.room_preferences
CREATE TABLE gm06_canonical.room_preferences (
    room_id uuid NOT NULL,
    user_id uuid NOT NULL,
    cuisine_ids uuid[] NOT NULL,
    category_ids uuid[] NOT NULL,
    temperature text,
    flavor jsonb NOT NULL,
    budget jsonb NOT NULL,
    avoid_recent boolean NOT NULL,
    source_account_version bigint,
    version bigint NOT NULL,
    updated_at timestamp with time zone NOT NULL,
    CONSTRAINT room_preferences_check CHECK ((gm06_canonical.valid_preferences(cuisine_ids, category_ids, temperature, flavor, budget) IS TRUE)),
    CONSTRAINT room_preferences_source_account_version_check CHECK ((source_account_version > 0)),
    CONSTRAINT room_preferences_updated_at_check CHECK (isfinite(updated_at)),
    CONSTRAINT room_preferences_version_check CHECK ((version > 0))
);

ALTER TABLE ONLY gm06_canonical.room_preferences FORCE ROW LEVEL SECURITY;

-- TABLE: gm20_canonical_private.configuration
CREATE TABLE gm20_canonical_private.configuration (
    singleton boolean NOT NULL,
    allow_new_sessions boolean DEFAULT false NOT NULL,
    CONSTRAINT configuration_singleton_check CHECK (singleton)
);

ALTER TABLE ONLY gm20_canonical_private.configuration FORCE ROW LEVEL SECURITY;

-- TABLE: gm20_canonical_private.outbox_audience
CREATE TABLE gm20_canonical_private.outbox_audience (
    result_id uuid NOT NULL,
    user_id uuid NOT NULL
);

ALTER TABLE ONLY gm20_canonical_private.outbox_audience FORCE ROW LEVEL SECURITY;

-- TABLE: gm20_canonical_private.request_acks
CREATE TABLE gm20_canonical_private.request_acks (
    user_id uuid NOT NULL,
    request_id text NOT NULL,
    payload_hash text NOT NULL,
    response jsonb NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    CONSTRAINT request_acks_payload_hash_check CHECK ((payload_hash ~ '^[a-f0-9]{64}$'::text))
);

ALTER TABLE ONLY gm20_canonical_private.request_acks FORCE ROW LEVEL SECURITY;

-- TABLE: gm20_canonical_private.result_round_rows
CREATE TABLE gm20_canonical_private.result_round_rows (
    result_id uuid NOT NULL,
    dish_id uuid NOT NULL,
    round_dish_id uuid NOT NULL
);

ALTER TABLE ONLY gm20_canonical_private.result_round_rows FORCE ROW LEVEL SECURITY;

-- TABLE: gm20_canonical_private.selection_secrets
CREATE TABLE gm20_canonical_private.selection_secrets (
    result_id uuid NOT NULL,
    seed text NOT NULL,
    algorithm text NOT NULL,
    CONSTRAINT selection_secrets_algorithm_check CHECK ((algorithm = 'u32-murmur3-rejection-v1'::text)),
    CONSTRAINT selection_secrets_seed_check CHECK ((seed ~ '^[0-9a-f]{8}$'::text))
);

ALTER TABLE ONLY gm20_canonical_private.selection_secrets FORCE ROW LEVEL SECURITY;

-- TABLE: gm20_canonical_private.sessions
CREATE TABLE gm20_canonical_private.sessions (
    room_id uuid NOT NULL,
    contract_version text DEFAULT 'dish-session-v4/roadmap-v2/GM-07.B-supplement'::text NOT NULL,
    result_id uuid,
    created_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    CONSTRAINT sessions_contract_version_check CHECK ((contract_version = 'dish-session-v4/roadmap-v2/GM-07.B-supplement'::text))
);

ALTER TABLE ONLY gm20_canonical_private.sessions FORCE ROW LEVEL SECURITY;

-- TABLE: gm20_canonical_private.terminal_outbox
CREATE TABLE gm20_canonical_private.terminal_outbox (
    result_id uuid NOT NULL,
    room_ref_id uuid NOT NULL,
    status text NOT NULL,
    contract_version text NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    CONSTRAINT terminal_outbox_contract_version_check CHECK ((contract_version = 'dish-session-v4/roadmap-v2/GM-07.B-supplement'::text)),
    CONSTRAINT terminal_outbox_status_check CHECK ((status = ANY (ARRAY['DECIDED'::text, 'NO_CONSENSUS'::text]))),
    CONSTRAINT terminal_outbox_version_check CHECK ((version = 1))
);

ALTER TABLE ONLY gm20_canonical_private.terminal_outbox FORCE ROW LEVEL SECURITY;

-- TABLE: gm20_private.decision_seeds
CREATE TABLE gm20_private.decision_seeds (
    result_id uuid NOT NULL,
    seed text NOT NULL,
    algorithm text NOT NULL,
    CONSTRAINT decision_seeds_algorithm_check CHECK ((algorithm = 'u32-murmur3-rejection-v1'::text)),
    CONSTRAINT decision_seeds_seed_check CHECK ((seed ~ '^[0-9a-f]{8}$'::text))
);

ALTER TABLE ONLY gm20_private.decision_seeds FORCE ROW LEVEL SECURITY;

-- TABLE: gm20_private.submission_wire
CREATE TABLE gm20_private.submission_wire (
    submission_id uuid NOT NULL,
    intent_id text NOT NULL,
    request_id text NOT NULL,
    semantic_hash text NOT NULL,
    original_ack jsonb NOT NULL
);

ALTER TABLE ONLY gm20_private.submission_wire FORCE ROW LEVEL SECURITY;

-- TABLE: public.results
CREATE TABLE public.results (
    id uuid NOT NULL,
    room_id uuid NOT NULL,
    winner_round_dish_id uuid,
    reason_code text NOT NULL,
    match_tier text NOT NULL,
    policy_version text NOT NULL,
    tied_choice_ids uuid[] NOT NULL,
    finalized_at timestamp with time zone NOT NULL,
    version bigint NOT NULL,
    CONSTRAINT results_check CHECK ((((reason_code = 'UNANIMOUS_WANT'::text) AND (match_tier = 'PERFECT'::text) AND (winner_round_dish_id IS NOT NULL)) OR ((reason_code = 'ACCEPTABLE_FINAL'::text) AND (match_tier = ANY (ARRAY['CONSENSUS'::text, 'COMPROMISE'::text])) AND (winner_round_dish_id IS NOT NULL)) OR ((reason_code = ANY (ARRAY['EMPTY_INTERSECTION'::text, 'ALL_REMOVED'::text])) AND (match_tier = 'NO_CONSENSUS'::text) AND (winner_round_dish_id IS NULL) AND (cardinality(tied_choice_ids) = 0)))),
    CONSTRAINT results_finalized_at_check CHECK (isfinite(finalized_at)),
    CONSTRAINT results_match_tier_shape CHECK (((match_tier IS NULL) OR gm06_private.json_matches(to_jsonb(match_tier), '{"enum": ["PERFECT", "CONSENSUS", "COMPROMISE", "NO_CONSENSUS"], "type": "string"}'::jsonb))),
    CONSTRAINT results_policy_version_shape CHECK (((policy_version IS NULL) OR gm06_private.json_matches(to_jsonb(policy_version), '{"enum": ["decision-v2"], "type": "string"}'::jsonb))),
    CONSTRAINT results_reason_code_shape CHECK (((reason_code IS NULL) OR gm06_private.json_matches(to_jsonb(reason_code), '{"enum": ["UNANIMOUS_WANT", "ACCEPTABLE_FINAL", "EMPTY_INTERSECTION", "ALL_REMOVED"], "type": "string"}'::jsonb))),
    CONSTRAINT results_tied_choice_ids_shape CHECK (((tied_choice_ids IS NULL) OR gm06_private.json_matches(to_jsonb(tied_choice_ids), '{"type": "array", "items": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "uniqueItems": true}'::jsonb))),
    CONSTRAINT results_version_shape CHECK (((version IS NULL) OR gm06_private.json_matches(to_jsonb(version), '{"type": "integer", "minimum": 1}'::jsonb)))
);

ALTER TABLE ONLY public.results FORCE ROW LEVEL SECURITY;

-- COMMENT: public.TABLE results
COMMENT ON TABLE public.results IS 'core.results GM-06.1 / GM-04.2; member result via RPC; ties server_only';

-- CONSTRAINT: gm06_canonical.account_preferences account_preferences_pkey
ALTER TABLE ONLY gm06_canonical.account_preferences
    ADD CONSTRAINT account_preferences_pkey PRIMARY KEY (user_id);

-- CONSTRAINT: gm06_canonical.histories histories_history_id_result_id_key
ALTER TABLE ONLY gm06_canonical.histories
    ADD CONSTRAINT histories_history_id_result_id_key UNIQUE (history_id, result_id);

-- CONSTRAINT: gm06_canonical.histories histories_pkey
ALTER TABLE ONLY gm06_canonical.histories
    ADD CONSTRAINT histories_pkey PRIMARY KEY (history_id);

-- CONSTRAINT: gm06_canonical.histories histories_result_id_scope_owner_user_id_key
ALTER TABLE ONLY gm06_canonical.histories
    ADD CONSTRAINT histories_result_id_scope_owner_user_id_key UNIQUE NULLS NOT DISTINCT (result_id, scope, owner_user_id);

-- CONSTRAINT: gm06_canonical.history_audience history_audience_pkey
ALTER TABLE ONLY gm06_canonical.history_audience
    ADD CONSTRAINT history_audience_pkey PRIMARY KEY (history_id, user_id);

-- CONSTRAINT: gm06_canonical.history_receipts history_receipts_result_id_scope_owner_user_id_key
ALTER TABLE ONLY gm06_canonical.history_receipts
    ADD CONSTRAINT history_receipts_result_id_scope_owner_user_id_key UNIQUE NULLS NOT DISTINCT (result_id, scope, owner_user_id);

-- CONSTRAINT: gm06_canonical.price_observations price_observations_pkey
ALTER TABLE ONLY gm06_canonical.price_observations
    ADD CONSTRAINT price_observations_pkey PRIMARY KEY (observation_id);

-- CONSTRAINT: gm06_canonical.result_members result_members_pkey
ALTER TABLE ONLY gm06_canonical.result_members
    ADD CONSTRAINT result_members_pkey PRIMARY KEY (result_id, user_id);

-- CONSTRAINT: gm06_canonical.results results_pkey
ALTER TABLE ONLY gm06_canonical.results
    ADD CONSTRAINT results_pkey PRIMARY KEY (result_id);

-- CONSTRAINT: gm06_canonical.results results_room_ref_id_key
ALTER TABLE ONLY gm06_canonical.results
    ADD CONSTRAINT results_room_ref_id_key UNIQUE (room_ref_id);

-- CONSTRAINT: gm06_canonical.room_preferences room_preferences_pkey
ALTER TABLE ONLY gm06_canonical.room_preferences
    ADD CONSTRAINT room_preferences_pkey PRIMARY KEY (room_id, user_id);

-- CONSTRAINT: gm20_canonical_private.configuration configuration_pkey
ALTER TABLE ONLY gm20_canonical_private.configuration
    ADD CONSTRAINT configuration_pkey PRIMARY KEY (singleton);

-- CONSTRAINT: gm20_canonical_private.outbox_audience outbox_audience_pkey
ALTER TABLE ONLY gm20_canonical_private.outbox_audience
    ADD CONSTRAINT outbox_audience_pkey PRIMARY KEY (result_id, user_id);

-- CONSTRAINT: gm20_canonical_private.request_acks request_acks_pkey
ALTER TABLE ONLY gm20_canonical_private.request_acks
    ADD CONSTRAINT request_acks_pkey PRIMARY KEY (user_id, request_id);

-- CONSTRAINT: gm20_canonical_private.result_round_rows result_round_rows_pkey
ALTER TABLE ONLY gm20_canonical_private.result_round_rows
    ADD CONSTRAINT result_round_rows_pkey PRIMARY KEY (result_id, dish_id);

-- CONSTRAINT: gm20_canonical_private.result_round_rows result_round_rows_result_id_round_dish_id_key
ALTER TABLE ONLY gm20_canonical_private.result_round_rows
    ADD CONSTRAINT result_round_rows_result_id_round_dish_id_key UNIQUE (result_id, round_dish_id);

-- CONSTRAINT: gm20_canonical_private.selection_secrets selection_secrets_pkey
ALTER TABLE ONLY gm20_canonical_private.selection_secrets
    ADD CONSTRAINT selection_secrets_pkey PRIMARY KEY (result_id);

-- CONSTRAINT: gm20_canonical_private.sessions sessions_pkey
ALTER TABLE ONLY gm20_canonical_private.sessions
    ADD CONSTRAINT sessions_pkey PRIMARY KEY (room_id);

-- CONSTRAINT: gm20_canonical_private.sessions sessions_result_id_key
ALTER TABLE ONLY gm20_canonical_private.sessions
    ADD CONSTRAINT sessions_result_id_key UNIQUE (result_id);

-- CONSTRAINT: gm20_canonical_private.terminal_outbox terminal_outbox_pkey
ALTER TABLE ONLY gm20_canonical_private.terminal_outbox
    ADD CONSTRAINT terminal_outbox_pkey PRIMARY KEY (result_id);

-- CONSTRAINT: gm20_private.decision_seeds decision_seeds_pkey
ALTER TABLE ONLY gm20_private.decision_seeds
    ADD CONSTRAINT decision_seeds_pkey PRIMARY KEY (result_id);

-- CONSTRAINT: gm20_private.submission_wire submission_wire_pkey
ALTER TABLE ONLY gm20_private.submission_wire
    ADD CONSTRAINT submission_wire_pkey PRIMARY KEY (submission_id);

-- CONSTRAINT: public.results results_pkey
ALTER TABLE ONLY public.results
    ADD CONSTRAINT results_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.results results_unique_1
ALTER TABLE ONLY public.results
    ADD CONSTRAINT results_unique_1 UNIQUE NULLS NOT DISTINCT (room_id);

-- INDEX: gm06_canonical.gm06_canonical_history_expiry
CREATE INDEX gm06_canonical_history_expiry ON gm06_canonical.histories USING btree (expires_at);

-- INDEX: gm06_canonical.gm06_canonical_price_lookup
CREATE INDEX gm06_canonical_price_lookup ON gm06_canonical.price_observations USING btree (catalogue_id, dish_id, observed_at DESC);

-- INDEX: gm06_canonical.gm06_canonical_result_retention
CREATE INDEX gm06_canonical_result_retention ON gm06_canonical.results USING btree (retain_until);

-- INDEX: public.results_finalized_at_idx
CREATE INDEX results_finalized_at_idx ON public.results USING btree (finalized_at);

-- INDEX: public.results_room_id_idx
CREATE INDEX results_room_id_idx ON public.results USING btree (room_id);

-- INDEX: public.results_tied_choice_ids_gin
CREATE INDEX results_tied_choice_ids_gin ON public.results USING gin (tied_choice_ids);

-- INDEX: public.results_winner_round_dish_id_idx
CREATE INDEX results_winner_round_dish_id_idx ON public.results USING btree (winner_round_dish_id);

-- TRIGGER: gm06_canonical.account_preferences gm06_canonical_account_preference
CREATE TRIGGER gm06_canonical_account_preference BEFORE UPDATE ON gm06_canonical.account_preferences FOR EACH ROW EXECUTE FUNCTION gm06_canonical.preference_guard();

-- TRIGGER: gm06_canonical.history_audience gm06_canonical_audience_atomic
CREATE TRIGGER gm06_canonical_audience_atomic BEFORE INSERT ON gm06_canonical.history_audience FOR EACH ROW EXECUTE FUNCTION gm06_canonical.same_transaction();

-- TRIGGER: gm06_canonical.history_audience gm06_canonical_audience_consent
CREATE CONSTRAINT TRIGGER gm06_canonical_audience_consent AFTER INSERT ON gm06_canonical.history_audience DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm06_canonical.check_history();

-- TRIGGER: gm06_canonical.history_audience gm06_canonical_audience_frozen
CREATE TRIGGER gm06_canonical_audience_frozen BEFORE UPDATE ON gm06_canonical.history_audience FOR EACH ROW EXECUTE FUNCTION gm06_canonical.immutable();

-- TRIGGER: gm06_canonical.histories gm06_canonical_history_consent
CREATE CONSTRAINT TRIGGER gm06_canonical_history_consent AFTER INSERT ON gm06_canonical.histories DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm06_canonical.check_history();

-- TRIGGER: gm06_canonical.histories gm06_canonical_history_frozen
CREATE TRIGGER gm06_canonical_history_frozen BEFORE UPDATE ON gm06_canonical.histories FOR EACH ROW EXECUTE FUNCTION gm06_canonical.immutable();

-- TRIGGER: gm06_canonical.histories gm06_canonical_history_receipt
CREATE TRIGGER gm06_canonical_history_receipt BEFORE INSERT ON gm06_canonical.histories FOR EACH ROW EXECUTE FUNCTION gm06_canonical.history_receipt();

-- TRIGGER: gm06_canonical.result_members gm06_canonical_member_atomic
CREATE TRIGGER gm06_canonical_member_atomic BEFORE INSERT ON gm06_canonical.result_members FOR EACH ROW EXECUTE FUNCTION gm06_canonical.same_transaction();

-- TRIGGER: gm06_canonical.result_members gm06_canonical_members_count
CREATE CONSTRAINT TRIGGER gm06_canonical_members_count AFTER INSERT ON gm06_canonical.result_members DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm06_canonical.check_member_count();

-- TRIGGER: gm06_canonical.result_members gm06_canonical_members_frozen
CREATE TRIGGER gm06_canonical_members_frozen BEFORE UPDATE ON gm06_canonical.result_members FOR EACH ROW EXECUTE FUNCTION gm06_canonical.immutable();

-- TRIGGER: gm06_canonical.price_observations gm06_canonical_price_frozen
CREATE TRIGGER gm06_canonical_price_frozen BEFORE UPDATE ON gm06_canonical.price_observations FOR EACH ROW EXECUTE FUNCTION gm06_canonical.immutable();

-- TRIGGER: gm06_canonical.price_observations gm06_canonical_price_insert
CREATE TRIGGER gm06_canonical_price_insert BEFORE INSERT ON gm06_canonical.price_observations FOR EACH ROW EXECUTE FUNCTION gm06_canonical.price_guard();

-- TRIGGER: gm06_canonical.results gm06_canonical_register
CREATE TRIGGER gm06_canonical_register BEFORE INSERT ON gm06_canonical.results FOR EACH ROW EXECUTE FUNCTION gm06_canonical.register_result();

-- TRIGGER: gm06_canonical.results gm06_canonical_result_frozen
CREATE TRIGGER gm06_canonical_result_frozen BEFORE UPDATE ON gm06_canonical.results FOR EACH ROW EXECUTE FUNCTION gm06_canonical.immutable();

-- TRIGGER: gm06_canonical.results gm06_canonical_result_members
CREATE CONSTRAINT TRIGGER gm06_canonical_result_members AFTER INSERT ON gm06_canonical.results DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm06_canonical.check_member_count();

-- TRIGGER: gm06_canonical.room_preferences gm06_canonical_room_preference
CREATE TRIGGER gm06_canonical_room_preference BEFORE INSERT OR UPDATE ON gm06_canonical.room_preferences FOR EACH ROW EXECUTE FUNCTION gm06_canonical.preference_guard();

-- TRIGGER: gm17_private.result_refs gm06_canonical_keep_result_ref
CREATE TRIGGER gm06_canonical_keep_result_ref BEFORE DELETE ON gm17_private.result_refs FOR EACH ROW EXECUTE FUNCTION gm06_canonical.keep_reference();

-- TRIGGER: gm17_private.room_refs gm06_canonical_keep_room_ref
CREATE TRIGGER gm06_canonical_keep_room_ref BEFORE DELETE ON gm17_private.room_refs FOR EACH ROW EXECUTE FUNCTION gm06_canonical.keep_reference();

-- TRIGGER: gm20_canonical_private.outbox_audience gm20_audience_atomic
CREATE TRIGGER gm20_audience_atomic BEFORE INSERT ON gm20_canonical_private.outbox_audience FOR EACH ROW EXECUTE FUNCTION gm20_canonical_private.atomic_child();

-- TRIGGER: gm20_canonical_private.terminal_outbox gm20_outbox_atomic
CREATE TRIGGER gm20_outbox_atomic BEFORE INSERT ON gm20_canonical_private.terminal_outbox FOR EACH ROW EXECUTE FUNCTION gm20_canonical_private.atomic_child();

-- TRIGGER: gm20_canonical_private.outbox_audience gm20_outbox_audience_frozen
CREATE TRIGGER gm20_outbox_audience_frozen BEFORE UPDATE ON gm20_canonical_private.outbox_audience FOR EACH ROW EXECUTE FUNCTION gm06_canonical.immutable();

-- TRIGGER: gm20_canonical_private.terminal_outbox gm20_outbox_frozen
CREATE TRIGGER gm20_outbox_frozen BEFORE UPDATE ON gm20_canonical_private.terminal_outbox FOR EACH ROW EXECUTE FUNCTION gm06_canonical.immutable();

-- TRIGGER: gm20_canonical_private.result_round_rows gm20_round_rows_frozen
CREATE TRIGGER gm20_round_rows_frozen BEFORE UPDATE ON gm20_canonical_private.result_round_rows FOR EACH ROW EXECUTE FUNCTION gm06_canonical.immutable();

-- TRIGGER: gm20_canonical_private.result_round_rows gm20_rows_atomic
CREATE TRIGGER gm20_rows_atomic BEFORE INSERT ON gm20_canonical_private.result_round_rows FOR EACH ROW EXECUTE FUNCTION gm20_canonical_private.atomic_child();

-- TRIGGER: gm20_canonical_private.selection_secrets gm20_seed_frozen
CREATE TRIGGER gm20_seed_frozen BEFORE UPDATE ON gm20_canonical_private.selection_secrets FOR EACH ROW EXECUTE FUNCTION gm06_canonical.immutable();

-- TRIGGER: public.results gm06_reference_lock
CREATE TRIGGER gm06_reference_lock BEFORE INSERT OR DELETE OR UPDATE ON public.results FOR EACH STATEMENT EXECUTE FUNCTION gm06_private.lock_references();

-- TRIGGER: public.results gm17_result_ref
CREATE TRIGGER gm17_result_ref AFTER INSERT ON public.results FOR EACH ROW EXECUTE FUNCTION gm17_private.register_reference('result_refs');

-- TRIGGER: public.results results_relation_guard
CREATE CONSTRAINT TRIGGER results_relation_guard AFTER INSERT OR DELETE OR UPDATE ON public.results DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm06_private.relation_guard();

-- TRIGGER: public.results results_version_guard
CREATE TRIGGER results_version_guard BEFORE UPDATE ON public.results FOR EACH ROW EXECUTE FUNCTION gm06_private.version_guard('id');

-- FK CONSTRAINT: gm06_canonical.account_preferences account_preferences_user_id_fkey
ALTER TABLE ONLY gm06_canonical.account_preferences
    ADD CONSTRAINT account_preferences_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- FK CONSTRAINT: gm06_canonical.histories histories_owner_user_id_fkey
ALTER TABLE ONLY gm06_canonical.histories
    ADD CONSTRAINT histories_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- FK CONSTRAINT: gm06_canonical.histories histories_result_id_fkey
ALTER TABLE ONLY gm06_canonical.histories
    ADD CONSTRAINT histories_result_id_fkey FOREIGN KEY (result_id) REFERENCES gm06_canonical.results(result_id);

-- FK CONSTRAINT: gm06_canonical.history_audience history_audience_history_id_result_id_fkey
ALTER TABLE ONLY gm06_canonical.history_audience
    ADD CONSTRAINT history_audience_history_id_result_id_fkey FOREIGN KEY (history_id, result_id) REFERENCES gm06_canonical.histories(history_id, result_id) ON DELETE CASCADE;

-- FK CONSTRAINT: gm06_canonical.history_audience history_audience_result_id_user_id_fkey
ALTER TABLE ONLY gm06_canonical.history_audience
    ADD CONSTRAINT history_audience_result_id_user_id_fkey FOREIGN KEY (result_id, user_id) REFERENCES gm06_canonical.result_members(result_id, user_id) ON DELETE CASCADE;

-- FK CONSTRAINT: gm06_canonical.history_receipts history_receipts_result_id_fkey
ALTER TABLE ONLY gm06_canonical.history_receipts
    ADD CONSTRAINT history_receipts_result_id_fkey FOREIGN KEY (result_id) REFERENCES gm06_canonical.results(result_id) ON DELETE CASCADE;

-- FK CONSTRAINT: gm06_canonical.price_observations price_observations_catalogue_id_fkey
ALTER TABLE ONLY gm06_canonical.price_observations
    ADD CONSTRAINT price_observations_catalogue_id_fkey FOREIGN KEY (catalogue_id) REFERENCES dish_v3_private.catalogues(id);

-- FK CONSTRAINT: gm06_canonical.result_members result_members_result_id_fkey
ALTER TABLE ONLY gm06_canonical.result_members
    ADD CONSTRAINT result_members_result_id_fkey FOREIGN KEY (result_id) REFERENCES gm06_canonical.results(result_id) ON DELETE CASCADE;

-- FK CONSTRAINT: gm06_canonical.result_members result_members_user_id_fkey
ALTER TABLE ONLY gm06_canonical.result_members
    ADD CONSTRAINT result_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- FK CONSTRAINT: gm06_canonical.results results_catalogue_id_fkey
ALTER TABLE ONLY gm06_canonical.results
    ADD CONSTRAINT results_catalogue_id_fkey FOREIGN KEY (catalogue_id) REFERENCES dish_v3_private.catalogues(id);

-- FK CONSTRAINT: gm06_canonical.results results_result_id_fkey
ALTER TABLE ONLY gm06_canonical.results
    ADD CONSTRAINT results_result_id_fkey FOREIGN KEY (result_id) REFERENCES gm17_private.result_refs(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: gm06_canonical.results results_room_ref_id_fkey
ALTER TABLE ONLY gm06_canonical.results
    ADD CONSTRAINT results_room_ref_id_fkey FOREIGN KEY (room_ref_id) REFERENCES gm17_private.room_refs(id);

-- FK CONSTRAINT: gm06_canonical.room_preferences room_preferences_room_id_fkey
ALTER TABLE ONLY gm06_canonical.room_preferences
    ADD CONSTRAINT room_preferences_room_id_fkey FOREIGN KEY (room_id) REFERENCES public.rooms(id) ON DELETE CASCADE;

-- FK CONSTRAINT: gm06_canonical.room_preferences room_preferences_room_id_user_id_fkey
ALTER TABLE ONLY gm06_canonical.room_preferences
    ADD CONSTRAINT room_preferences_room_id_user_id_fkey FOREIGN KEY (room_id, user_id) REFERENCES public.members(room_id, user_id) ON DELETE CASCADE;

-- FK CONSTRAINT: gm06_canonical.room_preferences room_preferences_user_id_fkey
ALTER TABLE ONLY gm06_canonical.room_preferences
    ADD CONSTRAINT room_preferences_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- FK CONSTRAINT: gm20_canonical_private.outbox_audience outbox_audience_result_id_fkey
ALTER TABLE ONLY gm20_canonical_private.outbox_audience
    ADD CONSTRAINT outbox_audience_result_id_fkey FOREIGN KEY (result_id) REFERENCES gm20_canonical_private.terminal_outbox(result_id) ON DELETE CASCADE;

-- FK CONSTRAINT: gm20_canonical_private.outbox_audience outbox_audience_result_id_user_id_fkey
ALTER TABLE ONLY gm20_canonical_private.outbox_audience
    ADD CONSTRAINT outbox_audience_result_id_user_id_fkey FOREIGN KEY (result_id, user_id) REFERENCES gm06_canonical.result_members(result_id, user_id) ON DELETE CASCADE;

-- FK CONSTRAINT: gm20_canonical_private.request_acks request_acks_user_id_fkey
ALTER TABLE ONLY gm20_canonical_private.request_acks
    ADD CONSTRAINT request_acks_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- FK CONSTRAINT: gm20_canonical_private.result_round_rows result_round_rows_result_id_fkey
ALTER TABLE ONLY gm20_canonical_private.result_round_rows
    ADD CONSTRAINT result_round_rows_result_id_fkey FOREIGN KEY (result_id) REFERENCES gm06_canonical.results(result_id) ON DELETE CASCADE;

-- FK CONSTRAINT: gm20_canonical_private.selection_secrets selection_secrets_result_id_fkey
ALTER TABLE ONLY gm20_canonical_private.selection_secrets
    ADD CONSTRAINT selection_secrets_result_id_fkey FOREIGN KEY (result_id) REFERENCES gm06_canonical.results(result_id) ON DELETE CASCADE;

-- FK CONSTRAINT: gm20_canonical_private.sessions sessions_result_id_fkey
ALTER TABLE ONLY gm20_canonical_private.sessions
    ADD CONSTRAINT sessions_result_id_fkey FOREIGN KEY (result_id) REFERENCES gm06_canonical.results(result_id) ON DELETE SET NULL;

-- FK CONSTRAINT: gm20_canonical_private.sessions sessions_room_id_fkey
ALTER TABLE ONLY gm20_canonical_private.sessions
    ADD CONSTRAINT sessions_room_id_fkey FOREIGN KEY (room_id) REFERENCES public.rooms(id) ON DELETE CASCADE;

-- FK CONSTRAINT: gm20_canonical_private.terminal_outbox terminal_outbox_result_id_fkey
ALTER TABLE ONLY gm20_canonical_private.terminal_outbox
    ADD CONSTRAINT terminal_outbox_result_id_fkey FOREIGN KEY (result_id) REFERENCES gm06_canonical.results(result_id) ON DELETE CASCADE;

-- FK CONSTRAINT: gm20_canonical_private.terminal_outbox terminal_outbox_room_ref_id_fkey
ALTER TABLE ONLY gm20_canonical_private.terminal_outbox
    ADD CONSTRAINT terminal_outbox_room_ref_id_fkey FOREIGN KEY (room_ref_id) REFERENCES gm17_private.room_refs(id);

-- FK CONSTRAINT: gm20_private.decision_seeds decision_seeds_result_id_fkey
ALTER TABLE ONLY gm20_private.decision_seeds
    ADD CONSTRAINT decision_seeds_result_id_fkey FOREIGN KEY (result_id) REFERENCES public.results(id) ON DELETE CASCADE;

-- FK CONSTRAINT: gm20_private.submission_wire submission_wire_submission_id_fkey
ALTER TABLE ONLY gm20_private.submission_wire
    ADD CONSTRAINT submission_wire_submission_id_fkey FOREIGN KEY (submission_id) REFERENCES public.submissions(id) ON DELETE CASCADE;

-- FK CONSTRAINT: public.results results_room_id_fk
ALTER TABLE ONLY public.results
    ADD CONSTRAINT results_room_id_fk FOREIGN KEY (room_id) REFERENCES public.rooms(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.results results_winner_round_dish_id_fk
ALTER TABLE ONLY public.results
    ADD CONSTRAINT results_winner_round_dish_id_fk FOREIGN KEY (winner_round_dish_id) REFERENCES public.round_dishes(id) DEFERRABLE INITIALLY DEFERRED;

-- ROW SECURITY: gm06_canonical.account_preferences
ALTER TABLE gm06_canonical.account_preferences ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: gm06_canonical.histories
ALTER TABLE gm06_canonical.histories ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: gm06_canonical.history_audience
ALTER TABLE gm06_canonical.history_audience ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: gm06_canonical.history_receipts
ALTER TABLE gm06_canonical.history_receipts ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: gm06_canonical.price_observations
ALTER TABLE gm06_canonical.price_observations ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: gm06_canonical.result_members
ALTER TABLE gm06_canonical.result_members ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: gm06_canonical.results
ALTER TABLE gm06_canonical.results ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: gm06_canonical.room_preferences
ALTER TABLE gm06_canonical.room_preferences ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: gm20_canonical_private.configuration
ALTER TABLE gm20_canonical_private.configuration ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: gm20_canonical_private.outbox_audience
ALTER TABLE gm20_canonical_private.outbox_audience ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: gm20_canonical_private.request_acks
ALTER TABLE gm20_canonical_private.request_acks ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: gm20_canonical_private.result_round_rows
ALTER TABLE gm20_canonical_private.result_round_rows ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: gm20_canonical_private.selection_secrets
ALTER TABLE gm20_canonical_private.selection_secrets ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: gm20_canonical_private.sessions
ALTER TABLE gm20_canonical_private.sessions ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: gm20_canonical_private.terminal_outbox
ALTER TABLE gm20_canonical_private.terminal_outbox ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: gm20_private.decision_seeds
ALTER TABLE gm20_private.decision_seeds ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: gm20_private.submission_wire
ALTER TABLE gm20_private.submission_wire ENABLE ROW LEVEL SECURITY;

-- POLICY: public.results gm17_result_member
CREATE POLICY gm17_result_member ON public.results FOR SELECT TO authenticated USING (gm17_private.is_member(room_id));

-- ROW SECURITY: public.results
ALTER TABLE public.results ENABLE ROW LEVEL SECURITY;

-- Quyền: ghi tường minh cho từng đối tượng (không dựa vào quyền mặc định).
revoke all on function gm06_canonical.check_history() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm06_canonical.check_member_count() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm06_canonical.history_receipt() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm06_canonical.history_visible(key uuid, viewer uuid, at_time timestamp with time zone) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm06_canonical.immutable() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm06_canonical.keep_consent() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm06_canonical.keep_reference() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm06_canonical.latest_price(release_id text, dish uuid) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm06_canonical.preference_guard() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm06_canonical.price_guard() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm06_canonical.register_result() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm06_canonical.same_transaction() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm06_canonical.unique_uuids(ids uuid[]) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm06_canonical.valid_card(c jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm06_canonical.valid_preferences(cuisines uuid[], categories uuid[], temperature text, flavor jsonb, budget jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm06_canonical.valid_price(p jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm06_canonical.valid_terminal(pool jsonb, podium jsonb, winner uuid, status text, reason text, round_no integer, scored integer) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm20_canonical_private.apply_tiebreak(room_key uuid, decision jsonb, seed_value text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm20_canonical_private.atomic_child() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm20_canonical_private.canonical_card(card jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm20_canonical_private.dispatch(command text, payload jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm20_canonical_private.evaluate_v4(input jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm20_canonical_private.finish(room_key uuid, source text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm20_canonical_private.result_projection(key uuid) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm20_canonical_private.save_history(room_key uuid, result_key uuid, roster uuid[], snapshot jsonb, locked_at timestamp with time zone, stamp timestamp with time zone) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm20_canonical_private.save_history_before_gm42(room_key uuid, result_key uuid, roster uuid[], snapshot jsonb, locked_at timestamp with time zone, stamp timestamp with time zone) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm20_canonical_private.view(room_key uuid, caller uuid) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm20_canonical_private.view_before_ready(room_key uuid, caller uuid) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm20_canonical_private.wire_card(card jsonb, row_key uuid) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm20_private.complete(m jsonb, roster jsonb, pool jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm20_private.decide(input jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm20_private.engine_input(room_key uuid, round_value integer) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm20_private.error(code text, status integer, room uuid, request_id text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm20_private.evaluate(input jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm20_private.finalize(room_key uuid, round_value integer) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm20_private.group_key(users uuid[]) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm20_private.invalid(issues jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm20_private.issue(code text, path text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm20_private.matrix_issues(m jsonb, roster jsonb, pool jsonb, allowed text[], path text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm20_private.pointer(s text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm20_private.select_winner(ids jsonb, seed text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm20_private.valid_ids(ids jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm20_private.wire_id(value jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm20_private.write_history(room_key uuid, result_key uuid) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm06_canonical.account_preferences from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm06_canonical.histories from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm06_canonical.history_audience from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm06_canonical.history_receipts from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm06_canonical.price_observations from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm06_canonical.result_members from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm06_canonical.results from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm06_canonical.room_preferences from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm20_canonical_private.configuration from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm20_canonical_private.outbox_audience from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm20_canonical_private.request_acks from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm20_canonical_private.result_round_rows from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm20_canonical_private.selection_secrets from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm20_canonical_private.sessions from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm20_canonical_private.terminal_outbox from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm20_private.decision_seeds from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm20_private.submission_wire from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table public.results from anon, authenticated, gm06_publisher, public, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public.results to service_role;
grant select (finalized_at) on table public.results to authenticated;
grant select (id) on table public.results to authenticated;
grant select (match_tier) on table public.results to authenticated;
grant select (policy_version) on table public.results to authenticated;
grant select (reason_code) on table public.results to authenticated;
grant select (room_id) on table public.results to authenticated;
grant select (version) on table public.results to authenticated;
grant select (winner_round_dish_id) on table public.results to authenticated;

commit;
