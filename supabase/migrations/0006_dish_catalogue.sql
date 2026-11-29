-- 0006_dish_catalogue: Catalogue món độc lập, lọc đa nhãn và ưu tiên khẩu vị.
-- Bản gộp theo chức năng, xem ADR-032. Bộ migration cũ nằm ở supabase/archive/migrations-2026-11/.
-- Định nghĩa cuối cùng đến từ: 0026_dish_session_policy, 0027_dish_session_v4, 0033_gm18_dish_catalogue, 0050_preference_ranking, 0051_multi_label_filters, 0055_lobby_ready.

begin;
set local check_function_bodies = off;

-- FUNCTION: dish_v3_private.freeze_catalogue()
CREATE FUNCTION dish_v3_private.freeze_catalogue() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog'
    AS $$
begin
 if (new.id,new.source_sha,new.cards,new.test_only) is distinct from (old.id,old.source_sha,old.cards,old.test_only) then
  raise sqlstate '23514' using message='CATALOGUE_RELEASE_IMMUTABLE';
 end if;
 return new;
end $$;

-- FUNCTION: dish_v3_private.valid_catalogue(jsonb)
CREATE FUNCTION dish_v3_private.valid_catalogue(cards jsonb) RETURNS boolean
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $$
declare card jsonb; k text; value jsonb;
begin
 if jsonb_typeof(cards) is distinct from 'array' then return false; end if;
 for card in select * from jsonb_array_elements(cards) loop
  if jsonb_typeof(card) is distinct from 'object' or jsonb_typeof(card->'dishId') is distinct from 'string'
   or gm19_private.uuid_or_null(card->>'dishId') is null or jsonb_typeof(card->'name') is distinct from 'string'
   or length(btrim(card->>'name')) not between 1 and 256 then return false; end if;
  foreach k in array array['mealSlots','cuisineIds','categoryIds'] loop
   if jsonb_typeof(card->k) is distinct from 'array' then return false; end if;
   for value in select * from jsonb_array_elements(card->k) loop
    if jsonb_typeof(value)<>'string' then return false; end if;
    if k='mealSlots' then
     if value#>>'{}' not in('breakfast','lunch','dinner','snack') then return false; end if;
    elsif gm19_private.uuid_or_null(value#>>'{}') is null then return false;
    end if;
   end loop;
  end loop;
 end loop;
 return (select count(*)=count(distinct d.value->>'dishId') from jsonb_array_elements(cards) d);
end $$;

-- FUNCTION: dish_v4_private.card(jsonb)
CREATE FUNCTION dish_v4_private.card(source jsonb) RETURNS jsonb
    LANGUAGE sql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $$
 select jsonb_build_object('dishId',source->'dishId','name',source->'name',
  'description',coalesce(source->'description','null'::jsonb),'mealSlots',coalesce(source->'mealSlots','[]'::jsonb),
  'cuisineIds',coalesce(source->'cuisineIds','[]'::jsonb),'cuisineLabels',coalesce(source->'cuisineLabels','[]'::jsonb),
  'categoryIds',coalesce(source->'categoryIds','[]'::jsonb),'categoryLabels',coalesce(source->'categoryLabels','[]'::jsonb),
  'temperature',coalesce(source->'temperature','null'::jsonb),'flavor',coalesce(source->'flavor','null'::jsonb),
  'artwork',case when source->'artwork'->>'usageRights' in('licensed','granted','public_domain')
       and nullif(source->'artwork'->>'license','') is not null and nullif(source->'artwork'->>'attribution','') is not null
       and nullif(source->'artwork'->>'url','') is not null
       then jsonb_build_object('uri',source->'artwork'->>'url','altText',source->>'name','attribution',source->'artwork'->>'attribution')
       else 'null'::jsonb end,
  'priceReference',coalesce(source->'priceReference','null'::jsonb))
$$;

-- FUNCTION: dish_v4_private.card_v4s(jsonb)
CREATE FUNCTION dish_v4_private.card_v4s(source jsonb) RETURNS jsonb
    LANGUAGE sql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $$
 select dish_v4_private.card(source)||jsonb_build_object('origin',
  case when source->>'origin' in('north','central','south','west') then source->'origin' else 'null'::jsonb end)
$$;

-- FUNCTION: dish_v4_private.pool_for(jsonb, integer, text, text)
CREATE FUNCTION dish_v4_private.pool_for(catalogue jsonb, requested integer, meal text, seed text) RETURNS jsonb
    LANGUAGE sql
    SET search_path TO 'pg_catalog', 'extensions'
    AS $$
 select coalesce(jsonb_agg(jsonb_set(dish_v4_private.card(x.value),'{roundDishId}',to_jsonb(gen_random_uuid()::text),true) order by x.order_key),'[]'::jsonb)
 from (select value,encode(extensions.digest(convert_to(seed||':'||(value->>'dishId'),'UTF8'),'sha256'),'hex') order_key
       from jsonb_array_elements(catalogue) where value->'mealSlots' ? meal
       order by order_key,value->>'dishId' collate "C" limit requested) x
$$;

-- FUNCTION: dish_v4_private.preference_match(jsonb, jsonb)
CREATE FUNCTION dish_v4_private.preference_match(card jsonb, pref jsonb) RETURNS integer
    LANGUAGE sql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $$
 select
  -- dish group: any shared family id (a group's ids are all its families)
  (case when exists(select 1 from jsonb_array_elements_text(coalesce(card->'categoryIds','[]')) c
     join jsonb_array_elements_text(coalesce(pref->'categoryIds','[]')) p on p=c) then 1 else 0 end)
  -- region: any chosen region is one of the dish's regions (cuisineIds) or its legacy origin
  + (case when exists(select 1 from jsonb_array_elements_text(coalesce(pref->'cuisineIds','[]')) p
     where coalesce(card->'cuisineIds','[]') ? p
        or (card->>'origin' in('north','central','south','west') and dish_v4_private.region_origin(p)=card->>'origin')) then 1 else 0 end)
  -- Cay, Chua / Chua cay, Ngọt, Béo / Ngậy: wanted and present
  + (select count(*)::integer from unnest(array['spicy','sour','sweet','fatty']) k
     where pref->'flavor'->k->>'present'='true' and card->'flavor'->k->>'present'='true')
  -- Mặn / Đậm đà (salty medium or high) and Thanh đạm (salty low)
  + (case when pref->'flavor'->'salty'->>'present'='true' and card->'flavor'->'salty'->>'present'='true'
      and ((pref->'flavor'->'salty'->>'intensity'='high' and card->'flavor'->'salty'->>'intensity' in('medium','high'))
        or (pref->'flavor'->'salty'->>'intensity'='low' and card->'flavor'->'salty'->>'intensity'='low')) then 1 else 0 end)
$$;

-- FUNCTION: dish_v4_private.ranked_pool(jsonb, integer, text, text, jsonb)
CREATE FUNCTION dish_v4_private.ranked_pool(catalogue jsonb, requested integer, meal text, seed text, prefs jsonb) RETURNS jsonb
    LANGUAGE sql
    SET search_path TO 'pg_catalog', 'extensions'
    AS $$
 select coalesce(jsonb_agg(jsonb_set(dish_v4_private.card_v4s(x.card),'{roundDishId}',to_jsonb(gen_random_uuid()::text),true) order by x.order_key),'[]'::jsonb)
 from (select d.value card,
         (d.value->>'dishId')=any(string_to_array(coalesce(nullif(current_setting('dish_v4.avoid_dishes',true),''),'-'),',')) avoided,
         (select coalesce(sum(dish_v4_private.preference_match(d.value,p.value)),0) from jsonb_array_elements(coalesce(prefs,'[]')) p) score,
         encode(extensions.digest(convert_to(seed||':'||(d.value->>'dishId'),'UTF8'),'sha256'),'hex') order_key
       from jsonb_array_elements(catalogue) d where d.value->'mealSlots' ? meal
       order by avoided,score desc,order_key,d.value->>'dishId' collate "C" limit requested) x
$$;

-- FUNCTION: dish_v4_private.region_origin(text)
CREATE FUNCTION dish_v4_private.region_origin(region text) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $$
 select case region
  when '0cc4d0c4-4692-5098-b61f-cdad67ee2d11' then 'north' when '4587f624-6f58-5a22-b109-8c5b27bb3154' then 'central' when '59eaa370-3b50-57cc-b01e-6691dcbd4be0' then 'south' when '93436350-0b00-55c0-9866-adff304ba486' then 'west'
  when 'f3e57f22-1cc1-51c8-ad0d-5448436e2f85' then 'north' when '4591467d-959b-5115-b259-1af70b3f3e4b' then 'central'
  when '1b39960d-75f8-593d-bf40-7eb541d2f313' then 'south' when 'a739129b-1f51-5ba8-a53f-4c5d66455f68' then 'west' end
$$;

-- FUNCTION: public.get_dish_catalogue(jsonb)
CREATE FUNCTION public.get_dish_catalogue(payload jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$ select gm18_api_private.dish_read(payload,false) $$;

-- FUNCTION: public.preview_dish_pool(jsonb)
CREATE FUNCTION public.preview_dish_pool(payload jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$ select gm18_api_private.dish_read(payload,true) $$;


SET default_tablespace = '';

-- TABLE: dish_v3_private.catalogues
CREATE TABLE dish_v3_private.catalogues (
    id text NOT NULL,
    source_sha text NOT NULL,
    cards jsonb NOT NULL,
    test_only boolean NOT NULL,
    installed_at timestamp with time zone DEFAULT statement_timestamp() NOT NULL,
    active boolean DEFAULT false NOT NULL,
    CONSTRAINT catalogues_cards_check CHECK ((jsonb_typeof(cards) = 'array'::text)),
    CONSTRAINT catalogues_source_sha_check CHECK ((source_sha ~ '^[a-f0-9]{64}$'::text)),
    CONSTRAINT catalogues_test_only_check CHECK (test_only),
    CONSTRAINT dish_v3_catalogue_valid CHECK (dish_v3_private.valid_catalogue(cards))
);

ALTER TABLE ONLY dish_v3_private.catalogues FORCE ROW LEVEL SECURITY;

-- CONSTRAINT: dish_v3_private.catalogues catalogues_pkey
ALTER TABLE ONLY dish_v3_private.catalogues
    ADD CONSTRAINT catalogues_pkey PRIMARY KEY (id);

-- INDEX: dish_v3_private.dish_v3_one_active_catalogue
CREATE UNIQUE INDEX dish_v3_one_active_catalogue ON dish_v3_private.catalogues USING btree (active) WHERE active;

-- TRIGGER: dish_v3_private.catalogues dish_v3_catalogue_frozen
CREATE TRIGGER dish_v3_catalogue_frozen BEFORE UPDATE ON dish_v3_private.catalogues FOR EACH ROW EXECUTE FUNCTION dish_v3_private.freeze_catalogue();

-- ROW SECURITY: dish_v3_private.catalogues
ALTER TABLE dish_v3_private.catalogues ENABLE ROW LEVEL SECURITY;

-- Quyền: ghi tường minh cho từng đối tượng (không dựa vào quyền mặc định).
revoke all on function dish_v3_private.freeze_catalogue() from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function dish_v3_private.freeze_catalogue() to public;
revoke all on function dish_v3_private.valid_catalogue(cards jsonb) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function dish_v3_private.valid_catalogue(cards jsonb) to public;
revoke all on function dish_v4_private.card(source jsonb) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function dish_v4_private.card_v4s(source jsonb) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function dish_v4_private.card_v4s(source jsonb) to public;
revoke all on function dish_v4_private.pool_for(catalogue jsonb, requested integer, meal text, seed text) from anon, authenticated, gm06_publisher, public, service_role;
revoke all on function dish_v4_private.preference_match(card jsonb, pref jsonb) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function dish_v4_private.preference_match(card jsonb, pref jsonb) to public;
revoke all on function dish_v4_private.ranked_pool(catalogue jsonb, requested integer, meal text, seed text, prefs jsonb) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function dish_v4_private.ranked_pool(catalogue jsonb, requested integer, meal text, seed text, prefs jsonb) to public;
revoke all on function dish_v4_private.region_origin(region text) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function dish_v4_private.region_origin(region text) to public;
revoke all on function public.get_dish_catalogue(payload jsonb) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.get_dish_catalogue(payload jsonb) to authenticated;
revoke all on function public.preview_dish_pool(payload jsonb) from anon, authenticated, gm06_publisher, public, service_role;
grant execute on function public.preview_dish_pool(payload jsonb) to authenticated;
revoke all on table dish_v3_private.catalogues from anon, authenticated, gm06_publisher, public, service_role;

commit;
