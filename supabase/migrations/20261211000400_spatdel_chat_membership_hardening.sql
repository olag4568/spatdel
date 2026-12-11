-- Keep the membership helper caller-scoped while preserving one-to-one chat reuse.
begin;

create or replace function public.spatdel_start_chat(
  target_user_id uuid,
  related_property_id uuid default null,
  first_message text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  new_conversation_id uuid;
  clean_message text := nullif(trim(first_message), '');
begin
  if actor_id is null then
    raise exception 'You must be signed in to start a chat.';
  end if;

  if target_user_id is null or target_user_id = actor_id then
    raise exception 'Choose another user to chat with.';
  end if;

  if not exists (select 1 from public.profiles where id = actor_id) then
    raise exception 'Your SPATDEL profile was not found.';
  end if;

  if not exists (select 1 from public.profiles where id = target_user_id) then
    raise exception 'The selected user was not found.';
  end if;

  if related_property_id is not null
    and not exists (select 1 from public.properties where id = related_property_id)
  then
    raise exception 'The selected property was not found.';
  end if;

  if clean_message is not null and char_length(clean_message) > 4000 then
    raise exception 'Messages must be 4000 characters or fewer.';
  end if;

  -- Reuse an existing one-to-one conversation for this pair and property.
  -- The SECURITY DEFINER function checks both participants directly so the
  -- public RLS helper never needs permission to probe another user's membership.
  select c.id
  into new_conversation_id
  from public.spatdel_chat_conversations c
  where c.property_id is not distinct from related_property_id
    and exists (
      select 1 from public.spatdel_chat_participants cp
      where cp.conversation_id = c.id and cp.user_id = actor_id
    )
    and exists (
      select 1 from public.spatdel_chat_participants cp
      where cp.conversation_id = c.id and cp.user_id = target_user_id
    )
    and (
      select count(*)
      from public.spatdel_chat_participants cp
      where cp.conversation_id = c.id
    ) = 2
  order by c.updated_at desc
  limit 1;

  if new_conversation_id is not null then
    if clean_message is not null then
      insert into public.spatdel_chat_messages (conversation_id, sender_id, body)
      values (new_conversation_id, actor_id, clean_message);
    end if;
    return new_conversation_id;
  end if;

  insert into public.spatdel_chat_conversations (created_by, property_id)
  values (actor_id, related_property_id)
  returning id into new_conversation_id;

  insert into public.spatdel_chat_participants (conversation_id, user_id)
  values (new_conversation_id, actor_id), (new_conversation_id, target_user_id);

  if clean_message is not null then
    insert into public.spatdel_chat_messages (conversation_id, sender_id, body)
    values (new_conversation_id, actor_id, clean_message);
  end if;

  return new_conversation_id;
end;
$$;

revoke all on function public.spatdel_start_chat(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.spatdel_start_chat(uuid, uuid, text) to authenticated;

commit;
