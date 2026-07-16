-- Realtime sync — run once in the Supabase SQL editor (existing DBs).
-- Publishes change events for the graph tables so every open browser hears
-- about new people/connections the moment they land. Events respect RLS, so
-- anon clients only hear about rows they could already read.
alter publication supabase_realtime add table people;
alter publication supabase_realtime add table relationships;
