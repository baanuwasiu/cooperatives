# Services layer

Thin abstraction between React components and the data source.

- When `VITE_USE_MOCK_API=true` (default), services return data from `src/data/*` mocks.
- When `VITE_USE_MOCK_API=false`, services call the Django REST API via `src/lib/api.ts`.

## Rules

1. Components must not import from `src/data/*` directly going forward. Import from `src/services/*` instead.
2. Existing pages can be migrated one at a time — both paths must keep working until cutover.
3. Each service returns the DTO shapes defined in `src/types/api.ts`. If a mock currently has a different shape, adapt it in the mock branch of the service, not in the component.
4. Mutations (POST/PUT/DELETE) in mock mode should still mutate the in-memory store so the UI keeps feeling real.

## Adding a new service

```ts
// src/services/widgets.ts
import { USE_MOCK_API } from "@/shared/lib/featureFlags";
import { apiRequest } from "@/shared/lib/api";
import { widgetsMock } from "@/portals/staff/data/widgets";

export async function listWidgets() {
  if (USE_MOCK_API) return widgetsMock;
  return apiRequest<Widget[]>("/widgets/");
}
```

Then expose a React Query hook in the same file or in a `hooks/` companion file.
