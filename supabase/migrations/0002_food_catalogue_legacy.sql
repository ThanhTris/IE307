-- 0002_food_catalogue_legacy: Dữ liệu quán, món theo quán, lịch bán, coverage và import (luồng food-v1 cũ).
-- Bản gộp theo chức năng, xem ADR-032. Bộ migration cũ nằm ở supabase/archive/migrations-2026-11/.
-- Định nghĩa cuối cùng đến từ: 0001_core_schema, 0002_food_import_receipts, 0004_access_policies, 0005_gm18_discovery_rpc, 0018_food_eligibility, 0033_gm18_dish_catalogue.

begin;
set local check_function_bodies = off;

-- FUNCTION: gm06_private.exception_valid(jsonb, text, text, bigint)
CREATE FUNCTION gm06_private.exception_valid(v jsonb, status text, last_order text, offset_day bigint) RETURNS boolean
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO 'pg_catalog', 'gm06_private'
    AS $$
declare a jsonb; b jsonb; point bigint; start_min bigint; end_min bigint; inside boolean := false;
begin
  if status <> 'open' then return v = '[]'::jsonb and last_order is null and offset_day is null; end if;
  if jsonb_array_length(v) = 0 or (last_order is null) <> (offset_day is null) then return false; end if;
  point := gm06_private.minute_of_day(last_order) + offset_day*1440;
  for a in select value from jsonb_array_elements(v) loop
    if not gm06_private.interval_valid(a->>'startTime',a->>'endTime',(a->>'endDayOffset')::bigint,(a->>'is24Hours')::boolean) then return false; end if;
    start_min := gm06_private.minute_of_day(a->>'startTime');
    end_min := gm06_private.minute_of_day(a->>'endTime')+(a->>'endDayOffset')::bigint*1440;
    inside := inside or (point >= start_min and point < end_min);
  end loop;
  -- Multiple intervals may touch, but cannot overlap or duplicate.
  if exists(select 1 from jsonb_array_elements(v) with ordinality a(val,ord)
      join jsonb_array_elements(v) with ordinality b(val,ord) on a.ord < b.ord
      where greatest(gm06_private.minute_of_day(a.val->>'startTime'),gm06_private.minute_of_day(b.val->>'startTime')) <
        least(gm06_private.minute_of_day(a.val->>'endTime')+(a.val->>'endDayOffset')::int*1440,
              gm06_private.minute_of_day(b.val->>'endTime')+(b.val->>'endDayOffset')::int*1440)) then return false; end if;
  return last_order is null or coalesce(inside,false);
end $$;

-- FUNCTION: gm06_private.flavor_valid(jsonb)
CREATE FUNCTION gm06_private.flavor_valid(v jsonb) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $$
  select case when v is null or v = 'null'::jsonb then true else not exists (
    select 1 from jsonb_each(v) p where
      (p.value->'present' = 'null'::jsonb and p.value->>'intensity' <> 'unknown') or
      (p.value->'present' = 'false'::jsonb and p.value->>'intensity' <> 'none') or
      (p.value->'present' = 'true'::jsonb and p.value->>'intensity' = 'none')) end
$$;

-- FUNCTION: gm06_private.interval_valid(text, text, bigint, boolean)
CREATE FUNCTION gm06_private.interval_valid(s text, e text, offset_day bigint, full_day boolean) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    SET search_path TO 'pg_catalog', 'gm06_private'
    AS $$
  select coalesce(s is not null and e is not null and offset_day in (0,1) and
    gm06_private.minute_of_day(e)+offset_day*1440-gm06_private.minute_of_day(s) between 1 and 1440 and
    full_day = (gm06_private.minute_of_day(e)+offset_day*1440-gm06_private.minute_of_day(s)=1440),false)
$$;

-- FUNCTION: gm06_private.json_matches(jsonb, jsonb)
CREATE FUNCTION gm06_private.json_matches(v jsonb, s jsonb) RETURNS boolean
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO 'pg_catalog', 'gm06_private'
    AS $$
