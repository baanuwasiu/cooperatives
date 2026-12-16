// Auth service — wraps the Django SimpleJWT endpoints.
// In mock mode it falls back to the existing in-memory member accounts so
// the current login flow keeps working unchanged.

import { USE_MOCK_API } from "@/shared/lib/featureFlags";
import { apiRequest, authStore, ApiError } from "@/shared/lib/api";
import type { LoginRequest, TokenPair, AuthenticatedUser } from "@/shared/types/api";
import { memberAccounts } from "@/portals/member/data/memberPortalData";

export async function login(req: LoginRequest): Promise<{ tokens: TokenPair; user: AuthenticatedUser }> {
  if (USE_MOCK_API) {
    const digits = req.identifier.replace(/\D/g, "");
    const numericId = parseInt(digits, 10);
    const found = memberAccounts.find((m) => {
      const mDigits = parseInt(m.memberId.replace(/\D/g, ""), 10);
      return mDigits === numericId && m.password === req.password;
    });
    if (!found) throw new ApiError("Invalid Staff ID or password", 401, null);
    if (found.status === "Suspended") {
      throw new ApiError("Your account has been suspended. Contact admin.", 403, null);
    }
    return {
      tokens: { access: "mock-access", refresh: "mock-refresh" },
      user: {
        id: found.memberId,
        staffId: found.memberId,
        fullName: found.fullName,
        email: found.email,
        roles: ["member"],
      },
    };
  }

  const tokens = await apiRequest<TokenPair>("/auth/login/", {
    method: "POST",
    body: req,
    anonymous: true,
  });
  authStore.setTokens(tokens.access, tokens.refresh);
  const user = await apiRequest<AuthenticatedUser>("/auth/me/");
  return { tokens, user };
}

export async function logout(): Promise<void> {
  authStore.clear();
  if (USE_MOCK_API) return;
  try {
    await apiRequest("/auth/logout/", { method: "POST" });
  } catch {
    // Logout is best-effort; tokens are already cleared client-side.
  }
}

export async function currentUser(): Promise<AuthenticatedUser | null> {
  if (USE_MOCK_API) return null;
  try {
    return await apiRequest<AuthenticatedUser>("/auth/me/");
  } catch (e) {
    if (e instanceof ApiError && (e.status === 401 || e.status === 403)) return null;
    throw e;
  }
}
