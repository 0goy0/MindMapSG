import { useMemo, useState } from 'react'
import { CATEGORIES, REL_TYPES } from '../data/graph.js'

// Every field is comma-separated — people can have more than one of anything.
const DETAIL_FIELDS = [
  { key: 'school', label: 'School / University', placeholder: 'e.g. NTU' },
  { key: 'faculty', label: 'Faculty / Course', placeholder: 'e.g. CCDS, Business' },
  { key: 'hall', label: 'Hall of residence', placeholder: 'e.g. Hall 4' },
  { key: 'cca', label: 'CCA / Clubs', placeholder: 'e.g. Triathlon Club, Dance Club' },
  { key: 'hobbies', label: 'Hobbies / Sports', placeholder: 'e.g. Running, AI' },
  { key: 'primary', label: 'Primary school', placeholder: 'e.g. Rosyth School' },
  { key: 'jc', label: 'JC', placeholder: 'e.g. Raffles JC' },
]

const emptyConnection = () => ({ to: '', types: ['friend'], label: '' })

// text-base on phones: sub-16px inputs make iOS zoom the page on focus
const inputClass =
  'w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-base text-ink placeholder:text-muted outline-none transition-colors focus:border-primary sm:text-sm'

// "amy tan" / "Amy  Tan!" / "amytan" all collide — the shared map will
// collect twins fast if near-matches slip through silently.
const normalizeName = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

function prefillValues(person) {
  return Object.fromEntries(
    DETAIL_FIELDS.map((f) => {
      const v = person.attributes?.[f.key]
      const list = v == null ? [] : Array.isArray(v) ? v : [v]
      return [f.key, list.join(', ')]
    }),
  )
}

function prefillConnections(personId, relationships) {
  const existing = relationships
    .filter((r) => r.a === personId || r.b === personId)
    .map((r) => ({
      to: r.a === personId ? r.b : r.a,
      types: r.types ?? [r.type],
      label: r.label ?? '',
    }))
  return existing.length > 0 ? existing : [emptyConnection()]
}

