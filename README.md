# MindMapSG

Singapore as one living web of **people**. People are the only nodes, and every line is a real relationship — how two people actually know each other (family, friend, hallmate, teammate, schoolmate, colleague). Sharing an attribute (same school, same hall) never draws a line by itself; attributes are personal details used for filtering and grouping.

```bash
npm install
npm run dev
```

## How it works

- **Seed** — pick a starting person; they appear alone on the canvas.
- **Click to expand** — reveals the people they actually know; new nodes grow out of the parent. Re-click to collapse the branch.
- **Search = grouping lens** — typing "NTU" / "Hall 4" / "Running" pulls every visible person with that attribute into a glowing group while others fade. It never adds nodes or lines.
- **Edge colors** — each relationship type (family, friend, hallmate, CCA/team, schoolmate, colleague) has its own color; each line carries its own label ("Cousins", "Hall 4 neighbours").
- **Hover** — info card with a person's headline details.
- **⚡ Connection mode** — pick two people; the shortest path through real relationships lights up hop-by-hop.
- **＋ Add person** — name them, then say who they know and how (that's what draws the lines). A single connection can carry several types at once (friend *and* hallmate *and* schoolmate); their own details are optional and only power grouping.
- **Start from scratch** — wipe the demo and build your own map beginning with yourself; the demo people can be restored anytime.
- **Saved locally** — without Supabase configured, your map (added people, scratch maps) persists in `localStorage` across refreshes. No account needed.
- **Shared map (optional)** — with Supabase configured, everyone loads the same map from Postgres and anyone can add people to it. See below.
- **Map camera** — smooth eased zoom (trackpad scroll/pinch or the ＋/−/⤢ buttons), camera follows expansions, auto-frames found paths and active groups.

## Architecture

- `src/data/people.js` — flat list of ~28 mock profiles plus the `RELATIONSHIPS` list (who knows who, and how).
- `src/data/graph.js` — `buildEdges(relationships)` turns relationships into edges, plus BFS path finding and the attribute search index. Swap `PEOPLE`/`RELATIONSHIPS` for an API response later and everything downstream keeps working.
- `src/graph/` — d3-force simulation (`useGraphEngine.js`, incl. custom cluster force), Canvas 2D renderer (`render.js`), and interaction layer (`GraphCanvas.jsx`: pan/zoom/drag/hover/click).
- `src/ui/` — React/Tailwind chrome: search bar, hover card, legend, seed picker, path finder.
- `src/data/supabase.js` — optional Supabase layer: loads the shared graph on start, saves newly added people. When unconfigured the app is fully offline (demo data + localStorage).

## Shared database (Supabase)

1. Create a free project at [supabase.com](https://supabase.com).
2. In the SQL editor, run `supabase/schema.sql` (tables + row-level security: anyone can read and add, nobody can edit or delete from the client). Optionally run `supabase/seed.sql` to start with the demo people.
3. Copy `.env.example` to `.env.local` and fill in the project URL and anon key (Project Settings → API), then restart `npm run dev`.

Two tables mirror the data model: `people` (id, name, tagline, avatar_hue, attributes jsonb) and `relationships` (a, b, types text[], label). "Start from scratch" / "restore demo" only change your local view — they never touch the database.

**Editing**: adding a person claims a random *edit key* for them (stored in your browser + insert-only in the DB), and the ✎ Edit person button lets you fix the details/connections of people you added — verified server-side by the `edit_person()` function, so nobody can touch entries that aren't theirs. If your database predates this, run `supabase/migrate-editing.sql` once in the SQL editor.
