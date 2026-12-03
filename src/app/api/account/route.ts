import { z } from "zod";
import { unlink } from "node:fs/promises";
import { database, getUser } from "@/lib/db";
import {
  ApiError,
  endpoint,
  json,
  parseJson,
  requireUser,
  signOut,
  verifyPassword,
  rateLimit,
} from "@/lib/server";
import { listUploads, uploadPath } from "@/lib/uploads";
export const runtime = "nodejs";
export async function DELETE(request: Request) {
  return endpoint(async () => {
    const user = requireUser(request);
    const input = await parseJson(
      request,
      z.object({ password: z.string().min(1).max(128) }),
    );
    rateLimit(`delete:${user.id}`, 10, 900);
    if (
      !(await verifyPassword(input.password, getUser(user.id)!.password_hash))
    )
      throw new ApiError(
        401,
        "That password is incorrect. Your account has not been deleted.",
      );
    const uploads = listUploads(user.id);
    // Remove images first so a successful deletion never leaves private image bytes behind.
    for (const upload of uploads)
      await unlink(uploadPath(upload.id)).catch((error) => {
        if (error.code !== "ENOENT") throw error;
      });
    database().prepare("DELETE FROM users WHERE id = ?").run(user.id);
    return signOut(request, json({ ok: true }));
  });
}
