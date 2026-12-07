begin;

do $migration$
declare
  v_definition text;
  v_old_declaration text := '  v_max_order bigint;';
  v_new_declaration text := E'  v_max_order bigint;\n  v_position_sequence regclass;\n  v_sequence_value bigint;';
  v_old_reorder_block text := E'  -- Assign every waiting row a distinct value above all existing positions.\n  update public.queue_entries q\n  set position_order = v_max_order + ordered.ordinality\n  from unnest(v_reordered_ids) with ordinality as ordered(queue_entry_id, ordinality)\n  where q.id = ordered.queue_entry_id and q.status = ''waiting'';';
  v_new_reorder_block text := E'  -- Assign every waiting row a distinct value above all existing positions.\n  update public.queue_entries q\n  set position_order = v_max_order + ordered.ordinality\n  from unnest(v_reordered_ids) with ordinality as ordered(queue_entry_id, ordinality)\n  where q.id = ordered.queue_entry_id and q.status = ''waiting'';\n\n  -- Keep the identity sequence ahead of every explicit position assignment.\n  v_position_sequence := pg_get_serial_sequence(\n    ''public.queue_entries'', ''position_order''\n  )::regclass;\n  execute format(''select last_value from %s'', v_position_sequence)\n    into v_sequence_value;\n  perform setval(\n    v_position_sequence,\n    greatest(v_sequence_value, v_max_order + cardinality(v_reordered_ids)),\n    true\n  );';
  v_position_sequence regclass;
  v_sequence_value bigint;
  v_max_position bigint;
begin
  select pg_get_functiondef(
    'public.admin_reorder_waiting_queue(uuid,uuid)'::regprocedure
  ) into v_definition;

  if position(v_old_declaration in v_definition) = 0
     or position(v_old_reorder_block in v_definition) = 0 then
    raise exception 'Não foi possível localizar a lógica atual de reordenação da fila.';
  end if;

  v_definition := replace(v_definition, v_old_declaration, v_new_declaration);
  v_definition := replace(v_definition, v_old_reorder_block, v_new_reorder_block);
  execute v_definition;

  v_position_sequence := pg_get_serial_sequence(
    'public.queue_entries', 'position_order'
  )::regclass;
  select coalesce(max(position_order), 0)
    into v_max_position
  from public.queue_entries;
  execute format('select last_value from %s', v_position_sequence)
    into v_sequence_value;
  perform setval(v_position_sequence, greatest(v_sequence_value, v_max_position), true);
end;
$migration$;

commit;
