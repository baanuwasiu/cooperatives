// Central place for runtime feature flags driven by Vite env vars.
// Keep this tiny and side-effect free.

// This copy is the offline Cooperative Limited showcase. The legacy service-level
// mock switch is off; the browser-side demo API lives in src/demo/mockApi.ts.
export const USE_MOCK_API = false;

/**
 * Backend base URL, without a trailing slash. The client appends `/v1/` and `/auth/`,
 * so requests become e.g. `http://127.0.0.1:8000/api/v1/...`.
 *
 * Two branches, deliberately:
 *
 *   development  always localhost. Vite resolves `import.meta.env` ONCE, at dev-server
 *                start, so editing `.env` has no effect until a full restart. That is
 *                what made the app keep calling a stale host even though `.env` was
 *                correct on disk — a `.ts` edit hot-reloads immediately, a `.env` edit
 *                does not. Pinning dev here removes the failure mode instead of
 *                relying on remembering to restart.
 *
 *   production   reads `VITE_API_BASE_URL`. Because `import.meta.env.DEV` is false under
 *                `vite build`, a production bundle can never ship `127.0.0.1` even if
 *                nobody thinks about it.
 *
 * Caveat: `npm run build:dev` uses `--mode development`, so it takes the dev branch and
 * bakes localhost. That is fine for local previews — do not deploy that artefact.
 *
 * If a production build has no `VITE_API_BASE_URL`, this resolves to an empty string and
 * `apiRequest` throws "VITE_API_BASE_URL is not set" on the first call: a loud failure
 * rather than silent requests to the wrong host.
 */
// No network API is used in this standalone frontend. Keeping the base empty also
// makes stored /media/... paths resolve as same-origin static assets.
export const API_BASE_URL = "";
