-- MindMapSG schema — paste into the Supabase SQL editor (or run via supabase db push).
--
-- Two tables mirror the app's data model exactly: people are the only nodes,
-- relationships are the only edges. A person's attributes (school, hall, cca,
-- hobbies, faculty, primary, jc — all lists) live in a jsonb column because the
-- app always loads the whole graph and filters client-side; there's nothing to
-- gain from normalizing them into their own table yet.

create table if not exists people (
  id text primary key, -- slug, e.g. 'brennen' (the app generates these)
  name text not null,
  tagline text not null default '',
  avatar_hue int not null default 0 check (avatar_hue between 0 and 359),
  attributes jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists relationships (
  id bigint generated always as identity primary key,
  a text not null references people (id) on delete cascade,
  b text not null references people (id) on delete cascade,
  types text[] not null default '{friend}',
  label text not null default '',
  created_at timestamptz not null default now(),
  check (a <> b)
);

create index if not exists relationships_a_idx on relationships (a);
create index if not exists relationships_b_idx on relationships (b);

-- The map is communal: anyone with the app (anon key) can read the whole graph
-- and add themselves + their connections. No update/delete from the client, so
-- nobody can vandalize existing people. Do edits/removals in the dashboard.
alter table people enable row level security;
alter table relationships enable row level security;

create policy "public read people" on people for select using (true);
create policy "public add people" on people for insert with check (true);
create policy "public read relationships" on relationships for select using (true);
create policy "public add relationships" on relationships for insert with check (true);

-- Editing: when the app adds a person it also claims a random "edit key"
-- (kept in the adder's browser). Edits go through edit_person(), which only
-- acts when the caller presents the matching key — you can fix people YOU
-- added, nobody can touch anyone else's. See supabase/migrate-editing.sql
-- for the migration version (existing DBs, incl. backfilling seeded people).

create table if not exists edit_secrets (
  person_id text primary key references people (id) on delete cascade,
  secret uuid not null
);

alter table edit_secrets enable row level security;

-- Insert-only: no select/update/delete policies, so keys can never be read
-- back or changed through the API.
create policy "claim key at add time" on edit_secrets for insert with check (true);

create or replace function edit_person(
  p_id text,
  p_secret uuid,
  p_name text,
  p_tagline text,
  p_attributes jsonb,
  p_connections jsonb -- [{ "b": person-id, "types": ["friend"], "label": "" }]
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from edit_secrets where person_id = p_id and secret = p_secret
  ) then
    raise exception 'wrong edit key for %', p_id;
  end if;

  update people
  set name = p_name, tagline = p_tagline, attributes = p_attributes
  where id = p_id;

  delete from relationships where a = p_id or b = p_id;

  insert into relationships (a, b, types, label)
  select p_id, c.b, c.types, coalesce(c.label, '')
  from jsonb_to_recordset(p_connections) as c(b text, types text[], label text)
  where c.b <> p_id
    and exists (select 1 from people where id = c.b);
end;
$$;

grant execute on function edit_person(text, uuid, text, text, jsonb, jsonb) to anon;

-- Realtime: publish graph changes so every open browser sees new people and
-- connections live. Events respect RLS (anon only hears readable rows).
alter publication supabase_realtime add table people;
alter publication supabase_realtime add table relationships;
