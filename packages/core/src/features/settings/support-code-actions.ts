"use server";

import { db } from "../../server/db";
import { assertCan, ForbiddenError } from "../../server/auth/session";
import { logActivity } from "../../server/audit";
import { recordSecurityEvent } from "../../server/auth/security-events";
import { limit, RATE_LIMITS, tooManyMessage } from "../../server/rate-limit";
import type { ActionResult } from "../../lib/action";
import { issueSupportCode } from "../platform/support/code";
import { SUPPORT_CODE_MINUTES } from "../platform/support/grant";

/**
 * Settings → Support Access: the Garage Admin (Settings S) issues a one-time 6-digit code and
 * reads it to CarVolf support, who need it for Open Garage (G2, docs/security/rbac-permission-matrix.md).
 * Refused in support mode, so support can never let themselves back in. The code is returned
 * once and never stored or logged in plain text.
 */
export async function issueSupportCodeAction(): Promise<ActionResult<{ code: string; expiresAt: string }>> {
  let ctx;
  try {
    ctx = await assertCan("settings", "settings");
  } catch (err) {
    if (err instanceof ForbiddenError) return { ok: false, message: err.message };
    throw err;
  }
  if (ctx.support) return { ok: false, message: "Only the garage's own admin can issue a support code." };
  const limited = await limit(`support-code:garage:${ctx.garage.id}`, RATE_LIMITS.supportCodeGarage);
  if (!limited.allowed) return { ok: false, message: tooManyMessage(limited.retryAfter, "support codes") };

  const garageId = ctx.garage.id;
  const r = await db.transaction(async (tx) => {
    const issued = await issueSupportCode(tx, garageId, ctx.user.id);
    await logActivity(tx, ctx, {
      action: "create",
      entityType: "support_access_code",
      entityId: issued.id,
      summary: `Issued a support code for CarVolf, valid ${SUPPORT_CODE_MINUTES} minutes${issued.revoked ? "; the earlier code stopped working" : ""}`,
      after: { expiresAt: issued.expiresAt.toISOString() },
    });
    await recordSecurityEvent(tx, { event: "support_code_issued", userId: ctx.user.id, detail: { garageId, codeId: issued.id, revoked: issued.revoked } });
    return issued;
  });
  return { ok: true, data: { code: r.code, expiresAt: r.expiresAt.toISOString() } };
}
