import { REL_TYPES } from '../data/graph.js'

export default function PathFinder({
  people,
  active,
  picks,
  path,
  onToggle,
  onPickChange,
  onClear,
  peopleById,
}) {
  return (
    // column-reverse on phones: the panel opens upward from the bottom corner
    <div className="pointer-events-auto flex w-72 flex-col-reverse gap-2 sm:flex-col">
      <button
        onClick={onToggle}
        className={`panel w-full px-4 py-2.5 text-sm font-bold transition-colors ${
          active
            ? '!border-accent bg-[color-mix(in_srgb,oklch(0.42_0.11_320)_8%,white)] text-accent'
            : 'text-ink hover:bg-surface'
        }`}
      >
        {active ? '✕ Exit connection mode' : 'How are two people connected?'}
      </button>

      {active && (
        <div className="panel rise-in max-h-[60vh] overflow-y-auto p-4">
          <div className="text-xs leading-relaxed text-muted">
            Click two people on the map, or pick them here:
          </div>
          <div className="mt-3 space-y-2">
            {[0, 1].map((i) => (
              <select
                key={i}
                value={picks[i] ?? ''}
                onChange={(e) => onPickChange(i, e.target.value || null)}
                className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-base text-ink outline-none focus:border-accent sm:text-sm"
              >
                <option value="">{i === 0 ? 'From…' : 'To…'}</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            ))}
          </div>

          {path && (
            <div className="mt-4">
              <div className="mb-2 text-[10px] font-bold uppercase tracking-widest text-accent">
                {path.edges.length} {path.edges.length === 1 ? 'hop' : 'hops'} apart
              </div>
              <ol className="space-y-1.5">
                {path.nodes.map((id, i) => (
                  <li key={id} className="text-sm">
                    <span className="font-semibold text-ink">{peopleById.get(id).name}</span>
                    {i < path.edges.length && (
                      <div className="ml-2 flex items-center gap-1.5 text-xs text-muted">
                        <span>↓</span>
                        <span
                          className="rounded-full px-2 py-px text-[10px] font-bold"
                          style={{
                            color: REL_TYPES[path.edges[i].type].color,
                            backgroundColor: `color-mix(in srgb, ${REL_TYPES[path.edges[i].type].color} 10%, white)`,
                          }}
                        >
                          {path.edges[i].label}
                        </span>
                      </div>
                    )}
                  </li>
                ))}
              </ol>
              <button
                onClick={onClear}
                className="mt-3 w-full rounded-lg border border-line py-1.5 text-xs font-semibold text-muted transition-colors hover:bg-surface hover:text-ink"
              >
                Clear path
              </button>
            </div>
          )}
          {!path && picks.filter(Boolean).length === 2 && (
            <div className="mt-3 text-xs font-semibold text-[oklch(0.55_0.19_20)]">
              No connection found between these two.
            </div>
          )}
        </div>
      )}
    </div>
  )
}
