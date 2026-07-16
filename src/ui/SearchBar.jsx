import { useMemo, useRef, useState } from 'react'
import { CATEGORIES } from '../data/graph.js'

export default function SearchBar({ query, onQueryChange, attributeIndex, matchCount }) {
  const [focused, setFocused] = useState(false)
  const inputRef = useRef(null)

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    return attributeIndex
      .filter((a) => a.value.toLowerCase().includes(q) && a.value.toLowerCase() !== q)
      .slice(0, 6)
  }, [query, attributeIndex])

  const active = query.trim().length > 0

  return (
    <div className="pointer-events-auto w-full max-w-96">
      <div
        className={`panel flex items-center gap-2 px-4 py-2.5 transition-colors ${
          active ? '!border-primary' : ''
        }`}
      >
        <svg className="h-4 w-4 shrink-0 text-muted" fill="none" viewBox="0 0 24 24" strokeWidth="2" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z" />
        </svg>
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 150)}
          placeholder='Group people by anything — "NTU", "Hall 4", "Running"…'
          className="w-full bg-transparent text-base text-ink placeholder:text-muted outline-none sm:text-sm"
        />
        {active && (
          <button
            onClick={() => {
              onQueryChange('')
              inputRef.current?.focus()
            }}
            className="rounded-full px-1.5 text-muted hover:text-ink"
            aria-label="Clear search"
          >
            ✕
          </button>
        )}
      </div>

      {active && (
        <div className="mt-2 flex items-center gap-2 px-1 text-xs font-semibold text-primary-strong">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-primary-strong" />
          {matchCount >= 2
            ? `Grouping ${matchCount} people who share “${query.trim()}”`
            : matchCount === 1
              ? 'Only 1 visible person matches — expand more of the map'
              : 'No visible people match — expand more of the map'}
        </div>
      )}

      {focused && suggestions.length > 0 && (
        <div className="panel rise-in mt-2 overflow-hidden">
          {suggestions.map((s) => (
            <button
              key={`${s.category}:${s.value}`}
              onMouseDown={(e) => {
                e.preventDefault()
                onQueryChange(s.value)
              }}
              className="flex w-full items-center justify-between px-4 py-2 text-left text-sm text-ink hover:bg-primary-soft"
            >
              <span className="font-medium">{s.value}</span>
              <span
                className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide"
                style={{
                  color: CATEGORIES[s.category].color,
                  backgroundColor: `color-mix(in srgb, ${CATEGORIES[s.category].color} 10%, white)`,
                }}
              >
                {CATEGORIES[s.category].label}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
