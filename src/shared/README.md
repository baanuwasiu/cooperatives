# Shared

Platform-neutral and cross-portal code.

- `ui/` — web UI primitives (shadcn/Radix)
- `components/` — shared web components
- `services/` — API clients used by both portals
- `AuthContext.tsx` — signed-in user/session state
- `lib/` — API client and low-level helpers
- `utils/` — formatting and validation helpers
- `types/` — shared TypeScript types
- `data/` — shared reference data
- `integrations/` — backend adapter/session integration
- `hooks/`, `assets/`

Shared services are the stable boundary a mobile app can reuse. Web UI primitives are not native mobile components.
