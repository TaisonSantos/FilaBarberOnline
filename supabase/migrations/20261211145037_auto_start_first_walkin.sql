create or replace function public.admin_add_walkin(
  p_name text,
  p_phone text,
  p_service_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_client_id uuid;
  v_queue_entry_id uuid;
  v_first_waiting_id uuid;
  v_service public.services%rowtype;
  v_started_at timestamptz := clock_timestamp();
begin
  if not exists (
    select 1 from public.admin_users a where a.user_id = auth.uid()
  ) then
    raise exception 'Acesso administrativo não autorizado.' using errcode = '42501';
  end if;

  -- Serialize queue updates with the other queue RPCs.
  perform pg_advisory_xact_lock(413528, 1);

  if nullif(btrim(p_name), '') is null or nullif(btrim(p_phone), '') is null then
    raise exception 'Nome e telefone são obrigatórios.' using errcode = '22023';
  end if;

  select * into v_service
  from public.services
  where id = p_service_id and active = true
  for share;
  if not found then
    raise exception 'Serviço ativo não encontrado.' using errcode = '22023';
  end if;

  insert into public.clients (name, phone)
  values (btrim(p_name), btrim(p_phone))
  returning id into v_client_id;

  insert into public.queue_entries (
    client_id, service_id, service_name_snapshot,
    service_duration_minutes_snapshot, service_price_cents_snapshot,
    entry_type, status, deposit_cents
  ) values (
    v_client_id, v_service.id, v_service.name,
    v_service.duration_minutes, v_service.price_cents,
    'in_person', 'waiting', 0
  ) returning id into v_queue_entry_id;

  -- When the barber adds a walk-in and nobody is serving, start the oldest
  -- waiting customer automatically. This starts the new customer when the
  -- queue was empty and preserves order if older waiters already exist.
  if not exists (
    select 1 from public.queue_entries q where q.status = 'serving'
  ) then
    select q.id into v_first_waiting_id
    from public.queue_entries q
    where q.status = 'waiting'
    order by q.position_order, q.id
    limit 1
    for update;

    if v_first_waiting_id is not null then
      update public.queue_entries q
      set status = 'serving', started_at = v_started_at
      where q.id = v_first_waiting_id and q.status = 'waiting';
    end if;
  end if;

  perform public.broadcast_public_queue_update();
  return v_queue_entry_id;
end;
$$;

revoke all on function public.admin_add_walkin(text, text, uuid) from public, anon, service_role;
grant execute on function public.admin_add_walkin(text, text, uuid) to authenticated;
