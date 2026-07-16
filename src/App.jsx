import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { PEOPLE, RELATIONSHIPS } from './data/people.js'
import {
  buildEdges,
  buildAdjacency,
  bfsPath,
  collectAttributeIndex,
  personMatchesAttribute,
} from './data/graph.js'
import { supabase, fetchGraph, insertPerson, updatePerson, subscribeToGraph } from './data/supabase.js'
import { loadEditKeys, saveEditKey } from './data/editKeys.js'
import { useGraphEngine } from './graph/useGraphEngine.js'
import GraphCanvas from './graph/GraphCanvas.jsx'
import SearchBar from './ui/SearchBar.jsx'
import HoverCard from './ui/HoverCard.jsx'
import Legend from './ui/Legend.jsx'
import SeedPicker from './ui/SeedPicker.jsx'
import PathFinder from './ui/PathFinder.jsx'
import AddPerson from './ui/AddPerson.jsx'

function slugify(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

// Your map lives in localStorage — people you add (or a from-scratch map)
// survive a refresh. No account, no server; clearing browser data clears it.
// v2: attribute schema changed (faculty/primary/jc added, tuition/company gone).
const STORAGE_KEY = 'mindmapsg-v2'

function loadStored() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const data = JSON.parse(raw)
    if (!Array.isArray(data.people) || !Array.isArray(data.relationships)) return null
    return data
  } catch {
    return null
  }
}

