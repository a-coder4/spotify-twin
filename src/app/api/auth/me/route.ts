import { currentUser, endpoint, json } from "@/lib/server";
export const runtime = "nodejs";
export async function GET(request: Request) {
  return endpoint(() => json({ user: currentUser(request) }));
}
