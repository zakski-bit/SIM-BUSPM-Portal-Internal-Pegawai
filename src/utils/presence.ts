/**
 * Presence ("Hadir") tracking for the local demo store.
 *
 * Each logged-in user writes a heartbeat timestamp while the portal is open.
 * A user is considered "Hadir" only if their last heartbeat is from today and
 * recent enough. Closing the browser stops the heartbeat, so the indicator
 * falls back to "Tidak hadir" automatically — no manual attendance menu.
 */

const PRESENCE_KEY = 'sim_buspm_presence';
const HEARTBEAT_MS = 25_000;
export const PRESENCE_WINDOW_MS = 90_000;

type PresenceMap = Record<string, number>;

function readMap(): PresenceMap {
  try {
    const raw = localStorage.getItem(PRESENCE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const out: PresenceMap = {};
    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
      const stamp = typeof value === 'number' ? value : Date.parse(String(value));
      if (Number.isFinite(stamp)) out[id] = stamp;
    }
    return out;
  } catch {
    return {};
  }
}

function writeMap(map: PresenceMap): void {
  try {
    localStorage.setItem(PRESENCE_KEY, JSON.stringify(map));
  } catch {
    // Storage can be unavailable; presence simply stays unknown.
  }
}

function isSameLocalDay(a: number, b: number): boolean {
  const left = new Date(a);
  const right = new Date(b);
  return (
    left.getFullYear() === right.getFullYear() &&
    left.getMonth() === right.getMonth() &&
    left.getDate() === right.getDate()
  );
}

/** Record that this employee is active right now. */
export function touchPresence(employeeId: string): void {
  if (!employeeId) return;
  const map = readMap();
  map[employeeId] = Date.now();
  writeMap(map);
}

/** Remove presence immediately, e.g. right after the user logs out. */
export function clearPresence(employeeId: string): void {
  if (!employeeId) return;
  const map = readMap();
  if (!(employeeId in map)) return;
  delete map[employeeId];
  writeMap(map);
}

/** True when the employee logged in today and their heartbeat is still fresh. */
export function isPresentNow(employeeId: string, now: number = Date.now()): boolean {
  const stamp = readMap()[employeeId];
  if (!stamp) return false;
  return isSameLocalDay(stamp, now) && now - stamp <= PRESENCE_WINDOW_MS;
}

/**
 * Start writing heartbeats for the current user. Returns a cleanup function
 * that stops the timer and the visibility/focus listeners.
 */
export function startPresenceHeartbeat(employeeId: string): () => void {
  const beat = () => touchPresence(employeeId);
  beat();

  const timer = window.setInterval(beat, HEARTBEAT_MS);

  const onVisibility = () => {
    if (document.visibilityState === 'visible') beat();
  };
  const onFocus = () => beat();

  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('focus', onFocus);

  return () => {
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('focus', onFocus);
  };
}
