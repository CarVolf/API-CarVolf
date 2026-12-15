import { eq } from "drizzle-orm";
import { db } from "@bms-carvolf/core/server/db";
import { changeRequestFile } from "@bms-carvolf/database/schema";
import { assertPlatform, ForbiddenError } from "@bms-carvolf/core/server/auth/session";

/**
 * The supporting file on an approval decision, for console users with the approvals area only.
 * Never cached; PDFs and images open in the browser, and nosniff stops other interpretations.
 */
export async function GET(_req: Request, { params }: RouteContext<"/admin/approvals/[id]/file">) {
  try {
    await assertPlatform("approvals");
  } catch (err) {
    if (err instanceof ForbiddenError) return new Response("Not found", { status: 404 });
    throw err;
  }
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });
  // tenant-scope: console file for one request, any garage (approvals area checked above)
  const [file] = await db.select().from(changeRequestFile).where(eq(changeRequestFile.requestId, id));
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.contentType,
      "Content-Length": String(file.size),
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