export default function App() {
  const stored = useMemo(loadStored, [])
  const [people, setPeople] = useState(stored?.people ?? PEOPLE)
  const [relationships, setRelationships] = useState(stored?.relationships ?? RELATIONSHIPS)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ people, relationships }))
    } catch {
      // storage full or blocked — the app still works, it just won't persist
    }
  }, [people, relationships])

  // Once the user goes local ("start from scratch" / "restore demo"), the
  // shared map must stop overwriting their view until the next reload.
  const localOnlyRef = useRef(false)

  // With Supabase configured, the shared database is the source of truth:
  // everyone sees the same map, live. Without it, the localStorage copy stands.
  useEffect(() => {
    if (!supabase) return
    let cancelled = false
    const applyGraph = (graph) => {
      if (cancelled || localOnlyRef.current || graph.people.length === 0) return
      setPeople(graph.people)
      setRelationships(graph.relationships)
      // Visible nodes keep their own person reference — swap in the fresh one
      // so live edits (name, details) show up. Positions are never touched:
      // the map only moves in response to what THIS user did.
      const byId = new Map(graph.people.map((p) => [p.id, p]))
      for (const node of engine.nodesRef.current.values()) {
        const fresh = byId.get(node.id)
        if (fresh) node.person = fresh
      }
    }
    fetchGraph()
      .then(applyGraph)
      .catch((err) => {
        console.warn('Could not load the shared map, using the local copy', err)
      })
    const unsubscribe = subscribeToGraph(applyGraph)
    return () => {
      cancelled = true
      unsubscribe()
    }
    // engine is referentially stable except for seedId bumps; resubscribing on
    // those would churn the websocket for nothing
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const edges = useMemo(() => buildEdges(relationships), [relationships])
  const adjacency = useMemo(() => buildAdjacency(people, edges), [people, edges])
  const attributeIndex = useMemo(() => collectAttributeIndex(people), [people])
  const peopleById = useMemo(() => new Map(people.map((p) => [p.id, p])), [people])

  const engine = useGraphEngine(people, edges)
  const [hover, setHover] = useState(null)
  const [query, setQuery] = useState('')
  const [pathMode, setPathMode] = useState(false)
  const [picks, setPicks] = useState([null, null])
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState(false)
  const [editKeys, setEditKeys] = useState(loadEditKeys)
  const [pendingRevealId, setPendingRevealId] = useState(null)
  const controls = useRef(null)

  const visible = engine.visibleIds()

  // Search = clustering lens: matched *visible* people drift together.
  const clusterIds = useMemo(() => {
    if (!query.trim()) return null
    const ids = new Set()
    for (const id of visible) {
      if (personMatchesAttribute(peopleById.get(id), query)) ids.add(id)
    }
    return ids
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, visible.size, peopleById])

  useEffect(() => {
    engine.setClusterIds(clusterIds)
    // once the group has drifted together, frame it on screen
    if (clusterIds && clusterIds.size >= 2) {
      const timer = setTimeout(() => controls.current?.fit(clusterIds), 900)
      return () => clearTimeout(timer)
    }
  }, [clusterIds, engine])

  // Shortest path between the two picked people, over the FULL derived graph.
  const path = useMemo(() => {
    const [a, b] = picks
    if (!pathMode || !a || !b || a === b) return null
    const result = bfsPath(adjacency, a, b)
    if (!result) return null
    return {
      ...result,
      nodeSet: new Set(result.nodes),
      edgeIds: new Set(result.edges.map((e) => e.id)),
      order: new Map(result.edges.map((e, i) => [e.id, i])),
      startedAt: performance.now(),
    }
  }, [pathMode, picks, adjacency])

  // Reveal any hidden people along the found path, then pull the camera back
  // so the whole route is on screen.
  useEffect(() => {
    if (!path) return
    engine.revealChain(path.nodes)
    const timer = setTimeout(() => controls.current?.fit(), 700)
    return () => clearTimeout(timer)
  }, [path, engine])

  // After a person is added, drop them onto the map next to someone they know.
  useEffect(() => {
    if (!pendingRevealId || !peopleById.has(pendingRevealId)) return
    if (!engine.seedId) {
      engine.seed(pendingRevealId)
    } else {
      const anchor = (adjacency.get(pendingRevealId) ?? []).find(({ neighbor }) =>
        engine.visibleIds().has(neighbor),
      )?.neighbor
      engine.revealChain(anchor ? [anchor, pendingRevealId] : [pendingRevealId])
    }
    setPendingRevealId(null)
  }, [pendingRevealId, peopleById, adjacency, engine])

  const addPerson = useCallback(
    ({ name, tagline, attributes, connections }) => {
      let id = slugify(name)
      if (peopleById.has(id)) id = `${id}-${Date.now() % 10000}`
      const person = { id, name, tagline, avatarHue: Math.floor(Math.random() * 360), attributes }
      const newRels = connections.map((c) => ({ a: id, b: c.to, types: c.types, label: c.label }))
      setPeople((prev) => [...prev, person])
      setRelationships((prev) => [...prev, ...newRels])
      // The edit key is this browser's proof it added them — kept locally,
      // claimed in the DB, and required later to edit this person.
      const editKey = crypto.randomUUID()
      saveEditKey(id, editKey)
      setEditKeys((prev) => ({ ...prev, [id]: editKey }))
      if (supabase) {
        // Optimistic: they're already on the local map; the shared map catches up.
        insertPerson(person, newRels, editKey).catch((err) => {
          console.warn('Could not save to the shared map', err)
        })
      }
      setAdding(false)
      setPendingRevealId(id)
    },
    [peopleById],
  )

  // People this browser may edit: with the shared DB, those it holds edit
  // keys for; offline, the map is yours, so anyone.
  const editablePeople = useMemo(() => {
    const editable = supabase ? people.filter((p) => editKeys[p.id]) : people
    return [...editable].sort((a, b) => a.name.localeCompare(b.name))
  }, [people, editKeys])

  const editPerson = useCallback(
    (id, { name, tagline, attributes, connections }) => {
      const prev = peopleById.get(id)
      if (!prev) return
      const person = { ...prev, name, tagline, attributes }
      const newRels = connections.map((c) => ({ a: id, b: c.to, types: c.types, label: c.label }))
      setPeople((list) => list.map((p) => (p.id === id ? person : p)))
      // The edit replaces every line touching this person (the form was
      // prefilled with all of them, so "unchanged" means "kept").
      setRelationships((list) => [...list.filter((r) => r.a !== id && r.b !== id), ...newRels])
      if (supabase && editKeys[id]) {
        updatePerson(person, editKeys[id], newRels).catch((err) => {
          console.warn('Could not save the edit to the shared map', err)
        })
      }
      setEditing(false)
    },
    [peopleById, editKeys],
  )

  // Blank slate: wipe the dataset and start your own map with yourself.
  const startFromScratch = useCallback(() => {
    if (
      people !== PEOPLE &&
      people.length > 0 &&
      !window.confirm('Start a fresh map? Your current people and connections will be lost.')
    )
      return
    localOnlyRef.current = true
    setQuery('')
    setPicks([null, null])
    setPathMode(false)
    engine.reset()
    setPeople([])
    setRelationships([])
    setAdding(true)
  }, [engine, people])

  const restoreDemo = useCallback(() => {
    if (
      people.length > 0 &&
      !window.confirm('Replace your current map with the demo people? Your own map will be lost.')
    )
      return
    localOnlyRef.current = true
    setQuery('')
    setPicks([null, null])
    setPathMode(false)
    engine.reset()
    setPeople(PEOPLE)
    setRelationships(RELATIONSHIPS)
  }, [engine, people.length])

  const neighborsOf = useCallback(
    (id) => (adjacency.get(id) ?? []).map((entry) => entry.neighbor),
    [adjacency],
  )

  const onNodeClick = useCallback(
    (id) => {
      if (pathMode) {
        setPicks(([a, b]) => {
          if (!a) return [id, b]
          if (!b && id !== a) return [a, id]
          return [id, null] // start a fresh pair
        })
        return
      }
      engine.toggleExpand(id, neighborsOf(id))
      // follow the exploration: glide the camera to whoever was just expanded
      if (engine.expandedRef.current.has(id)) controls.current?.centerOn(id)
    },
    [pathMode, engine, neighborsOf],
  )

  const onPickChange = useCallback((slot, id) => {
    setPicks((prev) => {
      const next = [...prev]
      next[slot] = id
      return next
    })
  }, [])

  const togglePathMode = useCallback(() => {
    setPathMode((m) => {
      if (m) setPicks([null, null])
      return !m
    })
  }, [])

  const seeded = engine.seedId != null

  return (
    <div className="relative h-full w-full select-none">
      <GraphCanvas
        engine={engine}
        clusterIds={clusterIds}
        path={path}
        pathPickIds={picks.filter(Boolean)}
        onNodeClick={onNodeClick}
        onHoverChange={setHover}
        controlsRef={controls}
      />

      {!seeded && !adding && (
        <SeedPicker
          people={people}
          onPick={engine.seed}
          onScratch={startFromScratch}
          onRestoreDemo={restoreDemo}
          isDemo={people === PEOPLE}
        />
      )}

      {seeded && (
        <>
          <div className="pointer-events-none absolute inset-x-4 top-4 z-10 flex items-start justify-center sm:inset-x-0 sm:top-5">
            <SearchBar
              query={query}
              onQueryChange={setQuery}
              attributeIndex={attributeIndex}
              matchCount={clusterIds ? clusterIds.size : 0}
            />
          </div>

          {/* phones: bottom-right thumb reach; desktop: top-right */}
          <div className="pointer-events-none absolute bottom-4 right-4 z-10 sm:bottom-auto sm:right-5 sm:top-5">
            <PathFinder
              people={people}
              peopleById={peopleById}
              active={pathMode}
              picks={picks}
              path={path}
              onToggle={togglePathMode}
              onPickChange={onPickChange}
              onClear={() => setPicks([null, null])}
            />
          </div>

          <div className="pointer-events-none absolute bottom-5 left-5 z-10 hidden sm:block">
            <Legend />
          </div>

          <div className="pointer-events-none absolute left-4 top-[4.5rem] z-10 flex flex-col items-start gap-2 sm:left-5 sm:top-5">
            <div className="panel pointer-events-auto px-4 py-2 text-sm font-extrabold tracking-tight text-ink">
              MindMap<span className="text-primary-strong">SG</span>
            </div>
            <button
              onClick={() => setAdding(true)}
              className="pointer-events-auto rounded-xl bg-primary-strong px-4 py-2 text-xs font-bold text-white shadow-[var(--shadow)] transition-colors hover:bg-primary"
            >
              ＋ Add person
            </button>
            {editablePeople.length > 0 && (
              <button
                onClick={() => setEditing(true)}
                className="panel pointer-events-auto px-4 py-2 text-xs font-semibold text-muted transition-colors hover:text-ink"
              >
                ✎ Edit person
              </button>
            )}
            <button
              onClick={() => {
                setQuery('')
                setPicks([null, null])
                setPathMode(false)
                engine.reset()
              }}
              className="panel pointer-events-auto px-4 py-2 text-xs font-semibold text-muted transition-colors hover:text-ink"
            >
              ↺ Start over
            </button>
          </div>

          {/* zoom buttons + status: redundant on phones (pinch does it), and the corner belongs to the path finder there */}
          <div className="pointer-events-none absolute bottom-5 right-5 z-10 hidden flex-col items-end gap-2 sm:flex">
            <div className="panel pointer-events-auto flex flex-col overflow-hidden">
              <button
                onClick={() => controls.current?.zoomBy(1.5)}
                className="px-3.5 py-2 text-base font-bold text-ink transition-colors hover:bg-primary-soft"
                title="Zoom in"
              >
                ＋
              </button>
              <button
                onClick={() => controls.current?.zoomBy(1 / 1.5)}
                className="border-t border-line px-3.5 py-2 text-base font-bold text-ink transition-colors hover:bg-primary-soft"
                title="Zoom out"
              >
                −
              </button>
              <button
                onClick={() => controls.current?.fit()}
                className="border-t border-line px-3.5 py-2 text-xs font-bold text-ink transition-colors hover:bg-primary-soft"
                title="Fit everything on screen"
              >
                ⤢
              </button>
            </div>
            <div className="panel px-3 py-2 text-[11px] font-medium text-muted">
              {visible.size} of {people.length} people on the map · scroll to zoom · drag to pan
            </div>
          </div>
        </>
      )}

      {adding && (
        <AddPerson
          people={people}
          onAdd={addPerson}
          onClose={() => setAdding(false)}
          isFirst={people.length === 0}
        />
      )}

      {editing && (
        <AddPerson
          people={people}
          relationships={relationships}
          editPeople={editablePeople}
          onEdit={editPerson}
          onClose={() => setEditing(false)}
        />
      )}

      <HoverCard hover={hover} />
    </div>
  )
}
