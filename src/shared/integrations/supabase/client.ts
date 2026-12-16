// This file previously created the Supabase browser client. It now re-exports the
// Django-backed adapter, which keeps the same call shapes so the 30 files importing
// `{ supabase }` from here need no changes.
//
// The adapter translates the PostgREST-style builder (`.from().select().eq()…`) into
// REST calls under /api/v1/, and `.auth.*` into /api/auth/*. See
// src/integrations/api/client.ts for the supported surface and for the constructs
// that deliberately throw rather than silently returning wrong data.
//
// Storage is NOT proxied: `supabase.storage` throws with an explanatory message.
// Media stays on Supabase Storage during the transition.

export { supabase, default } from "@/shared/integrations/api/client";
