begin;

-- Expose only the entry origin alongside the already-masked public queue data.
create or replace function public.get_public_queue_with_source()
returns table (
  queue_entry_id uuid,
  display_name text,
  service_name text,
  status text,
  "position" bigint,
  people_ahead bigint,
  estimated_wait_minutes integer,
  started_at timestamptz,
  entry_type text
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    queue.queue_entry_id,
    queue.display_name,
    queue.service_name,
    queue.status,
    queue."position",
    queue.people_ahead,
    queue.estimated_wait_minutes,
    queue.started_at,
    entries.entry_type::text
  from public.get_public_queue() as queue
  join public.queue_entries as entries
    on entries.id = queue.queue_entry_id
  order by queue."position";
$$;

revoke all on function public.get_public_queue_with_source() from public;
grant execute on function public.get_public_queue_with_source() to anon, authenticated;

commit;
