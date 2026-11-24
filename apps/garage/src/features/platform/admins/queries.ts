import "server-only";
import { and, asc, count, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "@/server/db";
import { platformAdmin, user } from "@/server/db/schema";
import { requirePlatform } from "@/server/auth/session";
import { offsetOf, type ListParams } from "@/lib/list-params";
import type { PlatformArea } from "@/config/modules";
import { ADMIN_ROLES, ADMIN_STATUSES, type AdminRole, type AdminStatus } from "./schemas";

export const ADMIN_SORT = ["name", "role", "status", "added"] as const;

const likePattern = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
// Outer columns fully qualified: Drizzle drops table names in single-table selects.
const hasPassword = sql<boolean>`exists (select 1 from account a where a.user_id = "user"."id" and a.provider_id = 'credential' and a.password is not null)`;

export type AdminRow = {
  id: string;
  userId: string;
  name: string;
  email: string;
  phone: string | null;
  recoveryEmail: string | null;
  image: string | null;
  dateOfBirth: string | null;
  gender: string | null;
  department: string | null;
  bio: string | null;
  role: AdminRole;
  areas: PlatformArea[];
  status: AdminStatus;
  hasPassword: boolean;
  invitedByName: string | null;
  createdAt: Date;
};

export async function adminStats() {
  await requirePlatform("admins");
  const [row] = await db
    .select({
      total: count(),
      superAdmins: sql<number>`(count(*) filter (where ${platformAdmin.role} = 'super_admin' and ${platformAdmin.status} = 'active'))::int`,
      admins: sql<number>`(count(*) filter (where ${platformAdmin.role} = 'admin' and ${platformAdmin.status} = 'active'))::int`,
      invited: sql<number>`(count(*) filter (where ${platformAdmin.status} = 'invited'))::int`,
    })
    .from(platformAdmin);
  return row!;
}

export async function listAdmins(params: ListParams, filters: { role?: string; status?: string } = {}): Promise<{ rows: AdminRow[]; total: number }> {
  await requirePlatform("admins");
  const q = params.q?.trim();
  const role = (ADMIN_ROLES as readonly string[]).includes(filters.role ?? "") ? (filters.role as AdminRole) : undefined;
  const status = (ADMIN_STATUSES as readonly string[]).includes(filters.status ?? "") ? (filters.status as AdminStatus) : undefined;
  const where = and(
    q ? or(ilike(user.name, likePattern(q)), ilike(user.email, likePattern(q))) : undefined,
    role ? eq(platformAdmin.role, role) : undefined,
    status ? eq(platformAdmin.status, status) : undefined,
  );
  const sortCol = { name: user.name, role: platformAdmin.role, status: platformAdmin.status, added: platformAdmin.createdAt }[params.sort?.field ?? "name"] ?? user.name;
  const order = params.sort?.dir === "desc" ? desc(sortCol) : asc(sortCol);
  const [rows, [totalRow]] = await Promise.all([
    db
      .select({
        id: platformAdmin.id,
        userId: platformAdmin.userId,
        name: user.name,
        email: user.email,
        phone: user.phone,
        recoveryEmail: user.recoveryEmail,
        image: user.image,
        dateOfBirth: user.dateOfBirth,
        gender: user.gender,
        department: user.department,
        bio: user.bio,
        role: platformAdmin.role,
        areas: platformAdmin.areas,
        status: platformAdmin.status,
        hasPassword,
        invitedByName: sql<string | null>`(select u2.name from "user" u2 where u2.id = "platform_admin"."invited_by")`,
        createdAt: platformAdmin.createdAt,
      })
      .from(platformAdmin)
      .innerJoin(user, eq(user.id, platformAdmin.userId))
      .where(where)
      .orderBy(order, asc(user.name))
      .limit(params.size)
      .offset(offsetOf(params)),
    db.select({ n: count() }).from(platformAdmin).innerJoin(user, eq(user.id, platformAdmin.userId)).where(where),
  ]);
  return { rows: rows.map((r) => ({ ...r, areas: r.areas as PlatformArea[] })), total: totalRow!.n };
}
