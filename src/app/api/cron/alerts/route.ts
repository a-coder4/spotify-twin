import { authorizedScheduler } from "@/lib/scheduler";
import { deliverAlerts } from "@/lib/listeners";
import { endpoint, json } from "@/lib/server";
export const runtime = "nodejs";
export const maxDuration = 60;
export async function GET(request: Request) {
  return endpoint(async () => {
    if (!(await authorizedScheduler(request)))
      return json({ error: "Unauthorized" }, 401);
    return json(await deliverAlerts());
  });
}