declare k text; child jsonb; actual text; expected jsonb; n numeric;
begin
  if v is null then return false; end if;
  -- Closed vocabulary; unsupported rules fail rather than silently allow data.
  for k in select jsonb_object_keys(s) loop
    if k not in ('type','anyOf','const','enum','pattern','minLength','maxLength',
      'minimum','maximum','properties','required','additionalProperties',
      'items','minItems','maxItems','uniqueItems','minProperties') then return false; end if;
  end loop;
  if s ? 'anyOf' then
    for child in select value from jsonb_array_elements(s->'anyOf') loop
      if gm06_private.json_matches(v, child) then return true; end if;
    end loop;
    return false;
  end if;
  if s ? 'const' and v <> s->'const' then return false; end if;
  if s ? 'enum' and not (s->'enum' @> jsonb_build_array(v)) then return false; end if;
  actual := jsonb_typeof(v); expected := s->'type';
  if expected is not null then
    if jsonb_typeof(expected) = 'array' then
      if not (expected @> jsonb_build_array(actual)) then return false; end if;
    elsif expected #>> '{}' = 'integer' then
      if actual <> 'number' then return false; end if;
      n := (v #>> '{}')::numeric;
      if n <> trunc(n) then return false; end if;
    elsif actual <> expected #>> '{}' then return false;
    end if;
  end if;
  case actual
  when 'string' then
    k := v #>> '{}';
    if s ? 'pattern' and not (k ~ (s->>'pattern')) then return false; end if;
    if s ? 'minLength' and char_length(k) < (s->>'minLength')::int then return false; end if;
    if s ? 'maxLength' and char_length(k) > (s->>'maxLength')::int then return false; end if;
  when 'number' then
    n := (v #>> '{}')::numeric;
    if s ? 'minimum' and n < (s->>'minimum')::numeric then return false; end if;
    if s ? 'maximum' and n > (s->>'maximum')::numeric then return false; end if;
  when 'object' then
    if s ? 'minProperties' and (select count(*) from jsonb_object_keys(v)) < (s->>'minProperties')::int then return false; end if;
    for k in select jsonb_array_elements_text(coalesce(s->'required','[]')) loop
      if not (v ? k) then return false; end if;
    end loop;
    for k, child in select * from jsonb_each(v) loop
      if s->'properties' ? k then
        if not gm06_private.json_matches(child, s->'properties'->k) then return false; end if;
      elsif s->'additionalProperties' = 'false'::jsonb then return false;
      end if;
    end loop;
  when 'array' then
    if s ? 'minItems' and jsonb_array_length(v) < (s->>'minItems')::int then return false; end if;
    if s ? 'maxItems' and jsonb_array_length(v) > (s->>'maxItems')::int then return false; end if;
    if s->'uniqueItems' = 'true'::jsonb and
       (select count(distinct value) <> count(*) from jsonb_array_elements(v)) then return false; end if;
    for child in select value from jsonb_array_elements(v) loop
      if not gm06_private.json_matches(child, s->'items') then return false; end if;
    end loop;
  else null;
  end case;
  return true;
end $$;

-- FUNCTION: gm06_private.lock_references()
CREATE FUNCTION gm06_private.lock_references() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'gm06_private'
    AS $$
begin
  -- A tuple UPDATE, rather than an advisory/row lock alone, makes a transaction
  -- with a stale REPEATABLE READ snapshot fail with 40001. READ COMMITTED waits
  -- here, then the volatile deferred check sees the preceding committed writes.
  update gm06_private.reference_epoch set epoch=epoch+1 where singleton;
  if not found then
    raise exception using errcode='23514',message='GM06_REFERENCE_LOCK_MISSING';
  end if;
  return null;
end $$;

-- FUNCTION: gm06_private.lock_schedule_group()
CREATE FUNCTION gm06_private.lock_schedule_group() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare group_id uuid;
begin
  -- A real tuple update also rejects write skew under REPEATABLE READ (40001);
  -- a lock alone would leave the second writer's old snapshot unchanged.
  for group_id in select schedule_id from public.schedule_groups
      where schedule_id in (new.schedule_id,old.schedule_id) order by schedule_id loop
    update public.schedule_groups set version=version+1 where schedule_id=group_id;
  end loop;
  if TG_OP='DELETE' then return old; else return new; end if;
end $$;

-- FUNCTION: gm06_private.minute_of_day(text)
CREATE FUNCTION gm06_private.minute_of_day(t text) RETURNS integer
    LANGUAGE sql IMMUTABLE STRICT
    SET search_path TO 'pg_catalog'
    AS $$
  select split_part(t,':',1)::integer*60 + split_part(t,':',2)::integer
$$;

-- FUNCTION: gm06_private.polygon_valid(jsonb)
CREATE FUNCTION gm06_private.polygon_valid(v jsonb) RETURNS boolean
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $$
declare ring jsonb; point jsonb;
begin
  if v is null then return true; end if;
  for ring in select value from jsonb_array_elements(v->'coordinates') loop
    if ring->0 <> ring->(jsonb_array_length(ring)-1) then return false; end if;
    for point in select value from jsonb_array_elements(ring) loop
      if (point->>0)::numeric not between -180 and 180 or (point->>1)::numeric not between -90 and 90 then return false; end if;
    end loop;
  end loop;
  return true;
end $$;

-- FUNCTION: gm06_private.reference_guard()
CREATE FUNCTION gm06_private.reference_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'gm06_private'
    AS $_$
declare edge jsonb; bad boolean; path text[];
begin
  for edge in select value from jsonb_array_elements(TG_ARGV[0]::jsonb) loop
    select array_agg(value order by ord) into path from jsonb_array_elements_text(edge->'path') with ordinality p(value,ord);
    execute format('select exists(select 1 from public.%I s cross join lateral gm06_private.reference_values(to_jsonb(s),$1) r(value) where not exists(select 1 from %I.%I t where t.%I = r.value::uuid))',
      edge->>'table',edge->>'target_schema',edge->>'target',edge->>'key') into bad using path;
    if bad then raise exception using errcode='23503', message='GM06_NESTED_FK', detail=edge->>'table'||'.'||array_to_string(path,'.'); end if;
  end loop;
  return null;
end $_$;

-- FUNCTION: gm06_private.reference_values(jsonb, text[])
CREATE FUNCTION gm06_private.reference_values(v jsonb, parts text[]) RETURNS SETOF text
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO 'pg_catalog', 'gm06_private'
    AS $$
declare child jsonb;
begin
  if v is null or v = 'null'::jsonb then return; end if;
  if cardinality(parts)=0 then return next v #>> '{}'; return; end if;
  if parts[1]='*' then
    for child in select value from jsonb_each(v) loop
      return query select * from gm06_private.reference_values(child,parts[2:]);
    end loop;
  elsif parts[1]='[]' then
    for child in select value from jsonb_array_elements(v) loop
      return query select * from gm06_private.reference_values(child,parts[2:]);
    end loop;
  else
    return query select * from gm06_private.reference_values(v->parts[1],parts[2:]);
  end if;
end $$;

-- FUNCTION: gm06_private.relation_guard()
CREATE FUNCTION gm06_private.relation_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'gm06_private'
    AS $$
begin
  if exists(select 1 from public.venue_dishes o join public.venues v on v.id=o.venue_id
    join public.schedule_groups g on g.schedule_id=o.schedule_id
    where g.timezone<>v.timezone or (o.service_mode is not null and not o.service_mode=any(v.service_modes))) then
    raise exception using errcode='23514',message='GM06_OFFERING_CONTEXT';
  end if;
  if exists(select 1 from public.weekly_schedules a join public.weekly_schedules b
       on a.schedule_id=b.schedule_id and a.id<b.id
       cross join (values(-10080),(0),(10080)) w(shift)
       where a.status='open' and b.status='open' and
       greatest((a.day_of_week-1)*1440+gm06_private.minute_of_day(a.start_time),
         (b.day_of_week-1)*1440+gm06_private.minute_of_day(b.start_time)+w.shift) <
       least((a.day_of_week-1+a.end_day_offset)*1440+gm06_private.minute_of_day(a.end_time),
         (b.day_of_week-1+b.end_day_offset)*1440+gm06_private.minute_of_day(b.end_time)+w.shift)) then
    raise exception using errcode='23514',message='GM06_SCHEDULE_OVERLAP';
  end if;
  if exists(select 1 from public.votes v join public.submissions s on s.id=v.submission_id
    join public.round_dishes p on p.id=v.round_dish_id where
    s.room_id<>p.room_id or s.round<>p.round or
    (s.round=1 and v.value not in ('WANT','OK','NO')) or
    (s.round=2 and v.value not in ('KEEP','REMOVE'))) then
    raise exception using errcode='23514',message='GM06_VOTE_ROOM_ROUND';
  end if;
  if exists(select 1 from public.results r join public.round_dishes p on p.id=r.winner_round_dish_id
    where r.room_id<>p.room_id or not p.choice_id=any(r.tied_choice_ids) or
    (r.reason_code='UNANIMOUS_WANT' and p.round<>1) or
    (r.reason_code='ACCEPTABLE_FINAL' and p.round<>2)) then
    raise exception using errcode='23514',message='GM06_RESULT_REFERENCE';
  end if;
  -- Wrong taxonomy type is invalid even when the UUID exists.
  if exists(select 1 from public.dishes d cross join lateral unnest(d.cuisine_ids) x(id)
       join public.taxonomy t on t.id=x.id where t.type<>'cuisine') or
     exists(select 1 from public.dishes d cross join lateral unnest(d.category_ids) x(id)
       join public.taxonomy t on t.id=x.id where t.type<>'category') or
     exists(select 1 from public.preferences d cross join lateral unnest(d.cuisine_ids) x(id)
       join public.taxonomy t on t.id=x.id where t.type<>'cuisine') or
     exists(select 1 from public.preferences d cross join lateral unnest(d.category_ids) x(id)
       join public.taxonomy t on t.id=x.id where t.type<>'category') then
    raise exception using errcode='23514',message='GM06_TAXONOMY_TYPE';
  end if;
  if exists(select 1 from public.schedule_groups g where not exists(
       select 1 from public.weekly_schedules w where w.schedule_id=g.schedule_id)) then
    raise exception using errcode='23514',message='GM06_EMPTY_SCHEDULE_GROUP';
  end if;
  if exists(select 1 from (
       select profile_overrides profile from public.venue_dishes
       union all select effective_profile from public.round_dishes) d
       cross join lateral jsonb_array_elements_text(d.profile->'cuisineIds') x(id)
       join public.taxonomy t on t.id=x.id::uuid where t.type<>'cuisine') or
     exists(select 1 from (
       select profile_overrides profile from public.venue_dishes
       union all select effective_profile from public.round_dishes) d
       cross join lateral jsonb_array_elements_text(d.profile->'categoryIds') x(id)
       join public.taxonomy t on t.id=x.id::uuid where t.type<>'category') then
    raise exception using errcode='23514',message='GM06_PROFILE_TAXONOMY_TYPE';
  end if;
  return null;
end $$;

-- FUNCTION: gm06_private.roster_valid(uuid[], jsonb)
CREATE FUNCTION gm06_private.roster_valid(roster uuid[], consent jsonb) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $$
  select (select array_agg(id order by id) from unnest(roster) u(id)) =
    (select array_agg((entry->>'userId')::uuid order by (entry->>'userId')::uuid)
       from jsonb_array_elements(consent) e(entry))
$$;

-- FUNCTION: gm06_private.timezone_valid(text)
CREATE FUNCTION gm06_private.timezone_valid(v text) RETURNS boolean
    LANGUAGE sql STABLE STRICT
    SET search_path TO 'pg_catalog'
    AS $$
  select exists(select 1 from pg_timezone_names where name = v)
$$;

-- FUNCTION: gm06_private.version_guard()
CREATE FUNCTION gm06_private.version_guard() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog'
    AS $$
begin
  if to_jsonb(new)->TG_ARGV[0] <> to_jsonb(old)->TG_ARGV[0] then
    raise exception using errcode='23514', message='GM06_IMMUTABLE_KEY';
  end if;
  if new is distinct from old and new.version <= old.version then
    raise exception using errcode='23514', message='GM06_VERSION_MUST_INCREASE';
  end if;
  if TG_TABLE_NAME in ('results','submissions','votes','idempotency') and new is distinct from old then
    raise exception using errcode='23514', message='GM06_ACK_RESULT_IMMUTABLE';
  end if;
  return new;
end $$;

-- FUNCTION: gm18_api_private.authorize(text)
CREATE FUNCTION gm18_api_private.authorize(operation text) RETURNS text
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog'
    AS $$
declare caller uuid:=auth.uid();now_at timestamptz:=statement_timestamp();used int;limit_value int;
begin
 if caller is null or not exists(select 1 from auth.users where id=caller) then return 'AUTH_REQUIRED';end if;
 select reads_per_minute into limit_value from gm18_api_private.policy where singleton;
 delete from gm18_api_private.read_windows where expires_at<=now_at;
 insert into gm18_api_private.read_windows as w values(caller,operation,now_at,1,now_at+interval '1 minute')
 on conflict on constraint read_windows_pkey do update set hits=w.hits+1 returning hits into used;
 if used>limit_value then return 'RATE_LIMITED';end if;
 return null;
end$$;

-- FUNCTION: gm18_api_private.dish_card(jsonb)
CREATE FUNCTION gm18_api_private.dish_card(source jsonb) RETURNS jsonb
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $$
declare observation jsonb:=source->'priceObservation'; price jsonb:='null'; terms jsonb; answer jsonb; key text;
begin
 if gm06_canonical.valid_price(observation) is not true then observation:='null'; end if;
 if observation<>'null' and observation->'amount'<>'null' and observation->'currency'<>'null'
    and observation->'unit'<>'null' and observation->'sourceRef'<>'null' then
  price:=jsonb_build_object('amount',observation->'amount','currency',observation->'currency',
   'unit',observation->'unit','sourceRef',observation->'sourceRef','servingSize',observation->'servingSize','checkedAt',observation->'observedAt');
 end if;
 answer:=dish_v4_private.card(source)||jsonb_build_object('priceReference',price,'priceObservation',coalesce(observation,'null'),
  'taxonomyVersion',case when jsonb_typeof(source->'taxonomyVersion')='string' then source->'taxonomyVersion' else 'null'::jsonb end);
 foreach key in array array['cuisineTerms','categoryTerms'] loop
  select coalesce(jsonb_agg(jsonb_build_object('id',v->'id','type',v->'type','code',v->'code','label',v->'label','version',v->'version') order by ord),'[]')
   into terms from jsonb_array_elements(case when jsonb_typeof(source->key)='array' then source->key else '[]'::jsonb end) with ordinality x(v,ord);
  answer:=answer||jsonb_build_object(key,terms);
 end loop;
 return answer;
end $$;

-- FUNCTION: gm18_api_private.dish_read(jsonb, boolean)
CREATE FUNCTION gm18_api_private.dish_read(payload jsonb, preview boolean) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
declare caller uuid:=auth.uid(); c dish_v3_private.catalogues%rowtype; meal text; requested integer;
 available integer; dishes jsonb; pref jsonb; allowed text[];
begin
 if caller is null or not exists(select 1 from auth.users where id=caller) then return dish_v4_private.fail('AUTH_REQUIRED','{}',401); end if;
 if not gm19_private.allow_call(case when preview then 'gm18_dish_preview' else 'gm18_dish_catalogue' end,60) then
  return dish_v4_private.fail('RATE_LIMITED','{}',429);
 end if;
 if jsonb_typeof(payload) is distinct from 'object' then return dish_v4_private.fail('INVALID_INPUT'); end if;
 if payload->>'contractVersion' is distinct from 'dish-catalogue/roadmap-v2/GM-18.2' then return dish_v4_private.fail('UNSUPPORTED_CONTRACT_VERSION'); end if;
 allowed:=case when preview then array['contractVersion','mealSlot','dishCount','preferences'] else array['contractVersion','mealSlot'] end;
 if exists(select 1 from jsonb_object_keys(payload) k where not k=any(allowed)) then return dish_v4_private.fail('UNSUPPORTED_FIELD'); end if;
 meal:=payload->>'mealSlot';
 if (preview or payload ? 'mealSlot') and (jsonb_typeof(payload->'mealSlot') is distinct from 'string' or meal not in('breakfast','lunch','dinner','snack')) then return dish_v4_private.fail('INVALID_INPUT'); end if;
 if preview then
  if jsonb_typeof(payload->'dishCount') is distinct from 'number' then return dish_v4_private.fail('INVALID_INPUT'); end if;
  if (payload->>'dishCount')::numeric not between 10 and 20 or trunc((payload->>'dishCount')::numeric)<>(payload->>'dishCount')::numeric then return dish_v4_private.fail('INVALID_INPUT'); end if;
  requested:=((payload->>'dishCount')::numeric)::integer;
  if payload ? 'preferences' then
   pref:=payload->'preferences';
   if dish_v4_private.valid_preferences(pref) is not true then return dish_v4_private.fail('INVALID_INPUT'); end if;
  end if;
 end if;
 select * into c from dish_v3_private.catalogues where active;
 if not found or jsonb_array_length(c.cards)>1000 then return dish_v4_private.fail('CATALOGUE_NOT_READY','{}',503); end if;
 -- Normalize identity comparison; a malformed SQL-installed release must not return duplicate dishes.
 if (select count(*)<>count(distinct lower(v->>'dishId')) from jsonb_array_elements(c.cards) v) then return dish_v4_private.fail('CATALOGUE_NOT_READY','{}',503); end if;
 select count(*) into available from jsonb_array_elements(c.cards) v where meal is null or v->'mealSlots' ? meal;
 if preview and available<requested then return dish_v4_private.fail('INSUFFICIENT_DISHES',jsonb_build_object('available',available,'requested',requested),409); end if;
 select coalesce(jsonb_agg(gm18_api_private.dish_card(v) order by v->>'dishId' collate "C"),'[]') into dishes
 from (select v from jsonb_array_elements(c.cards) v where meal is null or v->'mealSlots' ? meal
       order by v->>'dishId' collate "C" limit coalesce(requested,1000)) x;
 return jsonb_build_object('ok',true,'data',jsonb_build_object(
  'contractVersion','dish-catalogue/roadmap-v2/GM-18.2','projectionVersion','GM18.2',
  'catalogueVersion',c.id,'catalogueSha',c.source_sha,'testOnly',c.test_only,
  'mealSlot',meal,'available',available,'requested',requested,'previewOnly',preview,
  'preferenceRanking','UNSUPPORTED','dishes',dishes));
end $$;

-- FUNCTION: gm18_api_private.error(text, integer)
CREATE FUNCTION gm18_api_private.error(code text, status integer) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog'
    AS $$
begin
 perform set_config('response.status',status::text,true);
 -- Top-level messageKey supports GM-07 transport's non-2xx mapping; nested error
 -- supports normal ReadResult envelopes. No SQL details or private identifiers.
 return jsonb_build_object('ok',false,'messageKey',code,'error',jsonb_build_object('messageKey',code));
end$$;

-- FUNCTION: gm18_api_private.project_pool(jsonb, jsonb, timestamp with time zone)
CREATE FUNCTION gm18_api_private.project_pool(pool jsonb, bundle jsonb, target_at timestamp with time zone) RETURNS jsonb
    LANGUAGE plpgsql STABLE
    SET search_path TO 'pg_catalog'
    AS $$
declare item jsonb;art jsonb;source_value jsonb;cards jsonb:='[]';safe_art jsonb;
begin
 for item in select value from jsonb_array_elements(pool) loop
   art:=item->'artwork';safe_art:='null';
   select value into source_value from jsonb_array_elements(bundle#>'{entities,dataSources}') where value->>'sourceRef'=art->>'sourceRef';
   if art->>'usageRights' in ('granted','licensed','public_domain')
     and source_value->>'usageRights' in ('granted','licensed','public_domain')
     and gm18_private.fresh(source_value,statement_timestamp(),greatest(target_at,statement_timestamp()))
     and (art->>'usageRights'<>'licensed' or nullif(art->>'license','') is not null) then
     safe_art:=jsonb_build_object('url',art->>'url','usageRights',art->>'usageRights','license',art->'license','attribution',art->'attribution');
   end if;
   cards:=cards||jsonb_build_array(jsonb_build_object(
     'roundDishId',item->>'roundDishId','choiceId',item->>'choiceId','dishId',item->>'dishId','name',item->>'name',
     'description',item->'description','cuisineIds',item->'cuisineIds','categoryIds',item->'categoryIds',
     'origin',coalesce(item->>'origin','unknown'),'temperature',item->'temperature','flavor',item->'flavor','artwork',safe_art,
     'priceMin',item->'priceMin','priceMax',item->'priceMax','currency',item->'currency','unit',item->'unit',
     'servingSize',item->'servingSize','price',item->'price','venueId',item->>'venueId','venueName',item->>'venueName',
     'venueAddress',coalesce(item->>'venueAddress',''),'distanceM',item->'distanceM',
     'offeringIds',item->'offeringIds','availability',item->>'availability'));
 end loop;
 return cards;
end$$;

-- FUNCTION: gm18_api_private.read_snapshot()
CREATE FUNCTION gm18_api_private.read_snapshot() RETURNS jsonb
    LANGUAGE plpgsql STABLE
    SET search_path TO 'pg_catalog'
    AS $$
declare version_name text;bundle jsonb;entity record;published_rows jsonb;entity_map jsonb:='{}';
begin
 select dataset_version into version_name from public.dataset_versions
 where review_status='published' and not fixture_only and checked_at<=statement_timestamp()
   and valid_until>statement_timestamp()
 order by checked_at desc,dataset_version collate "C" desc,id limit 1;
 -- ADR-014: safe version metadata from real test data, never expose draft rows.
 if version_name is null then
   select dataset_version into version_name from public.dataset_versions where not fixture_only
     order by checked_at desc nulls last,dataset_version collate "C" desc,id limit 1;
 end if;
 version_name:=coalesce(version_name,'unavailable');
 bundle:=gm18_private.snapshot(version_name);
 for entity in select * from jsonb_each(bundle->'entities') loop
   select coalesce(jsonb_agg(value),'[]') into published_rows from jsonb_array_elements(entity.value)
   where value->>'reviewStatus'='published' and not coalesce((value->>'fixtureOnly')::boolean,true);
   entity_map:=jsonb_set(entity_map,array[entity.key],published_rows,true);
 end loop;
 return jsonb_build_object('contractVersion','1.1.0','datasetVersion',version_name,'fixtureOnly',false,'entities',entity_map);
end$$;

-- FUNCTION: gm18_api_private.taxonomy_ids_valid(jsonb, text)
CREATE FUNCTION gm18_api_private.taxonomy_ids_valid(values_array jsonb, kind text) RETURNS boolean
    LANGUAGE plpgsql STABLE
    SET search_path TO 'pg_catalog'
    AS $_$
declare value jsonb;id_value text;
begin
 if values_array is null or values_array='null'::jsonb then return true;end if;
 if jsonb_typeof(values_array)<>'array' then return false;end if;
 if jsonb_array_length(values_array)>32 then return false;end if;
 if (select count(*) from jsonb_array_elements(values_array))<>
    (select count(distinct v) from jsonb_array_elements(values_array) v) then return false;end if;
 for value in select v from jsonb_array_elements(values_array) v loop
   if jsonb_typeof(value)<>'string' then return false;end if;
   id_value:=value#>>'{}';
   if id_value!~'^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return false;end if;
   if not exists(select 1 from public.taxonomy t where t.id::text=id_value and t.type=kind
     and t.review_status='published' and not t.fixture_only) then return false;end if;
 end loop;
 return true;
end$_$;

-- FUNCTION: gm18_private.discovery(jsonb, timestamp with time zone)
CREATE FUNCTION gm18_private.discovery(bundle jsonb, evaluated_at timestamp with time zone) RETURNS jsonb
    LANGUAGE sql STABLE
    SET search_path TO 'pg_catalog', 'gm18_private'
    AS $$
 with dataset as (
   select value from jsonb_array_elements(bundle#>'{entities,datasetVersions}')
   where value->>'datasetVersion'=bundle->>'datasetVersion'
     and gm18_private.sourced(bundle,value,evaluated_at,evaluated_at)
     and not coalesce((value->>'fixtureOnly')::boolean,false)
 ), areas as (
   select value from jsonb_array_elements(bundle#>'{entities,coverageAreas}')
   where gm18_private.sourced(bundle,value,evaluated_at,evaluated_at)
     and value->>'datasetVersion'=bundle->>'datasetVersion'
     and (select count(*) from dataset)=1
     and not coalesce((bundle->>'fixtureOnly')::boolean,true)
     and not coalesce((value->>'fixtureOnly')::boolean,false)
 ), anchors as (
   select a.value from jsonb_array_elements(bundle#>'{entities,publicAnchors}') a join areas c on c.value->>'areaId'=a.value->>'coverageId'
   where gm18_private.sourced(bundle,a.value,evaluated_at,evaluated_at)
     and (a.value->>'isPublic')::boolean and not coalesce((a.value->>'fixtureOnly')::boolean,false)
     and gm18_private.inside_polygon(c.value->'boundary',(a.value->>'lat')::float8,(a.value->>'lng')::float8)
 ) select jsonb_build_object(
   'coverageAreas',(select coalesce(jsonb_agg(jsonb_build_object('id',value->>'areaId','name',value->>'name',
     'adminAreaId',coalesce(value->>'adminAreaId','')) order by value->>'areaId' collate "C"),'[]') from areas),
   'anchors',(select coalesce(jsonb_agg(jsonb_build_object('id',value->>'anchorId','coverageId',value->>'coverageId',
     'name',value->>'name','address',coalesce(value->>'address',''),'lat',value->'lat','lng',value->'lng')
     order by value->>'anchorId' collate "C"),'[]') from anchors),
   'serverTime',to_char(evaluated_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
$$;

-- FUNCTION: gm18_private.distance_m(double precision, double precision, double precision, double precision)
CREATE FUNCTION gm18_private.distance_m(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision) RETURNS double precision
    LANGUAGE sql IMMUTABLE STRICT
    SET search_path TO 'pg_catalog'
    AS $$
 select 6371000*2*asin(sqrt(least(1.0,greatest(0.0,
   power(sin(radians(lat2-lat1)/2),2)+cos(radians(lat1))*cos(radians(lat2))*power(sin(radians(lng2-lng1)/2),2)))))
$$;

-- FUNCTION: gm18_private.evaluate(jsonb, jsonb, timestamp with time zone, jsonb)
CREATE FUNCTION gm18_private.evaluate(bundle jsonb, input jsonb, evaluated_at timestamp with time zone, policy jsonb) RETURNS jsonb
    LANGUAGE plpgsql STABLE
    SET search_path TO 'pg_catalog', 'gm18_private'
    AS $$
declare ctx jsonb:=input->'context'; desired_at timestamptz:=(ctx->>'desiredAt')::timestamptz;
 until_at timestamptz:=greatest(evaluated_at,desired_at);radius_m float8:=(ctx->>'radiusM')::float8;
 anchor jsonb;coverage jsonb;dataset jsonb;has_context boolean;offering jsonb;venue jsonb;dish jsonb;profile jsonb;
 reason text;confirmation boolean;venue_state text;offer_state text;active jsonb;artwork jsonb;price jsonb;
 choice_id text;candidate jsonb;eligible jsonb:='[]';excluded jsonb:='[]';needs_confirmation jsonb:='[]';
 categories jsonb;category text;participants jsonb;budget jsonb;affinity int;budget_fit int;recent int;
 sorted jsonb;grouped jsonb:='[]';pool jsonb:='[]';seen text[]:='{}';eligible_ids jsonb;reason_codes jsonb;total int;
begin
 if evaluated_at is null or desired_at is null or not isfinite(evaluated_at) or not isfinite(desired_at)
   or radius_m is null or radius_m::text in ('NaN','Infinity','-Infinity') or radius_m<=0
   or coalesce((policy->>'maxRadiusM')::float8,0)<=0 or coalesce((policy->>'maxFutureSeconds')::float8,0)<=0
   or (policy->>'maxRadiusM')::float8::text in ('NaN','Infinity','-Infinity')
   or (policy->>'maxFutureSeconds')::float8::text in ('NaN','Infinity','-Infinity')
   or radius_m>(policy->>'maxRadiusM')::float8
   or desired_at>evaluated_at+make_interval(secs=>(policy->>'maxFutureSeconds')::float8)
   or coalesce(ctx->>'mealSlot','') not in ('breakfast','lunch','dinner','snack')
   or coalesce(ctx->>'serviceMode','') not in ('dine_in','takeaway','delivery')
   or (ctx->>'timeHint' is not null and ctx->>'timeHint'<>'late_night')
   or coalesce(input->>'poolSeed','')='' then raise exception using errcode='22023',message='INVALID_INPUT';end if;
 if not coalesce((policy->>'fixtureMode')::boolean,false) and (
   (bundle->>'fixtureOnly')::boolean or exists(select 1 from jsonb_each(bundle->'entities') e,
     lateral jsonb_array_elements(e.value) r where coalesce((r.value->>'fixtureOnly')::boolean,false))) then
   raise exception using errcode='22023',message='FIXTURE_NOT_ALLOWED';end if;
 select value into anchor from jsonb_array_elements(bundle#>'{entities,publicAnchors}') where value->>'anchorId'=ctx->>'anchorId';
 select value into coverage from jsonb_array_elements(bundle#>'{entities,coverageAreas}') where value->>'areaId'=anchor->>'coverageId';
 select case when count(*)=1 then jsonb_agg(value)->0 else null end into dataset
   from jsonb_array_elements(bundle#>'{entities,datasetVersions}') where value->>'datasetVersion'=bundle->>'datasetVersion';
 has_context:=gm18_private.sourced(bundle,dataset,evaluated_at,until_at)
   and gm18_private.sourced(bundle,anchor,evaluated_at,until_at) and gm18_private.sourced(bundle,coverage,evaluated_at,until_at)
   and coverage->>'datasetVersion'=bundle->>'datasetVersion' and coalesce((anchor->>'isPublic')::boolean,false)
   and (ctx->>'coverageId' is null or ctx->>'coverageId'=anchor->>'coverageId')
   and gm18_private.inside_polygon(coverage->'boundary',(anchor->>'lat')::float8,(anchor->>'lng')::float8);
 for offering in select value from jsonb_array_elements(bundle#>'{entities,venueDishes}') order by value->>'offeringId' collate "C" loop
   select value into venue from jsonb_array_elements(bundle#>'{entities,venues}') where value->>'id'=offering->>'venueId';
   select value into dish from jsonb_array_elements(bundle#>'{entities,dishes}') where value->>'id'=offering->>'dishId';
   reason:='';confirmation:=false;
   if desired_at<evaluated_at then reason:='DESIRED_TIME_PASSED';confirmation:=true;
   elsif not coalesce(has_context,false) then reason:='OUT_OF_COVERAGE';
   elsif venue is null or dish is null then reason:='BROKEN_REFERENCE';confirmation:=true;
   elsif venue->>'lat' is null or venue->>'lng' is null then reason:='COORDINATES_UNKNOWN';confirmation:=true;
   elsif not gm18_private.inside_polygon(coverage->'boundary',(venue->>'lat')::float8,(venue->>'lng')::float8) then reason:='OUT_OF_COVERAGE';
   elsif gm18_private.distance_m((anchor->>'lat')::float8,(anchor->>'lng')::float8,(venue->>'lat')::float8,(venue->>'lng')::float8)>radius_m+1e-7 then reason:='OUTSIDE_RADIUS';
   elsif venue->>'status'<>'active' then reason:='VENUE_UNAVAILABLE';confirmation:=true;
   elsif offering->>'menuSource' is null then reason:='MENU_UNKNOWN';confirmation:=true;
   elsif not(gm18_private.sourced(bundle,venue,evaluated_at,until_at) and gm18_private.sourced(bundle,dish,evaluated_at,until_at)
     and gm18_private.sourced(bundle,offering,evaluated_at,until_at)) then reason:='SOURCE_OR_ROW_UNVERIFIED';confirmation:=true;
   elsif jsonb_array_length(dish->'mealSlots')=0 or dish->>'classificationStatus'<>'reviewed' then reason:='MEAL_UNKNOWN';confirmation:=true;
   elsif not(dish->'mealSlots' ? (ctx->>'mealSlot')) then reason:='MEAL_MISMATCH';
   elsif offering->>'serviceMode' is distinct from ctx->>'serviceMode' or not(venue->'serviceModes' ? (ctx->>'serviceMode')) then reason:='SERVICE_MODE_UNAVAILABLE';confirmation:=true;
   else
     venue_state:=gm18_private.schedule_state(bundle,venue->>'scheduleId',venue->>'timezone',desired_at,evaluated_at,'venue',venue->>'id');
     offer_state:=gm18_private.schedule_state(bundle,offering->>'scheduleId',venue->>'timezone',desired_at,evaluated_at,'offering',offering->>'offeringId');
     if venue_state='unknown' or offer_state='unknown' then reason:='SCHEDULE_UNKNOWN';confirmation:=true;
     elsif venue_state<>'open' or offer_state<>'open' then reason:='OUTSIDE_SCHEDULE';
     elsif exists(select 1 from jsonb_array_elements(bundle#>'{entities,availabilityOverrides}') r where
       r.value->>'offeringId'=offering->>'offeringId' and r.value->>'state' in ('sold_out','paused')
       and (r.value->>'observedAt')::timestamptz<=evaluated_at and (r.value->>'expiresAt')::timestamptz>until_at
       and gm18_private.sourced(bundle,r.value,evaluated_at,until_at)) then reason:='SOLD_OUT_OR_PAUSED';end if;
   end if;
   if reason<>'' then
     candidate:=jsonb_build_object('offeringId',offering->>'offeringId','reason',reason);
     if confirmation then needs_confirmation:=needs_confirmation||jsonb_build_array(candidate);
     else excluded:=excluded||jsonb_build_array(candidate);end if;
     continue;
   end if;
   profile:=dish||coalesce(nullif(offering->'profileOverrides','null'),'{}');
   choice_id:=(offering->>'dishId')||':'||coalesce(offering->>'variant','');
   price:=jsonb_build_object('priceMin',offering->'priceMin','priceMax',offering->'priceMax','unit',offering->'unit',
     'currency',offering->'currency','servingSize',offering->'servingSize','sourceRef',offering#>'{fieldSources,price}');
   artwork:=coalesce(nullif(offering->'artwork','null'),dish->'artwork');
   if coalesce(artwork->>'usageRights','unknown') not in ('granted','licensed','public_domain') then artwork:='null';end if;
   candidate:=jsonb_build_object('roundDishId',choice_id,'choiceId',choice_id,'dishId',offering->>'dishId','variant',offering->'variant',
     'name',dish->>'name','description',dish->'description','cuisineIds',profile->'cuisineIds','categoryIds',profile->'categoryIds',
     'origin',dish->'origin','temperature',profile->'temperature','flavor',profile->'flavor','artwork',artwork,
     'venueId',venue->>'id','venueName',venue->>'branchName','venueAddress',venue->'address',
     'distanceM',floor(gm18_private.distance_m((anchor->>'lat')::float8,(anchor->>'lng')::float8,(venue->>'lat')::float8,(venue->>'lng')::float8)+0.5),
     'representativeOfferingId',offering->>'offeringId','offeringIds',jsonb_build_array(offering->>'offeringId'),'price',price,
     'availability',case when exists(select 1 from jsonb_array_elements(bundle#>'{entities,availabilityOverrides}') r where
       r.value->>'offeringId'=offering->>'offeringId' and r.value->>'state'='available'
       and (r.value->>'observedAt')::timestamptz<=evaluated_at and (r.value->>'expiresAt')::timestamptz>until_at
       and gm18_private.sourced(bundle,r.value,evaluated_at,until_at)) then 'confirmed' else 'scheduled' end)|| (price-'sourceRef');
   eligible:=eligible||jsonb_build_array(candidate);
 end loop;
 select coalesce(jsonb_agg(value->>'representativeOfferingId' order by value->>'representativeOfferingId' collate "C"),'[]') into eligible_ids from jsonb_array_elements(eligible);
 participants:=coalesce(input->'preferencesByParticipant','{}');
 select coalesce(jsonb_agg(cat order by cat collate "C"),'[]') into categories from
   (select distinct jsonb_array_elements_text(coalesce(value->'categoryIds','[]')) cat from jsonb_each(participants)) cats;
 if jsonb_typeof(ctx->'budget')='number' then budget:=jsonb_build_object('max',ctx->'budget','currency','VND','unit','person');
 else budget:=ctx->'budget';end if;
 sorted:='[]';
 for candidate in select value from jsonb_array_elements(eligible) loop
   select count(*) into affinity from jsonb_each(participants) p,
     lateral (select value from jsonb_array_elements_text(coalesce(p.value->'categoryIds','[]'))
              where candidate->'categoryIds' ? value
       union all select value from jsonb_array_elements_text(coalesce(p.value->'cuisineIds','[]')) where candidate->'cuisineIds' ? value) matches;
   select affinity + coalesce(sum(
     case when p.value->>'temperature' is not null and p.value->>'temperature'<>'unknown'
       and candidate->>'temperature'=p.value->>'temperature' then 1 else 0 end
     + (select coalesce(sum(
       case when f.value->>'present' is not null and candidate#>>array['flavor',f.key,'present']=f.value->>'present' then 1 else 0 end
       + case when f.value->>'intensity' is not null and f.value->>'intensity'<>'unknown'
         and candidate#>>array['flavor',f.key,'intensity']=f.value->>'intensity' then 1 else 0 end),0)
       from jsonb_each(coalesce(nullif(p.value->'flavor','null'),'{}')) f)),0)
     into affinity from jsonb_each(participants) p;
   budget_fit:=case when candidate->>'currency'=budget->>'currency' and candidate->>'unit'=budget->>'unit'
     and (candidate->>'priceMax')::numeric<=(budget->>'max')::numeric then 1 else 0 end;
   recent:=case when coalesce((ctx->>'avoidRecent')::boolean,false) and coalesce(input->'recentDishIds','[]') ? (candidate->>'dishId') then 1 else 0 end;
   sorted:=sorted||jsonb_build_array(candidate||jsonb_build_object('_affinity',affinity,'_budget',budget_fit,'_recent',recent,
     '_hash',gm18_private.seed_hash((input->>'poolSeed')||(candidate->>'choiceId'))));
 end loop;
 for candidate in select value from jsonb_array_elements(sorted) order by
   (value->>'_affinity')::int desc,(value->>'_budget')::int desc,(value->>'_recent')::int,
   (value->>'distanceM')::int,(value->>'_hash')::bigint,value->>'representativeOfferingId' collate "C" loop
   choice_id:=candidate->>'choiceId';
   if choice_id=any(seen) then
     select coalesce(jsonb_agg(case when value->>'choiceId'=choice_id then jsonb_set(value,'{offeringIds}',
       (value->'offeringIds')||(candidate->'offeringIds')) else value end),'[]') into grouped from jsonb_array_elements(grouped);
   else grouped:=grouped||jsonb_build_array(candidate-'_affinity'-'_budget'-'_recent'-'_hash');seen:=array_append(seen,choice_id);end if;
 end loop;
 total:=jsonb_array_length(grouped);seen:='{}';
 for category in select jsonb_array_elements_text(categories) loop
   if exists(select 1 from jsonb_array_elements(pool) p where p.value->'categoryIds' ? category) then continue;end if;
   select value into candidate from jsonb_array_elements(grouped) where value->'categoryIds' ? category and not(value->>'choiceId'=any(seen)) limit 1;
   if candidate is not null and jsonb_array_length(pool)<8 then pool:=pool||jsonb_build_array(candidate);seen:=array_append(seen,candidate->>'choiceId');end if;
 end loop;
 for candidate in select value from jsonb_array_elements(grouped) loop
   if jsonb_array_length(pool)<8 and not(candidate->>'choiceId'=any(seen)) then pool:=pool||jsonb_build_array(candidate);seen:=array_append(seen,candidate->>'choiceId');end if;
 end loop;
 select coalesce(jsonb_agg(jsonb_set(value,'{offeringIds}',(select jsonb_agg(ids order by ids collate "C") from jsonb_array_elements_text(value->'offeringIds') ids))),'[]') into pool from jsonb_array_elements(pool);
 if jsonb_array_length(pool)>0 then reason_codes:='[]';
 elsif jsonb_array_length(excluded)+jsonb_array_length(needs_confirmation)=0 then reason_codes:='["NO_ELIGIBLE_FOOD"]';
 else select jsonb_agg(reasons.reason_value order by reasons.reason_value collate "C") into reason_codes from
   (select distinct value->>'reason' reason_value from jsonb_array_elements(excluded||needs_confirmation)) reasons;end if;
 return jsonb_build_object('pool',pool,'datasetVersion',bundle->>'datasetVersion','eligibilityVersion','gm18-eligibility-1.0.0',
   'evaluatedAt',to_char(evaluated_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),'poolSeed',input->>'poolSeed',
   'totalCandidateCount',total,'eligibleOfferingIds',eligible_ids,'excludedOfferings',excluded,
   'needsConfirmationOfferings',needs_confirmation,'reasonCodes',reason_codes);
end$$;

-- FUNCTION: gm18_private.fresh(jsonb, timestamp with time zone, timestamp with time zone)
CREATE FUNCTION gm18_private.fresh(row_value jsonb, evaluated_at timestamp with time zone, until_at timestamp with time zone) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $$
 select coalesce(row_value->>'reviewStatus' in ('verified','published')
   and (row_value->>'checkedAt')::timestamptz <= evaluated_at
   and (row_value->>'validUntil')::timestamptz > until_at,false)
$$;

-- FUNCTION: gm18_private.inside_polygon(jsonb, double precision, double precision)
CREATE FUNCTION gm18_private.inside_polygon(boundary jsonb, lat double precision, lng double precision) RETURNS boolean
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $$
declare ring jsonb; point jsonb; previous jsonb; inside boolean; edge boolean;
 x double precision; y double precision; px double precision; py double precision; ring_index int:=0;
begin
 if boundary->>'type'<>'Polygon' or lat is null or lng is null then return false; end if;
 for ring in select value from jsonb_array_elements(boundary->'coordinates') loop
   inside:=false;edge:=false; previous:=ring->(jsonb_array_length(ring)-1);
   for point in select value from jsonb_array_elements(ring) loop
     x:=(point->>0)::float8;y:=(point->>1)::float8;px:=(previous->>0)::float8;py:=(previous->>1)::float8;
     if abs((lng-x)*(py-y)-(lat-y)*(px-x))<1e-12 and lng between least(x,px) and greatest(x,px)
       and lat between least(y,py) and greatest(y,py) then edge:=true;exit;end if;
     if (y>lat)<>(py>lat) then
       if lng<(px-x)*(lat-y)/(py-y)+x then inside:=not inside;end if;
     end if;
     previous:=point;
   end loop;
   if ring_index=0 and not(inside or edge) then return false;end if;
   if ring_index>0 and inside and not edge then return false;end if;
   ring_index:=ring_index+1;
 end loop;
 return ring_index>0;
end$$;

-- FUNCTION: gm18_private.preview(jsonb, text, timestamp with time zone, jsonb)
CREATE FUNCTION gm18_private.preview(input jsonb, dataset_version text, evaluated_at timestamp with time zone, policy jsonb) RETURNS jsonb
    LANGUAGE sql STABLE
    SET search_path TO 'pg_catalog', 'gm18_private'
    AS $$
 select gm18_private.evaluate(gm18_private.snapshot(dataset_version),input,evaluated_at,policy)
$$;

-- FUNCTION: gm18_private.refetch_winner(jsonb, jsonb, timestamp with time zone, jsonb, uuid, text)
CREATE FUNCTION gm18_private.refetch_winner(bundle jsonb, input jsonb, evaluated_at timestamp with time zone, policy jsonb, winner_dish_id uuid, winner_variant text) RETURNS jsonb
    LANGUAGE sql STABLE
    SET search_path TO 'pg_catalog', 'gm18_private'
    AS $$
 select gm18_private.evaluate(jsonb_set(bundle,'{entities,venueDishes}',
   (select coalesce(jsonb_agg(value),'[]') from jsonb_array_elements(bundle#>'{entities,venueDishes}')
    where value->>'dishId'=winner_dish_id::text and value->>'variant' is not distinct from winner_variant)),
   input,evaluated_at,policy)->'pool'
$$;

-- FUNCTION: gm18_private.schedule_state(jsonb, text, text, timestamp with time zone, timestamp with time zone, text, text)
CREATE FUNCTION gm18_private.schedule_state(bundle jsonb, schedule_id text, timezone_name text, desired_at timestamp with time zone, evaluated_at timestamp with time zone, owner_type text, owner_id text) RETURNS text
    LANGUAGE plpgsql STABLE
    SET search_path TO 'pg_catalog', 'gm18_private'
    AS $$
declare local_at timestamp; current_date_value date; actual_date date; day int; offset_seconds int;
 exception_value jsonb; today jsonb; period jsonb; row_value jsonb; periods jsonb; intervals jsonb;
 clock_seconds numeric; known boolean:=false; start_seconds numeric; end_seconds numeric; last_order text;
begin
 if schedule_id is null then return 'unknown';end if;
 local_at:=desired_at at time zone timezone_name;current_date_value:=local_at::date;
 select value into today from jsonb_array_elements(bundle#>'{entities,dateExceptions}')
 where value->>'scheduleId'=schedule_id and (value->>'localDate')::date=current_date_value;
 if today is not null and (not gm18_private.sourced(bundle,today,evaluated_at,desired_at) or today->>'status'='unknown') then return 'unknown';end if;
 if today->>'status'='closed' then return 'closed';end if;
 for offset_seconds in select v from (values(0),(86400)) v(v) loop
   actual_date:=current_date_value-offset_seconds/86400;day:=extract(isodow from actual_date)::int;
   select value into exception_value from jsonb_array_elements(bundle#>'{entities,dateExceptions}')
     where value->>'scheduleId'=schedule_id and (value->>'localDate')::date=actual_date;
   if exception_value is not null then periods:=jsonb_build_array(exception_value);
   else
     select coalesce(jsonb_agg(value),'[]') into periods from jsonb_array_elements(bundle#>'{entities,weeklySchedules}')
     where value->>'scheduleId'=schedule_id and value->>'ownerType'=owner_type and value->>'ownerId'=owner_id
       and value->>'timezone'=timezone_name and (value->>'dayOfWeek')::int=day;
   end if;
   for row_value in select value from jsonb_array_elements(periods) loop
     if offset_seconds>0 and exception_value is null and coalesce((row_value->>'endDayOffset')::int,0)<>1 then continue;end if;
     if not gm18_private.sourced(bundle,row_value,evaluated_at,desired_at) or row_value->>'status'='unknown' then continue;end if;
     if offset_seconds=0 then known:=true;end if;
     if row_value->>'status'<>'open' then continue;end if;
     intervals:=case when exception_value is null then jsonb_build_array(row_value) else row_value->'intervals' end;
     for period in select value from jsonb_array_elements(intervals) loop
       if offset_seconds>0 and coalesce((period->>'endDayOffset')::int,0)<>1 then continue;end if;
       start_seconds:=gm18_private.seconds(period->>'startTime');
       end_seconds:=gm18_private.seconds(period->>'endTime')+coalesce((period->>'endDayOffset')::int,0)*86400;
       clock_seconds:=extract(epoch from local_at::time)+offset_seconds;
       last_order:=coalesce(row_value->>'lastOrder',period->>'lastOrder');
       if clock_seconds>=start_seconds and clock_seconds<end_seconds and (last_order is null or
         clock_seconds<=gm18_private.seconds(last_order)+coalesce((row_value->>'lastOrderDayOffset')::int,(period->>'lastOrderDayOffset')::int,0)*86400) then return 'open';end if;
     end loop;
   end loop;
 end loop;
 return case when known then 'closed' else 'unknown' end;
end$$;

-- FUNCTION: gm18_private.seconds(text)
CREATE FUNCTION gm18_private.seconds(value text) RETURNS numeric
    LANGUAGE sql IMMUTABLE STRICT
    SET search_path TO 'pg_catalog'
    AS $$
 select substr(value,1,2)::numeric*3600+substr(value,4,2)::numeric*60
$$;

-- FUNCTION: gm18_private.seed_hash(text)
CREATE FUNCTION gm18_private.seed_hash(value text) RETURNS bigint
    LANGUAGE plpgsql IMMUTABLE STRICT
    SET search_path TO 'pg_catalog'
    AS $$
declare result bigint:=0;i int;
begin for i in 1..length(value) loop result:=(result*31+ascii(substr(value,i,1)))%2147483647;end loop;return result;end$$;

-- FUNCTION: gm18_private.snapshot(text)
CREATE FUNCTION gm18_private.snapshot(dataset_version text) RETURNS jsonb
    LANGUAGE sql STABLE
    SET search_path TO 'pg_catalog', 'public'
    AS $_$
 select jsonb_build_object('contractVersion','1.1.0','datasetVersion',dataset_version,
 'fixtureOnly',coalesce((select bool_or(fixture_only) from public.dataset_versions where dataset_versions.dataset_version=$1),true),
 'entities',jsonb_build_object(
 'dataSources',(select coalesce(jsonb_agg(jsonb_build_object('sourceRef',r.source_ref,'locator',r.locator,'usageRights',r.usage_rights,'license',r.license,'attribution',r.attribution,'status',r.status,'version',r.version,'reviewStatus',r.review_status,'fieldSources',r.field_sources,'checkedAt',r.checked_at,'validUntil',r.valid_until,'enteredBy',r.entered_by,'reviewedBy',r.reviewed_by,'fixtureOnly',r.fixture_only)),'[]') from public.data_sources r),
 'taxonomy',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'type',r.type,'code',r.code,'label',r.label,'description',r.description,'status',r.status,'origin',r.origin,'version',r.version,'reviewStatus',r.review_status,'sourceRef',r.source_ref,'fieldSources',r.field_sources,'checkedAt',r.checked_at,'validUntil',r.valid_until,'enteredBy',r.entered_by,'reviewedBy',r.reviewed_by,'fixtureOnly',r.fixture_only)),'[]') from public.taxonomy r),
 'datasetVersions',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'datasetVersion',r.dataset_version,'contractVersion',r.contract_version,'status',r.status,'checksum',r.checksum,'artifactLocator',r.artifact_locator,'previousVersionId',r.previous_version_id,'qualityReport',r.quality_report,'rollbackLocator',r.rollback_locator,'version',r.version,'reviewStatus',r.review_status,'sourceRef',r.source_ref,'fieldSources',r.field_sources,'checkedAt',r.checked_at,'validUntil',r.valid_until,'enteredBy',r.entered_by,'reviewedBy',r.reviewed_by,'fixtureOnly',r.fixture_only)),'[]') from public.dataset_versions r where r.dataset_version=$1),
 'coverageAreas',(select coalesce(jsonb_agg(jsonb_build_object('areaId',r.area_id,'name',r.name,'boundary',r.boundary,'datasetVersion',r.dataset_version,'version',r.version,'reviewStatus',r.review_status,'sourceRef',r.source_ref,'fieldSources',r.field_sources,'checkedAt',r.checked_at,'validUntil',r.valid_until,'enteredBy',r.entered_by,'reviewedBy',r.reviewed_by,'fixtureOnly',r.fixture_only)),'[]') from public.coverage_areas r),
 'dishes',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'name',r.name,'description',r.description,'aliases',r.aliases,'cuisineIds',r.cuisine_ids,'categoryIds',r.category_ids,'mealSlots',r.meal_slots,'timeHints',r.time_hints,'classificationStatus',r.classification_status,'origin',r.origin,'ingredientTags',r.ingredient_tags,'temperature',r.temperature,'flavor',r.flavor,'artwork',r.artwork,'sourceDishIds',r.source_dish_ids,'status',r.status,'version',r.version,'reviewStatus',r.review_status,'sourceRef',r.source_ref,'fieldSources',r.field_sources,'checkedAt',r.checked_at,'validUntil',r.valid_until,'enteredBy',r.entered_by,'reviewedBy',r.reviewed_by,'fixtureOnly',r.fixture_only)),'[]') from public.dishes r),
 'venues',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'branchName',r.branch_name,'address',r.address,'adminAreaId',r.admin_area_id,'lat',r.lat,'lng',r.lng,'timezone',r.timezone,'status',r.status,'serviceModes',r.service_modes,'version',r.version,'reviewStatus',r.review_status,'sourceRef',r.source_ref,'fieldSources',r.field_sources,'checkedAt',r.checked_at,'validUntil',r.valid_until,'enteredBy',r.entered_by,'reviewedBy',r.reviewed_by,'scheduleId',r.schedule_id,'fixtureOnly',r.fixture_only)),'[]') from public.venues r),
 'venueDishes',(select coalesce(jsonb_agg(jsonb_build_object('offeringId',r.offering_id,'venueId',r.venue_id,'dishId',r.dish_id,'variant',r.variant,'menuName',r.menu_name,'menuSource',r.menu_source,'scheduleId',r.schedule_id,'serviceMode',r.service_mode,'priceMin',r.price_min,'priceMax',r.price_max,'unit',r.unit,'currency',r.currency,'servingSize',r.serving_size,'profileOverrides',r.profile_overrides,'artwork',r.artwork,'status',r.status,'version',r.version,'reviewStatus',r.review_status,'sourceRef',r.source_ref,'fieldSources',r.field_sources,'checkedAt',r.checked_at,'validUntil',r.valid_until,'enteredBy',r.entered_by,'reviewedBy',r.reviewed_by,'fixtureOnly',r.fixture_only)),'[]') from public.venue_dishes r),
 'weeklySchedules',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'scheduleId',r.schedule_id,'ownerType',r.owner_type,'ownerId',r.owner_id,'dayOfWeek',r.day_of_week,'startTime',r.start_time,'endTime',r.end_time,'endDayOffset',r.end_day_offset,'is24Hours',r.is24_hours,'timezone',r.timezone,'status',r.status,'version',r.version,'reviewStatus',r.review_status,'sourceRef',r.source_ref,'fieldSources',r.field_sources,'checkedAt',r.checked_at,'validUntil',r.valid_until,'enteredBy',r.entered_by,'reviewedBy',r.reviewed_by,'lastOrder',r.last_order,'lastOrderDayOffset',r.last_order_day_offset,'fixtureOnly',r.fixture_only)),'[]') from public.weekly_schedules r),
 'dateExceptions',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'scheduleId',r.schedule_id,'localDate',r.local_date,'status',r.status,'intervals',r.intervals,'lastOrder',r.last_order,'version',r.version,'reviewStatus',r.review_status,'sourceRef',r.source_ref,'fieldSources',r.field_sources,'checkedAt',r.checked_at,'validUntil',r.valid_until,'enteredBy',r.entered_by,'reviewedBy',r.reviewed_by,'lastOrderDayOffset',r.last_order_day_offset,'fixtureOnly',r.fixture_only)),'[]') from public.date_exceptions r),
 'availabilityOverrides',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'offeringId',r.offering_id,'state',r.state,'source',r.source,'observedAt',r.observed_at,'expiresAt',r.expires_at,'version',r.version,'reviewStatus',r.review_status,'sourceRef',r.source_ref,'fieldSources',r.field_sources,'checkedAt',r.checked_at,'validUntil',r.valid_until,'enteredBy',r.entered_by,'reviewedBy',r.reviewed_by,'fixtureOnly',r.fixture_only)),'[]') from public.availability_overrides r),
 'publicAnchors',(select coalesce(jsonb_agg(jsonb_build_object('anchorId',r.anchor_id,'name',r.name,'lat',r.lat,'lng',r.lng,'coverageId',r.coverage_id,'isPublic',r.is_public,'version',r.version,'reviewStatus',r.review_status,'sourceRef',r.source_ref,'fieldSources',r.field_sources,'checkedAt',r.checked_at,'validUntil',r.valid_until,'enteredBy',r.entered_by,'reviewedBy',r.reviewed_by,'fixtureOnly',r.fixture_only)),'[]') from public.public_anchors r) ))
