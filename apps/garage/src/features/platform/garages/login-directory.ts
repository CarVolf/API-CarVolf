import "server-only";
import { auth } from "@/server/auth/auth";
import type { LoginDirectory } from "@/features/platform/provision";

/** Better Auth's internal adapter behind the LoginDirectory interface provisioning uses. */
export async function betterAuthDirectory(): Promise<LoginDirectory> {
  const c = await auth.$context;
  return {
    async findByEmail(email) {
      const found = await c.internalAdapter.findUserByEmail(email, { includeAccounts: true });
      if (!found) return null;
      return { id: found.user.id, hasPassword: found.accounts.some((a) => a.providerId === "credential" && !!a.password) };
    },
    async create({ email, name }) {
      // No password: the person sets one from the one-time link.
      const created = await c.internalAdapter.createUser({ email, name, emailVerified: false }, { method: "admin" });
      return { id: created.id };
    },
    async remove(userId) {
      await c.internalAdapter.deleteUser(userId);
    },
  };
}
