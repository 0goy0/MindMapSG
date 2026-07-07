import { useMemo, useRef, useState, useCallback } from 'react'
import {
  forceSimulation,
  forceLink,
  forceManyBody,
  forceCollide,
  forceX,
  forceY,
} from 'd3-force'

// Pulls search-matched nodes toward their mutual centroid — this is what makes
// a cluster physically drift together instead of just being recolored.
function forceCluster(getIds) {
  let nodes = []
  function force(alpha) {
    const ids = getIds()
    if (!ids || ids.size < 2) return
    let cx = 0
    let cy = 0
    let count = 0
    for (const n of nodes) {
      if (ids.has(n.id)) {
        cx += n.x
        cy += n.y
        count++
      }
    }
    if (count < 2) return
    cx /= count
    cy /= count
    const k = alpha * 0.75
    for (const n of nodes) {
      if (ids.has(n.id)) {
        n.vx += (cx - n.x) * k
        n.vy += (cy - n.y) * k
      } else {
        // gently push outsiders away from the cluster centre so the group reads
        const dx = n.x - cx
        const dy = n.y - cy
        const dist = Math.hypot(dx, dy) || 1
        if (dist < 900) {
          const push = (alpha * 60) / dist
          n.vx += dx * push * 0.1
          n.vy += dy * push * 0.1
        }
      }
    }
  }
  force.initialize = (n) => {
    nodes = n
  }
  return force
}

// The world is deliberately huge — the viewport only ever shows a slice of it,
// and the user zooms/pans like a map. Distances are in world units, keyed by
// relationship type: closer relationships sit closer on the map.
const LINK_DISTANCE = {
  family: 260,
  friend: 320,
  hallmate: 320,
  teammate: 360,
  schoolmate: 420,
  colleague: 420,
}

const LINK_STRENGTH = {
  family: 0.7,
  friend: 0.55,
  hallmate: 0.55,
  teammate: 0.5,
  schoolmate: 0.45,
  colleague: 0.45,
}

