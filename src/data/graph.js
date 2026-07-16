// Graph layer.
// Edges come ONLY from explicit relationships ("how you know someone") —
// sharing an attribute never connects two people. Attributes power the
// filter/grouping search and the hover card instead.

// A person's own details — used for hover chips, search grouping, and the
// add-person form. Never rendered as edges. Colors are mid-tone OKLCH tuned
// to read on the white canvas.
export const CATEGORIES = {
  school: { label: 'School', color: 'oklch(0.55 0.14 250)' },
  faculty: { label: 'Faculty', color: 'oklch(0.6 0.14 70)' },
  hall: { label: 'Hall', color: 'oklch(0.5 0.17 310)' },
  cca: { label: 'CCA / Club', color: 'oklch(0.55 0.11 175)' },
  hobbies: { label: 'Hobby', color: 'oklch(0.58 0.18 0)' },
  primary: { label: 'Primary school', color: 'oklch(0.54 0.13 145)' },
  jc: { label: 'JC', color: 'oklch(0.52 0.12 210)' },
}

// How two people can know each other — this is what edges are made of.
export const REL_TYPES = {
  family: { label: 'Family', color: 'oklch(0.55 0.19 20)' },
  friend: { label: 'Friend', color: 'oklch(0.66 0.15 70)' },
  hallmate: { label: 'Hallmate', color: 'oklch(0.5 0.17 310)' },
  teammate: { label: 'CCA / Team', color: 'oklch(0.55 0.11 175)' },
  schoolmate: { label: 'Schoolmate', color: 'oklch(0.55 0.14 250)' },
  colleague: { label: 'Colleague', color: 'oklch(0.54 0.13 145)' },
}

// Turn the authored relationship list into edge objects. One edge per pair —
// a pair can know each other in several ways at once (friend AND hallmate AND
// classmate), so an edge carries every type; the first type drives its color.
export function buildEdges(relationships) {
  const byPair = new Map()
  for (const rel of relationships) {
    const key = [rel.a, rel.b].sort().join('~')
    const types = rel.types ?? [rel.type]
    let edge = byPair.get(key)
    if (!edge) {
      edge = { id: key, source: rel.a, target: rel.b, types: [], labels: [] }
      byPair.set(key, edge)
    }
    for (const t of types) {
      if (REL_TYPES[t] && !edge.types.includes(t)) edge.types.push(t)
    }
    if (rel.label) edge.labels.push(rel.label)
  }
  return [...byPair.values()].map(({ labels, ...edge }) => ({
    ...edge,
    type: edge.types[0] ?? 'friend',
    label:
      labels[0] ??
      (edge.types.length > 0
        ? edge.types.map((t) => REL_TYPES[t].label).join(' · ')
        : 'Knows'),
  }))
}

export function buildAdjacency(people, edges) {
  const adj = new Map(people.map((p) => [p.id, []]))
  for (const edge of edges) {
    adj.get(edge.source)?.push({ neighbor: edge.target, edge })
    adj.get(edge.target)?.push({ neighbor: edge.source, edge })
  }
  return adj
}

// Shortest path between two people over the relationship graph.
// Returns { nodes: [personId...], edges: [edge per hop] } or null.
export function bfsPath(adjacency, startId, endId) {
  if (startId === endId) return { nodes: [startId], edges: [] }
  const prev = new Map([[startId, null]])
  const queue = [startId]
  while (queue.length > 0) {
    const current = queue.shift()
    for (const { neighbor, edge } of adjacency.get(current) ?? []) {
      if (prev.has(neighbor)) continue
      prev.set(neighbor, { from: current, edge })
      if (neighbor === endId) {
        const nodes = [endId]
        const edges = []
        let step = prev.get(endId)
        while (step) {
          edges.unshift(step.edge)
          nodes.unshift(step.from)
          step = prev.get(step.from)
        }
        return { nodes, edges }
      }
      queue.push(neighbor)
    }
  }
  return null
}

function attributeValues(person, category) {
  const v = person.attributes[category]
  if (v == null) return []
  return Array.isArray(v) ? v : [v]
}

// Every distinct attribute value with its category — powers search suggestions.
export function collectAttributeIndex(people) {
  const index = new Map() // category:value -> { value, category, count }
  for (const person of people) {
    for (const category of Object.keys(CATEGORIES)) {
      for (const value of attributeValues(person, category)) {
        const key = `${category}:${value}`
        const entry = index.get(key)
        if (entry) entry.count += 1
        else index.set(key, { value, category, count: 1 })
      }
    }
  }
  return [...index.values()].sort((a, b) => b.count - a.count)
}

export function personMatchesAttribute(person, query) {
  const q = query.trim().toLowerCase()
  if (!q) return false
  for (const category of Object.keys(CATEGORIES)) {
    for (const value of attributeValues(person, category)) {
      if (value.toLowerCase().includes(q)) return true
    }
  }
  return false
}
