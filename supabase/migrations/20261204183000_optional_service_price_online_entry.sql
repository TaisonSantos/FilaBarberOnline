begin;

alter table public.online_payment_settings
  add column if not exists charge_service_price_at_entry boolean not null default false;

create or replace function public.get_public_online_entry_mode()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select charge_service_price_at_entry
  from public.online_payment_settings
  where singleton = true;
$$;

revoke all on function public.get_public_online_entry_mode() from public;
grant execute on function public.get_public_online_entry_mode() to anon, authenticated;

create or replace function public.admin_save_online_entry_mode(p_charge_service_price boolean)
returns boolean
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_charge_service_price boolean;
begin
  if auth.uid() is null or not exists (
    select 1 from public.admin_users a where a.user_id = auth.uid()
  ) then
    raise exception 'Acesso restrito ao proprietário.' using errcode = '42501';
  end if;

  if p_charge_service_price is null then
    raise exception 'A opção de cobrança é inválida.' using errcode = '22023';
  end if;

  update public.online_payment_settings
  set charge_service_price_at_entry = p_charge_service_price, updated_at = now()
  where singleton = true
  returning charge_service_price_at_entry into v_charge_service_price;

  return v_charge_service_price;
end;
$$;

revoke all on function public.admin_save_online_entry_mode(boolean) from public, anon;
grant execute on function public.admin_save_online_entry_mode(boolean) to authenticated;

-- Keep the configured fixed fee as the default. The service price is used only
-- when the owner explicitly enables that mode.
do $migration$
declare
  v_definition text;
  v_old_declaration text := '  v_entry_fee_cents integer;';
  v_new_declaration text := E'  v_entry_fee_cents integer;\n  v_charge_service_price boolean;';
  v_old_fee_query text := E'  select entry_fee_cents into v_entry_fee_cents\n  from public.online_payment_settings where singleton = true;';
  v_new_fee_query text := E'  select entry_fee_cents, charge_service_price_at_entry\n    into v_entry_fee_cents, v_charge_service_price\n  from public.online_payment_settings where singleton = true;\n\n  if coalesce(v_charge_service_price, false) then\n    v_entry_fee_cents := v_service.price_cents;\n  end if;';
  v_old_validation text := E'  if v_entry_fee_cents is null or v_entry_fee_cents < 1 then\n    raise exception ''O valor da entrada online não está configurado.'' using errcode = ''55000'';\n  end if;';
  v_new_validation text := E'  if v_entry_fee_cents is null or v_entry_fee_cents < 1 then\n    if coalesce(v_charge_service_price, false) then\n      raise exception ''O serviço selecionado não tem preço válido para a cobrança na entrada.'' using errcode = ''55000'';\n    end if;\n    raise exception ''O valor da entrada online não está configurado.'' using errcode = ''55000'';\n  end if;';
begin
  select pg_get_functiondef(
    'public.create_online_payment_intent(uuid,text,text,text,uuid,text,text,text)'::regprocedure
  ) into v_definition;

  v_definition := replace(v_definition, v_old_declaration, v_new_declaration);
  v_definition := replace(v_definition, v_old_fee_query, v_new_fee_query);
  v_definition := replace(v_definition, v_old_validation, v_new_validation);

  if position('v_charge_service_price boolean;' in v_definition) = 0
     or position('v_entry_fee_cents := v_service.price_cents;' in v_definition) = 0
     or position('O serviço selecionado não tem preço válido para a cobrança na entrada.' in v_definition) = 0 then
    raise exception 'Não foi possível preparar o modo opcional de cobrança pelo preço do serviço.';
  end if;

  execute v_definition;
end;
$migration$;

commit;
