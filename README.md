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
- **Saved locally** — your map (added people, scratch maps) persists in `localStorage` across refreshes. No account or server yet.
- **Map camera** — smooth eased zoom (trackpad scroll/pinch or the ＋/−/⤢ buttons), camera follows expansions, auto-frames found paths and active groups.

## Architecture

- `src/data/people.js` — flat list of ~28 mock profiles plus the `RELATIONSHIPS` list (who knows who, and how).
- `src/data/graph.js` — `buildEdges(relationships)` turns relationships into edges, plus BFS path finding and the attribute search index. Swap `PEOPLE`/`RELATIONSHIPS` for an API response later and everything downstream keeps working.
- `src/graph/` — d3-force simulation (`useGraphEngine.js`, incl. custom cluster force), Canvas 2D renderer (`render.js`), and interaction layer (`GraphCanvas.jsx`: pan/zoom/drag/hover/click).
- `src/ui/` — React/Tailwind chrome: search bar, hover card, legend, seed picker, path finder.

v1 is intentionally frontend-only: no auth, no persistence, desktop-first.
