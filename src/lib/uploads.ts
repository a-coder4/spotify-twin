import { randomUUID } from "node:crypto";
import { readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { database, uploadsDirectory, type UploadRow } from "./db";
import { ApiError } from "./server";
import type { Upload } from "./types";

export const uploadPath = (id: string) =>
  path.join(uploadsDirectory, `${id}.webp`);
export function uploadMetadata(row: UploadRow): Upload {
  return {
    id: row.id,
    name: row.name,
    size: row.size,
    createdAt: row.created_at,
    url: `/api/uploads/${row.id}`,
  };
}
export function listUploads(userId: string) {
  const rows = database()
    .prepare("SELECT * FROM uploads WHERE user_id = ? ORDER BY created_at ASC")
    .all(userId) as unknown as UploadRow[];
  return rows.map(uploadMetadata);
}
export function getUpload(id: string, userId: string) {
  return database()
    .prepare("SELECT * FROM uploads WHERE id = ? AND user_id = ?")
    .get(id, userId) as unknown as UploadRow | undefined;
}
let activeDecoders = 0;
export async function createUpload(file: File, userId: string) {
  if (activeDecoders >= 4)
    throw new ApiError(
      429,
      "Images are busy processing. Please try again in a moment.",
    );
  activeDecoders++;
  try {
    return await storeUpload(file, userId);
  } finally {
    activeDecoders--;
  }
}
async function storeUpload(file: File, userId: string) {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type))
    throw new ApiError(400, "Choose a PNG, JPEG, or WebP image.");
  if (file.size === 0 || file.size > 8 * 1024 * 1024)
    throw new ApiError(400, "Choose an image between 1 byte and 8 MB.");
  if (listUploads(userId).length >= 4)
    throw new ApiError(
      400,
      "You can save up to 4 screenshots. Remove one to add another.",
    );
  const input = Buffer.from(await file.arrayBuffer());
  let sanitized: Buffer;
  try {
    const metadata = await sharp(input, {
      limitInputPixels: 20000000,
      animated: false,
    }).metadata();
    if (
      !metadata.width ||
      !metadata.height ||
      !["png", "jpeg", "webp"].includes(metadata.format || "")
    )
      throw new Error("Unsupported image");
    sanitized = await sharp(input, {
      limitInputPixels: 20000000,
      animated: false,
    })
      .rotate()
      .resize({
        width: 2400,
        height: 4000,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 88 })
      .toBuffer();
  } catch {
    throw new ApiError(
      400,
      "That file could not be read as an image. Try a fresh PNG, JPEG, or WebP screenshot.",
    );
  }
  const id = randomUUID();
  const name =
    file.name
      .replace(/[\x00-\x1f\x7f]/g, "")
      .split(/[\\/]/)
      .pop()
      ?.slice(0, 120) || "Wrapped screenshot";
  const createdAt = new Date().toISOString();
  await writeFile(uploadPath(id), sanitized, { flag: "wx", mode: 0o600 });
  try {
    // A second quota check after asynchronous decoding prevents concurrent uploads exceeding the limit.
    const db = database();
    db.exec("BEGIN IMMEDIATE");
    try {
      const count = db
        .prepare("SELECT COUNT(*) AS count FROM uploads WHERE user_id = ?")
        .get(userId) as { count: number };
      if (count.count >= 4)
        throw new ApiError(
          400,
          "You can save up to 4 screenshots. Remove one to add another.",
        );
      db.prepare(
        "INSERT INTO uploads (id,user_id,name,size,created_at) VALUES (?,?,?,?,?)",
      ).run(id, userId, name, sanitized.byteLength, createdAt);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  } catch (error) {
    await unlink(uploadPath(id)).catch(() => {});
    throw error;
  }
  return {
    id,
    name,
    url: `/api/uploads/${id}`,
    size: sanitized.byteLength,
    createdAt,
  } satisfies Upload;
}
export async function readUpload(id: string, userId: string) {
  if (!getUpload(id, userId))
    throw new ApiError(404, "That screenshot could not be found.");
  try {
    return await readFile(uploadPath(id));
  } catch {
    throw new ApiError(404, "That screenshot is no longer available.");
  }
}
export async function deleteUpload(id: string, userId: string) {
  if (!getUpload(id, userId))
    throw new ApiError(404, "That screenshot could not be found.");
  await unlink(uploadPath(id)).catch((error) => {
    if (error.code !== "ENOENT") throw error;
  });
  database()
    .prepare("DELETE FROM uploads WHERE id = ? AND user_id = ?")
    .run(id, userId);
}
