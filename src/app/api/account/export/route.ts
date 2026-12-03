import { getProfile } from "@/lib/db";
import { endpoint, requireUser } from "@/lib/server";
import { listUploads } from "@/lib/uploads";
export const runtime = "nodejs";
export async function GET(request: Request) {
  return endpoint(() => {
    const user = requireUser(request);
    const contents = {
      exportedAt: new Date().toISOString(),
      account: user,
      profile: getProfile(user.id),
      uploads: listUploads(user.id),
      note: "Screenshot URLs are private and require your active session. Download your screenshots separately before deleting your account.",
    };
    return new Response(JSON.stringify(contents, null, 2), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": 'attachment; filename="spotify-twin-data.json"',
        "Cache-Control": "private, no-store",
      },
    });
  });
}
