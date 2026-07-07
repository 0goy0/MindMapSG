import { REL_TYPES } from '../data/graph.js'

export default function Legend() {
  return (
    <div className="panel pointer-events-auto px-4 py-3">
      <div className="mb-2 text-[10px] font-bold uppercase tracking-widest text-muted">
        How people know each other
      </div>
      <div className="grid grid-cols-2 gap-x-5 gap-y-1.5">
        {Object.entries(REL_TYPES).map(([key, c]) => (
          <div key={key} className="flex items-center gap-2">
            <span className="h-[3px] w-5 rounded-full" style={{ backgroundColor: c.color }} />
            <span className="text-xs font-medium text-ink">{c.label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
