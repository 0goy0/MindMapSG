import { CATEGORIES } from '../data/graph.js'

function chips(person) {
  const out = []
  for (const category of Object.keys(CATEGORIES)) {
    const v = person.attributes[category]
    const values = v == null ? [] : Array.isArray(v) ? v : [v]
    for (const value of values) out.push({ category, value })
  }
  return out.slice(0, 8)
}

export default function HoverCard({ hover }) {
  if (!hover) return null
  const { person, x, y } = hover
  return (
    <div
      className="panel rise-in pointer-events-none absolute z-20 w-64 p-4 !shadow-[var(--shadow-lg)]"
      style={{
        left: Math.max(8, Math.min(x + 22, window.innerWidth - 280)),
        top: Math.max(8, Math.min(y + 22, window.innerHeight - 220)),
      }}
    >
      <div className="flex items-center gap-3">
        <div
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
          style={{ background: `hsl(${person.avatarHue}, 58%, 54%)` }}
        >
          {person.name
            .split(' ')
            .slice(0, 2)
            .map((p) => p[0])
            .join('')}
        </div>
        <div className="min-w-0">
          <div className="truncate text-sm font-bold text-ink">{person.name}</div>
          <div className="truncate text-xs text-muted">{person.tagline}</div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {chips(person).map((c) => (
          <span
            key={`${c.category}:${c.value}`}
            className="rounded-full px-2 py-0.5 text-[10px] font-bold"
            style={{
              color: c.category ? CATEGORIES[c.category].color : undefined,
              backgroundColor: `color-mix(in srgb, ${CATEGORIES[c.category].color} 10%, white)`,
              border: `1px solid color-mix(in srgb, ${CATEGORIES[c.category].color} 35%, white)`,
            }}
          >
            {c.value}
          </span>
        ))}
      </div>
      <div className="mt-3 text-[10px] font-semibold uppercase tracking-widest text-muted">
        Click to see who they know
      </div>
    </div>
  )
}
