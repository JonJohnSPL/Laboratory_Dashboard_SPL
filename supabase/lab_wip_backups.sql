-- Private history for the Lab WIP state. Run in the Lab Dashboard project.
create schema if not exists lab_wip_private;
revoke all on schema lab_wip_private from public, anon, authenticated;

create table if not exists lab_wip_private.state_backups (
  storage_key text not null,
  source_updated_at timestamptz not null,
  archived_at timestamptz not null default statement_timestamp(),
  storage_value text not null,
  before_large_drop boolean not null default false,
  primary key (storage_key, source_updated_at)
);

alter table lab_wip_private.state_backups enable row level security;
revoke all on table lab_wip_private.state_backups from public, anon, authenticated;

create or replace function lab_wip_private.archive_lab_wip_state()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  large_drop boolean;
begin
  if tg_op = 'DELETE' then
    large_drop := true;
  else
    if new.storage_value is not distinct from old.storage_value then
      return null;
    end if;
    large_drop := old.storage_key = 'lab-wip-workorders'
      and octet_length(new.storage_value) * 2 < octet_length(old.storage_value);
  end if;

  insert into lab_wip_private.state_backups as saved
    (storage_key, source_updated_at, storage_value, before_large_drop)
  values (old.storage_key, old.updated_at, old.storage_value, large_drop)
  on conflict (storage_key, source_updated_at) do update
    set before_large_drop = true
    where excluded.before_large_drop and not saved.before_large_drop;

  -- Keep recent edits, daily versions, and the versions before major drops.
  with ranked as (
    select source_updated_at, archived_at, before_large_drop,
      row_number() over (order by source_updated_at desc) as recent_rank,
      row_number() over (
        partition by (archived_at at time zone 'UTC')::date
        order by source_updated_at desc
      ) as day_rank,
      row_number() over (
        partition by before_large_drop order by source_updated_at desc
      ) as drop_rank
    from lab_wip_private.state_backups
    where storage_key = old.storage_key
  )
  delete from lab_wip_private.state_backups as saved
  using ranked
  where saved.storage_key = old.storage_key
    and saved.source_updated_at = ranked.source_updated_at
    and ranked.recent_rank > 20
    and not (ranked.day_rank = 1 and ranked.archived_at >= statement_timestamp() - interval '30 days')
    and not (ranked.before_large_drop and ranked.drop_rank <= 5);

  return null;
end;
$$;

revoke all on function lab_wip_private.archive_lab_wip_state() from public, anon, authenticated;

drop trigger if exists archive_lab_wip_state on public.app_state;
create trigger archive_lab_wip_state
after update of storage_value or delete on public.app_state
for each row
when (old.storage_key in (
  'lab-wip-workorders',
  'lab-wip-daily-schedule',
  'lab-wip-subcontract-labs',
  'lab-wip-test-definitions'
))
execute function lab_wip_private.archive_lab_wip_state();

-- Capture the initial snapshot without updating any live records.
insert into lab_wip_private.state_backups (storage_key, source_updated_at, storage_value)
select storage_key, updated_at, storage_value from public.app_state
where storage_key in (
  'lab-wip-workorders',
  'lab-wip-daily-schedule',
  'lab-wip-subcontract-labs',
  'lab-wip-test-definitions'
)
on conflict (storage_key, source_updated_at) do nothing;
