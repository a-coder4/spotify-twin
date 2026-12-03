import { checkOrigin, endpoint, json, requireUser } from "@/lib/server";
import { deleteUpload, readUpload } from "@/lib/uploads";
export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) {
  return endpoint(async () => {
    const user = requireUser(request);
    const { id } = await context.params;
    const bytes = await readUpload(id, user.id);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "private, no-store",
        "Content-Disposition": 'inline; filename="wrapped.webp"',
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}
export async function DELETE(request: Request, context: Context) {
  return endpoint(async () => {
    checkOrigin(request);
    const user = requireUser(request);
    const { id } = await context.params;
    await deleteUpload(id, user.id);
    return json({ ok: true });
  });
}