// One modal, two jobs: add a new person, or (when editPeople is given) edit
// a person you added earlier — same fields, prefilled, saved via onEdit.
export default function AddPerson({
  people,
  onAdd,
  onClose,
  isFirst = false,
  editPeople = null,
  relationships = [],
  onEdit,
}) {
  const isEdit = editPeople != null
  const firstEditable = isEdit ? editPeople[0] : null
  const [selectedId, setSelectedId] = useState(firstEditable?.id ?? '')
  const [name, setName] = useState(firstEditable?.name ?? '')
  const [tagline, setTagline] = useState(firstEditable?.tagline ?? '')
  const [connections, setConnections] = useState(() =>
    firstEditable ? prefillConnections(firstEditable.id, relationships) : [emptyConnection()],
  )
  const [showDetails, setShowDetails] = useState(isEdit)
  const [values, setValues] = useState(() =>
    firstEditable
      ? prefillValues(firstEditable)
      : Object.fromEntries(DETAIL_FIELDS.map((f) => [f.key, ''])),
  )

  const startEditing = (id) => {
    setSelectedId(id)
    const person = people.find((p) => p.id === id)
    if (!person) return
    setName(person.name)
    setTagline(person.tagline ?? '')
    setValues(prefillValues(person))
    setConnections(prefillConnections(id, relationships))
  }

  const sortedPeople = useMemo(
    () => [...people].sort((a, b) => a.name.localeCompare(b.name)),
    [people],
  )

  // Warn (don't block) when the typed name looks like someone already here —
  // a duplicate node breaks the "everyone is connected" magic.
  const duplicate = useMemo(() => {
    const n = normalizeName(name)
    if (n.length < 3) return null
    return (
      people.find((p) => {
        if (p.id === selectedId) return false
        const pn = normalizeName(p.name)
        return pn === n || pn.startsWith(n) || n.startsWith(pn)
      }) ?? null
    )
  }, [name, people, selectedId])

  // Connections are optional — someone can join the map before knowing anyone on it.
  const validConnections = connections.filter((c) => c.to && c.types.length > 0)
  const canSave = name.trim().length > 1 && (!isEdit || selectedId !== '')

  const setConnection = (i, patch) => {
    setConnections((prev) => prev.map((c, j) => (j === i ? { ...c, ...patch } : c)))
  }

  const toggleType = (i, type) => {
    setConnections((prev) =>
      prev.map((c, j) => {
        if (j !== i) return c
        const has = c.types.includes(type)
        return { ...c, types: has ? c.types.filter((t) => t !== type) : [...c.types, type] }
      }),
    )
  }

  const save = () => {
    const attributes = {}
    for (const f of DETAIL_FIELDS) {
      const raw = values[f.key].trim()
      attributes[f.key] = raw
        ? raw.split(',').map((v) => v.trim()).filter(Boolean)
        : []
    }
    const payload = {
      name: name.trim(),
      tagline: isEdit ? tagline.trim() : tagline.trim() || (isFirst ? 'This is me' : 'Added by you'),
      attributes,
      connections: validConnections.map((c) => ({
        to: c.to,
        types: c.types,
        label: c.label.trim() || null, // null → auto-label from the types
      })),
    }
    if (isEdit) onEdit(selectedId, payload)
    else onAdd(payload)
  }

  return (
    <div className="pointer-events-auto absolute inset-0 z-40 flex items-center justify-center bg-[oklch(0.35_0.03_60_/_0.35)]">
      <div className="panel rise-in max-h-[85vh] w-[30rem] max-w-[calc(100vw-2rem)] overflow-y-auto p-5 !shadow-[var(--shadow-lg)] sm:p-7">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-xl font-extrabold text-ink">
              {isEdit ? 'Edit a person' : isFirst ? 'Start with yourself' : 'Add a person'}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {isEdit
                ? 'You can fix the details and connections of people you added.'
                : isFirst
                  ? 'Your map begins with you. You can add the people you know right after.'
                  : 'The lines on the map are real relationships — say who they know and how, if anyone.'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-full px-2 py-1 text-muted hover:text-ink"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <div className="mt-5 space-y-3">
          {isEdit && (
            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-muted">
                Who are you editing?
              </label>
              <select
                value={selectedId}
                onChange={(e) => startEditing(e.target.value)}
                className={inputClass}
              >
                {editPeople.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-muted">
              Name *
            </label>
            <input
              autoFocus={!isEdit}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Full name"
              className={inputClass}
            />
            {duplicate && !isEdit && (
              <div className="mt-1.5 text-[11px] font-semibold leading-relaxed text-[oklch(0.55_0.19_20)]">
                {duplicate.name} is already on the map — if that's them, connect people to the
                existing {duplicate.name.split(' ')[0]} instead of adding a twin.
              </div>
            )}
            {duplicate && isEdit && (
              <div className="mt-1.5 text-[11px] font-semibold leading-relaxed text-[oklch(0.55_0.19_20)]">
                Careful — {duplicate.name} is already on the map under this name.
              </div>
            )}
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-muted">
              Tagline
            </label>
            <input
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="One line about them (optional)"
              className={inputClass}
            />
          </div>
        </div>

        {/* ---- who they know: this is what draws the lines ---- */}
        {isFirst ? (
          <div className="mt-6 rounded-xl border border-line bg-primary-soft p-3 text-xs leading-relaxed text-ink">
            You're the first person on this map — no connections needed yet. Everyone you add
            after this will link back to someone.
          </div>
        ) : (
          <div className="mt-6">
            <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-primary-strong">
              {isEdit ? 'Their connections' : 'How you know them'}{' '}
              <span className="normal-case text-muted">
                {isEdit
                  ? '(removing one here removes the line)'
                  : "(optional — skip if they don't know anyone here yet)"}
              </span>
            </div>
            <div className="space-y-3">
              {connections.map((c, i) => (
                <div key={i} className="rounded-xl border border-line bg-surface p-3">
                  <div className="flex gap-2">
                    <select
                      value={c.to}
                      onChange={(e) => setConnection(i, { to: e.target.value })}
                      className="min-w-0 flex-1 rounded-lg border border-line bg-white px-3 py-2 text-base text-ink outline-none focus:border-primary sm:text-sm"
                    >
                      <option value="">Knows who…</option>
                      {sortedPeople
                        .filter((p) => p.id !== selectedId)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                    </select>
                    {(connections.length > 1 || isEdit) && (
                      <button
                        onClick={() => setConnections((prev) => prev.filter((_, j) => j !== i))}
                        className="rounded-lg px-2 text-muted hover:text-ink"
                        aria-label="Remove connection"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {Object.entries(REL_TYPES).map(([key, t]) => {
                      const on = c.types.includes(key)
                      return (
                        <button
                          key={key}
                          onClick={() => toggleType(i, key)}
                          aria-pressed={on}
                          className="rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors"
                          style={
                            on
                              ? {
                                  color: 'white',
                                  backgroundColor: t.color,
                                  borderColor: t.color,
                                }
                              : {
                                  color: t.color,
                                  backgroundColor: `color-mix(in srgb, ${t.color} 8%, white)`,
                                  borderColor: `color-mix(in srgb, ${t.color} 30%, white)`,
                                }
                          }
                        >
                          {t.label}
                        </button>
                      )
                    })}
                  </div>
                  {c.types.length === 0 && (
                    <div className="mt-1.5 text-[11px] font-semibold text-[oklch(0.55_0.19_20)]">
                      Pick at least one way you know them
                    </div>
                  )}
                  <input
                    value={c.label}
                    onChange={(e) => setConnection(i, { label: e.target.value })}
                    placeholder='Label the line (optional) — e.g. "Cousins", "Army buddies"'
                    className="mt-2 w-full rounded-lg border border-line bg-white px-3 py-1.5 text-base text-ink placeholder:text-muted outline-none focus:border-primary sm:text-xs"
                  />
                </div>
              ))}
            </div>
            <button
              onClick={() => setConnections((prev) => [...prev, emptyConnection()])}
              className="mt-2 text-xs font-bold text-primary-strong hover:text-primary"
            >
              ＋ They know someone else too
            </button>
          </div>
        )}

        {/* ---- their own details: filtering only, never lines ---- */}
        <div className="mt-6">
          <button
            onClick={() => setShowDetails((s) => !s)}
            className="flex w-full items-center justify-between text-left"
          >
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted">
              Their details (optional)
            </span>
            <span className="text-muted">{showDetails ? '▾' : '▸'}</span>
          </button>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">
            Used for grouping when you filter (e.g. by school) — details never draw lines.
          </p>
          {showDetails && (
            <div className="mt-3 space-y-3">
              {DETAIL_FIELDS.map((f) => (
                <div key={f.key}>
                  <label className="mb-1 flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-muted">
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: CATEGORIES[f.key].color }}
                    />
                    {f.label}
                    <span className="normal-case text-muted/70">(comma-separated)</span>
                  </label>
                  <input
                    value={values[f.key]}
                    onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                    placeholder={f.placeholder}
                    className={inputClass}
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        <button
          disabled={!canSave}
          onClick={save}
          className="mt-6 w-full rounded-xl bg-primary-strong py-2.5 text-sm font-bold text-white transition-colors hover:bg-primary disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isEdit
            ? 'Save changes'
            : isFirst
              ? 'Put me on the map'
              : validConnections.length > 0
                ? `Add with ${validConnections.length} connection${validConnections.length > 1 ? 's' : ''}`
                : 'Add to the map'}
        </button>
      </div>
    </div>
  )
}
