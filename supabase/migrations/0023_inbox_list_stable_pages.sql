-- 0023_inbox_list_stable_pages: hộp thư phân trang đúng thứ tự thời gian và đủ trang (rà soát mã 15/12).
--
-- Trước: hàm đọc sắp theo id của dòng hộp thư (uuid ngẫu nhiên), nên thông báo mới có thể nằm sau thông báo cũ và
-- rơi khỏi trang đầu khi hộp thư có hơn 50 dòng. Lời mời đã trả lời hoặc hết hạn lại bị lọc SAU khi cắt 50 dòng,
-- nên một trang đầy có thể trả về ít hơn 50 dòng và app tưởng đã hết trang.
--
-- Sau: sắp theo (created_at, id) mới nhất trước, con trỏ vẫn là id của dòng cuối nên app 1.0.0 và 1.0.1 không đổi
-- gì; lời mời còn chờ được lọc ngay trong truy vấn gốc, nên trang đầy khi còn dòng phía sau. Chữ ký, kiểu trả về,
-- quyền gọi và hình dạng JSON giữ nguyên. Các hàm bọc bên trên (tên người gửi, ẩn lời mời đã trả lời) vẫn chạy
-- nhưng không còn gì để lọc thêm.

begin;

create index if not exists inbox_owner_created_id_idx on public.inbox (owner_user_id, created_at desc, id desc);

create or replace function public.list_partner_inbox_before_gm23_canonical(cursor text default null::text) returns jsonb
    language plpgsql security definer
    set search_path to 'pg_catalog', 'public', 'gm19_private', 'gm22_private'
    as $$
declare caller uuid:=gm19_private.require_auth(); cursor_id uuid; cursor_at timestamptz;
begin
 if not gm19_private.allow_call('list_partner_inbox',60) then return gm22_private.social_error('RATE_LIMITED',429); end if;
 if cursor is not null then begin cursor_id:=cursor::uuid; exception when others then return gm22_private.social_error('INVALID_INPUT',400); end; end if;
 if cursor_id is not null then
  select i.created_at into cursor_at from public.inbox i where i.id=cursor_id and i.owner_user_id=caller;
  if not found then return gm22_private.social_error('NOT_MEMBER',403); end if;
 end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',q.id::text,'eventId',q.event_id::text,
  'type',case when q.kind='FRIEND_INVITED' then 'friend_invite' when q.kind='ROOM_INVITED' then 'room_invite' else 'room_result' end,
  'title',case when q.kind='FRIEND_INVITED' then 'Lời mời kết bạn' when q.kind='ROOM_INVITED' then 'Lời mời vào phòng' else 'Kết quả phòng đã sẵn sàng' end,
  'body',case when q.kind='FRIEND_INVITED' then 'Bạn có lời mời kết bạn mới' when q.kind='ROOM_INVITED' then 'Bạn có lời mời vào phòng mới' else 'Phòng của bạn đã có kết quả' end,
  'read',q.read_at is not null,'metadata',case when q.kind='FRIEND_INVITED' then jsonb_build_object('invitationId',q.friend_invitation_id::text)
   when q.kind='ROOM_INVITED' then jsonb_build_object('invitationId',q.invitation_id::text,'roomId',q.room_id::text)
   else jsonb_build_object('roomId',q.room_id::text,'resultId',coalesce(q.dish_v4_result_id,q.result_id)::text) end,'createdAt',q.created_at) order by q.created_at desc,q.id desc)
  from (select i.id,i.event_id,i.read_at,i.created_at,e.kind,e.friend_invitation_id,e.invitation_id,e.room_id,e.result_id,e.dish_v4_result_id
   from public.inbox i join public.events e on e.id=i.event_id where i.owner_user_id=caller and i.expires_at>statement_timestamp()
    and (cursor_id is null or (i.created_at,i.id)<(cursor_at,cursor_id))
    and case e.kind
      when 'FRIEND_INVITED' then exists (select 1 from public.friend_invitations f where f.id=e.friend_invitation_id and f.state='pending' and f.expires_at>statement_timestamp())
      when 'ROOM_INVITED' then exists (select 1 from public.room_invitations r where r.id=e.invitation_id and r.state='pending' and r.expires_at>statement_timestamp())
      else true end
    order by i.created_at desc,i.id desc limit 50) q),'[]'::jsonb);
exception when sqlstate 'PT401' then return gm22_private.social_error('AUTH_REQUIRED',401); end $$;

commit;
