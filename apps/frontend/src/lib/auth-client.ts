import { twoFactorClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

import { loggedFetch } from "./network-logging";

/**
 * No baseURL: /api/auth/* is proxied by this app itself (see
 * routes/api/auth/$.ts) to apps/backend, so this is always a same-origin
 * call — unlike apps/frontend's version, which had to point cross-origin at
 * the backend directly.
 */
export const authClient = createAuthClient({
  fetchOptions: { customFetchImpl: loggedFetch },
  // No `twoFactorPage`/`onTwoFactorRedirect`: login.tsx reads
  // `twoFactorRedirect` off the sign-in result and shows the code step in
  // place, so the typed email and password never leave the page's state.
  plugins: [twoFactorClient()],
});

export const { useSession } = authClient;
