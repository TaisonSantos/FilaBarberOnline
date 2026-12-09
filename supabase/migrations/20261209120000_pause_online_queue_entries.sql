begin;

alter table public.online_payment_settings
  add column if not exists online_entries_enabled boolean not null default true;

create or replace function public.get_public_online_entries_enabled()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select online_entries_enabled
  from public.online_payment_settings
  where singleton = true;
$$;

revoke all on function public.get_public_online_entries_enabled() from public;
grant execute on function public.get_public_online_entries_enabled() to anon, authenticated;

create or replace function public.admin_save_online_entries_enabled(p_enabled boolean)
returns boolean
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_enabled boolean;
begin
  if auth.uid() is null or not exists (
    select 1 from public.admin_users a where a.user_id = auth.uid()
  ) then
    raise exception 'Acesso restrito ao proprietário.' using errcode = '42501';
  end if;

  if p_enabled is null then
    raise exception 'A opção de entradas online é inválida.' using errcode = '22023';
  end if;

  update public.online_payment_settings
  set online_entries_enabled = p_enabled, updated_at = now()
  where singleton = true
  returning online_entries_enabled into v_enabled;

  return v_enabled;
end;
$$;

revoke all on function public.admin_save_online_entries_enabled(boolean) from public, anon;
grant execute on function public.admin_save_online_entries_enabled(boolean) to authenticated;

-- Enforce the pause in the transaction creator so clients cannot bypass the UI.
do $migration$
declare
  v_definition text;
  v_marker text := '  -- Stable DB-backed rate limits.';
  v_guard text := E'  if not exists (\n    select 1 from public.online_payment_settings\n    where singleton = true and online_entries_enabled = true\n  ) then\n    raise exception ''As entradas online estão pausadas no momento.'' using errcode = ''55000'';\n  end if;\n\n';
begin
  select pg_get_functiondef(
    'public.create_online_payment_intent(uuid,text,text,text,uuid,text,text,text)'::regprocedure
  ) into v_definition;

  if position(v_marker in v_definition) = 0 then
    raise exception 'Não foi possível localizar o ponto de validação da entrada online.';
  end if;
  v_definition := replace(v_definition, v_marker, v_guard || v_marker);

  if position('online_entries_enabled = true' in v_definition) = 0
     or position('As entradas online estão pausadas no momento.' in v_definition) = 0 then
    raise exception 'Não foi possível proteger a criação de novas entradas online.';
  end if;

  execute v_definition;
end;
$migration$;

commit;
