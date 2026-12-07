begin;

-- Require an active haircut before creating or resuming an unpaid online
-- checkout. The same advisory lock used by start/finish serializes this check.
do $migration$
declare
  v_definition text;
  v_guard text := $guard$
  perform pg_advisory_xact_lock(413528, 1);
  if not exists (
    select 1 from public.queue_entries q where q.status = 'serving'
  ) then
    raise exception 'A entrada online só fica disponível enquanto houver alguém cortando.'
      using errcode = '55000';
  end if;
$guard$;
begin
  select pg_get_functiondef(
    'public.create_online_payment_intent(uuid,text,text,text,uuid,text,text,text)'::regprocedure
  ) into v_definition;

  -- Keep idempotent retries for an already-paid entry. Pending orders must
  -- still pass the active-service gate before they can be resumed.
  v_definition := replace(
    v_definition,
    '    return jsonb_build_object(' || E'\n' ||
      '      ''payment_transaction_id'', v_existing.transaction_id,',
    '    if v_existing.status = ''pending'' then' || E'\n' ||
      v_guard || E'\n' || '    end if;' || E'\n' ||
      '    return jsonb_build_object(' || E'\n' ||
      '      ''payment_transaction_id'', v_existing.transaction_id,'
  );

  v_definition := replace(
    v_definition,
    '  -- Stable DB-backed rate limits.',
    v_guard || E'\n\n' || '  -- Stable DB-backed rate limits.'
  );

  if position('if v_existing.status = ''pending'' then' in v_definition) = 0
     or position('pg_advisory_xact_lock(413528, 1)' in v_definition) = 0
     or (
       length(v_definition) - length(replace(
         v_definition,
         'A entrada online só fica disponível enquanto houver alguém cortando.',
         ''
       ))
     ) / length('A entrada online só fica disponível enquanto houver alguém cortando.') < 2 then
    raise exception 'Não foi possível preparar a validação de atendimento ativo para entradas online.';
  end if;

  execute v_definition;
end;
$migration$;

create or replace function public.admin_reorder_waiting_queue(
  p_queue_entry_id uuid,
  p_before_queue_entry_id uuid default null
)
returns boolean
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_original_order uuid[];
  v_reordered_ids uuid[];
  v_target_index bigint;
  v_temp_base bigint;
  v_serving_max bigint;
begin
  if auth.uid() is null or not exists (
    select 1 from public.admin_users a where a.user_id = auth.uid()
  ) then
    raise exception 'Acesso administrativo não autorizado.' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(413528, 1);

  select array_agg(q.id order by q.position_order, q.id)
    into v_original_order
  from public.queue_entries q
  where q.status = 'waiting';

  if p_queue_entry_id is null
     or not coalesce(p_queue_entry_id = any(v_original_order), false) then
    raise exception 'O cliente que você tentou mover não está aguardando na fila.'
      using errcode = 'P0002';
  end if;

  if p_before_queue_entry_id = p_queue_entry_id then
    return true;
  end if;

  if p_before_queue_entry_id is not null
     and not coalesce(p_before_queue_entry_id = any(v_original_order), false) then
    raise exception 'A posição de destino não está mais disponível. Atualize a fila e tente novamente.'
      using errcode = '40001';
  end if;

  if p_before_queue_entry_id is null then
    with remaining as (
      select item.queue_entry_id,
             row_number() over (order by item.ordinality) as item_order
      from unnest(v_original_order) with ordinality as item(queue_entry_id, ordinality)
      where item.queue_entry_id <> p_queue_entry_id
    )
    select array_agg(remaining.queue_entry_id order by remaining.item_order)
      into v_reordered_ids
    from remaining;
    v_reordered_ids := array_append(v_reordered_ids, p_queue_entry_id);
  else
    with remaining as (
      select item.queue_entry_id,
             row_number() over (order by item.ordinality)::bigint as item_order
      from unnest(v_original_order) with ordinality as item(queue_entry_id, ordinality)
      where item.queue_entry_id <> p_queue_entry_id
    )
    select item_order into v_target_index
    from remaining
    where queue_entry_id = p_before_queue_entry_id;

    with remaining as (
      select item.queue_entry_id,
             row_number() over (order by item.ordinality)::bigint as item_order
      from unnest(v_original_order) with ordinality as item(queue_entry_id, ordinality)
      where item.queue_entry_id <> p_queue_entry_id
    ), final_order as (
      select remaining.queue_entry_id,
             remaining.item_order * 2 as sort_order
      from remaining
      union all
      select p_queue_entry_id, v_target_index * 2 - 1
    )
    select array_agg(final_order.queue_entry_id order by final_order.sort_order)
      into v_reordered_ids
    from final_order;
  end if;

  select coalesce(max(q.position_order), 0) + cardinality(v_reordered_ids) + 1,
         coalesce(max(q.position_order) filter (where q.status = 'serving'), 0)
    into v_temp_base, v_serving_max
  from public.queue_entries q
  where q.status in ('serving', 'waiting');

  -- Move to a temporary range first to avoid collisions while positions shift.
  update public.queue_entries q
  set position_order = v_temp_base + ordered.ordinality
  from unnest(v_reordered_ids) with ordinality as ordered(queue_entry_id, ordinality)
  where q.id = ordered.queue_entry_id and q.status = 'waiting';

  update public.queue_entries q
  set position_order = v_serving_max + ordered.ordinality
  from unnest(v_reordered_ids) with ordinality as ordered(queue_entry_id, ordinality)
  where q.id = ordered.queue_entry_id and q.status = 'waiting';

  perform public.broadcast_public_queue_update();
  return true;
end;
$$;

revoke all on function public.admin_reorder_waiting_queue(uuid, uuid)
  from public, anon, service_role;
grant execute on function public.admin_reorder_waiting_queue(uuid, uuid)
  to authenticated;

notify pgrst, 'reload schema';

commit;
