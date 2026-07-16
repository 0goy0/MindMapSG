import { useMemo, useState } from 'react'

export default function SeedPicker({ people, onPick, onScratch, onRestoreDemo, isDemo }) {
  const [q, setQ] = useState('')
  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase()
    if (!query) return people.slice(0, 8)
    return people.filter((p) => p.name.toLowerCase().includes(query)).slice(0, 8)
  }, [q, people])

  if (people.length === 0) {
    return (
      <div className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-[oklch(0.975_0.006_85_/_0.6)]">
        <div className="panel rise-in w-[26rem] max-w-[calc(100vw-2rem)] p-8 text-center !shadow-[var(--shadow-lg)]">
          <h1 className="text-3xl font-extrabold tracking-tight text-ink">
            MindMap<span className="text-primary-strong">SG</span>
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Your map is empty. Add yourself to begin — everyone you know branches out from there.
          </p>
          <button
            onClick={onScratch}
            className="mt-6 w-full rounded-xl bg-primary-strong py-2.5 text-sm font-bold text-white transition-colors hover:bg-primary"
          >
            Add the first person
          </button>
          <button
            onClick={onRestoreDemo}
            className="mt-3 text-xs font-semibold text-muted hover:text-ink"
          >
            …or bring back the demo people
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-[oklch(0.975_0.006_85_/_0.6)]">
      <div className="panel rise-in max-h-[92vh] w-[26rem] max-w-[calc(100vw-2rem)] overflow-y-auto p-6 !shadow-[var(--shadow-lg)] sm:p-8">
        <h1 className="text-center text-3xl font-extrabold tracking-tight text-ink">
          MindMap<span className="text-primary-strong">SG</span>
        </h1>
        <p className="mt-2 text-center text-sm leading-relaxed text-muted">
          Who you know, mapped.
          <br />
          Pick someone to start from, then follow the lines.
        </p>

        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search for a person…"
          className="mt-6 w-full rounded-xl border border-line bg-surface px-4 py-2.5 text-base text-ink placeholder:text-muted outline-none transition-colors focus:border-primary sm:text-sm"
        />

        <div className="mt-3 max-h-64 space-y-0.5 overflow-y-auto pr-1">
          {filtered.map((p) => (
            <button
              key={p.id}
              onClick={() => onPick(p.id)}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-primary-soft"
            >
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                style={{ background: `hsl(${p.avatarHue}, 58%, 54%)` }}
              >
                {p.name
                  .split(' ')
                  .slice(0, 2)
                  .map((s) => s[0])
                  .join('')}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-ink">{p.name}</span>
                <span className="block truncate text-xs text-muted">{p.tagline}</span>
              </span>
            </button>
          ))}
        </div>

        <button
          onClick={() => onPick(people[Math.floor(Math.random() * people.length)].id)}
          className="mt-4 w-full rounded-xl bg-primary-strong py-2.5 text-sm font-bold text-white transition-colors hover:bg-primary"
        >
          Surprise me
        </button>

        <div className="mt-4 flex items-center justify-center gap-4 border-t border-line pt-4 text-xs font-semibold">
          <button onClick={onScratch} className="text-muted transition-colors hover:text-ink">
            Start my own map from scratch
          </button>
          {!isDemo && (
            <button onClick={onRestoreDemo} className="text-muted transition-colors hover:text-ink">
              Restore demo
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
