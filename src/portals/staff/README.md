# Staff Portal

This folder is the staff-facing portal. It must not import member pages or member-only UI.

## Structure

- `pages/` — staff screens and settings
- `components/` — staff-only components
- `context/` — staff accounting, ledger and activity contexts
- `layouts/` — staff shell
- `data/` — staff-only seed/reference data

Shared UI, API, auth and utility code lives under `src/shared`.

The route tree is still composed in `src/app/routes/AppRoutes.tsx`; staff screens are imported only from this portal.
