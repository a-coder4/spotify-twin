import {
  ApiError,
  checkOrigin,
  endpoint,
  json,
  rateLimit,
  readBody,
  requireUser,
} from "@/lib/server";
import { createUpload, listUploads } from "@/lib/uploads";
export const runtime = "nodejs";
export async function GET(request: Request) {
  return endpoint(() => {
    const user = requireUser(request);
    return json({ uploads: listUploads(user.id) });
  });
}
export async function POST(request: Request) {
  return endpoint(async () => {
    checkOrigin(request);
    const user = requireUser(request);
    rateLimit(`upload:${user.id}`, 30, 3600);
    const contentType = request.headers.get("content-type");
    if (!contentType?.startsWith("multipart/form-data"))
      throw new ApiError(415, "Choose an image using the upload button.");
    const bytes = await readBody(request, 8 * 1024 * 1024 + 32768);
    let form: FormData;
    try {
      form = await new Response(new Uint8Array(bytes), {
        headers: { "content-type": contentType },
      }).formData();
    } catch {
      throw new ApiError(400, "The upload could not be read. Try again.");
    }
    const file = form.get("file");
    if (!(file instanceof File))
      throw new ApiError(400, "Choose an image to upload.");
    return json({ upload: await createUpload(file, user.id) }, 201);
  });
}
