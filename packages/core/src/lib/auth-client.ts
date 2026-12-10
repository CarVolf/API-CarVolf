import { createAuthClient } from "better-auth/react";
import { inferAdditionalFields, twoFactorClient } from "better-auth/client/plugins";

export const authClient = createAuthClient({
  plugins: [
    inferAdditionalFields({ user: { phone: { type: "string", required: false } } }),
    // Two-step sign-in (console only; the garage app's server never asks for a code). The sign-in
    // form handles the code step itself, so no redirect here.
    twoFactorClient(),
  ],
});

export const { signIn, signOut, useSession } = authClient;
