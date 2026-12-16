# Member Portal

This folder is the member-facing portal. It must not import staff pages or staff-only UI.

## Entry point

`MemberPortal.tsx` owns the `/members/*` route tree. Shared application routing only imports that component.

## Structure

- `pages/` — member screens and `MembersLayout`
- `components/` — member-only presentation components
- `context/` — `MemberAuthContext`
- `data/` — member fixtures and portal-only data

## Shared dependencies

The portal uses:

- `@/shared/ui` for UI primitives
- `@/shared/services` for API calls
- `@/shared/AuthContext` for the signed-in user
- `@/shared/lib` and `@/shared/utils` for API, formatting and validation

These shared layers are deliberately reusable by a future mobile application. The React DOM pages themselves are web-specific.

## Mobile handoff

A mobile implementation should reuse:

1. the API contract in `@/shared/services`
2. the types and business rules behind those services
3. session/auth handling in `@/shared/AuthContext` and `@/shared/integrations/api`

The member screens and Tailwind components can be rebuilt natively or wrapped with Capacitor.
