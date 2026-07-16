// Edit keys — proof that you added someone, kept in this browser only.
// When you add a person the app claims a random key for them in the database;
// presenting it later is what lets edit_person() change their row. Losing
// this localStorage entry means losing edit access (keys are never readable
// back from the server — by design).
const KEY = 'mindmapsg-edit-keys'

export function loadEditKeys() {
  try {
    const raw = localStorage.getItem(KEY)
    const keys = raw ? JSON.parse(raw) : {}
    return typeof keys === 'object' && keys !== null ? keys : {}
  } catch {
    return {}
  }
}

export function saveEditKey(personId, secret) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...loadEditKeys(), [personId]: secret }))
  } catch {
    // storage blocked — editing just won't survive a refresh
  }
}
