-- Editing support — run this once in the Supabase SQL editor (existing DBs).
-- Fresh installs get all of this from schema.sql already.
--
-- Model: when the app adds a person it also stores a random "edit key" for
-- them (kept in the adder's browser). Edits go through the edit_person()
-- function, which only acts if the caller presents the matching key — so you
-- can fix people YOU added, and nobody can touch anyone else's.

create table if not exists edit_secrets (
  person_id text primary key references people (id) on delete cascade,
  secret uuid not null
);

alter table edit_secrets enable row level security;

-- Insert-only: a key is claimed once, at add time. No select/update/delete
-- policies means keys can never be read back or changed through the API.
create policy "claim key at add time" on edit_secrets for insert with check (true);

-- Claim every existing person now so nobody can hijack the seeded people.
-- (Their keys live only in the database — retrievable from the dashboard.)
insert into edit_secrets (person_id, secret)
select id, gen_random_uuid() from people
on conflict (person_id) do nothing;

-- The only write path for edits. Replaces the person's details and ALL of
-- their connections with what's passed in (the app prefills existing ones,
-- so keeping a connection means leaving it in the list).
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
