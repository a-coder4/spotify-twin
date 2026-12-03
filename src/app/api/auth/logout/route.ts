import { checkOrigin, endpoint, json, signOut } from "@/lib/server";
export const runtime = "nodejs";
export async function POST(request: Request) {
  return endpoint(() => {
    checkOrigin(request);
    return signOut(request, json({ ok: true }));
  });
}
