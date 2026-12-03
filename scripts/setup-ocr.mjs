import {
  mkdir,
  copyFile,
  readdir,
  writeFile,
  readFile,
} from "node:fs/promises";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const destination = join(root, "public", "ocr");
const source = join(root, "node_modules");
const modelCommit = "87416418657359cb625c412a48b6e1d6d41c29bd";
const modelUrl = `https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/${modelCommit}/eng.traineddata`;
await mkdir(destination, { recursive: true });
await copyFile(
  join(source, "tesseract.js", "dist", "worker.min.js"),
  join(destination, "worker.min.js"),
);
await copyFile(
  join(source, "tesseract.js", "dist", "worker.min.js.LICENSE.txt"),
  join(destination, "worker.min.js.LICENSE.txt"),
);
const coreDir = join(source, "tesseract.js-core");
for (const file of await readdir(coreDir)) {
  if (file.endsWith(".wasm.js"))
    await copyFile(join(coreDir, file), join(destination, file));
}
await copyFile(join(coreDir, "LICENSE"), join(destination, "APACHE-2.0.txt"));
try {
  await readFile(join(destination, "eng.traineddata.gz"));
} catch {
  const response = await fetch(modelUrl, {
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok)
    throw new Error(`Language model download failed (${response.status})`);
  const data = Buffer.from(await response.arrayBuffer());
  if (data.length < 1_000_000 || data.length > 20_000_000)
    throw new Error("Unexpected language model size");
  const checksum = createHash("sha256").update(data).digest("hex");
  if (
    checksum !==
    "7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2"
  )
    throw new Error("Language model checksum did not match the pinned release");
  await writeFile(
    join(destination, "eng.traineddata.gz"),
    gzipSync(data, { level: 9 }),
  );
  console.log(`English model SHA-256: ${checksum}`);
}
await writeFile(
  join(destination, "README.txt"),
  `Self-hosted OCR runtime. User images are processed locally in a browser worker.\nWorker and WebAssembly core: installed tesseract.js / tesseract.js-core (Apache-2.0).\nEnglish model: ${modelUrl}\nModel license: https://github.com/tesseract-ocr/tessdata_fast/blob/${modelCommit}/LICENSE\nRegenerate with: node scripts/setup-ocr.mjs\n`,
);
console.log("Self-hosted OCR assets ready in public/ocr.");
