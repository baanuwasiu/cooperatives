/**
 * A tiny event bus for "something changed, re-read your counters".
 *
 * WHY NOT CONTEXT
 *   The sidebar badges are fed by ten separate count queries. Pages already call
 *   `triggerRefresh()` from ActivityContext after some actions, but that only works where
 *   someone remembered to call it — and most request-creating paths are inside services,
 *   which cannot use React hooks.
 *
 *   So the notification lives at the lowest level that everything already goes through:
 *   `apiRequest` fires it after any successful write. One hook point covers journals,
 *   requests, payments, members and approvals, so a badge cannot be left behind by a
 *   handler that forgot to announce itself.
 *
 *   This module holds no React and imports nothing, so it cannot create an import cycle
 *   with `lib/api.ts`.
 */

type Listener = () => void;

const listeners = new Set<Listener>();

/** Subscribe to write notifications. Returns an unsubscribe function. */
export function onRequestsChanged(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Announce that a write succeeded and counters may be stale. */
export function notifyRequestsChanged(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // A failing listener must not stop the others from refreshing.
    }
  }
}
