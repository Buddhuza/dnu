-- Persistent, publicly readable editions. Only active editors can create an archive;
-- only the owner can unlock and revise one. Direct table writes are forbidden.
create table if not exists public.dnu_archives (
  edition_date date primary key,
  snapshot jsonb not null,
  locked boolean not null default true,
  revision bigint not null default 1,
  archived_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.dnu_archives enable row level security;
revoke all on public.dnu_archives from anon, authenticated;
grant select on public.dnu_archives to anon, authenticated;
grant all on public.dnu_archives to service_role;
drop policy if exists "Anyone can read archived editions" on public.dnu_archives;
create policy "Anyone can read archived editions" on public.dnu_archives for select to anon, authenticated using (true);

create or replace function public.save_dnu_archive(p_date date, p_snapshot jsonb, p_expected_revision bigint default null)
returns bigint language plpgsql security definer set search_path = public, pg_temp as $$
declare editor_role text; next_revision bigint;
begin
  select role into editor_role from public.dnu_editors where user_id = auth.uid() and active = true;
  if auth.role() <> 'authenticated' or editor_role is null then
    raise exception 'Only an active editor may save an edition' using errcode = '42501';
  end if;
  if p_date is null or jsonb_typeof(p_snapshot) <> 'object'
    or jsonb_typeof(p_snapshot -> 'edition') <> 'object'
    or jsonb_typeof(p_snapshot -> 'settings') <> 'object'
    or jsonb_typeof(p_snapshot -> 'excluded_story_ids') <> 'array' then
    raise exception 'Invalid archived edition';
  end if;
  if p_expected_revision is null then
    insert into public.dnu_archives (edition_date, snapshot) values (p_date, p_snapshot)
      on conflict do nothing returning revision into next_revision;
  elsif editor_role = 'owner' then
    update public.dnu_archives set snapshot = p_snapshot, locked = true,
      revision = revision + 1, updated_at = now()
      where edition_date = p_date and revision = p_expected_revision and locked = false
      returning revision into next_revision;
  end if;
  if next_revision is null then
    raise exception 'This edition is already archived or changed. Reload it before saving.' using errcode = '23505';
  end if;
  return next_revision;
end;
$$;
revoke all on function public.save_dnu_archive(date,jsonb,bigint) from public;
grant execute on function public.save_dnu_archive(date,jsonb,bigint) to authenticated;

create or replace function public.unlock_dnu_archive(p_date date)
returns bigint language plpgsql security definer set search_path = public, pg_temp as $$
declare next_revision bigint;
begin
  if auth.role() <> 'authenticated' or not exists (
    select 1 from public.dnu_editors where user_id = auth.uid() and active = true and role = 'owner'
  ) then raise exception 'Only the owner may unlock an archived edition' using errcode = '42501'; end if;
  update public.dnu_archives set locked = false, revision = revision + 1, updated_at = now()
    where edition_date = p_date returning revision into next_revision;
  if next_revision is null then raise exception 'Edition not found'; end if;
  return next_revision;
end;
$$;
revoke all on function public.unlock_dnu_archive(date) from public;
grant execute on function public.unlock_dnu_archive(date) to authenticated;
