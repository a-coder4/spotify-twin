import { database, getProfile } from "@/lib/db";
import { endpoint, json, parseJson, requireUser } from "@/lib/server";
import { profileSchema } from "@/lib/validation";
import { listUploads } from "@/lib/uploads";
export const runtime = "nodejs";
export async function GET(request: Request) {
  return endpoint(() => {
    const user = requireUser(request);
    return json({
      profile: getProfile(user.id),
      uploads: listUploads(user.id),
    });
  });
}
export async function PUT(request: Request) {
  return endpoint(async () => {
    const user = requireUser(request);
    const input = await parseJson(request, profileSchema);
    const existing = getProfile(user.id)!;
    const profile = {
      ...input,
      id: user.id,
      createdAt: existing.createdAt,
      updatedAt: new Date().toISOString(),
    };
    database()
      .prepare("UPDATE users SET profile = ? WHERE id = ?")
      .run(JSON.stringify(profile), user.id);
    return json({ profile });
  });
}