$_$;

-- FUNCTION: gm18_private.sourced(jsonb, jsonb, timestamp with time zone, timestamp with time zone)
CREATE FUNCTION gm18_private.sourced(bundle jsonb, row_value jsonb, evaluated_at timestamp with time zone, until_at timestamp with time zone) RETURNS boolean
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO 'pg_catalog', 'gm18_private'
    AS $$
declare ref text; source_value jsonb; refs jsonb;
begin
 if not gm18_private.fresh(row_value,evaluated_at,until_at) then return false; end if;
 refs:=jsonb_build_array(row_value->>'sourceRef');
 if row_value->>'menuSource' is not null then refs:=refs||jsonb_build_array(row_value->>'menuSource'); end if;
 for ref in select value from jsonb_each_text(coalesce(row_value->'fieldSources','{}')) loop
   refs:=refs||jsonb_build_array(ref);
 end loop;
 for ref in select jsonb_array_elements_text(refs) loop
   select value into source_value from jsonb_array_elements(bundle#>'{entities,dataSources}')
     where value->>'sourceRef'=ref;
   if not gm18_private.fresh(source_value,evaluated_at,until_at)
      or coalesce(source_value->>'usageRights','unknown') not in ('granted','licensed','public_domain') then return false; end if;
 end loop;
 return true;
end$$;

-- FUNCTION: public.get_discovery_context(text, text)
CREATE FUNCTION public.get_discovery_context(area_id text DEFAULT NULL::text, anchor_id text DEFAULT NULL::text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $_$
declare denial text;bundle jsonb;data jsonb;wanted uuid;
begin
 denial:=gm18_api_private.authorize('discovery');
 if denial is not null then return gm18_api_private.error(denial,case when denial='RATE_LIMITED' then 429 else 401 end);end if;
 if (area_id is not null and area_id!~*'^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$') or
    (anchor_id is not null and anchor_id!~*'^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$') then return gm18_api_private.error('INVALID_INPUT',400);end if;
 bundle:=gm18_api_private.read_snapshot();
 data:=gm18_private.discovery(bundle,statement_timestamp());
 -- GM-04 coverage has no administrative linkage; preserve that unknown rather
 -- than inventing a venue's district. GM-07 requires a nonempty string sentinel.
 data:=jsonb_set(data,'{coverageAreas}',(select coalesce(jsonb_agg(
   jsonb_set(value,'{adminAreaId}',to_jsonb(coalesce(nullif(value->>'adminAreaId',''),'unknown')))),'[]')
   from jsonb_array_elements(data->'coverageAreas')));
 if area_id is not null then
   wanted:=area_id::uuid;
   data:=jsonb_set(data,'{coverageAreas}',(select coalesce(jsonb_agg(value),'[]') from jsonb_array_elements(data->'coverageAreas') where value->>'id'=wanted::text));
   data:=jsonb_set(data,'{anchors}',(select coalesce(jsonb_agg(value),'[]') from jsonb_array_elements(data->'anchors') where value->>'coverageId'=wanted::text));
 end if;
 if anchor_id is not null then
   wanted:=anchor_id::uuid;
   data:=jsonb_set(data,'{anchors}',(select coalesce(jsonb_agg(value),'[]') from jsonb_array_elements(data->'anchors') where value->>'id'=wanted::text));
   data:=jsonb_set(data,'{coverageAreas}',(select coalesce(jsonb_agg(c.value),'[]')
     from jsonb_array_elements(data->'coverageAreas') c where exists(
       select 1 from jsonb_array_elements(data->'anchors') a where a.value->>'coverageId'=c.value->>'id')));
 end if;
 -- Bounded lookup; no raw GPS/cursor/groupKey input and no private source fields.
 data:=jsonb_set(data,'{coverageAreas}',(select coalesce(jsonb_agg(value),'[]') from (select value from jsonb_array_elements(data->'coverageAreas') limit 100) q));
 data:=jsonb_set(data,'{anchors}',(select coalesce(jsonb_agg(value),'[]') from (
   select a.value from jsonb_array_elements(data->'anchors') a where exists(
     select 1 from jsonb_array_elements(data->'coverageAreas') c where c.value->>'id'=a.value->>'coverageId') limit 100) q));
 return jsonb_build_object('ok',true,'data',data);
end$_$;

-- FUNCTION: public.get_result_offerings(text, text)
CREATE FUNCTION public.get_result_offerings(room_id text DEFAULT NULL::text, result_id text DEFAULT NULL::text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $_$
declare denial text;rid uuid;result_uuid uuid;r public.rooms%rowtype;
 winner public.round_dishes%rowtype;winner_id uuid;bundle jsonb;offer jsonb;one_bundle jsonb;answer jsonb;
 result_value jsonb;cards jsonb:='[]';ctx jsonb;input_value jsonb;p gm18_api_private.policy%rowtype;
begin
 denial:=gm18_api_private.authorize('result');
 if denial is not null then return gm18_api_private.error(denial,case when denial='RATE_LIMITED' then 429 else 401 end);end if;
 if room_id is null or result_id is null or room_id!~*'^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
   or result_id!~*'^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return gm18_api_private.error('INVALID_INPUT',400);end if;
 rid:=room_id::uuid;result_uuid:=result_id::uuid;
 if not exists(select 1 from public.members m where m.room_id=rid and m.user_id=auth.uid() and m.left_at is null)
   then return gm18_api_private.error('NOT_MEMBER',403);end if;
 select * into r from public.rooms where id=rid for share;
 if not found then return gm18_api_private.error('NOT_MEMBER',403);end if;
 if not gm17_private.is_member(rid) then
   if r.expires_at<=statement_timestamp() then return gm18_api_private.error('ROOM_EXPIRED',410);end if;
   return gm18_api_private.error('NOT_MEMBER',403);
 end if;
 select winner_round_dish_id into winner_id from public.results where id=result_uuid and results.room_id=rid;
 if not found then return gm18_api_private.error('INVALID_INPUT',400);end if;
 if winner_id is null then return jsonb_build_object('ok',true,'data','[]'::jsonb);end if;
 select * into winner from public.round_dishes where id=winner_id and round_dishes.room_id=rid;
 if not found then return gm18_api_private.error('INVALID_INPUT',400);end if;
 if r.desired_at<statement_timestamp() then return jsonb_build_object('ok',true,'data','[]'::jsonb);end if;
 select * into p from gm18_api_private.policy where singleton;
 if r.radius_m>p.max_radius_m or r.desired_at>statement_timestamp()+make_interval(secs=>p.max_future_seconds)
   then return gm18_api_private.error('INVALID_INPUT',400);end if;
 ctx:=jsonb_build_object('anchorId',r.anchor_id,'coverageId',r.coverage_id,'radiusM',r.radius_m,'desiredAt',r.desired_at,
   'serviceMode',r.service_mode,'mealSlot',r.meal_slot,'timeHint',r.time_hint,'budget',r.budget);
 input_value:=jsonb_build_object('context',ctx,'poolSeed',r.pool_seed);
 bundle:=gm18_api_private.read_snapshot();
 bundle:=jsonb_set(bundle,'{entities,venueDishes}',(select coalesce(jsonb_agg(value),'[]')
   from jsonb_array_elements(bundle#>'{entities,venueDishes}')
   where value->>'dishId'=winner.dish_id::text and value->>'variant' is not distinct from winner.variant));
 result_value:=gm18_private.evaluate(bundle,input_value,statement_timestamp(),jsonb_build_object(
   'maxRadiusM',p.max_radius_m,'maxFutureSeconds',p.max_future_seconds,'fixtureMode',false));
 for offer in select value from jsonb_array_elements(bundle#>'{entities,venueDishes}')
   where result_value->'eligibleOfferingIds' ? (value->>'offeringId')
   order by value->>'offeringId' collate "C" limit 100 loop
   one_bundle:=jsonb_set(bundle,'{entities,venueDishes}',jsonb_build_array(offer));
   result_value:=gm18_private.evaluate(one_bundle,input_value,statement_timestamp(),jsonb_build_object(
     'maxRadiusM',p.max_radius_m,'maxFutureSeconds',p.max_future_seconds,'fixtureMode',false));
   for answer in select value from jsonb_array_elements(result_value->'pool') loop
     answer:=jsonb_set(jsonb_set(answer,'{roundDishId}',to_jsonb(winner.id::text)),'{choiceId}',to_jsonb(winner.choice_id::text));
     cards:=cards||gm18_api_private.project_pool(jsonb_build_array(answer),bundle,r.desired_at);
   end loop;
 end loop;
 return jsonb_build_object('ok',true,'data',cards);
end$_$;

-- FUNCTION: public.preview_food_pool(text, jsonb, text, text, text, text, jsonb, jsonb, jsonb)
CREATE FUNCTION public.preview_food_pool(anchor_id text DEFAULT NULL::text, radius_m jsonb DEFAULT NULL::jsonb, desired_at text DEFAULT NULL::text, service_mode text DEFAULT NULL::text, meal_slot text DEFAULT NULL::text, time_hint text DEFAULT NULL::text, cuisine_ids jsonb DEFAULT NULL::jsonb, category_ids jsonb DEFAULT NULL::jsonb, budget jsonb DEFAULT NULL::jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $_$
declare denial text;target_at timestamptz;radius_value numeric;budget_value numeric;
 p gm18_api_private.policy%rowtype;bundle jsonb;ctx jsonb;input_value jsonb;result_value jsonb;seed text;reasons jsonb;
begin
 denial:=gm18_api_private.authorize('preview');
 if denial is not null then return gm18_api_private.error(denial,case when denial='RATE_LIMITED' then 429 else 401 end);end if;
 select * into p from gm18_api_private.policy where singleton;
 if anchor_id is null or anchor_id!~*'^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
   or desired_at is null or desired_at!~'^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,6})?(Z|[+-]\d\d:\d\d)$'
   or radius_m is null or jsonb_typeof(radius_m)<>'number'
   or coalesce(service_mode,'') not in ('dine_in','takeaway','delivery')
   or coalesce(meal_slot,'') not in ('breakfast','lunch','dinner','snack')
   or (time_hint is not null and time_hint<>'late_night') then return gm18_api_private.error('INVALID_INPUT',400);end if;
 begin target_at:=desired_at::timestamptz;radius_value:=radius_m::numeric;
 exception when datetime_field_overflow or invalid_datetime_format or invalid_text_representation then return gm18_api_private.error('INVALID_INPUT',400);end;
 if not isfinite(target_at) or radius_value<=0 or radius_value>p.max_radius_m
   or target_at>statement_timestamp()+make_interval(secs=>p.max_future_seconds)
   then return gm18_api_private.error('INVALID_INPUT',400);end if;
 if target_at<statement_timestamp() then return gm18_api_private.error('DESIRED_TIME_PASSED',400);end if;
 if budget is not null and budget<>'null'::jsonb then
   if jsonb_typeof(budget)<>'number' then return gm18_api_private.error('INVALID_INPUT',400);end if;
   budget_value:=budget::numeric;
   if budget_value<0 then return gm18_api_private.error('INVALID_INPUT',400);end if;
 end if;
 -- Validate array shape before expanding, because SQL does not short-circuit all expressions.
 if cuisine_ids is not null and cuisine_ids<>'null'::jsonb and jsonb_typeof(cuisine_ids)<>'array' then return gm18_api_private.error('INVALID_INPUT',400);end if;
 if category_ids is not null and category_ids<>'null'::jsonb and jsonb_typeof(category_ids)<>'array' then return gm18_api_private.error('INVALID_INPUT',400);end if;
 if not gm18_api_private.taxonomy_ids_valid(cuisine_ids,'cuisine') or not gm18_api_private.taxonomy_ids_valid(category_ids,'category') then return gm18_api_private.error('INVALID_INPUT',400);end if;
 ctx:=jsonb_build_object('anchorId',anchor_id::uuid::text,'radiusM',radius_value,'desiredAt',target_at,
   'serviceMode',service_mode,'mealSlot',meal_slot,'timeHint',time_hint,'budget',budget_value);
 bundle:=gm18_api_private.read_snapshot();
 seed:=md5((ctx-'budget')::text||(bundle->>'datasetVersion')||p.policy_version);
 input_value:=jsonb_build_object('context',ctx,'poolSeed',seed,'preferencesByParticipant',jsonb_build_object('caller',
   jsonb_build_object('cuisineIds',coalesce(nullif(cuisine_ids,'null'),'[]'),'categoryIds',coalesce(nullif(category_ids,'null'),'[]'))));
 result_value:=gm18_private.evaluate(bundle,input_value,statement_timestamp(),jsonb_build_object(
   'maxRadiusM',p.max_radius_m,'maxFutureSeconds',p.max_future_seconds,'fixtureMode',false));
 reasons:='[]';
 if jsonb_array_length(result_value->'pool')=0 then
   if result_value->'reasonCodes' ? 'OUT_OF_COVERAGE' or
      not exists(select 1 from jsonb_array_elements(bundle#>'{entities,publicAnchors}') a where a.value->>'anchorId'=ctx->>'anchorId')
     then reasons:='["OUT_OF_COVERAGE"]';
   elsif jsonb_array_length(result_value->'needsConfirmationOfferings')>0 then reasons:='["AVAILABILITY_UNKNOWN"]';
   else reasons:='["NO_ELIGIBLE_FOOD"]';end if;
 end if;
 return jsonb_build_object('ok',true,'data',jsonb_build_object(
   'pool',gm18_api_private.project_pool(result_value->'pool',bundle,target_at),
   'datasetVersion',bundle->>'datasetVersion','eligibilityVersion',result_value->>'eligibilityVersion',
   'evaluatedAt',result_value->'evaluatedAt','totalCandidateCount',result_value->'totalCandidateCount',
   'poolSeed',seed,'reasonCodes',reasons,'policyVersion',p.policy_version));
end$_$;


SET default_tablespace = '';

-- TABLE: gm06_private.reference_epoch
CREATE TABLE gm06_private.reference_epoch (
    singleton boolean NOT NULL,
    epoch bigint NOT NULL,
    CONSTRAINT reference_epoch_epoch_check CHECK ((epoch >= 0)),
    CONSTRAINT reference_epoch_singleton_check CHECK (singleton)
);

ALTER TABLE ONLY gm06_private.reference_epoch FORCE ROW LEVEL SECURITY;

-- TABLE: gm08_private.import_receipts
CREATE TABLE gm08_private.import_receipts (
    bundle_sha256 text NOT NULL,
    dataset_version text NOT NULL,
    review_sha256 text NOT NULL,
    state text NOT NULL,
    before_rows jsonb NOT NULL,
    after_rows jsonb NOT NULL,
    published_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    rolled_back_at timestamp with time zone,
    CONSTRAINT import_receipts_after_rows_check CHECK ((jsonb_typeof(after_rows) = 'object'::text)),
    CONSTRAINT import_receipts_before_rows_check CHECK ((jsonb_typeof(before_rows) = 'object'::text)),
    CONSTRAINT import_receipts_bundle_sha256_check CHECK ((bundle_sha256 ~ '^[0-9a-f]{64}$'::text)),
    CONSTRAINT import_receipts_check CHECK (((state = 'rolled_back'::text) = (rolled_back_at IS NOT NULL))),
    CONSTRAINT import_receipts_review_sha256_check CHECK ((review_sha256 ~ '^[0-9a-f]{64}$'::text)),
    CONSTRAINT import_receipts_state_check CHECK ((state = ANY (ARRAY['published'::text, 'rolled_back'::text])))
);

ALTER TABLE ONLY gm08_private.import_receipts FORCE ROW LEVEL SECURITY;

-- TABLE: gm18_api_private.policy
CREATE TABLE gm18_api_private.policy (
    singleton boolean DEFAULT true NOT NULL,
    max_radius_m numeric NOT NULL,
    max_future_seconds integer NOT NULL,
    reads_per_minute integer NOT NULL,
    policy_version text NOT NULL,
    CONSTRAINT policy_max_future_seconds_check CHECK (((max_future_seconds > 0) AND (max_future_seconds <= 604800))),
    CONSTRAINT policy_max_radius_m_check CHECK (((max_radius_m > (0)::numeric) AND (max_radius_m <= (10000)::numeric))),
    CONSTRAINT policy_reads_per_minute_check CHECK (((reads_per_minute >= 1) AND (reads_per_minute <= 120))),
    CONSTRAINT policy_singleton_check CHECK (singleton)
);

ALTER TABLE ONLY gm18_api_private.policy FORCE ROW LEVEL SECURITY;

-- TABLE: gm18_api_private.read_windows
CREATE TABLE gm18_api_private.read_windows (
    user_id uuid NOT NULL,
    operation text NOT NULL,
    started_at timestamp with time zone NOT NULL,
    hits integer NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    CONSTRAINT read_windows_hits_check CHECK ((hits > 0)),
    CONSTRAINT read_windows_operation_check CHECK ((operation = ANY (ARRAY['discovery'::text, 'preview'::text, 'result'::text])))
);

ALTER TABLE ONLY gm18_api_private.read_windows FORCE ROW LEVEL SECURITY;

-- TABLE: public.availability_overrides
CREATE TABLE public.availability_overrides (
    id uuid NOT NULL,
    offering_id uuid NOT NULL,
    state text NOT NULL,
    source uuid,
    observed_at timestamp with time zone NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    version bigint NOT NULL,
    review_status text NOT NULL,
    source_ref uuid,
    field_sources jsonb NOT NULL,
    checked_at timestamp with time zone,
    valid_until timestamp with time zone,
    entered_by text NOT NULL,
    reviewed_by text,
    fixture_only boolean DEFAULT true NOT NULL,
    CONSTRAINT availability_overrides_check CHECK (((NOT fixture_only) OR (review_status <> 'published'::text))),
    CONSTRAINT availability_overrides_check1 CHECK (((reviewed_by IS NULL) OR (reviewed_by <> entered_by))),
    CONSTRAINT availability_overrides_check2 CHECK (((valid_until IS NULL) OR (checked_at IS NULL) OR (valid_until > checked_at))),
    CONSTRAINT availability_overrides_check3 CHECK (((review_status = 'draft'::text) OR ((checked_at IS NOT NULL) AND (valid_until IS NOT NULL) AND (reviewed_by IS NOT NULL)))),
    CONSTRAINT availability_overrides_check4 CHECK (((review_status = 'draft'::text) OR (source_ref IS NOT NULL))),
    CONSTRAINT availability_overrides_check5 CHECK ((expires_at > observed_at)),
    CONSTRAINT availability_overrides_checked_at_check CHECK (isfinite(checked_at)),
    CONSTRAINT availability_overrides_entered_by_shape CHECK (((entered_by IS NULL) OR gm06_private.json_matches(to_jsonb(entered_by), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT availability_overrides_expires_at_check CHECK (isfinite(expires_at)),
    CONSTRAINT availability_overrides_field_sources_shape CHECK (gm06_private.json_matches(field_sources, '{"type": "object", "properties": {"menu": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "name": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "hours": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "image": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "price": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "address": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "coverage": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "taxonomy": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "coordinates": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "description": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "availability": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}}, "additionalProperties": false}'::jsonb)),
    CONSTRAINT availability_overrides_observed_at_check CHECK (isfinite(observed_at)),
    CONSTRAINT availability_overrides_review_status_shape CHECK (((review_status IS NULL) OR gm06_private.json_matches(to_jsonb(review_status), '{"enum": ["draft", "verified", "published"], "type": "string"}'::jsonb))),
    CONSTRAINT availability_overrides_reviewed_by_shape CHECK (((reviewed_by IS NULL) OR gm06_private.json_matches(to_jsonb(reviewed_by), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT availability_overrides_state_shape CHECK (((state IS NULL) OR gm06_private.json_matches(to_jsonb(state), '{"enum": ["available", "sold_out", "paused", "unknown"], "type": "string"}'::jsonb))),
    CONSTRAINT availability_overrides_valid_until_check CHECK (isfinite(valid_until)),
    CONSTRAINT availability_overrides_version_shape CHECK (((version IS NULL) OR gm06_private.json_matches(to_jsonb(version), '{"type": "integer", "minimum": 1}'::jsonb)))
);

ALTER TABLE ONLY public.availability_overrides FORCE ROW LEVEL SECURITY;

-- COMMENT: public.TABLE availability_overrides
COMMENT ON TABLE public.availability_overrides IS 'food.availabilityOverrides GM-06.1 / GM-04.2; trusted publisher only';

-- TABLE: public.coverage_areas
CREATE TABLE public.coverage_areas (
    area_id uuid NOT NULL,
    name text NOT NULL,
    boundary jsonb,
    dataset_version text NOT NULL,
    version bigint NOT NULL,
    review_status text NOT NULL,
    source_ref uuid,
    field_sources jsonb NOT NULL,
    checked_at timestamp with time zone,
    valid_until timestamp with time zone,
    entered_by text NOT NULL,
    reviewed_by text,
    fixture_only boolean DEFAULT true NOT NULL,
    CONSTRAINT coverage_areas_boundary_check CHECK (gm06_private.polygon_valid(boundary)),
    CONSTRAINT coverage_areas_boundary_shape CHECK (((boundary IS NULL) OR gm06_private.json_matches(boundary, '{"type": "object", "required": ["type", "coordinates"], "properties": {"type": {"const": "Polygon"}, "coordinates": {"type": "array", "items": {"type": "array", "items": {"type": "array", "items": {"type": "number"}, "maxItems": 2, "minItems": 2}, "minItems": 4}, "minItems": 1}}, "additionalProperties": false}'::jsonb))),
    CONSTRAINT coverage_areas_check CHECK (((NOT fixture_only) OR (review_status <> 'published'::text))),
    CONSTRAINT coverage_areas_check1 CHECK (((reviewed_by IS NULL) OR (reviewed_by <> entered_by))),
    CONSTRAINT coverage_areas_check2 CHECK (((valid_until IS NULL) OR (checked_at IS NULL) OR (valid_until > checked_at))),
    CONSTRAINT coverage_areas_check3 CHECK (((review_status = 'draft'::text) OR ((checked_at IS NOT NULL) AND (valid_until IS NOT NULL) AND (reviewed_by IS NOT NULL)))),
    CONSTRAINT coverage_areas_check4 CHECK (((review_status = 'draft'::text) OR (source_ref IS NOT NULL))),
    CONSTRAINT coverage_areas_check5 CHECK (((review_status = 'draft'::text) OR (boundary IS NOT NULL))),
    CONSTRAINT coverage_areas_checked_at_check CHECK (isfinite(checked_at)),
    CONSTRAINT coverage_areas_dataset_version_shape CHECK (((dataset_version IS NULL) OR gm06_private.json_matches(to_jsonb(dataset_version), '{"type": "string", "pattern": "^(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)$"}'::jsonb))),
    CONSTRAINT coverage_areas_entered_by_shape CHECK (((entered_by IS NULL) OR gm06_private.json_matches(to_jsonb(entered_by), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT coverage_areas_field_sources_shape CHECK (gm06_private.json_matches(field_sources, '{"type": "object", "properties": {"menu": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "name": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "hours": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "image": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "price": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "address": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "coverage": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "taxonomy": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "coordinates": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "description": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "availability": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}}, "additionalProperties": false}'::jsonb)),
    CONSTRAINT coverage_areas_name_shape CHECK (((name IS NULL) OR gm06_private.json_matches(to_jsonb(name), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT coverage_areas_review_status_shape CHECK (((review_status IS NULL) OR gm06_private.json_matches(to_jsonb(review_status), '{"enum": ["draft", "verified", "published"], "type": "string"}'::jsonb))),
    CONSTRAINT coverage_areas_reviewed_by_shape CHECK (((reviewed_by IS NULL) OR gm06_private.json_matches(to_jsonb(reviewed_by), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT coverage_areas_valid_until_check CHECK (isfinite(valid_until)),
    CONSTRAINT coverage_areas_version_shape CHECK (((version IS NULL) OR gm06_private.json_matches(to_jsonb(version), '{"type": "integer", "minimum": 1}'::jsonb)))
);

ALTER TABLE ONLY public.coverage_areas FORCE ROW LEVEL SECURITY;

-- COMMENT: public.TABLE coverage_areas
COMMENT ON TABLE public.coverage_areas IS 'food.coverageAreas GM-06.1 / GM-04.2; trusted publisher only';

-- TABLE: public.data_sources
CREATE TABLE public.data_sources (
    source_ref uuid NOT NULL,
    locator text NOT NULL,
    usage_rights text NOT NULL,
    license text,
    attribution text,
    status text NOT NULL,
    version bigint NOT NULL,
    review_status text NOT NULL,
    field_sources jsonb NOT NULL,
    checked_at timestamp with time zone,
    valid_until timestamp with time zone,
    entered_by text NOT NULL,
    reviewed_by text,
    fixture_only boolean DEFAULT true NOT NULL,
    CONSTRAINT data_sources_attribution_shape CHECK (((attribution IS NULL) OR gm06_private.json_matches(to_jsonb(attribution), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT data_sources_check CHECK (((NOT fixture_only) OR (review_status <> 'published'::text))),
    CONSTRAINT data_sources_check1 CHECK (((reviewed_by IS NULL) OR (reviewed_by <> entered_by))),
    CONSTRAINT data_sources_check2 CHECK (((valid_until IS NULL) OR (checked_at IS NULL) OR (valid_until > checked_at))),
    CONSTRAINT data_sources_check3 CHECK (((review_status = 'draft'::text) OR ((checked_at IS NOT NULL) AND (valid_until IS NOT NULL) AND (reviewed_by IS NOT NULL)))),
    CONSTRAINT data_sources_check4 CHECK ((status = review_status)),
    CONSTRAINT data_sources_check5 CHECK (((usage_rights <> ALL (ARRAY['granted'::text, 'licensed'::text, 'public_domain'::text])) OR (license IS NOT NULL))),
    CONSTRAINT data_sources_checked_at_check CHECK (isfinite(checked_at)),
    CONSTRAINT data_sources_entered_by_shape CHECK (((entered_by IS NULL) OR gm06_private.json_matches(to_jsonb(entered_by), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT data_sources_field_sources_shape CHECK (gm06_private.json_matches(field_sources, '{"type": "object", "properties": {"menu": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "name": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "hours": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "image": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "price": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "address": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "coverage": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "taxonomy": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "coordinates": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "description": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "availability": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}}, "additionalProperties": false}'::jsonb)),
    CONSTRAINT data_sources_license_shape CHECK (((license IS NULL) OR gm06_private.json_matches(to_jsonb(license), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT data_sources_locator_shape CHECK (((locator IS NULL) OR gm06_private.json_matches(to_jsonb(locator), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT data_sources_review_status_shape CHECK (((review_status IS NULL) OR gm06_private.json_matches(to_jsonb(review_status), '{"enum": ["draft", "verified", "published"], "type": "string"}'::jsonb))),
    CONSTRAINT data_sources_reviewed_by_shape CHECK (((reviewed_by IS NULL) OR gm06_private.json_matches(to_jsonb(reviewed_by), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT data_sources_status_shape CHECK (((status IS NULL) OR gm06_private.json_matches(to_jsonb(status), '{"enum": ["draft", "verified", "published"], "type": "string"}'::jsonb))),
    CONSTRAINT data_sources_usage_rights_shape CHECK (((usage_rights IS NULL) OR gm06_private.json_matches(to_jsonb(usage_rights), '{"enum": ["unknown", "granted", "licensed", "public_domain", "denied"], "type": "string"}'::jsonb))),
    CONSTRAINT data_sources_valid_until_check CHECK (isfinite(valid_until)),
    CONSTRAINT data_sources_version_shape CHECK (((version IS NULL) OR gm06_private.json_matches(to_jsonb(version), '{"type": "integer", "minimum": 1}'::jsonb)))
);

ALTER TABLE ONLY public.data_sources FORCE ROW LEVEL SECURITY;

-- COMMENT: public.TABLE data_sources
COMMENT ON TABLE public.data_sources IS 'food.dataSources GM-06.1 / GM-04.2; trusted publisher only';

-- TABLE: public.dataset_versions
CREATE TABLE public.dataset_versions (
    id uuid NOT NULL,
    dataset_version text NOT NULL,
    contract_version text NOT NULL,
    status text NOT NULL,
    checksum text,
    artifact_locator text,
    previous_version_id uuid,
    quality_report text,
    rollback_locator text,
    version bigint NOT NULL,
    review_status text NOT NULL,
    source_ref uuid,
    field_sources jsonb NOT NULL,
    checked_at timestamp with time zone,
    valid_until timestamp with time zone,
    entered_by text NOT NULL,
    reviewed_by text,
    fixture_only boolean DEFAULT true NOT NULL,
    CONSTRAINT dataset_versions_artifact_locator_shape CHECK (((artifact_locator IS NULL) OR gm06_private.json_matches(to_jsonb(artifact_locator), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT dataset_versions_check CHECK (((NOT fixture_only) OR (review_status <> 'published'::text))),
    CONSTRAINT dataset_versions_check1 CHECK (((reviewed_by IS NULL) OR (reviewed_by <> entered_by))),
    CONSTRAINT dataset_versions_check2 CHECK (((valid_until IS NULL) OR (checked_at IS NULL) OR (valid_until > checked_at))),
    CONSTRAINT dataset_versions_check3 CHECK (((review_status = 'draft'::text) OR ((checked_at IS NOT NULL) AND (valid_until IS NOT NULL) AND (reviewed_by IS NOT NULL)))),
    CONSTRAINT dataset_versions_check4 CHECK (((review_status = 'draft'::text) OR (source_ref IS NOT NULL))),
    CONSTRAINT dataset_versions_check5 CHECK ((status = review_status)),
    CONSTRAINT dataset_versions_check6 CHECK (((review_status <> 'published'::text) OR ((checksum IS NOT NULL) AND (artifact_locator IS NOT NULL) AND (quality_report IS NOT NULL) AND (rollback_locator IS NOT NULL)))),
    CONSTRAINT dataset_versions_checked_at_check CHECK (isfinite(checked_at)),
    CONSTRAINT dataset_versions_checksum_shape CHECK (((checksum IS NULL) OR gm06_private.json_matches(to_jsonb(checksum), '{"type": "string", "pattern": "^[0-9a-f]{64}$"}'::jsonb))),
    CONSTRAINT dataset_versions_contract_version_check CHECK ((contract_version = '1.1.0'::text)),
    CONSTRAINT dataset_versions_contract_version_shape CHECK (((contract_version IS NULL) OR gm06_private.json_matches(to_jsonb(contract_version), '{"type": "string", "pattern": "^(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)$"}'::jsonb))),
    CONSTRAINT dataset_versions_dataset_version_shape CHECK (((dataset_version IS NULL) OR gm06_private.json_matches(to_jsonb(dataset_version), '{"type": "string", "pattern": "^(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)$"}'::jsonb))),
    CONSTRAINT dataset_versions_entered_by_shape CHECK (((entered_by IS NULL) OR gm06_private.json_matches(to_jsonb(entered_by), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT dataset_versions_field_sources_shape CHECK (gm06_private.json_matches(field_sources, '{"type": "object", "properties": {"menu": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "name": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "hours": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "image": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "price": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "address": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "coverage": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "taxonomy": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "coordinates": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "description": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "availability": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}}, "additionalProperties": false}'::jsonb)),
    CONSTRAINT dataset_versions_quality_report_shape CHECK (((quality_report IS NULL) OR gm06_private.json_matches(to_jsonb(quality_report), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT dataset_versions_review_status_shape CHECK (((review_status IS NULL) OR gm06_private.json_matches(to_jsonb(review_status), '{"enum": ["draft", "verified", "published"], "type": "string"}'::jsonb))),
    CONSTRAINT dataset_versions_reviewed_by_shape CHECK (((reviewed_by IS NULL) OR gm06_private.json_matches(to_jsonb(reviewed_by), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT dataset_versions_rollback_locator_shape CHECK (((rollback_locator IS NULL) OR gm06_private.json_matches(to_jsonb(rollback_locator), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT dataset_versions_status_shape CHECK (((status IS NULL) OR gm06_private.json_matches(to_jsonb(status), '{"enum": ["draft", "verified", "published"], "type": "string"}'::jsonb))),
    CONSTRAINT dataset_versions_valid_until_check CHECK (isfinite(valid_until)),
    CONSTRAINT dataset_versions_version_shape CHECK (((version IS NULL) OR gm06_private.json_matches(to_jsonb(version), '{"type": "integer", "minimum": 1}'::jsonb)))
);

ALTER TABLE ONLY public.dataset_versions FORCE ROW LEVEL SECURITY;

-- COMMENT: public.TABLE dataset_versions
COMMENT ON TABLE public.dataset_versions IS 'food.datasetVersions GM-06.1 / GM-04.2; trusted publisher only';

-- TABLE: public.date_exceptions
CREATE TABLE public.date_exceptions (
    id uuid NOT NULL,
    schedule_id uuid NOT NULL,
    local_date date NOT NULL,
    status text NOT NULL,
    intervals jsonb NOT NULL,
    last_order text,
    version bigint NOT NULL,
    review_status text NOT NULL,
    source_ref uuid,
    field_sources jsonb NOT NULL,
    checked_at timestamp with time zone,
    valid_until timestamp with time zone,
    entered_by text NOT NULL,
    reviewed_by text,
    last_order_day_offset bigint,
    fixture_only boolean DEFAULT true NOT NULL,
    CONSTRAINT date_exceptions_check CHECK (((NOT fixture_only) OR (review_status <> 'published'::text))),
    CONSTRAINT date_exceptions_check1 CHECK (((reviewed_by IS NULL) OR (reviewed_by <> entered_by))),
    CONSTRAINT date_exceptions_check2 CHECK (((valid_until IS NULL) OR (checked_at IS NULL) OR (valid_until > checked_at))),
    CONSTRAINT date_exceptions_check3 CHECK (((review_status = 'draft'::text) OR ((checked_at IS NOT NULL) AND (valid_until IS NOT NULL) AND (reviewed_by IS NOT NULL)))),
    CONSTRAINT date_exceptions_check4 CHECK (((review_status = 'draft'::text) OR (source_ref IS NOT NULL))),
    CONSTRAINT date_exceptions_check5 CHECK (gm06_private.exception_valid(intervals, status, last_order, last_order_day_offset)),
    CONSTRAINT date_exceptions_check6 CHECK (((last_order IS NULL) OR (field_sources ? 'hours'::text))),
    CONSTRAINT date_exceptions_checked_at_check CHECK (isfinite(checked_at)),
    CONSTRAINT date_exceptions_entered_by_shape CHECK (((entered_by IS NULL) OR gm06_private.json_matches(to_jsonb(entered_by), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT date_exceptions_field_sources_shape CHECK (gm06_private.json_matches(field_sources, '{"type": "object", "properties": {"menu": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "name": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "hours": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "image": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "price": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "address": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "coverage": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "taxonomy": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "coordinates": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "description": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "availability": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}}, "additionalProperties": false}'::jsonb)),
    CONSTRAINT date_exceptions_intervals_shape CHECK (((intervals IS NULL) OR gm06_private.json_matches(intervals, '{"type": "array", "items": {"type": "object", "required": ["startTime", "endTime", "endDayOffset", "is24Hours"], "properties": {"endTime": {"type": "string", "pattern": "^([01]\\d|2[0-3]):[0-5]\\d$"}, "is24Hours": {"type": "boolean"}, "startTime": {"type": "string", "pattern": "^([01]\\d|2[0-3]):[0-5]\\d$"}, "endDayOffset": {"type": "integer", "maximum": 1, "minimum": 0}}, "additionalProperties": false}}'::jsonb))),
    CONSTRAINT date_exceptions_last_order_day_offset_shape CHECK (((last_order_day_offset IS NULL) OR gm06_private.json_matches(to_jsonb(last_order_day_offset), '{"type": "integer", "maximum": 1, "minimum": 0}'::jsonb))),
    CONSTRAINT date_exceptions_last_order_shape CHECK (((last_order IS NULL) OR gm06_private.json_matches(to_jsonb(last_order), '{"type": "string", "pattern": "^([01]\\d|2[0-3]):[0-5]\\d$"}'::jsonb))),
    CONSTRAINT date_exceptions_review_status_shape CHECK (((review_status IS NULL) OR gm06_private.json_matches(to_jsonb(review_status), '{"enum": ["draft", "verified", "published"], "type": "string"}'::jsonb))),
    CONSTRAINT date_exceptions_reviewed_by_shape CHECK (((reviewed_by IS NULL) OR gm06_private.json_matches(to_jsonb(reviewed_by), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT date_exceptions_status_shape CHECK (((status IS NULL) OR gm06_private.json_matches(to_jsonb(status), '{"enum": ["open", "closed", "unknown"], "type": "string"}'::jsonb))),
    CONSTRAINT date_exceptions_valid_until_check CHECK (isfinite(valid_until)),
    CONSTRAINT date_exceptions_version_shape CHECK (((version IS NULL) OR gm06_private.json_matches(to_jsonb(version), '{"type": "integer", "minimum": 1}'::jsonb)))
);

ALTER TABLE ONLY public.date_exceptions FORCE ROW LEVEL SECURITY;

-- COMMENT: public.TABLE date_exceptions
COMMENT ON TABLE public.date_exceptions IS 'food.dateExceptions GM-06.1 / GM-04.2; trusted publisher only';

-- TABLE: public.dishes
CREATE TABLE public.dishes (
    id uuid NOT NULL,
    name text NOT NULL,
    description text,
    aliases text[] NOT NULL,
    cuisine_ids uuid[] NOT NULL,
    category_ids uuid[] NOT NULL,
    meal_slots text[] NOT NULL,
    time_hints text[] NOT NULL,
    classification_status text NOT NULL,
    origin text,
    ingredient_tags text[],
    temperature text,
    flavor jsonb,
    artwork jsonb,
    source_dish_ids text[] NOT NULL,
    status text NOT NULL,
    version bigint NOT NULL,
    review_status text NOT NULL,
    source_ref uuid,
    field_sources jsonb NOT NULL,
    checked_at timestamp with time zone,
    valid_until timestamp with time zone,
    entered_by text NOT NULL,
    reviewed_by text,
    fixture_only boolean DEFAULT true NOT NULL,
    CONSTRAINT dishes_aliases_shape CHECK (((aliases IS NULL) OR gm06_private.json_matches(to_jsonb(aliases), '{"type": "array", "items": {"type": "string", "pattern": "\\S", "minLength": 1}, "uniqueItems": true}'::jsonb))),
    CONSTRAINT dishes_artwork_shape CHECK (((artwork IS NULL) OR gm06_private.json_matches(artwork, '{"type": "object", "required": ["url", "sourceRef", "usageRights", "license", "attribution"], "properties": {"url": {"type": "string", "pattern": "^https?://[^\\s]+$"}, "license": {"anyOf": [{"type": "string", "pattern": "\\S", "minLength": 1}, {"type": "null"}]}, "sourceRef": {"anyOf": [{"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, {"type": "null"}]}, "attribution": {"anyOf": [{"type": "string", "pattern": "\\S", "minLength": 1}, {"type": "null"}]}, "usageRights": {"enum": ["unknown", "granted", "licensed", "public_domain", "denied"], "type": "string"}}, "additionalProperties": false}'::jsonb))),
    CONSTRAINT dishes_category_ids_shape CHECK (((category_ids IS NULL) OR gm06_private.json_matches(to_jsonb(category_ids), '{"type": "array", "items": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "uniqueItems": true}'::jsonb))),
    CONSTRAINT dishes_check CHECK (((NOT fixture_only) OR (review_status <> 'published'::text))),
    CONSTRAINT dishes_check1 CHECK (((reviewed_by IS NULL) OR (reviewed_by <> entered_by))),
    CONSTRAINT dishes_check2 CHECK (((valid_until IS NULL) OR (checked_at IS NULL) OR (valid_until > checked_at))),
    CONSTRAINT dishes_check3 CHECK (((review_status = 'draft'::text) OR ((checked_at IS NOT NULL) AND (valid_until IS NOT NULL) AND (reviewed_by IS NOT NULL)))),
    CONSTRAINT dishes_check4 CHECK (((review_status = 'draft'::text) OR (source_ref IS NOT NULL))),
    CONSTRAINT dishes_check5 CHECK ((status = review_status)),
    CONSTRAINT dishes_check6 CHECK (((review_status = 'draft'::text) OR ((classification_status = 'reviewed'::text) AND (cardinality(cuisine_ids) > 0) AND (cardinality(category_ids) > 0) AND (cardinality(meal_slots) > 0)))),
    CONSTRAINT dishes_checked_at_check CHECK (isfinite(checked_at)),
    CONSTRAINT dishes_classification_status_shape CHECK (((classification_status IS NULL) OR gm06_private.json_matches(to_jsonb(classification_status), '{"enum": ["unknown", "needs_review", "reviewed"], "type": "string"}'::jsonb))),
    CONSTRAINT dishes_cuisine_ids_shape CHECK (((cuisine_ids IS NULL) OR gm06_private.json_matches(to_jsonb(cuisine_ids), '{"type": "array", "items": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "uniqueItems": true}'::jsonb))),
    CONSTRAINT dishes_description_shape CHECK (((description IS NULL) OR gm06_private.json_matches(to_jsonb(description), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT dishes_entered_by_shape CHECK (((entered_by IS NULL) OR gm06_private.json_matches(to_jsonb(entered_by), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT dishes_field_sources_shape CHECK (gm06_private.json_matches(field_sources, '{"type": "object", "properties": {"menu": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "name": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "hours": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "image": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "price": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "address": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "coverage": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "taxonomy": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "coordinates": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "description": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "availability": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}}, "additionalProperties": false}'::jsonb)),
    CONSTRAINT dishes_flavor_check CHECK (gm06_private.flavor_valid(flavor)),
    CONSTRAINT dishes_flavor_shape CHECK (((flavor IS NULL) OR gm06_private.json_matches(flavor, '{"type": "object", "required": ["spicy", "salty", "sweet", "sour"], "properties": {"sour": {"type": "object", "required": ["present", "intensity"], "properties": {"present": {"type": ["boolean", "null"]}, "intensity": {"enum": ["none", "low", "medium", "high", "unknown"], "type": "string"}}, "additionalProperties": false}, "salty": {"type": "object", "required": ["present", "intensity"], "properties": {"present": {"type": ["boolean", "null"]}, "intensity": {"enum": ["none", "low", "medium", "high", "unknown"], "type": "string"}}, "additionalProperties": false}, "spicy": {"type": "object", "required": ["present", "intensity"], "properties": {"present": {"type": ["boolean", "null"]}, "intensity": {"enum": ["none", "low", "medium", "high", "unknown"], "type": "string"}}, "additionalProperties": false}, "sweet": {"type": "object", "required": ["present", "intensity"], "properties": {"present": {"type": ["boolean", "null"]}, "intensity": {"enum": ["none", "low", "medium", "high", "unknown"], "type": "string"}}, "additionalProperties": false}}, "additionalProperties": false}'::jsonb))),
    CONSTRAINT dishes_ingredient_tags_shape CHECK (((ingredient_tags IS NULL) OR gm06_private.json_matches(to_jsonb(ingredient_tags), '{"type": "array", "items": {"type": "string", "pattern": "\\S", "minLength": 1}, "uniqueItems": true}'::jsonb))),
    CONSTRAINT dishes_meal_slots_shape CHECK (((meal_slots IS NULL) OR gm06_private.json_matches(to_jsonb(meal_slots), '{"type": "array", "items": {"enum": ["breakfast", "lunch", "dinner", "snack"], "type": "string"}, "uniqueItems": true}'::jsonb))),
    CONSTRAINT dishes_name_shape CHECK (((name IS NULL) OR gm06_private.json_matches(to_jsonb(name), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT dishes_origin_shape CHECK (((origin IS NULL) OR gm06_private.json_matches(to_jsonb(origin), '{"enum": ["north", "central", "south", "unknown", "not_applicable"], "type": "string"}'::jsonb))),
    CONSTRAINT dishes_review_status_shape CHECK (((review_status IS NULL) OR gm06_private.json_matches(to_jsonb(review_status), '{"enum": ["draft", "verified", "published"], "type": "string"}'::jsonb))),
    CONSTRAINT dishes_reviewed_by_shape CHECK (((reviewed_by IS NULL) OR gm06_private.json_matches(to_jsonb(reviewed_by), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT dishes_source_dish_ids_shape CHECK (((source_dish_ids IS NULL) OR gm06_private.json_matches(to_jsonb(source_dish_ids), '{"type": "array", "items": {"type": "string", "pattern": "\\S", "minLength": 1}, "uniqueItems": true}'::jsonb))),
    CONSTRAINT dishes_status_shape CHECK (((status IS NULL) OR gm06_private.json_matches(to_jsonb(status), '{"enum": ["draft", "verified", "published"], "type": "string"}'::jsonb))),
    CONSTRAINT dishes_temperature_shape CHECK (((temperature IS NULL) OR gm06_private.json_matches(to_jsonb(temperature), '{"enum": ["hot", "warm", "cold", "ambient", "unknown"], "type": "string"}'::jsonb))),
    CONSTRAINT dishes_time_hints_shape CHECK (((time_hints IS NULL) OR gm06_private.json_matches(to_jsonb(time_hints), '{"type": "array", "items": {"enum": ["late_night"], "type": "string"}, "uniqueItems": true}'::jsonb))),
    CONSTRAINT dishes_valid_until_check CHECK (isfinite(valid_until)),
    CONSTRAINT dishes_version_shape CHECK (((version IS NULL) OR gm06_private.json_matches(to_jsonb(version), '{"type": "integer", "minimum": 1}'::jsonb)))
);

ALTER TABLE ONLY public.dishes FORCE ROW LEVEL SECURITY;

-- COMMENT: public.TABLE dishes
COMMENT ON TABLE public.dishes IS 'food.dishes GM-06.1 / GM-04.2; trusted publisher only';

-- TABLE: public.public_anchors
CREATE TABLE public.public_anchors (
    anchor_id uuid NOT NULL,
    name text NOT NULL,
    lat numeric NOT NULL,
    lng numeric NOT NULL,
    coverage_id uuid NOT NULL,
    is_public boolean NOT NULL,
    version bigint NOT NULL,
    review_status text NOT NULL,
    source_ref uuid,
    field_sources jsonb NOT NULL,
    checked_at timestamp with time zone,
    valid_until timestamp with time zone,
    entered_by text NOT NULL,
    reviewed_by text,
    fixture_only boolean DEFAULT true NOT NULL,
    CONSTRAINT public_anchors_check CHECK (((NOT fixture_only) OR (review_status <> 'published'::text))),
    CONSTRAINT public_anchors_check1 CHECK (((reviewed_by IS NULL) OR (reviewed_by <> entered_by))),
    CONSTRAINT public_anchors_check2 CHECK (((valid_until IS NULL) OR (checked_at IS NULL) OR (valid_until > checked_at))),
    CONSTRAINT public_anchors_check3 CHECK (((review_status = 'draft'::text) OR ((checked_at IS NOT NULL) AND (valid_until IS NOT NULL) AND (reviewed_by IS NOT NULL)))),
    CONSTRAINT public_anchors_check4 CHECK (((review_status = 'draft'::text) OR (source_ref IS NOT NULL))),
    CONSTRAINT public_anchors_checked_at_check CHECK (isfinite(checked_at)),
    CONSTRAINT public_anchors_entered_by_shape CHECK (((entered_by IS NULL) OR gm06_private.json_matches(to_jsonb(entered_by), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT public_anchors_field_sources_shape CHECK (gm06_private.json_matches(field_sources, '{"type": "object", "properties": {"menu": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "name": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "hours": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "image": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "price": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "address": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "coverage": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "taxonomy": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "coordinates": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "description": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "availability": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}}, "additionalProperties": false}'::jsonb)),
    CONSTRAINT public_anchors_is_public_check CHECK (is_public),
    CONSTRAINT public_anchors_lat_check CHECK (((lat)::text <> ALL (ARRAY['NaN'::text, 'Infinity'::text, '-Infinity'::text]))),
    CONSTRAINT public_anchors_lat_shape CHECK (((lat IS NULL) OR gm06_private.json_matches(to_jsonb(lat), '{"type": "number", "maximum": 90, "minimum": -90}'::jsonb))),
    CONSTRAINT public_anchors_lng_check CHECK (((lng)::text <> ALL (ARRAY['NaN'::text, 'Infinity'::text, '-Infinity'::text]))),
    CONSTRAINT public_anchors_lng_shape CHECK (((lng IS NULL) OR gm06_private.json_matches(to_jsonb(lng), '{"type": "number", "maximum": 180, "minimum": -180}'::jsonb))),
    CONSTRAINT public_anchors_name_shape CHECK (((name IS NULL) OR gm06_private.json_matches(to_jsonb(name), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT public_anchors_review_status_shape CHECK (((review_status IS NULL) OR gm06_private.json_matches(to_jsonb(review_status), '{"enum": ["draft", "verified", "published"], "type": "string"}'::jsonb))),
    CONSTRAINT public_anchors_reviewed_by_shape CHECK (((reviewed_by IS NULL) OR gm06_private.json_matches(to_jsonb(reviewed_by), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT public_anchors_valid_until_check CHECK (isfinite(valid_until)),
    CONSTRAINT public_anchors_version_shape CHECK (((version IS NULL) OR gm06_private.json_matches(to_jsonb(version), '{"type": "integer", "minimum": 1}'::jsonb)))
);

ALTER TABLE ONLY public.public_anchors FORCE ROW LEVEL SECURITY;

-- COMMENT: public.TABLE public_anchors
COMMENT ON TABLE public.public_anchors IS 'food.publicAnchors GM-06.1 / GM-04.2; trusted publisher only';

-- TABLE: public.schedule_groups
CREATE TABLE public.schedule_groups (
    schedule_id uuid NOT NULL,
    owner_type text NOT NULL,
    owner_id uuid NOT NULL,
    timezone text NOT NULL,
    review_status text NOT NULL,
    fixture_only boolean DEFAULT true NOT NULL,
    version bigint NOT NULL,
    venue_id uuid GENERATED ALWAYS AS (
CASE
    WHEN (owner_type = 'venue'::text) THEN owner_id
    ELSE NULL::uuid
END) STORED,
    offering_id uuid GENERATED ALWAYS AS (
CASE
    WHEN (owner_type = 'offering'::text) THEN owner_id
    ELSE NULL::uuid
END) STORED,
    CONSTRAINT schedule_groups_check CHECK (((NOT fixture_only) OR (review_status <> 'published'::text))),
    CONSTRAINT schedule_groups_owner_type_check CHECK ((owner_type = ANY (ARRAY['venue'::text, 'offering'::text]))),
    CONSTRAINT schedule_groups_review_status_check CHECK ((review_status = ANY (ARRAY['draft'::text, 'verified'::text, 'published'::text]))),
    CONSTRAINT schedule_groups_timezone_check CHECK (gm06_private.timezone_valid(timezone)),
    CONSTRAINT schedule_groups_version_check CHECK ((version >= 1))
);

ALTER TABLE ONLY public.schedule_groups FORCE ROW LEVEL SECURITY;

-- TABLE: public.taxonomy
CREATE TABLE public.taxonomy (
    id uuid NOT NULL,
    type text NOT NULL,
    code text NOT NULL,
    label text NOT NULL,
    description text,
    status text NOT NULL,
    origin text,
    version bigint NOT NULL,
    review_status text NOT NULL,
    source_ref uuid,
    field_sources jsonb NOT NULL,
    checked_at timestamp with time zone,
    valid_until timestamp with time zone,
    entered_by text NOT NULL,
    reviewed_by text,
    fixture_only boolean DEFAULT true NOT NULL,
    CONSTRAINT taxonomy_check CHECK (((NOT fixture_only) OR (review_status <> 'published'::text))),
    CONSTRAINT taxonomy_check1 CHECK (((reviewed_by IS NULL) OR (reviewed_by <> entered_by))),
    CONSTRAINT taxonomy_check2 CHECK (((valid_until IS NULL) OR (checked_at IS NULL) OR (valid_until > checked_at))),
    CONSTRAINT taxonomy_check3 CHECK (((review_status = 'draft'::text) OR ((checked_at IS NOT NULL) AND (valid_until IS NOT NULL) AND (reviewed_by IS NOT NULL)))),
    CONSTRAINT taxonomy_check4 CHECK (((review_status = 'draft'::text) OR (source_ref IS NOT NULL))),
    CONSTRAINT taxonomy_check5 CHECK ((status = review_status)),
    CONSTRAINT taxonomy_checked_at_check CHECK (isfinite(checked_at)),
    CONSTRAINT taxonomy_code_shape CHECK (((code IS NULL) OR gm06_private.json_matches(to_jsonb(code), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT taxonomy_description_shape CHECK (((description IS NULL) OR gm06_private.json_matches(to_jsonb(description), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT taxonomy_entered_by_shape CHECK (((entered_by IS NULL) OR gm06_private.json_matches(to_jsonb(entered_by), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT taxonomy_field_sources_shape CHECK (gm06_private.json_matches(field_sources, '{"type": "object", "properties": {"menu": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "name": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "hours": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "image": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "price": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "address": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "coverage": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "taxonomy": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "coordinates": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "description": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "availability": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}}, "additionalProperties": false}'::jsonb)),
    CONSTRAINT taxonomy_label_shape CHECK (((label IS NULL) OR gm06_private.json_matches(to_jsonb(label), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT taxonomy_origin_shape CHECK (((origin IS NULL) OR gm06_private.json_matches(to_jsonb(origin), '{"enum": ["north", "central", "south", "unknown", "not_applicable"], "type": "string"}'::jsonb))),
    CONSTRAINT taxonomy_review_status_shape CHECK (((review_status IS NULL) OR gm06_private.json_matches(to_jsonb(review_status), '{"enum": ["draft", "verified", "published"], "type": "string"}'::jsonb))),
    CONSTRAINT taxonomy_reviewed_by_shape CHECK (((reviewed_by IS NULL) OR gm06_private.json_matches(to_jsonb(reviewed_by), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT taxonomy_status_shape CHECK (((status IS NULL) OR gm06_private.json_matches(to_jsonb(status), '{"enum": ["draft", "verified", "published"], "type": "string"}'::jsonb))),
    CONSTRAINT taxonomy_type_shape CHECK (((type IS NULL) OR gm06_private.json_matches(to_jsonb(type), '{"enum": ["cuisine", "origin", "category"], "type": "string"}'::jsonb))),
    CONSTRAINT taxonomy_valid_until_check CHECK (isfinite(valid_until)),
    CONSTRAINT taxonomy_version_shape CHECK (((version IS NULL) OR gm06_private.json_matches(to_jsonb(version), '{"type": "integer", "minimum": 1}'::jsonb)))
);

ALTER TABLE ONLY public.taxonomy FORCE ROW LEVEL SECURITY;

-- COMMENT: public.TABLE taxonomy
COMMENT ON TABLE public.taxonomy IS 'food.taxonomy GM-06.1 / GM-04.2; trusted publisher only';

-- TABLE: public.venue_dishes
CREATE TABLE public.venue_dishes (
    offering_id uuid NOT NULL,
    venue_id uuid NOT NULL,
    dish_id uuid NOT NULL,
    variant text,
    menu_name text NOT NULL,
    menu_source uuid,
    schedule_id uuid,
    service_mode text,
    price_min numeric,
    price_max numeric,
    unit text,
    currency text,
    serving_size text,
    profile_overrides jsonb,
    artwork jsonb,
    status text NOT NULL,
    version bigint NOT NULL,
    review_status text NOT NULL,
    source_ref uuid,
    field_sources jsonb NOT NULL,
    checked_at timestamp with time zone,
    valid_until timestamp with time zone,
    entered_by text NOT NULL,
    reviewed_by text,
    fixture_only boolean DEFAULT true NOT NULL,
    _schedule_owner_type text GENERATED ALWAYS AS ('offering'::text) STORED,
    CONSTRAINT venue_dishes_artwork_shape CHECK (((artwork IS NULL) OR gm06_private.json_matches(artwork, '{"type": "object", "required": ["url", "sourceRef", "usageRights", "license", "attribution"], "properties": {"url": {"type": "string", "pattern": "^https?://[^\\s]+$"}, "license": {"anyOf": [{"type": "string", "pattern": "\\S", "minLength": 1}, {"type": "null"}]}, "sourceRef": {"anyOf": [{"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, {"type": "null"}]}, "attribution": {"anyOf": [{"type": "string", "pattern": "\\S", "minLength": 1}, {"type": "null"}]}, "usageRights": {"enum": ["unknown", "granted", "licensed", "public_domain", "denied"], "type": "string"}}, "additionalProperties": false}'::jsonb))),
    CONSTRAINT venue_dishes_check CHECK (((NOT fixture_only) OR (review_status <> 'published'::text))),
    CONSTRAINT venue_dishes_check1 CHECK (((reviewed_by IS NULL) OR (reviewed_by <> entered_by))),
    CONSTRAINT venue_dishes_check2 CHECK (((valid_until IS NULL) OR (checked_at IS NULL) OR (valid_until > checked_at))),
    CONSTRAINT venue_dishes_check3 CHECK (((review_status = 'draft'::text) OR ((checked_at IS NOT NULL) AND (valid_until IS NOT NULL) AND (reviewed_by IS NOT NULL)))),
    CONSTRAINT venue_dishes_check4 CHECK (((review_status = 'draft'::text) OR (source_ref IS NOT NULL))),
    CONSTRAINT venue_dishes_check5 CHECK ((status = review_status)),
    CONSTRAINT venue_dishes_check6 CHECK (((price_min IS NULL) OR (price_max IS NULL) OR (price_min <= price_max))),
    CONSTRAINT venue_dishes_check7 CHECK ((((price_min IS NULL) AND (price_max IS NULL)) OR ((unit IS NOT NULL) AND (currency IS NOT NULL)))),
    CONSTRAINT venue_dishes_check8 CHECK (((review_status = 'draft'::text) OR ((menu_source IS NOT NULL) AND (schedule_id IS NOT NULL) AND (service_mode IS NOT NULL)))),
    CONSTRAINT venue_dishes_checked_at_check CHECK (isfinite(checked_at)),
    CONSTRAINT venue_dishes_currency_shape CHECK (((currency IS NULL) OR gm06_private.json_matches(to_jsonb(currency), '{"enum": ["VND", "USD", "THB", "KRW", "JPY", "CNY", "EUR", "other"], "type": "string"}'::jsonb))),
    CONSTRAINT venue_dishes_entered_by_shape CHECK (((entered_by IS NULL) OR gm06_private.json_matches(to_jsonb(entered_by), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT venue_dishes_field_sources_shape CHECK (gm06_private.json_matches(field_sources, '{"type": "object", "properties": {"menu": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "name": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "hours": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "image": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "price": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "address": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "coverage": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "taxonomy": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "coordinates": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "description": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "availability": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}}, "additionalProperties": false}'::jsonb)),
    CONSTRAINT venue_dishes_menu_name_shape CHECK (((menu_name IS NULL) OR gm06_private.json_matches(to_jsonb(menu_name), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT venue_dishes_price_max_check CHECK (((price_max)::text <> ALL (ARRAY['NaN'::text, 'Infinity'::text, '-Infinity'::text]))),
    CONSTRAINT venue_dishes_price_max_shape CHECK (((price_max IS NULL) OR gm06_private.json_matches(to_jsonb(price_max), '{"type": "number", "minimum": 0}'::jsonb))),
    CONSTRAINT venue_dishes_price_min_check CHECK (((price_min)::text <> ALL (ARRAY['NaN'::text, 'Infinity'::text, '-Infinity'::text]))),
    CONSTRAINT venue_dishes_price_min_shape CHECK (((price_min IS NULL) OR gm06_private.json_matches(to_jsonb(price_min), '{"type": "number", "minimum": 0}'::jsonb))),
    CONSTRAINT venue_dishes_profile_overrides_check CHECK (gm06_private.flavor_valid((profile_overrides -> 'flavor'::text))),
    CONSTRAINT venue_dishes_profile_overrides_shape CHECK (((profile_overrides IS NULL) OR gm06_private.json_matches(profile_overrides, '{"type": "object", "required": [], "properties": {"flavor": {"anyOf": [{"type": "object", "required": ["spicy", "salty", "sweet", "sour"], "properties": {"sour": {"type": "object", "required": ["present", "intensity"], "properties": {"present": {"type": ["boolean", "null"]}, "intensity": {"enum": ["none", "low", "medium", "high", "unknown"], "type": "string"}}, "additionalProperties": false}, "salty": {"type": "object", "required": ["present", "intensity"], "properties": {"present": {"type": ["boolean", "null"]}, "intensity": {"enum": ["none", "low", "medium", "high", "unknown"], "type": "string"}}, "additionalProperties": false}, "spicy": {"type": "object", "required": ["present", "intensity"], "properties": {"present": {"type": ["boolean", "null"]}, "intensity": {"enum": ["none", "low", "medium", "high", "unknown"], "type": "string"}}, "additionalProperties": false}, "sweet": {"type": "object", "required": ["present", "intensity"], "properties": {"present": {"type": ["boolean", "null"]}, "intensity": {"enum": ["none", "low", "medium", "high", "unknown"], "type": "string"}}, "additionalProperties": false}}, "additionalProperties": false}, {"type": "null"}]}, "origin": {"anyOf": [{"enum": ["north", "central", "south", "unknown", "not_applicable"], "type": "string"}, {"type": "null"}]}, "mealSlots": {"type": "array", "items": {"enum": ["breakfast", "lunch", "dinner", "snack"], "type": "string"}, "uniqueItems": true}, "timeHints": {"type": "array", "items": {"enum": ["late_night"], "type": "string"}, "uniqueItems": true}, "cuisineIds": {"type": "array", "items": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "uniqueItems": true}, "categoryIds": {"type": "array", "items": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "uniqueItems": true}, "temperature": {"anyOf": [{"enum": ["hot", "warm", "cold", "ambient", "unknown"], "type": "string"}, {"type": "null"}]}}, "minProperties": 1, "additionalProperties": false}'::jsonb))),
    CONSTRAINT venue_dishes_review_status_shape CHECK (((review_status IS NULL) OR gm06_private.json_matches(to_jsonb(review_status), '{"enum": ["draft", "verified", "published"], "type": "string"}'::jsonb))),
    CONSTRAINT venue_dishes_reviewed_by_shape CHECK (((reviewed_by IS NULL) OR gm06_private.json_matches(to_jsonb(reviewed_by), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT venue_dishes_service_mode_shape CHECK (((service_mode IS NULL) OR gm06_private.json_matches(to_jsonb(service_mode), '{"enum": ["dine_in", "takeaway", "delivery"], "type": "string"}'::jsonb))),
    CONSTRAINT venue_dishes_serving_size_shape CHECK (((serving_size IS NULL) OR gm06_private.json_matches(to_jsonb(serving_size), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT venue_dishes_status_shape CHECK (((status IS NULL) OR gm06_private.json_matches(to_jsonb(status), '{"enum": ["draft", "verified", "published"], "type": "string"}'::jsonb))),
    CONSTRAINT venue_dishes_unit_shape CHECK (((unit IS NULL) OR gm06_private.json_matches(to_jsonb(unit), '{"enum": ["portion", "item", "person", "group", "kg", "menu_item_unspecified"], "type": "string"}'::jsonb))),
    CONSTRAINT venue_dishes_valid_until_check CHECK (isfinite(valid_until)),
    CONSTRAINT venue_dishes_variant_shape CHECK (((variant IS NULL) OR gm06_private.json_matches(to_jsonb(variant), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT venue_dishes_version_shape CHECK (((version IS NULL) OR gm06_private.json_matches(to_jsonb(version), '{"type": "integer", "minimum": 1}'::jsonb)))
);

ALTER TABLE ONLY public.venue_dishes FORCE ROW LEVEL SECURITY;

-- COMMENT: public.TABLE venue_dishes
COMMENT ON TABLE public.venue_dishes IS 'food.venueDishes GM-06.1 / GM-04.2; trusted publisher only';

-- TABLE: public.venues
CREATE TABLE public.venues (
    id uuid NOT NULL,
    branch_name text NOT NULL,
    address text,
    admin_area_id text,
    lat numeric,
    lng numeric,
    timezone text NOT NULL,
    status text NOT NULL,
    service_modes text[] NOT NULL,
    version bigint NOT NULL,
    review_status text NOT NULL,
    source_ref uuid,
    field_sources jsonb NOT NULL,
    checked_at timestamp with time zone,
    valid_until timestamp with time zone,
    entered_by text NOT NULL,
    reviewed_by text,
    schedule_id uuid,
    fixture_only boolean DEFAULT true NOT NULL,
    _schedule_owner_type text GENERATED ALWAYS AS ('venue'::text) STORED,
    CONSTRAINT venues_address_shape CHECK (((address IS NULL) OR gm06_private.json_matches(to_jsonb(address), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT venues_admin_area_id_shape CHECK (((admin_area_id IS NULL) OR gm06_private.json_matches(to_jsonb(admin_area_id), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT venues_branch_name_shape CHECK (((branch_name IS NULL) OR gm06_private.json_matches(to_jsonb(branch_name), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT venues_check CHECK (((NOT fixture_only) OR (review_status <> 'published'::text))),
    CONSTRAINT venues_check1 CHECK (((reviewed_by IS NULL) OR (reviewed_by <> entered_by))),
    CONSTRAINT venues_check2 CHECK (((valid_until IS NULL) OR (checked_at IS NULL) OR (valid_until > checked_at))),
    CONSTRAINT venues_check3 CHECK (((review_status = 'draft'::text) OR ((checked_at IS NOT NULL) AND (valid_until IS NOT NULL) AND (reviewed_by IS NOT NULL)))),
    CONSTRAINT venues_check4 CHECK (((review_status = 'draft'::text) OR (source_ref IS NOT NULL))),
    CONSTRAINT venues_check5 CHECK (((lat IS NULL) = (lng IS NULL))),
    CONSTRAINT venues_check6 CHECK (((review_status = 'draft'::text) OR ((address IS NOT NULL) AND (admin_area_id IS NOT NULL) AND (lat IS NOT NULL) AND (lng IS NOT NULL) AND (schedule_id IS NOT NULL)))),
    CONSTRAINT venues_check7 CHECK (((review_status <> 'published'::text) OR ((status = 'active'::text) AND (cardinality(service_modes) > 0)))),
    CONSTRAINT venues_checked_at_check CHECK (isfinite(checked_at)),
    CONSTRAINT venues_entered_by_shape CHECK (((entered_by IS NULL) OR gm06_private.json_matches(to_jsonb(entered_by), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT venues_field_sources_shape CHECK (gm06_private.json_matches(field_sources, '{"type": "object", "properties": {"menu": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "name": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "hours": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "image": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "price": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "address": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "coverage": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "taxonomy": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "coordinates": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "description": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "availability": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}}, "additionalProperties": false}'::jsonb)),
    CONSTRAINT venues_lat_check CHECK (((lat)::text <> ALL (ARRAY['NaN'::text, 'Infinity'::text, '-Infinity'::text]))),
    CONSTRAINT venues_lat_shape CHECK (((lat IS NULL) OR gm06_private.json_matches(to_jsonb(lat), '{"type": "number", "maximum": 90, "minimum": -90}'::jsonb))),
    CONSTRAINT venues_lng_check CHECK (((lng)::text <> ALL (ARRAY['NaN'::text, 'Infinity'::text, '-Infinity'::text]))),
    CONSTRAINT venues_lng_shape CHECK (((lng IS NULL) OR gm06_private.json_matches(to_jsonb(lng), '{"type": "number", "maximum": 180, "minimum": -180}'::jsonb))),
    CONSTRAINT venues_review_status_shape CHECK (((review_status IS NULL) OR gm06_private.json_matches(to_jsonb(review_status), '{"enum": ["draft", "verified", "published"], "type": "string"}'::jsonb))),
    CONSTRAINT venues_reviewed_by_shape CHECK (((reviewed_by IS NULL) OR gm06_private.json_matches(to_jsonb(reviewed_by), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT venues_service_modes_shape CHECK (((service_modes IS NULL) OR gm06_private.json_matches(to_jsonb(service_modes), '{"type": "array", "items": {"enum": ["dine_in", "takeaway", "delivery"], "type": "string"}, "uniqueItems": true}'::jsonb))),
    CONSTRAINT venues_status_shape CHECK (((status IS NULL) OR gm06_private.json_matches(to_jsonb(status), '{"enum": ["active", "closed", "unknown"], "type": "string"}'::jsonb))),
    CONSTRAINT venues_timezone_check CHECK (gm06_private.timezone_valid(timezone)),
    CONSTRAINT venues_timezone_shape CHECK (((timezone IS NULL) OR gm06_private.json_matches(to_jsonb(timezone), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT venues_valid_until_check CHECK (isfinite(valid_until)),
    CONSTRAINT venues_version_shape CHECK (((version IS NULL) OR gm06_private.json_matches(to_jsonb(version), '{"type": "integer", "minimum": 1}'::jsonb)))
);

ALTER TABLE ONLY public.venues FORCE ROW LEVEL SECURITY;

-- COMMENT: public.TABLE venues
COMMENT ON TABLE public.venues IS 'food.venues GM-06.1 / GM-04.2; trusted publisher only';

-- TABLE: public.weekly_schedules
CREATE TABLE public.weekly_schedules (
    id uuid NOT NULL,
    schedule_id uuid NOT NULL,
    owner_type text NOT NULL,
    owner_id uuid NOT NULL,
    day_of_week bigint NOT NULL,
    start_time text,
    end_time text,
    end_day_offset bigint,
    is24_hours boolean NOT NULL,
    timezone text NOT NULL,
    status text NOT NULL,
    version bigint NOT NULL,
    review_status text NOT NULL,
    source_ref uuid,
    field_sources jsonb NOT NULL,
    checked_at timestamp with time zone,
    valid_until timestamp with time zone,
    entered_by text NOT NULL,
    reviewed_by text,
    last_order text,
    last_order_day_offset bigint,
    fixture_only boolean DEFAULT true NOT NULL,
    CONSTRAINT weekly_schedules_check CHECK (((NOT fixture_only) OR (review_status <> 'published'::text))),
    CONSTRAINT weekly_schedules_check1 CHECK (((reviewed_by IS NULL) OR (reviewed_by <> entered_by))),
    CONSTRAINT weekly_schedules_check2 CHECK (((valid_until IS NULL) OR (checked_at IS NULL) OR (valid_until > checked_at))),
    CONSTRAINT weekly_schedules_check3 CHECK (((review_status = 'draft'::text) OR ((checked_at IS NOT NULL) AND (valid_until IS NOT NULL) AND (reviewed_by IS NOT NULL)))),
    CONSTRAINT weekly_schedules_check4 CHECK (((review_status = 'draft'::text) OR (source_ref IS NOT NULL))),
    CONSTRAINT weekly_schedules_check5 CHECK ((((status = 'open'::text) AND gm06_private.interval_valid(start_time, end_time, end_day_offset, is24_hours)) OR ((status <> 'open'::text) AND (start_time IS NULL) AND (end_time IS NULL) AND (end_day_offset IS NULL) AND (NOT is24_hours)))),
    CONSTRAINT weekly_schedules_check6 CHECK (((last_order IS NULL) = (last_order_day_offset IS NULL))),
    CONSTRAINT weekly_schedules_check7 CHECK (((last_order IS NULL) OR ((status = 'open'::text) AND (field_sources ? 'hours'::text) AND ((gm06_private.minute_of_day(last_order) + (last_order_day_offset * 1440)) >= gm06_private.minute_of_day(start_time)) AND ((gm06_private.minute_of_day(last_order) + (last_order_day_offset * 1440)) < (gm06_private.minute_of_day(end_time) + (end_day_offset * 1440)))))),
    CONSTRAINT weekly_schedules_checked_at_check CHECK (isfinite(checked_at)),
    CONSTRAINT weekly_schedules_day_of_week_shape CHECK (((day_of_week IS NULL) OR gm06_private.json_matches(to_jsonb(day_of_week), '{"type": "integer", "maximum": 7, "minimum": 1}'::jsonb))),
    CONSTRAINT weekly_schedules_end_day_offset_shape CHECK (((end_day_offset IS NULL) OR gm06_private.json_matches(to_jsonb(end_day_offset), '{"type": "integer", "maximum": 1, "minimum": 0}'::jsonb))),
    CONSTRAINT weekly_schedules_end_time_shape CHECK (((end_time IS NULL) OR gm06_private.json_matches(to_jsonb(end_time), '{"type": "string", "pattern": "^([01]\\d|2[0-3]):[0-5]\\d$"}'::jsonb))),
    CONSTRAINT weekly_schedules_entered_by_shape CHECK (((entered_by IS NULL) OR gm06_private.json_matches(to_jsonb(entered_by), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT weekly_schedules_field_sources_shape CHECK (gm06_private.json_matches(field_sources, '{"type": "object", "properties": {"menu": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "name": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "hours": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "image": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "price": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "address": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "coverage": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "taxonomy": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "coordinates": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "description": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}, "availability": {"type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"}}, "additionalProperties": false}'::jsonb)),
    CONSTRAINT weekly_schedules_last_order_day_offset_shape CHECK (((last_order_day_offset IS NULL) OR gm06_private.json_matches(to_jsonb(last_order_day_offset), '{"type": "integer", "maximum": 1, "minimum": 0}'::jsonb))),
    CONSTRAINT weekly_schedules_last_order_shape CHECK (((last_order IS NULL) OR gm06_private.json_matches(to_jsonb(last_order), '{"type": "string", "pattern": "^([01]\\d|2[0-3]):[0-5]\\d$"}'::jsonb))),
    CONSTRAINT weekly_schedules_owner_type_shape CHECK (((owner_type IS NULL) OR gm06_private.json_matches(to_jsonb(owner_type), '{"enum": ["venue", "offering"], "type": "string"}'::jsonb))),
    CONSTRAINT weekly_schedules_review_status_shape CHECK (((review_status IS NULL) OR gm06_private.json_matches(to_jsonb(review_status), '{"enum": ["draft", "verified", "published"], "type": "string"}'::jsonb))),
    CONSTRAINT weekly_schedules_reviewed_by_shape CHECK (((reviewed_by IS NULL) OR gm06_private.json_matches(to_jsonb(reviewed_by), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT weekly_schedules_start_time_shape CHECK (((start_time IS NULL) OR gm06_private.json_matches(to_jsonb(start_time), '{"type": "string", "pattern": "^([01]\\d|2[0-3]):[0-5]\\d$"}'::jsonb))),
    CONSTRAINT weekly_schedules_status_shape CHECK (((status IS NULL) OR gm06_private.json_matches(to_jsonb(status), '{"enum": ["open", "closed", "unknown"], "type": "string"}'::jsonb))),
    CONSTRAINT weekly_schedules_timezone_check CHECK (gm06_private.timezone_valid(timezone)),
    CONSTRAINT weekly_schedules_timezone_shape CHECK (((timezone IS NULL) OR gm06_private.json_matches(to_jsonb(timezone), '{"type": "string", "pattern": "\\S", "minLength": 1}'::jsonb))),
    CONSTRAINT weekly_schedules_valid_until_check CHECK (isfinite(valid_until)),
    CONSTRAINT weekly_schedules_version_shape CHECK (((version IS NULL) OR gm06_private.json_matches(to_jsonb(version), '{"type": "integer", "minimum": 1}'::jsonb)))
);

ALTER TABLE ONLY public.weekly_schedules FORCE ROW LEVEL SECURITY;

-- COMMENT: public.TABLE weekly_schedules
COMMENT ON TABLE public.weekly_schedules IS 'food.weeklySchedules GM-06.1 / GM-04.2; trusted publisher only';

-- CONSTRAINT: gm06_private.reference_epoch reference_epoch_pkey
ALTER TABLE ONLY gm06_private.reference_epoch
    ADD CONSTRAINT reference_epoch_pkey PRIMARY KEY (singleton);

-- CONSTRAINT: gm08_private.import_receipts import_receipts_dataset_version_key
ALTER TABLE ONLY gm08_private.import_receipts
    ADD CONSTRAINT import_receipts_dataset_version_key UNIQUE (dataset_version);

-- CONSTRAINT: gm08_private.import_receipts import_receipts_pkey
ALTER TABLE ONLY gm08_private.import_receipts
    ADD CONSTRAINT import_receipts_pkey PRIMARY KEY (bundle_sha256);

-- CONSTRAINT: gm18_api_private.policy policy_pkey
ALTER TABLE ONLY gm18_api_private.policy
    ADD CONSTRAINT policy_pkey PRIMARY KEY (singleton);

-- CONSTRAINT: gm18_api_private.read_windows read_windows_pkey
ALTER TABLE ONLY gm18_api_private.read_windows
    ADD CONSTRAINT read_windows_pkey PRIMARY KEY (user_id, operation);

-- CONSTRAINT: public.availability_overrides availability_overrides_pkey
ALTER TABLE ONLY public.availability_overrides
    ADD CONSTRAINT availability_overrides_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.coverage_areas coverage_areas_pkey
ALTER TABLE ONLY public.coverage_areas
    ADD CONSTRAINT coverage_areas_pkey PRIMARY KEY (area_id);

-- CONSTRAINT: public.data_sources data_sources_pkey
ALTER TABLE ONLY public.data_sources
    ADD CONSTRAINT data_sources_pkey PRIMARY KEY (source_ref);

-- CONSTRAINT: public.dataset_versions dataset_versions_pkey
ALTER TABLE ONLY public.dataset_versions
    ADD CONSTRAINT dataset_versions_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.dataset_versions dataset_versions_unique_1
ALTER TABLE ONLY public.dataset_versions
    ADD CONSTRAINT dataset_versions_unique_1 UNIQUE NULLS NOT DISTINCT (dataset_version);

-- CONSTRAINT: public.date_exceptions date_exceptions_pkey
ALTER TABLE ONLY public.date_exceptions
    ADD CONSTRAINT date_exceptions_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.date_exceptions date_exceptions_unique_1
ALTER TABLE ONLY public.date_exceptions
    ADD CONSTRAINT date_exceptions_unique_1 UNIQUE NULLS NOT DISTINCT (schedule_id, local_date);

-- CONSTRAINT: public.dishes dishes_pkey
ALTER TABLE ONLY public.dishes
    ADD CONSTRAINT dishes_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.public_anchors public_anchors_anchor_id_coverage_id_key
ALTER TABLE ONLY public.public_anchors
    ADD CONSTRAINT public_anchors_anchor_id_coverage_id_key UNIQUE (anchor_id, coverage_id);

-- CONSTRAINT: public.public_anchors public_anchors_pkey
ALTER TABLE ONLY public.public_anchors
    ADD CONSTRAINT public_anchors_pkey PRIMARY KEY (anchor_id);

-- CONSTRAINT: public.schedule_groups schedule_groups_pkey
ALTER TABLE ONLY public.schedule_groups
    ADD CONSTRAINT schedule_groups_pkey PRIMARY KEY (schedule_id);

-- CONSTRAINT: public.schedule_groups schedule_groups_schedule_id_owner_type_owner_id_key
ALTER TABLE ONLY public.schedule_groups
    ADD CONSTRAINT schedule_groups_schedule_id_owner_type_owner_id_key UNIQUE (schedule_id, owner_type, owner_id);

-- CONSTRAINT: public.schedule_groups schedule_groups_schedule_id_owner_type_owner_id_timezone_key
ALTER TABLE ONLY public.schedule_groups
    ADD CONSTRAINT schedule_groups_schedule_id_owner_type_owner_id_timezone_key UNIQUE (schedule_id, owner_type, owner_id, timezone);

-- CONSTRAINT: public.schedule_groups schedule_groups_schedule_id_owner_type_owner_id_timezone_re_key
ALTER TABLE ONLY public.schedule_groups
    ADD CONSTRAINT schedule_groups_schedule_id_owner_type_owner_id_timezone_re_key UNIQUE (schedule_id, owner_type, owner_id, timezone, review_status);

-- CONSTRAINT: public.taxonomy taxonomy_pkey
ALTER TABLE ONLY public.taxonomy
    ADD CONSTRAINT taxonomy_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.taxonomy taxonomy_unique_1
ALTER TABLE ONLY public.taxonomy
    ADD CONSTRAINT taxonomy_unique_1 UNIQUE NULLS NOT DISTINCT (type, code);

-- CONSTRAINT: public.venue_dishes venue_dishes_pkey
ALTER TABLE ONLY public.venue_dishes
    ADD CONSTRAINT venue_dishes_pkey PRIMARY KEY (offering_id);

-- CONSTRAINT: public.venue_dishes venue_dishes_unique_1
ALTER TABLE ONLY public.venue_dishes
    ADD CONSTRAINT venue_dishes_unique_1 UNIQUE NULLS NOT DISTINCT (venue_id, dish_id, variant, service_mode);

-- CONSTRAINT: public.venues venues_pkey
ALTER TABLE ONLY public.venues
    ADD CONSTRAINT venues_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.weekly_schedules weekly_schedules_pkey
ALTER TABLE ONLY public.weekly_schedules
    ADD CONSTRAINT weekly_schedules_pkey PRIMARY KEY (id);

-- INDEX: gm18_api_private.gm18_read_window_expiry
CREATE INDEX gm18_read_window_expiry ON gm18_api_private.read_windows USING btree (expires_at);

-- INDEX: public.availability_overrides_expires_at_idx
CREATE INDEX availability_overrides_expires_at_idx ON public.availability_overrides USING btree (expires_at);

-- INDEX: public.availability_overrides_offering_id_idx
CREATE INDEX availability_overrides_offering_id_idx ON public.availability_overrides USING btree (offering_id);

-- INDEX: public.availability_overrides_source_idx
CREATE INDEX availability_overrides_source_idx ON public.availability_overrides USING btree (source);

-- INDEX: public.availability_overrides_source_ref_idx
CREATE INDEX availability_overrides_source_ref_idx ON public.availability_overrides USING btree (source_ref);

-- INDEX: public.availability_overrides_valid_until_idx
CREATE INDEX availability_overrides_valid_until_idx ON public.availability_overrides USING btree (valid_until);

-- INDEX: public.coverage_areas_source_ref_idx
CREATE INDEX coverage_areas_source_ref_idx ON public.coverage_areas USING btree (source_ref);

-- INDEX: public.coverage_areas_valid_until_idx
CREATE INDEX coverage_areas_valid_until_idx ON public.coverage_areas USING btree (valid_until);

-- INDEX: public.data_sources_valid_until_idx
CREATE INDEX data_sources_valid_until_idx ON public.data_sources USING btree (valid_until);

-- INDEX: public.dataset_versions_previous_version_id_idx
CREATE INDEX dataset_versions_previous_version_id_idx ON public.dataset_versions USING btree (previous_version_id);

-- INDEX: public.dataset_versions_source_ref_idx
CREATE INDEX dataset_versions_source_ref_idx ON public.dataset_versions USING btree (source_ref);

-- INDEX: public.dataset_versions_valid_until_idx
CREATE INDEX dataset_versions_valid_until_idx ON public.dataset_versions USING btree (valid_until);

-- INDEX: public.date_exceptions_schedule_id_idx
CREATE INDEX date_exceptions_schedule_id_idx ON public.date_exceptions USING btree (schedule_id);

-- INDEX: public.date_exceptions_source_ref_idx
CREATE INDEX date_exceptions_source_ref_idx ON public.date_exceptions USING btree (source_ref);

-- INDEX: public.date_exceptions_valid_until_idx
CREATE INDEX date_exceptions_valid_until_idx ON public.date_exceptions USING btree (valid_until);

-- INDEX: public.dishes_aliases_gin
CREATE INDEX dishes_aliases_gin ON public.dishes USING gin (aliases);

-- INDEX: public.dishes_category_ids_gin
CREATE INDEX dishes_category_ids_gin ON public.dishes USING gin (category_ids);

-- INDEX: public.dishes_cuisine_ids_gin
CREATE INDEX dishes_cuisine_ids_gin ON public.dishes USING gin (cuisine_ids);

-- INDEX: public.dishes_ingredient_tags_gin
CREATE INDEX dishes_ingredient_tags_gin ON public.dishes USING gin (ingredient_tags);

-- INDEX: public.dishes_meal_slots_gin
CREATE INDEX dishes_meal_slots_gin ON public.dishes USING gin (meal_slots);

-- INDEX: public.dishes_source_dish_ids_gin
CREATE INDEX dishes_source_dish_ids_gin ON public.dishes USING gin (source_dish_ids);

-- INDEX: public.dishes_source_ref_idx
CREATE INDEX dishes_source_ref_idx ON public.dishes USING btree (source_ref);

-- INDEX: public.dishes_time_hints_gin
CREATE INDEX dishes_time_hints_gin ON public.dishes USING gin (time_hints);

-- INDEX: public.dishes_valid_until_idx
CREATE INDEX dishes_valid_until_idx ON public.dishes USING btree (valid_until);

-- INDEX: public.public_anchors_coverage_id_idx
CREATE INDEX public_anchors_coverage_id_idx ON public.public_anchors USING btree (coverage_id);

-- INDEX: public.public_anchors_source_ref_idx
CREATE INDEX public_anchors_source_ref_idx ON public.public_anchors USING btree (source_ref);

-- INDEX: public.public_anchors_valid_until_idx
CREATE INDEX public_anchors_valid_until_idx ON public.public_anchors USING btree (valid_until);

-- INDEX: public.taxonomy_source_ref_idx
CREATE INDEX taxonomy_source_ref_idx ON public.taxonomy USING btree (source_ref);

-- INDEX: public.taxonomy_valid_until_idx
CREATE INDEX taxonomy_valid_until_idx ON public.taxonomy USING btree (valid_until);

-- INDEX: public.venue_dishes_dish_id_idx
CREATE INDEX venue_dishes_dish_id_idx ON public.venue_dishes USING btree (dish_id);

-- INDEX: public.venue_dishes_menu_source_idx
CREATE INDEX venue_dishes_menu_source_idx ON public.venue_dishes USING btree (menu_source);

-- INDEX: public.venue_dishes_schedule_id_idx
CREATE INDEX venue_dishes_schedule_id_idx ON public.venue_dishes USING btree (schedule_id);

-- INDEX: public.venue_dishes_source_ref_idx
CREATE INDEX venue_dishes_source_ref_idx ON public.venue_dishes USING btree (source_ref);

-- INDEX: public.venue_dishes_valid_until_idx
CREATE INDEX venue_dishes_valid_until_idx ON public.venue_dishes USING btree (valid_until);

-- INDEX: public.venue_dishes_venue_id_idx
CREATE INDEX venue_dishes_venue_id_idx ON public.venue_dishes USING btree (venue_id);

-- INDEX: public.venues_schedule_id_idx
CREATE INDEX venues_schedule_id_idx ON public.venues USING btree (schedule_id);

-- INDEX: public.venues_service_modes_gin
CREATE INDEX venues_service_modes_gin ON public.venues USING gin (service_modes);

-- INDEX: public.venues_source_ref_idx
CREATE INDEX venues_source_ref_idx ON public.venues USING btree (source_ref);

-- INDEX: public.venues_valid_until_idx
CREATE INDEX venues_valid_until_idx ON public.venues USING btree (valid_until);

-- INDEX: public.weekly_schedules_source_ref_idx
CREATE INDEX weekly_schedules_source_ref_idx ON public.weekly_schedules USING btree (source_ref);

-- INDEX: public.weekly_schedules_valid_until_idx
CREATE INDEX weekly_schedules_valid_until_idx ON public.weekly_schedules USING btree (valid_until);

-- TRIGGER: public.availability_overrides availability_overrides_version_guard
CREATE TRIGGER availability_overrides_version_guard BEFORE UPDATE ON public.availability_overrides FOR EACH ROW EXECUTE FUNCTION gm06_private.version_guard('id');

-- TRIGGER: public.coverage_areas coverage_areas_version_guard
CREATE TRIGGER coverage_areas_version_guard BEFORE UPDATE ON public.coverage_areas FOR EACH ROW EXECUTE FUNCTION gm06_private.version_guard('area_id');

-- TRIGGER: public.data_sources data_sources_version_guard
CREATE TRIGGER data_sources_version_guard BEFORE UPDATE ON public.data_sources FOR EACH ROW EXECUTE FUNCTION gm06_private.version_guard('source_ref');

-- TRIGGER: public.dataset_versions dataset_versions_version_guard
CREATE TRIGGER dataset_versions_version_guard BEFORE UPDATE ON public.dataset_versions FOR EACH ROW EXECUTE FUNCTION gm06_private.version_guard('id');

-- TRIGGER: public.date_exceptions date_exceptions_version_guard
CREATE TRIGGER date_exceptions_version_guard BEFORE UPDATE ON public.date_exceptions FOR EACH ROW EXECUTE FUNCTION gm06_private.version_guard('id');

-- TRIGGER: public.dishes dishes_relation_guard
CREATE CONSTRAINT TRIGGER dishes_relation_guard AFTER INSERT OR DELETE OR UPDATE ON public.dishes DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm06_private.relation_guard();

-- TRIGGER: public.dishes dishes_version_guard
CREATE TRIGGER dishes_version_guard BEFORE UPDATE ON public.dishes FOR EACH ROW EXECUTE FUNCTION gm06_private.version_guard('id');

-- TRIGGER: public.availability_overrides gm06_availability_overrides_nested_fk
CREATE CONSTRAINT TRIGGER gm06_availability_overrides_nested_fk AFTER INSERT OR DELETE OR UPDATE ON public.availability_overrides DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm06_private.reference_guard('[{"table":"availability_overrides","path":["field_sources","*"],"target_schema":"public","target":"data_sources","key":"source_ref"}]');

-- TRIGGER: public.coverage_areas gm06_coverage_areas_nested_fk
CREATE CONSTRAINT TRIGGER gm06_coverage_areas_nested_fk AFTER INSERT OR DELETE OR UPDATE ON public.coverage_areas DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm06_private.reference_guard('[{"table":"coverage_areas","path":["field_sources","*"],"target_schema":"public","target":"data_sources","key":"source_ref"}]');

-- TRIGGER: public.data_sources gm06_data_sources_nested_fk
CREATE CONSTRAINT TRIGGER gm06_data_sources_nested_fk AFTER INSERT OR DELETE OR UPDATE ON public.data_sources DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm06_private.reference_guard('[{"table":"taxonomy","path":["field_sources","*"],"target_schema":"public","target":"data_sources","key":"source_ref"},{"table":"dishes","path":["artwork","sourceRef"],"target_schema":"public","target":"data_sources","key":"source_ref"},{"table":"dishes","path":["field_sources","*"],"target_schema":"public","target":"data_sources","key":"source_ref"},{"table":"venues","path":["field_sources","*"],"target_schema":"public","target":"data_sources","key":"source_ref"},{"table":"venue_dishes","path":["artwork","sourceRef"],"target_schema":"public","target":"data_sources","key":"source_ref"},{"table":"venue_dishes","path":["field_sources","*"],"target_schema":"public","target":"data_sources","key":"source_ref"},{"table":"weekly_schedules","path":["field_sources","*"],"target_schema":"public","target":"data_sources","key":"source_ref"},{"table":"date_exceptions","path":["field_sources","*"],"target_schema":"public","target":"data_sources","key":"source_ref"},{"table":"availability_overrides","path":["field_sources","*"],"target_schema":"public","target":"data_sources","key":"source_ref"},{"table":"coverage_areas","path":["field_sources","*"],"target_schema":"public","target":"data_sources","key":"source_ref"},{"table":"public_anchors","path":["field_sources","*"],"target_schema":"public","target":"data_sources","key":"source_ref"},{"table":"data_sources","path":["field_sources","*"],"target_schema":"public","target":"data_sources","key":"source_ref"},{"table":"dataset_versions","path":["field_sources","*"],"target_schema":"public","target":"data_sources","key":"source_ref"},{"table":"round_dishes","path":["price","sourceRef"],"target_schema":"public","target":"data_sources","key":"source_ref"}]');

-- TRIGGER: public.dataset_versions gm06_dataset_versions_nested_fk
CREATE CONSTRAINT TRIGGER gm06_dataset_versions_nested_fk AFTER INSERT OR DELETE OR UPDATE ON public.dataset_versions DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm06_private.reference_guard('[{"table":"dataset_versions","path":["field_sources","*"],"target_schema":"public","target":"data_sources","key":"source_ref"}]');

-- TRIGGER: public.date_exceptions gm06_date_exceptions_nested_fk
CREATE CONSTRAINT TRIGGER gm06_date_exceptions_nested_fk AFTER INSERT OR DELETE OR UPDATE ON public.date_exceptions DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm06_private.reference_guard('[{"table":"date_exceptions","path":["field_sources","*"],"target_schema":"public","target":"data_sources","key":"source_ref"}]');

-- TRIGGER: public.dishes gm06_dishes_nested_fk
CREATE CONSTRAINT TRIGGER gm06_dishes_nested_fk AFTER INSERT OR DELETE OR UPDATE ON public.dishes DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm06_private.reference_guard('[{"table":"dishes","path":["cuisine_ids","[]"],"target_schema":"public","target":"taxonomy","key":"id"},{"table":"dishes","path":["category_ids","[]"],"target_schema":"public","target":"taxonomy","key":"id"},{"table":"dishes","path":["artwork","sourceRef"],"target_schema":"public","target":"data_sources","key":"source_ref"},{"table":"dishes","path":["field_sources","*"],"target_schema":"public","target":"data_sources","key":"source_ref"}]');

-- TRIGGER: public.public_anchors gm06_public_anchors_nested_fk
CREATE CONSTRAINT TRIGGER gm06_public_anchors_nested_fk AFTER INSERT OR DELETE OR UPDATE ON public.public_anchors DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm06_private.reference_guard('[{"table":"public_anchors","path":["field_sources","*"],"target_schema":"public","target":"data_sources","key":"source_ref"}]');

-- TRIGGER: public.availability_overrides gm06_reference_lock
CREATE TRIGGER gm06_reference_lock BEFORE INSERT OR DELETE OR UPDATE ON public.availability_overrides FOR EACH STATEMENT EXECUTE FUNCTION gm06_private.lock_references();

-- TRIGGER: public.coverage_areas gm06_reference_lock
CREATE TRIGGER gm06_reference_lock BEFORE INSERT OR DELETE OR UPDATE ON public.coverage_areas FOR EACH STATEMENT EXECUTE FUNCTION gm06_private.lock_references();

-- TRIGGER: public.data_sources gm06_reference_lock
CREATE TRIGGER gm06_reference_lock BEFORE INSERT OR DELETE OR UPDATE ON public.data_sources FOR EACH STATEMENT EXECUTE FUNCTION gm06_private.lock_references();

-- TRIGGER: public.dataset_versions gm06_reference_lock
CREATE TRIGGER gm06_reference_lock BEFORE INSERT OR DELETE OR UPDATE ON public.dataset_versions FOR EACH STATEMENT EXECUTE FUNCTION gm06_private.lock_references();

-- TRIGGER: public.date_exceptions gm06_reference_lock
CREATE TRIGGER gm06_reference_lock BEFORE INSERT OR DELETE OR UPDATE ON public.date_exceptions FOR EACH STATEMENT EXECUTE FUNCTION gm06_private.lock_references();

-- TRIGGER: public.dishes gm06_reference_lock
CREATE TRIGGER gm06_reference_lock BEFORE INSERT OR DELETE OR UPDATE ON public.dishes FOR EACH STATEMENT EXECUTE FUNCTION gm06_private.lock_references();

-- TRIGGER: public.public_anchors gm06_reference_lock
CREATE TRIGGER gm06_reference_lock BEFORE INSERT OR DELETE OR UPDATE ON public.public_anchors FOR EACH STATEMENT EXECUTE FUNCTION gm06_private.lock_references();

-- TRIGGER: public.taxonomy gm06_reference_lock
CREATE TRIGGER gm06_reference_lock BEFORE INSERT OR DELETE OR UPDATE ON public.taxonomy FOR EACH STATEMENT EXECUTE FUNCTION gm06_private.lock_references();

-- TRIGGER: public.venue_dishes gm06_reference_lock
CREATE TRIGGER gm06_reference_lock BEFORE INSERT OR DELETE OR UPDATE ON public.venue_dishes FOR EACH STATEMENT EXECUTE FUNCTION gm06_private.lock_references();

-- TRIGGER: public.venues gm06_reference_lock
CREATE TRIGGER gm06_reference_lock BEFORE INSERT OR DELETE OR UPDATE ON public.venues FOR EACH STATEMENT EXECUTE FUNCTION gm06_private.lock_references();

-- TRIGGER: public.weekly_schedules gm06_reference_lock
CREATE TRIGGER gm06_reference_lock BEFORE INSERT OR DELETE OR UPDATE ON public.weekly_schedules FOR EACH STATEMENT EXECUTE FUNCTION gm06_private.lock_references();

-- TRIGGER: public.taxonomy gm06_taxonomy_nested_fk
CREATE CONSTRAINT TRIGGER gm06_taxonomy_nested_fk AFTER INSERT OR DELETE OR UPDATE ON public.taxonomy DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm06_private.reference_guard('[{"table":"taxonomy","path":["field_sources","*"],"target_schema":"public","target":"data_sources","key":"source_ref"},{"table":"dishes","path":["cuisine_ids","[]"],"target_schema":"public","target":"taxonomy","key":"id"},{"table":"dishes","path":["category_ids","[]"],"target_schema":"public","target":"taxonomy","key":"id"},{"table":"venue_dishes","path":["profile_overrides","cuisineIds","[]"],"target_schema":"public","target":"taxonomy","key":"id"},{"table":"venue_dishes","path":["profile_overrides","categoryIds","[]"],"target_schema":"public","target":"taxonomy","key":"id"},{"table":"preferences","path":["cuisine_ids","[]"],"target_schema":"public","target":"taxonomy","key":"id"},{"table":"preferences","path":["category_ids","[]"],"target_schema":"public","target":"taxonomy","key":"id"},{"table":"round_dishes","path":["effective_profile","cuisineIds","[]"],"target_schema":"public","target":"taxonomy","key":"id"},{"table":"round_dishes","path":["effective_profile","categoryIds","[]"],"target_schema":"public","target":"taxonomy","key":"id"}]');

-- TRIGGER: public.venue_dishes gm06_venue_dishes_nested_fk
CREATE CONSTRAINT TRIGGER gm06_venue_dishes_nested_fk AFTER INSERT OR DELETE OR UPDATE ON public.venue_dishes DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm06_private.reference_guard('[{"table":"venue_dishes","path":["profile_overrides","cuisineIds","[]"],"target_schema":"public","target":"taxonomy","key":"id"},{"table":"venue_dishes","path":["profile_overrides","categoryIds","[]"],"target_schema":"public","target":"taxonomy","key":"id"},{"table":"venue_dishes","path":["artwork","sourceRef"],"target_schema":"public","target":"data_sources","key":"source_ref"},{"table":"venue_dishes","path":["field_sources","*"],"target_schema":"public","target":"data_sources","key":"source_ref"}]');

-- TRIGGER: public.venues gm06_venues_nested_fk
CREATE CONSTRAINT TRIGGER gm06_venues_nested_fk AFTER INSERT OR DELETE OR UPDATE ON public.venues DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm06_private.reference_guard('[{"table":"venues","path":["field_sources","*"],"target_schema":"public","target":"data_sources","key":"source_ref"}]');

-- TRIGGER: public.weekly_schedules gm06_weekly_schedules_nested_fk
CREATE CONSTRAINT TRIGGER gm06_weekly_schedules_nested_fk AFTER INSERT OR DELETE OR UPDATE ON public.weekly_schedules DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm06_private.reference_guard('[{"table":"weekly_schedules","path":["field_sources","*"],"target_schema":"public","target":"data_sources","key":"source_ref"}]');

-- TRIGGER: public.public_anchors public_anchors_version_guard
CREATE TRIGGER public_anchors_version_guard BEFORE UPDATE ON public.public_anchors FOR EACH ROW EXECUTE FUNCTION gm06_private.version_guard('anchor_id');

-- TRIGGER: public.schedule_groups schedule_groups_relation_guard
CREATE CONSTRAINT TRIGGER schedule_groups_relation_guard AFTER INSERT OR DELETE OR UPDATE ON public.schedule_groups DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm06_private.relation_guard();

-- TRIGGER: public.schedule_groups schedule_groups_version_guard
CREATE TRIGGER schedule_groups_version_guard BEFORE UPDATE ON public.schedule_groups FOR EACH ROW EXECUTE FUNCTION gm06_private.version_guard('schedule_id');

-- TRIGGER: public.taxonomy taxonomy_relation_guard
CREATE CONSTRAINT TRIGGER taxonomy_relation_guard AFTER INSERT OR DELETE OR UPDATE ON public.taxonomy DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm06_private.relation_guard();

-- TRIGGER: public.taxonomy taxonomy_version_guard
CREATE TRIGGER taxonomy_version_guard BEFORE UPDATE ON public.taxonomy FOR EACH ROW EXECUTE FUNCTION gm06_private.version_guard('id');

-- TRIGGER: public.venue_dishes venue_dishes_relation_guard
CREATE CONSTRAINT TRIGGER venue_dishes_relation_guard AFTER INSERT OR DELETE OR UPDATE ON public.venue_dishes DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm06_private.relation_guard();

-- TRIGGER: public.venue_dishes venue_dishes_version_guard
CREATE TRIGGER venue_dishes_version_guard BEFORE UPDATE ON public.venue_dishes FOR EACH ROW EXECUTE FUNCTION gm06_private.version_guard('offering_id');

-- TRIGGER: public.venues venues_relation_guard
CREATE CONSTRAINT TRIGGER venues_relation_guard AFTER INSERT OR DELETE OR UPDATE ON public.venues DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm06_private.relation_guard();

-- TRIGGER: public.venues venues_version_guard
CREATE TRIGGER venues_version_guard BEFORE UPDATE ON public.venues FOR EACH ROW EXECUTE FUNCTION gm06_private.version_guard('id');

-- TRIGGER: public.weekly_schedules weekly_schedules_group_lock
CREATE TRIGGER weekly_schedules_group_lock BEFORE INSERT OR DELETE OR UPDATE ON public.weekly_schedules FOR EACH ROW EXECUTE FUNCTION gm06_private.lock_schedule_group();

-- TRIGGER: public.weekly_schedules weekly_schedules_relation_guard
CREATE CONSTRAINT TRIGGER weekly_schedules_relation_guard AFTER INSERT OR DELETE OR UPDATE ON public.weekly_schedules DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm06_private.relation_guard();

-- TRIGGER: public.weekly_schedules weekly_schedules_version_guard
CREATE TRIGGER weekly_schedules_version_guard BEFORE UPDATE ON public.weekly_schedules FOR EACH ROW EXECUTE FUNCTION gm06_private.version_guard('id');

-- FK CONSTRAINT: gm18_api_private.read_windows read_windows_user_id_fkey
ALTER TABLE ONLY gm18_api_private.read_windows
    ADD CONSTRAINT read_windows_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- FK CONSTRAINT: public.availability_overrides availability_overrides_offering_id_fk
ALTER TABLE ONLY public.availability_overrides
    ADD CONSTRAINT availability_overrides_offering_id_fk FOREIGN KEY (offering_id) REFERENCES public.venue_dishes(offering_id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.availability_overrides availability_overrides_source_fk
ALTER TABLE ONLY public.availability_overrides
    ADD CONSTRAINT availability_overrides_source_fk FOREIGN KEY (source) REFERENCES public.data_sources(source_ref) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.availability_overrides availability_overrides_source_ref_fk
ALTER TABLE ONLY public.availability_overrides
    ADD CONSTRAINT availability_overrides_source_ref_fk FOREIGN KEY (source_ref) REFERENCES public.data_sources(source_ref) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.coverage_areas coverage_areas_dataset_version_fkey
ALTER TABLE ONLY public.coverage_areas
    ADD CONSTRAINT coverage_areas_dataset_version_fkey FOREIGN KEY (dataset_version) REFERENCES public.dataset_versions(dataset_version) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.coverage_areas coverage_areas_source_ref_fk
ALTER TABLE ONLY public.coverage_areas
    ADD CONSTRAINT coverage_areas_source_ref_fk FOREIGN KEY (source_ref) REFERENCES public.data_sources(source_ref) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.dataset_versions dataset_versions_previous_version_id_fk
ALTER TABLE ONLY public.dataset_versions
    ADD CONSTRAINT dataset_versions_previous_version_id_fk FOREIGN KEY (previous_version_id) REFERENCES public.dataset_versions(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.dataset_versions dataset_versions_source_ref_fk
ALTER TABLE ONLY public.dataset_versions
    ADD CONSTRAINT dataset_versions_source_ref_fk FOREIGN KEY (source_ref) REFERENCES public.data_sources(source_ref) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.date_exceptions date_exceptions_schedule_id_fk
ALTER TABLE ONLY public.date_exceptions
    ADD CONSTRAINT date_exceptions_schedule_id_fk FOREIGN KEY (schedule_id) REFERENCES public.schedule_groups(schedule_id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.date_exceptions date_exceptions_source_ref_fk
ALTER TABLE ONLY public.date_exceptions
    ADD CONSTRAINT date_exceptions_source_ref_fk FOREIGN KEY (source_ref) REFERENCES public.data_sources(source_ref) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.dishes dishes_source_ref_fk
ALTER TABLE ONLY public.dishes
    ADD CONSTRAINT dishes_source_ref_fk FOREIGN KEY (source_ref) REFERENCES public.data_sources(source_ref) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.public_anchors public_anchors_coverage_id_fk
ALTER TABLE ONLY public.public_anchors
    ADD CONSTRAINT public_anchors_coverage_id_fk FOREIGN KEY (coverage_id) REFERENCES public.coverage_areas(area_id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.public_anchors public_anchors_source_ref_fk
ALTER TABLE ONLY public.public_anchors
    ADD CONSTRAINT public_anchors_source_ref_fk FOREIGN KEY (source_ref) REFERENCES public.data_sources(source_ref) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.schedule_groups schedule_groups_offering_id_fkey
ALTER TABLE ONLY public.schedule_groups
    ADD CONSTRAINT schedule_groups_offering_id_fkey FOREIGN KEY (offering_id) REFERENCES public.venue_dishes(offering_id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.schedule_groups schedule_groups_venue_id_fkey
ALTER TABLE ONLY public.schedule_groups
    ADD CONSTRAINT schedule_groups_venue_id_fkey FOREIGN KEY (venue_id) REFERENCES public.venues(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.taxonomy taxonomy_source_ref_fk
ALTER TABLE ONLY public.taxonomy
    ADD CONSTRAINT taxonomy_source_ref_fk FOREIGN KEY (source_ref) REFERENCES public.data_sources(source_ref) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.venue_dishes venue_dishes_dish_id_fk
ALTER TABLE ONLY public.venue_dishes
    ADD CONSTRAINT venue_dishes_dish_id_fk FOREIGN KEY (dish_id) REFERENCES public.dishes(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.venue_dishes venue_dishes_menu_source_fk
ALTER TABLE ONLY public.venue_dishes
    ADD CONSTRAINT venue_dishes_menu_source_fk FOREIGN KEY (menu_source) REFERENCES public.data_sources(source_ref) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.venue_dishes venue_dishes_schedule_id__schedule_owner_type_offering_id_fkey
ALTER TABLE ONLY public.venue_dishes
    ADD CONSTRAINT venue_dishes_schedule_id__schedule_owner_type_offering_id_fkey FOREIGN KEY (schedule_id, _schedule_owner_type, offering_id) REFERENCES public.schedule_groups(schedule_id, owner_type, owner_id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.venue_dishes venue_dishes_schedule_id_fk
ALTER TABLE ONLY public.venue_dishes
    ADD CONSTRAINT venue_dishes_schedule_id_fk FOREIGN KEY (schedule_id) REFERENCES public.schedule_groups(schedule_id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.venue_dishes venue_dishes_source_ref_fk
ALTER TABLE ONLY public.venue_dishes
    ADD CONSTRAINT venue_dishes_source_ref_fk FOREIGN KEY (source_ref) REFERENCES public.data_sources(source_ref) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.venue_dishes venue_dishes_venue_id_fk
ALTER TABLE ONLY public.venue_dishes
    ADD CONSTRAINT venue_dishes_venue_id_fk FOREIGN KEY (venue_id) REFERENCES public.venues(id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.venues venues_schedule_id__schedule_owner_type_id_timezone_fkey
ALTER TABLE ONLY public.venues
    ADD CONSTRAINT venues_schedule_id__schedule_owner_type_id_timezone_fkey FOREIGN KEY (schedule_id, _schedule_owner_type, id, timezone) REFERENCES public.schedule_groups(schedule_id, owner_type, owner_id, timezone) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.venues venues_schedule_id_fk
ALTER TABLE ONLY public.venues
    ADD CONSTRAINT venues_schedule_id_fk FOREIGN KEY (schedule_id) REFERENCES public.schedule_groups(schedule_id) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.venues venues_source_ref_fk
ALTER TABLE ONLY public.venues
    ADD CONSTRAINT venues_source_ref_fk FOREIGN KEY (source_ref) REFERENCES public.data_sources(source_ref) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.weekly_schedules weekly_schedules_schedule_id_owner_type_owner_id_timezone__fkey
ALTER TABLE ONLY public.weekly_schedules
    ADD CONSTRAINT weekly_schedules_schedule_id_owner_type_owner_id_timezone__fkey FOREIGN KEY (schedule_id, owner_type, owner_id, timezone, review_status) REFERENCES public.schedule_groups(schedule_id, owner_type, owner_id, timezone, review_status) DEFERRABLE INITIALLY DEFERRED;

-- FK CONSTRAINT: public.weekly_schedules weekly_schedules_source_ref_fk
ALTER TABLE ONLY public.weekly_schedules
    ADD CONSTRAINT weekly_schedules_source_ref_fk FOREIGN KEY (source_ref) REFERENCES public.data_sources(source_ref) DEFERRABLE INITIALLY DEFERRED;

-- ROW SECURITY: gm06_private.reference_epoch
ALTER TABLE gm06_private.reference_epoch ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: gm08_private.import_receipts
ALTER TABLE gm08_private.import_receipts ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: gm18_api_private.policy
ALTER TABLE gm18_api_private.policy ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: gm18_api_private.read_windows
ALTER TABLE gm18_api_private.read_windows ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.availability_overrides
ALTER TABLE public.availability_overrides ENABLE ROW LEVEL SECURITY;

-- POLICY: public.availability_overrides availability_overrides_internal_publisher
CREATE POLICY availability_overrides_internal_publisher ON public.availability_overrides TO gm06_publisher USING (true) WITH CHECK (true);

-- ROW SECURITY: public.coverage_areas
ALTER TABLE public.coverage_areas ENABLE ROW LEVEL SECURITY;

-- POLICY: public.coverage_areas coverage_areas_internal_publisher
CREATE POLICY coverage_areas_internal_publisher ON public.coverage_areas TO gm06_publisher USING (true) WITH CHECK (true);

-- ROW SECURITY: public.data_sources
ALTER TABLE public.data_sources ENABLE ROW LEVEL SECURITY;

-- POLICY: public.data_sources data_sources_internal_publisher
CREATE POLICY data_sources_internal_publisher ON public.data_sources TO gm06_publisher USING (true) WITH CHECK (true);

-- ROW SECURITY: public.dataset_versions
ALTER TABLE public.dataset_versions ENABLE ROW LEVEL SECURITY;

-- POLICY: public.dataset_versions dataset_versions_internal_publisher
CREATE POLICY dataset_versions_internal_publisher ON public.dataset_versions TO gm06_publisher USING (true) WITH CHECK (true);

-- ROW SECURITY: public.date_exceptions
ALTER TABLE public.date_exceptions ENABLE ROW LEVEL SECURITY;

-- POLICY: public.date_exceptions date_exceptions_internal_publisher
CREATE POLICY date_exceptions_internal_publisher ON public.date_exceptions TO gm06_publisher USING (true) WITH CHECK (true);

-- ROW SECURITY: public.dishes
ALTER TABLE public.dishes ENABLE ROW LEVEL SECURITY;

-- POLICY: public.dishes dishes_internal_publisher
CREATE POLICY dishes_internal_publisher ON public.dishes TO gm06_publisher USING (true) WITH CHECK (true);

-- POLICY: public.availability_overrides gm17_published_read
CREATE POLICY gm17_published_read ON public.availability_overrides FOR SELECT TO authenticated, anon USING (((review_status = 'published'::text) AND (NOT fixture_only)));

-- POLICY: public.coverage_areas gm17_published_read
CREATE POLICY gm17_published_read ON public.coverage_areas FOR SELECT TO authenticated, anon USING (((review_status = 'published'::text) AND (NOT fixture_only)));

-- POLICY: public.data_sources gm17_published_read
CREATE POLICY gm17_published_read ON public.data_sources FOR SELECT TO authenticated, anon USING (((review_status = 'published'::text) AND (NOT fixture_only)));

-- POLICY: public.dataset_versions gm17_published_read
CREATE POLICY gm17_published_read ON public.dataset_versions FOR SELECT TO authenticated, anon USING (((review_status = 'published'::text) AND (NOT fixture_only)));

-- POLICY: public.date_exceptions gm17_published_read
CREATE POLICY gm17_published_read ON public.date_exceptions FOR SELECT TO authenticated, anon USING (((review_status = 'published'::text) AND (NOT fixture_only)));

-- POLICY: public.dishes gm17_published_read
CREATE POLICY gm17_published_read ON public.dishes FOR SELECT TO authenticated, anon USING (((review_status = 'published'::text) AND (NOT fixture_only)));

-- POLICY: public.public_anchors gm17_published_read
CREATE POLICY gm17_published_read ON public.public_anchors FOR SELECT TO authenticated, anon USING (((review_status = 'published'::text) AND (NOT fixture_only)));

-- POLICY: public.schedule_groups gm17_published_read
CREATE POLICY gm17_published_read ON public.schedule_groups FOR SELECT TO authenticated, anon USING (((review_status = 'published'::text) AND (NOT fixture_only)));

-- POLICY: public.taxonomy gm17_published_read
CREATE POLICY gm17_published_read ON public.taxonomy FOR SELECT TO authenticated, anon USING (((review_status = 'published'::text) AND (NOT fixture_only)));

-- POLICY: public.venue_dishes gm17_published_read
CREATE POLICY gm17_published_read ON public.venue_dishes FOR SELECT TO authenticated, anon USING (((review_status = 'published'::text) AND (NOT fixture_only)));

-- POLICY: public.venues gm17_published_read
CREATE POLICY gm17_published_read ON public.venues FOR SELECT TO authenticated, anon USING (((review_status = 'published'::text) AND (NOT fixture_only)));

-- POLICY: public.weekly_schedules gm17_published_read
CREATE POLICY gm17_published_read ON public.weekly_schedules FOR SELECT TO authenticated, anon USING (((review_status = 'published'::text) AND (NOT fixture_only)));

-- ROW SECURITY: public.public_anchors
ALTER TABLE public.public_anchors ENABLE ROW LEVEL SECURITY;

-- POLICY: public.public_anchors public_anchors_internal_publisher
CREATE POLICY public_anchors_internal_publisher ON public.public_anchors TO gm06_publisher USING (true) WITH CHECK (true);

-- ROW SECURITY: public.schedule_groups
ALTER TABLE public.schedule_groups ENABLE ROW LEVEL SECURITY;

-- POLICY: public.schedule_groups schedule_groups_internal_publisher
CREATE POLICY schedule_groups_internal_publisher ON public.schedule_groups TO gm06_publisher USING (true) WITH CHECK (true);

-- ROW SECURITY: public.taxonomy
ALTER TABLE public.taxonomy ENABLE ROW LEVEL SECURITY;

-- POLICY: public.taxonomy taxonomy_internal_publisher
CREATE POLICY taxonomy_internal_publisher ON public.taxonomy TO gm06_publisher USING (true) WITH CHECK (true);

-- ROW SECURITY: public.venue_dishes
ALTER TABLE public.venue_dishes ENABLE ROW LEVEL SECURITY;

-- POLICY: public.venue_dishes venue_dishes_internal_publisher
CREATE POLICY venue_dishes_internal_publisher ON public.venue_dishes TO gm06_publisher USING (true) WITH CHECK (true);

-- ROW SECURITY: public.venues
ALTER TABLE public.venues ENABLE ROW LEVEL SECURITY;

-- POLICY: public.venues venues_internal_publisher
CREATE POLICY venues_internal_publisher ON public.venues TO gm06_publisher USING (true) WITH CHECK (true);

-- ROW SECURITY: public.weekly_schedules
ALTER TABLE public.weekly_schedules ENABLE ROW LEVEL SECURITY;

-- POLICY: public.weekly_schedules weekly_schedules_internal_publisher
CREATE POLICY weekly_schedules_internal_publisher ON public.weekly_schedules TO gm06_publisher USING (true) WITH CHECK (true);

-- Trigger trên auth.users
CREATE TRIGGER gm06_reference_lock BEFORE INSERT OR DELETE OR UPDATE ON auth.users FOR EACH STATEMENT EXECUTE FUNCTION gm06_private.lock_references();
CREATE CONSTRAINT TRIGGER gm06_users_nested_fk AFTER INSERT OR DELETE OR UPDATE ON auth.users DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gm06_private.reference_guard('[{"table":"rooms","path":["roster_user_ids","[]"],"target_schema":"auth","target":"users","key":"id"},{"table":"rooms","path":["consent_snapshot","[]","userId"],"target_schema":"auth","target":"users","key":"id"},{"table":"histories","path":["member_user_ids","[]"],"target_schema":"auth","target":"users","key":"id"},{"table":"events","path":["recipient_user_ids","[]"],"target_schema":"auth","target":"users","key":"id"}]');

-- Quyền: ghi tường minh cho từng đối tượng (không dựa vào quyền mặc định).
revoke all on function gm06_private.exception_valid(v jsonb, status text, last_order text, offset_day bigint) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm06_private.exception_valid(v jsonb, status text, last_order text, offset_day bigint) to gm06_publisher;
revoke all on function gm06_private.flavor_valid(v jsonb) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm06_private.flavor_valid(v jsonb) to gm06_publisher;
revoke all on function gm06_private.interval_valid(s text, e text, offset_day bigint, full_day boolean) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm06_private.interval_valid(s text, e text, offset_day bigint, full_day boolean) to gm06_publisher;
revoke all on function gm06_private.json_matches(v jsonb, s jsonb) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm06_private.json_matches(v jsonb, s jsonb) to gm06_publisher;
revoke all on function gm06_private.lock_references() from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm06_private.lock_references() to gm06_publisher;
revoke all on function gm06_private.lock_schedule_group() from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm06_private.lock_schedule_group() to gm06_publisher;
revoke all on function gm06_private.minute_of_day(t text) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm06_private.minute_of_day(t text) to gm06_publisher;
revoke all on function gm06_private.polygon_valid(v jsonb) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm06_private.polygon_valid(v jsonb) to gm06_publisher;
revoke all on function gm06_private.reference_guard() from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm06_private.reference_guard() to gm06_publisher;
revoke all on function gm06_private.reference_values(v jsonb, parts text[]) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm06_private.reference_values(v jsonb, parts text[]) to gm06_publisher;
revoke all on function gm06_private.relation_guard() from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm06_private.relation_guard() to gm06_publisher;
revoke all on function gm06_private.roster_valid(roster uuid[], consent jsonb) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm06_private.roster_valid(roster uuid[], consent jsonb) to gm06_publisher;
revoke all on function gm06_private.timezone_valid(v text) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm06_private.timezone_valid(v text) to gm06_publisher;
revoke all on function gm06_private.version_guard() from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function gm06_private.version_guard() to gm06_publisher;
revoke all on function gm18_api_private.authorize(operation text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm18_api_private.dish_card(source jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm18_api_private.dish_read(payload jsonb, preview boolean) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm18_api_private.error(code text, status integer) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm18_api_private.project_pool(pool jsonb, bundle jsonb, target_at timestamp with time zone) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm18_api_private.read_snapshot() from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm18_api_private.taxonomy_ids_valid(values_array jsonb, kind text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm18_private.discovery(bundle jsonb, evaluated_at timestamp with time zone) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm18_private.distance_m(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm18_private.evaluate(bundle jsonb, input jsonb, evaluated_at timestamp with time zone, policy jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm18_private.fresh(row_value jsonb, evaluated_at timestamp with time zone, until_at timestamp with time zone) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm18_private.inside_polygon(boundary jsonb, lat double precision, lng double precision) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm18_private.preview(input jsonb, dataset_version text, evaluated_at timestamp with time zone, policy jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm18_private.refetch_winner(bundle jsonb, input jsonb, evaluated_at timestamp with time zone, policy jsonb, winner_dish_id uuid, winner_variant text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm18_private.schedule_state(bundle jsonb, schedule_id text, timezone_name text, desired_at timestamp with time zone, evaluated_at timestamp with time zone, owner_type text, owner_id text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm18_private.seconds(value text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm18_private.seed_hash(value text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm18_private.snapshot(dataset_version text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function gm18_private.sourced(bundle jsonb, row_value jsonb, evaluated_at timestamp with time zone, until_at timestamp with time zone) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function public.get_discovery_context(area_id text, anchor_id text) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.get_discovery_context(area_id text, anchor_id text) to authenticated;
revoke all on function public.get_result_offerings(room_id text, result_id text) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.get_result_offerings(room_id text, result_id text) to authenticated;
revoke all on function public.preview_food_pool(anchor_id text, radius_m jsonb, desired_at text, service_mode text, meal_slot text, time_hint text, cuisine_ids jsonb, category_ids jsonb, budget jsonb) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.preview_food_pool(anchor_id text, radius_m jsonb, desired_at text, service_mode text, meal_slot text, time_hint text, cuisine_ids jsonb, category_ids jsonb, budget jsonb) to authenticated;
revoke all on table gm06_private.reference_epoch from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm08_private.import_receipts from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm18_api_private.policy from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table gm18_api_private.read_windows from anon, authenticated, gm06_publisher, public, service_role;
revoke all on table public.availability_overrides from anon, authenticated, gm06_publisher, public, service_role;
grant delete, insert, select, update on table public.availability_overrides to gm06_publisher;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public.availability_overrides to service_role;
grant select (checked_at) on table public.availability_overrides to anon;
grant select (checked_at) on table public.availability_overrides to authenticated;
grant select (expires_at) on table public.availability_overrides to anon;
grant select (expires_at) on table public.availability_overrides to authenticated;
grant select (id) on table public.availability_overrides to anon;
grant select (id) on table public.availability_overrides to authenticated;
grant select (observed_at) on table public.availability_overrides to anon;
grant select (observed_at) on table public.availability_overrides to authenticated;
grant select (offering_id) on table public.availability_overrides to anon;
grant select (offering_id) on table public.availability_overrides to authenticated;
grant select (review_status) on table public.availability_overrides to anon;
grant select (review_status) on table public.availability_overrides to authenticated;
grant select (source) on table public.availability_overrides to anon;
grant select (source) on table public.availability_overrides to authenticated;
grant select (source_ref) on table public.availability_overrides to anon;
grant select (source_ref) on table public.availability_overrides to authenticated;
grant select (state) on table public.availability_overrides to anon;
grant select (state) on table public.availability_overrides to authenticated;
grant select (valid_until) on table public.availability_overrides to anon;
grant select (valid_until) on table public.availability_overrides to authenticated;
grant select (version) on table public.availability_overrides to anon;
grant select (version) on table public.availability_overrides to authenticated;
revoke all on table public.coverage_areas from anon, authenticated, gm06_publisher, public, service_role;
grant delete, insert, select, update on table public.coverage_areas to gm06_publisher;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public.coverage_areas to service_role;
grant select (area_id) on table public.coverage_areas to anon;
grant select (area_id) on table public.coverage_areas to authenticated;
grant select (boundary) on table public.coverage_areas to anon;
grant select (boundary) on table public.coverage_areas to authenticated;
grant select (checked_at) on table public.coverage_areas to anon;
grant select (checked_at) on table public.coverage_areas to authenticated;
grant select (dataset_version) on table public.coverage_areas to anon;
grant select (dataset_version) on table public.coverage_areas to authenticated;
grant select (name) on table public.coverage_areas to anon;
grant select (name) on table public.coverage_areas to authenticated;
grant select (review_status) on table public.coverage_areas to anon;
grant select (review_status) on table public.coverage_areas to authenticated;
grant select (source_ref) on table public.coverage_areas to anon;
grant select (source_ref) on table public.coverage_areas to authenticated;
grant select (valid_until) on table public.coverage_areas to anon;
grant select (valid_until) on table public.coverage_areas to authenticated;
grant select (version) on table public.coverage_areas to anon;
grant select (version) on table public.coverage_areas to authenticated;
revoke all on table public.data_sources from anon, authenticated, gm06_publisher, public, service_role;
grant delete, insert, select, update on table public.data_sources to gm06_publisher;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public.data_sources to service_role;
grant select (attribution) on table public.data_sources to anon;
grant select (attribution) on table public.data_sources to authenticated;
grant select (checked_at) on table public.data_sources to anon;
grant select (checked_at) on table public.data_sources to authenticated;
grant select (license) on table public.data_sources to anon;
grant select (license) on table public.data_sources to authenticated;
grant select (review_status) on table public.data_sources to anon;
grant select (review_status) on table public.data_sources to authenticated;
grant select (source_ref) on table public.data_sources to anon;
grant select (source_ref) on table public.data_sources to authenticated;
grant select (status) on table public.data_sources to anon;
grant select (status) on table public.data_sources to authenticated;
grant select (usage_rights) on table public.data_sources to anon;
grant select (usage_rights) on table public.data_sources to authenticated;
grant select (valid_until) on table public.data_sources to anon;
grant select (valid_until) on table public.data_sources to authenticated;
grant select (version) on table public.data_sources to anon;
grant select (version) on table public.data_sources to authenticated;
revoke all on table public.dataset_versions from anon, authenticated, gm06_publisher, public, service_role;
grant delete, insert, select, update on table public.dataset_versions to gm06_publisher;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public.dataset_versions to service_role;
grant select (checked_at) on table public.dataset_versions to anon;
grant select (checked_at) on table public.dataset_versions to authenticated;
grant select (checksum) on table public.dataset_versions to anon;
grant select (checksum) on table public.dataset_versions to authenticated;
grant select (contract_version) on table public.dataset_versions to anon;
grant select (contract_version) on table public.dataset_versions to authenticated;
grant select (dataset_version) on table public.dataset_versions to anon;
grant select (dataset_version) on table public.dataset_versions to authenticated;
grant select (id) on table public.dataset_versions to anon;
grant select (id) on table public.dataset_versions to authenticated;
grant select (previous_version_id) on table public.dataset_versions to anon;
grant select (previous_version_id) on table public.dataset_versions to authenticated;
grant select (review_status) on table public.dataset_versions to anon;
grant select (review_status) on table public.dataset_versions to authenticated;
grant select (source_ref) on table public.dataset_versions to anon;
grant select (source_ref) on table public.dataset_versions to authenticated;
grant select (status) on table public.dataset_versions to anon;
grant select (status) on table public.dataset_versions to authenticated;
grant select (valid_until) on table public.dataset_versions to anon;
grant select (valid_until) on table public.dataset_versions to authenticated;
grant select (version) on table public.dataset_versions to anon;
grant select (version) on table public.dataset_versions to authenticated;
revoke all on table public.date_exceptions from anon, authenticated, gm06_publisher, public, service_role;
grant delete, insert, select, update on table public.date_exceptions to gm06_publisher;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public.date_exceptions to service_role;
grant select (checked_at) on table public.date_exceptions to anon;
grant select (checked_at) on table public.date_exceptions to authenticated;
grant select (id) on table public.date_exceptions to anon;
grant select (id) on table public.date_exceptions to authenticated;
grant select (intervals) on table public.date_exceptions to anon;
grant select (intervals) on table public.date_exceptions to authenticated;
grant select (last_order) on table public.date_exceptions to anon;
grant select (last_order) on table public.date_exceptions to authenticated;
grant select (last_order_day_offset) on table public.date_exceptions to anon;
grant select (last_order_day_offset) on table public.date_exceptions to authenticated;
grant select (local_date) on table public.date_exceptions to anon;
grant select (local_date) on table public.date_exceptions to authenticated;
grant select (review_status) on table public.date_exceptions to anon;
grant select (review_status) on table public.date_exceptions to authenticated;
grant select (schedule_id) on table public.date_exceptions to anon;
grant select (schedule_id) on table public.date_exceptions to authenticated;
grant select (source_ref) on table public.date_exceptions to anon;
grant select (source_ref) on table public.date_exceptions to authenticated;
grant select (status) on table public.date_exceptions to anon;
grant select (status) on table public.date_exceptions to authenticated;
grant select (valid_until) on table public.date_exceptions to anon;
grant select (valid_until) on table public.date_exceptions to authenticated;
grant select (version) on table public.date_exceptions to anon;
grant select (version) on table public.date_exceptions to authenticated;
revoke all on table public.dishes from anon, authenticated, gm06_publisher, public, service_role;
grant delete, insert, select, update on table public.dishes to gm06_publisher;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public.dishes to service_role;
grant select (aliases) on table public.dishes to anon;
grant select (aliases) on table public.dishes to authenticated;
grant select (artwork) on table public.dishes to anon;
grant select (artwork) on table public.dishes to authenticated;
grant select (category_ids) on table public.dishes to anon;
grant select (category_ids) on table public.dishes to authenticated;
grant select (checked_at) on table public.dishes to anon;
grant select (checked_at) on table public.dishes to authenticated;
grant select (classification_status) on table public.dishes to anon;
grant select (classification_status) on table public.dishes to authenticated;
grant select (cuisine_ids) on table public.dishes to anon;
grant select (cuisine_ids) on table public.dishes to authenticated;
grant select (description) on table public.dishes to anon;
grant select (description) on table public.dishes to authenticated;
grant select (flavor) on table public.dishes to anon;
grant select (flavor) on table public.dishes to authenticated;
grant select (id) on table public.dishes to anon;
grant select (id) on table public.dishes to authenticated;
grant select (ingredient_tags) on table public.dishes to anon;
grant select (ingredient_tags) on table public.dishes to authenticated;
grant select (meal_slots) on table public.dishes to anon;
grant select (meal_slots) on table public.dishes to authenticated;
grant select (name) on table public.dishes to anon;
grant select (name) on table public.dishes to authenticated;
grant select (origin) on table public.dishes to anon;
grant select (origin) on table public.dishes to authenticated;
grant select (review_status) on table public.dishes to anon;
grant select (review_status) on table public.dishes to authenticated;
grant select (source_dish_ids) on table public.dishes to anon;
grant select (source_dish_ids) on table public.dishes to authenticated;
grant select (source_ref) on table public.dishes to anon;
grant select (source_ref) on table public.dishes to authenticated;
grant select (status) on table public.dishes to anon;
grant select (status) on table public.dishes to authenticated;
grant select (temperature) on table public.dishes to anon;
grant select (temperature) on table public.dishes to authenticated;
grant select (time_hints) on table public.dishes to anon;
grant select (time_hints) on table public.dishes to authenticated;
grant select (valid_until) on table public.dishes to anon;
grant select (valid_until) on table public.dishes to authenticated;
grant select (version) on table public.dishes to anon;
grant select (version) on table public.dishes to authenticated;
revoke all on table public.public_anchors from anon, authenticated, gm06_publisher, public, service_role;
grant delete, insert, select, update on table public.public_anchors to gm06_publisher;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public.public_anchors to service_role;
grant select (anchor_id) on table public.public_anchors to anon;
grant select (anchor_id) on table public.public_anchors to authenticated;
grant select (checked_at) on table public.public_anchors to anon;
grant select (checked_at) on table public.public_anchors to authenticated;
grant select (coverage_id) on table public.public_anchors to anon;
grant select (coverage_id) on table public.public_anchors to authenticated;
grant select (is_public) on table public.public_anchors to anon;
grant select (is_public) on table public.public_anchors to authenticated;
grant select (lat) on table public.public_anchors to anon;
grant select (lat) on table public.public_anchors to authenticated;
grant select (lng) on table public.public_anchors to anon;
grant select (lng) on table public.public_anchors to authenticated;
grant select (name) on table public.public_anchors to anon;
grant select (name) on table public.public_anchors to authenticated;
grant select (review_status) on table public.public_anchors to anon;
grant select (review_status) on table public.public_anchors to authenticated;
grant select (source_ref) on table public.public_anchors to anon;
grant select (source_ref) on table public.public_anchors to authenticated;
grant select (valid_until) on table public.public_anchors to anon;
grant select (valid_until) on table public.public_anchors to authenticated;
grant select (version) on table public.public_anchors to anon;
grant select (version) on table public.public_anchors to authenticated;
revoke all on table public.schedule_groups from anon, authenticated, gm06_publisher, public, service_role;
grant delete, insert, select, update on table public.schedule_groups to gm06_publisher;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public.schedule_groups to service_role;
grant select (owner_id) on table public.schedule_groups to anon;
grant select (owner_id) on table public.schedule_groups to authenticated;
grant select (owner_type) on table public.schedule_groups to anon;
grant select (owner_type) on table public.schedule_groups to authenticated;
grant select (review_status) on table public.schedule_groups to anon;
grant select (review_status) on table public.schedule_groups to authenticated;
grant select (schedule_id) on table public.schedule_groups to anon;
grant select (schedule_id) on table public.schedule_groups to authenticated;
grant select (timezone) on table public.schedule_groups to anon;
grant select (timezone) on table public.schedule_groups to authenticated;
grant select (version) on table public.schedule_groups to anon;
grant select (version) on table public.schedule_groups to authenticated;
revoke all on table public.taxonomy from anon, authenticated, gm06_publisher, public, service_role;
grant delete, insert, select, update on table public.taxonomy to gm06_publisher;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public.taxonomy to service_role;
grant select (checked_at) on table public.taxonomy to anon;
grant select (checked_at) on table public.taxonomy to authenticated;
grant select (code) on table public.taxonomy to anon;
grant select (code) on table public.taxonomy to authenticated;
grant select (description) on table public.taxonomy to anon;
grant select (description) on table public.taxonomy to authenticated;
grant select (id) on table public.taxonomy to anon;
grant select (id) on table public.taxonomy to authenticated;
grant select (label) on table public.taxonomy to anon;
grant select (label) on table public.taxonomy to authenticated;
grant select (origin) on table public.taxonomy to anon;
grant select (origin) on table public.taxonomy to authenticated;
grant select (review_status) on table public.taxonomy to anon;
grant select (review_status) on table public.taxonomy to authenticated;
grant select (source_ref) on table public.taxonomy to anon;
grant select (source_ref) on table public.taxonomy to authenticated;
grant select (status) on table public.taxonomy to anon;
grant select (status) on table public.taxonomy to authenticated;
grant select (type) on table public.taxonomy to anon;
grant select (type) on table public.taxonomy to authenticated;
grant select (valid_until) on table public.taxonomy to anon;
grant select (valid_until) on table public.taxonomy to authenticated;
grant select (version) on table public.taxonomy to anon;
grant select (version) on table public.taxonomy to authenticated;
revoke all on table public.venue_dishes from anon, authenticated, gm06_publisher, public, service_role;
grant delete, insert, select, update on table public.venue_dishes to gm06_publisher;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public.venue_dishes to service_role;
grant select (artwork) on table public.venue_dishes to anon;
grant select (artwork) on table public.venue_dishes to authenticated;
grant select (checked_at) on table public.venue_dishes to anon;
grant select (checked_at) on table public.venue_dishes to authenticated;
grant select (currency) on table public.venue_dishes to anon;
grant select (currency) on table public.venue_dishes to authenticated;
grant select (dish_id) on table public.venue_dishes to anon;
grant select (dish_id) on table public.venue_dishes to authenticated;
grant select (menu_name) on table public.venue_dishes to anon;
grant select (menu_name) on table public.venue_dishes to authenticated;
grant select (menu_source) on table public.venue_dishes to anon;
grant select (menu_source) on table public.venue_dishes to authenticated;
grant select (offering_id) on table public.venue_dishes to anon;
grant select (offering_id) on table public.venue_dishes to authenticated;
grant select (price_max) on table public.venue_dishes to anon;
grant select (price_max) on table public.venue_dishes to authenticated;
grant select (price_min) on table public.venue_dishes to anon;
grant select (price_min) on table public.venue_dishes to authenticated;
grant select (profile_overrides) on table public.venue_dishes to anon;
grant select (profile_overrides) on table public.venue_dishes to authenticated;
grant select (review_status) on table public.venue_dishes to anon;
grant select (review_status) on table public.venue_dishes to authenticated;
grant select (schedule_id) on table public.venue_dishes to anon;
grant select (schedule_id) on table public.venue_dishes to authenticated;
grant select (service_mode) on table public.venue_dishes to anon;
grant select (service_mode) on table public.venue_dishes to authenticated;
grant select (serving_size) on table public.venue_dishes to anon;
grant select (serving_size) on table public.venue_dishes to authenticated;
grant select (source_ref) on table public.venue_dishes to anon;
grant select (source_ref) on table public.venue_dishes to authenticated;
grant select (status) on table public.venue_dishes to anon;
grant select (status) on table public.venue_dishes to authenticated;
grant select (unit) on table public.venue_dishes to anon;
grant select (unit) on table public.venue_dishes to authenticated;
grant select (valid_until) on table public.venue_dishes to anon;
grant select (valid_until) on table public.venue_dishes to authenticated;
grant select (variant) on table public.venue_dishes to anon;
grant select (variant) on table public.venue_dishes to authenticated;
grant select (venue_id) on table public.venue_dishes to anon;
grant select (venue_id) on table public.venue_dishes to authenticated;
grant select (version) on table public.venue_dishes to anon;
grant select (version) on table public.venue_dishes to authenticated;
revoke all on table public.venues from anon, authenticated, gm06_publisher, public, service_role;
grant delete, insert, select, update on table public.venues to gm06_publisher;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public.venues to service_role;
grant select (address) on table public.venues to anon;
grant select (address) on table public.venues to authenticated;
grant select (admin_area_id) on table public.venues to anon;
grant select (admin_area_id) on table public.venues to authenticated;
grant select (branch_name) on table public.venues to anon;
grant select (branch_name) on table public.venues to authenticated;
grant select (checked_at) on table public.venues to anon;
grant select (checked_at) on table public.venues to authenticated;
grant select (id) on table public.venues to anon;
grant select (id) on table public.venues to authenticated;
grant select (lat) on table public.venues to anon;
grant select (lat) on table public.venues to authenticated;
grant select (lng) on table public.venues to anon;
grant select (lng) on table public.venues to authenticated;
grant select (review_status) on table public.venues to anon;
grant select (review_status) on table public.venues to authenticated;
grant select (schedule_id) on table public.venues to anon;
grant select (schedule_id) on table public.venues to authenticated;
grant select (service_modes) on table public.venues to anon;
grant select (service_modes) on table public.venues to authenticated;
grant select (source_ref) on table public.venues to anon;
grant select (source_ref) on table public.venues to authenticated;
grant select (status) on table public.venues to anon;
grant select (status) on table public.venues to authenticated;
grant select (timezone) on table public.venues to anon;
grant select (timezone) on table public.venues to authenticated;
grant select (valid_until) on table public.venues to anon;
grant select (valid_until) on table public.venues to authenticated;
grant select (version) on table public.venues to anon;
grant select (version) on table public.venues to authenticated;
revoke all on table public.weekly_schedules from anon, authenticated, gm06_publisher, public, service_role;
grant delete, insert, select, update on table public.weekly_schedules to gm06_publisher;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public.weekly_schedules to service_role;
grant select (checked_at) on table public.weekly_schedules to anon;
grant select (checked_at) on table public.weekly_schedules to authenticated;
grant select (day_of_week) on table public.weekly_schedules to anon;
grant select (day_of_week) on table public.weekly_schedules to authenticated;
grant select (end_day_offset) on table public.weekly_schedules to anon;
grant select (end_day_offset) on table public.weekly_schedules to authenticated;
grant select (end_time) on table public.weekly_schedules to anon;
grant select (end_time) on table public.weekly_schedules to authenticated;
grant select (id) on table public.weekly_schedules to anon;
grant select (id) on table public.weekly_schedules to authenticated;
grant select (is24_hours) on table public.weekly_schedules to anon;
grant select (is24_hours) on table public.weekly_schedules to authenticated;
grant select (last_order) on table public.weekly_schedules to anon;
grant select (last_order) on table public.weekly_schedules to authenticated;
grant select (last_order_day_offset) on table public.weekly_schedules to anon;
grant select (last_order_day_offset) on table public.weekly_schedules to authenticated;
grant select (owner_id) on table public.weekly_schedules to anon;
grant select (owner_id) on table public.weekly_schedules to authenticated;
grant select (owner_type) on table public.weekly_schedules to anon;
grant select (owner_type) on table public.weekly_schedules to authenticated;
grant select (review_status) on table public.weekly_schedules to anon;
grant select (review_status) on table public.weekly_schedules to authenticated;
grant select (schedule_id) on table public.weekly_schedules to anon;
grant select (schedule_id) on table public.weekly_schedules to authenticated;
grant select (source_ref) on table public.weekly_schedules to anon;
grant select (source_ref) on table public.weekly_schedules to authenticated;
grant select (start_time) on table public.weekly_schedules to anon;
grant select (start_time) on table public.weekly_schedules to authenticated;
grant select (status) on table public.weekly_schedules to anon;
grant select (status) on table public.weekly_schedules to authenticated;
grant select (timezone) on table public.weekly_schedules to anon;
grant select (timezone) on table public.weekly_schedules to authenticated;
grant select (valid_until) on table public.weekly_schedules to anon;
grant select (valid_until) on table public.weekly_schedules to authenticated;
grant select (version) on table public.weekly_schedules to anon;
grant select (version) on table public.weekly_schedules to authenticated;

commit;
