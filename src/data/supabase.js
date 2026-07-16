// Supabase layer — the shared map everyone reads from and adds to.
// Configured via .env.local (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY).
// When the keys are missing the app runs exactly as before: demo data +
// localStorage, nothing network. Tables are defined in supabase/schema.sql.
import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase = url && anonKey ? createClient(url, anonKey) : null

// Load the whole graph. The map is small enough (hundreds of people) that
// fetching everything and filtering client-side is the right trade.
export async function fetchGraph() {
  const [peopleRes, relsRes] = await Promise.all([
    supabase.from('people').select('*').order('created_at'),
    supabase.from('relationships').select('*').order('created_at'),
  ])
  if (peopleRes.error) throw peopleRes.error
  if (relsRes.error) throw relsRes.error
  return {
    people: peopleRes.data.map((r) => ({
      id: r.id,
      name: r.name,
      tagline: r.tagline,
      avatarHue: r.avatar_hue,
      attributes: r.attributes ?? {},
    })),
    relationships: relsRes.data.map((r) => ({
      a: r.a,
      b: r.b,
      types: r.types,
      label: r.label,
    })),
  }
}

export async function insertPerson(person, relationships, editKey) {
  const { error } = await supabase.from('people').insert({
    id: person.id,
    name: person.name,
    tagline: person.tagline,
    avatar_hue: person.avatarHue,
    attributes: person.attributes,
  })
  if (error) throw error
  // Claim the edit key so whoever added this person can fix them later.
  // Keys are insert-only server-side: they can never be read back or changed.
  if (editKey) {
    const { error: keyError } = await supabase
      .from('edit_secrets')
      .insert({ person_id: person.id, secret: editKey })
    if (keyError) console.warn('Could not claim edit key', keyError)
  }
  if (relationships.length === 0) return
  const { error: relError } = await supabase.from('relationships').insert(
    relationships.map((r) => ({
      a: r.a,
      b: r.b,
      types: r.types ?? [r.type],
      label: r.label ?? '',
    })),
  )
  if (relError) throw relError
}

// Live sync: any insert/update/delete on the graph tables → one debounced
// whole-graph refetch. The map is small, so refetching beats replaying row
// deltas (edits arrive as a delete+insert flurry; this collapses it to one
// coherent snapshot). Returns an unsubscribe function.
export function subscribeToGraph(onGraph) {
  let timer = null
  const refetch = () => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      fetchGraph()
        .then(onGraph)
        .catch((err) => console.warn('Live update failed, will catch up on next change', err))
    }, 300)
  }
  const channel = supabase
    .channel('graph-changes')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'people' }, refetch)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'relationships' }, refetch)
    .subscribe()
  return () => {
    clearTimeout(timer)
    supabase.removeChannel(channel)
  }
}

// Rewrites a person's details and connections via the edit_person() function,
// which verifies the edit key server-side before touching anything.
export async function updatePerson(person, editKey, relationships) {
  const { error } = await supabase.rpc('edit_person', {
    p_id: person.id,
    p_secret: editKey,
    p_name: person.name,
    p_tagline: person.tagline,
    p_attributes: person.attributes,
    p_connections: relationships.map((r) => ({
      b: r.a === person.id ? r.b : r.a,
      types: r.types ?? [r.type],
      label: r.label ?? '',
    })),
  })
  if (error) throw error
}