export function useGraphEngine(people, edges) {
  const peopleById = useMemo(() => new Map(people.map((p) => [p.id, p])), [people])

  const nodesRef = useRef(new Map()) // id -> sim node (visible)
  const exitingRef = useRef([]) // nodes animating out
  const linksRef = useRef([]) // sim links between visible nodes
  const clusterIdsRef = useRef(null)
  const simRef = useRef(null)

  // Bumped whenever the visible set changes, so UI (pickers, counters) re-renders.
  const [, setVersion] = useState(0)
  const [seedId, setSeedId] = useState(null)
  const expandedRef = useRef(new Set())

  // Freeze every node where it stands. The map only ever moves for a reason:
  // new nodes fanning out, grouping, or the user dragging someone.
  const pinAll = useCallback(() => {
    for (const n of nodesRef.current.values()) {
      n.fx = n.x
      n.fy = n.y
    }
  }, [])

  const unpinAll = useCallback(() => {
    for (const n of nodesRef.current.values()) {
      n.fx = null
      n.fy = null
    }
  }, [])

  const getSim = useCallback(() => {
    if (!simRef.current) {
      simRef.current = forceSimulation([])
        .force('charge', forceManyBody().strength(-1600).distanceMax(2200))
        .force('collide', forceCollide().radius(110).strength(0.95))
        .force('x', forceX(0).strength(0.012))
        .force('y', forceY(0).strength(0.012))
        .force('cluster', forceCluster(() => clusterIdsRef.current))
        // settle quickly and come to a complete stop — no perpetual drift
        .velocityDecay(0.45)
        .alphaDecay(0.035)
      // once settled, lock everything in place so clicks never nudge the map
      simRef.current.on('end', pinAll)
    }
    return simRef.current
  }, [pinAll])

  const syncSim = useCallback(() => {
    const sim = getSim()
    const nodes = [...nodesRef.current.values()]
    const visible = nodesRef.current
    linksRef.current = edges
      .filter((e) => visible.has(e.source) && visible.has(e.target))
      .map((e) => ({ ...e }))
    sim.nodes(nodes)
    sim.force(
      'link',
      forceLink(linksRef.current)
        .id((d) => d.id)
        // a pair can be linked several ways; the closest relationship wins
        .distance((l) => Math.min(...l.types.map((t) => LINK_DISTANCE[t] ?? 360)))
        .strength((l) => Math.max(...l.types.map((t) => LINK_STRENGTH[t] ?? 0.5))),
    )
    sim.alpha(0.9).restart()
    setVersion((v) => v + 1)
  }, [edges, getSim])

  const addNode = useCallback(
    (id, parentId) => {
      const person = peopleById.get(id)
      const parent = parentId ? nodesRef.current.get(parentId) : null
      const angle = Math.random() * Math.PI * 2
      const node = {
        id,
        person,
        parentId: parentId ?? null,
        // spawn on top of the parent so the force sim visibly pushes it outward
        x: parent ? parent.x + Math.cos(angle) * 6 : 0,
        y: parent ? parent.y + Math.sin(angle) * 6 : 0,
        vx: 0,
        vy: 0,
        enterAt: performance.now(),
      }
      nodesRef.current.set(id, node)
      return node
    },
    [peopleById],
  )

  const seed = useCallback(
    (id) => {
      nodesRef.current.clear()
      exitingRef.current = []
      expandedRef.current = new Set()
      addNode(id, null)
      setSeedId(id)
      syncSim()
    },
    [addNode, syncSim],
  )

  const expand = useCallback(
    (id, neighborIds) => {
      expandedRef.current.add(id)
      let stagger = 0
      for (const nid of neighborIds) {
        if (!nodesRef.current.has(nid)) {
          const node = addNode(nid, id)
          node.enterAt = performance.now() + stagger
          stagger += 45
        }
      }
      syncSim()
    },
    [addNode, syncSim],
  )

  // Collapse a branch: remove every node whose reveal-chain roots at `id`,
  // unless that node still has a visible edge to a *different* expanded person
  // (then it has an independent reason to stay).
  const collapse = useCallback(
    (id) => {
      expandedRef.current.delete(id)
      const childrenOf = new Map()
      for (const n of nodesRef.current.values()) {
        if (n.parentId) {
          if (!childrenOf.has(n.parentId)) childrenOf.set(n.parentId, [])
          childrenOf.get(n.parentId).push(n.id)
        }
      }
      const toRemove = new Set()
      const stack = [...(childrenOf.get(id) ?? [])]
      while (stack.length > 0) {
        const nid = stack.pop()
        if (toRemove.has(nid) || nid === seedId) continue
        if (expandedRef.current.has(nid)) continue // user opened this one directly
        toRemove.add(nid)
        for (const child of childrenOf.get(nid) ?? []) stack.push(child)
      }
      const now = performance.now()
      const anchor = nodesRef.current.get(id)
      for (const nid of toRemove) {
        const node = nodesRef.current.get(nid)
        nodesRef.current.delete(nid)
        exitingRef.current.push({
          ...node,
          exitAt: now,
          exitTo: anchor ? { x: anchor.x, y: anchor.y } : { x: node.x, y: node.y },
        })
      }
      syncSim()
    },
    [seedId, syncSim],
  )

  const toggleExpand = useCallback(
    (id, neighborIds) => {
      if (expandedRef.current.has(id)) collapse(id)
      else expand(id, neighborIds)
    },
    [collapse, expand],
  )

  // Reveal a chain of people (used by path finding) without marking them expanded.
  const revealChain = useCallback(
    (ids) => {
      let prev = null
      let stagger = 0
      let added = false
      for (const id of ids) {
        if (!nodesRef.current.has(id)) {
          const node = addNode(id, prev)
          node.enterAt = performance.now() + stagger
          stagger += 120
          added = true
        }
        prev = id
      }
      if (added) syncSim()
    },
    [addNode, syncSim],
  )

  const setClusterIds = useCallback(
    (ids) => {
      const prev = clusterIdsRef.current
      const unchanged =
        (!ids && !prev) ||
        (ids && prev && ids.size === prev.size && [...ids].every((i) => prev.has(i)))
      if (unchanged) return
      clusterIdsRef.current = ids
      // grouping (or clearing it) is the one thing allowed to move the whole
      // map — unpin, let the forces do their work, and the 'end' handler
      // re-freezes everything afterwards
      unpinAll()
      getSim().alpha(0.9).restart()
    },
    [getSim, unpinAll],
  )

  const reset = useCallback(() => {
    nodesRef.current.clear()
    exitingRef.current = []
    expandedRef.current = new Set()
    linksRef.current = []
    setSeedId(null)
    getSim().nodes([]).stop()
    setVersion((v) => v + 1)
  }, [getSim])

  // The engine object must be referentially stable across renders — consumers
  // hold it in effect dependency arrays, and a fresh object every render would
  // re-fire those effects (and reheat the sim) on every hover/state change.
  return useMemo(
    () => ({
      nodesRef,
      exitingRef,
      linksRef,
      simRef,
      getSim,
      expandedRef,
      seedId,
      seed,
      toggleExpand,
      revealChain,
      setClusterIds,
      reset,
      visibleIds: () => new Set(nodesRef.current.keys()),
    }),
    [getSim, seedId, seed, toggleExpand, revealChain, setClusterIds, reset],
  )
}
