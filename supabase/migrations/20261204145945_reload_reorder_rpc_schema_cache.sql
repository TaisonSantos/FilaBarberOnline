begin;

do $$
begin
  if to_regprocedure('public.admin_reorder_waiting_queue(uuid,uuid)') is null then
    raise exception 'Aplique primeiro a migration que cria admin_reorder_waiting_queue.';
  end if;
end;
$$;

notify pgrst, 'reload schema';

commit;
