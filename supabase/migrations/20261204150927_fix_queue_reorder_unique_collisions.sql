begin;

do $migration$
declare
  v_definition text;
  v_old_declarations text := E'  v_temp_base bigint;\n  v_serving_max bigint;';
  v_new_declarations text := '  v_max_order bigint;';
  v_old_reorder_block text := E'  select coalesce(max(q.position_order), 0) + cardinality(v_reordered_ids) + 1,\n         coalesce(max(q.position_order) filter (where q.status = ''serving''), 0)\n    into v_temp_base, v_serving_max\n  from public.queue_entries q\n  where q.status in (''serving'', ''waiting'');\n\n  -- Move to a temporary range first to avoid collisions while positions shift.\n  update public.queue_entries q\n  set position_order = v_temp_base + ordered.ordinality\n  from unnest(v_reordered_ids) with ordinality as ordered(queue_entry_id, ordinality)\n  where q.id = ordered.queue_entry_id and q.status = ''waiting'';\n\n  update public.queue_entries q\n  set position_order = v_serving_max + ordered.ordinality\n  from unnest(v_reordered_ids) with ordinality as ordered(queue_entry_id, ordinality)\n  where q.id = ordered.queue_entry_id and q.status = ''waiting'';';
  v_new_reorder_block text := E'  select coalesce(max(q.position_order), 0)\n    into v_max_order\n  from public.queue_entries q;\n\n  -- Assign every waiting row a distinct value above all existing positions.\n  update public.queue_entries q\n  set position_order = v_max_order + ordered.ordinality\n  from unnest(v_reordered_ids) with ordinality as ordered(queue_entry_id, ordinality)\n  where q.id = ordered.queue_entry_id and q.status = ''waiting'';';
begin
  select pg_get_functiondef(
    'public.admin_reorder_waiting_queue(uuid,uuid)'::regprocedure
  ) into v_definition;

  if position(v_old_declarations in v_definition) = 0
     or position(v_old_reorder_block in v_definition) = 0 then
    raise exception 'Não foi possível localizar a implementação atual da reordenação da fila.';
  end if;

  v_definition := replace(v_definition, v_old_declarations, v_new_declarations);
  v_definition := replace(v_definition, v_old_reorder_block, v_new_reorder_block);
  execute v_definition;
end;
$migration$;

notify pgrst, 'reload schema';

commit;
